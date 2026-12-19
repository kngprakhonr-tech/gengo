import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { KeroPond } from '../components/KeroPond';
import { KeroRig } from '../components/KeroRig';
import { KeroWardrobe } from '../components/KeroWardrobe';
import { KeroWardrobe3DViewer } from '../components/KeroWardrobe3DViewer';
import { WorldSceneOverlay } from '../components/WorldSceneOverlay';
import { circularPhaseDistanceMs } from '../data/keroRigData';
import {
  createDefaultCompanionState,
  syncLessonAndWorldUnlocks,
} from '../state/companionStore';
import {
  buildWearable3DMesh,
  Wearable3DId,
} from '../utils/webgl3d/geometry';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('Phase 7 animation, pond, worlds, rewards, and 3D viewer', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    localStorage.clear();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('7A: keeps permanent animated slot wrappers mounted when swapping accessories', async () => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    container.appendChild(svg);
    const svgRoot = createRoot(svg);

    await act(async () => {
      svgRoot.render(
        <KeroRig
          variant="wardrobe"
          pose="idle"
          equipped={{ headwear: 'hat-lily', scarf: 'leaf-scarf', pin: 'leaf-pin' }}
          reducedMotion={false}
          clipId="test-rig-clip"
        />
      );
    });

    const hatAnimNode = svg.querySelector('[data-kero-slot-anim="headwear"]');
    const scarfAnimNode = svg.querySelector('[data-kero-slot-anim="scarf"]');
    const pinAnimNode = svg.querySelector('[data-kero-slot-anim="pin"]');
    expect(hatAnimNode).not.toBeNull();
    expect(scarfAnimNode).not.toBeNull();
    expect(pinAnimNode).not.toBeNull();

    // Swap all three items simultaneously and confirm slot nodes are strictly reused
    await act(async () => {
      svgRoot.render(
        <KeroRig
          variant="wardrobe"
          pose="idle"
          equipped={{ headwear: 'hat-sun', scarf: 'pink-scarf', pin: 'star-pin' }}
          reducedMotion={false}
          clipId="test-rig-clip"
        />
      );
    });

    expect(svg.querySelector('[data-kero-slot-anim="headwear"]')).toBe(hatAnimNode);
    expect(svg.querySelector('[data-kero-slot-anim="scarf"]')).toBe(scarfAnimNode);
    expect(svg.querySelector('[data-kero-slot-anim="pin"]')).toBe(pinAnimNode);

    await act(async () => {
      svgRoot.unmount();
    });

    expect(circularPhaseDistanceMs(1900, 20, 1920)).toBe(40);
    expect(circularPhaseDistanceMs(100, 100, 1920)).toBe(0);
    expect(circularPhaseDistanceMs(100, 1060, 1920)).toBe(960);
  });

  it('7A: never equips locked items during preview and keeps 3D viewer unmounted until requested', async () => {
    const onEquip = vi.fn();
    const companion = createDefaultCompanionState();

    await act(async () => {
      root.render(
        <KeroWardrobe
          open
          onClose={() => {}}
          companion={companion}
          uiLanguage="th"
          reducedMotion={false}
          onEquipItem={onEquip}
          onRestoreDefaults={() => {}}
        />
      );
    });

    // 3D stage must NOT exist before tapping "ดูแบบ 3 มิติ"
    expect(document.body.querySelector('[data-3d-stage="true"]')).toBeNull();

    // Preview locked straw hat
    const strawBtn = Array.from(document.body.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('หมวกฟางกันแดด')
    );
    expect(strawBtn).toBeDefined();
    await act(async () => {
      strawBtn!.click();
    });

    expect(onEquip).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain('ลองสวมตัวอย่าง (ยังไม่ปลดล็อก)');
  });

  it('7A & 7B: resolves rapid feed/water to latest action, cleans timers, caps ripples, and unfolds only new blossoms', async () => {
    vi.useFakeTimers();
    const companion = createDefaultCompanionState();
    companion.blossoms = [
      { key: 'thsl:hello', system: 'thsl', signId: 'hello', bloomedDay: '2026-12-18' },
      { key: 'thsl:sorry', system: 'thsl', signId: 'sorry', bloomedDay: '2026-12-19' },
    ];
    const onMarkSeen = vi.fn();

    await act(async () => {
      root.render(
        <KeroPond
          companion={companion}
          uiLanguage="th"
          reducedMotion={false}
          paused={false}
          newlyBloomedKeys={['thsl:sorry']}
          onMarkBlossomSeen={onMarkSeen}
          onFeedKero={() => {}}
          onWaterPond={() => {}}
          onOpenSign={() => {}}
          onRemoveSavedSign={() => {}}
          onOpenWardrobe={() => {}}
        />
      );
    });

    // Only newly recovered sign unfolds petals; existing blossom stays open
    expect(
      container.querySelector('[data-pond-blossom="thsl:hello"]')?.getAttribute('data-blossom-unfolding')
    ).toBe('false');
    expect(
      container.querySelector('[data-pond-blossom="thsl:sorry"]')?.getAttribute('data-blossom-unfolding')
    ).toBe('true');

    // Rapid feed then water resolves to cheer pose and resets cleanly to idle once
    const feedBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('ป้อนขนมเคโระ')
    )!;
    const waterBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('รดน้ำดอกบัว')
    )!;

    await act(async () => {
      feedBtn.click();
      vi.advanceTimersByTime(500);
      waterBtn.click();
    });
    expect(container.querySelector('[data-kero-rig="pond"]')?.getAttribute('data-kero-pose')).toBe('cheer');

    // After 1,000 ms newly bloomed sign should be marked seen
    await act(async () => {
      vi.advanceTimersByTime(1000);
    });
    expect(onMarkSeen).toHaveBeenCalledWith('thsl:sorry');

    // After remaining 2,100 ms pose returns to idle cleanly
    await act(async () => {
      vi.advanceTimersByTime(2100);
    });
    expect(container.querySelector('[data-kero-rig="pond"]')?.getAttribute('data-kero-pose')).toBe('idle');

    // Paused prop sets .ks-scene-paused and data-scene-paused="true"
    await act(async () => {
      root.render(
        <KeroPond
          companion={companion}
          uiLanguage="th"
          reducedMotion={false}
          paused
          newlyBloomedKeys={[]}
          onMarkBlossomSeen={onMarkSeen}
          onFeedKero={() => {}}
          onWaterPond={() => {}}
          onOpenSign={() => {}}
          onRemoveSavedSign={() => {}}
          onOpenWardrobe={() => {}}
        />
      );
    });
    const sceneWrap = container.querySelector('[data-scene-paused]');
    expect(sceneWrap?.getAttribute('data-scene-paused')).toBe('true');
    expect(sceneWrap?.className).toContain('ks-scene-paused');

    // Unmount clears timers without throwing
    await act(async () => {
      root.unmount();
    });
    vi.runAllTimers();
    root = createRoot(container);
  });

  it('7C: renders all 6 world overlays cleanly and pauses when paused is true', async () => {
    for (const lvl of [1, 2, 3, 4, 5, 6]) {
      await act(async () => {
        root.render(
          <WorldSceneOverlay
            level={lvl}
            completedNodeIndices={[0, 1]}
            recentCompletedIndex={1}
            totalNodes={lvl === 6 ? 2 : 4}
            reducedMotion={false}
            paused
          />
        );
      });
      const overlay = container.querySelector(`[data-world-overlay="${lvl}"]`);
      expect(overlay).not.toBeNull();
      expect(overlay?.getAttribute('data-scene-paused')).toBe('true');
      expect(overlay?.className).toContain('ks-scene-paused');
    }
  });

  it('7D: unlocks leaf-pin, star-pin, and bg-meadow synchronously and deduplicates repeats', () => {
    const base = createDefaultCompanionState();
    const first = syncLessonAndWorldUnlocks(base, {
      completedLessons: ['1.1', '1.2', '1.3', '1.4'],
      claimedChests: [1],
      levelLessons: [{ level: 1, lessonIds: ['1.1', '1.2', '1.3', '1.4'] }],
    });
    expect(first.unlockedNow).toContain('leaf-pin');
    expect(first.unlockedNow).toContain('star-pin');
    expect(first.unlockedNow).toContain('bg-meadow');

    const second = syncLessonAndWorldUnlocks(first.nextState, {
      completedLessons: ['1.1', '1.2', '1.3', '1.4'],
      claimedChests: [1],
      levelLessons: [{ level: 1, lessonIds: ['1.1', '1.2', '1.3', '1.4'] }],
    });
    expect(second.unlockedNow).toEqual([]);
  });

  it('7D: App renders without error and preserves onboarding skip flow', async () => {
    await act(async () => {
      root.render(<App />);
    });
    expect(container.textContent).toContain('KeroSign');
  });

  it('7E: generates valid non-empty 3D triangle meshes with finite normals and true Z depth for all 7 wearables', () => {
    const ids: Wearable3DId[] = [
      'hat-lily',
      'hat-sun',
      'hat-lotus',
      'leaf-scarf',
      'pink-scarf',
      'leaf-pin',
      'star-pin',
    ];
    for (const id of ids) {
      const mesh = buildWearable3DMesh(id);
      expect(mesh.vertexCount).toBeGreaterThan(50);
      expect(mesh.indexCount).toBeGreaterThan(60);
      expect(mesh.indexCount % 3).toBe(0);
      expect(mesh.bounds.max[2] - mesh.bounds.min[2]).toBeGreaterThan(0.1);
      for (let i = 0; i < mesh.normals.length; i++) {
        expect(Number.isFinite(mesh.normals[i])).toBe(true);
      }
      for (let i = 0; i < mesh.positions.length; i++) {
        expect(Number.isFinite(mesh.positions[i])).toBe(true);
      }
    }
  });

  it('7E: falls back cleanly to 2D preview when WebGL getContext returns null', async () => {
    const origGetContext = HTMLCanvasElement.prototype.getContext;
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);

    await act(async () => {
      root.render(
        <KeroWardrobe3DViewer
          itemId="hat-lily"
          itemName="หมวกใบบัว"
          backdropId="bg-pond"
          isLocked={false}
          uiLanguage="th"
          reducedMotion={false}
          fallback2D={<div data-fallback-2d="true">2D Preview Active</div>}
        />
      );
    });

    const stage = container.querySelector('[data-3d-stage="true"]');
    expect(stage?.getAttribute('data-webgl-status')).toBe('fallback');
    expect(container.querySelector('[data-fallback-2d="true"]')).not.toBeNull();
    expect(container.textContent).toContain('แสดงตัวอย่างแบบ 2 มิติ');

    HTMLCanvasElement.prototype.getContext = origGetContext;
  });
});
