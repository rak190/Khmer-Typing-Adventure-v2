import { buildAdventureWorlds, isWorldComplete } from './adventureWorlds';
import { getWorldBossArt } from './bosses';
import type { TrmStoreData } from '../engine/trmAnalytics';
import type { BossBadgeRecord, LessonProgressRecord } from '../storage/progressStore';

export type CulturalBadgeStatus = {
  id: string;
  titleKh: string;
  titleEn: string;
  description: string;
  category: 'world' | 'mastery';
  icon: 'temple' | 'naga' | 'garuda' | 'library' | 'volcano' | 'angkor' | 'lotus' | 'sword' | 'coeng' | 'tuktuk';
  accent: string;
  unlocked: boolean;
  progressCurrent: number;
  progressTarget: number;
  progressLabel: string;
};

const WORLD_BADGE_ICONS: Record<number, CulturalBadgeStatus['icon']> = {
  1: 'temple',
  2: 'naga',
  3: 'garuda',
  4: 'library',
  5: 'volcano',
  6: 'angkor',
};

const WORLD_BADGE_ACCENTS: Record<number, string> = {
  1: 'emerald',
  2: 'sky',
  3: 'violet',
  4: 'amber',
  5: 'rose',
  6: 'yellow',
};

export function evaluateCulturalBadges(params: {
  lessonRecords: LessonProgressRecord[];
  bossBadges: BossBadgeRecord[];
  trmData: TrmStoreData;
}): CulturalBadgeStatus[] {
  const worlds = buildAdventureWorlds(params.lessonRecords);
  const bossBadgeSet = new Set(params.bossBadges.map((b) => b.worldId));

  const worldBadges: CulturalBadgeStatus[] = worlds.map((world) => {
    const boss = getWorldBossArt(world.id);
    const completed = isWorldComplete(world) || bossBadgeSet.has(world.id);
    const clearedLevels = world.normalCompleted + (world.bossCompleted ? 1 : 0);

    return {
      id: `world-${world.id}-guardian`,
      titleKh: `អ្នកការពារ${world.titleKh}`,
      titleEn: `${boss.name} Vanquisher`,
      description: `Defeat the World ${world.id} (${world.title}) Boss or complete all 9 levels.`,
      category: 'world',
      icon: WORLD_BADGE_ICONS[world.id] ?? 'temple',
      accent: WORLD_BADGE_ACCENTS[world.id] ?? 'amber',
      unlocked: completed,
      progressCurrent: completed ? 9 : clearedLevels,
      progressTarget: 9,
      progressLabel: completed ? 'Completed' : `${clearedLevels} / 9 Levels`,
    };
  });

  const bestAccRun = params.trmData.highAccuracyRuns;
  const maxCombo = params.trmData.maxComboAchieved;
  const coengCount = params.trmData.coengMasteredCount;
  const bestCpm90 = params.trmData.bestCpmWith90Acc;

  const masteryBadges: CulturalBadgeStatus[] = [
    {
      id: 'lotus-precision-95',
      titleKh: 'ភាពសុក្រឹតផ្កាឈូក (៩៥%+)',
      titleEn: 'Lotus Precision (95%+ Acc)',
      description: 'Finish any stage or challenge with 95% or higher accuracy.',
      category: 'mastery',
      icon: 'lotus',
      accent: 'emerald',
      unlocked: bestAccRun >= 1,
      progressCurrent: Math.min(1, bestAccRun),
      progressTarget: 1,
      progressLabel: bestAccRun >= 1 ? 'Unlocked' : '0 / 1 run at 95%+',
    },
    {
      id: 'golden-blade-10x',
      titleKh: 'ដាវមាស ១០x Combo',
      titleEn: 'Golden Blade 10x Streak',
      description: 'Achieve a 10x accuracy combo streak (2x Sword Super Crit tier).',
      category: 'mastery',
      icon: 'sword',
      accent: 'amber',
      unlocked: maxCombo >= 10,
      progressCurrent: Math.min(10, maxCombo),
      progressTarget: 10,
      progressLabel: `${Math.min(10, maxCombo)} / 10 streak`,
    },
    {
      id: 'coeng-architect',
      titleKh: 'ស្ថាបត្យករជើងអក្សរ (Coeng)',
      titleEn: 'Coeng Subscript Master',
      description: 'Type 25 accurate Khmer subscript Coeng (្ + consonant) clusters.',
      category: 'mastery',
      icon: 'coeng',
      accent: 'violet',
      unlocked: coengCount >= 25,
      progressCurrent: Math.min(25, coengCount),
      progressTarget: 25,
      progressLabel: `${Math.min(25, coengCount)} / 25 Coeng clusters`,
    },
    {
      id: 'phnom-penh-express',
      titleKh: 'តុកតុករហ័ស ៦០+ CPM',
      titleEn: 'Phnom Penh Express (60+ CPM)',
      description: 'Reach 60+ Characters Per Minute with at least 90% accuracy.',
      category: 'mastery',
      icon: 'tuktuk',
      accent: 'sky',
      unlocked: bestCpm90 >= 60,
      progressCurrent: Math.min(60, bestCpm90),
      progressTarget: 60,
      progressLabel: `${bestCpm90} / 60 CPM`,
    },
  ];

  return [...worldBadges, ...masteryBadges];
}
