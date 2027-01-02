/**
 * Puts a joined wall's pictures together the way the game does, so gaps and steps between the pieces show before the game
 * runs: every shape in a table, and below it a base wall with straight sides, slanted corners, tees and a cross (GV111).
 *
 *   node scripts/art/hd/preview-wall.mjs a-1950-blast-wall wall.png [idle|damaged|critical|destroyed]
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { createCanvas, loadImage } from "canvas";
import { TILE, getBuildingSheetLayout, spriteJsonForBuilding } from "../buildingCatalog.js";
import { WALL_SHAPES, joinedSpriteId, wallMask, wallShapeIndex } from "../../../src/data/wallShapes.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const SCALE = 2;
const LAYOUT = [
    "....#######.....",
    "...#...#...#....",
    "..#....#....#...",
    ".#.....#.....#..",
    ".#.....#.....#..",
    ".#######...###..",
    ".#.....#.....#..",
    ".#.....#.....#.#",
    "..#....#....#...",
    "...#...#...#..#.",
    "....#######..#.#",
    "............#.#.",
    "..#..###...#...#"
];

const [id, out, animation = "idle"] = process.argv.slice(2);
if (!id || !out) throw new Error("Usage: node scripts/art/hd/preview-wall.mjs <wall sprite id> <out.png> [look]");

const spriteId = joinedSpriteId(id);
const spriteJson = spriteJsonForBuilding(spriteId);
const layout = getBuildingSheetLayout(spriteJson);
const folder = path.join(ROOT, "art/buildings", spriteId);
const sheets = await Promise.all(["sheet.png", "sheet.team.png"].map((name) => path.join(folder, name))
    .filter((file) => fs.existsSync(file)).map((file) => loadImage(file)));
if (sheets.length === 0) throw new Error(`No drawing at ${folder}: render it with render-hd-buildings.mjs ${spriteId}`);

const [frameW, frameH] = spriteJson.size;
const [ax, ay] = spriteJson.anchor;
const PER_ROW = 12;
const tableRows = Math.ceil(WALL_SHAPES.length / PER_ROW);
const cell = TILE * 2.4;
const width = Math.max(PER_ROW * cell, (LAYOUT[0].length + 1) * TILE);
const tableHeight = tableRows * cell;
const canvas = createCanvas(width * SCALE, (tableHeight + (LAYOUT.length + 2) * TILE) * SCALE);
const ctx = canvas.getContext("2d");
ctx.scale(SCALE, SCALE);
ctx.fillStyle = "#7d8a5c";
ctx.fillRect(0, 0, width, canvas.height);

/** One piece with the middle of its tile at x, y. */
function drawPiece(shape, x, y) {
    const { col, row } = layout.slotFor(animation, 0, shape);
    const [sheet] = sheets;
    const sw = sheet.width / layout.cols;
    const sh = sheet.height / layout.rows;
    ctx.drawImage(sheet, col * sw, row * sh, sw, sh, x - ax * frameW, y - ay * frameH, frameW, frameH);
}

WALL_SHAPES.forEach((shape, i) => {
    const x = ((i % PER_ROW) + 0.5) * cell;
    const y = (Math.floor(i / PER_ROW) + 0.55) * cell;
    drawPiece(i, x, y);
    ctx.fillStyle = "#10130c";
    ctx.font = "9px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`${i} ${shape.kind} ${shape.links.join(" ")}`, x, y + cell * 0.42);
});

const isWall = (tx, ty) => LAYOUT[ty]?.[tx] === "#";
LAYOUT.forEach((line, ty) => [...line].forEach((_, tx) => {
    if (!isWall(tx, ty)) return;
    const mask = wallMask((dx, dy) => isWall(tx + dx, ty + dy));
    drawPiece(wallShapeIndex(mask), (tx + 1) * TILE, tableHeight + (ty + 1.5) * TILE);
}));

fs.writeFileSync(out, canvas.toBuffer("image/png"));
console.log(`${out}: ${WALL_SHAPES.length} shapes and a sample wall of ${spriteId} (${animation})`);
