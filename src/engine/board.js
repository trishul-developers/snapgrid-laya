/**
 * Pure board and placement rules engine for Laya (Snapgrid).
 * Zero DOM or browser globals; safe to run in Node/Vitest.
 */

export function createBoard(size) {
  return Array.from({ length: size }, () => Array(size).fill(0));
}

export function createBoardColors(size) {
  return Array.from({ length: size }, () => Array(size).fill(''));
}

export function canPlacePiece(board, matrix, row, col) {
  const size = board.length;
  const pRows = matrix.length;
  const pCols = matrix[0].length;

  if (row < 0 || col < 0 || row + pRows > size || col + pCols > size) {
    return false;
  }

  for (let pr = 0; pr < pRows; pr++) {
    const matRow = matrix[pr];
    const boardRow = board[row + pr];
    for (let pc = 0; pc < pCols; pc++) {
      if (matRow[pc] === 1 && boardRow[col + pc] !== 0) {
        return false;
      }
    }
  }

  return true;
}

export function canPieceFitAnywhere(board, matrix) {
  const size = board.length;
  const pRows = matrix.length;
  const pCols = matrix[0].length;

  if (pRows > size || pCols > size) {
    return false;
  }

  const maxRow = size - pRows;
  const maxCol = size - pCols;
  for (let r = 0; r <= maxRow; r++) {
    for (let c = 0; c <= maxCol; c++) {
      if (canPlacePiece(board, matrix, r, c)) {
        return true;
      }
    }
  }

  return false;
}

export function applyPieceToBoard(board, boardColors, matrix, colorKey, row, col) {
  const pRows = matrix.length;
  const pCols = matrix[0].length;
  let tileCount = 0;

  for (let pr = 0; pr < pRows; pr++) {
    const matRow = matrix[pr];
    const boardRow = board[row + pr];
    const colorRow = boardColors ? boardColors[row + pr] : null;
    for (let pc = 0; pc < pCols; pc++) {
      if (matRow[pc] === 1) {
        boardRow[col + pc] = 1;
        if (colorRow) {
          colorRow[col + pc] = colorKey;
        }
        tileCount++;
      }
    }
  }

  return tileCount;
}

export function findFullLines(board) {
  const size = board.length;
  const fullRows = [];
  const fullCols = [];

  for (let r = 0; r < size; r++) {
    const boardRow = board[r];
    let full = true;
    for (let c = 0; c < size; c++) {
      if (boardRow[c] === 0) {
        full = false;
        break;
      }
    }
    if (full) fullRows.push(r);
  }

  for (let c = 0; c < size; c++) {
    let full = true;
    for (let r = 0; r < size; r++) {
      if (board[r][c] === 0) {
        full = false;
        break;
      }
    }
    if (full) fullCols.push(c);
  }

  return { fullRows, fullCols };
}

/**
 * Zero-allocation preview line detector: inspects only the rows and columns
 * touched by placing `matrix` at `(row, col)` without cloning `board`.
 */
export function findPreviewLines(board, matrix, row, col) {
  const size = board.length;
  const pRows = matrix.length;
  const pCols = matrix[0].length;
  const fullRows = [];
  const fullCols = [];

  for (let pr = 0; pr < pRows; pr++) {
    const r = row + pr;
    if (r < 0 || r >= size) continue;
    const boardRow = board[r];
    const matRow = matrix[pr];
    let full = true;
    for (let c = 0; c < size; c++) {
      if (boardRow[c] === 0) {
        const pc = c - col;
        if (pc < 0 || pc >= pCols || matRow[pc] !== 1) {
          full = false;
          break;
        }
      }
    }
    if (full) fullRows.push(r);
  }

  for (let pc = 0; pc < pCols; pc++) {
    const c = col + pc;
    if (c < 0 || c >= size) continue;
    let full = true;
    for (let r = 0; r < size; r++) {
      if (board[r][c] === 0) {
        const pr = r - row;
        if (pr < 0 || pr >= pRows || matrix[pr][pc] !== 1) {
          full = false;
          break;
        }
      }
    }
    if (full) fullCols.push(c);
  }

  return { fullRows, fullCols };
}

export function clearLines(board, boardColors, fullRows, fullCols) {
  const size = board.length;
  const clearedCells = [];
  const rowFlags = new Uint8Array(size);
  const colFlags = new Uint8Array(size);

  for (let i = 0; i < fullRows.length; i++) {
    const r = fullRows[i];
    if (r < 0 || r >= size || rowFlags[r]) continue;
    rowFlags[r] = 1;
    const boardRow = board[r];
    const colorRow = boardColors ? boardColors[r] : null;
    for (let c = 0; c < size; c++) {
      boardRow[c] = 0;
      if (colorRow) colorRow[c] = '';
      clearedCells.push([r, c]);
    }
  }

  for (let i = 0; i < fullCols.length; i++) {
    const c = fullCols[i];
    if (c < 0 || c >= size || colFlags[c]) continue;
    colFlags[c] = 1;
    for (let r = 0; r < size; r++) {
      if (rowFlags[r]) continue;
      board[r][c] = 0;
      if (boardColors && boardColors[r]) {
        boardColors[r][c] = '';
      }
      clearedCells.push([r, c]);
    }
  }

  return clearedCells;
}

export function isGameOver(board, tray) {
  let hasActivePiece = false;
  for (let i = 0; i < tray.length; i++) {
    const piece = tray[i];
    if (!piece) continue;
    hasActivePiece = true;
    if (canPieceFitAnywhere(board, piece.matrix)) {
      return false;
    }
  }
  return hasActivePiece;
}
