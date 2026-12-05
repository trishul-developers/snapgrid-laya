import { performance } from 'node:perf_hooks';
import {
  PIECE_DEFINITIONS,
  PIECE_SPAWN_WEIGHTS,
} from '../src/game-data.js';
import {
  createBoard,
  findFullLines,
  findPreviewLines,
} from '../src/engine/board.js';
import { drawWeightedPiece } from '../src/engine/bag.js';

const ITERATIONS = 100_000;

function bench(name, fn, iterations = ITERATIONS) {
  // Warmup
  for (let i = 0; i < 2000; i++) fn(i);
  const start = performance.now();
  let sink = 0;
  for (let i = 0; i < iterations; i++) {
    sink += fn(i);
  }
  const elapsedMs = performance.now() - start;
  const opsPerSec = Math.round((iterations / elapsedMs) * 1000);
  return { name, elapsedMs, opsPerSec, sink };
}

// 1. Line preview detection: naive board clone + full scan vs zero-alloc findPreviewLines
const board10 = createBoard(10);
for (let r = 0; r < 10; r++) {
  for (let c = 0; c < 10; c++) {
    board10[r][c] = (r + c) % 2 === 0 ? 1 : 0;
  }
}
for (let c = 0; c < 10; c++) board10[4][c] = c >= 3 && c <= 5 ? 0 : 1;
const barH3 = [[1, 1, 1]];

function naivePreviewLines(board, matrix, row, col) {
  const simBoard = board.map((r) => [...r]);
  for (let pr = 0; pr < matrix.length; pr++) {
    for (let pc = 0; pc < matrix[0].length; pc++) {
      if (matrix[pr][pc] === 1) {
        simBoard[row + pr][col + pc] = 1;
      }
    }
  }
  return findFullLines(simBoard);
}

const previewBefore = bench('Preview (naive clone + full scan)', () => {
  const res = naivePreviewLines(board10, barH3, 4, 3);
  return res.fullRows.length + res.fullCols.length;
});
const previewAfter = bench('Preview (zero-alloc findPreviewLines)', () => {
  const res = findPreviewLines(board10, barH3, 4, 3);
  return res.fullRows.length + res.fullCols.length;
});

// 2. Weighted piece draw: naive map+filter+reduce vs precomputed cumulative binary search
let rngState = 1337;
function fastRng() {
  rngState = (rngState * 1664525 + 1013904223) >>> 0;
  return rngState / 0x100000000;
}

function naiveDrawWeightedPiece(rng) {
  const weightedPieces = PIECE_DEFINITIONS.map((piece) => ({
    piece,
    weight: PIECE_SPAWN_WEIGHTS[piece.id],
  })).filter((entry) => entry.weight > 0);
  const total = weightedPieces.reduce((sum, entry) => sum + entry.weight, 0);
  let selection = rng() * total;
  for (const entry of weightedPieces) {
    selection -= entry.weight;
    if (selection < 0) return entry.piece;
  }
  return weightedPieces[weightedPieces.length - 1].piece;
}

const drawBefore = bench('Weighted draw (naive map/filter/reduce)', () => {
  return naiveDrawWeightedPiece(fastRng).matrix.length;
});
const drawAfter = bench('Weighted draw (precomputed cumulative table)', () => {
  return drawWeightedPiece(fastRng).matrix.length;
});

// 3. Particle removal: Array.prototype.splice vs swap-and-pop
const PARTICLE_ITERS = 60_000;
function makeBatch() {
  const arr = new Array(200);
  for (let i = 0; i < 200; i++) {
    arr[i] = { life: i % 5 === 0 ? 0 : 1 };
  }
  return arr;
}

const particleBefore = bench(
  'Particle removal (splice)',
  () => {
    const arr = makeBatch();
    for (let i = arr.length - 1; i >= 0; i--) {
      if (arr[i].life <= 0) {
        arr.splice(i, 1);
      }
    }
    return arr.length;
  },
  PARTICLE_ITERS
);

const particleAfter = bench(
  'Particle removal (swap-and-pop)',
  () => {
    const arr = makeBatch();
    for (let i = arr.length - 1; i >= 0; i--) {
      if (arr[i].life <= 0) {
        const lastIdx = arr.length - 1;
        if (i !== lastIdx) arr[i] = arr[lastIdx];
        arr.pop();
      }
    }
    return arr.length;
  },
  PARTICLE_ITERS
);

const rows = [
  {
    benchmark: 'Line Preview Detection (10x10)',
    iterations: ITERATIONS,
    before: previewBefore.opsPerSec,
    after: previewAfter.opsPerSec,
    speedup: (previewAfter.opsPerSec / previewBefore.opsPerSec).toFixed(2) + 'x',
  },
  {
    benchmark: 'Weighted Piece Draw',
    iterations: ITERATIONS,
    before: drawBefore.opsPerSec,
    after: drawAfter.opsPerSec,
    speedup: (drawAfter.opsPerSec / drawBefore.opsPerSec).toFixed(2) + 'x',
  },
  {
    benchmark: 'Particle Removal (200 active, 20% dead)',
    iterations: PARTICLE_ITERS,
    before: particleBefore.opsPerSec,
    after: particleAfter.opsPerSec,
    speedup: (particleAfter.opsPerSec / particleBefore.opsPerSec).toFixed(2) + 'x',
  },
];

console.log('\n=== Laya Engine Micro-Benchmarks ===');
console.table(rows);
