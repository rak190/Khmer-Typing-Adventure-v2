import {
  createContext,
  useCallback,
  useContext,
  useState,
  type ReactNode,
} from 'react';

export type Locale = 'en' | 'km';

const LOCALE_STORAGE_KEY = 'kta_v2_locale';

export const TRANSLATIONS = {
  en: {
    // Nav & Global
    appTitle: 'Khmer Typing Adventure',
    appSubtitle: '6 Worlds · 54 Levels · 162 Stages',
    navMap: 'Adventure Map',
    navReport: 'Report Card',
    navBadges: 'Badge Cabinet',
    navArena: 'Challenge Arena',
    backToMap: 'Map',
    restart: 'Restart',
    replay: 'Replay',
    nextStage: 'Next Stage',
    tryAgain: 'Try Again',

    // Adventure Map
    continueNextStage: 'Continue Next Stage',
    worldLabel: 'World',
    focusKeys: 'Focus:',
    unlockWorldHint: 'Complete all 8 levels + Boss in the previous World to unlock.',
    goalAcc: 'Goal:',
    bestLabel: 'Best:',
    stageLabel: 'Stage',
    waveLabel: 'Wave',

    // Play Stage & HUD
    virtualNida: 'Virtual NiDA',
    nativeOs: 'Native OS',
    cpmLabel: 'CPM',
    accuracyLabel: 'Accuracy',
    comboLabel: 'Combo',
    timeLeftLabel: 'Time Left',
    progressLabel: 'Progress',
    stepsLabel: 'Steps',
    speedLabel: 'Speed',
    stageCompleteTitle: 'Stage Complete!',
    stageRetryTitle: 'Keep Practicing!',

    // Report Card (TRM)
    avgSpeed: 'Avg Speed',
    avgAccuracy: 'Avg Accuracy',
    trmKeystrokes: 'TRM Keystrokes',
    bestCombo: 'Best Combo',
    heatmapTitle: 'TRM NiDA Keyboard Heatmap',
    heatmapSubtitle: 'Keystroke speed & accuracy across all layers',
    layerAll: 'All Layers',
    layerNormal: 'Normal',
    layerShift: 'Shift',
    layerAltgr: 'AltGr',
    layerCoeng: 'Coeng (្)',
    legendFast: 'Fast',
    legendMedium: 'Medium',
    legendWeak: 'Slow / Error',
    heatmapHint:
      'Hover or click any highlighted key on the NiDA heatmap to inspect its TRM latency & accuracy.',
    topWeakTitle: 'Top 5 Weakest Khmer Keys / Clusters',
    topWeakSubtitle: 'Ranked by TRM response latency and error rate across all layers.',
    practiceWeakBtn: 'Practice My Weak Keys (60s)',
    weakEmptyHint:
      'Complete a stage or click Practice My Weak Keys (60s) to start collecting TRM keystroke telemetry!',
    trendTitle: 'CPM & Accuracy Trend',
    trendEmptyHint:
      'Finish any lesson stage or challenge to plot your CPM & Accuracy trend!',

    // Badge Cabinet
    badgeCabinetTitle: 'Cultural Badge Cabinet',
    badgeCabinetSubtitle:
      'Earn Cambodian guardian crests and Khmer typing mastery badges across all 6 Worlds.',
    badgesUnlockedLabel: 'Badges Unlocked',
    masteryBadgesHeading: 'Khmer Typing Mastery Badges',
    worldBadgesHeading: '6 World Guardian Badges',
    culturalTreasuresHeading: 'Cambodian Cultural Treasures',
    culturalTreasuresSubtitle:
      'Complete all 3 Daily Missions to unlock a sacred Cambodian cultural treasure each day.',

    // Daily Missions & Streak
    todaysMissions: "Today's Missions",
    dailyStreakLabel: 'Day Streak',
    missionCompleteToast: 'Daily Mission Complete!',
    treasureUnlockedToast: 'Cultural Treasure Unlocked!',

    // Challenge Arena
    arenaTitle: 'Free Challenge Arena',
    arenaSubtitle:
      'Practice timed 1-minute or 3-minute Khmer proverbs, stories, school, daily life, ICT, heritage, or custom teacher text.',
    duration1m: '1 Minute (60s)',
    duration3m: '3 Minutes (180s)',
    tabAll: 'All',
    tabProverbs: 'Proverbs',
    tabStories: 'Stories',
    tabSchool: 'School',
    tabDaily: 'Daily Life',
    tabTech: 'Tech',
    tabHeritage: 'Heritage',
    tabCustom: 'Custom Text',
    diffAll: 'All Levels',
    diffBeginner: 'Beginner',
    diffIntermediate: 'Intermediate',
    diffAdvanced: 'Advanced',
    diffExpert: 'Expert',
    shuffleOrder: 'Shuffle Order',
    randomMixChallenge: 'Random Mix Challenge',
    startChallenge: 'Start Challenge',
    customTitleLabel: 'Challenge Title',
    customTextLabel: 'Paste Khmer Text (one sentence or paragraph per line)',
    startCustomChallenge: 'Start Custom Challenge',
  },
  km: {
    // Nav & Global
    appTitle: 'ដំណើរផ្សងព្រេងវាយអក្សរខ្មែរ',
    appSubtitle: '៦ ពិភព · ៥៤ មេរៀន · ១៦២ ដំណាក់កាល',
    navMap: 'ផែនទីផ្សងព្រេង',
    navReport: 'របាយការណ៍ TRM',
    navBadges: 'ទូមេដាយ',
    navArena: 'សង្វៀនប្រកួត',
    backToMap: 'ផែនទី',
    restart: 'ចាប់ផ្តើមឡើងវិញ',
    replay: 'លេងម្តងទៀត',
    nextStage: 'ដំណាក់កាលបន្ទាប់',
    tryAgain: 'ព្យាយាមម្តងទៀត',

    // Adventure Map
    continueNextStage: 'បន្តដំណាក់កាលបន្ទាប់',
    worldLabel: 'ពិភពទី',
    focusKeys: 'គ្រាប់ចុចសំខាន់៖',
    unlockWorldHint: 'បញ្ចប់មេរៀនទាំង ៨ និង Boss នៃពិភពមុន ដើម្បីដោះសោពិភពនេះ។',
    goalAcc: 'គោលដៅ៖',
    bestLabel: 'ល្អបំផុត៖',
    stageLabel: 'ដំណាក់កាល',
    waveLabel: 'រលក',

    // Play Stage & HUD
    virtualNida: 'ក្តារចុច NiDA និម្មិត',
    nativeOs: 'ក្តារចុចខ្មែរ OS',
    cpmLabel: 'CPM',
    accuracyLabel: 'ភាពត្រឹមត្រូវ',
    comboLabel: 'ជាប់គ្នា',
    timeLeftLabel: 'ពេលនៅសល់',
    progressLabel: 'វឌ្ឍនភាព',
    stepsLabel: 'ជំហាន',
    speedLabel: 'ល្បឿន',
    stageCompleteTitle: 'អបអរសាទរ! ឆ្លងផុតដំណាក់កាល!',
    stageRetryTitle: 'ព្យាយាមម្តងទៀត!',

    // Report Card (TRM)
    avgSpeed: 'ល្បឿនមធ្យម',
    avgAccuracy: 'ភាពត្រឹមត្រូវមធ្យម',
    trmKeystrokes: 'ចំនួនចុច TRM',
    bestCombo: 'Combo ខ្ពស់បំផុត',
    heatmapTitle: 'ផែនទីកម្តៅក្តារចុច NiDA (TRM)',
    heatmapSubtitle: 'ល្បឿន និងភាពត្រឹមត្រូវនៃគ្រាប់ចុចគ្រប់ស្រទាប់',
    layerAll: 'គ្រប់ស្រទាប់',
    layerNormal: 'ធម្មតា',
    layerShift: 'Shift',
    layerAltgr: 'AltGr',
    layerCoeng: 'ជើងអក្សរ (្)',
    legendFast: 'លឿន',
    legendMedium: 'មធ្យម',
    legendWeak: 'យឺត / ខុសច្រើន',
    heatmapHint:
      'ដាក់កណ្តុរ ឬចុចលើគ្រាប់ចុចណាមួយ ដើម្បីមើលល្បឿន (ms) និងភាពត្រឹមត្រូវ TRM។',
    topWeakTitle: 'គ្រាប់ចុច / ព្យាង្គខ្មែរខ្សោយបំផុតទាំង ៥',
    topWeakSubtitle: 'រៀបតាមល្បឿនឆ្លើយតប និងអត្រាខុស TRM។',
    practiceWeakBtn: 'ហាត់គ្រាប់ចុចខ្សោយ (៦០ វិ.)',
    weakEmptyHint:
      'បញ្ចប់ដំណាក់កាលមួយ ឬចុច «ហាត់គ្រាប់ចុចខ្សោយ» ដើម្បីចាប់ផ្តើមប្រមូលទិន្នន័យ TRM!',
    trendTitle: 'ក្រាហ្វនិន្នាការ CPM និងភាពត្រឹមត្រូវ',
    trendEmptyHint:
      'បញ្ចប់ដំណាក់កាល ឬការប្រកួតណាមួយ ដើម្បីមើលក្រាហ្វនិន្នាការរបស់អ្នក!',

    // Badge Cabinet
    badgeCabinetTitle: 'ទូមេដាយវប្បធម៌ខ្មែរ',
    badgeCabinetSubtitle:
      'ប្រមូលមេដាយអ្នកការពារប្រាសាទ និងមេដាយជំនាញវាយអក្សរខ្មែរទាំង ៦ ពិភព។',
    badgesUnlockedLabel: 'មេដាយដែលដោះសោ',
    masteryBadgesHeading: 'មេដាយជំនាញវាយអក្សរខ្មែរ',
    worldBadgesHeading: 'មេដាយអ្នកការពារពិភពទាំង ៦',
    culturalTreasuresHeading: 'រតនសម្បត្តិវប្បធម៌ខ្មែរ',
    culturalTreasuresSubtitle:
      'បំពេញបេសកកម្មប្រចាំថ្ងៃទាំង ៣ ដើម្បីដោះសោរតនសម្បត្តិវប្បធម៌ខ្មែរមួយរៀងរាល់ថ្ងៃ។',

    // Daily Missions & Streak
    todaysMissions: 'បេសកកម្មថ្ងៃនេះ',
    dailyStreakLabel: 'ថ្ងៃជាប់គ្នា',
    missionCompleteToast: 'សម្រេចបេសកកម្មប្រចាំថ្ងៃ!',
    treasureUnlockedToast: 'ដោះសោរតនសម្បត្តិវប្បធម៌!',

    // Challenge Arena
    arenaTitle: 'សង្វៀនប្រកួតសេរី',
    arenaSubtitle:
      'ហាត់វាយសុភាសិត រឿងខ្លី សាលារៀន ជីវិតប្រចាំថ្ងៃ បច្ចេកវិទ្យា មរតកវប្បធម៌ ឬអត្ថបទគ្រូផ្ទាល់ខ្លួន។',
    duration1m: '១ នាទី (60s)',
    duration3m: '៣ នាទី (180s)',
    tabAll: 'ទាំងអស់',
    tabProverbs: 'សុភាសិត',
    tabStories: 'រឿងខ្លី',
    tabSchool: 'សាលារៀន',
    tabDaily: 'ជីវិតប្រចាំថ្ងៃ',
    tabTech: 'បច្ចេកវិទ្យា',
    tabHeritage: 'មរតកវប្បធម៌',
    tabCustom: 'អត្ថបទផ្ទាល់ខ្លួន',
    diffAll: 'គ្រប់កម្រិត',
    diffBeginner: 'កម្រិតដំបូង',
    diffIntermediate: 'កម្រិតមធ្យម',
    diffAdvanced: 'កម្រិតខ្ពស់',
    diffExpert: 'កម្រិតជំនាញ',
    shuffleOrder: 'ច្របល់លំដាប់',
    randomMixChallenge: 'ប្រកួតចម្រុះចៃដន្យ',
    startChallenge: 'ចាប់ផ្តើមប្រកួត',
    customTitleLabel: 'ចំណងជើងការប្រកួត',
    customTextLabel: 'បិទភ្ជាប់អត្ថបទខ្មែរ (មួយប្រយោគ ឬកថាខណ្ឌក្នុងមួយបន្ទាត់)',
    startCustomChallenge: 'ចាប់ផ្តើមអត្ថបទផ្ទាល់ខ្លួន',
  },
} as const;

export type TranslationKey = keyof typeof TRANSLATIONS.en;

type LocaleContextValue = {
  locale: Locale;
  setLocale: (next: Locale) => void;
  toggleLocale: () => void;
  t: (key: TranslationKey) => string;
};

const LocaleContext = createContext<LocaleContextValue | null>(null);

function loadInitialLocale(): Locale {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const saved = window.localStorage.getItem(LOCALE_STORAGE_KEY);
      if (saved === 'km' || saved === 'en') return saved;
    }
  } catch {
    // ignore
  }
  return 'en';
}

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(loadInitialLocale);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(LOCALE_STORAGE_KEY, next);
      }
    } catch {
      // ignore
    }
  }, []);

  const toggleLocale = useCallback(() => {
    setLocale(locale === 'en' ? 'km' : 'en');
  }, [locale, setLocale]);

  const t = useCallback(
    (key: TranslationKey) => TRANSLATIONS[locale][key],
    [locale],
  );

  return (
    <LocaleContext.Provider value={{ locale, setLocale, toggleLocale, t }}>
      {children}
    </LocaleContext.Provider>
  );
}

export function useLocale(): LocaleContextValue {
  const ctx = useContext(LocaleContext);
  if (!ctx) {
    return {
      locale: 'en',
      setLocale: () => {},
      toggleLocale: () => {},
      t: (key) => TRANSLATIONS.en[key],
    };
  }
  return ctx;
}
