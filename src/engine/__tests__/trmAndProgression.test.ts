import { describe, expect, it } from 'vitest';
import {
  buildAdventureWorlds,
  isWorldComplete,
  isWorldUnlocked,
} from '../../data/adventureWorlds';
import { evaluateCulturalBadges } from '../../data/badges';
import {
  KHMER_CHALLENGE_PRESETS,
  normalizeCustomKhmerText,
} from '../../data/challengeTexts';
import { findKhmerKeyByOutput } from '../../data/keyboardMap';
import {
  generateWeakKeysDrill,
  getHeatmapTier,
  getTopWeakKeys,
  TrmAnalyticsStore,
} from '../trmAnalytics';
import { LocalStorageProgressStore } from '../../storage/progressStore';

describe('Mario-Style TRM Analytics', () => {
  it('records Normal, Shift, AltGr, and Coeng keystrokes with clamped latency and heatmap tiers', () => {
    const trm = new TrmAnalyticsStore();
    trm.clear();

    // Fast normal key
    trm.recordKeystroke({
      code: 'KeyK',
      layer: 'normal',
      glyph: 'ក',
      keyHint: 'K',
      latencyMs: 280,
      isError: false,
    });
    // Medium shift key
    trm.recordKeystroke({
      code: 'KeyF',
      layer: 'shift',
      glyph: 'ធ',
      keyHint: 'Shift+F',
      latencyMs: 780,
      isError: false,
    });
    // Slow / error-prone Coeng cluster (clamped from 15000ms -> 5000ms)
    trm.recordKeystroke({
      code: 'KeyR',
      layer: 'coeng',
      glyph: '្រ',
      keyHint: 'J+R',
      latencyMs: 15000,
      isError: false,
    });
    trm.recordKeystroke({
      code: 'KeyR',
      layer: 'coeng',
      glyph: '្រ',
      keyHint: 'J+R',
      latencyMs: 1200,
      isError: true,
    });

    const data = trm.load();
    expect(getHeatmapTier(data.keyStats['KeyK:normal'])).toBe('fast');
    expect(getHeatmapTier(data.keyStats['KeyF:shift'])).toBe('medium');
    expect(getHeatmapTier(data.keyStats['KeyR:coeng'])).toBe('weak');
    expect(data.keyStats['KeyR:coeng'].avgLatencyMs).toBe(5000);
    expect(data.coengMasteredCount).toBe(1);

    const weakest = getTopWeakKeys(data, 5);
    expect(weakest[0].id).toBe('KeyR:coeng');

    const drill = generateWeakKeysDrill(weakest, 12);
    expect(drill).toHaveLength(12);
    expect(drill.some((w) => w.includes('្រ'))).toBe(true);
  });
});

describe('Adventure Map Progression & Cultural Badges', () => {
  it('unlocks World 2 only when World 1 has normalCompleted >= 8 && bossCompleted', () => {
    const store = new LocalStorageProgressStore();
    store.clearProgress();

    // Passing only 1 of 3 stages in L1 should NOT mark L1 complete
    store.saveStageResult(
      {
        worldId: 1,
        levelId: 1,
        stageId: 'w1-l1-s1',
        cpm: 45,
        accuracy: 98,
        stars: 3,
        passed: true,
        completedAt: new Date().toISOString(),
      },
      ['w1-l1-s1', 'w1-l1-s2', 'w1-l1-s3'],
    );
    let worlds = buildAdventureWorlds(store.getLessonProgressRecords());
    expect(worlds[0].normalCompleted).toBe(0);
    expect(isWorldUnlocked(2, worlds)).toBe(false);

    // Complete all 8 normal levels + boss in World 1
    for (let lvl = 1; lvl <= 8; lvl++) {
      store.saveStageResult({
        worldId: 1,
        levelId: lvl,
        stageId: `w1-l${lvl}-s1`,
        cpm: 55,
        accuracy: 97,
        stars: 3,
        passed: true,
        completedAt: new Date().toISOString(),
      });
    }
    worlds = buildAdventureWorlds(store.getLessonProgressRecords());
    expect(worlds[0].normalCompleted).toBe(8);
    expect(isWorldComplete(worlds[0])).toBe(false);
    expect(isWorldUnlocked(2, worlds)).toBe(false);

    store.saveStageResult({
      worldId: 1,
      levelId: 'boss',
      stageId: 'w1-boss-s3',
      cpm: 62,
      accuracy: 98,
      stars: 3,
      passed: true,
      completedAt: new Date().toISOString(),
    });
    worlds = buildAdventureWorlds(store.getLessonProgressRecords());
    expect(isWorldComplete(worlds[0])).toBe(true);
    expect(isWorldUnlocked(2, worlds)).toBe(true);
  });

  it('unlocks mastery badges for 95%+ accuracy, 10x combo, Coeng mastery, and 60+ CPM', () => {
    const trm = new TrmAnalyticsStore();
    trm.clear();
    trm.recordCombo(12);
    trm.recordSession({
      stageId: 'w3-l4-s1',
      label: 'W3 Clusters',
      cpm: 68,
      accuracy: 96,
      mode: 'curriculum',
    });
    for (let i = 0; i < 25; i++) {
      trm.recordKeystroke({
        code: 'KeyR',
        layer: 'coeng',
        glyph: '្រ',
        keyHint: 'J+R',
        latencyMs: 320,
        isError: false,
      });
    }

    const badges = evaluateCulturalBadges({
      lessonRecords: [],
      bossBadges: [],
      trmData: trm.load(),
    });
    const byId = new Map(badges.map((b) => [b.id, b]));
    expect(byId.get('lotus-precision-95')?.unlocked).toBe(true);
    expect(byId.get('golden-blade-10x')?.unlocked).toBe(true);
    expect(byId.get('coeng-architect')?.unlocked).toBe(true);
    expect(byId.get('phnom-penh-express')?.unlocked).toBe(true);
  });
});

describe('Challenge Arena Proverbs, Stories & Custom Text', () => {
  it('ensures every curated proverb and story character is 100% NiDA-typeable', () => {
    for (const preset of KHMER_CHALLENGE_PRESETS) {
      expect(preset.items.length).toBeGreaterThan(0);
      for (const item of preset.items) {
        const chars = [...item];
        for (let i = 0; i < chars.length; i++) {
          const two = i + 1 < chars.length ? chars[i] + chars[i + 1] : '';
          if (two && findKhmerKeyByOutput(two)) {
            i += 1;
            continue;
          }
          const ch = chars[i];
          const ok = ch === ' ' || ch === '\u17D2' || Boolean(findKhmerKeyByOutput(ch));
          expect(ok, `Unmapped char "${ch}" in preset ${preset.id}`).toBe(true);
        }
      }
    }
  });

  it('normalizes pasted custom teacher Khmer text cleanly', () => {
    const items = normalizeCustomKhmerText('សួស្តី!\n\nកម្ពុជា   ស្រស់ស្អាត។');
    expect(items).toEqual(['សួស្តី!', 'កម្ពុជា ស្រស់ស្អាត។']);
  });
});
