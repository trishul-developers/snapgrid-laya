import {
  PALETTES,
  PALETTE_COLOR_KEYS,
  TRANSLATIONS,
} from './game-data.js';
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
} from './engine/board.js';
import {
  ACTIVE_PIECE_DEFINITIONS,
  ColorBag,
  drawWeightedPiece,
  getFittingActivePieces,
} from './engine/bag.js';
import {
  advanceComboState,
  calculateCadenceBonus,
  calculateLineClearPoints,
  calculatePlacementPoints,
} from './engine/scoring.js';
import {
  STORAGE_KEYS,
  clearSavedGameState as clearStoredGameState,
  getLeaderboard as readLeaderboard,
  loadLanguage,
  loadSavedGameState as readSavedGameState,
  loadSettings,
  recordScore as persistScore,
  saveGameState as writeSavedGameState,
  saveLanguage,
  saveSettings,
} from './storage.js';
import { SoundEngine, haptics } from './audio.js';
import { ParticleSystem } from './particles.js';

const sound = new SoundEngine();

class BlockGame {
  constructor() {
    // Default Settings
    this.gridSize = 10;
    this.mode = 'easy';
    this.slotCount = 4;
    this.theme = 'dark';
    this.currentLang = 'en';
    this.activePalette = 'pastel';
    this.customColors = { ...PALETTES.pastel.colors };
    this.isGameOver = false;
    this.undoState = null;
    this.lineClearTimeout = null;
    this.pendingGameOverTimeout = null;

    // Gameplay Runtime State
    this.board = [];
    this.boardColors = [];
    this.tray = [];
    this.colorBag = new ColorBag([], PALETTE_COLOR_KEYS);
    this.score = 0;
    this.displayedScore = 0;
    this.scoreAnimRafId = null;
    this.bestScore = 0;
    this.comboStreak = 0;
    this.graceDrops = 0;
    this.maxCombo = 0;
    this.totalLines = 0;
    this.speedMultiplier = 1;
    this.speedPeak = 1;

    // Laya Rhythm Cadence Timer (4.0 seconds)
    this.cadenceDuration = 4000;
    this.cadenceRemaining = 0;
    this.lastFrameTime = performance.now();
    this.cadenceActive = false;
    this.cadenceRafId = null;
    this.cadenceHiddenAt = null;

    // Dragging & Preview State (Unified Pointer Events)
    this.activePointerId = null;
    this.capturedTarget = null;
    this.isDragging = false;
    this.isTouchDrag = false;
    this.draggedSlotIndex = null;
    this.draggedPiece = null;
    this.avatarX = 0;
    this.avatarY = 0;
    this.lastTargetRow = null;
    this.lastTargetCol = null;
    this.dragRafId = null;
    this.pendingPointerX = 0;
    this.pendingPointerY = 0;
    this.isAnimatingReturn = false;
    this.returnTimeout = null;
    this.returningSlotEl = null;
    this.cachedGridGeometry = null;
    this.activePreviewIndices = [];

    // DOM Elements
    this.boardEl = document.getElementById('game-board');
    this.trayEl = document.getElementById('tray-container');
    this.avatarEl = document.getElementById('drag-avatar');
    this.avatarGridEl = document.getElementById('drag-avatar-grid');
    this.currentScoreEl = document.getElementById('current-score');
    this.bestScoreEl = document.getElementById('best-score');
    this.comboBadgeEl = document.getElementById('combo-badge');
    this.speedBadgeEl = document.getElementById('speed-badge');
    this.cadenceBarEl = document.getElementById('cadence-bar');
    this.floatingLayerEl = document.getElementById('floating-layer');
    this.headerGridTagEl = document.getElementById('header-grid-tag');
    this.headerModeTextEl = document.getElementById('header-mode-text');
    this.gameoverBannerEl = document.getElementById('gameover-banner');
    this.undoButtonEl = document.getElementById('btn-undo');
    this.undoContainerEl = document.getElementById('undo-bar-container');
    this.settingsTopActionsEl = document.getElementById('settings-top-actions');
    this.tutorialHintEl = document.getElementById('tutorial-hint-overlay');
    this.appContainerEl = document.getElementById('app-container');
    this.srAnnouncerEl = document.getElementById('sr-announcer');
    this.tutorialSeen = this.loadTutorialSeen();
    this.tutorialDismissed = this.tutorialSeen;
    this.activeModalEl = null;
    this.previousFocusEl = null;
    this.kbdSelectedSlot = null;
    this.kbdCursorRow = 0;
    this.kbdCursorCol = 0;
    this.stagedSettings = null;
    this.initialSettingsSnapshot = null;
    this.pendingConfirmAction = null;
    this.pendingConfirmCancel = null;

    // Initialize Particle System
    this.particles = new ParticleSystem(document.getElementById('particle-canvas'));

    // Load Saved Configurations
    this.loadStorage();

    // Build Board & Setup Listeners
    this.resetGame();
    this.setupEvents();

    // Apply Theme, Palette & Translations after state is ready
    this.applyTheme(this.theme);
    this.applyPalette(this.activePalette);
    this.syncAudioHapticsUI();
    this.setLanguage(this.currentLang, false);
  }

  /* ----------------------------------------------------------------------
     i18n Localization Helpers
     ---------------------------------------------------------------------- */
  t(key) {
    const lang = this.currentLang || 'en';
    if (TRANSLATIONS[lang] && TRANSLATIONS[lang][key] !== undefined) {
      return TRANSLATIONS[lang][key];
    }
    if (TRANSLATIONS.en && TRANSLATIONS.en[key] !== undefined) {
      return TRANSLATIONS.en[key];
    }
    return key;
  }

  loadTutorialSeen() {
    try {
      return localStorage.getItem(STORAGE_KEYS.TUTORIAL_SEEN) === '1';
    } catch {
      return false;
    }
  }

  markTutorialSeen() {
    this.tutorialSeen = true;
    try {
      localStorage.setItem(STORAGE_KEYS.TUTORIAL_SEEN, '1');
    } catch {
      // Ignore storage write failures
    }
  }

  announce(message) {
    if (!this.srAnnouncerEl || !message) return;
    this.srAnnouncerEl.textContent = '';
    requestAnimationFrame(() => {
      if (this.srAnnouncerEl) {
        this.srAnnouncerEl.textContent = message;
      }
    });
  }

  formatNumber(value) {
    try {
      return new Intl.NumberFormat(this.currentLang || 'en').format(value);
    } catch {
      return Number(value).toLocaleString();
    }
  }

  formatDate(item) {
    if (item && typeof item.timestamp === 'number' && Number.isFinite(item.timestamp)) {
      try {
        return new Intl.DateTimeFormat(this.currentLang || 'en', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        }).format(new Date(item.timestamp));
      } catch {
        // Fallback to stored date string
      }
    }
    return (item && item.date) || '';
  }

  setLanguage(langCode, persist = true) {
    if (!TRANSLATIONS[langCode]) {
      langCode = 'en';
    }
    this.currentLang = langCode;
    document.documentElement.lang = langCode;
    if (persist) {
      saveLanguage(localStorage, langCode);
    }

    const select = document.getElementById('setting-lang-select');
    if (select) {
      select.value = langCode;
    }

    this.applyTranslations();
  }

  applyTranslations() {
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      el.textContent = this.t(key);
    });

    document.querySelectorAll('[data-i18n-title]').forEach((el) => {
      const key = el.getAttribute('data-i18n-title');
      el.setAttribute('title', this.t(key));
    });

    document.querySelectorAll('[data-i18n-aria-label]').forEach((el) => {
      const key = el.getAttribute('data-i18n-aria-label');
      el.setAttribute('aria-label', this.t(key));
    });

    if (this.headerModeTextEl) {
      this.headerModeTextEl.textContent =
        this.mode === 'easy' ? this.t('easy_mode') : this.t('hard_mode');
    }

    this.animateScoreTo(this.score, true);
    if (this.bestScoreEl) {
      this.bestScoreEl.textContent = this.formatNumber(this.bestScore);
    }

    this.updateBadges();
  }

  /* ----------------------------------------------------------------------
     Storage & Leaderboards
     ---------------------------------------------------------------------- */
  loadStorage() {
    const settings = loadSettings(localStorage);
    this.gridSize = settings.gridSize;
    this.mode = settings.mode;
    this.slotCount = settings.slotCount;
    this.theme = settings.theme;
    sound.enabled = settings.sound;
    haptics.enabled = settings.vibrate;
    this.activePalette = settings.activePalette;
    this.customColors = { ...settings.customColors };
    this.currentLang = loadLanguage(localStorage);
    this.updateBestScoreDisplay();
  }

  saveGameState() {
    if (this.isGameOver) {
      this.clearSavedGameState();
      return;
    }
    if (!this.board || !this.board.length || !this.tray) return;

    writeSavedGameState(localStorage, {
      gridSize: this.gridSize,
      mode: this.mode,
      slotCount: this.slotCount,
      board: this.board,
      boardColors: this.boardColors,
      tray: this.tray,
      colorBag: this.colorBag.toArray(),
      score: this.score,
      comboStreak: this.comboStreak,
      graceDrops: this.graceDrops,
      maxCombo: this.maxCombo,
      totalLines: this.totalLines,
      speedMultiplier: this.speedMultiplier,
      speedPeak: this.speedPeak,
      undoState: this.mode === 'easy' ? this.undoState : null,
    });
  }

  clearSavedGameState() {
    this.stopCadenceTimer();
    clearStoredGameState(localStorage);
  }

  loadSavedGameState() {
    const state = readSavedGameState(localStorage);
    if (!state) return false;

    this.gridSize = state.gridSize;
    this.mode = state.mode;
    this.slotCount = state.slotCount;
    this.board = state.board;
    this.boardColors = state.boardColors;
    this.tray = state.tray;
    this.colorBag.setBag(state.colorBag);
    this.score = state.score;
    this.comboStreak = state.comboStreak;
    this.graceDrops = state.graceDrops;
    this.maxCombo = state.maxCombo;
    this.totalLines = state.totalLines;
    this.speedMultiplier = state.speedMultiplier;
    this.speedPeak = state.speedPeak;
    this.undoState = state.undoState;
    return true;
  }

  saveStorage() {
    saveSettings(localStorage, {
      gridSize: this.gridSize,
      mode: this.mode,
      slotCount: this.slotCount,
      theme: this.theme,
      sound: sound.enabled,
      vibrate: haptics.enabled,
      activePalette: this.activePalette,
      customColors: this.customColors,
    });
    this.saveGameState();
  }

  getLeaderboardKey() {
    return `${this.mode}_${this.gridSize}`;
  }

  getLeaderboard(key = this.getLeaderboardKey()) {
    return readLeaderboard(localStorage, key);
  }

  recordScore(score, maxCombo, lines) {
    const result = persistScore(localStorage, this.getLeaderboardKey(), {
      score,
      maxCombo,
      lines,
    });
    if (result.bestScore > this.bestScore) {
      this.bestScore = result.bestScore;
      if (this.bestScoreEl) {
        this.bestScoreEl.textContent = this.formatNumber(this.bestScore);
      }
    }
    return result.isNewRecord;
  }

  updateBestScoreDisplay() {
    const list = this.getLeaderboard();
    this.bestScore = list.length > 0 ? list[0].score : 0;
    if (this.bestScoreEl) {
      this.bestScoreEl.textContent = this.formatNumber(this.bestScore);
    }
  }

  /* ----------------------------------------------------------------------
     Theme & Palette Management
     ---------------------------------------------------------------------- */
  applyTheme(theme) {
    this.theme = theme;
    document.body.setAttribute('data-theme', theme);
    const metaColor = document.getElementById('meta-theme-color');
    if (metaColor) {
      metaColor.content = theme === 'dark' ? '#0B1220' : '#F8FAFC';
    }
    const segLight = document.getElementById('seg-theme-light');
    const segDark = document.getElementById('seg-theme-dark');
    if (segLight) segLight.classList.toggle('active', theme === 'light');
    if (segDark) segDark.classList.toggle('active', theme === 'dark');
  }

  applyPalette(palKey) {
    this.activePalette = palKey;
    let colors = PALETTES.pastel.colors;
    if (palKey === 'custom') {
      colors = this.customColors;
    } else if (PALETTES[palKey]) {
      colors = PALETTES[palKey].colors;
    }

    const root = document.documentElement;
    for (const key of PALETTE_COLOR_KEYS) {
      if (colors[key]) {
        root.style.setProperty(`--color-${key}`, colors[key]);
      }
      const picker = document.getElementById(`picker-${key}`);
      if (picker && colors[key]) {
        picker.value = colors[key];
      }
    }

    document.querySelectorAll('.palette-card').forEach((card) => {
      const isSelected = card.dataset.palette === palKey;
      card.classList.toggle('active', isSelected);
      card.setAttribute('aria-pressed', String(isSelected));
    });

    this.renderBoard();
    this.renderTray();
  }

  syncAudioHapticsUI() {
    const switchSound = document.getElementById('switch-sound');
    if (switchSound) switchSound.checked = sound.enabled;
    const switchVibrate = document.getElementById('switch-vibrate');
    if (switchVibrate) switchVibrate.checked = haptics.enabled;
  }

  getColorForCategory(category) {
    if (this.activePalette === 'custom') {
      return this.customColors[category] || '#0EA5E9';
    }
    const pal = PALETTES[this.activePalette] || PALETTES.pastel;
    return pal.colors[category] || '#0EA5E9';
  }

  getPieceColor(piece) {
    if (!piece) return '#0EA5E9';
    const key = piece.colorKey || piece.category;
    return this.getColorForCategory(key);
  }

  resolveColor(val) {
    if (!val) return '';
    if (typeof val === 'string' && (val.startsWith('#') || val.startsWith('rgb'))) {
      return val;
    }
    return this.getColorForCategory(val);
  }

  /* ----------------------------------------------------------------------
     Board Geometry & Rendering
     ---------------------------------------------------------------------- */
  measureBoardGeometry() {
    if (!this.boardEl) return null;
    const boardRect = this.boardEl.getBoundingClientRect();
    const firstCell = this.boardEl.children[0];
    const secondCell = this.boardEl.children[1];
    const nextRowCell = this.boardEl.children[this.gridSize];
    const c0 = firstCell
      ? firstCell.getBoundingClientRect()
      : { left: boardRect.left, top: boardRect.top, width: 28 };
    const cellWidth = c0.width || 28;
    const strideX = secondCell
      ? secondCell.getBoundingClientRect().left - c0.left
      : cellWidth + 3;
    const strideY = nextRowCell
      ? nextRowCell.getBoundingClientRect().top - c0.top
      : cellWidth + 3;
    const gapX = Math.max(0, strideX - cellWidth);
    const gapY = Math.max(0, strideY - cellWidth);

    this.cachedGridGeometry = {
      boardLeft: boardRect.left,
      boardTop: boardRect.top,
      boardWidth: boardRect.width,
      boardHeight: boardRect.height,
      left: c0.left,
      top: c0.top,
      cellWidth,
      strideX,
      strideY,
      gapX,
      gapY,
    };
    return this.cachedGridGeometry;
  }

  getCellCenterCoords(row, col, geom = this.cachedGridGeometry) {
    const g = geom || this.measureBoardGeometry();
    if (!g) {
      return { x: col * 30 + 20, y: row * 30 + 20 };
    }
    return {
      x: g.left - g.boardLeft + col * g.strideX + g.cellWidth / 2,
      y: g.top - g.boardTop + row * g.strideY + g.cellWidth / 2,
    };
  }

  setCadenceBarProgress(pct, updateAria = false) {
    if (!this.cadenceBarEl) return;
    const clamped = Math.max(0, Math.min(100, pct));
    this.cadenceBarEl.style.transform = `scaleX(${clamped / 100})`;
    if (updateAria) {
      this.cadenceBarEl.setAttribute('aria-valuenow', String(Math.round(clamped)));
    }
  }

  cancelReturnAnimation() {
    if (this.returnTimeout !== null) {
      clearTimeout(this.returnTimeout);
      this.returnTimeout = null;
    }
    if (this.isAnimatingReturn) {
      this.isAnimatingReturn = false;
      if (this.avatarEl) {
        this.avatarEl.style.display = 'none';
        this.avatarEl.style.transition = 'none';
      }
      if (this.returningSlotEl) {
        this.returningSlotEl.style.opacity = '1';
        this.returningSlotEl = null;
      }
    }
  }

  resetGame(forceFresh = false) {
    this.isGameOver = false;
    this.stopCadenceTimer();
    this.cancelReturnAnimation();

    if (this.dragRafId !== null) {
      cancelAnimationFrame(this.dragRafId);
      this.dragRafId = null;
    }
    if (this.lineClearTimeout !== null) {
      clearTimeout(this.lineClearTimeout);
      this.lineClearTimeout = null;
    }
    if (this.pendingGameOverTimeout !== null) {
      clearTimeout(this.pendingGameOverTimeout);
      this.pendingGameOverTimeout = null;
    }

    this.isDragging = false;
    this.draggedPiece = null;
    this.draggedSlotIndex = null;
    this.activePointerId = null;
    this.clearKeyboardSelection();
    this.activePreviewIndices.length = 0;

    if (this.trayEl) this.trayEl.hidden = false;
    if (this.gameoverBannerEl) this.gameoverBannerEl.hidden = true;
    if (forceFresh) {
      this.undoState = null;
      if (!this.tutorialSeen) {
        this.tutorialDismissed = false;
      }
    }

    let resumed = false;
    if (!forceFresh) {
      resumed = this.loadSavedGameState();
    }

    this.cadenceRemaining = 0;
    this.cadenceActive = false;
    this.cadenceHiddenAt = null;
    this.setCadenceBarProgress(0, true);

    if (!resumed) {
      this.board = createBoard(this.gridSize);
      this.boardColors = createBoardColors(this.gridSize);

      this.score = 0;
      this.comboStreak = 0;
      this.graceDrops = 0;
      this.maxCombo = 0;
      this.totalLines = 0;
      this.speedMultiplier = 1;
      this.speedPeak = 1;
      this.colorBag.reset();

      this.tray = Array(this.slotCount).fill(null);
      this.refillFullTray();
    }

    this.animateScoreTo(this.score, true);
    this.updateBestScoreDisplay();
    this.updateBadges();

    if (this.headerGridTagEl) {
      this.headerGridTagEl.textContent = `${this.gridSize}x${this.gridSize}`;
    }
    if (this.headerModeTextEl) {
      this.headerModeTextEl.textContent =
        this.mode === 'easy' ? this.t('easy_mode') : this.t('hard_mode');
    }
    this.updateUndoButton();

    // Build Board Grid DOM with DocumentFragment
    this.boardEl.className = `grid-container grid-${this.gridSize}`;
    this.updateLayaBoardAura();
    const boardFrag = document.createDocumentFragment();
    for (let r = 0; r < this.gridSize; r++) {
      for (let c = 0; c < this.gridSize; c++) {
        const cell = document.createElement('div');
        cell.className = 'board-cell';
        cell.dataset.row = r;
        cell.dataset.col = c;
        boardFrag.appendChild(cell);
      }
    }
    this.boardEl.replaceChildren(boardFrag);

    this.trayEl.className = `tray-container tray-${this.slotCount}`;
    this.renderBoard();
    this.renderTray();
    this.measureBoardGeometry();
    this.saveStorage();

    if (resumed) {
      this.dismissTutorialHint(true);
      if (this.score > 0) {
        setTimeout(() => {
          this.showFloatingText(120, 60, `⚡ ${this.t('resumed_session')}`);
        }, 300);
      }
    } else {
      this.showTutorialHint();
    }
  }

  showTutorialHint() {
    if (this.tutorialSeen || this.tutorialDismissed) return;
    if (this.score > 0) return;
    const hasPiecesOnBoard =
      this.board && this.board.some((row) => row.some((cell) => cell === 1));
    if (hasPiecesOnBoard) return;
    if (!this.tutorialHintEl) {
      this.tutorialHintEl = document.getElementById('tutorial-hint-overlay');
    }
    if (this.tutorialHintEl) {
      this.tutorialHintEl.classList.add('visible');
      this.tutorialHintEl.classList.remove('fade-out');
    }
  }

  dismissTutorialHint(immediate = false, persist = false) {
    if (persist) {
      this.markTutorialSeen();
    }
    if (!this.tutorialHintEl) {
      this.tutorialHintEl = document.getElementById('tutorial-hint-overlay');
    }
    if (
      this.tutorialDismissed &&
      (!this.tutorialHintEl || !this.tutorialHintEl.classList.contains('visible'))
    ) {
      return;
    }
    this.tutorialDismissed = true;
    if (!this.tutorialHintEl) return;
    if (immediate) {
      this.tutorialHintEl.classList.remove('visible', 'fade-out');
    } else {
      if (!this.tutorialHintEl.classList.contains('visible')) return;
      this.tutorialHintEl.classList.add('fade-out');
      setTimeout(() => {
        if (this.tutorialHintEl) {
          this.tutorialHintEl.classList.remove('visible', 'fade-out');
        }
      }, 300);
    }
  }

  renderBoard() {
    if (!this.board || !this.board.length || !this.boardEl) return;
    const cells = this.boardEl.children;
    if (!cells || cells.length === 0) return;

    for (let r = 0; r < this.gridSize; r++) {
      if (!this.board[r]) continue;
      for (let c = 0; c < this.gridSize; c++) {
        const idx = r * this.gridSize + c;
        const cell = cells[idx];
        if (!cell) continue;
        cell.style.removeProperty('--clear-delay');
        if (this.board[r][c] === 1) {
          cell.className = 'board-cell filled';
          const cellVal = this.boardColors[r] && this.boardColors[r][c];
          cell.style.backgroundColor =
            this.resolveColor(cellVal) || 'var(--md-sys-color-primary)';
          cell.style.color = '';
        } else {
          cell.className = 'board-cell';
          cell.style.backgroundColor = '';
          cell.style.color = '';
        }
      }
    }
    this.activePreviewIndices.length = 0;
  }

  /* ----------------------------------------------------------------------
     Tray & Piece Generation Mechanics
     ---------------------------------------------------------------------- */
  instantiatePiece(template, excludeColorKeys = []) {
    const colorKey = this.colorBag.next(excludeColorKeys);
    return {
      id: template.id,
      name: template.name,
      category: template.category,
      matrix: template.matrix.map((row) => [...row]),
      colorKey,
      color: this.getColorForCategory(colorKey),
    };
  }

  getRandomPiece(excludeColorKeys = []) {
    const template = drawWeightedPiece();
    return this.instantiatePiece(template, excludeColorKeys);
  }

  captureUndoState() {
    return {
      board: this.board.map((row) => [...row]),
      boardColors: this.boardColors.map((row) => [...row]),
      tray: this.tray.map((piece) =>
        piece
          ? {
              ...piece,
              matrix: piece.matrix.map((row) => [...row]),
            }
          : null
      ),
      colorBag: this.colorBag.toArray(),
      score: this.score,
      comboStreak: this.comboStreak,
      graceDrops: this.graceDrops,
      maxCombo: this.maxCombo,
      totalLines: this.totalLines,
      speedMultiplier: this.speedMultiplier,
      speedPeak: this.speedPeak,
      cadenceRemaining: this.cadenceRemaining,
      cadenceActive: this.cadenceActive,
    };
  }

  updateUndoButton() {
    const isEasy = this.mode === 'easy';
    const canUndo = isEasy && !!this.undoState && !this.isGameOver;
    if (this.undoContainerEl) {
      this.undoContainerEl.hidden = !isEasy;
    }
    if (this.undoButtonEl) {
      this.undoButtonEl.hidden = !isEasy;
      this.undoButtonEl.disabled = !canUndo;
      this.undoButtonEl.classList.toggle('can-undo', canUndo);
    }
  }

  undoLastMove() {
    if (this.mode !== 'easy' || !this.undoState || this.isGameOver || this.isDragging) {
      return;
    }

    this.clearKeyboardSelection();
    this.stopCadenceTimer();

    if (this.lineClearTimeout !== null) {
      clearTimeout(this.lineClearTimeout);
      this.lineClearTimeout = null;
    }
    if (this.pendingGameOverTimeout !== null) {
      clearTimeout(this.pendingGameOverTimeout);
      this.pendingGameOverTimeout = null;
    }

    const previous = this.undoState;
    this.undoState = null;
    this.board = previous.board.map((row) => [...row]);
    this.boardColors = previous.boardColors.map((row) => [...row]);
    this.tray = previous.tray.map((piece) =>
      piece
        ? {
            ...piece,
            matrix: piece.matrix.map((row) => [...row]),
          }
        : null
    );
    if (previous.colorBag) {
      this.colorBag.setBag(previous.colorBag);
    }
    this.score = previous.score;
    this.comboStreak = previous.comboStreak;
    this.graceDrops = previous.graceDrops;
    this.maxCombo = previous.maxCombo;
    this.totalLines = previous.totalLines;
    this.speedMultiplier = previous.speedMultiplier;
    this.speedPeak = previous.speedPeak;
    this.cadenceRemaining = previous.cadenceRemaining;
    this.cadenceActive = previous.cadenceActive;

    this.animateScoreTo(this.score, true);
    const pct =
      this.cadenceActive && this.cadenceRemaining > 0
        ? Math.max(0, Math.min(100, (this.cadenceRemaining / this.cadenceDuration) * 100))
        : 0;
    this.setCadenceBarProgress(pct, true);
    if (this.cadenceActive && this.cadenceRemaining > 0) {
      this.startCadenceTimer();
    }
    this.renderBoard();
    this.renderTray();
    this.updateBadges();
    this.updateUndoButton();
    this.saveGameState();
  }

  refillFullTray() {
    const chosenColors = [];
    for (let i = 0; i < this.slotCount; i++) {
      const piece = this.getRandomPiece(chosenColors);
      this.tray[i] = piece;
      if (piece && piece.colorKey) {
        chosenColors.push(piece.colorKey);
      }
    }

    if (this.mode === 'hard') {
      const anyFits = this.tray.some(
        (p) => p && canPieceFitAnywhere(this.board, p.matrix)
      );
      if (!anyFits) {
        const fittingTemplates = getFittingActivePieces(this.board);
        const fallbackTemplate = ACTIVE_PIECE_DEFINITIONS.find((def) => def.id === 'dot_1') || {
          id: 'dot_1',
          name: '1x1 Dot',
          category: 'dot',
          matrix: [[1]],
        };
        const chosenTemplate =
          fittingTemplates.length > 0
            ? fittingTemplates[Math.floor(Math.random() * fittingTemplates.length)]
            : fallbackTemplate;

        const targetSlot = Math.floor(Math.random() * this.slotCount);
        const otherColors = this.tray
          .filter((p, idx) => p && idx !== targetSlot && p.colorKey)
          .map((p) => p.colorKey);
        this.tray[targetSlot] = this.instantiatePiece(chosenTemplate, otherColors);
      }
    }
  }

  renderTray() {
    if (!this.trayEl || !this.tray || !this.board || !this.board.length) return;
    const trayFrag = document.createDocumentFragment();

    for (let i = 0; i < this.slotCount; i++) {
      const slot = document.createElement('div');
      slot.className = 'tray-slot';
      slot.dataset.slotIndex = i;

      const piece = this.tray[i];
      if (piece) {
        const pieceEl = document.createElement('div');
        pieceEl.className = 'tray-piece';
        pieceEl.dataset.slotIndex = i;

        if (!canPieceFitAnywhere(this.board, piece.matrix)) {
          pieceEl.classList.add('unplaceable');
        }

        const rows = piece.matrix.length;
        const cols = piece.matrix[0].length;
        pieceEl.style.gridTemplateRows = `repeat(${rows}, 1fr)`;
        pieceEl.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;

        const tileSize = Math.min(18, Math.floor(56 / Math.max(rows, cols)));
        pieceEl.style.width = `${cols * tileSize + (cols - 1) * 2}px`;
        pieceEl.style.height = `${rows * tileSize + (rows - 1) * 2}px`;

        const pieceColor = this.getPieceColor(piece);
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const tile = document.createElement('div');
            tile.className = 'tray-piece-tile';
            tile.style.width = `${tileSize}px`;
            tile.style.height = `${tileSize}px`;
            if (piece.matrix[r][c] === 1) {
              tile.style.backgroundColor = pieceColor;
            } else {
              tile.style.visibility = 'hidden';
            }
            pieceEl.appendChild(tile);
          }
        }
        slot.appendChild(pieceEl);
      } else {
        slot.classList.add('empty');
      }
      trayFrag.appendChild(slot);
    }

    this.trayEl.replaceChildren(trayFrag);
  }

  /* ----------------------------------------------------------------------
     Unified Pointer Events & UI Event Listeners
     ---------------------------------------------------------------------- */
  setupEvents() {
    const onPointerDown = (e) => {
      if (this.isGameOver || this.isDragging || this.activePointerId !== null) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;

      const targetSlot = e.target.closest('.tray-slot');
      if (!targetSlot) return;

      const slotIdx = parseInt(targetSlot.dataset.slotIndex, 10);
      if (Number.isNaN(slotIdx) || !this.tray[slotIdx]) return;

      e.preventDefault();
      this.activePointerId = e.pointerId;
      this.capturedTarget = targetSlot;
      try {
        if (typeof targetSlot.setPointerCapture === 'function') {
          targetSlot.setPointerCapture(e.pointerId);
        }
      } catch {
        // Ignore capture errors on synthetic or unsupported events
      }

      const isTouch = e.pointerType === 'touch' || e.pointerType === 'pen';
      this.startDrag(slotIdx, e.clientX, e.clientY, isTouch);
    };

    const onPointerMove = (e) => {
      if (!this.isDragging || e.pointerId !== this.activePointerId) return;
      e.preventDefault();
      this.pendingPointerX = e.clientX;
      this.pendingPointerY = e.clientY;
      if (this.dragRafId === null) {
        this.dragRafId = requestAnimationFrame(() => {
          this.dragRafId = null;
          this.updateDrag(this.pendingPointerX, this.pendingPointerY);
        });
      }
    };

    const onPointerUp = (e) => {
      if (!this.isDragging || e.pointerId !== this.activePointerId) return;
      e.preventDefault();
      if (this.dragRafId !== null) {
        cancelAnimationFrame(this.dragRafId);
        this.dragRafId = null;
      }
      this.updateDrag(e.clientX, e.clientY);
      this.finishDrag(false);
    };

    const onPointerCancel = (e) => {
      if (!this.isDragging || e.pointerId !== this.activePointerId) return;
      this.finishDrag(true);
    };

    this.trayEl.addEventListener('pointerdown', onPointerDown);
    this.trayEl.addEventListener('lostpointercapture', onPointerCancel);
    window.addEventListener('pointermove', onPointerMove, { passive: false });
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerCancel);
    window.addEventListener('blur', () => {
      if (this.isDragging) {
        this.finishDrag(true);
      }
    });

    // Global keyboard controls (modal focus trap, Escape, and keyboard board play)
    document.addEventListener('keydown', (e) => this.handleKeyDown(e));

    // Backdrop-click dismissal on all modals
    document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop && backdrop === this.activeModalEl) {
          this.dismissActiveModal();
        }
      });
    });

    // Header interactive controls
    if (this.headerGridTagEl) {
      this.headerGridTagEl.addEventListener('click', () => {
        const gridSizes = [8, 10, 12];
        const nextSize =
          gridSizes[(gridSizes.indexOf(this.gridSize) + 1) % gridSizes.length];
        this.handleGridSettingChange(nextSize);
      });
    }

    if (this.headerModeTextEl) {
      this.headerModeTextEl.addEventListener('click', () => {
        const nextMode = this.mode === 'easy' ? 'hard' : 'easy';
        this.handleModeSettingChange(nextMode);
      });
    }

    const btnLeaderboard = document.getElementById('btn-leaderboard');
    if (btnLeaderboard) {
      btnLeaderboard.addEventListener('click', () => this.showLeaderboardModal());
    }

    const btnSettings = document.getElementById('btn-settings');
    if (btnSettings) {
      btnSettings.addEventListener('click', () => this.showSettingsModal());
    }

    const btnRestart = document.getElementById('btn-restart');
    if (btnRestart) {
      btnRestart.addEventListener('click', () => {
        this.promptRestart(
          this.t('confirm_restart_title'),
          this.t('confirm_restart_msg')
        );
      });
    }

    if (this.undoButtonEl) {
      this.undoButtonEl.addEventListener('click', () => this.undoLastMove());
    }

    const btnBannerRestart = document.getElementById('btn-banner-restart');
    if (btnBannerRestart) {
      btnBannerRestart.addEventListener('click', () => {
        if (this.gameoverBannerEl) this.gameoverBannerEl.hidden = true;
        this.clearSavedGameState();
        this.resetGame(true);
      });
    }

    const btnBannerStats = document.getElementById('btn-banner-stats');
    if (btnBannerStats) {
      btnBannerStats.addEventListener('click', () => this.showStatsAfterReview());
    }

    window.addEventListener('popstate', () => {
      const gameOverModal = document.getElementById('modal-gameover');
      if (this.isGameOver && gameOverModal && gameOverModal.classList.contains('open')) {
        this.viewBoardAfterGameOver();
      }
    });

    // Modal Close Actions
    const btnCloseLeaderboard = document.getElementById('btn-close-leaderboard');
    if (btnCloseLeaderboard) {
      btnCloseLeaderboard.addEventListener('click', () => this.hideModals());
    }
    const btnCloseLbBottom = document.getElementById('btn-close-lb-bottom');
    if (btnCloseLbBottom) {
      btnCloseLbBottom.addEventListener('click', () => this.hideModals());
    }

    const btnCloseSettings = document.getElementById('btn-close-settings');
    if (btnCloseSettings) {
      btnCloseSettings.addEventListener('click', () => this.cancelSettings());
    }
    const btnTopCancelSettings = document.getElementById('btn-top-cancel-settings');
    if (btnTopCancelSettings) {
      btnTopCancelSettings.addEventListener('click', () => this.cancelSettings());
    }
    const btnTopSaveSettings = document.getElementById('btn-top-save-settings');
    if (btnTopSaveSettings) {
      btnTopSaveSettings.addEventListener('click', () => this.saveAndApplySettings());
    }

    const settingLangSelect = document.getElementById('setting-lang-select');
    if (settingLangSelect) {
      settingLangSelect.addEventListener('change', (e) => {
        if (this.stagedSettings) this.stagedSettings.lang = e.target.value;
        // Live preview only; persist on Save
        this.setLanguage(e.target.value, false);
        this.updateSettingsDirtyState();
      });
    }

    const btnPlayAgain = document.getElementById('btn-play-again');
    if (btnPlayAgain) {
      btnPlayAgain.addEventListener('click', () => {
        this.hideModals();
        if (this.gameoverBannerEl) this.gameoverBannerEl.hidden = true;
        this.clearSavedGameState();
        this.resetGame(true);
      });
    }

    const btnGoViewBoard = document.getElementById('btn-go-view-board');
    if (btnGoViewBoard) {
      btnGoViewBoard.addEventListener('click', () => this.viewBoardAfterGameOver());
    }

    const btnGoLeaderboard = document.getElementById('btn-go-leaderboard');
    if (btnGoLeaderboard) {
      btnGoLeaderboard.addEventListener('click', () => {
        this.hideModals();
        this.showLeaderboardModal();
      });
    }

    // Leaderboard Segment Tabs
    const lbSegmentedTabs = document.getElementById('lb-segmented-tabs');
    if (lbSegmentedTabs) {
      lbSegmentedTabs.addEventListener('click', (e) => {
        const btn = e.target.closest('.segment-btn');
        if (!btn) return;
        document
          .querySelectorAll('#lb-segmented-tabs .segment-btn')
          .forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.renderLeaderboardList(btn.dataset.tab);
      });
    }

    // Settings Controls (Staging)
    const segGrid8 = document.getElementById('seg-grid-8');
    if (segGrid8) segGrid8.addEventListener('click', () => this.stageGridSize(8));
    const segGrid10 = document.getElementById('seg-grid-10');
    if (segGrid10) segGrid10.addEventListener('click', () => this.stageGridSize(10));
    const segGrid12 = document.getElementById('seg-grid-12');
    if (segGrid12) segGrid12.addEventListener('click', () => this.stageGridSize(12));

    const segModeEasy = document.getElementById('seg-mode-easy');
    if (segModeEasy) segModeEasy.addEventListener('click', () => this.stageMode('easy'));
    const segModeHard = document.getElementById('seg-mode-hard');
    if (segModeHard) segModeHard.addEventListener('click', () => this.stageMode('hard'));

    const segSlots3 = document.getElementById('seg-slots-3');
    if (segSlots3) segSlots3.addEventListener('click', () => this.stageSlots(3));
    const segSlots4 = document.getElementById('seg-slots-4');
    if (segSlots4) segSlots4.addEventListener('click', () => this.stageSlots(4));

    const segThemeLight = document.getElementById('seg-theme-light');
    if (segThemeLight) {
      segThemeLight.addEventListener('click', () => {
        if (this.stagedSettings) this.stagedSettings.theme = 'light';
        this.applyTheme('light');
        this.updateSettingsDirtyState();
      });
    }
    const segThemeDark = document.getElementById('seg-theme-dark');
    if (segThemeDark) {
      segThemeDark.addEventListener('click', () => {
        if (this.stagedSettings) this.stagedSettings.theme = 'dark';
        this.applyTheme('dark');
        this.updateSettingsDirtyState();
      });
    }

    const switchSound = document.getElementById('switch-sound');
    if (switchSound) {
      switchSound.addEventListener('change', (e) => {
        if (this.stagedSettings) this.stagedSettings.sound = e.target.checked;
        sound.enabled = e.target.checked;
        this.syncAudioHapticsUI();
        this.updateSettingsDirtyState();
      });
    }

    const switchVibrate = document.getElementById('switch-vibrate');
    if (switchVibrate) {
      switchVibrate.addEventListener('change', (e) => {
        if (this.stagedSettings) this.stagedSettings.vibrate = e.target.checked;
        haptics.enabled = e.target.checked;
        this.syncAudioHapticsUI();
        this.updateSettingsDirtyState();
      });
    }

    document.querySelectorAll('.palette-card').forEach((card) => {
      card.addEventListener('click', () => {
        const pal = card.dataset.palette;
        if (this.stagedSettings) this.stagedSettings.palette = pal;
        this.applyPalette(pal);
        this.updateSettingsDirtyState();
      });
    });

    for (const cat of PALETTE_COLOR_KEYS) {
      const picker = document.getElementById(`picker-${cat}`);
      if (picker) {
        picker.addEventListener('input', (e) => {
          if (this.stagedSettings) {
            this.stagedSettings.customColors[cat] = e.target.value;
            this.stagedSettings.palette = 'custom';
          }
          this.customColors[cat] = e.target.value;
          this.applyPalette('custom');
          this.updateSettingsDirtyState();
        });
      }
    }

    // Confirm Modal Actions
    const btnConfirmCancel = document.getElementById('btn-confirm-cancel');
    if (btnConfirmCancel) {
      btnConfirmCancel.addEventListener('click', () => {
        const cancelCb = this.pendingConfirmCancel;
        this.pendingConfirmCancel = null;
        if (cancelCb) cancelCb();
        this.hideModals();
      });
    }
    const btnConfirmOk = document.getElementById('btn-confirm-ok');
    if (btnConfirmOk) {
      btnConfirmOk.addEventListener('click', () => {
        const okCb = this.pendingConfirmAction;
        this.pendingConfirmAction = null;
        this.pendingConfirmCancel = null;
        if (okCb) okCb();
        this.hideModals();
      });
    }

    // Lifecycle & Visibility Handling
    window.addEventListener('beforeunload', () => this.saveGameState());
    window.addEventListener('pagehide', () => this.saveGameState());
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        sound.suspend();
        if (this.isDragging) {
          this.finishDrag(true);
        }
        if (this.cadenceActive) {
          this.cadenceHiddenAt = Date.now();
          if (this.cadenceRafId !== null) {
            cancelAnimationFrame(this.cadenceRafId);
            this.cadenceRafId = null;
          }
        }
        this.saveGameState();
      } else {
        sound.resume();
        if (this.cadenceActive && this.cadenceHiddenAt !== null) {
          const elapsed = Math.max(0, Date.now() - this.cadenceHiddenAt);
          this.cadenceHiddenAt = null;
          this.cadenceRemaining -= elapsed;
          if (this.cadenceRemaining <= 0) {
            this.cadenceRemaining = 0;
            this.cadenceActive = false;
            this.speedMultiplier = 1;
            this.setCadenceBarProgress(0, true);
            this.updateBadges();
          } else {
            this.startCadenceTimer();
          }
        }
      }
    });
  }

  /* ----------------------------------------------------------------------
     Dragging Mechanics Implementation
     ---------------------------------------------------------------------- */
  startDrag(slotIdx, clientX, clientY, isTouch = false) {
    const piece = this.tray[slotIdx];
    if (!piece) return;

    this.clearKeyboardSelection();
    this.cancelReturnAnimation();
    this.dismissTutorialHint(false, true);

    this.isDragging = true;
    this.isTouchDrag = !!isTouch;
    this.draggedSlotIndex = slotIdx;
    this.draggedPiece = piece;
    this.lastTargetRow = null;
    this.lastTargetCol = null;

    sound.pickup();
    haptics.pickup();

    const slotEl = this.trayEl.children[slotIdx];
    if (slotEl) {
      slotEl.style.opacity = '0.15';
    }

    // Measure board cell dimensions & strides in one batch
    const geom = this.measureBoardGeometry() || {
      left: 0,
      top: 0,
      cellWidth: 28,
      strideX: 31,
      strideY: 31,
      gapX: 3,
      gapY: 3,
    };

    const rows = piece.matrix.length;
    const cols = piece.matrix[0].length;
    this.avatarGridEl.style.gridTemplateRows = `repeat(${rows}, 1fr)`;
    this.avatarGridEl.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
    this.avatarGridEl.style.gap = `${geom.gapY}px ${geom.gapX}px`;

    const avatarFrag = document.createDocumentFragment();
    const pieceColor = this.getPieceColor(piece);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const tile = document.createElement('div');
        tile.className = 'drag-tile';
        tile.style.width = `${geom.cellWidth}px`;
        tile.style.height = `${geom.cellWidth}px`;
        if (piece.matrix[r][c] === 1) {
          tile.style.backgroundColor = pieceColor;
        } else {
          tile.style.visibility = 'hidden';
        }
        avatarFrag.appendChild(tile);
      }
    }
    this.avatarGridEl.replaceChildren(avatarFrag);

    this.avatarEl.style.transition = 'none';
    this.avatarEl.style.display = 'block';
    this.updateDrag(clientX, clientY);
  }

  getGridTargetCoords() {
    const geom = this.cachedGridGeometry;
    if (!geom || !(geom.strideX > 0 && geom.strideY > 0)) {
      return { targetRow: -1, targetCol: -1 };
    }

    const targetCol = Math.round((this.avatarX - geom.left) / geom.strideX);
    const targetRow = Math.round((this.avatarY - geom.top) / geom.strideY);
    return { targetRow, targetCol };
  }

  updateDrag(clientX, clientY) {
    if (!this.isDragging || !this.draggedPiece) return;

    const geom = this.cachedGridGeometry || {
      left: 0,
      top: 0,
      cellWidth: 28,
      strideX: 31,
      strideY: 31,
      gapX: 3,
      gapY: 3,
    };

    const rows = this.draggedPiece.matrix.length;
    const cols = this.draggedPiece.matrix[0].length;
    const avatarWidth = cols * geom.cellWidth + (cols - 1) * geom.gapX;
    const avatarHeight = rows * geom.cellWidth + (rows - 1) * geom.gapY;

    const verticalOffset = this.isTouchDrag ? 75 : 0;
    this.avatarX = clientX - avatarWidth / 2;
    this.avatarY = clientY - avatarHeight / 2 - verticalOffset;

    this.avatarEl.style.transform = `translate3d(${this.avatarX}px, ${this.avatarY}px, 0)`;

    const { targetRow, targetCol } = this.getGridTargetCoords();
    if (targetRow === this.lastTargetRow && targetCol === this.lastTargetCol) {
      return;
    }
    this.lastTargetRow = targetRow;
    this.lastTargetCol = targetCol;

    this.clearPreviews();

    if (canPlacePiece(this.board, this.draggedPiece.matrix, targetRow, targetCol)) {
      const cells = this.boardEl.children;
      const pieceColor = this.getPieceColor(this.draggedPiece);
      const dirtySet = new Set();

      // Draw Ghost Cells
      for (let pr = 0; pr < rows; pr++) {
        for (let pc = 0; pc < cols; pc++) {
          if (this.draggedPiece.matrix[pr][pc] === 1) {
            const idx = (targetRow + pr) * this.gridSize + (targetCol + pc);
            const cell = cells[idx];
            if (cell) {
              cell.classList.add('ghost');
              cell.style.color = pieceColor;
              cell.style.backgroundColor = pieceColor;
              dirtySet.add(idx);
            }
          }
        }
      }

      // Zero-allocation Predictive Line Highlight
      const { fullRows, fullCols } = findPreviewLines(
        this.board,
        this.draggedPiece.matrix,
        targetRow,
        targetCol
      );

      for (let i = 0; i < fullRows.length; i++) {
        const r = fullRows[i];
        const rowOffset = r * this.gridSize;
        for (let c = 0; c < this.gridSize; c++) {
          const idx = rowOffset + c;
          const cell = cells[idx];
          if (cell) {
            cell.classList.add('line-preview');
            dirtySet.add(idx);
          }
        }
      }

      for (let i = 0; i < fullCols.length; i++) {
        const c = fullCols[i];
        for (let r = 0; r < this.gridSize; r++) {
          const idx = r * this.gridSize + c;
          const cell = cells[idx];
          if (cell) {
            cell.classList.add('line-preview');
            dirtySet.add(idx);
          }
        }
      }

      this.activePreviewIndices = Array.from(dirtySet);
    }
  }

  clearPreviews() {
    if (this.activePreviewIndices.length === 0) return;
    const cells = this.boardEl.children;
    for (let i = 0; i < this.activePreviewIndices.length; i++) {
      const idx = this.activePreviewIndices[i];
      const cell = cells[idx];
      if (!cell) continue;
      cell.classList.remove('ghost', 'line-preview', 'kbd-cursor');
      cell.style.color = '';
      const r = Math.floor(idx / this.gridSize);
      const c = idx % this.gridSize;
      if (this.board[r] && this.board[r][c] === 0) {
        cell.style.backgroundColor = '';
      }
    }
    this.activePreviewIndices.length = 0;
  }

  finishDrag(cancelled = false) {
    if (this.dragRafId !== null) {
      cancelAnimationFrame(this.dragRafId);
      this.dragRafId = null;
    }
    if (!this.isDragging || !this.draggedPiece) return;

    const { targetRow, targetCol } = this.getGridTargetCoords();
    const piece = this.draggedPiece;
    const slotIdx = this.draggedSlotIndex;
    const slotEl = this.trayEl.children[slotIdx];
    const geom = this.cachedGridGeometry;
    const pointerId = this.activePointerId;
    const capturedTarget = this.capturedTarget;

    // Immediately reset drag state before any animations or placement
    this.isDragging = false;
    this.draggedPiece = null;
    this.draggedSlotIndex = null;
    this.activePointerId = null;
    this.capturedTarget = null;
    this.lastTargetRow = null;
    this.lastTargetCol = null;

    if (
      capturedTarget &&
      pointerId !== null &&
      typeof capturedTarget.releasePointerCapture === 'function'
    ) {
      try {
        capturedTarget.releasePointerCapture(pointerId);
      } catch {
        // Pointer may already be released
      }
    }

    this.clearPreviews();

    if (!cancelled && canPlacePiece(this.board, piece.matrix, targetRow, targetCol)) {
      this.avatarEl.style.display = 'none';
      if (slotEl) slotEl.style.opacity = '1';
      this.placePiece(piece, targetRow, targetCol, slotIdx, geom);
      return;
    }

    // Cancelled or invalid placement
    if (!cancelled) {
      sound.snapInvalid();
      haptics.invalid();
    }

    const slotRect = !cancelled && slotEl ? slotEl.getBoundingClientRect() : null;
    if (slotRect) {
      const cellWidth = geom ? geom.cellWidth : 28;
      const gapX = geom ? geom.gapX : 3;
      const gapY = geom ? geom.gapY : 3;
      const rows = piece.matrix.length;
      const cols = piece.matrix[0].length;
      const avatarWidth = cols * cellWidth + (cols - 1) * gapX;
      const avatarHeight = rows * cellWidth + (rows - 1) * gapY;

      const returnX = slotRect.left + (slotRect.width - avatarWidth) / 2;
      const returnY = slotRect.top + (slotRect.height - avatarHeight) / 2;

      this.isAnimatingReturn = true;
      this.returningSlotEl = slotEl;
      this.avatarEl.style.transition = 'transform 200ms cubic-bezier(0.25, 1, 0.5, 1)';
      this.avatarEl.style.transform = `translate3d(${returnX}px, ${returnY}px, 0)`;

      this.returnTimeout = setTimeout(() => {
        this.returnTimeout = null;
        this.isAnimatingReturn = false;
        this.avatarEl.style.display = 'none';
        this.avatarEl.style.transition = 'none';
        if (this.returningSlotEl) {
          this.returningSlotEl.style.opacity = '1';
          this.returningSlotEl = null;
        }
      }, 200);
    } else {
      this.avatarEl.style.display = 'none';
      this.avatarEl.style.transition = 'none';
      if (slotEl) slotEl.style.opacity = '1';
    }
  }

  /* ----------------------------------------------------------------------
     Piece Placement & Scoring Logic
     ---------------------------------------------------------------------- */
  placePiece(piece, targetRow, targetCol, slotIdx, geom = this.cachedGridGeometry) {
    if (this.pendingGameOverTimeout !== null) {
      clearTimeout(this.pendingGameOverTimeout);
      this.pendingGameOverTimeout = null;
    }
    if (this.lineClearTimeout !== null) {
      clearTimeout(this.lineClearTimeout);
      this.lineClearTimeout = null;
    }

    this.dismissTutorialHint(false, true);
    this.undoState = this.mode === 'easy' ? this.captureUndoState() : null;
    this.updateUndoButton();

    const colorKey = piece.colorKey || piece.category;
    const tileCount = applyPieceToBoard(
      this.board,
      this.boardColors,
      piece.matrix,
      colorKey,
      targetRow,
      targetCol
    );

    sound.snapDrop();
    haptics.drop();

    const basePlacementPts = calculatePlacementPoints(tileCount);
    let addedScore = basePlacementPts;

    const cadenceResult = calculateCadenceBonus(
      this.cadenceActive,
      this.cadenceRemaining,
      this.speedMultiplier
    );
    this.speedMultiplier = cadenceResult.nextSpeedMultiplier;

    const anchorCoords = this.getCellCenterCoords(targetRow, targetCol, geom);

    if (cadenceResult.triggered) {
      if (this.speedMultiplier > this.speedPeak) {
        this.speedPeak = this.speedMultiplier;
      }
      addedScore += cadenceResult.bonus;
      sound.layaFlowChirp();
      this.showFloatingText(
        anchorCoords.x + 12,
        anchorCoords.y - 10,
        `⚡ ${this.t('laya_flow')} x${this.speedMultiplier} +${cadenceResult.bonus}`
      );
    }

    this.cadenceRemaining = this.cadenceDuration;
    this.cadenceHiddenAt = null;
    this.startCadenceTimer();

    this.showFloatingText(anchorCoords.x, anchorCoords.y, `+${basePlacementPts}`);

    this.tray[slotIdx] = null;
    this.renderBoard();

    this.score += addedScore;

    const { fullRows, fullCols } = findFullLines(this.board);
    const linesCleared = fullRows.length + fullCols.length;
    let clearWaveDelay = 0;

    if (linesCleared > 0) {
      const originCenter = {
        row: targetRow + (piece.matrix.length - 1) / 2,
        col: targetCol + (piece.matrix[0].length - 1) / 2,
      };
      clearWaveDelay = this.handleLineClears(
        fullRows,
        fullCols,
        linesCleared,
        geom,
        originCenter
      );
    } else {
      const nextCombo = advanceComboState(
        0,
        this.comboStreak,
        this.graceDrops,
        this.maxCombo
      );
      this.comboStreak = nextCombo.comboStreak;
      this.graceDrops = nextCombo.graceDrops;
      this.maxCombo = nextCombo.maxCombo;
      this.updateBadges();
      this.animateScoreTo(this.score);
    }

    if (this.mode === 'easy') {
      const activeColors = this.tray
        .filter((p, idx) => p && idx !== slotIdx && p.colorKey)
        .map((p) => p.colorKey);
      this.tray[slotIdx] = this.getRandomPiece(activeColors);
    } else {
      const remainingCount = this.tray.filter((p) => p !== null).length;
      if (remainingCount === 0) {
        this.refillFullTray();
      }
    }

    this.renderTray();
    this.saveGameState();

    this.pendingGameOverTimeout = setTimeout(() => {
      this.pendingGameOverTimeout = null;
      if (isGameOver(this.board, this.tray)) {
        this.triggerGameOver();
      }
    }, 320 + clearWaveDelay);
  }

  handleLineClears(
    fullRows,
    fullCols,
    totalLines,
    geom = this.cachedGridGeometry,
    originCenter = null
  ) {
    const nextCombo = advanceComboState(
      totalLines,
      this.comboStreak,
      this.graceDrops,
      this.maxCombo
    );
    this.comboStreak = nextCombo.comboStreak;
    this.graceDrops = nextCombo.graceDrops;
    this.maxCombo = nextCombo.maxCombo;
    this.totalLines += totalLines;

    const lineClearTotalPts = calculateLineClearPoints(totalLines, this.comboStreak);
    this.score += lineClearTotalPts;
    this.animateScoreTo(this.score);

    sound.lineClear(totalLines, this.comboStreak);
    if (totalLines > 1 || this.comboStreak > 1) {
      haptics.multiClear();
    } else {
      haptics.singleClear();
    }

    // Use cached/single-read geometry to avoid per-cell forced reflows
    const g = geom || this.measureBoardGeometry();
    const cells = this.boardEl.children;
    const clearedColors = [];

    // Clear logical board and capture deduplicated cleared cells
    const clearedCoords = [];
    const seen = new Uint8Array(this.gridSize * this.gridSize);

    for (let i = 0; i < fullRows.length; i++) {
      const r = fullRows[i];
      for (let c = 0; c < this.gridSize; c++) {
        const idx = r * this.gridSize + c;
        if (!seen[idx]) {
          seen[idx] = 1;
          clearedCoords.push([r, c]);
          clearedColors.push(this.resolveColor(this.boardColors[r][c]) || '#0EA5E9');
        }
      }
    }
    for (let i = 0; i < fullCols.length; i++) {
      const c = fullCols[i];
      for (let r = 0; r < this.gridSize; r++) {
        const idx = r * this.gridSize + c;
        if (!seen[idx]) {
          seen[idx] = 1;
          clearedCoords.push([r, c]);
          clearedColors.push(this.resolveColor(this.boardColors[r][c]) || '#0EA5E9');
        }
      }
    }

    const originRow =
      originCenter && Number.isFinite(originCenter.row)
        ? originCenter.row
        : (this.gridSize - 1) / 2;
    const originCol =
      originCenter && Number.isFinite(originCenter.col)
        ? originCenter.col
        : (this.gridSize - 1) / 2;
    const reduceMotion = this.prefersReducedMotion();
    let maxDelay = 0;

    for (let i = 0; i < clearedCoords.length; i++) {
      const [r, c] = clearedCoords[i];
      const cell = cells[r * this.gridSize + c];
      if (cell) {
        const dist = Math.abs(r - originRow) + Math.abs(c - originCol);
        const delayMs = reduceMotion ? 0 : Math.min(Math.round(dist * 22), 180);
        if (delayMs > maxDelay) maxDelay = delayMs;
        cell.style.setProperty('--clear-delay', `${delayMs}ms`);
        cell.classList.add('clearing');
      }
      const center = this.getCellCenterCoords(r, c, g);
      this.particles.burst(center.x, center.y, clearedColors[i]);
    }

    const midRow = fullRows.length > 0 ? fullRows[0] : Math.floor(this.gridSize / 2);
    const midCol = fullCols.length > 0 ? fullCols[0] : Math.floor(this.gridSize / 2);
    const midCoords = this.getCellCenterCoords(midRow, midCol, g);
    const comboText =
      this.comboStreak > 1 ? ` x${this.comboStreak} ${this.t('combo')}!` : '!';
    this.showFloatingText(
      midCoords.x,
      midCoords.y,
      `+${lineClearTotalPts} (${totalLines} ${this.t('lines_cleared')}${comboText})`
    );

    const srCombo =
      this.comboStreak > 1 ? `, ${this.t('combo')} x${this.comboStreak}` : '';
    this.announce(
      `${totalLines} ${this.t('lines_cleared')}, +${this.formatNumber(lineClearTotalPts)}${srCombo}`
    );

    this.updateBadges();
    clearLines(this.board, this.boardColors, fullRows, fullCols);

    this.lineClearTimeout = setTimeout(() => {
      this.lineClearTimeout = null;
      this.renderBoard();
    }, 280 + maxDelay);

    return maxDelay;
  }

  /* ----------------------------------------------------------------------
     Floating Text & Status Badges
     ---------------------------------------------------------------------- */
  showFloatingText(x, y, text) {
    if (!this.floatingLayerEl) return;
    const el = document.createElement('div');
    el.className = 'floating-score';
    el.textContent = text;
    const geom = this.cachedGridGeometry;
    const maxW =
      geom && geom.boardWidth > 40 ? geom.boardWidth - 20 : window.innerWidth - 40;
    const maxH =
      geom && geom.boardHeight > 40 ? geom.boardHeight - 20 : window.innerHeight - 40;
    el.style.left = `${Math.max(20, Math.min(x, maxW))}px`;
    el.style.top = `${Math.max(20, Math.min(y, maxH))}px`;
    this.floatingLayerEl.appendChild(el);
    setTimeout(() => el.remove(), 850);
  }

  prefersReducedMotion() {
    return (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }

  animateScoreTo(targetScore, immediate = false) {
    if (this.scoreAnimRafId !== null) {
      cancelAnimationFrame(this.scoreAnimRafId);
      this.scoreAnimRafId = null;
    }

    const startScore = this.displayedScore;
    if (
      immediate ||
      !this.currentScoreEl ||
      targetScore <= startScore ||
      this.prefersReducedMotion() ||
      typeof requestAnimationFrame !== 'function'
    ) {
      this.displayedScore = targetScore;
      if (this.currentScoreEl) {
        this.currentScoreEl.textContent = this.formatNumber(targetScore);
      }
      return;
    }

    const duration = 200;
    const startTime = performance.now();
    const delta = targetScore - startScore;

    const step = (now) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, Math.max(0, elapsed / duration));
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = progress >= 1 ? targetScore : Math.round(startScore + delta * eased);

      this.displayedScore = current;
      if (this.currentScoreEl) {
        this.currentScoreEl.textContent = this.formatNumber(current);
      }

      if (progress < 1) {
        this.scoreAnimRafId = requestAnimationFrame(step);
      } else {
        this.scoreAnimRafId = null;
      }
    };

    this.scoreAnimRafId = requestAnimationFrame(step);
  }

  updateLayaBoardAura() {
    if (!this.boardEl) return;
    this.boardEl.classList.remove('laya-tier-1', 'laya-tier-2', 'laya-tier-3');
    if (this.cadenceActive && this.cadenceRemaining > 0) {
      if (this.speedMultiplier >= 3) {
        this.boardEl.classList.add('laya-tier-3');
      } else if (this.speedMultiplier === 2) {
        this.boardEl.classList.add('laya-tier-2');
      } else {
        this.boardEl.classList.add('laya-tier-1');
      }
    }
  }

  updateBadges() {
    if (this.comboBadgeEl) {
      if (this.comboStreak >= 2) {
        this.comboBadgeEl.textContent = `${this.t('combo')} x${this.comboStreak} 🔥`;
        this.comboBadgeEl.classList.add('active');
      } else {
        this.comboBadgeEl.classList.remove('active');
      }
    }

    if (this.speedBadgeEl) {
      if (this.speedMultiplier > 1 && this.cadenceRemaining > 0) {
        this.speedBadgeEl.textContent = `⚡ ${this.t('laya_flow')} x${this.speedMultiplier}`;
        this.speedBadgeEl.classList.add('active');
      } else {
        this.speedBadgeEl.classList.remove('active');
      }
    }

    this.updateLayaBoardAura();
  }

  /* ----------------------------------------------------------------------
     Laya Rhythm Cadence Timer Loop (requestAnimationFrame)
     ---------------------------------------------------------------------- */
  stopCadenceTimer() {
    if (this.cadenceRafId !== null) {
      cancelAnimationFrame(this.cadenceRafId);
      this.cadenceRafId = null;
    }
    this.cadenceActive = false;
    this.cadenceHiddenAt = null;
    this.setCadenceBarProgress(0, true);
    this.updateLayaBoardAura();
  }

  startCadenceTimer() {
    if (this.cadenceRafId !== null) {
      cancelAnimationFrame(this.cadenceRafId);
      this.cadenceRafId = null;
    }
    this.cadenceActive = true;
    const pct = Math.max(
      0,
      Math.min(100, (this.cadenceRemaining / this.cadenceDuration) * 100)
    );
    this.setCadenceBarProgress(pct, true);
    this.updateLayaBoardAura();
    this.lastFrameTime = performance.now();
    this.cadenceRafId = requestAnimationFrame((t) => this.tickCadence(t));
  }

  tickCadence(now) {
    if (!this.cadenceActive || this.cadenceRemaining <= 0) {
      this.cadenceActive = false;
      this.cadenceRemaining = 0;
      this.cadenceRafId = null;
      this.speedMultiplier = 1;
      this.updateBadges();
      this.setCadenceBarProgress(0, true);
      return;
    }

    const dt = Math.max(0, Math.min(now - this.lastFrameTime, 100));
    this.lastFrameTime = now;

    this.cadenceRemaining -= dt;
    if (this.cadenceRemaining <= 0) {
      this.cadenceRemaining = 0;
      this.cadenceActive = false;
      this.cadenceRafId = null;
      this.speedMultiplier = 1;
      this.updateBadges();
      this.setCadenceBarProgress(0, true);
      return;
    }

    const pct = Math.max(
      0,
      Math.min(100, (this.cadenceRemaining / this.cadenceDuration) * 100)
    );
    this.setCadenceBarProgress(pct);
    this.cadenceRafId = requestAnimationFrame((t) => this.tickCadence(t));
  }

  /* ----------------------------------------------------------------------
     Game Over & Leaderboards Handling
     ---------------------------------------------------------------------- */
  triggerGameOver() {
    if (this.isGameOver) return;
    this.isGameOver = true;
    this.clearKeyboardSelection();
    this.stopCadenceTimer();
    if (this.isDragging) {
      this.finishDrag(true);
    }
    if (this.gameoverBannerEl) this.gameoverBannerEl.hidden = true;
    this.clearSavedGameState();
    this.updateUndoButton();
    sound.gameOver();
    haptics.invalid();

    const isNewRecord = this.recordScore(this.score, this.maxCombo, this.totalLines);

    const goScore = document.getElementById('go-score');
    const goLines = document.getElementById('go-lines');
    const goMaxCombo = document.getElementById('go-max-combo');
    const goSpeedPeak = document.getElementById('go-speed-peak');
    const goNewRecord = document.getElementById('go-new-record');
    const goDeltaPill = document.getElementById('go-delta-pill');

    if (goScore) goScore.textContent = this.formatNumber(this.score);
    if (goLines) goLines.textContent = this.formatNumber(this.totalLines);
    if (goMaxCombo) goMaxCombo.textContent = `x${this.maxCombo}`;
    if (goSpeedPeak) goSpeedPeak.textContent = `x${this.speedPeak}`;
    if (goDeltaPill) {
      if (goNewRecord) goNewRecord.style.display = 'none';
      if (isNewRecord) {
        goDeltaPill.textContent = this.t('new_record');
        goDeltaPill.className = 'delta-pill is-record';
        goDeltaPill.hidden = false;
      } else if (this.bestScore > this.score && this.score > 0) {
        const diff = this.bestScore - this.score;
        goDeltaPill.textContent = `${this.formatNumber(diff)} to beat ${this.t('best_score')}`;
        goDeltaPill.className = 'delta-pill';
        goDeltaPill.hidden = false;
      } else {
        goDeltaPill.textContent = '';
        goDeltaPill.className = 'delta-pill';
        goDeltaPill.hidden = true;
      }
    } else if (goNewRecord) {
      goNewRecord.style.display = isNewRecord ? 'inline-block' : 'none';
    }

    this.announce(
      `${this.t('game_over')}. ${this.t('final_score')}: ${this.formatNumber(this.score)}`
    );

    if (!window.history.state || !window.history.state.layaGameOver) {
      window.history.pushState({ layaGameOver: true }, '', window.location.href);
    }
    this.openModal(document.getElementById('modal-gameover'));
  }

  viewBoardAfterGameOver() {
    this.hideModals();
    if (this.trayEl) this.trayEl.hidden = true;
    if (this.gameoverBannerEl) this.gameoverBannerEl.hidden = false;
  }

  showStatsAfterReview() {
    if (this.gameoverBannerEl) this.gameoverBannerEl.hidden = true;
    this.openModal(document.getElementById('modal-gameover'));
  }

  showLeaderboardModal() {
    const currentTabKey = this.getLeaderboardKey();
    document.querySelectorAll('#lb-segmented-tabs .segment-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === currentTabKey);
    });
    this.renderLeaderboardList(currentTabKey);
    this.openModal(document.getElementById('modal-leaderboard'));
  }

  renderLeaderboardList(key) {
    const list = this.getLeaderboard(key);
    const container = document.getElementById('leaderboard-items');
    if (!container) return;

    const frag = document.createDocumentFragment();
    if (list.length === 0) {
      const emptyEl = document.createElement('div');
      emptyEl.className = 'empty-state';
      emptyEl.textContent = this.t('no_scores_yet');
      frag.appendChild(emptyEl);
      container.replaceChildren(frag);
      return;
    }

    list.forEach((item, index) => {
      const row = document.createElement('div');
      row.className = 'leaderboard-item';

      const rankEl = document.createElement('div');
      const rankClass =
        index === 0 ? 'top-1' : index === 1 ? 'top-2' : index === 2 ? 'top-3' : '';
      rankEl.className = rankClass ? `leaderboard-rank ${rankClass}` : 'leaderboard-rank';
      rankEl.textContent =
        index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : `${index + 1}`;

      const detailsEl = document.createElement('div');
      detailsEl.className = 'leaderboard-details';

      const scoreEl = document.createElement('div');
      scoreEl.className = 'leaderboard-score';
      scoreEl.textContent = this.formatNumber(item.score);

      const metaEl = document.createElement('div');
      metaEl.className = 'leaderboard-meta';

      const comboSpan = document.createElement('span');
      comboSpan.textContent = `${this.t('combo')}: x${this.formatNumber(item.maxCombo)}`;
      const linesSpan = document.createElement('span');
      linesSpan.textContent = `${this.t('lines_cleared')}: ${this.formatNumber(item.lines)}`;
      const dateSpan = document.createElement('span');
      dateSpan.textContent = this.formatDate(item);

      metaEl.append(comboSpan, linesSpan, dateSpan);
      detailsEl.append(scoreEl, metaEl);
      row.append(rankEl, detailsEl);
      frag.appendChild(row);
    });

    container.replaceChildren(frag);
  }

  /* ----------------------------------------------------------------------
     Settings Modal & Staging
     ---------------------------------------------------------------------- */
  showSettingsModal() {
    this.stagedSettings = {
      gridSize: this.gridSize,
      mode: this.mode,
      slotCount: this.slotCount,
      theme: this.theme,
      sound: sound.enabled,
      vibrate: haptics.enabled,
      palette: this.activePalette,
      customColors: { ...this.customColors },
      lang: this.currentLang,
    };
    this.initialSettingsSnapshot = {
      ...this.stagedSettings,
      customColors: { ...this.stagedSettings.customColors },
    };

    this.renderSettingsDialog();
    this.updateSettingsDirtyState();
    this.openModal(document.getElementById('modal-settings'));
  }

  renderSettingsDialog() {
    const staged = this.stagedSettings || {
      gridSize: this.gridSize,
      mode: this.mode,
      slotCount: this.slotCount,
      theme: this.theme,
      sound: sound.enabled,
      vibrate: haptics.enabled,
      palette: this.activePalette,
      customColors: this.customColors,
      lang: this.currentLang,
    };

    const seg8 = document.getElementById('seg-grid-8');
    const seg10 = document.getElementById('seg-grid-10');
    const seg12 = document.getElementById('seg-grid-12');
    if (seg8) seg8.classList.toggle('active', staged.gridSize === 8);
    if (seg10) seg10.classList.toggle('active', staged.gridSize === 10);
    if (seg12) seg12.classList.toggle('active', staged.gridSize === 12);

    const segEasy = document.getElementById('seg-mode-easy');
    const segHard = document.getElementById('seg-mode-hard');
    if (segEasy) segEasy.classList.toggle('active', staged.mode === 'easy');
    if (segHard) segHard.classList.toggle('active', staged.mode === 'hard');

    const segSlots3 = document.getElementById('seg-slots-3');
    const segSlots4 = document.getElementById('seg-slots-4');
    if (segSlots3) segSlots3.classList.toggle('active', staged.slotCount === 3);
    if (segSlots4) segSlots4.classList.toggle('active', staged.slotCount === 4);

    const segThemeLight = document.getElementById('seg-theme-light');
    const segThemeDark = document.getElementById('seg-theme-dark');
    if (segThemeLight) segThemeLight.classList.toggle('active', staged.theme === 'light');
    if (segThemeDark) segThemeDark.classList.toggle('active', staged.theme === 'dark');

    const switchSound = document.getElementById('switch-sound');
    if (switchSound) switchSound.checked = staged.sound;

    const switchVibrate = document.getElementById('switch-vibrate');
    if (switchVibrate) switchVibrate.checked = staged.vibrate;

    document.querySelectorAll('.palette-card').forEach((card) => {
      const isSelected = card.dataset.palette === staged.palette;
      card.classList.toggle('active', isSelected);
      card.setAttribute('aria-pressed', String(isSelected));
    });

    for (const cat of PALETTE_COLOR_KEYS) {
      const picker = document.getElementById(`picker-${cat}`);
      if (picker && staged.customColors && staged.customColors[cat]) {
        picker.value = staged.customColors[cat];
      }
    }

    const langSelect = document.getElementById('setting-lang-select');
    if (langSelect) {
      langSelect.value = staged.lang;
    }
  }

  stageGridSize(size) {
    if (!this.stagedSettings) return;
    this.stagedSettings.gridSize = size;
    const seg8 = document.getElementById('seg-grid-8');
    const seg10 = document.getElementById('seg-grid-10');
    const seg12 = document.getElementById('seg-grid-12');
    if (seg8) seg8.classList.toggle('active', size === 8);
    if (seg10) seg10.classList.toggle('active', size === 10);
    if (seg12) seg12.classList.toggle('active', size === 12);
    this.updateSettingsDirtyState();
  }

  stageMode(mode) {
    if (!this.stagedSettings) return;
    this.stagedSettings.mode = mode;
    this.stagedSettings.slotCount = mode === 'easy' ? 4 : 3;
    const segEasy = document.getElementById('seg-mode-easy');
    const segHard = document.getElementById('seg-mode-hard');
    if (segEasy) segEasy.classList.toggle('active', mode === 'easy');
    if (segHard) segHard.classList.toggle('active', mode === 'hard');

    const segSlots3 = document.getElementById('seg-slots-3');
    const segSlots4 = document.getElementById('seg-slots-4');
    if (segSlots3) segSlots3.classList.toggle('active', this.stagedSettings.slotCount === 3);
    if (segSlots4) segSlots4.classList.toggle('active', this.stagedSettings.slotCount === 4);
    this.updateSettingsDirtyState();
  }

  stageSlots(count) {
    if (!this.stagedSettings) return;
    this.stagedSettings.slotCount = count;
    const segSlots3 = document.getElementById('seg-slots-3');
    const segSlots4 = document.getElementById('seg-slots-4');
    if (segSlots3) segSlots3.classList.toggle('active', count === 3);
    if (segSlots4) segSlots4.classList.toggle('active', count === 4);
    this.updateSettingsDirtyState();
  }

  checkSettingsDirty() {
    if (!this.stagedSettings || !this.initialSettingsSnapshot) return false;
    const s = this.stagedSettings;
    const init = this.initialSettingsSnapshot;
    if (s.gridSize !== init.gridSize) return true;
    if (s.mode !== init.mode) return true;
    if (s.slotCount !== init.slotCount) return true;
    if (s.theme !== init.theme) return true;
    if (s.sound !== init.sound) return true;
    if (s.vibrate !== init.vibrate) return true;
    if (s.palette !== init.palette) return true;
    if (s.lang !== init.lang) return true;
    if (s.customColors && init.customColors) {
      for (const cat of PALETTE_COLOR_KEYS) {
        if (s.customColors[cat] !== init.customColors[cat]) return true;
      }
    }
    return false;
  }

  updateSettingsDirtyState() {
    if (!this.settingsTopActionsEl) return;
    this.settingsTopActionsEl.hidden = !this.checkSettingsDirty();
  }

  cancelSettings() {
    if (this.initialSettingsSnapshot) {
      this.theme = this.initialSettingsSnapshot.theme;
      this.applyTheme(this.theme);
      sound.enabled = this.initialSettingsSnapshot.sound;
      haptics.enabled = this.initialSettingsSnapshot.vibrate;
      this.syncAudioHapticsUI();
      this.activePalette = this.initialSettingsSnapshot.palette;
      this.customColors = { ...this.initialSettingsSnapshot.customColors };
      this.applyPalette(this.activePalette);
      if (this.currentLang !== this.initialSettingsSnapshot.lang) {
        this.setLanguage(this.initialSettingsSnapshot.lang, false);
      }
    }
    this.stagedSettings = null;
    this.initialSettingsSnapshot = null;
    this.updateSettingsDirtyState();
    this.hideModals();
  }

  saveAndApplySettings() {
    if (!this.stagedSettings) {
      this.updateSettingsDirtyState();
      this.hideModals();
      return;
    }

    this.theme = this.stagedSettings.theme;
    this.applyTheme(this.theme);

    sound.enabled = this.stagedSettings.sound;
    haptics.enabled = this.stagedSettings.vibrate;
    this.syncAudioHapticsUI();

    this.activePalette = this.stagedSettings.palette;
    this.customColors = { ...this.stagedSettings.customColors };
    this.applyPalette(this.activePalette);

    // Persist active language only on Save
    this.setLanguage(this.stagedSettings.lang, true);

    const rulesChanged =
      this.stagedSettings.gridSize !== this.gridSize ||
      this.stagedSettings.mode !== this.mode ||
      this.stagedSettings.slotCount !== this.slotCount;

    if (!rulesChanged) {
      this.saveStorage();
      this.stagedSettings = null;
      this.initialSettingsSnapshot = null;
      this.updateSettingsDirtyState();
      this.hideModals();
      return;
    }

    const isBoardEmpty = this.board.every((row) => row.every((cell) => cell === 0));
    const isUnplayed = (this.score === 0 && isBoardEmpty) || this.isGameOver;

    const applyRules = () => {
      this.gridSize = this.stagedSettings.gridSize;
      this.mode = this.stagedSettings.mode;
      this.slotCount = this.stagedSettings.slotCount;
      this.clearSavedGameState();
      this.resetGame(true);
      this.saveStorage();
      this.stagedSettings = null;
      this.initialSettingsSnapshot = null;
      this.updateSettingsDirtyState();
      this.hideModals();
    };

    if (isUnplayed) {
      applyRules();
    } else {
      document.getElementById('confirm-title').textContent =
        this.t('confirm_restart_title');
      document.getElementById('confirm-message').textContent =
        this.t('apply_restart_warning');
      this.pendingConfirmAction = applyRules;
      this.pendingConfirmCancel = () => {
        if (this.stagedSettings) {
          this.stagedSettings.gridSize = this.gridSize;
          this.stagedSettings.mode = this.mode;
          this.stagedSettings.slotCount = this.slotCount;
        }
        this.saveStorage();
        this.stagedSettings = null;
        this.initialSettingsSnapshot = null;
        this.updateSettingsDirtyState();
      };
      this.openModal(document.getElementById('modal-confirm'));
    }
  }

  updateGridSizeSetting() {
    const seg8 = document.getElementById('seg-grid-8');
    const seg10 = document.getElementById('seg-grid-10');
    const seg12 = document.getElementById('seg-grid-12');
    if (seg8) seg8.classList.toggle('active', this.gridSize === 8);
    if (seg10) seg10.classList.toggle('active', this.gridSize === 10);
    if (seg12) seg12.classList.toggle('active', this.gridSize === 12);
  }

  /* ----------------------------------------------------------------------
     Accessible Modals (inert, focus trap, Escape, backdrop dismissal)
     ---------------------------------------------------------------------- */
  getFocusableElements(container) {
    if (!container) return [];
    const selector =
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';
    return Array.from(container.querySelectorAll(selector)).filter((el) => {
      if (el.hidden || el.closest('[hidden]')) return false;
      const style = window.getComputedStyle(el);
      return style.display !== 'none' && style.visibility !== 'hidden';
    });
  }

  openModal(modalEl) {
    if (!modalEl) return;
    this.clearKeyboardSelection();

    if (!this.activeModalEl && document.activeElement instanceof HTMLElement) {
      this.previousFocusEl = document.activeElement;
    }

    if (this.appContainerEl) {
      this.appContainerEl.inert = true;
    }

    document.querySelectorAll('.modal-backdrop').forEach((m) => {
      if (m !== modalEl) {
        m.inert = true;
      }
    });

    modalEl.inert = false;
    modalEl.classList.add('open');
    this.activeModalEl = modalEl;

    const dialog = modalEl.querySelector('.m3-dialog') || modalEl;
    const focusables = this.getFocusableElements(dialog);
    const target = focusables[0] || dialog;
    requestAnimationFrame(() => {
      if (this.activeModalEl === modalEl && target && typeof target.focus === 'function') {
        target.focus();
      }
    });
  }

  dismissActiveModal() {
    if (!this.activeModalEl) return;
    const modalId = this.activeModalEl.id;
    if (modalId === 'modal-settings') {
      this.cancelSettings();
    } else if (modalId === 'modal-confirm') {
      const cancelCb = this.pendingConfirmCancel;
      this.pendingConfirmCancel = null;
      if (cancelCb) cancelCb();
      this.hideModals();
    } else if (modalId === 'modal-gameover') {
      this.viewBoardAfterGameOver();
    } else {
      this.hideModals();
    }
  }

  trapFocusInModal(e) {
    if (!this.activeModalEl) return;
    const dialog = this.activeModalEl.querySelector('.m3-dialog') || this.activeModalEl;
    const focusables = this.getFocusableElements(dialog);
    if (focusables.length === 0) {
      e.preventDefault();
      dialog.focus();
      return;
    }
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey) {
      if (document.activeElement === first || !dialog.contains(document.activeElement)) {
        e.preventDefault();
        last.focus();
      }
    } else if (document.activeElement === last || !dialog.contains(document.activeElement)) {
      e.preventDefault();
      first.focus();
    }
  }

  hideModals() {
    document.querySelectorAll('.modal-backdrop').forEach((m) => {
      m.classList.remove('open');
      m.inert = true;
    });
    if (this.appContainerEl) {
      this.appContainerEl.inert = false;
    }
    this.activeModalEl = null;
    this.pendingConfirmAction = null;
    this.pendingConfirmCancel = null;

    if (window.history.state && window.history.state.layaGameOver) {
      try {
        window.history.replaceState(null, '', window.location.href);
      } catch {
        // Ignore history API restrictions
      }
    }

    if (this.isGameOver) {
      if (this.trayEl) this.trayEl.hidden = true;
      if (this.gameoverBannerEl) this.gameoverBannerEl.hidden = false;
    }

    const restoreEl = this.previousFocusEl;
    this.previousFocusEl = null;
    if (restoreEl && restoreEl.isConnected && typeof restoreEl.focus === 'function') {
      restoreEl.focus();
    }
  }

  promptRestart(title, message) {
    document.getElementById('confirm-title').textContent = title;
    document.getElementById('confirm-message').textContent = message;
    this.pendingConfirmCancel = null;
    this.pendingConfirmAction = () => {
      this.clearSavedGameState();
      this.resetGame(true);
    };
    this.openModal(document.getElementById('modal-confirm'));
  }

  /* ----------------------------------------------------------------------
     Keyboard Board Play (1-4 select slot, Arrows move, Enter/Space place, Esc cancel)
     ---------------------------------------------------------------------- */
  clearKeyboardSelection() {
    this.kbdSelectedSlot = null;
    if (this.trayEl) {
      Array.from(this.trayEl.children).forEach((slot) => {
        slot.classList.remove('kbd-selected');
      });
    }
    this.clearPreviews();
  }

  selectKeyboardSlot(slotIdx) {
    if (slotIdx < 0 || slotIdx >= this.slotCount || !this.tray[slotIdx]) return;
    const piece = this.tray[slotIdx];
    this.kbdSelectedSlot = slotIdx;

    if (this.trayEl) {
      Array.from(this.trayEl.children).forEach((slot, idx) => {
        slot.classList.toggle('kbd-selected', idx === slotIdx);
      });
    }

    const pRows = piece.matrix.length;
    const pCols = piece.matrix[0].length;
    let startRow = Math.floor((this.gridSize - pRows) / 2);
    let startCol = Math.floor((this.gridSize - pCols) / 2);

    if (!canPlacePiece(this.board, piece.matrix, startRow, startCol)) {
      outer: for (let r = 0; r <= this.gridSize - pRows; r++) {
        for (let c = 0; c <= this.gridSize - pCols; c++) {
          if (canPlacePiece(this.board, piece.matrix, r, c)) {
            startRow = r;
            startCol = c;
            break outer;
          }
        }
      }
    }

    this.kbdCursorRow = Math.max(0, Math.min(this.gridSize - pRows, startRow));
    this.kbdCursorCol = Math.max(0, Math.min(this.gridSize - pCols, startCol));
    this.renderKeyboardPreview();
    sound.pickup();
  }

  renderKeyboardPreview() {
    this.clearPreviews();
    if (this.kbdSelectedSlot === null) return;
    const piece = this.tray[this.kbdSelectedSlot];
    if (!piece || !this.boardEl) return;

    const rows = piece.matrix.length;
    const cols = piece.matrix[0].length;
    const cells = this.boardEl.children;
    const pieceColor = this.getPieceColor(piece);
    const dirtySet = new Set();

    if (canPlacePiece(this.board, piece.matrix, this.kbdCursorRow, this.kbdCursorCol)) {
      for (let pr = 0; pr < rows; pr++) {
        for (let pc = 0; pc < cols; pc++) {
          if (piece.matrix[pr][pc] === 1) {
            const idx = (this.kbdCursorRow + pr) * this.gridSize + (this.kbdCursorCol + pc);
            const cell = cells[idx];
            if (cell) {
              cell.classList.add('ghost');
              cell.style.color = pieceColor;
              cell.style.backgroundColor = pieceColor;
              dirtySet.add(idx);
            }
          }
        }
      }

      const { fullRows, fullCols } = findPreviewLines(
        this.board,
        piece.matrix,
        this.kbdCursorRow,
        this.kbdCursorCol
      );

      for (let i = 0; i < fullRows.length; i++) {
        const r = fullRows[i];
        const rowOffset = r * this.gridSize;
        for (let c = 0; c < this.gridSize; c++) {
          const idx = rowOffset + c;
          const cell = cells[idx];
          if (cell) {
            cell.classList.add('line-preview');
            dirtySet.add(idx);
          }
        }
      }

      for (let i = 0; i < fullCols.length; i++) {
        const c = fullCols[i];
        for (let r = 0; r < this.gridSize; r++) {
          const idx = r * this.gridSize + c;
          const cell = cells[idx];
          if (cell) {
            cell.classList.add('line-preview');
            dirtySet.add(idx);
          }
        }
      }
    } else {
      for (let pr = 0; pr < rows; pr++) {
        for (let pc = 0; pc < cols; pc++) {
          if (piece.matrix[pr][pc] === 1) {
            const r = this.kbdCursorRow + pr;
            const c = this.kbdCursorCol + pc;
            if (r >= 0 && r < this.gridSize && c >= 0 && c < this.gridSize) {
              const idx = r * this.gridSize + c;
              const cell = cells[idx];
              if (cell) {
                cell.classList.add('kbd-cursor');
                dirtySet.add(idx);
              }
            }
          }
        }
      }
    }

    this.activePreviewIndices = Array.from(dirtySet);
  }

  handleKeyDown(e) {
    if (this.activeModalEl) {
      if (e.key === 'Escape') {
        e.preventDefault();
        this.dismissActiveModal();
      } else if (e.key === 'Tab') {
        this.trapFocusInModal(e);
      }
      return;
    }

    if (this.isGameOver || this.isDragging) return;

    const tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : '';
    if (tag === 'input' || tag === 'select' || tag === 'textarea') return;
    if (e.target && e.target.closest && e.target.closest('button, a, summary')) return;

    if (e.key >= '1' && e.key <= '4' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const slotIdx = parseInt(e.key, 10) - 1;
      if (slotIdx < this.slotCount && this.tray[slotIdx]) {
        e.preventDefault();
        this.selectKeyboardSlot(slotIdx);
      }
      return;
    }

    if (this.kbdSelectedSlot === null) return;

    const piece = this.tray[this.kbdSelectedSlot];
    if (!piece) {
      this.clearKeyboardSelection();
      return;
    }

    const maxRow = this.gridSize - piece.matrix.length;
    const maxCol = this.gridSize - piece.matrix[0].length;

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      this.kbdCursorRow = Math.max(0, this.kbdCursorRow - 1);
      this.renderKeyboardPreview();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      this.kbdCursorRow = Math.min(maxRow, this.kbdCursorRow + 1);
      this.renderKeyboardPreview();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      this.kbdCursorCol = Math.max(0, this.kbdCursorCol - 1);
      this.renderKeyboardPreview();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      this.kbdCursorCol = Math.min(maxCol, this.kbdCursorCol + 1);
      this.renderKeyboardPreview();
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (canPlacePiece(this.board, piece.matrix, this.kbdCursorRow, this.kbdCursorCol)) {
        const slotIdx = this.kbdSelectedSlot;
        const row = this.kbdCursorRow;
        const col = this.kbdCursorCol;
        this.clearKeyboardSelection();
        this.placePiece(piece, row, col, slotIdx, this.measureBoardGeometry());
      } else {
        sound.snapInvalid();
        haptics.invalid();
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      this.clearKeyboardSelection();
    }
  }

  handleGridSettingChange(size) {
    if (this.gridSize === size) return;
    const isBoardEmpty = this.board.every((row) => row.every((cell) => cell === 0));
    const isUnplayed = (this.score === 0 && isBoardEmpty) || this.isGameOver;
    const doChange = () => {
      this.clearSavedGameState();
      this.gridSize = size;
      this.updateGridSizeSetting();
      this.resetGame(true);
      this.saveStorage();
    };

    if (isUnplayed) {
      doChange();
    } else {
      this.promptRestart(this.t('change_grid_title'), this.t('change_grid_msg'));
      this.pendingConfirmAction = doChange;
    }
  }

  handleModeSettingChange(mode) {
    if (this.mode === mode) return;
    const isBoardEmpty = this.board.every((row) => row.every((cell) => cell === 0));
    const isUnplayed = (this.score === 0 && isBoardEmpty) || this.isGameOver;
    const doChange = () => {
      this.clearSavedGameState();
      this.mode = mode;
      this.slotCount = mode === 'easy' ? 4 : 3;
      this.resetGame(true);
      this.saveStorage();
    };

    if (isUnplayed) {
      doChange();
    } else {
      this.promptRestart(this.t('change_mode_title'), this.t('change_mode_msg'));
      this.pendingConfirmAction = doChange;
    }
  }

  showUpdateNotification(registration) {
    if (document.getElementById('app-update-banner')) return;
    const banner = document.createElement('div');
    banner.id = 'app-update-banner';
    banner.className = 'app-update-pill';
    banner.setAttribute('role', 'alert');

    const label = document.createElement('span');
    label.textContent = `🚀 ${this.t('update_available') || 'New version available!'}`;

    const btn = document.createElement('button');
    btn.className = 'update-action-btn';
    btn.id = 'btn-apply-update';
    btn.textContent = this.t('refresh') || 'Update';
    btn.addEventListener('click', () => {
      btn.disabled = true;
      if (registration && registration.waiting) {
        registration.waiting.postMessage({ type: 'SKIP_WAITING' });
      } else {
        window.location.reload();
      }
    });

    banner.append(label, btn);
    document.body.appendChild(banner);
  }
}

// Bootstrap Game on DOMContentLoaded
window.addEventListener('DOMContentLoaded', () => {
  window.game = new BlockGame();

  const isNativeCapacitor = !!(
    window.Capacitor &&
    typeof window.Capacitor.isNativePlatform === 'function' &&
    window.Capacitor.isNativePlatform()
  );

  if (isNativeCapacitor) {
    import('@capacitor/app')
      .then(({ App }) => {
        App.addListener('backButton', () => {
          const game = window.game;
          const settingsModal = document.getElementById('modal-settings');
          if (settingsModal && settingsModal.classList.contains('open')) {
            if (game && typeof game.cancelSettings === 'function') {
              game.cancelSettings();
            }
            return;
          }

          const openModal = document.querySelector('.modal-backdrop.open');
          if (openModal) {
            if (game && typeof game.hideModals === 'function') {
              game.hideModals();
            }
            return;
          }

          App.exitApp();
        });
      })
      .catch(() => {});
  }

  if (
    !isNativeCapacitor &&
    'serviceWorker' in navigator &&
    (window.location.protocol === 'https:' ||
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1')
  ) {
    const hadController = Boolean(navigator.serviceWorker.controller);
    let reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloading) return;
      reloading = true;
      window.location.reload();
    });

    navigator.serviceWorker
      .register('./sw.js')
      .then((registration) => {
        if (registration.waiting && navigator.serviceWorker.controller) {
          if (window.game && window.game.showUpdateNotification) {
            window.game.showUpdateNotification(registration);
          }
        }

        registration.update().catch(() => {});

        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') {
            registration.update().catch(() => {});
          }
        });

        registration.addEventListener('updatefound', () => {
          const newWorker = registration.installing;
          if (newWorker) {
            newWorker.addEventListener('statechange', () => {
              if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                if (window.game && window.game.showUpdateNotification) {
                  window.game.showUpdateNotification(registration);
                }
              }
            });
          }
        });
      })
      .catch(() => {});
  }
});
