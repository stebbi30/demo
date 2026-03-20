/**
 * One-off generator: valid puzzles with unique solutions.
 * Run: node scripts/generate-levels.mjs
 */

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function isValid(grid, row, col, num) {
  for (let c = 0; c < 9; c++) if (grid[row][c] === num) return false;
  for (let r = 0; r < 9; r++) if (grid[r][col] === num) return false;
  const br = Math.floor(row / 3) * 3;
  const bc = Math.floor(col / 3) * 3;
  for (let r = br; r < br + 3; r++)
    for (let c = bc; c < bc + 3; c++)
      if (grid[r][c] === num) return false;
  return true;
}

function solveCount(grid, row, col, limit = 2) {
  if (row === 9) return 1;
  if (col === 9) return solveCount(grid, row + 1, 0, limit);
  if (grid[row][col] !== 0) return solveCount(grid, row, col + 1, limit);
  let count = 0;
  const nums = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  for (const n of nums) {
    if (!isValid(grid, row, col, n)) continue;
    grid[row][col] = n;
    count += solveCount(grid, row, col + 1, limit);
    grid[row][col] = 0;
    if (count >= limit) return count;
  }
  return count;
}

function fillGridComplete(grid) {
  function findEmpty() {
    for (let r = 0; r < 9; r++)
      for (let c = 0; c < 9; c++) if (grid[r][c] === 0) return [r, c];
    return null;
  }
  function dfs() {
    const pos = findEmpty();
    if (!pos) return true;
    const [r, c] = pos;
    const nums = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    for (const n of nums) {
      if (!isValid(grid, r, c, n)) continue;
      grid[r][c] = n;
      if (dfs()) return true;
      grid[r][c] = 0;
    }
    return false;
  }
  return dfs();
}

function copyGrid(g) {
  return g.map((row) => row.slice());
}

function generateFullSolution() {
  const grid = Array.from({ length: 9 }, () => Array(9).fill(0));
  fillGridComplete(grid);
  return grid;
}

function gridToString(grid) {
  return grid.flat().join("");
}

function stringToGrid(s) {
  const g = [];
  for (let r = 0; r < 9; r++) {
    g.push(s.slice(r * 9, r * 9 + 9).split("").map(Number));
  }
  return g;
}

function uniqueSolution(puzzleStr) {
  const g = stringToGrid(puzzleStr);
  return solveCount(g, 0, 0, 2) === 1;
}

function makePuzzle(solution, targetClues) {
  const cells = [];
  for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) cells.push([r, c]);
  shuffle(cells);
  const grid = copyGrid(solution);
  let clues = 81;
  for (const [r, c] of cells) {
    if (clues <= targetClues) break;
    const backup = grid[r][c];
    grid[r][c] = 0;
    const str = gridToString(grid);
    if (uniqueSolution(str)) {
      clues--;
    } else {
      grid[r][c] = backup;
    }
  }
  return gridToString(grid);
}

/** Target number of given cells (higher = easier). Fewer clues = harder. */
const clueTargets = {
  easy: 42,
  medium: 32,
  hard: 26,
  expert: 22,
  master: 19,
  extreme: 17,
};

const levels = {};
for (const d of Object.keys(clueTargets)) {
  levels[d] = [];
}

for (const d of Object.keys(clueTargets)) {
  const target = clueTargets[d];
  for (let i = 0; i < 10; i++) {
    const sol = generateFullSolution();
    const puzzle = makePuzzle(sol, target);
    levels[d].push({
      id: `${d}-${i + 1}`,
      puzzle,
      solution: gridToString(sol),
    });
  }
}

import { writeFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const out = join(__dirname, "..", "data", "levels.json");
writeFileSync(out, JSON.stringify(levels, null, 2), "utf8");
console.log("Wrote", out);
