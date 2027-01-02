/** @jest-environment node */
import fs from "node:fs";
import { createCanvas, loadImage } from "canvas";
import { getSheetLayout, spriteJsonForUnit } from "../scripts/art/unitCatalog.js";
import { trimBounds } from "../scripts/atlas/pack.js";
import { resolveTrainCarSprite } from "../src/rendering/trainCarArt.js";
import { matchArtIds } from "../src/data/matchArt.js";

const units = JSON.parse(fs.readFileSync("public/assets/data/units.json", "utf8"));
const drawings = fs.readdirSync("art/units");

test.each(["a", "b", "c"])("%s rail cars resolve to the rendered sheets with EC77 pivots", async prefix => {
    const faction = "faction" + prefix.toUpperCase();
    const active = matchArtIds(drawings, { factions: [faction], defs: [{ ...units.train, id: "train" }] });
    for (const role of ["engine", "carriage"]) {
        const id = prefix + "-train-" + (role === "engine" ? "engine" : "wagon");
        expect(resolveTrainCarSprite(faction, role, "freight", key => active.has(key)))
            .toEqual({ spriteId: id, mode: "dedicated", half: null });
        const folder = "art/units/" + id;
        const config = JSON.parse(fs.readFileSync(folder + "/sprite.json", "utf8"));
        expect(config).toEqual(spriteJsonForUnit("train", { faction, id }));
        expect(config.facings).toBe(32);
        const { lengthTiles, bogieSpacingTiles } = units.train.consist[role];
        expect(config.bogieSpacingPx).toBeCloseTo(bogieSpacingTiles * 48);
        expect(config.couplerPx.front.y).toBeCloseTo(-lengthTiles * 24);
        expect(config.couplerPx.rear.y).toBeCloseTo(lengthTiles * 24);

        const [w, h] = config.size;
        const layout = getSheetLayout(config);
        const ctx = createCanvas(w, h).getContext("2d");
        for (const file of ["sheet.png", "sheet.team.png"]) {
            const sheet = await loadImage(folder + "/" + file);
            expect([sheet.width, sheet.height]).toEqual([layout.cols * w, layout.rows * h]);
            for (let facing = 0; facing < layout.rows; facing++) {
                for (const [col, { animation }] of layout.columns.entries()) {
                    // The final charred wreck deliberately carries no team paint.
                    if (file === "sheet.team.png" && animation === "death") continue;
                    ctx.clearRect(0, 0, w, h);
                    ctx.drawImage(sheet, col * w, facing * h, w, h, 0, 0, w, h);
                    const { x, y, width, height } = trimBounds(ctx.getImageData(0, 0, w, h).data, w, h);
                    expect(Math.min(x, y, w - x - width, h - y - height)).toBeGreaterThan(0);
                }
            }
        }
    }
});
