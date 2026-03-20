/**
 * Verifies each puzzle has exactly one solution, then writes solution strings into levels.json.
 * Run from repo root: node scripts/ensure-levels-solutions.mjs
 */

import { readFileSync, writeFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import {
  stringToGrid,
  gridToString,
  solveUnique,
  countSolutions,
  isValidCompletedGrid,
  puzzleSolutionGivensMatch,
} from "../js/sudoku.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const path = join(__dirname, "..", "data", "levels.json");
const raw = readFileSync(path, "utf8");
const levels = JSON.parse(raw);

let updated = 0;
for (const diff of Object.keys(levels)) {
  for (const entry of levels[diff]) {
    const puzzleStr = entry.puzzle;
    if (puzzleStr.length !== 81) {
      throw new Error(`${entry.id}: puzzle must be 81 chars`);
    }
    const g = stringToGrid(puzzleStr);
    const n = countSolutions(g, 2);
    if (n === 0) {
      throw new Error(`${entry.id}: unsolvable puzzle`);
    }
    if (n > 1) {
      throw new Error(
        `${entry.id}: multiple solutions (${n}+) — replace puzzle or regenerate`
      );
    }
    const solGrid = solveUnique(g);
    const solStr = gridToString(solGrid);
    if (!isValidCompletedGrid(solGrid)) {
      throw new Error(`${entry.id}: solver produced invalid grid`);
    }
    if (!puzzleSolutionGivensMatch(g, solGrid)) {
      throw new Error(`${entry.id}: solution does not match clues`);
    }
    if (entry.solution !== solStr) {
      entry.solution = solStr;
      updated++;
    }
  }
}

writeFileSync(path, JSON.stringify(levels, null, 2) + "\n", "utf8");
console.log(`Wrote ${path} (${updated} solution field(s) added or updated)`);
