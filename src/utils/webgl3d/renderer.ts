/**
 * Lightweight, zero-dependency WebGL renderer (WebGL2/WebGL1 compatible)
 * for KeroSign's procedural 3D wardrobe diorama.
 * Renders strictly on demand, caches GPU buffers, caps DPR <= 2, and disposes cleanly.
 */

import {
  BACKDROP_DIORAMA_THEMES,
  buildTabletopDiorama,
  buildWearable3DMesh,
  DioramaTheme,
  ProceduralMesh,
  Wearable3DId,
} from './geometry';
import {
  mat3NormalFromMat4,
  mat4LookAt,
  mat4Multiply,
  mat4Perspective,
  mat4RotateX,
  mat4RotateY,
  mat4Translate,
} from './math';

interface GpuMesh {
  pos: WebGLBuffer;
  norm: WebGLBuffer;
  col: WebGLBuffer;
  shine: WebGLBuffer;
  idx: WebGLBuffer;
  indexCount: number;
}

const VERT_SRC = `
attribute vec3 aPos;
attribute vec3 aNorm;
attribute vec3 aCol;
attribute float aShine;

uniform mat4 uModel;
uniform mat4 uViewProj;
uniform mat3 uNormalMat;

varying vec3 vNorm;
varying vec3 vWorldPos;
varying vec3 vCol;
varying float vShine;

void main() {
  vec4 world = uModel * vec4(aPos, 1.0);
  vWorldPos = world.xyz;
  vNorm = normalize(uNormalMat * aNorm);
  vCol = aCol;
  vShine = aShine;
  gl_Position = uViewProj * world;
}
`;

const FRAG_SRC = `
precision mediump float;

varying vec3 vNorm;
varying vec3 vWorldPos;
varying vec3 vCol;
varying float vShine;

uniform vec3 uCamPos;
uniform float uLockDim;

void main() {
  vec3 N = normalize(vNorm);
  vec3 V = normalize(uCamPos - vWorldPos);
  if (dot(N, V) < 0.0) N = -N;

  // Soft warm key light + cool sky hemisphere + subtle rear rim light
  vec3 keyDir = normalize(vec3(0.55, 0.85, 0.72));
  vec3 rimDir = normalize(vec3(-0.65, 0.35, -0.78));

  float diff = abs(dot(N, keyDir)) * 0.72 + max(dot(N, keyDir), 0.0) * 0.16;
  float hemi = 0.5 + 0.5 * N.y;
  vec3 ambient = mix(vec3(0.46, 0.48, 0.44), vec3(0.76, 0.78, 0.74), hemi) * 0.74;

  vec3 H = normalize(keyDir + V);
  float spec = pow(max(dot(N, H), 0.0), max(vShine, 4.0)) * 0.24;

  float rim = pow(1.0 - max(dot(N, V), 0.0), 2.8) * 0.18;
  float rimBack = max(dot(N, rimDir), 0.0) * 0.10;

  vec3 color = vCol * (ambient + diff * 0.58) + vec3(1.0, 0.98, 0.92) * spec + vec3(0.96, 0.99, 0.94) * (rim + rimBack);
  // Gently desaturate locked previews without losing detail
  float gray = dot(color, vec3(0.299, 0.587, 0.114));
  color = mix(color, vec3(gray) * 1.04, uLockDim * 0.22);

  gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}
`;

const SHADOW_VERT = `
attribute vec2 aQuad;
uniform mat4 uViewProj;
varying vec2 vUv;
void main() {
  vUv = aQuad;
  gl_Position = uViewProj * vec4(aQuad.x * 1.25, -0.695, aQuad.y * 1.25, 1.0);
}
`;

const SHADOW_FRAG = `
precision mediump float;
varying vec2 vUv;
void main() {
  float d = length(vUv);
  float a = smoothstep(0.95, 0.0, d) * 0.24;
  gl_FragColor = vec4(0.14, 0.20, 0.12, a);
}
`;

function compileShader(gl: WebGLRenderingContext, type: number, src: string): WebGLShader {
  const sh = gl.createShader(type);
  if (!sh) throw new Error('Unable to create WebGL shader');
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh) || 'Shader compile error';
    gl.deleteShader(sh);
    throw new Error(log);
  }
  return sh;
}

function linkProgram(gl: WebGLRenderingContext, vsSrc: string, fsSrc: string): WebGLProgram {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  const prog = gl.createProgram();
  if (!prog) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    throw new Error('Unable to create WebGL program');
  }
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(prog) || 'Program link error';
    gl.deleteProgram(prog);
    throw new Error(log);
  }
  return prog;
}

export class KeroWardrobeRenderer {
  private gl: WebGLRenderingContext;
  private prog: WebGLProgram;
  private shadowProg: WebGLProgram;
  private meshCache = new Map<string, GpuMesh>();
  private shadowBuf: WebGLBuffer;
  private aPos: number;
  private aNorm: number;
  private aCol: number;
  private aShine: number;
  private uModel: WebGLUniformLocation | null;
  private uViewProj: WebGLUniformLocation | null;
  private uNormalMat: WebGLUniformLocation | null;
  private uCamPos: WebGLUniformLocation | null;
  private uLockDim: WebGLUniformLocation | null;
  private sPos: number;
  private suViewProj: WebGLUniformLocation | null;
  private currentThemeKey = 'bg-pond';
  private disposed = false;

  constructor(canvas: HTMLCanvasElement) {
    const ctx =
      canvas.getContext('webgl2', { antialias: true, alpha: true, preserveDrawingBuffer: true }) ||
      canvas.getContext('webgl', { antialias: true, alpha: true, preserveDrawingBuffer: true });
    if (!ctx) {
      throw new Error('WebGL unavailable');
    }
    this.gl = ctx;
    this.prog = linkProgram(ctx, VERT_SRC, FRAG_SRC);
    this.shadowProg = linkProgram(ctx, SHADOW_VERT, SHADOW_FRAG);

    this.aPos = ctx.getAttribLocation(this.prog, 'aPos');
    this.aNorm = ctx.getAttribLocation(this.prog, 'aNorm');
    this.aCol = ctx.getAttribLocation(this.prog, 'aCol');
    this.aShine = ctx.getAttribLocation(this.prog, 'aShine');
    this.uModel = ctx.getUniformLocation(this.prog, 'uModel');
    this.uViewProj = ctx.getUniformLocation(this.prog, 'uViewProj');
    this.uNormalMat = ctx.getUniformLocation(this.prog, 'uNormalMat');
    this.uCamPos = ctx.getUniformLocation(this.prog, 'uCamPos');
    this.uLockDim = ctx.getUniformLocation(this.prog, 'uLockDim');

    this.sPos = ctx.getAttribLocation(this.shadowProg, 'aQuad');
    this.suViewProj = ctx.getUniformLocation(this.shadowProg, 'uViewProj');

    const sb = ctx.createBuffer();
    if (!sb) throw new Error('Unable to create shadow buffer');
    this.shadowBuf = sb;
    ctx.bindBuffer(ctx.ARRAY_BUFFER, sb);
    ctx.bufferData(
      ctx.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      ctx.STATIC_DRAW
    );

    ctx.enable(ctx.DEPTH_TEST);
    ctx.depthFunc(ctx.LEQUAL);
    ctx.enable(ctx.BLEND);
    ctx.blendFunc(ctx.SRC_ALPHA, ctx.ONE_MINUS_SRC_ALPHA);
  }

  private uploadMesh(mesh: ProceduralMesh): GpuMesh {
    const gl = this.gl;
    const makeBuf = (data: BufferSource, target: number) => {
      const buf = gl.createBuffer();
      if (!buf) throw new Error('Unable to create GPU buffer');
      gl.bindBuffer(target, buf);
      gl.bufferData(target, data, gl.STATIC_DRAW);
      return buf;
    };
    return {
      pos: makeBuf(mesh.positions, gl.ARRAY_BUFFER),
      norm: makeBuf(mesh.normals, gl.ARRAY_BUFFER),
      col: makeBuf(mesh.colors, gl.ARRAY_BUFFER),
      shine: makeBuf(mesh.shininess, gl.ARRAY_BUFFER),
      idx: makeBuf(mesh.indices, gl.ELEMENT_ARRAY_BUFFER),
      indexCount: mesh.indexCount,
    };
  }

  private getItemGpu(id: Wearable3DId): GpuMesh {
    const cached = this.meshCache.get(id);
    if (cached) return cached;
    const built = this.uploadMesh(buildWearable3DMesh(id));
    this.meshCache.set(id, built);
    return built;
  }

  private getDioramaGpu(themeKey: string): { gpu: GpuMesh; theme: DioramaTheme } {
    const key = BACKDROP_DIORAMA_THEMES[themeKey] ? themeKey : 'bg-pond';
    const theme = BACKDROP_DIORAMA_THEMES[key];
    const cacheKey = `diorama:${key}`;
    let gpu = this.meshCache.get(cacheKey);
    if (!gpu) {
      gpu = this.uploadMesh(buildTabletopDiorama(theme));
      this.meshCache.set(cacheKey, gpu);
    }
    this.currentThemeKey = key;
    return { gpu, theme };
  }

  private drawMesh(gpu: GpuMesh, model: Float32Array, viewProj: Float32Array, lockDim: number) {
    const gl = this.gl;
    gl.useProgram(this.prog);

    gl.bindBuffer(gl.ARRAY_BUFFER, gpu.pos);
    gl.enableVertexAttribArray(this.aPos);
    gl.vertexAttribPointer(this.aPos, 3, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, gpu.norm);
    gl.enableVertexAttribArray(this.aNorm);
    gl.vertexAttribPointer(this.aNorm, 3, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, gpu.col);
    gl.enableVertexAttribArray(this.aCol);
    gl.vertexAttribPointer(this.aCol, 3, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, gpu.shine);
    gl.enableVertexAttribArray(this.aShine);
    gl.vertexAttribPointer(this.aShine, 1, gl.FLOAT, false, 0, 0);

    gl.uniformMatrix4fv(this.uModel, false, model);
    gl.uniformMatrix4fv(this.uViewProj, false, viewProj);
    gl.uniformMatrix3fv(this.uNormalMat, false, mat3NormalFromMat4(model));
    gl.uniform1f(this.uLockDim, lockDim);

    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gpu.idx);
    gl.drawElements(gl.TRIANGLES, gpu.indexCount, gl.UNSIGNED_SHORT, 0);
  }

  render(opts: {
    width: number;
    height: number;
    itemId: Wearable3DId;
    backdropId: string | null;
    yawDeg: number;
    pitchDeg: number;
    isLocked: boolean;
  }) {
    if (this.disposed) return;
    const gl = this.gl;
    const canvas = gl.canvas as HTMLCanvasElement;
    const dpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2);
    const pw = Math.max(1, Math.round(opts.width * dpr));
    const ph = Math.max(1, Math.round(opts.height * dpr));
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }

    gl.viewport(0, 0, pw, ph);
    const { gpu: dioramaGpu, theme } = this.getDioramaGpu(opts.backdropId ?? this.currentThemeKey);
    gl.clearColor(
      (theme.bgTop[0] + theme.bgBottom[0]) * 0.5,
      (theme.bgTop[1] + theme.bgBottom[1]) * 0.5,
      (theme.bgTop[2] + theme.bgBottom[2]) * 0.5,
      1
    );
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const camDist = 4.45;
    const pitchRad = (opts.pitchDeg * Math.PI) / 180;
    const camPos: [number, number, number] = [
      0,
      Math.sin(pitchRad) * camDist + 0.16,
      Math.cos(pitchRad) * camDist,
    ];
    const proj = mat4Perspective((38 * Math.PI) / 180, pw / ph, 0.2, 20);
    const view = mat4LookAt(camPos, [0, -0.18, 0], [0, 1, 0]);
    const viewProj = mat4Multiply(proj, view);

    gl.useProgram(this.prog);
    gl.uniform3fv(this.uCamPos, camPos);

    // 1. Stationary tabletop diorama pedestal
    const pedestalModel = mat4Translate(0, 0, 0);
    this.drawMesh(dioramaGpu, pedestalModel, viewProj, 0);

    // 2. Soft contact shadow quad directly on tabletop surface
    gl.useProgram(this.shadowProg);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.shadowBuf);
    gl.enableVertexAttribArray(this.sPos);
    gl.vertexAttribPointer(this.sPos, 2, gl.FLOAT, false, 0, 0);
    gl.uniformMatrix4fv(this.suViewProj, false, viewProj);
    gl.depthMask(false);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.depthMask(true);

    // 3. Rotating wearable object above pedestal (orbiting yaw cleanly)
    const yawRad = (opts.yawDeg * Math.PI) / 180;
    const liftY = opts.itemId.endsWith('pin') ? 0.18 : opts.itemId.endsWith('scarf') ? 0.22 : 0.12;
    const itemModel = mat4Multiply(
      mat4Translate(0, liftY, 0),
      mat4Multiply(mat4RotateY(yawRad), mat4RotateX(0))
    );
    const itemGpu = this.getItemGpu(opts.itemId);
    gl.useProgram(this.prog);
    gl.uniform3fv(this.uCamPos, camPos);
    this.drawMesh(itemGpu, itemModel, viewProj, opts.isLocked ? 1 : 0);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    const gl = this.gl;
    this.meshCache.forEach((m) => {
      gl.deleteBuffer(m.pos);
      gl.deleteBuffer(m.norm);
      gl.deleteBuffer(m.col);
      gl.deleteBuffer(m.shine);
      gl.deleteBuffer(m.idx);
    });
    this.meshCache.clear();
    gl.deleteBuffer(this.shadowBuf);
    gl.deleteProgram(this.prog);
    gl.deleteProgram(this.shadowProg);
  }
}
