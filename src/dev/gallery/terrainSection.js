import { TILE, cornerTile } from "../../theme/index.js";
import { el } from "../../ui/kit/controls.js";
import { drawUnit } from "./blockouts.js";
import { drawCliff, drawCrystals, drawFog, drawGround, drawTree, drawWater } from "./terrainArt.js";
import { art, figure, row } from "./helpers.js";

const BIOMES = ["temperate", "desert", "winter"];

function biome(name) {
    const [w, h] = [9 * TILE, 7 * TILE];
    return art(w, h, (ctx) => {
        drawGround(ctx, w, h, name, (x, y) => (x >= 5 && y >= 4) || (x === 4 && y >= 5));
        drawCliff(ctx, 0, 20, 4, name);
        drawWater(ctx, 6 * TILE, 14, 2.7 * TILE, 2.3 * TILE, name);
        for (const [x, y] of [[30, 130], [58, 150], [36, 172]]) drawTree(ctx, x, y, name);
        for (const [x, y, s] of [[150, 210, 1], [196, 226, 2], [160, 256, 3], [208, 272, 4]]) drawCrystals(ctx, x, y, false, 1, s);
        for (const [x, y, s] of [[330, 250, 5], [380, 270, 6]]) drawCrystals(ctx, x, y, true, 1, s);
        drawUnit(ctx, 246, 150, "main-tank", "factionA", { team: 0 });
        drawUnit(ctx, 90, 300, "harvester", "factionB", { team: 1 });
        drawUnit(ctx, 320, 180, "scout", "factionC", { team: 2 });
    });
}

function cornerSet() {
    const gap = 8;
    return art(8 * (TILE + gap), 2 * (TILE + gap + 14), (ctx) => {
        for (let i = 0; i < 16; i++) {
            const on = [i & 1, i & 2, i & 4, i & 8];
            const tile = document.createElement("canvas");
            tile.width = tile.height = TILE;
            drawGround(tile.getContext("2d"), TILE, TILE, "temperate", (x, y) => Boolean(on[y ? (x ? 2 : 3) : (x ? 1 : 0)]));
            const [x, y] = [(i % 8) * (TILE + gap), Math.floor(i / 8) * (TILE + gap + 14)];
            ctx.drawImage(tile, x, y);
            ctx.fillStyle = "#EFF3F8";
            ctx.font = "600 11px 'IBM Plex Mono'";
            ctx.fillText(String(cornerTile(...on)), x + 2, y + TILE + 12);
        }
    });
}

function fog() {
    const [w, h] = [10 * TILE, 6 * TILE];
    return art(w, h, (ctx) => {
        drawGround(ctx, w, h, "temperate", (x, y) => x > 6 && y > 2);
        for (const [x, y] of [[60, 80], [210, 60], [400, 210]]) drawTree(ctx, x, y, "temperate");
        drawCrystals(ctx, 300, 90, false, 1, 3);
        drawUnit(ctx, 200, 190, "scout", "factionB", { team: 1 });
        drawFog(ctx, w, h, (x, y) => {
            const d = Math.hypot(x - 4.2, y - 4);
            return d < 2.6 ? 2 : d < 4.4 ? 1 : 0;
        });
    });
}

function terrain(body) {
    const heading = (text) => el("h3", { class: "font-heading" }, text);
    const field = (rich, label) => figure(art(4 * 84, 92, (ctx) => {
        drawGround(ctx, 4 * 84, 92, "temperate");
        [1, 0.6, 0.3, 0.1].forEach((amount, i) => drawCrystals(ctx, 42 + i * 84, 58, rich, amount, 9));
    }), label);
    body.append(
        el("p", {}, "Block-outs that show the rules. The final tiles are made in the terrain graphics rows."),
        heading("Three biomes"), row(...BIOMES.map((name) => figure(biome(name), name))),
        heading("The 16 corner tiles"), figure(cornerSet(), "Add up the corners that are earth: top left 1, top right 2, bottom right 4, bottom left 8."),
        heading("Crystal fields"), row(field(false, "Regrowing: full, 60%, 30%, nearly empty"), field(true, "Rich: full, 60%, 30%, nearly empty. Does not come back.")),
        heading("Shroud and fog"), figure(fog(), "Black where nobody has been, grey where nobody is looking now, clear in sight."));
}

export const sections = { terrain: { title: "Terrain", row: "DS15", render: terrain } };
