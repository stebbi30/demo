# Sudoku (web)

Responsive Sudoku with six difficulties (Easy through Extreme), 3 lives, timer, and JSON level packs.

## Settings

Open **Settings** from the main menu. Choices are stored in the browser as **`localStorage`** under the key `sudoku-demo-settings-v1` (no account or server).

- **Lives:** Pick 1–9 lives per new game, or **Unlimited** (wrong moves never reduce lives or trigger game over from lives).
- **Auto notes:** Turn the in-game **Auto notes** button on or off.
- **Clue highlight:** **Off**; **Single** (one row/column on the tapped clue; tap the same clue again to clear); or **Full** (second tap expands to all matching locked digits; tap any of them to clear).
- **Correct placement:** Optionally skip removing pencil marks in the shared row/column/box when you enter a correct big number.
- **Theme:** **Dark** or **Light** UI.

Changing lives applies the next time you start a puzzle; other options apply as soon as you save (highlight / auto notes / note clearing / theme).

## Gameplay

- **Lives:** A placement is wrong if it breaks Sudoku rules **or** it is not the correct digit for that cell in this puzzle’s **unique solution** (stored in `levels.json`). Re-tapping the same wrong digit in the same red cell does not cost another life. (You can change life count or unlimited lives in **Settings**.)
- **Clear:** With no digit selected on the keypad, tap a red (invalid) cell to clear it.
- **Replacing a wrong digit:** If a red cell in the same **row, column, or 3×3 box** already shows the digit you are placing, that invalid entry is cleared automatically when you place the digit elsewhere (one undo step for the whole action). Pencil marks from before that wrong big-number entry are restored on the cleared cell, with the digit you just placed removed from those marks.
- **Undo:** Reverts the last change (grid, lives, invalid marks, and pencil notes). You can undo back to the start of the puzzle.
- **Number vs Notes:** Tap the **pencil** button next to the keypad (highlighted when pencil/notes mode is on). In notes mode, toggle any pencil marks **1–9** in any empty cell—no restrictions by row, column, or box. When you place a **correct** big number, that digit is removed from pencil marks in every **empty** cell in the same row, column, and 3×3 box. **Auto notes** still fills each empty cell only with digits allowed by the **current** board (same row/column/box rules as before).
- **Auto notes:** **Auto notes** fills empty cells with every digit that does not already appear in that cell’s **row, column, or 3×3 box** on the **current** board (givens + your entries only — not the hidden solution). **Undo** restores the grid and notes but does **not** restore lives you have already lost.
- **Keyboard:** `1`–`9` selects a digit; `Escape` clears the selection (or closes the “leave game?” dialog if it is open). Tap and release **Control** (either side) alone to switch between number mode and notes mode—the pencil button state stays in sync.
- **Menu:** During a game, use **Menu** to return to the main screen; you’ll be asked to confirm because progress on the current puzzle is lost.
- **Keypad:** When all nine copies of a digit are placed **correctly**, that keypad key fades and is disabled until undo or a clear changes the count.
- **Row/column clue highlight:** Tap a **starting clue** or any **correctly solved** cell to dim **only that cell’s** row and column and ring **that** cell. Tap **the same cell again** to dim every row and column that contains a locked copy of **that digit** and ring **all** of those cells. In that expanded mode, tap **any** of those matching locked cells to clear the effect (or tap a locked cell with a **different** digit to start over in single mode on that cell). Another locked cell with the **same** digit while in single mode **moves** the highlight to that cell’s row/column. Original clues use a brighter tint; your correct entries use a **slightly darker** in-between tint. Those cells are **locked**. The emphasis also clears if you **enter a different big number** elsewhere (same digit leaves it on). `Escape` clears the keypad selection only.

## Run locally

Browsers block `fetch()` to local JSON when opening `index.html` as a file. Serve the folder over HTTP, for example:

```bash
npx --yes serve .
```

Then open the URL shown in the terminal (usually `http://localhost:3000`).

## Levels

- **File:** `data/levels.json`
- **Shape:** Six arrays — `easy`, `medium`, `hard`, `expert`, `master`, `extreme` — each with 10 levels. Every entry has `id`, `puzzle`, and `solution` (both 81-character strings).
- **Puzzle string:** `0` for empty cells, digits `1`–`9` for givens.
- **Solution string:** The unique completed grid; must match every clue. The game rejects any entered digit that is not this value (even if it would not break row/column/box rules yet), so there is only one “correct” digit per empty cell.

To verify uniqueness, attach solutions, and fix `levels.json`:

```bash
node scripts/ensure-levels-solutions.mjs
```

To regenerate 10 puzzles per difficulty (each with a stored solution):

```bash
node scripts/generate-levels.mjs
```

This overwrites `data/levels.json`. Edit `clueTargets` in the script to tune difficulty (higher target = more given cells = easier).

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
