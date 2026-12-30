import { describe, expect, it } from 'vitest';
import { createSeededRng, randomInt, seedFromString, shuffle } from './rng.js';

describe('createSeededRng', () => {
  it('produces the same sequence for the same seed', () => {
    const a = createSeededRng(42);
    const b = createSeededRng(42);
    const seqA = Array.from({ length: 20 }, () => a());
    const seqB = Array.from({ length: 20 }, () => b());
    expect(seqA).toEqual(seqB);
  });

  it('produces different sequences for different seeds', () => {
    const a = createSeededRng(1);
    const b = createSeededRng(2);
    const seqA = Array.from({ length: 20 }, () => a());
    const seqB = Array.from({ length: 20 }, () => b());
    expect(seqA).not.toEqual(seqB);
  });

  it('stays within [0, 1)', () => {
    const rng = createSeededRng(7);
    for (let i = 0; i < 1000; i++) {
      const v = rng();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});

describe('seedFromString', () => {
  it('is deterministic for the same input', () => {
    expect(seedFromString('BCDF')).toBe(seedFromString('BCDF'));
  });

  it('differs for different inputs', () => {
    expect(seedFromString('BCDF')).not.toBe(seedFromString('GHJK'));
  });
});

describe('randomInt', () => {
  it('never returns max or above, and never negative', () => {
    const rng = createSeededRng(99);
    for (let i = 0; i < 1000; i++) {
      const v = randomInt(rng, 6);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(6);
    }
  });
});

describe('shuffle', () => {
  it('does not mutate the input and preserves all elements', () => {
    const input = [1, 2, 3, 4, 5];
    const rng = createSeededRng(3);
    const out = shuffle(input, rng);
    expect(input).toEqual([1, 2, 3, 4, 5]);
    expect([...out].sort()).toEqual(input);
  });

  it('is deterministic for the same seed', () => {
    const input = [1, 2, 3, 4, 5, 6, 7, 8];
    const a = shuffle(input, createSeededRng(123));
    const b = shuffle(input, createSeededRng(123));
    expect(a).toEqual(b);
  });
});
