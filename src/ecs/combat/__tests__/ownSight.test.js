/**
 * @jest-environment node
 *
 * C25: every unit has a sight of its own, and most guns reach farther than their crew sees.
 */
import fs from "node:fs";
import path from "node:path";
import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";
import { normalizeDefinitions } from "../../../data/gameData.js";
import { sightOf } from "../../../fog/RadarContacts.js";
import { baseSightOf, effectiveSightOf } from "../../../game/dayNight.js";
import { scoutAhead } from "../../../ai/tactics/EnemyFinder.js";
import { TileMap } from "../../../map/TileMap.js";
import { CombatComponent, TransformComponent, UnitComponent } from "../../Component.js";
import { World } from "../../World.js";
import { observerSightTiles, ownSightTiles } from "../artillerySpotting.js";

const TILE = 48;
const DATA_DIR = path.resolve(__dirname, "../../../../public/assets/data");
const read = (name) => normalizeDefinitions(JSON.parse(fs.readFileSync(path.join(DATA_DIR, `${name}.json`), "utf8")));
const units = read("units");
const weapons = read("weapons");
const buildings = read("buildings");
const rangeOf = (def) => weapons.get(def.weapon)?.range ?? 0;

function add(world, unitType, { sight, rangeTiles = 0, x = 10, y = 10 }) {
    const entity = world.createEntity();
    entity.addComponent(new TransformComponent((x + 0.5) * TILE, (y + 0.5) * TILE));
    const unit = new UnitComponent(unitType, "factionA", 100);
    if (sight) unit.sight = sight;
    entity.addComponent(unit);
    if (rangeTiles) entity.addComponent(new CombatComponent(10, rangeTiles * TILE, 1));
    return entity;
}

describe("Each unit has its own sight (C25)", () => {
    test("every unit that can be built has a sight, and scouts see farthest on the ground", () => {
        const without = [...units.values()].filter(({ id, sight }) => id !== "civilian" && !(sight > 0)).map(({ id }) => id);
        expect(without).toEqual([]);
        for (const id of ["scout", "patrol-car", "courier-motorcycle", "wadi-runner"]) {
            expect(units.get(id).sight).toBe(11);
        }
        expect(units.get("containment-rifleman").sight).toBe(7);
        expect(units.get("line-tank").sight).toBe(6);
        expect(units.get("wadi-sharpshooter").sight).toBe(10);
        expect(buildings.get("hq").sight).toBe(9);
        for (const def of units.values()) if (def.class === "air") expect(def.sight).toBeGreaterThanOrEqual(12);
    });

    test("rifles reach about 5 tiles, tank guns 8 and howitzers 14, in the order they had", () => {
        const reach = ["containment-rifleman", "patrol-car", "line-tank", "heavy-gun-tank", "siege-howitzer", "cruiser"].map((id) => rangeOf(units.get(id)));
        expect(reach).toEqual([4.8, 6.4, 8, 13.6, 14.4, 18.4]);
    });

    test("guns that guard a base find their own targets, and only howitzers and rockets need eyes", () => {
        const blind = [...buildings.values()].filter((def) => def.weapon && (def.sight ?? 6) < rangeOf(def));
        for (const def of blind) expect(weapons.get(def.weapon).trajectory).toBe("ballistic");
    });

    test("the sight in the data counts everywhere, also where the gun reaches farther", () => {
        const world = new World();
        const tank = add(world, "line-tank", { sight: 6, rangeTiles: 8 });
        const scout = add(world, "patrol-car", { sight: 11, rangeTiles: 6.4 });
        for (const see of [ownSightTiles, sightOf, baseSightOf, observerSightTiles]) {
            expect(see(tank, TILE)).toBe(6);
            expect(see(scout, TILE)).toBe(11);
        }
        // Without one in the data it still sees what it can hit
        expect(sightOf(add(world, "made-up", { rangeTiles: 8 }), TILE)).toBe(8);
    });

    test("a saved match keeps every unit's sight", () => {
        const world = new World();
        const { id } = add(world, "patrol-car", { sight: 11, rangeTiles: 6.4 });
        const loaded = new World();
        deserializeMatch(serializeMatch({ world }), { world: loaded });
        expect(ownSightTiles(loaded.getEntityById(id), TILE)).toBe(11);
    });

    test("the driver of a work vehicle sees the scout that shoots at it", () => {
        // Out of sight it would count as a hidden shooter, and the vehicle would run from it across the whole map
        for (const id of ["builder", "harvester", "food-harvester", "mine-truck", "oil-rig", "oil-tanker", "supply-truck"]) {
            expect(units.get(id).sight).toBeGreaterThan(rangeOf(units.get("patrol-car")));
        }
    });

    test("night and high ground act on the new numbers", () => {
        const world = new World();
        const map = new TileMap({ width: 32, height: 32, tileSize: TILE });
        const scout = add(world, "patrol-car", { sight: 11 });
        const night = effectiveSightOf(scout, TILE, { sunlight: 0, clearMoon: 0 });
        expect(night).toBeGreaterThanOrEqual(1);
        expect(night).toBeLessThan(11);
        expect(effectiveSightOf(scout, TILE, { sunlight: 1 })).toBe(11);
        map.setElevation(10, 10, 1);
        expect(sightOf(scout, TILE, map)).toBe(12);
    });

    test("a wave's scout stops where it just sees the target", () => {
        const wave = [
            { id: 1, x: 0, y: 0, speed: 20, sightTiles: 6, range: 8 * TILE, movementClass: "tracked" },
            { id: 2, x: 0, y: 0, speed: 40, sightTiles: 11, range: 6.4 * TILE, movementClass: "wheeled" },
            { id: 3, x: 0, y: 0, speed: 24, sightTiles: 11, range: 10.4 * TILE, movementClass: "tracked" }, // a flak tank is no scout
            { id: 4, x: 0, y: 0, speed: 90, sightTiles: 12, range: 0, movementClass: "air" }
        ];
        expect(scoutAhead(wave, { x: 40 * TILE, y: 0 }, TILE)).toEqual({ id: 2, x: 30 * TILE, y: 0 });
        expect(scoutAhead(wave, { x: 5 * TILE, y: 0 }, TILE)).toEqual({ id: 2, x: 0, y: 0 });
        expect(scoutAhead([wave[1]], { x: 40 * TILE, y: 0 }, TILE)).toBeNull();
        expect(scoutAhead([wave[0]], { x: 40 * TILE, y: 0 }, TILE)).toBeNull();
    });
});
