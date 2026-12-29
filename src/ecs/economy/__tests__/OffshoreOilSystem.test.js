/**
 * @jest-environment node
 *
 * Tests for EC16: offshore amphibious rig unpacking on marine oil seeps,
 * sea-pipe rig rules, amphibious movement across water & land, tanker-barge
 * hauling loop (diesel & helium), burning oil-fire slick spawning & expiration
 * leaving seep intact, and SaveLoad round-trip.
 */

import fs from "fs";
import path from "path";
import {
    BuildingComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent,
    World
} from "../../index.js";
import { OilFireComponent, OilFireSystem } from "../../combat/OilFireSystem.js";
import {
    OFFSHORE_RIG_UNIT_ID,
    OffshoreOilSystem,
    OffshoreRigComponent,
    TANKER_BARGE_UNIT_ID,
    TankerBargeComponent,
    canUnpackOffshoreRig,
    unpackOffshoreRig
} from "../OffshoreOilSystem.js";
import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";
import { createResourcePool } from "../../../game/resources.js";
import { TERRAIN, TileMap } from "../../../map/TileMap.js";

const TILE = 48;
const RULES = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, "../../../../public/assets/data/rules.json"), "utf8")
);

function makeOceanMap() {
    const map = new TileMap({ width: 32, height: 32, tileSize: TILE, defaultTerrain: TERRAIN.GROUND });
    for (let y = 0; y < 32; y++) {
        for (let x = 10; x < 32; x++) {
            map.setTerrain(x, y, TERRAIN.WATER);
        }
    }
    return map;
}

function makeMatch() {
    return {
        resources: {
            factionA: createResourcePool(),
            factionB: createResourcePool()
        },
        bases: { factionA: [], factionB: [] },
        players: [{ id: "factionA", faction: "factionA", team: "1" }]
    };
}

describe("EC16 Offshore Amphibious Rig, Tanker Barge & Burning Slicks", () => {
    test("rules.json allows offshore-oil-rig on sea-pipe and TileMap supports amphibious travel", () => {
        expect(RULES.lines["sea-pipe"].rigs).toContain(OFFSHORE_RIG_UNIT_ID);
        const map = makeOceanMap();
        expect(map.isPassable(4, 10, "amphibious")).toBe(true);
        expect(map.isPassable(15, 10, "amphibious")).toBe(true);
    });

    test("unpacks permanently on a marine oil seep and rejects dry land or occupied seeps", () => {
        const world = new World();
        const tileMap = makeOceanMap();
        const seeps = [{ id: "seep-1", tx: 16, ty: 10, resource: "diesel" }];

        const landRig = world.createEntity();
        landRig.addComponent(new TransformComponent(4 * TILE, 10 * TILE));
        landRig.addComponent(new UnitComponent(OFFSHORE_RIG_UNIT_ID, "factionA", 0, "factionA"));
        landRig.addComponent(new MovementComponent(12));
        landRig.addComponent(new OffshoreRigComponent());
        world.refreshEntity(landRig);
        expect(unpackOffshoreRig({ entity: landRig, tileMap, marineOilSeeps: seeps, world }).reason).toBe("not_water");

        const seaRig = world.createEntity();
        seaRig.addComponent(new TransformComponent(16.5 * TILE, 10.5 * TILE));
        seaRig.addComponent(new UnitComponent(OFFSHORE_RIG_UNIT_ID, "factionA", 0, "factionA"));
        seaRig.addComponent(new MovementComponent(12));
        seaRig.addComponent(new OffshoreRigComponent());
        world.refreshEntity(seaRig);
        const ok = unpackOffshoreRig({ entity: seaRig, tileMap, marineOilSeeps: seeps, world });
        expect(ok.ok).toBe(true);
        expect(seaRig.getComponent(UnitComponent).canMove).toBe(false);

        const second = canUnpackOffshoreRig({
            tileMap, marineOilSeeps: seeps, world, x: 16.5 * TILE, y: 10.5 * TILE
        });
        expect(second.reason).toBe("seep_occupied");
    });

    test("tanker barge loads diesel from rig and delivers across water & land to refinery", () => {
        const world = new World();
        const match = makeMatch();
        const tileMap = makeOceanMap();
        const seeps = [{ id: "seep-1", tx: 16, ty: 10, resource: "diesel" }];

        const sys = new OffshoreOilSystem(world, { match, tileSize: TILE, rules: RULES });
        world.addSystem(sys);

        const rig = world.createEntity();
        rig.addComponent(new TransformComponent(16.5 * TILE, 10.5 * TILE));
        rig.addComponent(new UnitComponent(OFFSHORE_RIG_UNIT_ID, "factionA", 0, "factionA"));
        rig.addComponent(new HealthComponent(750, "naval"));
        rig.addComponent(new MovementComponent(12));
        rig.addComponent(new OffshoreRigComponent());
        world.refreshEntity(rig);
        unpackOffshoreRig({ entity: rig, tileMap, marineOilSeeps: seeps, world });

        const ref = world.createEntity();
        ref.addComponent(new TransformComponent(5 * TILE, 10 * TILE));
        const rb = new BuildingComponent("refinery", "factionA", 0, "factionA");
        rb.isDropoff = true;
        ref.addComponent(rb);
        ref.addComponent(new HealthComponent(900));
        world.refreshEntity(ref);

        const barge = world.createEntity();
        barge.addComponent(new TransformComponent(16.5 * TILE, 10.5 * TILE));
        barge.addComponent(new UnitComponent(TANKER_BARGE_UNIT_ID, "factionA", 0, "factionA"));
        barge.addComponent(new HealthComponent(520, "naval"));
        const bm = new MovementComponent(20);
        bm.movementClass = "amphibious";
        barge.addComponent(bm);
        barge.addComponent(new TankerBargeComponent({ capacity: 12 }));
        world.refreshEntity(barge);

        // Extract for 10s -> loads diesel
        world.update(10);
        expect(barge.getComponent(TankerBargeComponent).cargoAmount).toBeGreaterThan(0);
        expect(barge.getComponent(TankerBargeComponent).cargoType).toBe("diesel");

        // Move barge onto land at refinery -> unloads diesel into match pool
        barge.getComponent(TransformComponent).x = 5 * TILE;
        barge.getComponent(TransformComponent).y = 10 * TILE;
        world.update(1);
        expect(barge.getComponent(TankerBargeComponent).cargoAmount).toBe(0);
        expect(match.resources.factionA.diesel).toBeGreaterThan(0);
    });

    test("destroying unpacked rig spawns burning slick that expires, leaving seep re-tappable; SaveLoad preserves state", () => {
        const world = new World();
        const tileMap = makeOceanMap();
        const seeps = [{ id: "seep-1", tx: 16, ty: 10, resource: "helium" }];
        const fireRules = { seconds: 2, damagePerSecond: 10, radius: 2, edgeDamage: 0.25 };

        world.addSystem(new OffshoreOilSystem(world, { tileSize: TILE, rules: { oilFire: fireRules } }));
        world.addSystem(new OilFireSystem(world, { tileSize: TILE }));

        const rig = world.createEntity();
        rig.addComponent(new TransformComponent(16.5 * TILE, 10.5 * TILE));
        rig.addComponent(new UnitComponent(OFFSHORE_RIG_UNIT_ID, "factionA", 0, "factionA"));
        rig.addComponent(new HealthComponent(750, "naval"));
        rig.addComponent(new MovementComponent(12));
        rig.addComponent(new OffshoreRigComponent());
        world.refreshEntity(rig);
        unpackOffshoreRig({ entity: rig, tileMap, marineOilSeeps: seeps, world });

        // SaveLoad round-trip while unpacked
        const saved = serializeMatch({ world, match: { players: null }, seed: 5 });
        const restored = new World();
        deserializeMatch(saved, { world: restored });
        const rRig = [...restored.entities].find((e) => e.getComponent(OffshoreRigComponent));
        expect(rRig.getComponent(OffshoreRigComponent).unpacked).toBe(true);
        expect(rRig.getComponent(OffshoreRigComponent).resourceType).toBe("helium");

        // Destroy rig -> burning slick spawns
        rig.getComponent(HealthComponent).takeDamage(9999);
        world.update(0.5);
        const fires = [...world.entities].filter((e) => e.active && e.getComponent(OilFireComponent));
        expect(fires.length).toBeGreaterThanOrEqual(1);
        expect(canUnpackOffshoreRig({ tileMap, marineOilSeeps: seeps, world, x: 16.5 * TILE, y: 10.5 * TILE }).reason).toBe("seep_on_fire");

        // After fire expires, seep is intact and re-tappable
        world.update(3.0);
        const reTap = canUnpackOffshoreRig({ tileMap, marineOilSeeps: seeps, world, x: 16.5 * TILE, y: 10.5 * TILE });
        expect(reTap.ok).toBe(true);
    });
});
