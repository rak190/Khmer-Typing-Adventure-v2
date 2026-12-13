import { findKhmerKeyByOutput } from './keyboardMap';

export type ChallengeTextPreset = {
  id: string;
  category: 'proverb' | 'story';
  titleKh: string;
  titleEn: string;
  description: string;
  items: string[];
};

export const KHMER_CHALLENGE_PRESETS: readonly ChallengeTextPreset[] = [
  {
    id: 'proverbs-wisdom',
    category: 'proverb',
    titleKh: 'សុភាសិតខ្មែរ — ការព្យាយាម និងចំណេះដឹង',
    titleEn: 'Khmer Proverbs — Perseverance & Wisdom',
    description: 'Classic Cambodian proverbs celebrating learning, patience, and unity.',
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
    titleKh: 'សុភាសិតខ្មែរ — សីលធម៌ និងសហគមន៍',
    titleEn: 'Khmer Proverbs — Kindness & Community',
    description: 'Timeless proverbs on respect, gratitude, and caring for one another.',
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
    titleKh: 'រឿងខ្លី — ព្រឹកព្រលឹមនៅប្រាសាទអង្គរ',
    titleEn: 'Short Story — Sunrise at Angkor Wat',
    description: 'A peaceful Cambodian morning story practicing smooth sentences and Coeng clusters.',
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
    titleKh: 'រឿងខ្លី — ភូមិកំណើតមាត់ទន្លេមេគង្គ',
    titleEn: 'Short Story — Village by the Mekong River',
    description: 'Rich vocabulary with Shift vowels, punctuation, and natural Khmer cadence.',
    items: [
      'ភូមិរបស់ខ្ញុំស្ថិតនៅតាមបណ្តោយមាត់ទន្លេមេគង្គ។',
      'នៅពេលល្ងាចខ្យល់បក់ត្រជាក់ធ្វើឲ្យដើមត្នោតយោលយោគ។',
      'អ្នកភូមិតែងតែជួយគ្នាទៅវិញទៅមកក្នុងការងារកសិកម្ម។',
      'សំឡេងសើចសប្បាយរបស់កុមារបានបន្លឺឡើងពេញភូមិ។',
      'ខ្ញុំស្រឡាញ់ទឹកដីនិងប្រពៃណីខ្មែរជារៀងរហូត។',
    ],
  },
];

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
