import {
  progressStore,
  type LessonProgressRecord,
} from '../storage/progressStore';

export type { LessonProgressRecord };

export function getLessonProgressRecords(): LessonProgressRecord[] {
  return progressStore.getLessonProgressRecords();
}
