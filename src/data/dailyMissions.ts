export type CulturalTreasure = {
  id: string;
  titleKh: string;
  titleEn: string;
  descriptionKh: string;
  descriptionEn: string;
  icon: string;
};

export const CULTURAL_TREASURES: readonly CulturalTreasure[] = [
  {
    id: 'golden-lotus-lamp',
    titleKh: 'ចង្កៀងផ្កាឈូកមាស',
    titleEn: 'Golden Lotus Lamp',
    descriptionKh: 'ពន្លឺនៃចំណេះដឹង និងការព្យាយាមវាយអក្សរជារៀងរាល់ថ្ងៃ។',
    descriptionEn: 'A radiant lotus lamp honoring steady daily practice.',
    icon: '🪷',
  },
  {
    id: 'angkor-crown',
    titleKh: 'មកុដប្រាសាទអង្គរ',
    titleEn: 'Angkor Crown',
    descriptionKh: 'មកុដមាសតំណាងឲ្យភាពជាអ្នកដឹកនាំ និងភាពត្រឹមត្រូវខ្ពស់។',
    descriptionEn: 'Golden spire crown earned through disciplined accuracy.',
    icon: '👑',
  },
  {
    id: 'chapei-dang-veng',
    titleKh: 'ចាប៉ីដងវែង',
    titleEn: 'Chapei Dang Veng',
    descriptionKh: 'ឧបករណ៍ភ្លេងបុរាណតំណាងឲ្យចង្វាក់ដៃដ៏រហ័សរហួន។',
    descriptionEn: 'Masterpiece Cambodian lute celebrating rhythmic typing flow.',
    icon: '🪕',
  },
  {
    id: 'palm-leaf-manuscript',
    titleKh: 'គម្ពីរស្លឹករឹត',
    titleEn: 'Palm-Leaf Manuscript',
    descriptionKh: 'សាស្ត្រាស្លឹករឹតបុរាណថែរក្សាអក្សរសាស្ត្រខ្មែរដ៏វិសេសវិសាល។',
    descriptionEn: 'Sacred palm-leaf scroll preserving Khmer literary heritage.',
    icon: '📜',
  },
  {
    id: 'royal-drum',
    titleKh: 'ស្គរជ័យរាជវាំង',
    titleEn: 'Royal Drum',
    descriptionKh: 'សំឡេងស្គរជ័យប្រកាសជ័យជម្នះលើបេសកកម្មប្រចាំថ្ងៃ។',
    descriptionEn: 'Ceremonial victory drum celebrating completed daily quests.',
    icon: '🥁',
  },
  {
    id: 'bayon-compass',
    titleKh: 'ត្រីវិស័យបាយ័ន',
    titleEn: 'Bayon Compass',
    descriptionKh: 'ត្រីវិស័យនាំផ្លូវអ្នករុករកគ្រប់ពិភពទាំងប្រាំមួយ។',
    descriptionEn: 'Ancient explorer compass guiding journeys across all 6 Worlds.',
    icon: '🧭',
  },
  {
    id: 'naga-amulet',
    titleKh: 'បន្តោងនាគរាជ',
    titleEn: 'Naga Amulet',
    descriptionKh: 'បន្តោងនាគរាជការពារភាពស្ទាត់ជំនាញក្នុងការប្រយុទ្ធជាមួយ Boss។',
    descriptionEn: 'Guardian Naga crest symbolizing resilience and focus.',
    icon: '🐉',
  },
  {
    id: 'golden-krama',
    titleKh: 'ក្រមាមាសខ្មែរ',
    titleEn: 'Golden Krama',
    descriptionKh: 'ក្រមាវប្បធម៌ខ្មែរជាកិត្តិយសសម្រាប់កំពូលសិស្សវាយអក្សរ។',
    descriptionEn: 'Woven golden krama awarded to dedicated Khmer typists.',
    icon: '🧣',
  },
] as const;

export type DailyMissionId = 'accuracy-stages' | 'clean-items' | 'arena-or-combo';

export type DailyMissionDefinition = {
  id: DailyMissionId;
  titleKh: string;
  titleEn: string;
  descriptionKh: string;
  descriptionEn: string;
  target: number;
};

export type DailyMissionsState = {
  dateKey: string;
  progress: Record<DailyMissionId, number>;
  rewardClaimedToday: boolean;
  unlockedTreasureIds: string[];
  currentStreak: number;
  bestStreak: number;
  lastActiveDate: string | null;
};

export type DailyMissionSessionInput = {
  accuracy: number;
  itemsCompleted: number;
  maxCombo: number;
  isChallengeArena: boolean;
};

export type DailyMissionUpdateResult = {
  nextState: DailyMissionsState;
  newlyCompletedMissions: DailyMissionDefinition[];
  unlockedTreasure: CulturalTreasure | null;
  completedAllToday: boolean;
};

const DAILY_FLAVORS: ReadonlyArray<{ kh: string; en: string }> = [
  { kh: 'វគ្គពន្លឺអង្គរ', en: 'Angkor Dawn' },
  { kh: 'វគ្គទន្លេមេគង្គ', en: 'Mekong Breeze' },
  { kh: 'វគ្គស្លឹករឹតមាស', en: 'Golden Scroll' },
  { kh: 'វគ្គផ្កាឈូកស', en: 'Sacred Lotus' },
  { kh: 'វគ្គចាប៉ីមាស', en: 'Chapei Rhythm' },
];

export function getLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getPreviousDateKey(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map((n) => Number(n));
  if (!y || !m || !d) return dateKey;
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() - 1);
  return getLocalDateKey(dt);
}

function hashDateKey(dateKey: string): number {
  let hash = 0;
  for (let i = 0; i < dateKey.length; i++) {
    hash = (hash * 31 + dateKey.charCodeAt(i)) >>> 0;
  }
  return hash;
}

/**
 * Deterministically returns 3 learning-focused Daily Missions for a local YYYY-MM-DD date.
 */
export function getDailyMissionsForDate(dateKey: string): DailyMissionDefinition[] {
  const flavor = DAILY_FLAVORS[hashDateKey(dateKey) % DAILY_FLAVORS.length];
  return [
    {
      id: 'accuracy-stages',
      titleKh: `ភាពត្រឹមត្រូវខ្ពស់ (${flavor.kh})`,
      titleEn: `Precision Focus (${flavor.en})`,
      descriptionKh: 'បញ្ចប់ ២ ដំណាក់កាល ឬការប្រកួត ដោយភាពត្រឹមត្រូវ ≥ ៩២%',
      descriptionEn: 'Complete 2 stages or challenges with ≥ 92% accuracy.',
      target: 2,
    },
    {
      id: 'clean-items',
      titleKh: 'ហាត់វាយអត្ថបទខ្មែរ',
      titleEn: 'Steady Khmer Volume',
      descriptionKh: 'វាយពាក្យ ឃ្លា ឬប្រយោគខ្មែរឲ្យបានចំនួន ១៥ ធាតុ',
      descriptionEn: 'Type 15 Khmer items cleanly (words, phrases, or sentences).',
      target: 15,
    },
    {
      id: 'arena-or-combo',
      titleKh: 'ជើងឯកប្រកួត ឬ Combo ១៥x',
      titleEn: 'Arena Runner or 15x Combo',
      descriptionKh: 'បញ្ចប់ការប្រកួត Challenge Arena ១ ដង ឬសម្រេច Combo ១៥x',
      descriptionEn: 'Complete 1 Challenge Arena run OR reach a 15x accuracy combo.',
      target: 1,
    },
  ];
}

export function createDefaultDailyMissionsState(
  todayKey: string = getLocalDateKey(),
): DailyMissionsState {
  return {
    dateKey: todayKey,
    progress: {
      'accuracy-stages': 0,
      'clean-items': 0,
      'arena-or-combo': 0,
    },
    rewardClaimedToday: false,
    unlockedTreasureIds: [],
    currentStreak: 0,
    bestStreak: 0,
    lastActiveDate: null,
  };
}

/**
 * Rolls mission progress to `todayKey` cleanly and resets broken streaks while keeping
 * unlocked treasures and bestStreak intact.
 */
export function ensureDailyMissionsForToday(
  state: DailyMissionsState,
  todayKey: string = getLocalDateKey(),
): DailyMissionsState {
  const prevKey = getPreviousDateKey(todayKey);
  const streakStillValid =
    state.lastActiveDate === todayKey || state.lastActiveDate === prevKey;

  if (state.dateKey === todayKey) {
    if (streakStillValid || state.currentStreak === 0) {
      return state;
    }
    return { ...state, currentStreak: 0 };
  }

  return {
    dateKey: todayKey,
    progress: {
      'accuracy-stages': 0,
      'clean-items': 0,
      'arena-or-combo': 0,
    },
    rewardClaimedToday: false,
    unlockedTreasureIds: [...state.unlockedTreasureIds],
    currentStreak: streakStillValid ? state.currentStreak : 0,
    bestStreak: state.bestStreak,
    lastActiveDate: state.lastActiveDate,
  };
}

export function recordDailyMissionSession(
  state: DailyMissionsState,
  input: DailyMissionSessionInput,
  todayKey: string = getLocalDateKey(),
): DailyMissionUpdateResult {
  const normalized = ensureDailyMissionsForToday(state, todayKey);
  const missions = getDailyMissionsForDate(todayKey);

  const prevProgress = normalized.progress;
  const nextProgress: Record<DailyMissionId, number> = {
    'accuracy-stages': Math.min(
      2,
      prevProgress['accuracy-stages'] +
        (input.accuracy >= 92 && (input.itemsCompleted > 0 || input.isChallengeArena) ? 1 : 0),
    ),
    'clean-items': Math.min(
      15,
      prevProgress['clean-items'] + Math.max(0, Math.floor(input.itemsCompleted)),
    ),
    'arena-or-combo': Math.min(
      1,
      Math.max(
        prevProgress['arena-or-combo'],
        input.isChallengeArena || input.maxCombo >= 15 ? 1 : 0,
      ),
    ),
  };

  const newlyCompletedMissions = missions.filter(
    (m) => prevProgress[m.id] < m.target && nextProgress[m.id] >= m.target,
  );

  const completedAllToday = missions.every((m) => nextProgress[m.id] >= m.target);

  let rewardClaimedToday = normalized.rewardClaimedToday;
  let currentStreak = normalized.currentStreak;
  let bestStreak = normalized.bestStreak;
  let lastActiveDate = normalized.lastActiveDate;
  const unlockedTreasureIds = [...normalized.unlockedTreasureIds];
  let unlockedTreasure: CulturalTreasure | null = null;

  if (completedAllToday && !rewardClaimedToday) {
    rewardClaimedToday = true;
    const prevKey = getPreviousDateKey(todayKey);
    currentStreak = lastActiveDate === prevKey ? normalized.currentStreak + 1 : 1;
    bestStreak = Math.max(normalized.bestStreak, currentStreak);
    lastActiveDate = todayKey;

    const nextTreasure = CULTURAL_TREASURES.find(
      (t) => !unlockedTreasureIds.includes(t.id),
    );
    if (nextTreasure) {
      unlockedTreasureIds.push(nextTreasure.id);
      unlockedTreasure = nextTreasure;
    }
  }

  return {
    nextState: {
      dateKey: todayKey,
      progress: nextProgress,
      rewardClaimedToday,
      unlockedTreasureIds,
      currentStreak,
      bestStreak,
      lastActiveDate,
    },
    newlyCompletedMissions,
    unlockedTreasure,
    completedAllToday,
  };
}
