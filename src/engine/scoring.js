import { SCORING_CONFIG } from '../game-data.js';

export function calculatePlacementPoints(tileCount, config = SCORING_CONFIG) {
  if (!Number.isFinite(tileCount) || tileCount <= 0) return 0;
  return Math.floor(tileCount * config.pointsPerTile * config.multiplier);
}

export function calculateCadenceBonus(
  cadenceActive,
  cadenceRemaining,
  currentSpeedMultiplier,
  config = SCORING_CONFIG
) {
  if (cadenceActive && cadenceRemaining > 0) {
    const nextSpeedMultiplier = Math.min(
      config.cadenceMaxMultiplier,
      Math.max(1, currentSpeedMultiplier) + 1
    );
    const bonus = Math.floor(
      config.cadenceBonusBasePoints * nextSpeedMultiplier * config.multiplier
    );
    return {
      triggered: true,
      bonus,
      nextSpeedMultiplier,
    };
  }

  return {
    triggered: false,
    bonus: 0,
    nextSpeedMultiplier: 1,
  };
}

export function calculateLineClearPoints(
  linesCleared,
  comboStreak,
  config = SCORING_CONFIG
) {
  if (!Number.isFinite(linesCleared) || linesCleared <= 0) return 0;
  const effectiveCombo = Math.max(1, comboStreak);
  const lineBasePts =
    linesCleared <= 4
      ? config.lineClearBasePoints[linesCleared]
      : config.lineClearBasePoints[4] +
        (linesCleared - 4) * config.pointsPerLineBeyondFour;

  return Math.floor(lineBasePts * effectiveCombo * config.multiplier);
}

export function advanceComboState(linesCleared, comboStreak, graceDrops, maxCombo) {
  if (linesCleared > 0) {
    const nextCombo = comboStreak + 1;
    return {
      comboStreak: nextCombo,
      graceDrops: 0,
      maxCombo: Math.max(maxCombo, nextCombo),
    };
  }

  const nextGrace = graceDrops + 1;
  return {
    comboStreak: nextGrace >= 2 ? 0 : comboStreak,
    graceDrops: nextGrace,
    maxCombo,
  };
}

export function isNewHighScore(score, prevBest = 0) {
  return (
    Number.isFinite(score) &&
    Number.isFinite(prevBest) &&
    score > 0 &&
    score > prevBest
  );
}
