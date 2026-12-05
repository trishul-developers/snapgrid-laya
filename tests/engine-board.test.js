import { describe, expect, it } from 'vitest';
import {
  applyPieceToBoard,
  canPieceFitAnywhere,
  canPlacePiece,
  clearLines,
  createBoard,
  createBoardColors,
  findFullLines,
  findPreviewLines,
  isGameOver,
} from '../src/engine/board.js';
import { PIECE_DEFINITIONS } from '../src/game-data.js';

describe('engine/board', () => {
  it('creates empty boards and boardColors of the requested size', () => {
    const board = createBoard(8);
    const colors = createBoardColors(8);
    expect(board).toHaveLength(8);
    expect(colors).toHaveLength(8);
    for (let r = 0; r < 8; r++) {
      expect(board[r]).toHaveLength(8);
      expect(colors[r]).toHaveLength(8);
      expect(board[r].every((v) => v === 0)).toBe(true);
      expect(colors[r].every((v) => v === '')).toBe(true);
    }
  });

  it('validates piece placement bounds and collisions', () => {
    const board = createBoard(8);
    const sq2x2 = [
      [1, 1],
      [1, 1],
    ];

    expect(canPlacePiece(board, sq2x2, 0, 0)).toBe(true);
    expect(canPlacePiece(board, sq2x2, 6, 6)).toBe(true);
    expect(canPlacePiece(board, sq2x2, -1, 0)).toBe(false);
    expect(canPlacePiece(board, sq2x2, 0, -1)).toBe(false);
    expect(canPlacePiece(board, sq2x2, 7, 6)).toBe(false);
    expect(canPlacePiece(board, sq2x2, 6, 7)).toBe(false);

    board[1][1] = 1;
    expect(canPlacePiece(board, sq2x2, 0, 0)).toBe(false);
    expect(canPlacePiece(board, [[1, 0], [1, 1]], 0, 0)).toBe(false);
    expect(canPlacePiece(board, [[1, 1], [1, 0]], 0, 0)).toBe(true);
  });

  it('applies pieces and clears intersecting rows and columns without duplicate cells', () => {
    const board = createBoard(8);
    const colors = createBoardColors(8);

    // Fill row 2 except col 3, and col 3 except row 2
    for (let i = 0; i < 8; i++) {
      if (i !== 3) {
        board[2][i] = 1;
        colors[2][i] = 'bar';
      }
      if (i !== 2) {
        board[i][3] = 1;
        colors[i][3] = 'corner';
      }
    }

    const placed = applyPieceToBoard(board, colors, [[1]], 'dot', 2, 3);
    expect(placed).toBe(1);
    expect(board[2][3]).toBe(1);
    expect(colors[2][3]).toBe('dot');

    const { fullRows, fullCols } = findFullLines(board);
    expect(fullRows).toEqual([2]);
    expect(fullCols).toEqual([3]);

    const cleared = clearLines(board, colors, fullRows, fullCols);
    // 8 cells in row + 8 cells in col - 1 intersection = 15
    expect(cleared).toHaveLength(15);
    expect(board.every((row) => row.every((c) => c === 0))).toBe(true);
    expect(colors.every((row) => row.every((c) => c === ''))).toBe(true);
  });

  it('findPreviewLines matches clone + findFullLines exactly without mutating board', () => {
    const board = createBoard(10);
    // Pre-fill row 4 missing cols 2,3,4 and col 3 missing rows 3,4,5
    for (let c = 0; c < 10; c++) {
      if (c < 2 || c > 4) board[4][c] = 1;
    }
    for (let r = 0; r < 10; r++) {
      if (r < 3 || r > 5) board[r][3] = 1;
    }

    const crossPiece = PIECE_DEFINITIONS.find((p) => p.id === 'plus_5');
    const snapshot = board.map((r) => [...r]);

    const preview = findPreviewLines(board, crossPiece.matrix, 3, 2);

    // Verify original board was NOT mutated
    expect(board).toEqual(snapshot);

    // Compare with clone + apply + findFullLines
    const simBoard = board.map((r) => [...r]);
    applyPieceToBoard(simBoard, null, crossPiece.matrix, 'tshape', 3, 2);
    const expected = findFullLines(simBoard);

    expect(preview).toEqual(expected);
    expect(preview.fullRows).toEqual([4]);
    expect(preview.fullCols).toEqual([3]);
  });

  it('findPreviewLines matches findFullLines across all piece shapes and random board states', () => {
    let seed = 42;
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0x100000000;
    };

    for (let trial = 0; trial < 40; trial++) {
      const size = 8;
      const board = createBoard(size);
      // Fill ~65% of board while ensuring no pre-existing full lines
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          board[r][c] = rng() < 0.65 ? 1 : 0;
        }
      }
      // Break any pre-existing full lines so only newly completed lines exist
      const pre = findFullLines(board);
      for (const r of pre.fullRows) board[r][0] = 0;
      for (const c of pre.fullCols) board[0][c] = 0;

      const piece = PIECE_DEFINITIONS[trial % PIECE_DEFINITIONS.length];
      for (let r = 0; r <= size - piece.matrix.length; r++) {
        for (let c = 0; c <= size - piece.matrix[0].length; c++) {
          if (!canPlacePiece(board, piece.matrix, r, c)) continue;
          const sim = board.map((row) => [...row]);
          applyPieceToBoard(sim, null, piece.matrix, 'dot', r, c);
          const expected = findFullLines(sim);
          const actual = findPreviewLines(board, piece.matrix, r, c);
          expect(actual).toEqual(expected);
        }
      }
    }
  });

  it('detects canPieceFitAnywhere and isGameOver accurately', () => {
    const board = createBoard(8);
    // Fill entire board except one single cell at (4, 4)
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        board[r][c] = 1;
      }
    }
    board[4][4] = 0;

    const dot = { matrix: [[1]] };
    const bar2 = { matrix: [[1, 1]] };

    expect(canPieceFitAnywhere(board, dot.matrix)).toBe(true);
    expect(canPieceFitAnywhere(board, bar2.matrix)).toBe(false);

    expect(isGameOver(board, [null, null, null])).toBe(false);
    expect(isGameOver(board, [bar2, null, dot])).toBe(false);
    expect(isGameOver(board, [bar2, null, bar2])).toBe(true);
  });
});
