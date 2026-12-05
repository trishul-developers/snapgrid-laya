import { describe, expect, it } from 'vitest';
import {
  advanceComboState,
  calculateCadenceBonus,
  calculateLineClearPoints,
  calculatePlacementPoints,
  isNewHighScore,
} from '../src/engine/scoring.js';
import { SCORING_CONFIG } from '../src/game-data.js';

describe('engine/scoring', () => {
  it('calculates base placement points accurately', () => {
    expect(calculatePlacementPoints(0)).toBe(0);
    expect(calculatePlacementPoints(-2)).toBe(0);
    expect(calculatePlacementPoints(1)).toBe(
      Math.floor(1 * SCORING_CONFIG.pointsPerTile * SCORING_CONFIG.multiplier)
    );
    expect(calculatePlacementPoints(5)).toBe(
      Math.floor(5 * SCORING_CONFIG.pointsPerTile * SCORING_CONFIG.multiplier)
    );
  });

  it('calculates cadence bonus and caps multiplier at cadenceMaxMultiplier', () => {
    const inactive = calculateCadenceBonus(false, 0, 3);
    expect(inactive).toEqual({ triggered: false, bonus: 0, nextSpeedMultiplier: 1 });

    const expired = calculateCadenceBonus(true, 0, 3);
    expect(expired).toEqual({ triggered: false, bonus: 0, nextSpeedMultiplier: 1 });

    const step2 = calculateCadenceBonus(true, 2500, 1);
    expect(step2.triggered).toBe(true);
    expect(step2.nextSpeedMultiplier).toBe(2);
    expect(step2.bonus).toBe(
      Math.floor(SCORING_CONFIG.cadenceBonusBasePoints * 2 * SCORING_CONFIG.multiplier)
    );

    const capped = calculateCadenceBonus(true, 1000, SCORING_CONFIG.cadenceMaxMultiplier);
    expect(capped.nextSpeedMultiplier).toBe(SCORING_CONFIG.cadenceMaxMultiplier);
  });

  it('calculates line clear points for 1-4 lines and 5+ lines with combo multipliers', () => {
    expect(calculateLineClearPoints(0, 3)).toBe(0);
    expect(calculateLineClearPoints(1, 1)).toBe(20);
    expect(calculateLineClearPoints(2, 2)).toBe(120);
    expect(calculateLineClearPoints(4, 1)).toBe(200);
    // 5 lines = 1000 + 400 = 1400 * 3 * 0.2 = 840
    expect(calculateLineClearPoints(5, 3)).toBe(840);
  });

  it('advances combo state with 2-drop grace period', () => {
    const c1 = advanceComboState(1, 0, 0, 0);
    expect(c1).toEqual({ comboStreak: 1, graceDrops: 0, maxCombo: 1 });

    // First non-clear drop keeps combo intact
    const g1 = advanceComboState(0, c1.comboStreak, c1.graceDrops, c1.maxCombo);
    expect(g1).toEqual({ comboStreak: 1, graceDrops: 1, maxCombo: 1 });

    // Clearing on next move increments combo and resets graceDrops
    const c2 = advanceComboState(2, g1.comboStreak, g1.graceDrops, g1.maxCombo);
    expect(c2).toEqual({ comboStreak: 2, graceDrops: 0, maxCombo: 2 });

    // Two consecutive non-clear drops reset comboStreak to 0, preserving maxCombo
    const m1 = advanceComboState(0, c2.comboStreak, c2.graceDrops, c2.maxCombo);
    const m2 = advanceComboState(0, m1.comboStreak, m1.graceDrops, m1.maxCombo);
    expect(m2).toEqual({ comboStreak: 0, graceDrops: 2, maxCombo: 2 });
  });

  it('isNewHighScore requires strictly higher positive score (fixes tie-score bug)', () => {
    expect(isNewHighScore(100, 0)).toBe(true);
    expect(isNewHighScore(101, 100)).toBe(true);
    // Tie score must NOT trigger NEW RECORD!
    expect(isNewHighScore(100, 100)).toBe(false);
    expect(isNewHighScore(50, 100)).toBe(false);
    expect(isNewHighScore(0, 0)).toBe(false);
    expect(isNewHighScore(-10, -20)).toBe(false);
    expect(isNewHighScore(Number.NaN, 0)).toBe(false);
  });
});
