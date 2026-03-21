import {
  stringToGrid,
  violatesRules,
  isSolved,
  solveUnique,
  puzzleSolutionGivensMatch,
  isValidCompletedGrid,
} from "./sudoku.js";

const LEVELS_URL = "data/levels.json";
const SETTINGS_KEY = "sudoku-demo-settings-v1";

const DEFAULT_SETTINGS = {
  livesCount: 3,
  livesUnlimited: false,
  autoNotesEnabled: true,
  /** "off" | "single" | "full" */
  clueHighlight: "full",
  clearNotesOnCorrect: true,
  /** "dark" | "light" */
  theme: "dark",
};

function loadSettingsFromStorage() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const o = JSON.parse(raw);
    return { ...DEFAULT_SETTINGS, ...o };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

let cachedSettings = loadSettingsFromStorage();

function getSettings() {
  return cachedSettings;
}

function persistSettings(updates) {
  const next = { ...cachedSettings, ...updates };
  next.livesCount = Math.min(9, Math.max(1, Number(next.livesCount) || 3));
  if (!["off", "single", "full"].includes(next.clueHighlight)) {
    next.clueHighlight = "full";
  }
  if (next.theme !== "light") next.theme = "dark";
  cachedSettings = next;
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(cachedSettings));
  applyThemeFromSettings();
  if (cachedSettings.clueHighlight !== "full") {
    clearGivenHighlight();
  }
  applyGameToolbarFromSettings();
  if (state.playing) {
    updateHud();
    renderBoard();
  }
}

function applyThemeFromSettings() {
  document.documentElement.dataset.theme =
    cachedSettings.theme === "light" ? "light" : "dark";
}

function applyGameToolbarFromSettings() {
  if (!els.btnAutoCandidates) return;
  const on = getSettings().autoNotesEnabled;
  els.btnAutoCandidates.disabled = !on;
  els.btnAutoCandidates.title = on
    ? "Fill candidate notes for all empty cells from the current board"
    : "Auto notes is turned off in Settings";
}

function getEffectiveHighlightGiven() {
  if (getSettings().clueHighlight === "off") return null;
  return state.highlightGiven;
}

const DIFFICULTY_LABELS = {
  easy: "Easy",
  medium: "Medium",
  hard: "Hard",
  expert: "Expert",
  master: "Master",
  extreme: "Extreme",
};

function formatDifficulty(slug) {
  if (!slug) return "";
  const label = DIFFICULTY_LABELS[slug];
  if (label) return label;
  return slug.charAt(0).toUpperCase() + slug.slice(1);
}

const state = {
  levels: null,
  difficulty: "easy",
  levelIndex: 0,
  puzzle: null,
  /** Clue cells from the starting puzzle (never changes); for UI vs player-solved locked cells */
  originalGiven: null,
  grid: null,
  solution: null,
  notes: null,
  invalid: new Set(),
  selected: null,
  lives: 3,
  startedAt: null,
  timerId: null,
  playing: false,
  inputMode: "normal",
  undoStack: [],
  /** Row/column clue emphasis: anchor cell, plus whether all matching locked digits share the dim (expanded). */
  highlightGiven: null,
  /** cellKey -> digits[] pencil marks saved before placing a big number on an empty cell */
  noteBackup: {},
};

const els = {};

/** After Control keydown: allow toggle on Control keyup if no Ctrl+key chord happened. */
let ctrlAloneForNotesToggle = false;

function $(id) {
  return document.getElementById(id);
}

function key(r, c) {
  return `${r},${c}`;
}

function createEmptyNotes() {
  const n = [];
  for (let r = 0; r < 9; r++) {
    n[r] = [];
    for (let c = 0; c < 9; c++) {
      n[r][c] = new Set();
    }
  }
  return n;
}

function cloneNotes(notes) {
  const n = [];
  for (let r = 0; r < 9; r++) {
    n[r] = [];
    for (let c = 0; c < 9; c++) {
      n[r][c] = new Set(notes[r][c]);
    }
  }
  return n;
}

function cloneNoteBackup() {
  const nb = {};
  for (const [kk, arr] of Object.entries(state.noteBackup)) {
    nb[kk] = arr.slice();
  }
  return nb;
}

function snapshot() {
  return {
    grid: state.grid.map((row) => row.slice()),
    invalid: Array.from(state.invalid),
    notes: cloneNotes(state.notes),
    noteBackup: cloneNoteBackup(),
  };
}

function restore(snap) {
  state.grid = snap.grid.map((row) => row.slice());
  state.invalid = new Set(snap.invalid);
  state.notes = cloneNotes(snap.notes);
  state.noteBackup = {};
  if (snap.noteBackup) {
    for (const [kk, arr] of Object.entries(snap.noteBackup)) {
      state.noteBackup[kk] = arr.slice();
    }
  }
}

function pushUndo() {
  state.undoStack.push(snapshot());
}

/** Non-empty and matches the puzzle solution for this cell. */
function isCorrectCell(r, c) {
  const v = state.grid[r][c];
  return v !== 0 && v === state.solution[r][c];
}

/** Renders/behaves like a prefilled clue: correct digit, not red-invalid, not editable. */
function isLockedClueCell(r, c) {
  if (!isCorrectCell(r, c)) return false;
  return !state.invalid.has(key(r, c));
}

/** Wrong for this puzzle: Sudoku conflict or not the unique solution digit. */
function placementIsInvalid(r, c, num) {
  if (violatesRules(state.grid, r, c, num)) return true;
  if (num !== state.solution[r][c]) return true;
  return false;
}

/** Clear red invalid cells in the same row, column, or box that hold `num` (not the target cell). */
function clearInvalidSameDigitInUnits(r, c, num) {
  const toClear = new Set();
  const consider = (rr, cc) => {
    if (rr === r && cc === c) return;
    if (isCorrectCell(rr, cc)) return;
    const kk = key(rr, cc);
    if (!state.invalid.has(kk)) return;
    if (state.grid[rr][cc] !== num) return;
    toClear.add(kk);
  };
  for (let cc = 0; cc < 9; cc++) consider(r, cc);
  for (let rr = 0; rr < 9; rr++) consider(rr, c);
  const br = Math.floor(r / 3) * 3;
  const bc = Math.floor(c / 3) * 3;
  for (let rr = br; rr < br + 3; rr++) {
    for (let cc = bc; cc < bc + 3; cc++) {
      consider(rr, cc);
    }
  }
  for (const kk of toClear) {
    const [rr, cc] = kk.split(",").map(Number);
    state.grid[rr][cc] = 0;
    state.invalid.delete(kk);
    const saved = state.noteBackup[kk];
    if (saved && saved.length > 0) {
      const restored = new Set(saved);
      restored.delete(num);
      state.notes[rr][cc] = restored;
      delete state.noteBackup[kk];
    } else {
      state.notes[rr][cc].clear();
      delete state.noteBackup[kk];
    }
  }
}

/** After a correct big-number placement, remove pencil mark `d` from every empty cell in the same row, column, and 3×3 box (excluding the placed cell). */
function removePencilDigitFromUnits(r, c, d) {
  for (let cc = 0; cc < 9; cc++) {
    if (cc === c) continue;
    if (state.grid[r][cc] === 0) state.notes[r][cc].delete(d);
  }
  for (let rr = 0; rr < 9; rr++) {
    if (rr === r) continue;
    if (state.grid[rr][c] === 0) state.notes[rr][c].delete(d);
  }
  const br = Math.floor(r / 3) * 3;
  const bc = Math.floor(c / 3) * 3;
  for (let rr = br; rr < br + 3; rr++) {
    for (let cc = bc; cc < bc + 3; cc++) {
      if (rr === r && cc === c) continue;
      if (state.grid[rr][cc] === 0) state.notes[rr][cc].delete(d);
    }
  }
}

function formatTime(ms) {
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

function stopTimer() {
  if (state.timerId) {
    clearInterval(state.timerId);
    state.timerId = null;
  }
}

function startTimer() {
  stopTimer();
  state.startedAt = Date.now();
  els.time.textContent = "00:00";
  state.timerId = setInterval(() => {
    const elapsed = Date.now() - state.startedAt;
    els.time.textContent = formatTime(elapsed);
  }, 250);
}

function elapsedMs() {
  return state.startedAt ? Date.now() - state.startedAt : 0;
}

function showView(name) {
  els.menu.classList.toggle("hidden", name !== "menu");
  els.game.classList.toggle("hidden", name !== "game");
  if (els.settings) {
    els.settings.classList.toggle("hidden", name !== "settings");
  }
}

function showModal(which) {
  els.modalWin.classList.toggle("hidden", which !== "win");
  els.modalLose.classList.toggle("hidden", which !== "lose");
}

function hideModals() {
  els.modalWin.classList.add("hidden");
  els.modalLose.classList.add("hidden");
  if (els.modalQuit) els.modalQuit.classList.add("hidden");
}

function showQuitModal() {
  if (els.modalQuit) els.modalQuit.classList.remove("hidden");
}

function hideQuitModal() {
  if (els.modalQuit) els.modalQuit.classList.add("hidden");
}

function randomLevelIndex(diff) {
  const list = state.levels[diff];
  return Math.floor(Math.random() * list.length);
}

function updateUndoButton() {
  els.btnUndo.disabled =
    state.undoStack.length === 0 || !state.playing;
}

function updateInputModeButton() {
  const cand = state.inputMode === "candidate";
  els.btnInputMode.setAttribute("aria-pressed", cand ? "true" : "false");
  els.btnInputMode.title = cand
    ? "Pencil notes on — tap to use number entry"
    : "Pencil notes off — tap to enter pencil marks";
}

function clearGivenHighlight() {
  state.highlightGiven = null;
}

function getHighlightDigit() {
  const h = getEffectiveHighlightGiven();
  if (!h) return null;
  const d = state.grid[h.r][h.c];
  return d > 0 ? d : null;
}

/** Dimmed rows/columns: anchor-only in single mode, or union of all locked cells with the emphasis digit when expanded. */
function getEmphasisLineMask() {
  const h = getEffectiveHighlightGiven();
  const d = getHighlightDigit();
  if (h == null || d == null) return { rows: new Set(), cols: new Set() };
  const unionLines =
    h.expanded && getSettings().clueHighlight === "full";
  if (!unionLines) {
    return { rows: new Set([h.r]), cols: new Set([h.c]) };
  }
  const rows = new Set();
  const cols = new Set();
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (isLockedClueCell(r, c) && state.grid[r][c] === d) {
        rows.add(r);
        cols.add(c);
      }
    }
  }
  return { rows, cols };
}

function onGivenClick(r, c) {
  if (!state.playing || !isLockedClueCell(r, c)) return;
  if (getSettings().clueHighlight === "off") return;
  const d = state.grid[r][c];
  const h = state.highlightGiven;
  const fullExpand = getSettings().clueHighlight === "full";

  if (h == null) {
    state.highlightGiven = { r, c, expanded: false };
    renderBoard();
    return;
  }

  const curD = getHighlightDigit();

  if (h.expanded && fullExpand) {
    if (d === curD) {
      state.highlightGiven = null;
    } else {
      state.highlightGiven = { r, c, expanded: false };
    }
    renderBoard();
    return;
  }

  if (d !== curD) {
    state.highlightGiven = { r, c, expanded: false };
    renderBoard();
    return;
  }

  if (r === h.r && c === h.c) {
    if (fullExpand) {
      state.highlightGiven = { r: h.r, c: h.c, expanded: true };
    } else {
      state.highlightGiven = null;
    }
  } else {
    state.highlightGiven = { r, c, expanded: false };
  }
  renderBoard();
}

/** Pencil candidates from the current board only: digit allowed if absent from row, column, and 3×3 box. */
function computeAutoCandidatesForEmptyCells() {
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (state.grid[r][c] !== 0) continue;
      state.notes[r][c].clear();
      for (let d = 1; d <= 9; d++) {
        if (!violatesRules(state.grid, r, c, d)) {
          state.notes[r][c].add(d);
        }
      }
    }
  }
}

function onAutoFillCandidates() {
  if (!state.playing || !getSettings().autoNotesEnabled) return;
  pushUndo();
  computeAutoCandidatesForEmptyCells();
  renderBoard();
  updateUndoButton();
}

function updateKeypadHint() {
  if (state.inputMode === "candidate") {
    els.keypadHint.textContent =
      "Notes mode: select a digit, then tap a cell to toggle a pencil mark. Switch to Number mode to enter big numbers.";
  } else {
    els.keypadHint.textContent =
      "Select a number, then tap a cell. Press the same number again to deselect. Tap a red cell with nothing selected to clear it.";
  }
}

function pickPuzzle(diff, index) {
  const entry = state.levels[diff][index];
  const str = entry.puzzle;
  state.puzzle = str;
  const base = stringToGrid(str);
  state.originalGiven = base.map((row) => row.map((n) => n !== 0));
  state.grid = stringToGrid(str);
  let solGrid;
  if (
    entry.solution &&
    entry.solution.length === 81 &&
    puzzleSolutionGivensMatch(base, stringToGrid(entry.solution))
  ) {
    solGrid = stringToGrid(entry.solution);
    if (!isValidCompletedGrid(solGrid)) {
      solGrid = solveUnique(base);
    }
  } else {
    solGrid = solveUnique(base);
  }
  state.solution = solGrid;
  state.notes = createEmptyNotes();
  state.noteBackup = {};
  state.invalid.clear();
  state.selected = null;
  const st = getSettings();
  state.lives = st.livesUnlimited ? 999 : st.livesCount;
  state.inputMode = "normal";
  state.undoStack = [];
  state.highlightGiven = null;
  state.playing = true;
  const total = state.levels[diff].length;
  els.levelLine.textContent = `${formatDifficulty(diff)} · Level ${index + 1} of ${total}`;
  updateHud();
  updateKeypadSelection();
  updateInputModeButton();
  updateKeypadHint();
  updateUndoButton();
  applyGameToolbarFromSettings();
  renderBoard();
}

function updateHud() {
  els.hudDifficulty.textContent = formatDifficulty(state.difficulty);
  els.lives.textContent = getSettings().livesUnlimited
    ? "∞"
    : String(state.lives);
}

function updateKeypadSelection() {
  const n = state.selected;
  els.keypad.querySelectorAll(".keypad-btn").forEach((btn) => {
    const d = parseInt(btn.dataset.digit, 10);
    btn.classList.toggle("selected", n === d && !btn.disabled);
    btn.setAttribute("aria-pressed", n === d && !btn.disabled ? "true" : "false");
  });
}

function countCorrectPlacementsForDigit(d) {
  if (!state.grid) return 0;
  let count = 0;
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (state.grid[r][c] === d && isCorrectCell(r, c)) count++;
    }
  }
  return count;
}

function isDigitFullyPlaced(d) {
  return countCorrectPlacementsForDigit(d) >= 9;
}

function updateKeypadCompleteState() {
  if (!els.keypad || !state.grid) return;
  if (state.selected != null && isDigitFullyPlaced(state.selected)) {
    state.selected = null;
  }
  els.keypad.querySelectorAll(".keypad-btn").forEach((btn) => {
    const d = parseInt(btn.dataset.digit, 10);
    const done = isDigitFullyPlaced(d);
    btn.disabled = done;
    btn.setAttribute("aria-label", done ? `Digit ${d}, all nine placed` : `Select digit ${d}`);
    if (done) {
      btn.classList.remove("selected");
      btn.setAttribute("aria-pressed", "false");
    }
  });
  updateKeypadSelection();
}

function createCellInner() {
  const frag = document.createDocumentFragment();
  const val = document.createElement("span");
  val.className = "cell__value";
  const notes = document.createElement("div");
  notes.className = "cell__notes";
  for (let d = 1; d <= 9; d++) {
    const slot = document.createElement("span");
    slot.className = "cell__note";
    slot.dataset.digit = String(d);
    notes.appendChild(slot);
  }
  frag.appendChild(val);
  frag.appendChild(notes);
  return frag;
}

function fillPlayableCell(cell, r, c) {
  const val = cell.querySelector(".cell__value");
  const notesEl = cell.querySelector(".cell__notes");
  const v = state.grid[r][c];
  const emphasisDigit = getHighlightDigit();

  if (val) {
    val.textContent = v ? String(v) : "";
    val.classList.toggle(
      "cell__value--dimmed",
      emphasisDigit != null && v !== 0 && v !== emphasisDigit
    );
  }

  if (!notesEl) return;

  const showNotes = v === 0;
  notesEl.hidden = !showNotes;
  if (showNotes) {
    const set = state.notes[r][c];
    notesEl.querySelectorAll(".cell__note").forEach((el) => {
      const d = parseInt(el.dataset.digit, 10);
      const on = set.has(d);
      el.textContent = on ? String(d) : "";
      el.classList.toggle("is-on", on);
      el.classList.toggle(
        "cell__note--dimmed",
        emphasisDigit != null && on && d !== emphasisDigit
      );
      el.classList.toggle(
        "cell__note--highlight-match",
        emphasisDigit != null && on && d === emphasisDigit
      );
    });
  }
}

function renderBoard() {
  els.board.innerHTML = "";
  const frag = document.createDocumentFragment();
  const hg = getEffectiveHighlightGiven();
  const emphasisDigit = getHighlightDigit();
  const lineMask = hg ? getEmphasisLineMask() : { rows: new Set(), cols: new Set() };
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      const cell = document.createElement("button");
      cell.type = "button";
      cell.className = "cell";
      cell.dataset.row = String(r);
      cell.dataset.col = String(c);
      if (c % 3 === 2 && c !== 8) cell.classList.add("thick-r");
      if (r % 3 === 2 && r !== 8) cell.classList.add("thick-b");
      const v = state.grid[r][c];
      const lockedClue = isLockedClueCell(r, c);
      if (hg && (lineMask.rows.has(r) || lineMask.cols.has(c))) {
        cell.classList.add("cell--line-dim");
      }
      if (lockedClue) {
        cell.classList.add("given");
        if (!state.originalGiven[r][c]) {
          cell.classList.add("given--player");
        }
        const val = document.createElement("span");
        val.className = "cell__value";
        val.textContent = v ? String(v) : "";
        if (emphasisDigit != null && v !== 0 && v !== emphasisDigit) {
          val.classList.add("cell__value--dimmed");
        }
        cell.appendChild(val);
        if (
          hg &&
          emphasisDigit != null &&
          v === emphasisDigit &&
          ((hg.expanded && getSettings().clueHighlight === "full") ||
            (r === hg.r && c === hg.c))
        ) {
          cell.classList.add("cell--given-selected");
        }
        cell.addEventListener("click", () => onGivenClick(r, c));
      } else {
        if (v !== 0) cell.classList.add("cell--filled");
        cell.appendChild(createCellInner());
        fillPlayableCell(cell, r, c);
        cell.addEventListener("click", () => onCellClick(r, c));
      }
      if (state.invalid.has(key(r, c))) cell.classList.add("invalid");
      frag.appendChild(cell);
    }
  }
  els.board.appendChild(frag);
  updateKeypadCompleteState();
}

function onCellClick(r, c) {
  if (!state.playing || isLockedClueCell(r, c)) return;
  const k = key(r, c);

  if (state.selected == null) {
    if (state.invalid.has(k)) {
      pushUndo();
      state.grid[r][c] = 0;
      state.invalid.delete(k);
      const saved = state.noteBackup[k];
      if (saved && saved.length > 0) {
        state.notes[r][c] = new Set(saved);
        delete state.noteBackup[k];
      } else {
        state.notes[r][c].clear();
        delete state.noteBackup[k];
      }
      renderBoard();
      updateUndoButton();
    }
    return;
  }

  const sel = state.selected;

  if (state.inputMode === "candidate") {
    if (isCorrectCell(r, c)) return;
    if (state.grid[r][c] !== 0) return;
    pushUndo();
    const set = state.notes[r][c];
    if (set.has(sel)) set.delete(sel);
    else set.add(sel);
    renderBoard();
    updateUndoButton();
    return;
  }

  const previous = state.grid[r][c];
  if (state.invalid.has(k) && previous === sel && sel !== 0) {
    return;
  }

  const hDigit = getHighlightDigit();
  if (hDigit != null && sel !== hDigit) {
    clearGivenHighlight();
  }

  pushUndo();
  clearInvalidSameDigitInUnits(r, c, sel);
  if (previous === 0) {
    state.noteBackup[k] = Array.from(state.notes[r][c]);
  }
  state.grid[r][c] = sel;
  state.notes[r][c].clear();

  if (placementIsInvalid(r, c, sel)) {
    state.invalid.add(k);
    if (!getSettings().livesUnlimited) {
      state.lives -= 1;
    }
    updateHud();
    renderBoard();
    updateUndoButton();
    if (!getSettings().livesUnlimited && state.lives <= 0) {
      endGame(false);
    }
    return;
  }

  state.invalid.delete(k);
  delete state.noteBackup[k];
  if (isCorrectCell(r, c) && getSettings().clearNotesOnCorrect) {
    removePencilDigitFromUnits(r, c, sel);
  }
  renderBoard();
  updateUndoButton();

  if (isSolved(state.grid)) {
    endGame(true);
  }
}

function toggleSelect(digit) {
  if (state.grid && isDigitFullyPlaced(digit)) return;
  if (state.selected === digit) state.selected = null;
  else state.selected = digit;
  updateKeypadSelection();
  if (state.playing) renderBoard();
}

function onUndo() {
  if (!state.playing || state.undoStack.length === 0) return;
  const snap = state.undoStack.pop();
  restore(snap);
  updateHud();
  updateKeypadSelection();
  renderBoard();
  updateUndoButton();
}

function onToggleInputMode() {
  if (!state.playing) return;
  state.inputMode = state.inputMode === "normal" ? "candidate" : "normal";
  updateInputModeButton();
  updateKeypadHint();
  renderBoard();
}

function onMenuClick() {
  if (!state.playing) return;
  showQuitModal();
}

function onQuitConfirm() {
  hideQuitModal();
  backToMenu();
}

function onQuitCancel() {
  hideQuitModal();
}

function onKeydown(e) {
  if (els.modalQuit && !els.modalQuit.classList.contains("hidden")) {
    if (e.key === "Escape") {
      e.preventDefault();
      hideQuitModal();
    }
    return;
  }

  if (!state.playing) return;
  const t = e.target;
  if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")) return;

  if (e.code === "ControlLeft" || e.code === "ControlRight") {
    if (!e.repeat) ctrlAloneForNotesToggle = true;
    return;
  }
  if (
    e.ctrlKey &&
    e.code !== "ControlLeft" &&
    e.code !== "ControlRight"
  ) {
    ctrlAloneForNotesToggle = false;
  }

  if (e.key >= "1" && e.key <= "9") {
    const d = parseInt(e.key, 10);
    if (isDigitFullyPlaced(d)) {
      e.preventDefault();
      return;
    }
    e.preventDefault();
    toggleSelect(d);
    return;
  }
  if (e.key === "Escape") {
    state.selected = null;
    updateKeypadSelection();
    if (state.playing) renderBoard();
  }
}

function onKeyup(e) {
  if (els.modalQuit && !els.modalQuit.classList.contains("hidden")) {
    if (e.code === "ControlLeft" || e.code === "ControlRight") {
      ctrlAloneForNotesToggle = false;
    }
    return;
  }

  if (e.code !== "ControlLeft" && e.code !== "ControlRight") return;

  const t = e.target;
  if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")) {
    ctrlAloneForNotesToggle = false;
    return;
  }

  if (
    state.playing &&
    ctrlAloneForNotesToggle &&
    !e.getModifierState("Control")
  ) {
    e.preventDefault();
    onToggleInputMode();
  }
  ctrlAloneForNotesToggle = false;
}

function endGame(won) {
  clearGivenHighlight();
  state.playing = false;
  stopTimer();
  updateUndoButton();
  if (won) {
    const t = formatTime(elapsedMs());
    els.winTime.textContent = t;
    els.winDifficulty.textContent = formatDifficulty(state.difficulty);
    els.winLives.textContent = getSettings().livesUnlimited
      ? "Unlimited"
      : String(state.lives);
    showModal("win");
  } else {
    showModal("lose");
  }
}

function startGame(diff) {
  if (!state.levels || !state.levels[diff]?.length) return;
  state.difficulty = diff;
  state.levelIndex = randomLevelIndex(diff);
  pickPuzzle(diff, state.levelIndex);
  hideModals();
  showView("game");
  startTimer();
}

function backToMenu() {
  clearGivenHighlight();
  stopTimer();
  state.playing = false;
  hideModals();
  showView("menu");
}

async function loadLevels() {
  const res = await fetch(LEVELS_URL);
  if (!res.ok) throw new Error("Failed to load levels");
  state.levels = await res.json();
}

function populateSettingsForm() {
  const s = getSettings();
  $("setting-lives-count").value = String(s.livesCount);
  $("setting-lives-unlimited").checked = s.livesUnlimited;
  $("setting-auto-notes").checked = s.autoNotesEnabled;
  $("setting-clear-notes").checked = s.clearNotesOnCorrect;
  const hl = document.querySelector(
    `input[name="clueHighlight"][value="${s.clueHighlight}"]`
  );
  if (hl) hl.checked = true;
  const th = document.querySelector(`input[name="theme"][value="${s.theme}"]`);
  if (th) th.checked = true;
  syncLivesInputDisabled();
}

function syncLivesInputDisabled() {
  const unl = $("setting-lives-unlimited").checked;
  $("setting-lives-count").disabled = unl;
}

function readSettingsFromForm() {
  const livesCount = parseInt($("setting-lives-count").value, 10);
  const hl = document.querySelector('input[name="clueHighlight"]:checked');
  const th = document.querySelector('input[name="theme"]:checked');
  return {
    livesCount: Number.isFinite(livesCount) ? livesCount : 3,
    livesUnlimited: $("setting-lives-unlimited").checked,
    autoNotesEnabled: $("setting-auto-notes").checked,
    clearNotesOnCorrect: $("setting-clear-notes").checked,
    clueHighlight: hl ? hl.value : "full",
    theme: th && th.value === "light" ? "light" : "dark",
  };
}

function init() {
  applyThemeFromSettings();

  els.menu = $("menu");
  els.game = $("game");
  els.settings = $("settings");
  els.board = $("board");
  els.hudDifficulty = $("hud-difficulty");
  els.time = $("hud-time");
  els.lives = $("hud-lives");
  els.keypad = $("keypad");
  els.keypadHint = $("keypad-hint");
  els.modalWin = $("modal-win");
  els.modalLose = $("modal-lose");
  els.winTime = $("win-time");
  els.winDifficulty = $("win-difficulty");
  els.winLives = $("win-lives");
  els.levelLine = $("level-line");
  els.modalQuit = $("modal-quit");
  els.btnUndo = $("btn-undo");
  els.btnInputMode = $("btn-input-mode");
  els.btnAutoCandidates = $("btn-auto-candidates");
  els.btnMenu = $("btn-menu");

  $("btn-open-settings").addEventListener("click", () => {
    populateSettingsForm();
    showView("settings");
  });
  $("btn-settings-back").addEventListener("click", () => showView("menu"));
  $("setting-lives-unlimited").addEventListener("change", syncLivesInputDisabled);
  $("settings-form").addEventListener("submit", (e) => {
    e.preventDefault();
    persistSettings(readSettingsFromForm());
    showView("menu");
  });

  for (let d = 1; d <= 9; d++) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "keypad-btn";
    btn.dataset.digit = String(d);
    btn.textContent = String(d);
    btn.setAttribute("aria-pressed", "false");
    btn.setAttribute("aria-label", `Select digit ${d}`);
    btn.addEventListener("click", () => toggleSelect(d));
    els.keypad.appendChild(btn);
  }

  els.btnMenu.addEventListener("click", onMenuClick);
  els.btnUndo.addEventListener("click", onUndo);
  els.btnInputMode.addEventListener("click", onToggleInputMode);
  els.btnAutoCandidates.addEventListener("click", onAutoFillCandidates);
  $("btn-quit-confirm").addEventListener("click", onQuitConfirm);
  $("btn-quit-cancel").addEventListener("click", onQuitCancel);

  document.querySelectorAll("[data-difficulty]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const diff = btn.dataset.difficulty;
      startGame(diff);
    });
  });

  $("btn-win-menu").addEventListener("click", backToMenu);
  $("btn-lose-menu").addEventListener("click", backToMenu);

  document.addEventListener("keydown", onKeydown);
  document.addEventListener("keyup", onKeyup);

  loadLevels().catch((err) => {
    console.error(err);
    els.menu.querySelector(".menu-sub").textContent =
      "Could not load puzzles. Serve this folder over HTTP (e.g. npx serve).";
  });

  updateInputModeButton();
  updateKeypadHint();
  applyGameToolbarFromSettings();
}

init();
