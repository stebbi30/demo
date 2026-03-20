# Sudoku (web)

Responsive Sudoku with Easy / Medium / Hard puzzles, 3 lives, timer, and JSON level packs.

## Gameplay

- **Lives:** Invalid placements (duplicate in row, column, or 3×3 box) cost one life. Re-tapping the same wrong digit in the same cell does not cost another life.
- **Clear:** With no digit selected on the keypad, tap a red (invalid) cell to clear it.
- **Undo:** Reverts the last change (grid, lives, invalid marks, and pencil notes). You can undo back to the start of the puzzle.
- **Number vs Notes:** Tap the **pencil** button next to the keypad (highlighted when pencil/notes mode is on). In notes mode, toggle pencil marks in empty cells (1–9 in a 3×3 mini-grid). The unique solution is computed when a level loads; pencil marks are hidden on cells that match that solution. Pencil marks that show a digit already placed correctly elsewhere in the same **row or column** are removed automatically.
- **Auto notes:** **Auto notes** fills every empty cell with all digits still allowed by the current board (row/column/box elimination). **Undo** restores the grid and notes but does **not** restore lives you have already lost.
- **Keyboard:** `1`–`9` selects a digit; `Escape` clears the selection.

## Run locally

Browsers block `fetch()` to local JSON when opening `index.html` as a file. Serve the folder over HTTP, for example:

```bash
npx --yes serve .
```

Then open the URL shown in the terminal (usually `http://localhost:3000`).

## Levels

- **File:** `data/levels.json`
- **Shape:** `{ "easy": [...], "medium": [...], "hard": [...] }` — each entry has `id` and `puzzle`.
- **Puzzle string:** 81 characters, rows left-to-right, top-to-bottom. Use `0` for empty cells, digits `1`–`9` for givens.

To regenerate 10 puzzles per difficulty with unique solutions:

```bash
node scripts/generate-levels.mjs
```

This overwrites `data/levels.json`. Edit `clueTargets` in the script to tune difficulty (more clues = easier).

## Git repository

A [`.gitignore`](.gitignore) is included. If Git is not installed yet, get it from [git-scm.com](https://git-scm.com/download/win) (or `winget install Git.Git` on Windows).

From the project folder, create the repo and make the first commit:

```bash
cd c:\cursor\demo
git init
git add -A
git commit -m "Initial commit: Sudoku web game"
```

To put it on GitHub: create an empty repository there, then:

```bash
git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPO.git
git branch -M main
git push -u origin main
```
