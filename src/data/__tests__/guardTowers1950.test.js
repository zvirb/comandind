/** @jest-environment node */
import fs from "fs";
import path from "path";
import { ROSTER_1950 } from "../roster1950.js";
import { DETECTOR_RADII_TILES } from "../../ecs/StealthSystem.js";
import { SPOTTER_SIGHT_TILES } from "../../ecs/combat/artillerySpotting.js";
import { collectLightSources } from "../../game/dayNight.js";
import { Entity } from "../../ecs/Entity.js";
import { TransformComponent, BuildingComponent } from "../../ecs/Component.js";

const buildings = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), "public/assets/data/buildings.json"), "utf8"));

const TIER_1_ONLY_RESOURCES = ["diesel", "copper", "crystal", "clean-energy", "plastics", "helium"];

describe("1950s Guard Towers (GA-W34/SA-W34, GB-W33/SB-W33, GC-W32/SC-W32)", () => {
    test.each([
        ["guard-tower", "a", "factionA", "UNCC Guard Tower", "a-1950-guard-tower", 2.6, 11, 10, "heavy-mg"],
        ["scaffold-guard-tower", "b", "factionB", "NALF Scaffold Guard Tower", "b-1950-scaffold-guard-tower", 2.5, 10, 0, "heavy-mg"],
        ["alpine-guard-tower", "c", "factionC", "GEC Alpine Guard Tower", "c-1950-alpine-guard-tower", 2.7, 12, 10, "light-cannon"]
    ])("%s is tall, faction-exclusive, Tier 1, wall-anchored, and has extended sight", (id, prefix, faction, name, spriteId, headroom, minSight, powerRequired, weapon) => {
        const rosterEntry = ROSTER_1950[prefix]?.buildings?.[id];
        expect(rosterEntry).toBeDefined();
        expect(rosterEntry.width).toBe(1);
        expect(rosterEntry.height).toBe(1);
        expect(rosterEntry.headroomTiles).toBeGreaterThanOrEqual(2.5);
        expect(rosterEntry.headroomTiles).toBe(headroom);

        const def = buildings[id];
        expect(def).toBeDefined();
        expect(def.name).toBe(name);
        expect(def.factions).toEqual([faction]);
        expect(def.tier).toBe(1);
        expect(def.width).toBe(1);
        expect(def.height).toBe(1);
        expect(def.spriteId).toBe(spriteId);
        expect(def.sight).toBeGreaterThanOrEqual(minSight);
        expect(def.powerRequired).toBe(powerRequired);
        expect(def.weapon).toBe(weapon);
        expect(def.effects?.wallAnchor).toBe(true);
        expect(def.effects?.revealsHidden?.radiusTiles).toBeGreaterThanOrEqual(7);

        for (const r of TIER_1_ONLY_RESOURCES) {
            expect(def.costs?.[r] ?? 0).toBe(0);
        }

        expect(DETECTOR_RADII_TILES[id]).toBeGreaterThanOrEqual(7);
        expect(SPOTTER_SIGHT_TILES[id]).toBeGreaterThanOrEqual(10);
    });

    test("night illumination: UNCC & GEC emit searchlight when powered; NALF emits flare even without power", () => {
        const T = 48;
        const makeTower = (type, faction, tx, ty, powered) => {
            const e = new Entity();
            e.addComponent(new TransformComponent((tx + 0.5) * T, (ty + 0.5) * T));
            const b = new BuildingComponent(type, faction, T, T);
            b.powered = powered;
            e.addComponent(b);
            return e;
        };

        const sources = collectLightSources([
            makeTower("guard-tower", "factionA", 10, 10, true),
            makeTower("scaffold-guard-tower", "factionB", 20, 10, false),
            makeTower("alpine-guard-tower", "factionC", 30, 10, true),
            makeTower("guard-tower", "factionA", 40, 10, false)
        ], { tileSize: T });

        expect(sources).toHaveLength(3);
        expect(sources.find((s) => s.tx === 10)?.kind).toBe("searchlight");
        expect(sources.find((s) => s.tx === 20)?.kind).toBe("flare");
        expect(sources.find((s) => s.tx === 30)?.kind).toBe("searchlight");
        expect(sources.find((s) => s.tx === 40)).toBeUndefined();
    });
});
