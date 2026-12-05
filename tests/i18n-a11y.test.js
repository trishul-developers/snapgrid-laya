import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { PALETTES, PALETTE_COLOR_KEYS, TRANSLATIONS } from '../src/game-data.js';
import { clearLines, createBoard, createBoardColors } from '../src/engine/board.js';

const INDEX_HTML_PATH = path.resolve(process.cwd(), 'index.html');
const INDEX_HTML = fs.readFileSync(INDEX_HTML_PATH, 'utf8');
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

describe('i18n completeness and Tamil grapheme integrity', () => {
  it('ensures all 11 languages in TRANSLATIONS have identical key sets', () => {
    const languages = Object.keys(TRANSLATIONS);
    expect(languages).toHaveLength(11);

    const referenceKeys = Object.keys(TRANSLATIONS.en).sort();
    for (const lang of languages) {
      const langKeys = Object.keys(TRANSLATIONS[lang]).sort();
      expect(langKeys, `Key mismatch for language "${lang}"`).toEqual(referenceKeys);
      for (const key of referenceKeys) {
        expect(typeof TRANSLATIONS[lang][key]).toBe('string');
        expect(TRANSLATIONS[lang][key].length).toBeGreaterThan(0);
      }
    }
  });

  it('contains zero corrupted Tamil U+0BBE U+0BCD sequences in TRANSLATIONS.ta', () => {
    const corruptedSeq = '\u0BBE\u0BCD';
    for (const [key, value] of Object.entries(TRANSLATIONS.ta)) {
      expect(
        value.includes(corruptedSeq),
        `Corrupted Tamil grapheme found in TRANSLATIONS.ta.${key}`
      ).toBe(false);
    }
    expect(TRANSLATIONS.ta.laya_meter).toBe('லய மீட்டர்');
    expect(TRANSLATIONS.ta.update_available).toBe('புதிய பதிப்பு உள்ளது!');
    expect(TRANSLATIONS.ta.refresh).toBe('புதுப்பி');
  });
});

describe('colorblind palette and board clearLines deduplication', () => {
  it('defines PALETTES.colorblind with valid hex colors for all 6 piece categories', () => {
    expect(PALETTES.colorblind).toBeDefined();
    expect(PALETTES.colorblind.colors).toBeDefined();
    for (const category of PALETTE_COLOR_KEYS) {
      const color = PALETTES.colorblind.colors[category];
      expect(typeof color).toBe('string');
      expect(HEX_COLOR_RE.test(color), `Invalid hex color for ${category}: ${color}`).toBe(true);
    }
  });

  it('deduplicates repeated column indices in clearLines()', () => {
    const board = createBoard(4);
    const colors = createBoardColors(4);
    for (let r = 0; r < 4; r++) {
      board[r][1] = 1;
      colors[r][1] = 'bar';
    }
    const cleared = clearLines(board, colors, [], [1, 1]);
    expect(cleared).toHaveLength(4);
  });
});

describe('index.html accessibility and responsive markup', () => {
  it('allows pinch-zoom by omitting user-scalable=no and maximum-scale=1.0', () => {
    expect(INDEX_HTML).not.toContain('user-scalable=no');
    expect(INDEX_HTML).not.toContain('maximum-scale=1.0');
  });

  it('marks all 4 modal dialogs with role="dialog", aria-modal="true", and aria-labelledby', () => {
    const dialogMatches = INDEX_HTML.match(/class="m3-dialog"[^>]*>/g) || [];
    expect(dialogMatches).toHaveLength(4);
    for (const tag of dialogMatches) {
      expect(tag).toContain('role="dialog"');
      expect(tag).toContain('aria-modal="true"');
      expect(tag).toMatch(/aria-labelledby="[^"]+"/);
    }
  });

  it('includes #sr-announcer live region and removes fixed 140px segmented control inline styles', () => {
    expect(INDEX_HTML).toMatch(/id="sr-announcer"[^>]*aria-live="polite"/);
    expect(INDEX_HTML).not.toContain('style="width: 140px;"');
    expect(INDEX_HTML).not.toContain('id="btn-gameover-restart"');
  });
});
