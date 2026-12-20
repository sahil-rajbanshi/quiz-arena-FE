import { describe, expect, it } from 'vitest';
import {
  avatarTone,
  formatCountdown,
  formatDuration,
  formatNumber,
  formatRelative,
  formatResponseTime,
  initials,
  optionLetter,
  ordinal,
  pluralize,
  potentialPoints,
} from './format';

describe('ordinal', () => {
  it('handles standard suffixes', () => {
    expect(ordinal(1)).toBe('1st');
    expect(ordinal(2)).toBe('2nd');
    expect(ordinal(3)).toBe('3rd');
    expect(ordinal(4)).toBe('4th');
    expect(ordinal(21)).toBe('21st');
    expect(ordinal(22)).toBe('22nd');
    expect(ordinal(23)).toBe('23rd');
  });

  it('handles the 11–13 exception', () => {
    expect(ordinal(11)).toBe('11th');
    expect(ordinal(12)).toBe('12th');
    expect(ordinal(13)).toBe('13th');
    expect(ordinal(111)).toBe('111th');
    expect(ordinal(112)).toBe('112th');
    expect(ordinal(113)).toBe('113th');
  });
});

describe('formatDuration', () => {
  it('picks the largest useful units', () => {
    expect(formatDuration(0)).toBe('0s');
    expect(formatDuration(45)).toBe('45s');
    expect(formatDuration(125)).toBe('2m 5s');
    expect(formatDuration(3_600 + 5 * 60)).toBe('1h 5m');
    expect(formatDuration(2 * 86_400 + 3 * 3_600 + 59)).toBe('2d 3h');
  });

  it('clamps negatives to zero', () => {
    expect(formatDuration(-10)).toBe('0s');
  });
});

describe('formatCountdown', () => {
  it('renders m:ss and rounds remaining milliseconds up', () => {
    expect(formatCountdown(0)).toBe('0:00');
    expect(formatCountdown(-500)).toBe('0:00');
    expect(formatCountdown(1)).toBe('0:01');
    expect(formatCountdown(59_001)).toBe('1:00');
    expect(formatCountdown(65_200)).toBe('1:06');
    expect(formatCountdown(600_000)).toBe('10:00');
  });
});

describe('formatResponseTime', () => {
  it('formats sub-second and multi-second durations', () => {
    expect(formatResponseTime(null)).toBe('—');
    expect(formatResponseTime(undefined)).toBe('—');
    expect(formatResponseTime(0)).toBe('0 ms');
    expect(formatResponseTime(842)).toBe('842 ms');
    expect(formatResponseTime(1_500)).toBe('1.50 s');
    expect(formatResponseTime(12_340)).toBe('12.3 s');
  });
});

describe('formatNumber', () => {
  it('returns an em dash for missing or non-finite values', () => {
    expect(formatNumber(null)).toBe('—');
    expect(formatNumber(undefined)).toBe('—');
    expect(formatNumber(Number.NaN)).toBe('—');
    expect(formatNumber(Number.POSITIVE_INFINITY)).toBe('—');
  });

  it('formats numbers', () => {
    expect(formatNumber(0)).toBe('0');
    expect(formatNumber(1234)).toBe((1234).toLocaleString());
  });
});

describe('formatRelative', () => {
  const now = Date.parse('2026-01-10T12:00:00.000Z');

  it('returns em dash for invalid or missing values', () => {
    expect(formatRelative(null)).toBe('—');
    expect(formatRelative('not-a-date', now)).toBe('—');
  });

  it('describes recent, minute, hour and day offsets', () => {
    expect(formatRelative(new Date(now - 10_000), now)).toBe('just now');
    expect(formatRelative(new Date(now + 10_000), now)).toBe('in a moment');
    expect(formatRelative(new Date(now - 5 * 60_000), now)).toBe('5 min ago');
    expect(formatRelative(new Date(now + 90 * 60_000), now)).toBe('2 hrs from now');
    expect(formatRelative(new Date(now - 26 * 3_600_000), now)).toBe('1 day ago');
    expect(formatRelative(new Date(now - 2 * 86_400_000), now)).toBe('2 days ago');
  });

  it('falls back to an absolute date after a week', () => {
    const result = formatRelative(new Date(now - 10 * 86_400_000), now);
    expect(result).not.toMatch(/ago|from now/);
    expect(result).toMatch(/2025/);
  });
});

describe('initials', () => {
  it('builds initials from single and multi-word usernames', () => {
    expect(initials('quizmaster')).toBe('QU');
    expect(initials('ada_lovelace')).toBe('AL');
    expect(initials('grace brewster hopper')).toBe('GB');
    expect(initials('  x  ')).toBe('X');
    expect(initials('')).toBe('?');
    expect(initials(null)).toBe('?');
  });
});

describe('pluralize and optionLetter', () => {
  it('pluralizes correctly', () => {
    expect(pluralize(1, 'player')).toBe('1 player');
    expect(pluralize(2, 'player')).toBe('2 players');
    expect(pluralize(0, 'finished game')).toBe('0 finished games');
  });

  it('maps option indexes to letters', () => {
    expect(optionLetter(0)).toBe('A');
    expect(optionLetter(1)).toBe('B');
    expect(optionLetter(2)).toBe('C');
    expect(optionLetter(3)).toBe('D');
  });
});

describe('avatarTone', () => {
  it('is deterministic and within the 6-tone palette', () => {
    for (const seed of ['user-1', 'user-2', 'ada', '']) {
      const tone = avatarTone(seed);
      expect(tone).toBe(avatarTone(seed));
      expect(tone).toBeGreaterThanOrEqual(0);
      expect(tone).toBeLessThan(6);
    }
  });
});

describe('potentialPoints', () => {
  it('awards full points instantly and half points at the limit', () => {
    expect(potentialPoints(1000, 20, 0)).toBe(1000);
    expect(potentialPoints(1000, 20, 20_000)).toBe(500);
  });

  it('interpolates linearly in between and clamps out-of-range times', () => {
    expect(potentialPoints(1000, 20, 10_000)).toBe(750);
    expect(potentialPoints(1000, 20, 10_000)).toBe(
      Math.round(1000 * (1 - 0.5 * (10_000 / 20_000))),
    );
    expect(potentialPoints(1000, 20, 60_000)).toBe(500);
    expect(potentialPoints(1000, 20, -500)).toBe(1000);
    expect(potentialPoints(500, 10, 5_000)).toBe(375);
  });
});
