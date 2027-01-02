/**
 * @jest-environment node
 *
 * UI100: each kind of water map has hints of its own, and none names something that map lacks.
 */
import { createCompetitiveGenerator } from "../../mapgen/index.js";
import { mapDataToTileGrid } from "../../rendering/terrainChunkMath.js";
import { TERRAIN, TileMap } from "../../map/TileMap.js";
import { acrossWaterHintFacts, acrossWaterHintsFor, homeLand } from "../acrossTheWaterMode.js";

const SIZE = { width: 384, height: 384 };
const EXPECTED = {
    islands: ["middle-islands", "first-landing", "sea-supply"],
    "two-shores": ["strait-islands", "first-landing", "sea-supply"],
    "great-river": ["river-bridges", "river-narrows", "river-supply"]
};

describe.each(Object.keys(EXPECTED))("hints on %s", (kind) => {
    test.each([1, 2, 3, 4, 5])("seed %i: all that they name is there", async (seed) => {
        const mapData = await createCompetitiveGenerator(2, { ...SIZE, seed, biome: "temperate", waterMode: "islands", acrossWaterKind: kind }).generateMap({ seed });
        const map = TileMap.fromTileGrid(mapDataToTileGrid(mapData, 48));
        for (const start of mapData.startingPositions) {
            const home = homeLand(map, start);
            const facts = acrossWaterHintFacts(mapData, start, home);
            const hints = acrossWaterHintsFor(kind, facts);
            expect(hints.map(({ id }) => id)).toEqual(EXPECTED[kind]);
            const words = hints.map(({ title, body }) => `${title} ${body}`).join(" ");
            const near = ({ x, y }, radius, is) => {
                for (let ty = y - radius; ty <= y + radius; ty++) for (let tx = x - radius; tx <= x + radius; tx++) if (is(tx, ty)) return true;
                return false;
            };
            const terrainNear = (at, radius, ...kinds) => near(at, radius, (tx, ty) => kinds.includes(map.getTerrain(tx, ty)));
            expect(/island/i.test(words)).toBe(kind !== "great-river");
            expect(/bridge|narrow/i.test(words)).toBe(kind === "great-river");
            if (/crystals/.test(words)) expect(terrainNear(facts.island, 25, TERRAIN.CRYSTAL)).toBe(true);
            if (/copper/.test(words)) expect(mapData.stripMines.some((mine) => mine.resourceType === "copper" && Math.hypot(mine.centerX - facts.island.x, mine.centerY - facts.island.y) < 25)).toBe(true);
            expect(/\boil\b/.test(words)).toBe(Boolean(facts.island?.holds.includes("oil")));
            if (facts.bridge) expect(terrainNear(facts.bridge, 2, TERRAIN.BRIDGE)).toBe(true);
            if (facts.narrows) {
                const river = Array.from({ length: 60 }, (_, i) => map.getTerrain(facts.narrows.x - 30 + i, facts.narrows.y)).filter((terrain) => terrain === TERRAIN.WATER);
                expect(river.length).toBeGreaterThan(0);
                expect(river.length).toBeLessThanOrEqual(10);
            }
        }
    });
});
