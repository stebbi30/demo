import {
  stringToGrid,
  violatesRules,
  isSolved,
  solveUnique,
} from "./sudoku.js";

const LEVELS_URL = "data/levels.json";

const state = {
  levels: null,
  difficulty: "easy",
  levelIndex: 0,
  puzzle: null,
  given: null,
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
};

const els = {};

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

function snapshot() {
  return {
    grid: state.grid.map((row) => row.slice()),
    invalid: Array.from(state.invalid),
    notes: cloneNotes(state.notes),
  };
}

function restore(snap) {
  state.grid = snap.grid.map((row) => row.slice());
  state.invalid = new Set(snap.invalid);
  state.notes = cloneNotes(snap.notes);
}

function pushUndo() {
  state.undoStack.push(snapshot());
}

function isCorrectCell(r, c) {
  if (state.given[r][c]) return true;
  const v = state.grid[r][c];
  return v !== 0 && v === state.solution[r][c];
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
}

function showModal(which) {
  els.modalWin.classList.toggle("hidden", which !== "win");
  els.modalLose.classList.toggle("hidden", which !== "lose");
}

function hideModals() {
  els.modalWin.classList.add("hidden");
  els.modalLose.classList.add("hidden");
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

/**
 * Remove pencil marks for digits that already appear correctly in the same row or column.
 */
function pruneNotesForCorrectDigits() {
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (!isCorrectCell(r, c)) continue;
      const d = state.grid[r][c];
      for (let cc = 0; cc < 9; cc++) {
        if (cc === c) continue;
        if (state.grid[r][cc] === 0) state.notes[r][cc].delete(d);
      }
      for (let rr = 0; rr < 9; rr++) {
        if (rr === r) continue;
        if (state.grid[rr][c] === 0) state.notes[rr][c].delete(d);
      }
    }
  }
}

function computeAutoCandidatesForEmptyCells() {
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (state.given[r][c] || state.grid[r][c] !== 0) continue;
      state.notes[r][c].clear();
      for (let d = 1; d <= 9; d++) {
        if (!violatesRules(state.grid, r, c, d)) state.notes[r][c].add(d);
      }
    }
  }
}

function onAutoFillCandidates() {
  if (!state.playing) return;
  pushUndo();
  computeAutoCandidatesForEmptyCells();
  pruneNotesForCorrectDigits();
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
  state.given = base.map((row) => row.map((n) => n !== 0));
  state.grid = stringToGrid(str);
  state.solution = solveUnique(base);
  state.notes = createEmptyNotes();
  state.invalid.clear();
  state.selected = null;
  state.lives = 3;
  state.inputMode = "normal";
  state.undoStack = [];
  state.playing = true;
  const total = state.levels[diff].length;
  els.levelLine.textContent = `${diff.charAt(0).toUpperCase() + diff.slice(1)} · Level ${index + 1} of ${total}`;
  updateHud();
  updateKeypadSelection();
  updateInputModeButton();
  updateKeypadHint();
  updateUndoButton();
  pruneNotesForCorrectDigits();
  renderBoard();
}

function updateHud() {
  els.hudDifficulty.textContent =
    state.difficulty.charAt(0).toUpperCase() + state.difficulty.slice(1);
  els.lives.textContent = String(state.lives);
}

function updateKeypadSelection() {
  const n = state.selected;
  els.keypad.querySelectorAll(".keypad-btn").forEach((btn) => {
    const d = parseInt(btn.dataset.digit, 10);
    btn.classList.toggle("selected", n === d);
    btn.setAttribute("aria-pressed", n === d ? "true" : "false");
  });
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
  const k = key(r, c);

  if (val) val.textContent = v ? String(v) : "";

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
    });
  }
}

function renderBoard() {
  els.board.innerHTML = "";
  const frag = document.createDocumentFragment();
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      const cell = document.createElement("button");
      cell.type = "button";
      cell.className = "cell";
      cell.dataset.row = String(r);
      cell.dataset.col = String(c);
      if (c % 3 === 2 && c !== 8) cell.classList.add("thick-r");
      if (r % 3 === 2 && r !== 8) cell.classList.add("thick-b");
      const g = state.given[r][c];
      const v = state.grid[r][c];
      if (g) {
        cell.classList.add("given");
        cell.disabled = true;
        const val = document.createElement("span");
        val.className = "cell__value";
        val.textContent = v ? String(v) : "";
        cell.appendChild(val);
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
}

function onCellClick(r, c) {
  if (!state.playing || state.given[r][c]) return;
  const k = key(r, c);

  if (state.selected == null) {
    if (state.invalid.has(k)) {
      pushUndo();
      state.grid[r][c] = 0;
      state.invalid.delete(k);
      state.notes[r][c].clear();
      pruneNotesForCorrectDigits();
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
    pruneNotesForCorrectDigits();
    renderBoard();
    updateUndoButton();
    return;
  }

  const previous = state.grid[r][c];
  if (state.invalid.has(k) && previous === sel && sel !== 0) {
    return;
  }

  pushUndo();
  state.grid[r][c] = sel;
  state.notes[r][c].clear();

  if (violatesRules(state.grid, r, c, sel)) {
    state.invalid.add(k);
    state.lives -= 1;
    updateHud();
    renderBoard();
    updateUndoButton();
    if (state.lives <= 0) {
      endGame(false);
    }
    return;
  }

  state.invalid.delete(k);
  if (isCorrectCell(r, c)) {
    state.notes[r][c].clear();
  }
  pruneNotesForCorrectDigits();
  renderBoard();
  updateUndoButton();

  if (isSolved(state.grid)) {
    endGame(true);
  }
}

function toggleSelect(digit) {
  if (state.selected === digit) state.selected = null;
  else state.selected = digit;
  updateKeypadSelection();
}

function onUndo() {
  if (!state.playing || state.undoStack.length === 0) return;
  const snap = state.undoStack.pop();
  restore(snap);
  updateHud();
  updateKeypadSelection();
  pruneNotesForCorrectDigits();
  renderBoard();
  updateUndoButton();
}

function onToggleInputMode() {
  if (!state.playing) return;
  state.inputMode = state.inputMode === "normal" ? "candidate" : "normal";
  updateInputModeButton();
  updateKeypadHint();
}

function onKeydown(e) {
  if (!state.playing) return;
  const t = e.target;
  if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")) return;

  if (e.key >= "1" && e.key <= "9") {
    e.preventDefault();
    toggleSelect(parseInt(e.key, 10));
    return;
  }
  if (e.key === "Escape") {
    state.selected = null;
    updateKeypadSelection();
  }
}

function endGame(won) {
  state.playing = false;
  stopTimer();
  updateUndoButton();
  if (won) {
    const t = formatTime(elapsedMs());
    els.winTime.textContent = t;
    els.winDifficulty.textContent =
      state.difficulty.charAt(0).toUpperCase() + state.difficulty.slice(1);
    els.winLives.textContent = String(state.lives);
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

function init() {
  els.menu = $("menu");
  els.game = $("game");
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
  els.btnUndo = $("btn-undo");
  els.btnInputMode = $("btn-input-mode");
  els.btnAutoCandidates = $("btn-auto-candidates");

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

  els.btnUndo.addEventListener("click", onUndo);
  els.btnInputMode.addEventListener("click", onToggleInputMode);
  els.btnAutoCandidates.addEventListener("click", onAutoFillCandidates);

  document.querySelectorAll("[data-difficulty]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const diff = btn.dataset.difficulty;
      startGame(diff);
    });
  });

  $("btn-win-menu").addEventListener("click", backToMenu);
  $("btn-lose-menu").addEventListener("click", backToMenu);

  document.addEventListener("keydown", onKeydown);

  loadLevels().catch((err) => {
    console.error(err);
    els.menu.querySelector(".menu-sub").textContent =
      "Could not load puzzles. Serve this folder over HTTP (e.g. npx serve).";
  });

  updateInputModeButton();
  updateKeypadHint();
}

init();
