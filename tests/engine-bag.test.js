import { describe, expect, it } from 'vitest';
import {
  ACTIVE_PIECE_DEFINITIONS,
  CUMULATIVE_SPAWN_WEIGHTS,
  ColorBag,
  TOTAL_SPAWN_WEIGHT,
  drawWeightedPiece,
  getFittingActivePieces,
} from '../src/engine/bag.js';
import { createBoard } from '../src/engine/board.js';
import { PALETTE_COLOR_KEYS, PIECE_SPAWN_WEIGHTS } from '../src/game-data.js';

describe('engine/bag', () => {
  it('excludes all zero-weight pieces from ACTIVE_PIECE_DEFINITIONS', () => {
    expect(ACTIVE_PIECE_DEFINITIONS.length).toBeGreaterThan(0);
    expect(CUMULATIVE_SPAWN_WEIGHTS.length).toBe(ACTIVE_PIECE_DEFINITIONS.length);
    expect(TOTAL_SPAWN_WEIGHT).toBeGreaterThan(0);

    for (const def of ACTIVE_PIECE_DEFINITIONS) {
      expect(PIECE_SPAWN_WEIGHTS[def.id]).toBeGreaterThan(0);
      expect(def.id.startsWith('stair_2_')).toBe(false);
      expect(def.id.startsWith('stair_3_')).toBe(false);
    }
  });

  it('drawWeightedPiece handles boundary RNG values safely without throwing', () => {
    const first = drawWeightedPiece(() => 0);
    const mid = drawWeightedPiece(() => 0.5);
    const nearOne = drawWeightedPiece(() => 0.9999999999999999);
    const exactOne = drawWeightedPiece(() => 1.0);

    expect(first).toBe(ACTIVE_PIECE_DEFINITIONS[0]);
    expect(ACTIVE_PIECE_DEFINITIONS).toContain(mid);
    expect(nearOne).toBe(ACTIVE_PIECE_DEFINITIONS[ACTIVE_PIECE_DEFINITIONS.length - 1]);
    expect(exactOne).toBe(ACTIVE_PIECE_DEFINITIONS[ACTIVE_PIECE_DEFINITIONS.length - 1]);
  });

  it('getFittingActivePieces never returns zero-weight stair_2_* or stair_3_* pieces', () => {
    const emptyBoard = createBoard(10);
    const fitting = getFittingActivePieces(emptyBoard);

    expect(fitting.length).toBe(ACTIVE_PIECE_DEFINITIONS.length);
    for (const def of fitting) {
      expect(PIECE_SPAWN_WEIGHTS[def.id]).toBeGreaterThan(0);
      expect(def.id).not.toMatch(/^stair_[23]_/);
    }

    // Constrained board where only a 1x1 dot fits
    const tightBoard = createBoard(8).map((row) => row.map(() => 1));
    tightBoard[3][3] = 0;
    const tightFitting = getFittingActivePieces(tightBoard);
    expect(tightFitting.map((d) => d.id)).toEqual(['dot_1']);
  });

  it('ColorBag drains and refills cleanly even when all remaining items are excluded', () => {
    let seed = 1234;
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0x100000000;
    };

    // Start with a bag whose only remaining keys are all in the exclusion list
    const excluded = PALETTE_COLOR_KEYS.slice(0, 3);
    const bag = new ColorBag([...excluded], PALETTE_COLOR_KEYS, rng);

    const chosen = bag.next(excluded);
    expect(excluded).not.toContain(chosen);
    expect(PALETTE_COLOR_KEYS).toContain(chosen);
    // Refilled bag had 6 items and spliced 1 out => 5 remaining
    expect(bag.toArray()).toHaveLength(PALETTE_COLOR_KEYS.length - 1);
    expect(bag.toArray()).not.toContain(chosen);

    // Repeated draws under 3-color exclusion must always drain and stay balanced
    const counts = Object.fromEntries(PALETTE_COLOR_KEYS.map((k) => [k, 0]));
    const rollingExclude = [];
    for (let i = 0; i < 600; i++) {
      const nextColor = bag.next(rollingExclude);
      expect(rollingExclude).not.toContain(nextColor);
      counts[nextColor]++;
      rollingExclude.push(nextColor);
      if (rollingExclude.length > 3) rollingExclude.shift();
    }

    // Every palette key should appear with balanced frequency
    for (const key of PALETTE_COLOR_KEYS) {
      expect(counts[key]).toBeGreaterThan(60);
    }
  });
});
