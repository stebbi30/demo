/** Pure helpers for 9×9 Sudoku state */

export function stringToGrid(str) {
  const g = [];
  for (let r = 0; r < 9; r++) {
    g.push(str.slice(r * 9, r * 9 + 9).split("").map((ch) => parseInt(ch, 10)));
  }
  return g;
}

export function gridToString(grid) {
  return grid.map((row) => row.join("")).join("");
}

export function cloneGrid(grid) {
  return grid.map((row) => row.slice());
}

/**
 * Returns true if placing `num` at (row,col) violates row/col/box rules
 * (ignores the cell itself if it already holds a value).
 */
export function violatesRules(grid, row, col, num) {
  if (num === 0) return false;
  for (let c = 0; c < 9; c++) {
    if (c !== col && grid[row][c] === num) return true;
  }
  for (let r = 0; r < 9; r++) {
    if (r !== row && grid[r][col] === num) return true;
  }
  const br = Math.floor(row / 3) * 3;
  const bc = Math.floor(col / 3) * 3;
  for (let r = br; r < br + 3; r++) {
    for (let c = bc; c < bc + 3; c++) {
      if ((r !== row || c !== col) && grid[r][c] === num) return true;
    }
  }
  return false;
}

export function isSolved(grid) {
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (grid[r][c] === 0) return false;
      if (violatesRules(grid, r, c, grid[r][c])) return false;
    }
  }
  return true;
}

/**
 * Fills a copy of `grid` with one valid solution (digits tried in order 1–9; deterministic).
 */
export function solveUnique(grid) {
  const g = cloneGrid(grid);
  function dfs() {
    let er = -1;
    let ec = -1;
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        if (g[r][c] === 0) {
          er = r;
          ec = c;
          break;
        }
      }
      if (er >= 0) break;
    }
    if (er < 0) return true;
    for (let n = 1; n <= 9; n++) {
      if (violatesRules(g, er, ec, n)) continue;
      g[er][ec] = n;
      if (dfs()) return true;
      g[er][ec] = 0;
    }
    return false;
  }
  dfs();
  return g;
}

/**
 * Count complete solutions extending `grid` (clues fixed). Stops at `limit` for efficiency.
 * Uses digit order 1–9 so the first solution matches `solveUnique`.
 */
export function countSolutions(grid, limit = 2) {
  const g = cloneGrid(grid);
  function dfs() {
    let er = -1;
    let ec = -1;
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        if (g[r][c] === 0) {
          er = r;
          ec = c;
          break;
        }
      }
      if (er >= 0) break;
    }
    if (er < 0) return 1;
    let count = 0;
    for (let n = 1; n <= 9; n++) {
      if (violatesRules(g, er, ec, n)) continue;
      g[er][ec] = n;
      count += dfs();
      g[er][ec] = 0;
      if (count >= limit) return count;
    }
    return count;
  }
  return dfs();
}

/** Every clue cell in `puzzle` matches `solution`. */
export function puzzleSolutionGivensMatch(puzzleGrid, solutionGrid) {
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      const p = puzzleGrid[r][c];
      if (p !== 0 && p !== solutionGrid[r][c]) return false;
    }
  }
  return true;
}

/** Full grid: all 1–9 and no Sudoku conflicts. */
export function isValidCompletedGrid(grid) {
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (grid[r][c] === 0) return false;
      if (violatesRules(grid, r, c, grid[r][c])) return false;
    }
  }
  return true;
}
