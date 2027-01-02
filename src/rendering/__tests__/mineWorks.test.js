import { MINE_GROWTH_PIT_ANIMS, MINE_GROWTH_WORKS_ANIMS } from "../../data/mineGrowthCatalog.js";
import { createStripMineSite } from "../../map/stripMines.js";
import { clearingStrips, groundworkSpriteId, mineWorks, worksSpriteId } from "../mineWorks.js";

const site = createStripMineSite({ id: "pit", x: 4, y: 4, width: 16, height: 16, resourceType: "copper", pocketCount: 2 });
const { x: seamTileX, y: seamTileY } = site.seamPockets[0].tiles[0];
const mineAt = (level, resourceType = "copper") => ({ level, resourceType, seamTileX, seamTileY });
const rim = { x: 22, y: 10 };
const names = (...args) => mineWorks(site, ...args).map(({ name }) => name);

test("each level adds its machines, and stone gets a quarry face instead of a shaft", () => {
    expect(names(mineAt(1), null)).toEqual([]);
    expect(names(mineAt(2), null)).toEqual(["shovel-2"]);
    expect(names(mineAt(3), rim)).toEqual(["shovel-2", "drill-rig", "pump-raft", "crusher-conveyor"]);
    expect(names(mineAt(4), rim)).toContain("winding-tower");
    expect(names(mineAt(4, "concrete"), rim)).toContain("quarry-face-2");
    const drawn = new Set(MINE_GROWTH_WORKS_ANIMS.map(({ name }) => name));
    for (const name of names(mineAt(4), rim)) expect(drawn.has(name)).toBe(true);
});

test("the machines stand in the pit, off the ways in, and apart from the mine and each other", () => {
    const works = mineWorks(site, mineAt(4), rim).filter(({ name }) => name !== "crusher-conveyor");
    const pit = new Set(site.pitTiles.map(({ x, y }) => `${x},${y}`));
    const ramps = new Set(site.rampTiles.map(({ x, y }) => `${x},${y}`));
    const places = [{ x: seamTileX + 0.5, y: seamTileY + 0.5 }, ...works];
    for (const { x, y } of works) {
        expect(pit.has(`${Math.floor(x)},${Math.floor(y)}`)).toBe(true);
        expect(ramps.has(`${Math.floor(x)},${Math.floor(y)}`)).toBe(false);
    }
    for (const a of places) for (const b of places) if (a !== b) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(2);
});

test("a marked strip on every side that gets a ring, and none without one", () => {
    const mine = mineAt(1);
    const ring = [{ x: seamTileX, y: seamTileY - 6 }, { x: seamTileX + 7, y: seamTileY + 1 }];
    const strips = clearingStrips(ring, mine);
    expect(strips.map(({ name }) => name)).toEqual(["edge-clearing-north", "edge-clearing-east"]);
    const drawn = new Set(MINE_GROWTH_PIT_ANIMS.map(({ name }) => name));
    for (const { name } of strips) expect(drawn.has(name)).toBe(true);
    expect(clearingStrips([], mine)).toEqual([]);
});

test("every side has machines of its own, and every climate its own ground", () => {
    expect(["factionA", "factionB", "factionC", undefined].map(worksSpriteId)).toEqual(["a", "b", "c", "a"].map((letter) => `n-mine-growth-works-${letter}`));
    expect(["desert", "winter", "jungle"].map(groundworkSpriteId)).toEqual(["desert", "winter", "temperate"].map((climate) => `n-mine-growth-pit-${climate}`));
});
