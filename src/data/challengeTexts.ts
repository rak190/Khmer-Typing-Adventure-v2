import { findKhmerKeyByOutput } from './keyboardMap';

export type ChallengeCategory =
  | 'proverb'
  | 'story'
  | 'school'
  | 'tech'
  | 'daily'
  | 'heritage';

export type ChallengeDifficulty =
  | 'beginner'
  | 'intermediate'
  | 'advanced'
  | 'expert';

export type ChallengeTextPreset = {
  id: string;
  category: ChallengeCategory;
  difficulty: ChallengeDifficulty;
  titleKh: string;
  titleEn: string;
  description: string;
  descriptionKh: string;
  items: string[];
};

export const KHMER_CHALLENGE_PRESETS: readonly ChallengeTextPreset[] = [
  {
    id: 'proverbs-wisdom',
    category: 'proverb',
    difficulty: 'intermediate',
    titleKh: 'សុភាសិតខ្មែរ — ការព្យាយាម និងចំណេះដឹង',
    titleEn: 'Khmer Proverbs — Perseverance & Wisdom',
    description: 'Classic Cambodian proverbs celebrating learning, patience, and unity.',
    descriptionKh: 'សុភាសិតខ្មែរបុរាណស្តីពីការសិក្សា ភាពអត់ធ្មត់ និងសាមគ្គីភាព។',
    items: [
      'តក់ៗពេញបំពង់។',
      'ចេះពីរៀន មានពីរក។',
      'ស៊ូស្លាប់បាកុំឲ្យស្លាប់មេ ស៊ូលិចទូកកណ្តាលទន្លេកុំឲ្យភ្លើងឆេះផ្ទះ។',
      'ដំណើរឆ្ងាយចាប់ផ្តើមពីជំហានទីមួយ។',
      'ចំណេះដឹងជាទ្រព្យដែលគ្មានអ្នកណាអាចលួចបាន។',
      'សាមគ្គីជាកម្លាំង។',
    ],
  },
  {
    id: 'proverbs-harmony',
    category: 'proverb',
    difficulty: 'intermediate',
    titleKh: 'សុភាសិតខ្មែរ — សីលធម៌ និងសហគមន៍',
    titleEn: 'Khmer Proverbs — Kindness & Community',
    description: 'Timeless proverbs on respect, gratitude, and caring for one another.',
    descriptionKh: 'សុភាសិតបង្រៀនអំពីការគោរពគ្នា កតញ្ញូ និងការជួយយកអាសា។',
    items: [
      'ទឹកត្រជាក់ត្រីកុំ។',
      'គោរពចាស់ទុំទើបមានសំណាងល្អ។',
      'ធ្វើល្អបានល្អ ធ្វើអាក្រក់បានអាក្រក់។',
      'មានមិត្តល្អប្រសើរជាងមានមាសប្រាក់។',
      'អ្នកមានប្រាជ្ញាតែងចេះគោរពអ្នកដទៃ។',
    ],
  },
  {
    id: 'story-angkor-morning',
    category: 'story',
    difficulty: 'advanced',
    titleKh: 'រឿងខ្លី — ព្រឹកព្រលឹមនៅប្រាសាទអង្គរ',
    titleEn: 'Short Story — Sunrise at Angkor Wat',
    description: 'A peaceful Cambodian morning story practicing smooth sentences and Coeng clusters.',
    descriptionKh: 'រឿងខ្លីពេលព្រឹកនៅអង្គរ ដើម្បីហាត់វាយប្រយោគ និងជើងអក្សរខ្មែរ។',
    items: [
      'ព្រឹកព្រលឹមថ្ងៃនេះមេឃស្រឡះល្អណាស់។',
      'ពន្លឺព្រះអាទិត្យរះចាំងលើកំពូលប្រាសាទអង្គរវត្តយ៉ាងស្រស់ស្អាត។',
      'កុមារីនិងកុមារាដើរទៅសាលារៀនដោយស្នាមញញឹមរីករាយ។',
      'ពួកគេខិតខំរៀនអាននិងវាយអក្សរខ្មែរជារៀងរាល់ថ្ងៃ។',
      'ភាសាខ្មែរជាមរតកប្រពៃណីមានតម្លៃរបស់ប្រជាជាតិកម្ពុជា។',
    ],
  },
  {
    id: 'story-mekong-village',
    category: 'story',
    difficulty: 'advanced',
    titleKh: 'រឿងខ្លី — ភូមិកំណើតមាត់ទន្លេមេគង្គ',
    titleEn: 'Short Story — Village by the Mekong River',
    description: 'Rich vocabulary with Shift vowels, punctuation, and natural Khmer cadence.',
    descriptionKh: 'រឿងខ្លីភូមិមាត់ទន្លេមេគង្គ ហាត់ស្រៈនិស្ស័យ និងសញ្ញាខណ្ឌ។',
    items: [
      'ភូមិរបស់ខ្ញុំស្ថិតនៅតាមបណ្តោយមាត់ទន្លេមេគង្គ។',
      'នៅពេលល្ងាចខ្យល់បក់ត្រជាក់ធ្វើឲ្យដើមត្នោតយោលយោគ។',
      'អ្នកភូមិតែងតែជួយគ្នាទៅវិញទៅមកក្នុងការងារកសិកម្ម។',
      'សំឡេងសើចសប្បាយរបស់កុមារបានបន្លឺឡើងពេញភូមិ។',
      'ខ្ញុំស្រឡាញ់ទឹកដីនិងប្រពៃណីខ្មែរជារៀងរហូត។',
    ],
  },
  {
    id: 'school-life',
    category: 'school',
    difficulty: 'beginner',
    titleKh: 'ជីវិតសាលារៀន — ថ្នាក់រៀន និងការសិក្សា',
    titleEn: 'School Life — Classroom & Teamwork',
    description: 'Friendly Khmer words and short classroom sentences on teachers, reading, and homework.',
    descriptionKh: 'ពាក្យ និងប្រយោគខ្លីៗអំពីគ្រូបង្រៀន ថ្នាក់រៀន ការអាន និងកិច្ចការផ្ទះ។',
    items: [
      'សាលារៀន',
      'គ្រូបង្រៀន',
      'ថ្នាក់រៀនស្អាត',
      'អានសៀវភៅ',
      'កិច្ចការផ្ទះ',
      'សិស្សល្អគោរពលោកគ្រូអ្នកគ្រូ។',
      'យើងរៀនអក្សរខ្មែររាល់ព្រឹក។',
      'កុមារស្តាប់គ្រូពន្យល់មេរៀន។',
      'មិត្តភក្តិជួយគ្នាធ្វើការជាក្រុម។',
      'សៀវភៅនិងប៊ិចនៅលើតុ។',
      'បណ្ណាល័យសាលាមានសៀវភៅច្រើន។',
      'យើងសរសេរអក្សរឲ្យបានស្អាត។',
      'ការសិក្សានាំមកនូវអនាគតភ្លឺស្វាង។',
      'សិស្សពូកែឧស្សាហ៍ហាត់វាយអក្សរ។',
    ],
  },
  {
    id: 'daily-cambodia',
    category: 'daily',
    difficulty: 'intermediate',
    titleKh: 'ជីវិតប្រចាំថ្ងៃនៅកម្ពុជា — គ្រួសារ និងភូមិស្រុក',
    titleEn: 'Cambodian Daily Life — Family & Market',
    description: 'Everyday Khmer sentences about family meals, markets, rice farming, Remork rides, and helpful neighbors.',
    descriptionKh: 'ប្រយោគប្រចាំថ្ងៃអំពីគ្រួសារ ផ្សារ ការធ្វើស្រែ រ៉ឺម៉ក និងអ្នកជិតខាង។',
    items: [
      'ពេលព្រឹកម្តាយខ្ញុំទៅផ្សារទិញបន្លែនិងត្រីស្រស់។',
      'បងប្រុសជិះរ៉ឺម៉កកង់បីទៅធ្វើការនៅទីក្រុងភ្នំពេញ។',
      'គ្រួសារខ្ញុំហូបបាយជុំគ្នាដោយក្តីស្រឡាញ់។',
      'កសិករភ្ជួររាស់ដីស្រែនៅរដូវវស្សា។',
      'អ្នកជិតខាងតែងតែជួយយកអាសាគ្នាគ្រប់ពេលវេលា។',
      'យាយនិងតាអង្គុយផឹកតែនៅមុខផ្ទះឈើ។',
      'កុមារជួយបោសសម្អាតទីធ្លាផ្ទះមុនទៅរៀន។',
      'ផ្លែឈើខ្មែរនៅតាមទីផ្សារមានរសជាតិឆ្ងាញ់ពិសា។',
      'ពេលល្ងាចមនុស្សម្នាដើរលេងតាមមាត់ទន្លេ។',
      'ទឹកភ្លៀងធ្លាក់ស្រោចស្រពដំណាំស្រូវឲ្យលូតលាស់ល្អ។',
      'ពួកយើងនាំគ្នារក្សាអនាម័យភូមិឃុំឲ្យស្អាតជានិច្ច។',
      'ភ្នំពេញមានផ្លូវធំទូលាយនិងភ្លើងបំភ្លឺច្បាស់។',
      'ការចែករំលែកនាំមកនូវស្នាមញញឹមក្នុងសហគមន៍។',
    ],
  },
  {
    id: 'tech-ict',
    category: 'tech',
    difficulty: 'advanced',
    titleKh: 'បច្ចេកវិទ្យា និងឌីជីថល — កុំព្យូទ័រ និងអ៊ីនធឺណិត',
    titleEn: 'Technology & ICT — Keyboards & Digital Literacy',
    description: 'Khmer ICT vocabulary and sentences covering computers, touch typing, internet safety, and coding.',
    descriptionKh: 'ពាក្យ និងប្រយោគបច្ចេកវិទ្យាអំពីកុំព្យូទ័រ ក្តារចុច សុវត្ថិភាពអ៊ីនធឺណិត និងកូដ។',
    items: [
      'កុំព្យូទ័រជួយឲ្យការសិក្សាកាន់តែងាយស្រួលនិងរហ័ស។',
      'ការវាយក្តារចុចខ្មែរយូនីកូដត្រូវការភាពស្ទាត់ជំនាញ។',
      'សិស្សប្រើម្រាមដៃទាំងដប់ដើម្បីវាយអក្សរឲ្យបានត្រឹមត្រូវ។',
      'សូមរក្សាពាក្យសម្ងាត់របស់អ្នកឲ្យមានសុវត្ថិភាពខ្ពស់។',
      'កុំចុចលើតំណភ្ជាប់ដែលមិនស្គាល់ប្រភពច្បាស់លាស់។',
      'យើងរៀនសរសេរកូដដើម្បីបង្កើតកម្មវិធីអប់រំថ្មីៗ។',
      'អ៊ីនធឺណិតផ្តល់ចំណេះដឹងទូលំទូលាយដល់យុវជនកម្ពុជា។',
      'អក្ខរកម្មឌីជីថលជួយសិស្សត្រៀមខ្លួនសម្រាប់ការងារអនាគត។',
      'សូមរក្សាទុកឯកសារសំខាន់ៗឲ្យបានទៀងទាត់។',
      'បច្ចេកវិទ្យាជួយភ្ជាប់ទំនាក់ទំនងគ្រូនិងសិស្សទូទាំងប្រទេស។',
      'ម៉ាស៊ីនព្រីននិងអេក្រង់ត្រូវការការថែទាំត្រឹមត្រូវ។',
      'យើងប្រើប្រាស់បណ្តាញសង្គមដោយការទទួលខុសត្រូវខ្ពស់។',
      'កម្មវិធីសិក្សាឌីជីថលជំរុញភាពច្នៃប្រឌិតរបស់កុមារ។',
    ],
  },
  {
    id: 'cambodian-heritage',
    category: 'heritage',
    difficulty: 'expert',
    titleKh: 'មរតកវប្បធម៌ខ្មែរ — អង្គរ និងសិល្បៈបុរាណ',
    titleEn: 'Cambodian Heritage — Angkor, Apsara & Chapei',
    description: 'Coeng-rich passages celebrating Angkor Wat, Bayon, Apsara dance, Chapei Dang Veng, and Khmer history.',
    descriptionKh: 'អត្ថបទជើងអក្សរចម្រុះអំពីប្រាសាទអង្គរវត្ត បាយ័ន របាំអប្សរា និងចាប៉ីដងវែង។',
    items: [
      'ប្រាសាទអង្គរវត្តជានិមិត្តរូបឧត្តុង្គឧត្តមនៃប្រទេសកម្ពុជា។',
      'ប្រាសាទបាយ័នល្បីល្បាញដោយសារកំពូលមុខបួនញញឹមយ៉ាងស្រទន់។',
      'របាំអប្សរាបង្ហាញពីក្បាច់រាំយ៉ាងទន់ភ្លន់និងប្រណីតរបស់ខ្មែរ។',
      'ចាប៉ីដងវែងជាឧបករណ៍ភ្លេងបុរាណយ៉ាងពិរោះរណ្តំចិត្ត។',
      'ប្រវត្តិសាស្ត្រខ្មែរបានបន្សល់ទុកនូវស្ថាបត្យកម្មថ្មភក់យ៉ាងអស្ចារ្យ។',
      'គម្ពីរស្លឹករឹតរក្សាទុកចំណេះដឹងអក្សរសាស្ត្រខ្មែរតាំងពីបុរាណ។',
      'ចម្លាក់លៀននៅលើជញ្ជាំងប្រាសាទរៀបរាប់ពីជីវភាពប្រជារាស្ត្រ។',
      'ក្រមាខ្មែរជាសម្លៀកបំពាក់ប្រពៃណីដែលមានប្រយោជន៍ច្រើនយ៉ាង។',
      'ពិធីបុណ្យចូលឆ្នាំថ្មីប្រពៃណីជាតិនាំមកនូវក្តីសប្បាយរីករាយ។',
      'ស្គរជ័យនិងភ្លេងពិណពាទ្យបន្លឺឡើងក្នុងពិធីបុណ្យសំខាន់ៗ។',
      'ស្ត្រីនិងយុវជនខ្មែររួមគ្នាថែរក្សាអត្តសញ្ញាណជាតិឲ្យគង់វង្ស។',
      'អក្សរសាស្ត្រខ្មែរមានប្រព័ន្ធជើងអក្សរយ៉ាងសម្បូរបែប។',
      'បេតិកភណ្ឌពិភពលោកនៅខេត្តសៀមរាបទាក់ទាញភ្ញៀវទេសចររាប់លាននាក់។',
    ],
  },
];

/**
 * Non-mutating Fisher-Yates shuffle returning a new array.
 */
export function shuffleItems<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

/**
 * Builds a fresh randomized mix of Khmer passages across matching collections.
 */
export function buildRandomChallengeItems(
  difficulty: ChallengeDifficulty | 'all',
  count = 15,
): string[] {
  const matching =
    difficulty === 'all'
      ? KHMER_CHALLENGE_PRESETS
      : KHMER_CHALLENGE_PRESETS.filter((p) => p.difficulty === difficulty);
  const pool = matching.flatMap((p) => p.items);
  return shuffleItems(pool).slice(0, Math.max(1, count));
}

/**
 * Cleans teacher-pasted custom Khmer text into NiDA-typeable lines/sentences.
 * Filters out characters that cannot be produced on the NiDA layout while preserving Khmer Unicode fidelity.
 */
export function normalizeCustomKhmerText(raw: string): string[] {
  const lines = raw
    .split(/\r?\n+/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  const cleaned: string[] = [];
  for (const line of lines) {
    const kept: string[] = [];
    const chars = [...line];
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i];
      if (ch === ' ' || ch === '\u200B' || ch === '\u17D2' || findKhmerKeyByOutput(ch)) {
        kept.push(ch);
      } else if (i + 1 < chars.length && findKhmerKeyByOutput(ch + chars[i + 1])) {
        kept.push(ch, chars[i + 1]);
        i += 1;
      }
    }
    const text = kept.join('').trim();
    if (text.length > 0) {
      cleaned.push(text);
    }
  }
  return cleaned;
}
