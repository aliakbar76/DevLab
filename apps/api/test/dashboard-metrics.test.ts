import { describe, expect, it } from 'vitest';
import { completionPercent } from '../src/dashboard/dashboard.metrics';

describe('completionPercent', () => {
  it('is zero when there are no tasks', () => {
    expect(completionPercent(0, 0)).toBe(0);
  });

  it('rounds done divided by total', () => {
    expect(completionPercent(0, 4)).toBe(0);
    expect(completionPercent(1, 2)).toBe(50);
    expect(completionPercent(1, 3)).toBe(33);
    expect(completionPercent(2, 3)).toBe(67);
    expect(completionPercent(3, 3)).toBe(100);
  });

  it('stays inside 0 to 100', () => {
    expect(completionPercent(8, 3)).toBe(100);
    expect(completionPercent(-1, 4)).toBe(0);
  });
});
