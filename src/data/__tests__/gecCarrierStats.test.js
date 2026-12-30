/**
 * @jest-environment node
 */
import fs from "fs";
import path from "path";
import { World } from "../../ecs/World.js";
import { EntityFactory } from "../../ecs/EntityFactory.js";
import { HealthComponent, MovementComponent, UnitComponent } from "../../ecs/Component.js";
import { DATA_FILES } from "../gameData.js";
import { validateGameData } from "../dataValidation.js";

const DATA_DIR = path.resolve(process.cwd(), "public/assets/data");
const readData = (name) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, `${name}.json`), "utf8"));
const loadAll = () => Object.fromEntries(DATA_FILES.map((name) => [name, readData(name)]));

describe("GEC Turboprop Carrier faction stats (SC-U33)", () => {
    test("aircraft-carrier defines valid tier-4 naval stats for Faction C within NV01/DS20 bands", () => {
        const raw = loadAll();
        expect(validateGameData(raw)).toEqual([]);

        const carrier = raw.units["aircraft-carrier"];
        expect(carrier).toBeDefined();
        expect(carrier.movementClass).toBe("naval");
        expect(carrier.armour).toBe("naval");
        expect(carrier.tier).toBe(4);
        expect(carrier.prerequisites).toContain("naval-yard");
        expect(carrier.size).toEqual({ length: 10, width: 3 });

        const gec = carrier.factionOverrides?.factionC;
        expect(gec).toBeDefined();
        expect(gec.name).toBe("GEC Turboprop Carrier");
        expect(gec.spriteId).toBe("c-aircraft-carrier");
        expect(gec.voiceSet).toBe("gec-naval");
        expect(gec.health).toBeGreaterThanOrEqual(1300);
        expect(gec.health).toBeLessThanOrEqual(1700);
        expect(gec.cost).toBeGreaterThanOrEqual(2600);
        expect(gec.cost).toBeLessThanOrEqual(3200);
        expect(gec.speed).toBeGreaterThanOrEqual(10);
        expect(gec.speed).toBeLessThanOrEqual(14);
        expect(gec.abilities?.floatingAirfield).toBe(true);
        expect(gec.abilities?.aircraftCapacity).toBe(4);
        expect(gec.tooltip?.role).toBeTruthy();
        expect(gec.tooltip?.strongAgainst).toBeTruthy();
        expect(gec.tooltip?.weakAgainst).toBeTruthy();
    });

    test("EntityFactory spawns a Faction C aircraft-carrier with GEC Turboprop Carrier stats", () => {
        const raw = loadAll();
        const base = raw.units["aircraft-carrier"];
        const gec = base.factionOverrides.factionC;
        const resolved = { ...base, ...gec, id: "aircraft-carrier", weaponStats: raw.weapons[base.weapon] || null };

        const gameData = {
            getUnitInfo: (id, faction) => {
                const def = raw.units[id];
                if (!def) return null;
                const ov = faction ? def.factionOverrides?.[faction] : null;
                return ov ? { id, ...def, ...ov, weaponStats: raw.weapons[def.weapon] || null } : { id, ...def, weaponStats: raw.weapons[def.weapon] || null };
            },
            getBuildingInfo: (id) => (raw.buildings[id] ? { id, ...raw.buildings[id] } : null),
            getFactionColor: () => 0x4488cc,
            getRules: () => raw.rules,
            getUnitSpeedScale: () => raw.rules.unitSpeedScale || 2.8,
            getPlaceholderTexture: null
        };
        const world = new World();
        const factory = new EntityFactory(world, gameData, null, { headless: true });
        const entity = factory.createUnit("aircraft-carrier", 240, 240, "factionC");

        expect(resolved.name).toBe("GEC Turboprop Carrier");
        expect(resolved.abilities?.floatingAirfield).toBe(true);
        expect(resolved.abilities?.aircraftCapacity).toBe(4);
        expect(entity).toBeDefined();
        expect(entity.getComponent(UnitComponent)?.unitType).toBe("aircraft-carrier");
        expect(entity.getComponent(MovementComponent)?.movementClass).toBe("naval");
        expect(entity.getComponent(HealthComponent)?.maxHealth).toBeGreaterThanOrEqual(1300);
        expect(entity.getComponent(HealthComponent)?.maxHealth).toBeLessThanOrEqual(1700);
    });
});
