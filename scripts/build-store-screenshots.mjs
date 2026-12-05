import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { pathToFileURL } from 'node:url';

const execFileAsync = promisify(execFile);

const SCHEMA_VERSION = 1;
const CAPTURE_WIDTH = 412;
const CAPTURE_HEIGHT = 860;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

const CHAR_TO_COLOR_KEY = {
  D: 'dot',
  B: 'bar',
  S: 'square',
  C: 'corner',
  T: 'tshape',
  Z: 'zshape',
};

const PIECES = {
  dot_1: { id: 'dot_1', name: '1x1 Dot', category: 'dot', matrix: [[1]] },
  bar_h2: { id: 'bar_h2', name: '1x2 Bar', category: 'bar', matrix: [[1, 1]] },
  bar_h3: { id: 'bar_h3', name: '1x3 Bar', category: 'bar', matrix: [[1, 1, 1]] },
  bar_h4: { id: 'bar_h4', name: '1x4 Bar', category: 'bar', matrix: [[1, 1, 1, 1]] },
  bar_v3: { id: 'bar_v3', name: '3x1 Bar', category: 'bar', matrix: [[1], [1], [1]] },
  sq_2x2: {
    id: 'sq_2x2',
    name: '2x2 Square',
    category: 'square',
    matrix: [
      [1, 1],
      [1, 1],
    ],
  },
  sq_3x3: {
    id: 'sq_3x3',
    name: '3x3 Square',
    category: 'square',
    matrix: [
      [1, 1, 1],
      [1, 1, 1],
      [1, 1, 1],
    ],
  },
  corner_sm_1: {
    id: 'corner_sm_1',
    name: 'Corner 2x2',
    category: 'corner',
    matrix: [
      [1, 0],
      [1, 1],
    ],
  },
  corner_lg_1: {
    id: 'corner_lg_1',
    name: 'Corner 3x3',
    category: 'corner',
    matrix: [
      [1, 0, 0],
      [1, 0, 0],
      [1, 1, 1],
    ],
  },
  l_4_1: {
    id: 'l_4_1',
    name: 'L-shape',
    category: 'corner',
    matrix: [
      [1, 0],
      [1, 0],
      [1, 1],
    ],
  },
  t_up: {
    id: 't_up',
    name: 'T-Shape Up',
    category: 'tshape',
    matrix: [
      [0, 1, 0],
      [1, 1, 1],
    ],
  },
  z_h: {
    id: 'z_h',
    name: 'Z-Shape Horiz',
    category: 'zshape',
    matrix: [
      [1, 1, 0],
      [0, 1, 1],
    ],
  },
};

function resolveChromeBinary() {
  if (process.env.CHROME_PATH) {
    if (fs.existsSync(process.env.CHROME_PATH)) {
      return process.env.CHROME_PATH;
    }
    throw new Error(`CHROME_PATH does not exist: ${process.env.CHROME_PATH}`);
  }

  const candidates =
    process.platform === 'win32'
      ? [
          'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
          'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
          path.join(process.env.LOCALAPPDATA || '', 'Google\\Chrome\\Application\\chrome.exe'),
        ]
      : process.platform === 'darwin'
        ? [
            '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
            '/Applications/Chromium.app/Contents/MacOS/Chromium',
          ]
        : [
            '/usr/bin/google-chrome',
            '/usr/bin/google-chrome-stable',
            '/usr/bin/chromium',
            '/usr/bin/chromium-browser',
            '/snap/bin/chromium',
          ];

  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) {
      return candidate;
    }
  }

  throw new Error(
    'Unable to locate Chrome/Chromium executable. Set CHROME_PATH environment variable.'
  );
}

function makePiece(id, colorKey) {
  const tpl = PIECES[id];
  if (!tpl) throw new Error(`Unknown piece template: ${id}`);
  return {
    id: tpl.id,
    name: tpl.name,
    category: tpl.category,
    matrix: tpl.matrix.map((row) => [...row]),
    colorKey: colorKey || tpl.category,
  };
}

function buildBoardFromPattern(size, rows) {
  if (rows.length !== size) {
    throw new Error(`Expected ${size} rows, got ${rows.length}`);
  }
  const board = [];
  const boardColors = [];
  for (let r = 0; r < size; r++) {
    const line = rows[r];
    if (line.length !== size) {
      throw new Error(`Row ${r} expected length ${size}, got ${line.length}`);
    }
    const bRow = [];
    const cRow = [];
    for (let c = 0; c < size; c++) {
      const ch = line[c];
      const colorKey = CHAR_TO_COLOR_KEY[ch] || '';
      if (colorKey) {
        bRow.push(1);
        cRow.push(colorKey);
      } else {
        bRow.push(0);
        cRow.push('');
      }
    }
    board.push(bRow);
    boardColors.push(cRow);
  }
  return { board, boardColors };
}

function makeSavedState({
  gridSize,
  mode,
  slotCount,
  pattern,
  tray,
  score,
  comboStreak = 0,
  maxCombo = 0,
  totalLines = 0,
  speedMultiplier = 1,
  speedPeak = 1,
  enableUndo = false,
}) {
  const { board, boardColors } = buildBoardFromPattern(gridSize, pattern);
  const colorBag = ['dot', 'bar', 'square', 'corner', 'tshape', 'zshape'];

  const undoState =
    enableUndo && mode === 'easy'
      ? {
          board: board.map((r) => [...r]),
          boardColors: boardColors.map((r) => [...r]),
          tray: tray.map((p) => (p ? { ...p, matrix: p.matrix.map((r) => [...r]) } : null)),
          colorBag: [...colorBag],
          score: Math.max(0, score - 120),
          comboStreak: Math.max(0, comboStreak - 1),
          graceDrops: 0,
          maxCombo,
          totalLines: Math.max(0, totalLines - 1),
          speedMultiplier: 1,
          speedPeak,
          cadenceActive: false,
          cadenceRemaining: 0,
        }
      : null;

  return {
    schemaVersion: SCHEMA_VERSION,
    gridSize,
    mode,
    slotCount,
    board,
    boardColors,
    tray,
    colorBag,
    score,
    comboStreak,
    graceDrops: 0,
    maxCombo,
    totalLines,
    speedMultiplier,
    speedPeak,
    undoState,
    savedAt: Date.now(),
  };
}

function makeLeaderboards(mode, gridSize, bestScore) {
  const now = Date.now();
  return {
    schemaVersion: SCHEMA_VERSION,
    [`${mode}_${gridSize}`]: [
      {
        score: bestScore,
        maxCombo: 5,
        lines: 42,
        date: 'Dec 5, 2026',
        timestamp: now,
      },
      {
        score: Math.round(bestScore * 0.78),
        maxCombo: 4,
        lines: 31,
        date: 'Dec 3, 2026',
        timestamp: now - 172800000,
      },
    ],
  };
}

function makeSettings({ gridSize, mode, slotCount, theme, activePalette }) {
  return {
    schemaVersion: SCHEMA_VERSION,
    gridSize,
    mode,
    slotCount,
    theme,
    sound: true,
    vibrate: true,
    activePalette,
    customColors: {
      dot: '#F43F5E',
      bar: '#0EA5E9',
      square: '#EAB308',
      corner: '#10B981',
      tshape: '#8B5CF6',
      zshape: '#F97316',
    },
  };
}

const SHOTS = [
  {
    id: 'classic-puzzle',
    filename: 'screenshot-1-classic-puzzle.png',
    badge: '100% OFFLINE • ZERO ADS',
    title: 'Mindful Block Puzzle',
    subtitle: '100% Offline • Zero Ads • Pure Focus',
    accentColor: '#38BDF8',
    lang: 'en',
    settings: makeSettings({
      gridSize: 10,
      mode: 'easy',
      slotCount: 3,
      theme: 'dark',
      activePalette: 'pastel',
    }),
    savedGame: makeSavedState({
      gridSize: 10,
      mode: 'easy',
      slotCount: 3,
      score: 4280,
      comboStreak: 2,
      maxCombo: 3,
      totalLines: 14,
      speedMultiplier: 2,
      speedPeak: 2,
      enableUndo: true,
      pattern: [
        '..........',
        '..BB......',
        '..T...CC..',
        '.TTT..C...',
        '......C...',
        '.SS....ZZ.',
        '.SS.....ZZ',
        'BBB..DD.CC',
        'SS.BBB.CCC',
        'SS.TTT.BB.',
      ],
      tray: [
        makePiece('sq_2x2', 'square'),
        makePiece('bar_h3', 'bar'),
        makePiece('l_4_1', 'corner'),
      ],
    }),
    leaderboards: makeLeaderboards('easy', 10, 12640),
    cadenceBarPercent: 48,
    showGameOverReview: false,
  },
  {
    id: 'cadence-combo',
    filename: 'screenshot-2-cadence-combo.png',
    badge: 'DYNAMIC RHYTHM MULTIPLIERS',
    title: 'Laya Flow & Combos',
    subtitle: 'Clear Lines in Rhythm for Multipliers',
    accentColor: '#F59E0B',
    lang: 'en',
    settings: makeSettings({
      gridSize: 10,
      mode: 'easy',
      slotCount: 3,
      theme: 'dark',
      activePalette: 'neon',
    }),
    savedGame: makeSavedState({
      gridSize: 10,
      mode: 'easy',
      slotCount: 3,
      score: 8950,
      comboStreak: 4,
      maxCombo: 4,
      totalLines: 28,
      speedMultiplier: 3,
      speedPeak: 3,
      enableUndo: true,
      pattern: [
        '..........',
        '....CC....',
        '....C..BB.',
        '..SS...BB.',
        '..SS..TTT.',
        'BBB.CC.T..',
        'ZZ.BBBBBB.',
        '.ZZSSSSSS.',
        'CCCDDBB.TT',
        'BBBBSSZZ.C',
      ],
      tray: [
        makePiece('bar_h4', 'bar'),
        makePiece('z_h', 'zshape'),
        makePiece('corner_sm_1', 'corner'),
      ],
    }),
    leaderboards: makeLeaderboards('easy', 10, 12640),
    cadenceBarPercent: 82,
    showGameOverReview: false,
  },
  {
    id: 'multigrid',
    filename: 'screenshot-3-multigrid.png',
    badge: 'ADAPTIVE BOARDS & MODES',
    title: '8×8, 10×10 & 12×12 Grids',
    subtitle: 'Easy Instant Refill or Hard Challenge',
    accentColor: '#10B981',
    lang: 'en',
    settings: makeSettings({
      gridSize: 12,
      mode: 'hard',
      slotCount: 4,
      theme: 'dark',
      activePalette: 'pastel',
    }),
    savedGame: makeSavedState({
      gridSize: 12,
      mode: 'hard',
      slotCount: 4,
      score: 5420,
      comboStreak: 2,
      maxCombo: 3,
      totalLines: 17,
      speedMultiplier: 2,
      speedPeak: 2,
      pattern: [
        '............',
        '..BBB.......',
        '........SS..',
        '..CC....SS..',
        '..C..TTT....',
        '..C...T..ZZ.',
        '.....DD...ZZ',
        '.SS....CCC..',
        '.SS.BBB..C..',
        'BBB..ZZ.CC..',
        'CCC.TTT.SS..',
        'DD.BBBB.SS..',
      ],
      tray: [
        makePiece('bar_h4', 'bar'),
        makePiece('corner_lg_1', 'corner'),
        makePiece('t_up', 'tshape'),
        makePiece('sq_2x2', 'square'),
      ],
    }),
    leaderboards: makeLeaderboards('hard', 12, 14800),
    cadenceBarPercent: 60,
    showGameOverReview: false,
  },
  {
    id: 'indian-languages',
    filename: 'screenshot-4-indian-languages.png',
    badge: 'OFFLINE REGIONAL LOCALIZATION',
    title: 'Play in 11 Languages',
    subtitle: 'Hindi, Tamil, Telugu, Kannada, Malayalam & More',
    accentColor: '#A855F7',
    lang: 'hi',
    settings: makeSettings({
      gridSize: 10,
      mode: 'easy',
      slotCount: 3,
      theme: 'dark',
      activePalette: 'pastel',
    }),
    savedGame: makeSavedState({
      gridSize: 10,
      mode: 'easy',
      slotCount: 3,
      score: 3640,
      comboStreak: 2,
      maxCombo: 2,
      totalLines: 11,
      speedMultiplier: 2,
      speedPeak: 2,
      enableUndo: true,
      pattern: [
        '..........',
        '....BBB...',
        '..CC......',
        '..C...SS..',
        '......SS..',
        '.TTT...ZZ.',
        '..T.....ZZ',
        'BBB..CC.DD',
        'SS.BBB.CCC',
        'SS.ZZ.TTT.',
      ],
      tray: [
        makePiece('t_up', 'tshape'),
        makePiece('sq_2x2', 'square'),
        makePiece('bar_v3', 'bar'),
      ],
    }),
    leaderboards: makeLeaderboards('easy', 10, 12640),
    cadenceBarPercent: 54,
    showGameOverReview: false,
  },
  {
    id: 'themes-palettes',
    filename: 'screenshot-5-themes-palettes.png',
    badge: 'WCAG AA • OKABE-ITO PALETTE',
    title: 'Themes & Colorblind-Safe',
    subtitle: 'AMOLED Dark, Material Light & Okabe-Ito',
    accentColor: '#009E73',
    lang: 'en',
    settings: makeSettings({
      gridSize: 8,
      mode: 'easy',
      slotCount: 3,
      theme: 'light',
      activePalette: 'colorblind',
    }),
    savedGame: makeSavedState({
      gridSize: 8,
      mode: 'easy',
      slotCount: 3,
      score: 3180,
      comboStreak: 3,
      maxCombo: 3,
      totalLines: 12,
      speedMultiplier: 2,
      speedPeak: 2,
      enableUndo: true,
      pattern: [
        '........',
        '.BB..CC.',
        '.....C..',
        '.SS..TT.',
        '.SS..T..',
        'ZZ.BB.D.',
        '.ZZ.CCC.',
        'BBB.SS..',
      ],
      tray: [
        makePiece('corner_sm_1', 'corner'),
        makePiece('bar_h3', 'bar'),
        makePiece('sq_2x2', 'square'),
      ],
    }),
    leaderboards: makeLeaderboards('easy', 8, 9840),
    cadenceBarPercent: 66,
    showGameOverReview: false,
  },
  {
    id: 'gameover-review',
    filename: 'screenshot-6-gameover-review.png',
    badge: 'POST-GAME BOARD INSPECTION',
    title: 'Review Every Move',
    subtitle: 'Inspect Final Boards & Local High Scores',
    accentColor: '#8B5CF6',
    lang: 'en',
    settings: makeSettings({
      gridSize: 8,
      mode: 'hard',
      slotCount: 3,
      theme: 'dark',
      activePalette: 'pastel',
    }),
    savedGame: makeSavedState({
      gridSize: 8,
      mode: 'hard',
      slotCount: 3,
      score: 7840,
      comboStreak: 0,
      maxCombo: 4,
      totalLines: 26,
      speedMultiplier: 1,
      speedPeak: 3,
      pattern: [
        'BB.SS.CC',
        'ZZ.SS.C.',
        '.ZZ.TT.B',
        'CC.TTT.B',
        'C.BB.DD.',
        'SS.ZZ.CC',
        'SS..ZZ.C',
        'BB.TT.DD',
      ],
      tray: [
        makePiece('sq_3x3', 'square'),
        makePiece('corner_lg_1', 'corner'),
        makePiece('bar_h4', 'bar'),
      ],
    }),
    leaderboards: makeLeaderboards('hard', 8, 9840),
    cadenceBarPercent: 0,
    showGameOverReview: true,
  },
];

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildHarnessHtml(shot) {
  const payload = JSON.stringify({
    lang: shot.lang,
    settings: shot.settings,
    savedGame: shot.savedGame,
    leaderboards: shot.leaderboards,
    cadenceBarPercent: shot.cadenceBarPercent,
    showGameOverReview: shot.showGameOverReview,
  });

  return `<!DOCTYPE html>
<html lang="${shot.lang}">
<head>
  <meta charset="utf-8" />
  <style>
    html, body {
      margin: 0;
      padding: 0;
      width: 100vw;
      height: 100vh;
      overflow: hidden;
      background: #090D16;
    }
    iframe {
      width: 100vw;
      height: 100vh;
      border: 0;
      display: block;
    }
  </style>
</head>
<body>
  <script>
    const cfg = ${payload};
    localStorage.clear();
    localStorage.setItem('laya_tutorial_seen', '1');
    localStorage.setItem('laya_lang', cfg.lang);
    localStorage.setItem('laya_soul_lang', cfg.lang);
    localStorage.setItem('blockdrop_settings', JSON.stringify(cfg.settings));
    localStorage.setItem('blockdrop_saved_game', JSON.stringify(cfg.savedGame));
    localStorage.setItem('blockdrop_leaderboards', JSON.stringify(cfg.leaderboards));

    const frame = document.createElement('iframe');
    frame.src = '/index.html';
    frame.addEventListener('load', () => {
      const applyPolish = () => {
        const doc = frame.contentDocument;
        if (!doc) return;
        const floatLayer = doc.querySelector('.floating-scores-layer');
        if (floatLayer) floatLayer.innerHTML = '';

        if (cfg.cadenceBarPercent > 0) {
          const bar = doc.getElementById('cadence-bar');
          if (bar) {
            bar.style.transition = 'none';
            bar.style.width = cfg.cadenceBarPercent + '%';
          }
        }

        if (cfg.showGameOverReview) {
          const tray = doc.getElementById('tray-container');
          const banner = doc.getElementById('gameover-banner');
          if (tray) tray.hidden = true;
          if (banner) banner.hidden = false;
        }
      };

      setTimeout(applyPolish, 450);
      setTimeout(applyPolish, 900);
    });
    document.body.appendChild(frame);
  </script>
</body>
</html>`;
}

function generateShowcaseSvg({ badge, title, subtitle, accentColor, base64Png }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1920" width="1080" height="1920">
  <defs>
    <linearGradient id="bgCanvas" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#060913" />
      <stop offset="52%" stop-color="#0B1120" />
      <stop offset="100%" stop-color="#03050B" />
    </linearGradient>
    <radialGradient id="topGlow" cx="50%" cy="14%" r="48%">
      <stop offset="0%" stop-color="${accentColor}" stop-opacity="0.28" />
      <stop offset="60%" stop-color="${accentColor}" stop-opacity="0.06" />
      <stop offset="100%" stop-color="#000000" stop-opacity="0" />
    </radialGradient>
    <radialGradient id="phoneAura" cx="50%" cy="62%" r="46%">
      <stop offset="0%" stop-color="${accentColor}" stop-opacity="0.14" />
      <stop offset="100%" stop-color="#000000" stop-opacity="0" />
    </radialGradient>
    <linearGradient id="bezelRim" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#475569" />
      <stop offset="50%" stop-color="#1E293B" />
      <stop offset="100%" stop-color="#334155" />
    </linearGradient>
    <filter id="phoneShadow" x="-12%" y="-6%" width="124%" height="118%">
      <feDropShadow dx="0" dy="28" stdDeviation="30" flood-color="#000000" flood-opacity="0.72" />
    </filter>
    <clipPath id="screenClip">
      <rect x="14" y="14" width="696" height="1454" rx="48" />
    </clipPath>
  </defs>

  <rect width="1080" height="1920" fill="url(#bgCanvas)" />
  <rect width="1080" height="720" fill="url(#topGlow)" />
  <rect width="1080" height="1920" fill="url(#phoneAura)" />

  <!-- Top Studio Header -->
  <g transform="translate(540, 96)">
    <rect x="-215" y="0" width="430" height="44" rx="22" fill="rgba(255, 255, 255, 0.06)" stroke="${accentColor}" stroke-opacity="0.65" stroke-width="1.75" />
    <text x="0" y="28" font-family="system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif" font-size="15" font-weight="800" fill="${accentColor}" text-anchor="middle" letter-spacing="1.8">${escapeXml(badge)}</text>

    <text x="0" y="122" font-family="system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif" font-size="54" font-weight="900" fill="#F8FAFC" text-anchor="middle" letter-spacing="-0.5">${escapeXml(title)}</text>

    <text x="0" y="176" font-family="system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif" font-size="25" font-weight="600" fill="#94A3B8" text-anchor="middle">${escapeXml(subtitle)}</text>
  </g>

  <!-- Centered Obsidian Phone Showcase Frame -->
  <g transform="translate(178, 344)" filter="url(#phoneShadow)">
    <rect x="0" y="0" width="724" height="1482" rx="60" fill="#04070E" stroke="url(#bezelRim)" stroke-width="5" />
    <rect x="14" y="14" width="696" height="1454" rx="48" fill="#090D16" />

    <image href="data:image/png;base64,${base64Png}" x="14" y="14" width="696" height="1454" clip-path="url(#screenClip)" preserveAspectRatio="xMidYMin slice" />

    <rect x="14" y="14" width="696" height="1454" rx="48" fill="none" stroke="rgba(255, 255, 255, 0.10)" stroke-width="1.5" />

    <!-- Minimal Speaker / Camera Pill -->
    <rect x="292" y="24" width="140" height="22" rx="11" fill="#04070E" />
    <circle cx="404" cy="35" r="4.5" fill="#1E293B" />
  </g>
</svg>`;
}

function startStaticServer(distDir, shotsById) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      try {
        const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
        const pathname = decodeURIComponent(reqUrl.pathname);

        if (pathname.startsWith('/__harness/')) {
          const shotId = pathname.slice('/__harness/'.length);
          const shot = shotsById.get(shotId);
          if (!shot) {
            res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end(`Unknown screenshot harness: ${shotId}`);
            return;
          }
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(buildHarnessHtml(shot));
          return;
        }

        const relPath = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
        const resolved = path.resolve(distDir, relPath);
        if (!resolved.startsWith(distDir + path.sep) && resolved !== distDir) {
          res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('Forbidden');
          return;
        }

        if (!fs.existsSync(resolved) || fs.statSync(resolved).isDirectory()) {
          res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('Not Found');
          return;
        }

        const ext = path.extname(resolved).toLowerCase();
        const mime = MIME_TYPES[ext] || 'application/octet-stream';
        res.writeHead(200, { 'Content-Type': mime });
        fs.createReadStream(resolved).pipe(res);
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end(err instanceof Error ? err.message : String(err));
      }
    });

    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (!addr || typeof addr === 'string') {
        reject(new Error('Failed to bind temporary HTTP server.'));
        return;
      }
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

async function captureUrl(
  chrome,
  url,
  outPng,
  { width, height, dpr = 1, virtualTimeBudgetMs = 2500, profileDir }
) {
  await execFileAsync(chrome, [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    '--disable-dev-shm-usage',
    '--disable-background-networking',
    '--no-first-run',
    '--hide-scrollbars',
    `--user-data-dir=${profileDir}`,
    `--window-size=${width},${height}`,
    `--force-device-scale-factor=${dpr}`,
    `--virtual-time-budget=${virtualTimeBudgetMs}`,
    `--screenshot=${outPng}`,
    url,
  ]);
}

async function main() {
  const baseDir = path.resolve('.');
  const distDir = path.join(baseDir, 'dist');
  const distIndex = path.join(distDir, 'index.html');

  if (!fs.existsSync(distIndex)) {
    throw new Error(
      `Built app not found at ${distIndex}. Run "npm run build" before running "npm run assets:screenshots".`
    );
  }

  const { version: appVersion } = JSON.parse(
    fs.readFileSync(path.join(baseDir, 'package.json'), 'utf8')
  );
  const chrome = resolveChromeBinary();
  const outDir = path.join(baseDir, 'store-assets', 'screenshots');
  fs.mkdirSync(outDir, { recursive: true });

  const shotsById = new Map(SHOTS.map((shot) => [shot.id, shot]));
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'laya-screenshots-'));
  const { server, baseUrl } = await startStaticServer(distDir, shotsById);

  console.log(`Capturing ${SHOTS.length} real dist/ screenshots for v${appVersion} via ${baseUrl}...`);

  try {
    for (const shot of SHOTS) {
      const rawPng = path.join(tempDir, `raw-${shot.id}.png`);
      const appProfileDir = path.join(tempDir, `profile-app-${shot.id}`);
      const frameProfileDir = path.join(tempDir, `profile-frame-${shot.id}`);
      const harnessUrl = `${baseUrl}/__harness/${shot.id}`;

      await captureUrl(chrome, harnessUrl, rawPng, {
        width: CAPTURE_WIDTH,
        height: CAPTURE_HEIGHT,
        dpr: 2,
        virtualTimeBudgetMs: 2500,
        profileDir: appProfileDir,
      });

      const base64Png = fs.readFileSync(rawPng).toString('base64');
      const showcaseSvg = generateShowcaseSvg({
        badge: shot.badge,
        title: shot.title,
        subtitle: shot.subtitle,
        accentColor: shot.accentColor,
        base64Png,
      });

      const tmpSvg = path.join(tempDir, `showcase-${shot.id}.svg`);
      fs.writeFileSync(tmpSvg, showcaseSvg, 'utf8');

      const outPng = path.join(outDir, shot.filename);
      await captureUrl(chrome, pathToFileURL(tmpSvg).href, outPng, {
        width: 1080,
        height: 1920,
        dpr: 1,
        virtualTimeBudgetMs: 500,
        profileDir: frameProfileDir,
      });

      console.log(`✓ Rendered ${shot.filename}`);
    }

    console.log(`All ${SHOTS.length} store screenshots rendered cleanly into store-assets/screenshots/.`);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
