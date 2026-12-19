/**
 * Original procedural 3D meshes for all 7 KeroSign wearable accessories
 * plus the lit tabletop diorama pedestal.
 * Uses only KeroSign's pastel green, cream, pink, and yellow palette.
 */

import { Vec3, vec3Cross, vec3Normalize, vec3Sub } from './math';

export type Wearable3DId =
  | 'hat-lily'
  | 'hat-sun'
  | 'hat-lotus'
  | 'leaf-scarf'
  | 'pink-scarf'
  | 'leaf-pin'
  | 'star-pin';

export interface ProceduralMesh {
  positions: Float32Array;
  normals: Float32Array;
  colors: Float32Array;
  shininess: Float32Array;
  indices: Uint16Array;
  vertexCount: number;
  indexCount: number;
  bounds: { min: Vec3; max: Vec3 };
}

export interface DioramaTheme {
  bgTop: [number, number, number];
  bgBottom: [number, number, number];
  pedestalTop: Vec3;
  pedestalSide: Vec3;
  rimColor: Vec3;
}

export const BACKDROP_DIORAMA_THEMES: Record<string, DioramaTheme> = {
  'bg-pond': {
    bgTop: [0.91, 0.96, 0.85],
    bgBottom: [0.80, 0.90, 0.93],
    pedestalTop: [0.96, 0.98, 0.93],
    pedestalSide: [0.76, 0.85, 0.69],
    rimColor: [0.43, 0.60, 0.22],
  },
  'bg-meadow': {
    bgTop: [0.88, 0.95, 0.79],
    bgBottom: [0.78, 0.90, 0.69],
    pedestalTop: [0.98, 0.97, 0.91],
    pedestalSide: [0.58, 0.77, 0.35],
    rimColor: [0.29, 0.50, 0.16],
  },
  'bg-desert': {
    bgTop: [0.98, 0.94, 0.84],
    bgBottom: [0.93, 0.81, 0.60],
    pedestalTop: [0.99, 0.96, 0.88],
    pedestalSide: [0.86, 0.67, 0.42],
    rimColor: [0.68, 0.47, 0.16],
  },
  'bg-ocean': {
    bgTop: [0.84, 0.95, 0.97],
    bgBottom: [0.56, 0.82, 0.88],
    pedestalTop: [0.95, 0.99, 0.99],
    pedestalSide: [0.35, 0.72, 0.80],
    rimColor: [0.05, 0.41, 0.48],
  },
  'bg-snow': {
    bgTop: [0.92, 0.96, 0.99],
    bgBottom: [0.78, 0.89, 0.95],
    pedestalTop: [0.99, 0.99, 1.0],
    pedestalSide: [0.66, 0.82, 0.90],
    rimColor: [0.28, 0.54, 0.66],
  },
  'bg-night': {
    bgTop: [0.24, 0.33, 0.52],
    bgBottom: [0.13, 0.19, 0.34],
    pedestalTop: [0.92, 0.94, 0.97],
    pedestalSide: [0.34, 0.46, 0.68],
    rimColor: [0.85, 0.72, 0.32],
  },
  'bg-sunset': {
    bgTop: [0.99, 0.88, 0.82],
    bgBottom: [0.87, 0.72, 0.84],
    pedestalTop: [1.0, 0.96, 0.91],
    pedestalSide: [0.86, 0.62, 0.66],
    rimColor: [0.52, 0.32, 0.56],
  },
};

function hex(h: string): Vec3 {
  const n = parseInt(h.replace('#', ''), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

class MeshBuilder {
  private pos: number[] = [];
  private norm: number[] = [];
  private col: number[] = [];
  private shine: number[] = [];
  private idx: number[] = [];

  addVertex(p: Vec3, n: Vec3, c: Vec3, s = 24): number {
    const nn = vec3Normalize(n);
    const id = this.pos.length / 3;
    this.pos.push(p[0], p[1], p[2]);
    this.norm.push(nn[0], nn[1], nn[2]);
    this.col.push(c[0], c[1], c[2]);
    this.shine.push(s);
    return id;
  }

  addTri(a: number, b: number, c: number) {
    this.idx.push(a, b, c);
  }

  addFlatTri(p0: Vec3, p1: Vec3, p2: Vec3, color: Vec3, s = 24) {
    const n = vec3Normalize(vec3Cross(vec3Sub(p1, p0), vec3Sub(p2, p0)));
    const i0 = this.addVertex(p0, n, color, s);
    const i1 = this.addVertex(p1, n, color, s);
    const i2 = this.addVertex(p2, n, color, s);
    this.addTri(i0, i1, i2);
  }

  addFlatQuad(p0: Vec3, p1: Vec3, p2: Vec3, p3: Vec3, color: Vec3, s = 24) {
    this.addFlatTri(p0, p1, p2, color, s);
    this.addFlatTri(p0, p2, p3, color, s);
  }

  /** Add a smooth tube along a 3D spine with optional radius function */
  addTube(
    points: Vec3[],
    radii: number[],
    color: Vec3,
    sides = 10,
    closed = false,
    shine = 20,
    squashY = 1
  ) {
    const count = points.length;
    if (count < 2) return;
    const rings: number[][] = [];
    for (let i = 0; i < count; i++) {
      const prev = points[closed ? (i - 1 + count) % count : Math.max(0, i - 1)];
      const next = points[closed ? (i + 1) % count : Math.min(count - 1, i + 1)];
      const tan = vec3Normalize(vec3Sub(next, prev));
      const upRef: Vec3 = Math.abs(tan[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
      const right = vec3Normalize(vec3Cross(tan, upRef));
      const up = vec3Normalize(vec3Cross(right, tan));
      const r = radii[i] ?? radii[radii.length - 1];

      const ring: number[] = [];
      for (let j = 0; j < sides; j++) {
        const ang = (j / sides) * Math.PI * 2;
        const ca = Math.cos(ang);
        const sa = Math.sin(ang) * squashY;
        const nx = right[0] * ca + up[0] * sa;
        const ny = right[1] * ca + up[1] * sa;
        const nz = right[2] * ca + up[2] * sa;
        const p: Vec3 = [
          points[i][0] + nx * r,
          points[i][1] + ny * r,
          points[i][2] + nz * r,
        ];
        ring.push(this.addVertex(p, [nx, ny, nz], color, shine));
      }
      rings.push(ring);
    }

    const segs = closed ? count : count - 1;
    for (let i = 0; i < segs; i++) {
      const a = rings[i];
      const b = rings[(i + 1) % count];
      for (let j = 0; j < sides; j++) {
        const jn = (j + 1) % sides;
        this.addTri(a[j], b[j], b[jn]);
        this.addTri(a[j], b[jn], a[jn]);
      }
    }

    if (!closed) {
      const cStart = this.addVertex(
        points[0],
        vec3Normalize(vec3Sub(points[0], points[1])),
        color,
        shine
      );
      for (let j = 0; j < sides; j++) {
        this.addTri(cStart, rings[0][(j + 1) % sides], rings[0][j]);
      }
      const last = count - 1;
      const cEnd = this.addVertex(
        points[last],
        vec3Normalize(vec3Sub(points[last], points[last - 1])),
        color,
        shine
      );
      for (let j = 0; j < sides; j++) {
        this.addTri(cEnd, rings[last][j], rings[last][(j + 1) % sides]);
      }
    }
  }

  /** Add a beveled cylinder / disc aligned along an axis */
  addCylinder(
    radius: number,
    height: number,
    segments: number,
    topColor: Vec3,
    sideColor: Vec3,
    bottomColor: Vec3,
    yCenter = 0,
    shine = 28
  ) {
    const yTop = yCenter + height / 2;
    const yBot = yCenter - height / 2;

    const topCenter = this.addVertex([0, yTop, 0], [0, 1, 0], topColor, shine);
    const botCenter = this.addVertex([0, yBot, 0], [0, -1, 0], bottomColor, shine * 0.6);

    const topRing: number[] = [];
    const botRing: number[] = [];
    for (let i = 0; i < segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      const x = Math.cos(a) * radius;
      const z = Math.sin(a) * radius;
      topRing.push(this.addVertex([x, yTop, z], [0, 1, 0], topColor, shine));
      botRing.push(this.addVertex([x, yBot, z], [0, -1, 0], bottomColor, shine * 0.6));
    }
    for (let i = 0; i < segments; i++) {
      const n = (i + 1) % segments;
      this.addTri(topCenter, topRing[n], topRing[i]);
      this.addTri(botCenter, botRing[i], botRing[n]);

      const a0 = (i / segments) * Math.PI * 2;
      const a1 = (n / segments) * Math.PI * 2;
      const p0: Vec3 = [Math.cos(a0) * radius, yTop, Math.sin(a0) * radius];
      const p1: Vec3 = [Math.cos(a1) * radius, yTop, Math.sin(a1) * radius];
      const p2: Vec3 = [Math.cos(a1) * radius, yBot, Math.sin(a1) * radius];
      const p3: Vec3 = [Math.cos(a0) * radius, yBot, Math.sin(a0) * radius];
      this.addFlatQuad(p0, p1, p2, p3, sideColor, shine);
    }
  }

  /** Add a cupped thick petal pointing along +Z/Y angle around Y axis */
  addCuppedPetal(
    yawRad: number,
    baseRadius: number,
    length: number,
    width: number,
    tiltRad: number,
    cupHeight: number,
    thickness: number,
    outerColor: Vec3,
    innerColor: Vec3,
    shine = 22
  ) {
    const cy = Math.cos(yawRad);
    const sy = Math.sin(yawRad);
    const rot = (lx: number, ly: number, lz: number): Vec3 => {
      // tilt upward around local X, then rotate around Y
      const ct = Math.cos(tiltRad);
      const st = Math.sin(tiltRad);
      const ty = ly * ct - lz * st;
      const tz = ly * st + lz * ct + baseRadius;
      return [lx * cy + tz * sy, ty, -lx * sy + tz * cy];
    };

    const uSteps = 5;
    const vSteps = 4;
    const topGrid: number[][] = [];
    const botGrid: number[][] = [];
    for (let u = 0; u <= uSteps; u++) {
      const fu = u / uSteps;
      const wScale = Math.sin(fu * Math.PI) * 0.92 + (1 - fu) * 0.25;
      const z = fu * length;
      const arch = Math.sin(fu * Math.PI) * cupHeight * 0.8;
      const topRow: number[] = [];
      const botRow: number[] = [];
      for (let v = 0; v <= vSteps; v++) {
        const fv = (v / vSteps) * 2 - 1;
        const x = fv * width * wScale;
        const cup = (fv * fv) * cupHeight * 0.45;
        const halfT = thickness * 0.5 * (1 - fu * 0.65);
        const lyTop = arch + cup + halfT;
        const lyBot = arch + cup - halfT;
        const pTop = rot(x, lyTop, z);
        const pBot = rot(x, lyBot, z);
        const nTop = rot(-fv * 0.4, 1, -0.2);
        const nBot = rot(fv * 0.4, -1, 0.2);
        topRow.push(this.addVertex(pTop, nTop, innerColor, shine));
        botRow.push(this.addVertex(pBot, nBot, outerColor, shine * 0.85));
      }
      topGrid.push(topRow);
      botGrid.push(botRow);
    }

    for (let u = 0; u < uSteps; u++) {
      for (let v = 0; v < vSteps; v++) {
        // Outward-facing winding: top surface (+Y) CCW from above, bottom surface (-Y) CCW from below
        this.addTri(topGrid[u][v], topGrid[u + 1][v], topGrid[u + 1][v + 1]);
        this.addTri(topGrid[u][v], topGrid[u + 1][v + 1], topGrid[u][v + 1]);
        this.addTri(botGrid[u][v], botGrid[u + 1][v + 1], botGrid[u + 1][v]);
        this.addTri(botGrid[u][v], botGrid[u][v + 1], botGrid[u + 1][v + 1]);
      }
    }

    // Stitch outer edges so the petal is a solid thick shell from every angle
    for (let u = 0; u < uSteps; u++) {
      const a0 = topGrid[u][0];
      const a1 = topGrid[u + 1][0];
      const b0 = botGrid[u][0];
      const b1 = botGrid[u + 1][0];
      this.addTri(a0, a1, b1);
      this.addTri(a0, b1, b0);

      const ra0 = topGrid[u][vSteps];
      const ra1 = topGrid[u + 1][vSteps];
      const rb0 = botGrid[u][vSteps];
      const rb1 = botGrid[u + 1][vSteps];
      this.addTri(ra0, rb1, ra1);
      this.addTri(ra0, rb0, rb1);
    }

    // Cap petal base (u = 0) and tip (u = uSteps)
    for (let v = 0; v < vSteps; v++) {
      this.addTri(topGrid[0][v], topGrid[0][v + 1], botGrid[0][v + 1]);
      this.addTri(topGrid[0][v], botGrid[0][v + 1], botGrid[0][v]);
      this.addTri(topGrid[uSteps][v], botGrid[uSteps][v + 1], topGrid[uSteps][v + 1]);
      this.addTri(topGrid[uSteps][v], botGrid[uSteps][v], botGrid[uSteps][v + 1]);
    }
  }

  /** Transform all currently added vertices by a pitch/yaw offset helper */
  rotateAllX(rad: number, shiftY = 0) {
    const c = Math.cos(rad);
    const s = Math.sin(rad);
    for (let i = 0; i < this.pos.length; i += 3) {
      const y = this.pos[i + 1];
      const z = this.pos[i + 2];
      this.pos[i + 1] = y * c - z * s + shiftY;
      this.pos[i + 2] = y * s + z * c;
      const ny = this.norm[i + 1];
      const nz = this.norm[i + 2];
      this.norm[i + 1] = ny * c - nz * s;
      this.norm[i + 2] = ny * s + nz * c;
    }
  }

  build(): ProceduralMesh {
    const min: Vec3 = [Infinity, Infinity, Infinity];
    const max: Vec3 = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < this.pos.length; i += 3) {
      for (let k = 0; k < 3; k++) {
        const v = this.pos[i + k];
        if (v < min[k]) min[k] = v;
        if (v > max[k]) max[k] = v;
      }
    }
    return {
      positions: new Float32Array(this.pos),
      normals: new Float32Array(this.norm),
      colors: new Float32Array(this.col),
      shininess: new Float32Array(this.shine),
      indices: new Uint16Array(this.idx),
      vertexCount: this.pos.length / 3,
      indexCount: this.idx.length,
      bounds: { min, max },
    };
  }
}

export function buildTabletopDiorama(theme: DioramaTheme): ProceduralMesh {
  const b = new MeshBuilder();
  b.addCylinder(1.62, 0.16, 48, theme.pedestalTop, theme.pedestalSide, theme.pedestalSide, -0.78, 12);
  // Subtle accent bevel ring
  const ringPts: Vec3[] = [];
  const ringR: number[] = [];
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    ringPts.push([Math.cos(a) * 1.62, -0.7, Math.sin(a) * 1.62]);
    ringR.push(0.025);
  }
  b.addTube(ringPts, ringR, theme.rimColor, 6, true, 16);
  return b.build();
}

function buildLilyCap(): ProceduralMesh {
  const b = new MeshBuilder();
  const topCol = hex('#6FA83B');
  const rimCol = hex('#46681F');
  const underCol = hex('#BDDAA2');
  const veinCol = hex('#95C459');
  const stemCol = hex('#537D25');

  const segs = 36;
  const rRings = [0.06, 0.34, 0.68, 0.98];
  const notchHalf = 0.28; // ~32° V-cutout notch facing front-right
  const startAng = notchHalf;
  const endAng = Math.PI * 2 - notchHalf;
  const topGrid: number[][] = [];
  const botGrid: number[][] = [];

  for (let r = 0; r < rRings.length; r++) {
    const rad = rRings[r];
    const domeY = 0.16 - rad * rad * 0.22 + (r === rRings.length - 1 ? 0.04 : 0);
    const thick = r === rRings.length - 1 ? 0.065 : 0.085;
    const tRow: number[] = [];
    const bRow: number[] = [];
    for (let s = 0; s <= segs; s++) {
      const a = startAng + (s / segs) * (endAng - startAng) + 0.55;
      const wave = r === rRings.length - 1 ? Math.sin(s * 1.1) * 0.015 : 0;
      const x = Math.cos(a) * rad;
      const z = Math.sin(a) * rad;
      const yT = domeY + wave;
      const yB = domeY - thick + wave;
      tRow.push(b.addVertex([x, yT, z], [x * 0.3, 1, z * 0.3], topCol, 26));
      bRow.push(b.addVertex([x, yB, z], [x * 0.2, -1, z * 0.2], underCol, 12));
    }
    topGrid.push(tRow);
    botGrid.push(bRow);
  }

  for (let r = 0; r < rRings.length - 1; r++) {
    for (let s = 0; s < segs; s++) {
      b.addTri(topGrid[r][s], topGrid[r][s + 1], topGrid[r + 1][s + 1]);
      b.addTri(topGrid[r][s], topGrid[r + 1][s + 1], topGrid[r + 1][s]);
      b.addTri(botGrid[r][s], botGrid[r + 1][s + 1], botGrid[r][s + 1]);
      b.addTri(botGrid[r][s], botGrid[r + 1][s], botGrid[r + 1][s + 1]);
    }
  }

  // Outer rim thickness + notch side walls
  const lastR = rRings.length - 1;
  for (let s = 0; s < segs; s++) {
    b.addTri(topGrid[lastR][s], topGrid[lastR][s + 1], botGrid[lastR][s + 1]);
    b.addTri(topGrid[lastR][s], botGrid[lastR][s + 1], botGrid[lastR][s]);
  }
  for (let r = 0; r < lastR; r++) {
    b.addTri(topGrid[r][0], topGrid[r + 1][0], botGrid[r + 1][0]);
    b.addTri(topGrid[r][0], botGrid[r + 1][0], botGrid[r][0]);
    b.addTri(topGrid[r][segs], botGrid[r + 1][segs], topGrid[r + 1][segs]);
    b.addTri(topGrid[r][segs], botGrid[r][segs], botGrid[r + 1][segs]);
  }

  // 7 raised radial veins across top surface
  for (let v = 0; v < 7; v++) {
    const a = startAng + ((v + 0.5) / 7) * (endAng - startAng) + 0.55;
    const pts: Vec3[] = [];
    const rs: number[] = [];
    for (let k = 0; k <= 5; k++) {
      const rr = 0.08 + (k / 5) * 0.84;
      const y = 0.165 - rr * rr * 0.22 + (k === 5 ? 0.025 : 0);
      pts.push([Math.cos(a) * rr, y, Math.sin(a) * rr]);
      rs.push(0.022 - k * 0.002);
    }
    b.addTube(pts, rs, veinCol, 6, false, 18);
  }

  // Small curved stem nub underneath (visible from side/back angles)
  b.addTube(
    [
      [0, 0.08, 0],
      [-0.04, -0.1, 0.03],
      [-0.12, -0.26, 0.06],
    ],
    [0.055, 0.042, 0.032],
    stemCol,
    8,
    false,
    14
  );

  // Subtle decorative edge trim bead
  const capRing: Vec3[] = [];
  const capRad: number[] = [];
  for (let s = 0; s <= segs; s++) {
    const a = startAng + (s / segs) * (endAng - startAng) + 0.55;
    capRing.push([Math.cos(a) * 0.98, -0.045, Math.sin(a) * 0.98]);
    capRad.push(0.02);
  }
  b.addTube(capRing, capRad, rimCol, 5, false, 16);

  return b.build();
}

function buildStrawHat(): ProceduralMesh {
  const b = new MeshBuilder();
  const strawTop = hex('#FFE394');
  const strawDeep = hex('#E0B957');
  const strawUnder = hex('#D8B452');
  const bandCol = hex('#F5A7AC');
  const bandDark = hex('#D67D84');

  // Sculpted lathe profile: closed top apex -> drooping brim -> hollow underside
  const profile: { r: number; y: number; c: Vec3; s: number }[] = [
    { r: 0.0, y: 0.57, c: strawTop, s: 14 },
    { r: 0.24, y: 0.55, c: strawTop, s: 14 },
    { r: 0.44, y: 0.49, c: strawTop, s: 14 },
    { r: 0.52, y: 0.34, c: strawDeep, s: 12 },
    { r: 0.55, y: 0.14, c: strawTop, s: 12 },
    { r: 0.62, y: 0.04, c: strawTop, s: 12 },
    { r: 0.96, y: -0.04, c: strawTop, s: 14 },
    { r: 1.18, y: -0.14, c: strawDeep, s: 14 },
    { r: 1.19, y: -0.18, c: strawUnder, s: 10 },
    { r: 0.92, y: -0.09, c: strawUnder, s: 8 },
    { r: 0.54, y: -0.01, c: strawUnder, s: 8 },
    { r: 0.48, y: 0.28, c: strawUnder, s: 6 },
  ];

  const segs = 40;
  const rings: number[][] = [];
  for (let p = 0; p < profile.length; p++) {
    const pt = profile[p];
    const prev = profile[Math.max(0, p - 1)];
    const next = profile[Math.min(profile.length - 1, p + 1)];
    const dr = next.r - prev.r;
    const dy = next.y - prev.y;
    const ring: number[] = [];
    for (let s = 0; s < segs; s++) {
      const a = (s / segs) * Math.PI * 2;
      const weave = Math.sin(s * 8 + p * 2.5) * 0.008;
      const rad = pt.r + weave;
      const x = Math.cos(a) * rad;
      const z = Math.sin(a) * rad;
      const nx = Math.cos(a) * (-dy);
      const nz = Math.sin(a) * (-dy);
      ring.push(b.addVertex([x, pt.y, z], [nx, dr, nz], pt.c, pt.s));
    }
    rings.push(ring);
  }
  for (let p = 0; p < profile.length - 1; p++) {
    for (let s = 0; s < segs; s++) {
      const n = (s + 1) % segs;
      b.addTri(rings[p][s], rings[p][n], rings[p + 1][n]);
      b.addTri(rings[p][s], rings[p + 1][n], rings[p + 1][s]);
    }
  }

  // Concentric weave ridges on brim
  for (const rr of [0.76, 0.94, 1.1]) {
    const pts: Vec3[] = [];
    const rs: number[] = [];
    const yy = -0.04 - (rr - 0.62) * 0.18 + 0.02;
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      pts.push([Math.cos(a) * rr, yy, Math.sin(a) * rr]);
      rs.push(0.015);
    }
    b.addTube(pts, rs, strawDeep, 5, true, 12);
  }

  // Pastel pink wrap-around ribbon band
  const bandPts: Vec3[] = [];
  const bandR: number[] = [];
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    bandPts.push([Math.cos(a) * 0.565, 0.14, Math.sin(a) * 0.565]);
    bandR.push(0.055);
  }
  b.addTube(bandPts, bandR, bandCol, 8, true, 24, 1.35);

  // Rear bow knot & trailing ribbon tails (visible clearly when rotated 180°)
  b.addTube(
    [
      [-0.22, 0.16, -0.62],
      [-0.08, 0.14, -0.60],
      [0, 0.14, -0.62],
      [0.08, 0.14, -0.60],
      [0.22, 0.16, -0.62],
    ],
    [0.052, 0.064, 0.048, 0.064, 0.052],
    bandCol,
    8,
    false,
    24
  );
  b.addTube(
    [
      [-0.02, 0.10, -0.64],
      [-0.14, -0.02, -0.82],
      [-0.22, -0.10, -0.98],
    ],
    [0.036, 0.034, 0.030],
    bandDark,
    6,
    false,
    20,
    0.45
  );
  b.addTube(
    [
      [0.02, 0.10, -0.64],
      [0.14, -0.02, -0.82],
      [0.22, -0.10, -0.98],
    ],
    [0.036, 0.034, 0.030],
    bandDark,
    6,
    false,
    20,
    0.45
  );

  return b.build();
}

function buildLotusCrown(): ProceduralMesh {
  const b = new MeshBuilder();
  const baseGreen = hex('#6E9938');
  const outerPink = hex('#F5A7AC');
  const outerLight = hex('#FBC6CA');
  const innerCream = hex('#FFF5F2');
  const innerPink = hex('#F7B8BE');
  const goldCol = hex('#FFE394');

  // Sculpted green sepal base pad
  b.addCylinder(0.62, 0.12, 24, baseGreen, hex('#4D7421'), hex('#46681F'), -0.16, 18);

  // 8 overlapping outer cupped pink petals
  for (let i = 0; i < 8; i++) {
    const yaw = (i / 8) * Math.PI * 2;
    b.addCuppedPetal(yaw, 0.26, 0.72, 0.28, -0.34, 0.14, 0.045, outerPink, outerLight, 24);
  }

  // 6 upright overlapping inner cream-pink petals
  for (let i = 0; i < 6; i++) {
    const yaw = (i / 6) * Math.PI * 2 + 0.26;
    b.addCuppedPetal(yaw, 0.19, 0.52, 0.23, -0.68, 0.15, 0.04, innerPink, innerCream, 28);
  }

  // Golden stamen dome & raised dots (kept inside inner petals to prevent Z-fighting)
  b.addCylinder(0.15, 0.16, 18, goldCol, hex('#E5BC4F'), hex('#C99A2E'), 0.05, 34);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const x = Math.cos(a);
    const z = Math.sin(a);
    b.addTube(
      [
        [x * 0.10, 0.08, z * 0.10],
        [x * 0.15, 0.23, z * 0.15],
      ],
      [0.018, 0.028],
      goldCol,
      6,
      false,
      36
    );
  }

  return b.build();
}

function buildLeafScarf(): ProceduralMesh {
  const b = new MeshBuilder();
  const darkLeaf = hex('#5C872D');
  const brightLeaf = hex('#95C459');
  const veinCol = hex('#46681F');

  // 360° cozy green collar wrap
  const collarPts: Vec3[] = [];
  const collarR: number[] = [];
  const count = 32;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const droop = Math.cos(a) * -0.06;
    collarPts.push([Math.cos(a) * 0.72, 0.06 + droop, Math.sin(a) * 0.62]);
    collarR.push(0.145 + (Math.sin(a * 2) * 0.01));
  }
  b.addTube(collarPts, collarR, darkLeaf, 10, true, 16, 0.9);

  // Subtle folded rear knot seam (clearly detailed at 180°)
  b.addTube(
    [
      [-0.22, 0.06, -0.66],
      [0, 0.1, -0.7],
      [0.22, 0.06, -0.66],
    ],
    [0.08, 0.095, 0.08],
    brightLeaf,
    8,
    false,
    18
  );

  // Front knot bulge + draped sculpted leaf tail
  b.addTube(
    [
      [0.14, -0.02, 0.56],
      [0.24, -0.14, 0.64],
    ],
    [0.14, 0.13],
    brightLeaf,
    10,
    false,
    22
  );
  // Thick sculpted leaf blade tail hanging down from front knot
  b.addCuppedPetal(0.32, 0.58, 0.66, 0.22, 1.38, 0.08, 0.055, darkLeaf, brightLeaf, 22);
  // Central leaf vein along hanging tail
  b.addTube(
    [
      [0.22, -0.12, 0.64],
      [0.32, -0.34, 0.72],
      [0.42, -0.58, 0.76],
    ],
    [0.02, 0.018, 0.012],
    veinCol,
    6,
    false,
    20
  );

  return b.build();
}

function buildPinkScarf(): ProceduralMesh {
  const b = new MeshBuilder();
  const pinkMain = hex('#F5A7AC');
  const pinkEdge = hex('#D67D84');
  const pinkCream = hex('#FCE8E7');

  // 360° knit collar wrap
  const collarPts: Vec3[] = [];
  const collarR: number[] = [];
  const count = 36;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    collarPts.push([Math.cos(a) * 0.74, 0.08 + Math.cos(a) * -0.05, Math.sin(a) * 0.64]);
    collarR.push(0.15);
  }
  b.addTube(collarPts, collarR, pinkMain, 10, true, 16, 0.85);

  // Cream upper piping ridge
  const pipePts: Vec3[] = [];
  const pipeR: number[] = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    pipePts.push([Math.cos(a) * 0.72, 0.21 + Math.cos(a) * -0.05, Math.sin(a) * 0.62]);
    pipeR.push(0.03);
  }
  b.addTube(pipePts, pipeR, pinkCream, 6, true, 18);

  // Draped front scarf end with thickness
  const tailPts: Vec3[] = [
    [0.24, -0.02, 0.64],
    [0.28, -0.24, 0.72],
    [0.34, -0.46, 0.78],
  ];
  b.addTube(tailPts, [0.13, 0.145, 0.155], pinkMain, 8, false, 18, 0.42);
  // Fringe tabs at end of tail
  for (let f = -1; f <= 1; f++) {
    b.addTube(
      [
        [0.34 + f * 0.09, -0.48, 0.78],
        [0.36 + f * 0.1, -0.62, 0.8],
      ],
      [0.024, 0.02],
      pinkEdge,
      5,
      false,
      14
    );
  }

  // Rear pleat detail visible when rotated 180°
  b.addTube(
    [
      [-0.24, 0.08, -0.68],
      [0, 0.04, -0.74],
      [0.24, 0.08, -0.68],
    ],
    [0.06, 0.075, 0.06],
    pinkEdge,
    8,
    false,
    18
  );

  return b.build();
}

function addPinHardwareBack(b: MeshBuilder, brassCol: Vec3) {
  // Rear horizontal safety-pin bar, hinge, and catch (visible at 180°)
  b.addTube(
    [
      [-0.48, -0.14, 0],
      [0.48, -0.14, 0],
    ],
    [0.042, 0.042],
    brassCol,
    8,
    false,
    60
  );
  b.addTube(
    [
      [-0.48, -0.2, 0],
      [-0.48, -0.06, 0],
    ],
    [0.07, 0.07],
    brassCol,
    8,
    false,
    64
  );
  b.addTube(
    [
      [0.48, -0.2, 0],
      [0.48, -0.06, 0],
    ],
    [0.065, 0.065],
    brassCol,
    8,
    false,
    64
  );
}

function buildLeafPin(): ProceduralMesh {
  const b = new MeshBuilder();
  const creamCol = hex('#FFFDF8');
  const sageCol = hex('#6E9938');
  const brightLeaf = hex('#95C459');
  const brassCol = hex('#D8B452');

  // Thick circular enamel badge disc facing +Y initially, rotated upright to +Z
  b.addCylinder(0.76, 0.16, 36, creamCol, sageCol, hex('#CFD8C2'), 0, 54);
  // Raised green outer rim bezel
  const rimPts: Vec3[] = [];
  const rimR: number[] = [];
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    rimPts.push([Math.cos(a) * 0.74, 0.08, Math.sin(a) * 0.74]);
    rimR.push(0.062);
  }
  b.addTube(rimPts, rimR, sageCol, 8, true, 48);

  // Raised 3D green leaf emblem on front face (+Y)
  b.addCuppedPetal(-0.45, -0.22, 0.66, 0.25, -0.08, 0.12, 0.06, sageCol, brightLeaf, 42);
  b.addTube(
    [
      [-0.22, 0.13, 0.24],
      [0.14, 0.16, -0.18],
    ],
    [0.025, 0.015],
    hex('#46681F'),
    6,
    false,
    36
  );

  // Rear brass clasp hardware (-Y before rotation -> -Z after rotation)
  addPinHardwareBack(b, brassCol);

  // Stand upright facing camera (+Z) with slight charming back tilt
  b.rotateAllX(Math.PI / 2 - 0.1, 0.04);
  return b.build();
}

function buildStarPin(): ProceduralMesh {
  const b = new MeshBuilder();
  const goldCol = hex('#FFE394');
  const antiqueGold = hex('#B68B1E');
  const bronzeCol = hex('#7C5A12');
  const brassCol = hex('#D8B452');

  b.addCylinder(0.78, 0.16, 36, goldCol, antiqueGold, hex('#D6B152'), 0, 68);
  const rimPts: Vec3[] = [];
  const rimR: number[] = [];
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    rimPts.push([Math.cos(a) * 0.76, 0.08, Math.sin(a) * 0.76]);
    rimR.push(0.06);
  }
  b.addTube(rimPts, rimR, antiqueGold, 8, true, 72);

  // Raised faceted 3D 5-point compass star front relief (catchlight highlights!)
  const apex: Vec3 = [0, 0.26, 0];
  const outerR = 0.56;
  const innerR = 0.24;
  const baseY = 0.09;
  const starPts: Vec3[] = [];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 === 0 ? outerR : innerR;
    starPts.push([Math.cos(a) * r, baseY, Math.sin(a) * r]);
  }
  for (let i = 0; i < 10; i++) {
    const p1 = starPts[i];
    const p2 = starPts[(i + 1) % 10];
    b.addFlatTri(apex, p2, p1, i % 2 === 0 ? bronzeCol : hex('#4A3406'), 88);
  }

  addPinHardwareBack(b, brassCol);
  b.rotateAllX(Math.PI / 2 - 0.1, 0.04);
  return b.build();
}

export function isWearable3DId(id: string | null | undefined): id is Wearable3DId {
  return (
    id === 'hat-lily' ||
    id === 'hat-sun' ||
    id === 'hat-lotus' ||
    id === 'leaf-scarf' ||
    id === 'pink-scarf' ||
    id === 'leaf-pin' ||
    id === 'star-pin'
  );
}

export function buildWearable3DMesh(id: Wearable3DId): ProceduralMesh {
  switch (id) {
    case 'hat-lily':
      return buildLilyCap();
    case 'hat-sun':
      return buildStrawHat();
    case 'hat-lotus':
      return buildLotusCrown();
    case 'leaf-scarf':
      return buildLeafScarf();
    case 'pink-scarf':
      return buildPinkScarf();
    case 'leaf-pin':
      return buildLeafPin();
    case 'star-pin':
      return buildStarPin();
  }
}
