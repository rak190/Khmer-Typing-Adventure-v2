import { useMemo, useState } from 'react';
import {
  Activity,
  Flame,
  Gauge,
  Keyboard,
  Printer,
  Star,
  Target,
  TrendingUp,
  Trophy,
  User,
  Zap,
} from 'lucide-react';
import { buildAdventureWorlds, isWorldComplete } from '../data/adventureWorlds';
import { khmerKeyboardRows, type KhmerKeyboardKey } from '../data/keyboardMap';
import {
  generateWeakKeysDrill,
  getHeatmapTier,
  getTopWeakKeys,
  trmAnalytics,
  type HeatmapTier,
  type TrmKeyStat,
  type TrmLayer,
} from '../engine/trmAnalytics';
import { AppTopNav, type AppView } from '../components/AppTopNav';
import { useLocale } from '../i18n/LocaleContext';
import { progressStore } from '../storage/progressStore';

const STUDENT_NAME_STORAGE_KEY = 'kta_v2_student_name';

export type CustomTypingSession = {
  mode: 'weak-drill' | 'arena';
  titleEn: string;
  titleKh: string;
  items: string[];
  durationSeconds: number;
};

export type ReportCardPageProps = {
  onNavigate: (view: AppView) => void;
  onStartCustomSession: (session: CustomTypingSession) => void;
  totalStars: number;
  maxStars: number;
  unlockedBadgesCount: number;
  totalBadgesCount: number;
};

const LAYER_FILTERS: Array<{ id: 'all' | TrmLayer; label: string }> = [
  { id: 'all', label: 'All Layers' },
  { id: 'normal', label: 'Normal' },
  { id: 'shift', label: 'Shift' },
  { id: 'altgr', label: 'AltGr' },
  { id: 'coeng', label: 'Coeng (្)' },
];

const TIER_STYLES: Record<HeatmapTier, string> = {
  fast: 'border-emerald-400/70 bg-emerald-500/25 text-emerald-100',
  medium: 'border-amber-400/70 bg-amber-500/25 text-amber-100',
  weak: 'border-rose-400/80 bg-rose-500/30 text-rose-100',
  unseen: 'border-slate-700/70 bg-slate-900/70 text-slate-400',
};

function getKeyFlex(key: KhmerKeyboardKey): number {
  switch (key.code) {
    case 'Backspace':
      return 1.85;
    case 'Tab':
    case 'Backslash':
      return 1.4;
    case 'CapsLock':
      return 1.7;
    case 'Enter':
      return 2.1;
    case 'ShiftLeft':
    case 'ShiftRight':
      return 2.25;
    case 'Space':
      return 6;
    case 'ControlLeft':
    case 'ControlRight':
    case 'AltRight':
      return 1.3;
    default:
      return 1;
  }
}

export function ReportCardPage({
  onNavigate,
  onStartCustomSession,
  totalStars,
  maxStars,
  unlockedBadgesCount,
  totalBadgesCount,
}: ReportCardPageProps) {
  const { locale, t } = useLocale();
  const data = useMemo(() => trmAnalytics.load(), []);
  const [layerFilter, setLayerFilter] = useState<'all' | TrmLayer>('all');
  const [inspectedStat, setInspectedStat] = useState<TrmKeyStat | null>(null);
  const [studentName, setStudentName] = useState<string>(() => {
    try {
      return window.localStorage.getItem(STUDENT_NAME_STORAGE_KEY) || 'Student';
    } catch {
      return 'Student';
    }
  });

  const handleStudentNameChange = (name: string) => {
    setStudentName(name);
    try {
      window.localStorage.setItem(STUDENT_NAME_STORAGE_KEY, name);
    } catch {
      // ignore
    }
  };

  const progressionSummary = useMemo(() => {
    const lessonRecords = progressStore.getLessonProgressRecords();
    const bossBadgeSet = new Set(progressStore.getBossBadges().map((b) => b.worldId));
    const worlds = buildAdventureWorlds(lessonRecords);
    const worldsCompleted = worlds.filter(
      (w) => isWorldComplete(w) || bossBadgeSet.has(w.id),
    ).length;
    const levelsCleared = worlds.reduce(
      (sum, w) => sum + w.normalCompleted + (w.bossCompleted ? 1 : 0),
      0,
    );
    return { worldsCompleted, levelsCleared };
  }, []);

  const allStats = Object.values(data.keyStats);
  const totalKeystrokes = allStats.reduce((sum, s) => sum + s.hits + s.errors, 0);
  const avgCpm =
    data.sessions.length > 0
      ? Math.round(
          data.sessions.reduce((sum, s) => sum + s.cpm, 0) / data.sessions.length,
        )
      : 0;
  const avgAcc =
    data.sessions.length > 0
      ? Math.round(
          data.sessions.reduce((sum, s) => sum + s.accuracy, 0) /
            data.sessions.length,
        )
      : 100;

  const weakKeys = useMemo(() => getTopWeakKeys(data, 5), [data]);

  // Aggregate per-physical-key stats for the active layer filter
  const keyHeatmapMap = useMemo(() => {
    const map = new Map<string, TrmKeyStat>();
    for (const stat of allStats) {
      if (layerFilter !== 'all' && stat.layer !== layerFilter) continue;
      const existing = map.get(stat.code);
      if (!existing) {
        map.set(stat.code, { ...stat });
      } else {
        const hits = existing.hits + stat.hits;
        const errors = existing.errors + stat.errors;
        const totalLatencyMs = existing.totalLatencyMs + stat.totalLatencyMs;
        const total = hits + errors;
        map.set(stat.code, {
          ...existing,
          hits,
          errors,
          totalLatencyMs,
          avgLatencyMs: hits > 0 ? Math.round(totalLatencyMs / hits) : existing.avgLatencyMs,
          errorRate: total > 0 ? errors / total : 0,
        });
      }
    }
    return map;
  }, [allStats, layerFilter]);

  const handleLaunchWeakDrill = () => {
    const items = generateWeakKeysDrill(weakKeys, 24);
    onStartCustomSession({
      mode: 'weak-drill',
      titleEn: 'Weak Keys 60s Drill',
      titleKh: 'ហាត់គ្រាប់ចុចខ្សោយ (៦០ វិនាទី)',
      items,
      durationSeconds: 60,
    });
  };

  // Build SVG coordinates for CPM & Accuracy Trend Chart
  const recentSessions = data.sessions.slice(-14);
  const maxChartCpm = Math.max(80, ...recentSessions.map((s) => s.cpm));
  const chartW = 480;
  const chartH = 148;
  const padX = 28;
  const padY = 18;

  const cpmPoints = recentSessions.map((s, idx) => {
    const x =
      recentSessions.length === 1
        ? chartW / 2
        : padX + (idx / (recentSessions.length - 1)) * (chartW - padX * 2);
    const y = chartH - padY - (s.cpm / maxChartCpm) * (chartH - padY * 2);
    return { x, y, value: s.cpm, label: s.label };
  });

  const accPoints = recentSessions.map((s, idx) => {
    const x =
      recentSessions.length === 1
        ? chartW / 2
        : padX + (idx / (recentSessions.length - 1)) * (chartW - padX * 2);
    const y = chartH - padY - (s.accuracy / 100) * (chartH - padY * 2);
    return { x, y, value: s.accuracy, label: s.label };
  });

  return (
    <div className="print-surface flex h-screen w-screen flex-col overflow-hidden bg-slate-950 text-slate-100">
      <div className="no-print">
        <AppTopNav
          activeView="report"
          onNavigate={onNavigate}
          totalStars={totalStars}
          maxStars={maxStars}
          unlockedBadgesCount={unlockedBadgesCount}
          totalBadgesCount={totalBadgesCount}
        />
      </div>

      <main className="print-surface flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-6 py-4">
        {/* Teacher Report Header: Editable Student Name + Worlds/Stars + Print/Save PDF */}
        <section
          className="print-surface flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/85 px-4 py-3"
          data-testid="teacher-report-header"
        >
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2">
              <div className="no-print flex h-9 w-9 items-center justify-center rounded-xl bg-amber-400/15 text-amber-300">
                <User className="h-4 w-4" />
              </div>
              <div>
                <label
                  htmlFor="student-name-input"
                  className="print-text-muted block text-[10px] font-bold uppercase tracking-wider text-slate-400"
                >
                  {locale === 'km' ? 'ឈ្មោះសិស្ស / Student Name' : 'Student Name'}
                </label>
                <input
                  id="student-name-input"
                  data-testid="student-name-input"
                  type="text"
                  value={studentName}
                  onChange={(e) => handleStudentNameChange(e.target.value)}
                  placeholder="Enter student name..."
                  className="print-text-dark mt-0.5 w-48 rounded-lg border border-slate-700 bg-slate-950/90 px-2.5 py-1 text-sm font-bold text-white outline-none focus:border-amber-400 print:border-0 print:bg-transparent print:px-0"
                />
              </div>
            </div>

            <div className="h-8 w-px bg-slate-800 print:bg-slate-300" />

            <div className="flex items-center gap-4 text-xs">
              <div className="flex items-center gap-1.5">
                <Trophy className="h-4 w-4 text-emerald-400 print:text-emerald-700" />
                <span className="print-text-muted text-slate-400">
                  {locale === 'km' ? 'ពិភព៖' : 'Worlds:'}
                </span>
                <strong className="print-text-dark text-white" data-testid="report-worlds-completed">
                  {progressionSummary.worldsCompleted} / 6
                </strong>
              </div>
              <div className="flex items-center gap-1.5">
                <Star className="h-4 w-4 fill-amber-400 text-amber-300 print:text-amber-600" />
                <span className="print-text-muted text-slate-400">
                  {locale === 'km' ? 'ផ្កាយ៖' : 'Stars:'}
                </span>
                <strong className="print-text-dark text-amber-300 print:text-slate-900" data-testid="report-stars-earned">
                  {totalStars} / {maxStars}
                </strong>
              </div>
              <div className="hidden text-slate-400 sm:block print:block print:text-slate-600">
                Levels: <strong className="print-text-dark text-slate-200">{progressionSummary.levelsCleared} / 54</strong>
              </div>
              <div className="print-only-block hidden text-[11px] text-slate-500">
                Date: {new Date().toLocaleDateString()}
              </div>
            </div>
          </div>

          <button
            type="button"
            data-testid="print-report-btn"
            onClick={() => window.print()}
            className="no-print flex items-center gap-2 rounded-xl border border-sky-400/50 bg-sky-500/20 px-4 py-2 text-xs font-bold text-sky-200 transition hover:bg-sky-500/30"
          >
            <Printer className="h-4 w-4" />
            <span>
              {locale === 'km' ? 'បោះពុម្ព / រក្សាទុក PDF' : 'Print / Save PDF Report'}
            </span>
          </button>
        </section>

        {/* Top KPI Summary Row */}
        <div className="grid grid-cols-4 gap-3">
          <div className="print-surface flex items-center gap-3 rounded-2xl border border-slate-800 bg-slate-900/80 px-4 py-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500/15 text-sky-300">
              <Gauge className="h-5 w-5" />
            </div>
            <div>
              <div className="print-text-muted text-[11px] uppercase tracking-wider text-slate-400">
                {t('avgSpeed')}
              </div>
              <div className="print-text-dark text-xl font-bold text-white">{avgCpm} CPM</div>
            </div>
          </div>

          <div className="print-surface flex items-center gap-3 rounded-2xl border border-slate-800 bg-slate-900/80 px-4 py-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300">
              <Target className="h-5 w-5" />
            </div>
            <div>
              <div className="print-text-muted text-[11px] uppercase tracking-wider text-slate-400">
                {t('avgAccuracy')}
              </div>
              <div className="print-text-dark text-xl font-bold text-emerald-300">{avgAcc}%</div>
            </div>
          </div>

          <div className="print-surface flex items-center gap-3 rounded-2xl border border-slate-800 bg-slate-900/80 px-4 py-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 text-amber-300">
              <Activity className="h-5 w-5" />
            </div>
            <div>
              <div className="print-text-muted text-[11px] uppercase tracking-wider text-slate-400">
                {t('trmKeystrokes')}
              </div>
              <div className="print-text-dark text-xl font-bold text-white">{totalKeystrokes}</div>
            </div>
          </div>

          <div className="print-surface flex items-center gap-3 rounded-2xl border border-slate-800 bg-slate-900/80 px-4 py-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-500/15 text-violet-300">
              <Flame className="h-5 w-5" />
            </div>
            <div>
              <div className="print-text-muted text-[11px] uppercase tracking-wider text-slate-400">
                {t('bestCombo')}
              </div>
              <div className="print-text-dark text-xl font-bold text-amber-300">
                {data.maxComboAchieved}x
              </div>
            </div>
          </div>
        </div>

        {/* Middle: Interactive NiDA Keyboard Heatmap */}
        <section
          className="print-surface rounded-2xl border border-slate-800 bg-slate-900/80 p-4"
          data-testid="trm-keyboard-heatmap"
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Keyboard className="h-4 w-4 text-amber-300" />
              <h2
                className={`print-text-dark text-sm font-bold text-white ${
                  locale === 'km' ? 'font-khmer leading-normal' : ''
                }`}
              >
                {t('heatmapTitle')}
              </h2>
              <span className="font-khmer print-text-muted text-xs text-slate-400">
                {t('heatmapSubtitle')}
              </span>
            </div>

            {/* Layer Filter Tabs + Legend */}
            <div className="flex items-center gap-3">
              <div className="no-print flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-950 p-0.5 text-xs">
                {LAYER_FILTERS.map((lf) => (
                  <button
                    key={lf.id}
                    type="button"
                    onClick={() => setLayerFilter(lf.id)}
                    className={`rounded-lg px-2.5 py-1 font-medium transition ${
                      layerFilter === lf.id
                        ? 'bg-amber-400/20 text-amber-200'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {lf.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 text-[11px] text-slate-300">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" /> Fast
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-400" /> Medium
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-400" /> Slow/Error
                </span>
              </div>
            </div>
          </div>

          {/* 5-Row Heatmap Keyboard */}
          <div className="mx-auto flex max-w-4xl flex-col gap-1">
            {khmerKeyboardRows.map((row, rowIdx) => (
              <div key={rowIdx} className="flex items-stretch gap-1">
                {row.map((key) => {
                  const stat = keyHeatmapMap.get(key.code);
                  const tier = getHeatmapTier(stat);
                  const isAction = Boolean(key.action && key.action !== 'space');

                  return (
                    <button
                      key={key.code}
                      type="button"
                      onMouseEnter={() => stat && setInspectedStat(stat)}
                      onClick={() => stat && setInspectedStat(stat)}
                      style={{ flexGrow: getKeyFlex(key), flexBasis: 0 }}
                      className={`flex h-11 flex-col justify-between rounded-lg border px-1.5 py-1 text-left transition hover:brightness-125 ${
                        isAction
                          ? 'border-slate-800 bg-slate-950/60 text-slate-500'
                          : TIER_STYLES[tier]
                      }`}
                    >
                      {isAction ? (
                        <span className="m-auto text-[10px] font-semibold uppercase">
                          {key.latin}
                        </span>
                      ) : key.action === 'space' ? (
                        <span className="m-auto text-[10px] font-semibold">
                          Space {stat ? `· ${stat.avgLatencyMs}ms` : ''}
                        </span>
                      ) : (
                        <>
                          <div className="flex items-center justify-between text-[10px] leading-none">
                            <span className="font-khmer opacity-75">
                              {key.shiftKhmer ?? ''}
                            </span>
                            <span className="font-mono text-[9px] opacity-70">
                              {key.latin}
                            </span>
                          </div>
                          <div className="flex items-end justify-between leading-none">
                            <span className="font-khmer text-sm font-bold">
                              {key.khmer}
                            </span>
                            {stat && (
                              <span className="font-mono text-[9px] font-semibold">
                                {stat.avgLatencyMs}ms
                              </span>
                            )}
                          </div>
                        </>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>

          {/* Selected Key Inspector Footer */}
          <div className="mt-2.5 flex items-center justify-between text-xs text-slate-400">
            {inspectedStat ? (
              <div className="flex items-center gap-3 text-slate-200">
                <span className="font-khmer rounded-md bg-slate-800 px-2 py-0.5 text-sm font-bold text-amber-200 leading-normal">
                  {inspectedStat.glyph}
                </span>
                <span>
                  Key: <strong className="font-mono">{inspectedStat.keyHint}</strong>
                </span>
                <span>
                  Avg Latency: <strong>{inspectedStat.avgLatencyMs} ms</strong>
                </span>
                <span>
                  Accuracy:{' '}
                  <strong>{Math.round((1 - inspectedStat.errorRate) * 100)}%</strong>
                </span>
                <span>
                  Hits: <strong>{inspectedStat.hits}</strong> · Errors:{' '}
                  <strong className="text-rose-300">{inspectedStat.errors}</strong>
                </span>
              </div>
            ) : (
              <span>
                Hover or click any highlighted key on the NiDA heatmap to inspect its TRM latency & accuracy.
              </span>
            )}
          </div>
        </section>

        {/* Bottom Split: Top 5 Weakest Keys + 60s Drill CTA (Left) & CPM/Acc Trend Chart (Right) */}
        <div className="grid min-h-[210px] flex-1 grid-cols-2 gap-3">
          {/* Top 5 Weakest Khmer Keys/Clusters */}
          <section
            className="print-surface flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-900/80 p-4"
            data-testid="top-weak-keys"
          >
            <div>
              <div className="mb-2.5 flex items-center justify-between">
                <div>
                  <h3
                    className={`print-text-dark text-sm font-bold text-white ${
                      locale === 'km' ? 'font-khmer leading-normal' : ''
                    }`}
                  >
                    {t('topWeakTitle')}
                  </h3>
                  <p className="print-text-muted text-xs text-slate-400">{t('topWeakSubtitle')}</p>
                </div>
                <button
                  type="button"
                  data-testid="practice-weak-keys-btn"
                  onClick={handleLaunchWeakDrill}
                  className="no-print flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 px-3.5 py-2 text-xs font-extrabold text-slate-950 shadow-lg shadow-amber-500/20 transition hover:brightness-110"
                >
                  <Zap className="h-3.5 w-3.5 fill-slate-950" />
                  <span className={locale === 'km' ? 'font-khmer leading-normal' : ''}>
                    {t('practiceWeakBtn')}
                  </span>
                </button>
              </div>

              {weakKeys.length > 0 ? (
                <>
                  <div className="grid grid-cols-5 gap-2 print:hidden">
                    {weakKeys.map((stat) => {
                      const tier = getHeatmapTier(stat);
                      return (
                        <div
                          key={stat.id}
                          className={`flex flex-col items-center rounded-xl border p-2 text-center ${TIER_STYLES[tier]}`}
                        >
                          <span className="font-khmer text-2xl font-bold leading-loose">
                            {stat.glyph}
                          </span>
                          <span className="rounded bg-slate-950/60 px-1.5 py-0.5 font-mono text-[10px]">
                            {stat.keyHint}
                          </span>
                          <span className="mt-1 text-[10px] font-semibold">
                            {stat.avgLatencyMs}ms · {Math.round(stat.errorRate * 100)}% err
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  {/* Clean Printable Table for PDF/Paper */}
                  <table className="print-only-block hidden w-full border-collapse text-left text-xs text-slate-900">
                    <thead>
                      <tr className="border-b border-slate-300 text-[10px] uppercase text-slate-600">
                        <th className="py-1 pr-3">Glyph</th>
                        <th className="py-1 pr-3">Key Hint</th>
                        <th className="py-1 pr-3">Layer</th>
                        <th className="py-1 pr-3">Avg Latency</th>
                        <th className="py-1">Error Rate</th>
                      </tr>
                    </thead>
                    <tbody>
                      {weakKeys.map((stat) => (
                        <tr key={`print-${stat.id}`} className="border-b border-slate-200">
                          <td className="font-khmer py-1 pr-3 text-base font-bold">{stat.glyph}</td>
                          <td className="py-1 pr-3 font-mono">{stat.keyHint}</td>
                          <td className="py-1 pr-3 uppercase">{stat.layer}</td>
                          <td className="py-1 pr-3">{stat.avgLatencyMs} ms</td>
                          <td className="py-1">{Math.round(stat.errorRate * 100)}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </>
              ) : (
                <div className="print-text-muted rounded-xl border border-dashed border-slate-700 bg-slate-950/50 p-4 text-center text-xs text-slate-400">
                  Complete a stage or click <strong>Practice My Weak Keys (60s)</strong> to start collecting Mario-style TRM keystroke telemetry!
                </div>
              )}
            </div>
          </section>

          {/* CPM & Accuracy Trend Chart */}
          <section
            className="print-surface flex flex-col rounded-2xl border border-slate-800 bg-slate-900/80 p-4"
            data-testid="cpm-accuracy-chart"
          >
            <div className="mb-2 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-sky-400" />
                <h3
                  className={`print-text-dark text-sm font-bold text-white ${
                    locale === 'km' ? 'font-khmer leading-normal' : ''
                  }`}
                >
                  {t('trendTitle')}
                </h3>
              </div>
              <div className="flex items-center gap-3 text-[11px]">
                <span className="inline-flex items-center gap-1 text-sky-300">
                  <span className="h-2 w-2 rounded-full bg-sky-400" /> CPM
                </span>
                <span className="inline-flex items-center gap-1 text-emerald-300">
                  <span className="h-2 w-2 rounded-full bg-emerald-400" /> Accuracy %
                </span>
              </div>
            </div>

            {recentSessions.length > 0 ? (
              <svg
                viewBox={`0 0 ${chartW} ${chartH}`}
                className="h-full w-full"
                aria-label="CPM and Accuracy Trend Chart"
              >
                {/* Horizontal guide lines */}
                {[0.25, 0.5, 0.75, 1].map((frac) => {
                  const gy = chartH - padY - frac * (chartH - padY * 2);
                  return (
                    <line
                      key={frac}
                      x1={padX}
                      y1={gy}
                      x2={chartW - padX}
                      y2={gy}
                      stroke="rgba(148,163,184,0.16)"
                      strokeDasharray="4 4"
                    />
                  );
                })}

                {/* Accuracy Polyline */}
                {accPoints.length > 1 && (
                  <polyline
                    fill="none"
                    stroke="#34d399"
                    strokeWidth="2.5"
                    points={accPoints.map((p) => `${p.x},${p.y}`).join(' ')}
                  />
                )}
                {/* CPM Polyline */}
                {cpmPoints.length > 1 && (
                  <polyline
                    fill="none"
                    stroke="#38bdf8"
                    strokeWidth="2.5"
                    points={cpmPoints.map((p) => `${p.x},${p.y}`).join(' ')}
                  />
                )}

                {/* Dots + labels */}
                {cpmPoints.map((p, i) => (
                  <g key={`cpm-${i}`}>
                    <circle cx={p.x} cy={p.y} r="4" fill="#38bdf8" />
                    <text
                      x={p.x}
                      y={p.y - 8}
                      textAnchor="middle"
                      fontSize="9"
                      fill="#bae6fd"
                    >
                      {p.value}
                    </text>
                  </g>
                ))}
                {accPoints.map((p, i) => (
                  <circle key={`acc-${i}`} cx={p.x} cy={p.y} r="3.5" fill="#34d399" />
                ))}
              </svg>
            ) : (
              <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-slate-700 bg-slate-950/50 text-xs text-slate-400">
                Finish any lesson stage or challenge to plot your CPM & Accuracy trend!
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
