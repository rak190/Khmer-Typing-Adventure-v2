import type { LessonStageKind } from '../data/lessonCurriculum';
import { AngkorRunnerGame } from './AngkorRunnerGame';
import { BossSwordDuelRenderer } from './BossSwordDuel';
import { FloatingLanternsGame } from './FloatingLanternsGame';
import { LotusRiverHopGame } from './LotusRiverHopGame';
import { TukTukExpressGame } from './TukTukExpressGame';
import type { GameModeId, GameSelectionMode, MiniGameRenderer } from './types';

export type GameModeMeta = {
  id: GameModeId;
  titleEn: string;
  titleKh: string;
  badge: string;
};

export const GAME_MODES: readonly GameModeMeta[] = [
  {
    id: 'lotus-hop',
    titleEn: 'Lotus River Hop',
    titleKh: 'កង្កែបលោតស្លឹកឈូក',
    badge: 'Warmup',
  },
  {
    id: 'floating-lanterns',
    titleEn: 'Floating Lanterns',
    titleKh: 'គោមអណ្តែតមេឃ',
    badge: 'Pattern',
  },
  {
    id: 'angkor-runner',
    titleEn: 'Angkor Runner',
    titleKh: 'អ្នករត់ប្រាសាទអង្គរ',
    badge: 'Word',
  },
  {
    id: 'tuktuk-express',
    titleEn: 'Tuk-Tuk Express',
    titleKh: 'រ៉ឺម៉កតុកតុករហ័ស',
    badge: 'Phrase / Sentence',
  },
  {
    id: 'boss-duel',
    titleEn: 'Typing Sword Boss Duel',
    titleKh: 'ប្រយុទ្ធដាវជាមួយ Boss',
    badge: 'Boss',
  },
] as const;

export function resolveGameModeForStage(
  kind: LessonStageKind,
  override: GameSelectionMode = 'auto',
): GameModeId {
  if (override !== 'auto') {
    return override;
  }

  switch (kind) {
    case 'warmup':
      return 'lotus-hop';
    case 'pattern':
      return 'floating-lanterns';
    case 'phrase':
    case 'sentence':
      return 'tuktuk-express';
    case 'boss':
      return 'boss-duel';
    case 'word':
    default:
      return 'angkor-runner';
  }
}

export function createMiniGame(mode: GameModeId): MiniGameRenderer {
  switch (mode) {
    case 'lotus-hop':
      return new LotusRiverHopGame();
    case 'floating-lanterns':
      return new FloatingLanternsGame();
    case 'tuktuk-express':
      return new TukTukExpressGame();
    case 'boss-duel':
      return new BossSwordDuelRenderer();
    case 'angkor-runner':
    default:
      return new AngkorRunnerGame();
  }
}

export function getGameModeMeta(mode: GameModeId): GameModeMeta {
  return GAME_MODES.find((g) => g.id === mode) ?? GAME_MODES[0];
}
