import {
  PALETTE_COLOR_KEYS,
  PIECE_DEFINITIONS,
  PIECE_SPAWN_WEIGHTS,
} from '../game-data.js';
import { canPieceFitAnywhere } from './board.js';

function buildWeightedPool(definitions, weights) {
  const active = [];
  const cumulative = [];
  let runningTotal = 0;

  for (let i = 0; i < definitions.length; i++) {
    const def = definitions[i];
    const weight = weights[def.id];
    if (!Number.isFinite(weight) || weight < 0) {
      throw new Error(`Invalid spawn weight for piece "${def.id}"`);
    }
    if (weight > 0) {
      runningTotal += weight;
      active.push(def);
      cumulative.push(runningTotal);
    }
  }

  if (runningTotal <= 0 || active.length === 0) {
    throw new Error('At least one piece must have a positive spawn weight');
  }

  return {
    active,
    cumulative: Float64Array.from(cumulative),
    totalWeight: runningTotal,
  };
}

const WEIGHTED_POOL = buildWeightedPool(PIECE_DEFINITIONS, PIECE_SPAWN_WEIGHTS);

export const ACTIVE_PIECE_DEFINITIONS = Object.freeze(WEIGHTED_POOL.active);
export const CUMULATIVE_SPAWN_WEIGHTS = WEIGHTED_POOL.cumulative;
export const TOTAL_SPAWN_WEIGHT = WEIGHTED_POOL.totalWeight;

/**
 * Draws a piece definition using the precomputed cumulative weight table
 * (O(log N) binary search) with a safe fallback to the last active entry.
 */
export function drawWeightedPiece(rng = Math.random) {
  const target = rng() * TOTAL_SPAWN_WEIGHT;
  let lo = 0;
  let hi = CUMULATIVE_SPAWN_WEIGHTS.length - 1;

  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (target < CUMULATIVE_SPAWN_WEIGHTS[mid]) {
      hi = mid;
    } else {
      lo = mid + 1;
    }
  }

  return (
    ACTIVE_PIECE_DEFINITIONS[lo] ||
    ACTIVE_PIECE_DEFINITIONS[ACTIVE_PIECE_DEFINITIONS.length - 1]
  );
}

/**
 * Returns all strictly active (weight > 0) piece definitions that fit on `board`.
 */
export function getFittingActivePieces(board, canFitFn = canPieceFitAnywhere) {
  const fitting = [];
  for (let i = 0; i < ACTIVE_PIECE_DEFINITIONS.length; i++) {
    const def = ACTIVE_PIECE_DEFINITIONS[i];
    if (canFitFn(board, def.matrix)) {
      fitting.push(def);
    }
  }
  return fitting;
}

/**
 * Balanced palette color bag that always drains and refills cleanly
 * even when all remaining keys in the bag are excluded.
 */
export class ColorBag {
  constructor(initialBag = [], keys = PALETTE_COLOR_KEYS, rng = Math.random) {
    this.keys = [...keys];
    this.rng = rng;
    this.bag = Array.isArray(initialBag)
      ? initialBag.filter((k) => this.keys.includes(k))
      : [];
  }

  _shuffledKeys() {
    const shuffled = [...this.keys];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
  }

  next(excludeKeys = []) {
    if (this.bag.length === 0) {
      this.bag = this._shuffledKeys();
    }

    const candidateIdx = this.bag.findIndex((k) => !excludeKeys.includes(k));
    if (candidateIdx !== -1) {
      const [chosen] = this.bag.splice(candidateIdx, 1);
      return chosen;
    }

    // All remaining keys in the current bag are excluded: refill with a freshly
    // shuffled bag and splice out the chosen non-excluded key so the bag drains.
    this.bag = this._shuffledKeys();
    const refillIdx = this.bag.findIndex((k) => !excludeKeys.includes(k));
    if (refillIdx !== -1) {
      const [chosen] = this.bag.splice(refillIdx, 1);
      return chosen;
    }

    return this.bag.pop() || this.keys[0];
  }

  reset() {
    this.bag = [];
  }

  setBag(items) {
    this.bag = Array.isArray(items)
      ? items.filter((k) => this.keys.includes(k))
      : [];
  }

  toArray() {
    return [...this.bag];
  }
}
