import { describe, expect, it } from 'vitest';
import {
  SCHEMA_VERSION,
  STORAGE_KEYS,
  getDefaultSettings,
  getLeaderboard,
  loadSavedGameState,
  loadSettings,
  recordScore,
  saveGameState,
  saveSettings,
} from '../src/storage.js';
import { createBoard, createBoardColors } from '../src/engine/board.js';
import { PALETTES } from '../src/game-data.js';

function createMemoryStorage(initial = {}) {
  const store = new Map(Object.entries(initial));
  return {
    getItem(k) {
      return store.has(k) ? store.get(k) : null;
    },
    setItem(k, v) {
      store.set(k, String(v));
    },
    removeItem(k) {
      store.delete(k);
    },
    _store: store,
  };
}

function createValidGameState(overrides = {}) {
  const gridSize = overrides.gridSize || 8;
  const slotCount = overrides.slotCount || 4;
  return {
    gridSize,
    mode: 'easy',
    slotCount,
    board: createBoard(gridSize),
    boardColors: createBoardColors(gridSize),
    tray: Array.from({ length: slotCount }, (_, i) =>
      i === 0
        ? { id: 'dot_1', name: '1x1 Dot', category: 'dot', colorKey: 'dot', matrix: [[1]] }
        : null
    ),
    colorBag: ['dot', 'bar'],
    score: 120,
    comboStreak: 2,
    graceDrops: 0,
    maxCombo: 2,
    totalLines: 3,
    speedMultiplier: 2,
    speedPeak: 3,
    undoState: null,
    ...overrides,
  };
}

describe('storage', () => {
  it('exports SCHEMA_VERSION = 1 and validates settings with safe fallbacks', () => {
    expect(SCHEMA_VERSION).toBe(1);

    const badStorage = createMemoryStorage({
      [STORAGE_KEYS.SETTINGS]: '{not valid json',
    });
    expect(loadSettings(badStorage)).toEqual(getDefaultSettings());

    const invalidFieldsStorage = createMemoryStorage({
      [STORAGE_KEYS.SETTINGS]: JSON.stringify({
        gridSize: 99,
        mode: 'turbo',
        slotCount: 7,
        theme: 'neon',
        activePalette: 'nonexistent',
        customColors: {
          dot: 'javascript:alert(1)',
          bar: '#112233',
        },
      }),
    });
    const loaded = loadSettings(invalidFieldsStorage);
    expect(loaded.gridSize).toBe(10);
    expect(loaded.mode).toBe('easy');
    expect(loaded.slotCount).toBe(4);
    expect(loaded.theme).toBe('dark');
    expect(loaded.activePalette).toBe('pastel');
    expect(loaded.customColors.dot).toBe(PALETTES.pastel.colors.dot);
    expect(loaded.customColors.bar).toBe('#112233');

    const storage = createMemoryStorage();
    expect(saveSettings(storage, { ...getDefaultSettings(), gridSize: 12, mode: 'hard', slotCount: 3 })).toBe(true);
    const roundTrip = loadSettings(storage);
    expect(roundTrip.gridSize).toBe(12);
    expect(roundTrip.mode).toBe('hard');
    expect(roundTrip.slotCount).toBe(3);
  });

  it('rejects corrupted saved game states (bad dimensions, ragged rows, invalid tray)', () => {
    const raggedBoard = createValidGameState();
    raggedBoard.board[3] = [0, 1];
    expect(
      loadSavedGameState(
        createMemoryStorage({ [STORAGE_KEYS.SAVED_GAME]: JSON.stringify(raggedBoard) })
      )
    ).toBeNull();

    const wrongTrayLen = createValidGameState({ tray: [null, null] });
    expect(
      loadSavedGameState(
        createMemoryStorage({ [STORAGE_KEYS.SAVED_GAME]: JSON.stringify(wrongTrayLen) })
      )
    ).toBeNull();

    const emptyMatrixTray = createValidGameState();
    emptyMatrixTray.tray[0] = { id: 'bad', matrix: [[0, 0]] };
    expect(
      loadSavedGameState(
        createMemoryStorage({ [STORAGE_KEYS.SAVED_GAME]: JSON.stringify(emptyMatrixTray) })
      )
    ).toBeNull();
  });

  it('strips cadence timer from restored undoState so Undo never resurrects Laya Flow across sessions', () => {
    const storage = createMemoryStorage();
    const state = createValidGameState({
      undoState: {
        board: createBoard(8),
        boardColors: createBoardColors(8),
        tray: [
          { id: 'dot_1', name: '1x1 Dot', category: 'dot', matrix: [[1]] },
          null,
          null,
          null,
        ],
        colorBag: ['bar'],
        score: 80,
        comboStreak: 1,
        graceDrops: 0,
        maxCombo: 1,
        totalLines: 1,
        speedMultiplier: 4,
        speedPeak: 4,
        cadenceActive: true,
        cadenceRemaining: 3800,
      },
    });

    expect(saveGameState(storage, state)).toBe(true);
    const restored = loadSavedGameState(storage);
    expect(restored).not.toBeNull();
    expect(restored.undoState).not.toBeNull();
    expect(restored.undoState.cadenceActive).toBe(false);
    expect(restored.undoState.cadenceRemaining).toBe(0);
    expect(restored.undoState.score).toBe(80);
  });

  it('retries saveGameState without undoState when QuotaExceededError occurs', () => {
    let calls = 0;
    let lastSavedPayload = null;
    const quotaStorage = {
      setItem(_key, value) {
        calls++;
        const parsed = JSON.parse(value);
        if (calls === 1 && parsed.undoState !== null) {
          const err = new Error('Quota exceeded');
          err.name = 'QuotaExceededError';
          throw err;
        }
        lastSavedPayload = parsed;
      },
    };

    const state = createValidGameState({
      undoState: {
        board: createBoard(8),
        boardColors: createBoardColors(8),
        tray: [null, null, null, null],
        score: 50,
      },
    });

    const ok = saveGameState(quotaStorage, state);
    expect(ok).toBe(true);
    expect(calls).toBe(2);
    expect(lastSavedPayload.undoState).toBeNull();
    expect(lastSavedPayload.score).toBe(120);
  });

  it('records leaderboard scores accurately and rejects tie-score new records', () => {
    const storage = createMemoryStorage();
    const first = recordScore(storage, 'easy_10', { score: 500, maxCombo: 2, lines: 4, date: 'Dec 5, 2026' });
    expect(first.isNewRecord).toBe(true);
    expect(first.bestScore).toBe(500);

    // Exact tie must NOT trigger isNewRecord
    const tie = recordScore(storage, 'easy_10', { score: 500, maxCombo: 3, lines: 5, date: 'Dec 5, 2026' });
    expect(tie.isNewRecord).toBe(false);
    expect(tie.bestScore).toBe(500);

    // Strictly higher score triggers isNewRecord
    const higher = recordScore(storage, 'easy_10', { score: 650, maxCombo: 4, lines: 6, date: 'Dec 5, 2026' });
    expect(higher.isNewRecord).toBe(true);
    expect(higher.bestScore).toBe(650);

    const list = getLeaderboard(storage, 'easy_10');
    expect(list).toHaveLength(3);
    expect(list[0].score).toBe(650);
  });
});
