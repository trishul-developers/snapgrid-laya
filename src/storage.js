import { PALETTES, PALETTE_COLOR_KEYS, TRANSLATIONS } from './game-data.js';
import { isNewHighScore } from './engine/scoring.js';

export const SCHEMA_VERSION = 1;

export const STORAGE_KEYS = Object.freeze({
  SETTINGS: 'blockdrop_settings',
  SAVED_GAME: 'blockdrop_saved_game',
  LEADERBOARDS: 'blockdrop_leaderboards',
  LANG: 'laya_lang',
  LEGACY_LANG: 'laya_soul_lang',
  TUTORIAL_SEEN: 'laya_tutorial_seen',
});

const VALID_GRID_SIZES = new Set([8, 10, 12]);
const VALID_MODES = new Set(['easy', 'hard']);
const VALID_SLOT_COUNTS = new Set([3, 4]);
const VALID_THEMES = new Set(['light', 'dark']);
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export function getDefaultSettings() {
  return {
    gridSize: 10,
    mode: 'easy',
    slotCount: 4,
    theme: 'dark',
    sound: true,
    vibrate: true,
    activePalette: 'pastel',
    customColors: { ...PALETTES.pastel.colors },
  };
}

function isNonNegativeFinite(val) {
  return typeof val === 'number' && Number.isFinite(val) && val >= 0;
}

function sanitizeCustomColors(raw) {
  const defaults = PALETTES.pastel.colors;
  const out = {};
  for (const key of PALETTE_COLOR_KEYS) {
    const val = raw && typeof raw === 'object' ? raw[key] : null;
    out[key] = typeof val === 'string' && HEX_COLOR_RE.test(val) ? val : defaults[key];
  }
  return out;
}

function isValidBoard(board, gridSize) {
  if (!Array.isArray(board) || board.length !== gridSize) return false;
  for (let r = 0; r < gridSize; r++) {
    const row = board[r];
    if (!Array.isArray(row) || row.length !== gridSize) return false;
    for (let c = 0; c < gridSize; c++) {
      if (row[c] !== 0 && row[c] !== 1) return false;
    }
  }
  return true;
}

function isValidBoardColors(boardColors, gridSize) {
  if (!Array.isArray(boardColors) || boardColors.length !== gridSize) return false;
  for (let r = 0; r < gridSize; r++) {
    const row = boardColors[r];
    if (!Array.isArray(row) || row.length !== gridSize) return false;
    for (let c = 0; c < gridSize; c++) {
      if (typeof row[c] !== 'string') return false;
    }
  }
  return true;
}

function isValidPieceMatrix(matrix, gridSize) {
  if (!Array.isArray(matrix) || matrix.length === 0 || matrix.length > gridSize) {
    return false;
  }
  const width = Array.isArray(matrix[0]) ? matrix[0].length : 0;
  if (width === 0 || width > gridSize) return false;

  let filled = 0;
  for (let r = 0; r < matrix.length; r++) {
    const row = matrix[r];
    if (!Array.isArray(row) || row.length !== width) return false;
    for (let c = 0; c < width; c++) {
      const cell = row[c];
      if (cell !== 0 && cell !== 1) return false;
      filled += cell;
    }
  }
  return filled > 0;
}

function isValidTray(tray, slotCount, gridSize) {
  if (!Array.isArray(tray) || tray.length !== slotCount) return false;
  for (let i = 0; i < tray.length; i++) {
    const piece = tray[i];
    if (piece === null) continue;
    if (!piece || typeof piece !== 'object') return false;
    if (!isValidPieceMatrix(piece.matrix, gridSize)) return false;
  }
  return true;
}

function sanitizeUndoState(undoState, gridSize, slotCount) {
  if (!undoState || typeof undoState !== 'object') return null;
  if (!isNonNegativeFinite(undoState.score)) return null;
  if (!isValidBoard(undoState.board, gridSize)) return null;
  if (!isValidBoardColors(undoState.boardColors, gridSize)) return null;
  if (!isValidTray(undoState.tray, slotCount, gridSize)) return null;

  return {
    board: undoState.board.map((row) => [...row]),
    boardColors: undoState.boardColors.map((row) => [...row]),
    tray: undoState.tray.map((piece) =>
      piece
        ? {
            ...piece,
            matrix: piece.matrix.map((row) => [...row]),
          }
        : null
    ),
    colorBag: Array.isArray(undoState.colorBag)
      ? undoState.colorBag.filter((k) => PALETTE_COLOR_KEYS.includes(k))
      : [],
    score: undoState.score,
    comboStreak: isNonNegativeFinite(undoState.comboStreak) ? undoState.comboStreak : 0,
    graceDrops: isNonNegativeFinite(undoState.graceDrops) ? undoState.graceDrops : 0,
    maxCombo: isNonNegativeFinite(undoState.maxCombo) ? undoState.maxCombo : 0,
    totalLines: isNonNegativeFinite(undoState.totalLines) ? undoState.totalLines : 0,
    speedMultiplier:
      isNonNegativeFinite(undoState.speedMultiplier) && undoState.speedMultiplier >= 1
        ? undoState.speedMultiplier
        : 1,
    speedPeak:
      isNonNegativeFinite(undoState.speedPeak) && undoState.speedPeak >= 1
        ? undoState.speedPeak
        : 1,
    // Strip/zero expired Laya Flow timers across sessions so Undo never resurrects them.
    cadenceActive: false,
    cadenceRemaining: 0,
  };
}

function isQuotaExceededError(err) {
  if (!err || typeof err !== 'object') return false;
  return (
    err.name === 'QuotaExceededError' ||
    err.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    err.code === 22 ||
    err.code === 1014
  );
}

export function loadSettings(storage) {
  const defaults = getDefaultSettings();
  if (!storage || typeof storage.getItem !== 'function') return defaults;

  try {
    const raw = storage.getItem(STORAGE_KEYS.SETTINGS);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return defaults;

    const activePalette =
      parsed.activePalette === 'custom' ||
      (typeof parsed.activePalette === 'string' &&
        Object.prototype.hasOwnProperty.call(PALETTES, parsed.activePalette))
        ? parsed.activePalette
        : defaults.activePalette;

    return {
      gridSize: VALID_GRID_SIZES.has(parsed.gridSize) ? parsed.gridSize : defaults.gridSize,
      mode: VALID_MODES.has(parsed.mode) ? parsed.mode : defaults.mode,
      slotCount: VALID_SLOT_COUNTS.has(parsed.slotCount) ? parsed.slotCount : defaults.slotCount,
      theme: VALID_THEMES.has(parsed.theme) ? parsed.theme : defaults.theme,
      sound: typeof parsed.sound === 'boolean' ? parsed.sound : defaults.sound,
      vibrate: typeof parsed.vibrate === 'boolean' ? parsed.vibrate : defaults.vibrate,
      activePalette,
      customColors: sanitizeCustomColors(parsed.customColors),
    };
  } catch {
    return defaults;
  }
}

export function saveSettings(storage, settings) {
  if (!storage || typeof storage.setItem !== 'function') return false;
  try {
    const defaults = getDefaultSettings();
    const activePalette =
      settings.activePalette === 'custom' ||
      (typeof settings.activePalette === 'string' &&
        Object.prototype.hasOwnProperty.call(PALETTES, settings.activePalette))
        ? settings.activePalette
        : defaults.activePalette;

    const payload = {
      schemaVersion: SCHEMA_VERSION,
      gridSize: VALID_GRID_SIZES.has(settings.gridSize) ? settings.gridSize : defaults.gridSize,
      mode: VALID_MODES.has(settings.mode) ? settings.mode : defaults.mode,
      slotCount: VALID_SLOT_COUNTS.has(settings.slotCount) ? settings.slotCount : defaults.slotCount,
      theme: VALID_THEMES.has(settings.theme) ? settings.theme : defaults.theme,
      sound: typeof settings.sound === 'boolean' ? settings.sound : defaults.sound,
      vibrate: typeof settings.vibrate === 'boolean' ? settings.vibrate : defaults.vibrate,
      activePalette,
      customColors: sanitizeCustomColors(settings.customColors),
    };
    storage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function loadLanguage(storage) {
  if (!storage || typeof storage.getItem !== 'function') return 'en';
  try {
    const saved =
      storage.getItem(STORAGE_KEYS.LANG) || storage.getItem(STORAGE_KEYS.LEGACY_LANG);
    return saved && Object.prototype.hasOwnProperty.call(TRANSLATIONS, saved) ? saved : 'en';
  } catch {
    return 'en';
  }
}

export function saveLanguage(storage, langCode) {
  if (!storage || typeof storage.setItem !== 'function') return false;
  const safeLang =
    langCode && Object.prototype.hasOwnProperty.call(TRANSLATIONS, langCode) ? langCode : 'en';
  try {
    storage.setItem(STORAGE_KEYS.LANG, safeLang);
    storage.setItem(STORAGE_KEYS.LEGACY_LANG, safeLang);
    return true;
  } catch {
    return false;
  }
}

export function loadSavedGameState(storage) {
  if (!storage || typeof storage.getItem !== 'function') return null;

  try {
    const raw = storage.getItem(STORAGE_KEYS.SAVED_GAME);
    if (!raw) return null;
    const state = JSON.parse(raw);
    if (!state || typeof state !== 'object') return null;

    if (!VALID_GRID_SIZES.has(state.gridSize)) return null;
    if (!VALID_MODES.has(state.mode)) return null;
    if (!VALID_SLOT_COUNTS.has(state.slotCount)) return null;
    if (!isValidBoard(state.board, state.gridSize)) return null;
    if (!isValidBoardColors(state.boardColors, state.gridSize)) return null;
    if (!isValidTray(state.tray, state.slotCount, state.gridSize)) return null;

    const score = isNonNegativeFinite(state.score) ? state.score : 0;
    const comboStreak = isNonNegativeFinite(state.comboStreak) ? state.comboStreak : 0;
    const graceDrops = isNonNegativeFinite(state.graceDrops) ? state.graceDrops : 0;
    const maxCombo = isNonNegativeFinite(state.maxCombo) ? state.maxCombo : 0;
    const totalLines = isNonNegativeFinite(state.totalLines) ? state.totalLines : 0;
    const speedMultiplier =
      isNonNegativeFinite(state.speedMultiplier) && state.speedMultiplier >= 1
        ? state.speedMultiplier
        : 1;
    const speedPeak =
      isNonNegativeFinite(state.speedPeak) && state.speedPeak >= 1 ? state.speedPeak : 1;

    const colorBag = Array.isArray(state.colorBag)
      ? state.colorBag.filter((k) => PALETTE_COLOR_KEYS.includes(k))
      : [];

    const undoState =
      state.mode === 'easy'
        ? sanitizeUndoState(state.undoState, state.gridSize, state.slotCount)
        : null;

    return {
      schemaVersion: SCHEMA_VERSION,
      gridSize: state.gridSize,
      mode: state.mode,
      slotCount: state.slotCount,
      board: state.board.map((row) => [...row]),
      boardColors: state.boardColors.map((row) => [...row]),
      tray: state.tray.map((piece) =>
        piece
          ? {
              ...piece,
              matrix: piece.matrix.map((row) => [...row]),
            }
          : null
      ),
      colorBag,
      score,
      comboStreak,
      graceDrops,
      maxCombo,
      totalLines,
      speedMultiplier,
      speedPeak,
      undoState,
    };
  } catch {
    return null;
  }
}

export function saveGameState(storage, state) {
  if (!storage || typeof storage.setItem !== 'function') return false;
  if (!state || typeof state !== 'object') return false;

  const payload = {
    schemaVersion: SCHEMA_VERSION,
    gridSize: state.gridSize,
    mode: state.mode,
    slotCount: state.slotCount,
    board: state.board,
    boardColors: state.boardColors,
    tray: state.tray,
    colorBag: Array.isArray(state.colorBag) ? state.colorBag : [],
    score: state.score,
    comboStreak: state.comboStreak,
    graceDrops: state.graceDrops,
    maxCombo: state.maxCombo,
    totalLines: state.totalLines,
    speedMultiplier: state.speedMultiplier,
    speedPeak: state.speedPeak,
    undoState: state.mode === 'easy' ? state.undoState : null,
    savedAt: Date.now(),
  };

  try {
    storage.setItem(STORAGE_KEYS.SAVED_GAME, JSON.stringify(payload));
    return true;
  } catch (err) {
    if (isQuotaExceededError(err) && payload.undoState !== null) {
      try {
        storage.setItem(
          STORAGE_KEYS.SAVED_GAME,
          JSON.stringify({ ...payload, undoState: null })
        );
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }
}

export function clearSavedGameState(storage) {
  if (!storage || typeof storage.removeItem !== 'function') return;
  try {
    storage.removeItem(STORAGE_KEYS.SAVED_GAME);
  } catch {
    // Ignore storage removal failures
  }
}

function sanitizeLeaderboardEntries(list) {
  if (!Array.isArray(list)) return [];
  const valid = [];
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    if (!isNonNegativeFinite(item.score) || item.score <= 0) continue;
    const sanitized = {
      score: item.score,
      maxCombo: isNonNegativeFinite(item.maxCombo) ? item.maxCombo : 0,
      lines: isNonNegativeFinite(item.lines) ? item.lines : 0,
      date: typeof item.date === 'string' ? item.date : '',
    };
    if (isNonNegativeFinite(item.timestamp) && item.timestamp > 0) {
      sanitized.timestamp = item.timestamp;
    }
    valid.push(sanitized);
  }
  valid.sort((a, b) => b.score - a.score);
  return valid.slice(0, 5);
}

export function getLeaderboard(storage, key) {
  if (!storage || typeof storage.getItem !== 'function' || !key) return [];
  try {
    const raw = storage.getItem(STORAGE_KEYS.LEADERBOARDS);
    if (!raw) return [];
    const allLb = JSON.parse(raw);
    if (!allLb || typeof allLb !== 'object') return [];
    return sanitizeLeaderboardEntries(allLb[key]);
  } catch {
    return [];
  }
}

export function recordScore(storage, key, entry) {
  if (
    !storage ||
    typeof storage.getItem !== 'function' ||
    typeof storage.setItem !== 'function' ||
    !key ||
    !entry ||
    !isNonNegativeFinite(entry.score) ||
    entry.score <= 0
  ) {
    return { isNewRecord: false, bestScore: 0, list: [] };
  }

  try {
    const raw = storage.getItem(STORAGE_KEYS.LEADERBOARDS);
    const parsed = raw ? JSON.parse(raw) : {};
    const allLb = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    const existing = sanitizeLeaderboardEntries(allLb[key]);
    const prevBest = existing.length > 0 ? existing[0].score : 0;
    const isNewRecord = isNewHighScore(entry.score, prevBest);

    const timestamp =
      isNonNegativeFinite(entry.timestamp) && entry.timestamp > 0
        ? entry.timestamp
        : Date.now();

    const dateStr =
      typeof entry.date === 'string' && entry.date.length > 0
        ? entry.date
        : new Date(timestamp).toLocaleDateString(undefined, {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
          });

    existing.push({
      score: entry.score,
      maxCombo: isNonNegativeFinite(entry.maxCombo) ? entry.maxCombo : 0,
      lines: isNonNegativeFinite(entry.lines) ? entry.lines : 0,
      date: dateStr,
      timestamp,
    });

    const updated = sanitizeLeaderboardEntries(existing);
    allLb[key] = updated;
    allLb.schemaVersion = SCHEMA_VERSION;
    storage.setItem(STORAGE_KEYS.LEADERBOARDS, JSON.stringify(allLb));

    return {
      isNewRecord,
      bestScore: updated.length > 0 ? updated[0].score : 0,
      list: updated,
    };
  } catch {
    return { isNewRecord: false, bestScore: 0, list: [] };
  }
}
