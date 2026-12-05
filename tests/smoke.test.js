import {describe, expect, it} from 'vitest';
import {
  PALETTES,
  PALETTE_COLOR_KEYS,
  PIECE_DEFINITIONS,
  PIECE_SPAWN_WEIGHTS,
  SCORING_CONFIG,
  TRANSLATIONS,
} from '../src/game-data.js';

const EXPECTED_LANGUAGES = ['en', 'hi', 'kn', 'ta', 'te', 'ml', 'mr', 'bn', 'gu', 'pa', 'sa'];

describe('game-data smoke tests', () => {
  it('exports core configuration objects', () => {
    expect(SCORING_CONFIG).toBeDefined();
    expect(PIECE_SPAWN_WEIGHTS).toBeDefined();
    expect(PALETTES).toBeDefined();
    expect(PALETTE_COLOR_KEYS.length).toBeGreaterThan(0);
  });

  it('defines valid piece matrices with unique IDs and valid categories', () => {
    expect(PIECE_DEFINITIONS.length).toBeGreaterThan(0);

    const seenIds = new Set();
    for (const piece of PIECE_DEFINITIONS) {
      expect(piece.id).toBeTruthy();
      expect(seenIds.has(piece.id)).toBe(false);
      seenIds.add(piece.id);

      expect(PALETTE_COLOR_KEYS).toContain(piece.category);
      expect(Array.isArray(piece.matrix)).toBe(true);
      expect(piece.matrix.length).toBeGreaterThan(0);

      const width = piece.matrix[0].length;
      expect(width).toBeGreaterThan(0);

      let filledCells = 0;
      for (const row of piece.matrix) {
        expect(Array.isArray(row)).toBe(true);
        expect(row.length).toBe(width);
        for (const cell of row) {
          expect(cell === 0 || cell === 1).toBe(true);
          filledCells += cell;
        }
      }
      expect(filledCells).toBeGreaterThan(0);
    }
  });

  it('includes all 11 expected language codes in TRANSLATIONS', () => {
    const languages = Object.keys(TRANSLATIONS);
    expect(languages).toHaveLength(11);
    for (const lang of EXPECTED_LANGUAGES) {
      expect(TRANSLATIONS[lang]).toBeDefined();
      expect(typeof TRANSLATIONS[lang]).toBe('object');
      expect(Object.keys(TRANSLATIONS[lang]).length).toBeGreaterThan(0);
    }
  });
});
