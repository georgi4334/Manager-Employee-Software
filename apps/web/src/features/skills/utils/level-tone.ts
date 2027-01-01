import type { SkillLevel } from '@intime/contracts';

/** The colour of a level, from cool (Beginner) to warm (Expert). The level is always written as a word as well. */
export const LEVEL_TONE: Record<SkillLevel, { fill: string; preview: string; text: string }> = {
  1: { fill: 'bg-level-1', preview: 'bg-level-1/40', text: 'text-level-1' },
  2: { fill: 'bg-level-2', preview: 'bg-level-2/40', text: 'text-level-2' },
  3: { fill: 'bg-level-3', preview: 'bg-level-3/40', text: 'text-level-3' },
  4: { fill: 'bg-level-4', preview: 'bg-level-4/40', text: 'text-level-4' },
  5: { fill: 'bg-level-5', preview: 'bg-level-5/40', text: 'text-level-5' },
};
