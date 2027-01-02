import { commentRequestSchema } from '@intime/contracts';
import { describe, expect, it } from 'vitest';
import { DEMO_TALKS } from './demo-seed.comments.js';

describe('demo talks', () => {
  it.each(DEMO_TALKS.map((talk) => [talk.title, talk] as const))(
    '"%s" can have happened',
    (_, talk) => {
      const hours = talk.steps.map((step) => step.hoursAgo);
      expect(hours).toEqual([...hours].sort((a, b) => b - a)); // oldest first
      expect(Math.min(...hours)).toBeGreaterThan(0);

      let status = 'todo';
      for (const step of talk.steps) {
        expect([step.text, step.to].filter((value) => value !== undefined)).toHaveLength(1);
        if (step.text)
          expect(commentRequestSchema.safeParse({ text: step.text }).success).toBe(true);
        if (step.to) {
          expect(step.to).not.toBe(status);
          status = step.to;
        }
      }
    },
  );

  it('shows a mention, a link, an edited comment and a move', () => {
    const steps = DEMO_TALKS.flatMap((talk) => talk.steps);
    expect(steps.some((step) => step.text?.includes('{assignee}'))).toBe(true);
    expect(steps.some((step) => step.text?.includes('https://'))).toBe(true);
    expect(steps.some((step) => step.edited)).toBe(true);
    expect(steps.some((step) => step.to)).toBe(true);
  });
});
