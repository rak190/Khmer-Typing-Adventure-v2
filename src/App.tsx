import { useMemo, useState } from 'react';
import { DesktopGate } from './components/DesktopGate';
import { LocaleProvider } from './i18n/LocaleContext';
import { DemoModeProvider } from './context/DemoModeContext';
import type { AppView } from './components/AppTopNav';
import { buildAdventureWorlds, getWorldStars } from './data/adventureWorlds';
import { evaluateCulturalBadges } from './data/badges';
import { trmAnalytics } from './engine/trmAnalytics';
import { progressStore } from './storage/progressStore';
import { PlayStagePage } from './pages/PlayStagePage';
import { WorldMapPage, type PlayTarget } from './pages/WorldMapPage';
import {
  ReportCardPage,
  type CustomTypingSession,
} from './pages/ReportCardPage';
import { BadgeCabinetPage } from './pages/BadgeCabinetPage';
import { ChallengeArenaPage } from './pages/ChallengeArenaPage';

export function App() {
  const [activeView, setActiveView] = useState<AppView>('map');
  const [playTarget, setPlayTarget] = useState<PlayTarget>({
    worldId: 1,
    levelId: 1,
    stageIndex: 0,
  });
  const [customSession, setCustomSession] =
    useState<CustomTypingSession | null>(null);
  const [refreshTick, setRefreshTick] = useState<number>(0);

  const summary = useMemo(() => {
    const lessonRecords = progressStore.getLessonProgressRecords();
    const bossBadges = progressStore.getBossBadges();
    const trmData = trmAnalytics.load();
    const worlds = buildAdventureWorlds(lessonRecords);
    const totalStars = worlds.reduce((sum, w) => sum + getWorldStars(w), 0);
    const badges = evaluateCulturalBadges({
      lessonRecords,
      bossBadges,
      trmData,
    });
    const unlockedBadgesCount = badges.filter((b) => b.unlocked).length;
    return {
      totalStars,
      maxStars: 54 * 3,
      badges,
      unlockedBadgesCount,
    };
    // refreshTick triggers recomputation after returning from gameplay
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshTick]);

  const handleNavigate = (view: AppView) => {
    if (view !== 'play') {
      setCustomSession(null);
      setRefreshTick((t) => t + 1);
    }
    setActiveView(view);
  };

  const handleStartStage = (target: PlayTarget) => {
    setCustomSession(null);
    setPlayTarget(target);
    setActiveView('play');
  };

  const handleStartCustomSession = (session: CustomTypingSession) => {
    setCustomSession(session);
    setActiveView('play');
  };

  const handleExitToMap = () => {
    setCustomSession(null);
    setRefreshTick((t) => t + 1);
    setActiveView('map');
  };

  return (
    <LocaleProvider>
      <DemoModeProvider>
      <DesktopGate>
      {activeView === 'map' && (
        <WorldMapPage
          onNavigate={handleNavigate}
          onStartStage={handleStartStage}
          unlockedBadgesCount={summary.unlockedBadgesCount}
          totalBadgesCount={summary.badges.length}
        />
      )}

      {activeView === 'play' && (
        <PlayStagePage
          key={
            customSession
              ? `custom-${customSession.mode}-${customSession.titleEn}`
              : `stage-${playTarget.worldId}-${playTarget.levelId}-${playTarget.stageIndex}`
          }
          initialTarget={playTarget}
          customSession={customSession}
          onExitToMap={handleExitToMap}
        />
      )}

      {activeView === 'report' && (
        <ReportCardPage
          onNavigate={handleNavigate}
          onStartCustomSession={handleStartCustomSession}
          totalStars={summary.totalStars}
          maxStars={summary.maxStars}
          unlockedBadgesCount={summary.unlockedBadgesCount}
          totalBadgesCount={summary.badges.length}
        />
      )}

      {activeView === 'badges' && (
        <BadgeCabinetPage
          badges={summary.badges}
          onNavigate={handleNavigate}
          totalStars={summary.totalStars}
          maxStars={summary.maxStars}
        />
      )}

      {activeView === 'arena' && (
        <ChallengeArenaPage
          onNavigate={handleNavigate}
          onStartCustomSession={handleStartCustomSession}
          totalStars={summary.totalStars}
          maxStars={summary.maxStars}
          unlockedBadgesCount={summary.unlockedBadgesCount}
          totalBadgesCount={summary.badges.length}
        />
      )}
      </DesktopGate>
      </DemoModeProvider>
    </LocaleProvider>
  );
}

export default App;
