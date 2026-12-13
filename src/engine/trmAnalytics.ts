import { lessonCurriculum } from '../data/lessonCurriculum';
import { findKhmerKeyByOutput } from '../data/keyboardMap';

export type TrmLayer = 'normal' | 'shift' | 'altgr' | 'coeng';

export type TrmKeyStat = {
  id: string; // `${code}:${layer}`
  code: string;
  layer: TrmLayer;
  glyph: string;
  keyHint: string;
  hits: number;
  errors: number;
  totalLatencyMs: number;
  avgLatencyMs: number;
  errorRate: number;
};

export type SessionMetricPoint = {
  timestamp: string;
  stageId: string;
  label: string;
  cpm: number;
  accuracy: number;
  mode: 'curriculum' | 'weak-drill' | 'arena';
};

export type TrmStoreData = {
  keyStats: Record<string, TrmKeyStat>;
  sessions: SessionMetricPoint[];
  maxComboAchieved: number;
  coengMasteredCount: number;
  highAccuracyRuns: number;
  bestCpmWith90Acc: number;
};

export type HeatmapTier = 'fast' | 'medium' | 'weak' | 'unseen';

const TRM_STORAGE_KEY = 'kta_v2_trm_analytics';
const MAX_SESSIONS = 30;
const MIN_LATENCY_MS = 40;
const MAX_LATENCY_MS = 5000;

function createEmptyData(): TrmStoreData {
  return {
    keyStats: {},
    sessions: [],
    maxComboAchieved: 0,
    coengMasteredCount: 0,
    highAccuracyRuns: 0,
    bestCpmWith90Acc: 0,
  };
}

function safeGetStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // ignore
  }
  return null;
}

export function getHeatmapTier(stat: TrmKeyStat | null | undefined): HeatmapTier {
  if (!stat || stat.hits + stat.errors === 0) return 'unseen';
  if (stat.errorRate > 0.2 || stat.avgLatencyMs > 1050) return 'weak';
  if (stat.errorRate > 0.08 || stat.avgLatencyMs > 550) return 'medium';
  return 'fast';
}

export function computeWeaknessScore(stat: TrmKeyStat): number {
  const attempts = stat.hits + stat.errors;
  if (attempts === 0) return 0;
  return Math.round(stat.errorRate * 1400 + stat.avgLatencyMs);
}

export function getTopWeakKeys(data: TrmStoreData, limit = 5): TrmKeyStat[] {
  return Object.values(data.keyStats)
    .filter((s) => s.hits + s.errors > 0)
    .sort((a, b) => computeWeaknessScore(b) - computeWeaknessScore(a))
    .slice(0, limit);
}

/**
 * Generates a dynamic 60-second Khmer drill targeting the student's weakest keys/clusters.
 * Pulls authentic Khmer words from lessonCurriculum.ts containing those glyphs, with clean fallbacks.
 */
export function generateWeakKeysDrill(
  weakKeys: TrmKeyStat[],
  itemCount = 24,
): string[] {
  const targetGlyphs = weakKeys
    .map((k) => k.glyph)
    .filter((g) => g && g !== '␣' && g !== 'ZWSP' && !g.includes('·'));

  // Build per-weak-key buckets so the #1 weakest key always leads round-robin
  const buckets: string[][] = targetGlyphs.map(() => []);
  const seenGlobal = new Set<string>();

  if (targetGlyphs.length > 0) {
    for (const world of lessonCurriculum) {
      for (const level of world.levels) {
        for (const stage of level.stages) {
          if (stage.practiceMode === 'physical-key') continue;
          for (const item of stage.items) {
            const len = [...item].length;
            if (len < 2 || len > 14 || item.includes(' ')) continue;
            for (let b = 0; b < targetGlyphs.length; b++) {
              if (buckets[b].length < 8 && item.includes(targetGlyphs[b])) {
                if (!buckets[b].includes(item)) {
                  buckets[b].push(item);
                }
              }
            }
          }
        }
      }
    }

    // Ensure every weak key bucket has at least one valid syllable fallback
    for (let b = 0; b < targetGlyphs.length; b++) {
      if (buckets[b].length === 0) {
        const g = targetGlyphs[b];
        const isCombining = /^[\u17B6-\u17D3\u17DD]/u.test(g);
        const candidate = isCombining ? `ក${g}` : g.length === 1 ? `${g}ា` : g;
        const valid = [...candidate].every(
          (ch) => ch === '\u17D2' || Boolean(findKhmerKeyByOutput(ch)),
        );
        if (valid) buckets[b].push(candidate);
      }
    }
  }

  // Round-robin interleave buckets in priority order (weakest key first)
  const pool: string[] = [];
  const maxDepth = Math.max(0, ...buckets.map((b) => b.length));
  for (let d = 0; d < maxDepth; d++) {
    for (let b = 0; b < buckets.length; b++) {
      const candidate = buckets[b][d];
      if (candidate && !seenGlobal.has(candidate)) {
        seenGlobal.add(candidate);
        pool.push(candidate);
      }
    }
  }

  const fallbackWords = [
    'សាលា',
    'កុមារ',
    'ភាសា',
    'ខ្មែរ',
    'ត្រា',
    'គ្រូ',
    'កម្ពុជា',
    'រៀនសូត្រ',
    'ប្រទេស',
    'សន្តិភាព',
    'ដំណើរ',
    'មិត្តភក្តិ',
  ];

  const source = pool.length > 0 ? pool : fallbackWords;
  const result: string[] = [];
  for (let i = 0; i < itemCount; i++) {
    result.push(source[i % source.length]);
  }
  return result;
}

export class TrmAnalyticsStore {
  private memory: TrmStoreData = createEmptyData();

  load(): TrmStoreData {
    const storage = safeGetStorage();
    if (!storage) return this.memory;
    try {
      const raw = storage.getItem(TRM_STORAGE_KEY);
      if (!raw) return createEmptyData();
      const parsed = JSON.parse(raw) as Partial<TrmStoreData>;
      return {
        keyStats: parsed.keyStats ?? {},
        sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
        maxComboAchieved: parsed.maxComboAchieved ?? 0,
        coengMasteredCount: parsed.coengMasteredCount ?? 0,
        highAccuracyRuns: parsed.highAccuracyRuns ?? 0,
        bestCpmWith90Acc: parsed.bestCpmWith90Acc ?? 0,
      };
    } catch {
      return createEmptyData();
    }
  }

  private save(data: TrmStoreData): void {
    this.memory = data;
    const storage = safeGetStorage();
    if (storage) {
      try {
        storage.setItem(TRM_STORAGE_KEY, JSON.stringify(data));
      } catch {
        // ignore quota errors
      }
    }
  }

  recordKeystroke(params: {
    code: string;
    layer: TrmLayer;
    glyph: string;
    keyHint: string;
    latencyMs: number;
    isError: boolean;
  }): void {
    const data = this.load();
    const id = `${params.code}:${params.layer}`;
    const clampedLatency = Math.max(
      MIN_LATENCY_MS,
      Math.min(MAX_LATENCY_MS, Math.round(params.latencyMs)),
    );

    const existing = data.keyStats[id] ?? {
      id,
      code: params.code,
      layer: params.layer,
      glyph: params.glyph,
      keyHint: params.keyHint,
      hits: 0,
      errors: 0,
      totalLatencyMs: 0,
      avgLatencyMs: 0,
      errorRate: 0,
    };

    if (params.isError) {
      existing.errors += 1;
    } else {
      existing.hits += 1;
      existing.totalLatencyMs += clampedLatency;
      if (params.layer === 'coeng') {
        data.coengMasteredCount += 1;
      }
    }

    const total = existing.hits + existing.errors;
    existing.avgLatencyMs =
      existing.hits > 0
        ? Math.round(existing.totalLatencyMs / existing.hits)
        : Math.max(existing.avgLatencyMs, clampedLatency);
    existing.errorRate = total > 0 ? existing.errors / total : 0;
    existing.glyph = params.glyph;
    existing.keyHint = params.keyHint;

    data.keyStats[id] = existing;
    this.save(data);
  }

  recordCombo(combo: number): void {
    const data = this.load();
    if (combo > data.maxComboAchieved) {
      data.maxComboAchieved = combo;
      this.save(data);
    }
  }

  recordSession(point: Omit<SessionMetricPoint, 'timestamp'>): void {
    const data = this.load();
    const entry: SessionMetricPoint = {
      ...point,
      timestamp: new Date().toISOString(),
    };
    data.sessions = [...data.sessions, entry].slice(-MAX_SESSIONS);
    if (point.accuracy >= 95) {
      data.highAccuracyRuns += 1;
    }
    if (point.accuracy >= 90 && point.cpm > data.bestCpmWith90Acc) {
      data.bestCpmWith90Acc = point.cpm;
    }
    this.save(data);
  }

  clear(): void {
    this.memory = createEmptyData();
    const storage = safeGetStorage();
    if (storage) {
      try {
        storage.removeItem(TRM_STORAGE_KEY);
      } catch {
        // ignore
      }
    }
  }
}

export const trmAnalytics = new TrmAnalyticsStore();
