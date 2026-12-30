/**
 * Gate tests for E10: Versioned save, map, and replay envelopes with sequential
 * forward migration, era isolation, campaign/ERF choice preservation, immutable
 * `rulesHash` + `customRulesPatch` snapshots, checksum integrity, corrupt-JSON
 * rejection, and golden fixture corpus loading in CI.
 */

import fs from "node:fs";
import path from "node:path";
import { World } from "../../ecs/World.js";
import { Entity } from "../../ecs/Entity.js";
import { TransformComponent, UnitComponent } from "../../ecs/Component.js";
import { TileMap } from "../../map/TileMap.js";
import { MAP_FORMAT_VERSION, loadMapFile, migrateMap, saveMapFile } from "../../map/mapFormat.js";
import { SAVE_FORMAT_VERSION, deserializeMatch, migrateSave, serializeMatch } from "../SaveLoad.js";
import { REPLAY_FORMAT_VERSION, ReplayRecorder, migrateReplay, parseReplay } from "../ReplaySystem.js";
import {
    FORMAT_ERROR_CODES,
    FormatDurabilityError,
    computePayloadChecksum,
    formatUserRefusal,
    getInheritedErfChoice,
    recordErfChoice
} from "../formatEnvelope.js";

const FIXTURE_DIR = path.resolve(process.cwd(), "tests/fixtures/migrations");

function readFixture(name) {
    return fs.readFileSync(path.join(FIXTURE_DIR, name), "utf8");
}

describe("E10 golden fixture corpus & v1 -> v2 forward migration", () => {
    test("migrates classic skirmish v1 save cleanly to current format without cross-era drift", () => {
        const raw = readFixture("classic-skirmish-v1.save.json");
        const migrated = migrateSave(raw);
        expect(migrated.version).toBe(SAVE_FORMAT_VERSION);
        expect(migrated.envelope.formatVersion).toBe(SAVE_FORMAT_VERSION);
        expect(migrated.envelope.era).toBe("classic");
        expect(migrated.envelope.gameVersion).toBe("0.0.9");

        const world = new World();
        const restored = deserializeMatch(raw, { world });
        expect(restored.version).toBe(SAVE_FORMAT_VERSION);
        expect(restored.era).toBe("classic");
        expect(restored.seed).toBe(1954);
        expect(world.entities.size).toBe(2);
    });

    test("migrates growing-map campaign carry-over v1 save preserving CM10/EC24/CM08 metadata", () => {
        const raw = readFixture("campaign-growing-map-v1.save.json");
        const world = new World();
        const restored = deserializeMatch(raw, { world });
        expect(restored.version).toBe(SAVE_FORMAT_VERSION);
        expect(restored.era).toBe("classic");
        expect(restored.campaign.chapter).toBe("first-war");
        expect(restored.campaign.mission).toBe(2);
        expect(restored.campaign.carryOver).toEqual({ veterans: [1], stockpile: { steel: 20, concrete: 15 } });
        expect(restored.campaign.evacueeState).toEqual({ rescued: 14, total: 20 });
        expect(restored.campaign.townContracts).toHaveLength(1);
        expect(restored.campaign.codexUnlocks).toContain("basel-tin-1956-B");
    });

    test("migrates online lockstep v1 save preserving rulesHash and stateHash lineage", () => {
        const raw = readFixture("online-lockstep-v1.save.json");
        const world = new World();
        const restored = deserializeMatch(raw, { world });
        expect(restored.version).toBe(SAVE_FORMAT_VERSION);
        expect(restored.rulesHash).toBe("rules-sha-classic-001");
        expect(restored.envelope.stateHash).toBe("abc123def456");
        expect(restored.commandQueue.size()).toBe(1);
    });

    test("loads 2050 scenario v2 save preserving carrier, asteroid, sabotage, blockade, ERF choice and customRulesPatch", () => {
        const raw = readFixture("scenario-2050-v2.save.json");
        const world = new World();
        const restored = deserializeMatch(raw, { world });
        expect(restored.version).toBe(SAVE_FORMAT_VERSION);
        expect(restored.era).toBe("2050");
        expect(restored.campaign.erfChoice).toBe("2050-A");
        expect(restored.campaign.carrierDeckBindings).toEqual([{ carrierId: 10, embarkedIds: [1] }]);
        expect(restored.campaign.asteroidSeams).toEqual([{ id: "asteroid-seam-1", resources: ["steel", "copper"], x: 30, y: 30 }]);
        expect(restored.campaign.sabotageStates).toEqual([{ buildingId: 20, switchOffRemainingMs: 60000, bypassRigAttached: true }]);
        expect(restored.campaign.blockadeStates).toEqual([{ townId: "harbour-south", crystalDependent: true, seaLaneBlocked: true }]);
        expect(restored.rulesHash).toBe("rules-sha-2050-custom-99");
        expect(restored.customRulesPatch).toEqual({ unitSpeedScale: 3.1, supply: { baseRadius: 6 } });
        expect(restored.bolideCraters).toEqual([{ x: 30, y: 30, radius: 3 }]);
    });

    test("migrates classic v1 replay and map fixtures to current format", () => {
        const replayRaw = readFixture("classic-replay-v1.replay.json");
        const migratedReplay = migrateReplay(replayRaw);
        expect(migratedReplay.version).toBe(REPLAY_FORMAT_VERSION);
        const parsedReplay = parseReplay(replayRaw);
        expect(parsedReplay.era).toBe("classic");
        expect(parsedReplay.rulesHash).toBe("rules-sha-classic-001");
        expect(parsedReplay.commands).toHaveLength(1);

        const mapRaw = readFixture("classic-map-v1.map.json");
        const migratedMap = migrateMap(mapRaw);
        expect(migratedMap.version).toBe(MAP_FORMAT_VERSION);
        const loadedMap = loadMapFile(mapRaw);
        expect(loadedMap.era).toBe("classic");
        expect(loadedMap.tileMap.width).toBe(4);
        expect(loadedMap.tileMap.height).toBe(4);
        expect(loadedMap.bolideCraters).toEqual([]);
    });
});

describe("E10 envelope immutability, checksum integrity & era isolation", () => {
    test("stamps immutable customRulesPatch snapshot unaffected by subsequent live mutations", () => {
        Entity.nextId = 1;
        const world = new World();
        const unit = world.createEntity();
        unit.addComponent(new TransformComponent(10, 20, 0));
        unit.addComponent(new UnitComponent("a-1950-line-tank", "factionA", 500));
        world.refreshEntity(unit);

        const livePatch = { unitSpeedScale: 2.5, supply: { baseRadius: 7 } };
        const json = serializeMatch({
            world,
            seed: 42,
            era: "classic",
            rulesHash: "sha-v1",
            customRulesPatch: livePatch,
            stateHash: "deadbeef"
        });

        // Mutate the caller's object after saving (simulating V1 -> V2 edit in UI)
        livePatch.unitSpeedScale = 9.9;
        livePatch.supply.baseRadius = 99;

        const restored = deserializeMatch(json, { world: new World() });
        expect(restored.rulesHash).toBe("sha-v1");
        expect(restored.customRulesPatch).toEqual({ unitSpeedScale: 2.5, supply: { baseRadius: 7 } });
        expect(restored.envelope.checksum).toMatch(/^[0-9a-f]{16}$/);
    });

    test("round-trips stamped envelopes for replays and maps with deterministic checksums", () => {
        const recorder = new ReplayRecorder({
            seed: 555,
            era: "2050",
            rulesHash: "sha-2050",
            customRulesPatch: { friendlyFire: false },
            campaign: { erfChoice: "2050-B" }
        });
        recorder.finish({ finalTick: 10, finalHash: "cafe0123" });
        const replayJson = recorder.toJSON();
        const parsed = parseReplay(replayJson);
        expect(parsed.era).toBe("2050");
        expect(parsed.campaign.erfChoice).toBe("2050-B");
        expect(parsed.customRulesPatch).toEqual({ friendlyFire: false });
        expect(parsed.envelope.checksum).toHaveLength(16);

        const tileMap = new TileMap({ width: 4, height: 4, tileSize: 48, biome: "winter" });
        const mapJson = saveMapFile({
            tileMap,
            era: "2050",
            rulesHash: "sha-map-1",
            customRulesPatch: { tileSize: 48 },
            campaign: { chapter: "reclamation-war", mission: 1 }
        });
        const loaded = loadMapFile(mapJson);
        expect(loaded.era).toBe("2050");
        expect(loaded.rulesHash).toBe("sha-map-1");
        expect(loaded.customRulesPatch).toEqual({ tileSize: 48 });
        expect(loaded.envelope.checksum).toBe(computePayloadChecksum({
            width: 4,
            height: 4,
            tileSize: 48,
            biome: "winter",
            layers: JSON.parse(mapJson).layers,
            resources: [],
            stripMines: [],
            dieselSeeps: [],
            marineOilSeeps: [],
            wildHerds: [],
            blossomTrees: [],
            bolideCraters: [],
            startingPositions: [],
            props: [],
            neutralBuildings: [],
            meta: null
        }));
    });

    test("maps retain roaming herds while empty maps keep the legacy payload", () => {
        const tileMap = new TileMap({ width: 4, height: 4 });
        const roamingHerds = [{ x: 2, y: 2, animalCount: 6 }];
        expect(JSON.parse(saveMapFile({ tileMap }))).not.toHaveProperty("roamingHerds");
        expect(loadMapFile(saveMapFile({ tileMap, roamingHerds })).roamingHerds).toEqual(roamingHerds);
    });

    test("detects checksum mismatch on tampered saves, replays and maps", () => {
        const raw = JSON.parse(readFixture("scenario-2050-v2.save.json"));
        raw.match.pollution = 99;
        expect(() => deserializeMatch(JSON.stringify(raw), { world: new World() })).toThrow(FormatDurabilityError);
        try {
            deserializeMatch(JSON.stringify(raw), { world: new World() });
        } catch (err) {
            expect(err.code).toBe(FORMAT_ERROR_CODES.CHECKSUM_MISMATCH);
            expect(formatUserRefusal(err)).toMatch(/integrity check|checksum mismatch/i);
        }

        const replay = JSON.parse(new ReplayRecorder({ seed: 10 }).toJSON());
        replay.seed = 999;
        expect(() => parseReplay(replay)).toThrow(/checksum mismatch/i);

        const mapJson = JSON.parse(saveMapFile({ tileMap: new TileMap({ width: 2, height: 2 }) }));
        mapJson.biome = "desert";
        expect(() => loadMapFile(JSON.stringify(mapJson))).toThrow(/checksum mismatch/i);
    });

    test("rejects truncated/corrupt JSON, future versions, unknown eras, and cross-era contamination", () => {
        const world = new World();
        expect(() => deserializeMatch("{truncated", { world })).toThrow(FormatDurabilityError);
        try {
            deserializeMatch("", { world });
        } catch (err) {
            expect(err.code).toBe(FORMAT_ERROR_CODES.CORRUPT_JSON);
            expect(formatUserRefusal(err)).toMatch(/empty or truncated/i);
        }

        try {
            deserializeMatch(JSON.stringify({ version: 99, world: { entities: [] } }), { world });
        } catch (err) {
            expect(err.code).toBe(FORMAT_ERROR_CODES.UNSUPPORTED_VERSION);
            expect(formatUserRefusal(err)).toMatch(/newer version/i);
        }

        const crossEraSave = {
            version: 1,
            seed: 1,
            world: {
                tick: 0,
                simTimeMs: 0,
                nextEntityId: 2,
                entities: [{
                    id: 1,
                    active: true,
                    components: {
                        UnitComponent: { unitType: "c-2050-sabotage-team", faction: "factionC", cost: 100 }
                    }
                }]
            },
            meta: { era: "classic" }
        };
        expect(() => migrateSave(crossEraSave)).toThrow(/cross-era/i);

        const classicIn2050 = {
            version: 1,
            seed: 1,
            world: {
                tick: 0,
                simTimeMs: 0,
                nextEntityId: 2,
                entities: [{
                    id: 1,
                    active: true,
                    components: {
                        UnitComponent: { unitType: "a-1950-line-tank", faction: "factionA", cost: 100 }
                    }
                }]
            },
            meta: { era: "2050" }
        };
        expect(() => migrateSave(classicIn2050)).toThrow(/cross-era/i);
    });

    test("strips prototype-pollution keys during safe JSON parsing", () => {
        const poisoned = "{\"version\":1,\"seed\":7,\"__proto__\":{\"polluted\":true},\"world\":{\"tick\":0,\"entities\":[]},\"meta\":{\"constructor\":{\"prototype\":{\"bad\":true}}}}";
        const migrated = migrateSave(poisoned);
        expect(({}).polluted).toBeUndefined();
        expect(Object.prototype.hasOwnProperty.call(migrated, "__proto__")).toBe(false);
        expect(migrated.meta).toEqual({});
    });

    test("ERF persistent profile inheritance defaults undecided to 2050-B and records explicit choices", () => {
        expect(getInheritedErfChoice(null)).toBe("2050-B");
        expect(getInheritedErfChoice({ erfChoice: "undecided" })).toBe("2050-B");
        const told = recordErfChoice({}, "2050-A");
        expect(getInheritedErfChoice(told)).toBe("2050-A");
        const quiet = recordErfChoice(told, "2050-B");
        expect(getInheritedErfChoice(quiet)).toBe("2050-B");
        expect(() => recordErfChoice({}, "2050-C")).toThrow(/Invalid ERF story choice/i);
    });
});
