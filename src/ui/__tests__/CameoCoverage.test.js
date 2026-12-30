/**
 * Coverage and rendering tests for UI23: every buildable building, unit, line,
 * and upgrade across all 3 factions must resolve to a real cameo with valid
 * sprite.json and artwork, and BaseControls must render `.ui-cameo` tiles with
 * resource-icon costs rather than text lists.
 */

import fs from "node:fs";
import path from "node:path";
import * as PIXI from "pixi.js";
import { CommandSystem } from "../../core/CommandSystem.js";
import { resolveWeapons } from "../../data/dataValidation.js";
import { FACTION_IDS, normalizeDefinitions, rosterForFaction } from "../../data/gameData.js";
import { deliverAt } from "../../game/baseStocks.js";
import { createMatchState } from "../../game/matchState.js";
import { TileMap } from "../../map/TileMap.js";
import { BaseBuildingSystem } from "../../ecs/building/BaseBuildingSystem.js";
import { BuildingProgressSystem } from "../../ecs/building/BuildingProgressSystem.js";
import { EntityFactory } from "../../ecs/EntityFactory.js";
import { PathfindingSystem } from "../../ecs/PathfindingSystem.js";
import { BaseStockSystem } from "../../ecs/economy/BaseStockSystem.js";
import { PowerSystem } from "../../ecs/economy/PowerSystem.js";
import { World } from "../../ecs/World.js";
import { BaseControls } from "../BaseControls.js";
import { resolveCameoId } from "../cameoAtlas.js";

const read = (name) => JSON.parse(fs.readFileSync(`public/assets/data/${name}.json`, "utf8"));
const rules = read("rules");
const buildingDefs = normalizeDefinitions(read("buildings"));
const unitDefs = normalizeDefinitions(read("units"));
const availableCameos = new Set(
    fs.readdirSync("art/cameos", { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name)
);

function hasValidFrames(cameoId) {
    const dir = path.join("art", "cameos", cameoId);
    const metaFile = path.join(dir, "sprite.json");
    if (!fs.existsSync(metaFile)) return false;
    const meta = JSON.parse(fs.readFileSync(metaFile, "utf8"));
    if (!Array.isArray(meta.size) || meta.size[0] !== 144 || meta.size[1] !== 108) return false;
    return fs.existsSync(path.join(dir, "draw.js")) || fs.existsSync(path.join(dir, "idle", "0-0.png"));
}

test("every buildable building, unit, line and upgrade has a valid 144x108 cameo for all 3 factions", () => {
    const missing = [];
    for (const faction of FACTION_IDS) {
        const buildings = rosterForFaction(buildingDefs.values(), faction, "buildings");
        for (const def of buildings) {
            if (def.buildable === false) continue;
            const cameoId = resolveCameoId(faction, def.id, def, availableCameos);
            if (!cameoId || !hasValidFrames(cameoId)) missing.push(`${faction} building ${def.id}`);
        }
        const units = rosterForFaction(unitDefs.values(), faction, "units");
        for (const def of units) {
            if (def.id === "civilian" || def.buildable === false) continue;
            const cameoId = resolveCameoId(faction, def.id, def, availableCameos);
            if (!cameoId || !hasValidFrames(cameoId)) missing.push(`${faction} unit ${def.id}`);
        }
        for (const lineId of Object.keys(rules.lines || {})) {
            const cameoId = resolveCameoId(faction, lineId, null, availableCameos);
            if (!cameoId || !hasValidFrames(cameoId)) missing.push(`${faction} line ${lineId}`);
        }
        for (const upgradeId of Object.keys(rules.upgrades || {})) {
            const cameoId = resolveCameoId(faction, upgradeId, null, availableCameos);
            if (!cameoId || !hasValidFrames(cameoId)) missing.push(`${faction} upgrade ${upgradeId}`);
        }
    }
    expect(missing).toEqual([]);
});

test("BaseControls renders thumbnail cameo tiles with canvas art and resource-icon costs", () => {
    const T = 48;
    const bDefs = resolveWeapons(normalizeDefinitions(read("buildings")), new Map());
    const uDefs = resolveWeapons(normalizeDefinitions(read("units")), new Map());
    const world = new World();
    const tileMap = new TileMap({ width: 64, height: 64, tileSize: T });
    const match = createMatchState({ startingResources: { food: 25, concrete: 40, steel: 35, "dirty-energy": 12 } });
    const entityFactory = new EntityFactory(world, {
        getBuildingInfo: (id) => bDefs.get(id),
        getUnitInfo: (id) => uDefs.get(id),
        getPlaceholderTexture: () => PIXI.Texture.EMPTY,
        getTileSize: () => T,
        getFactionColor: () => 0xffffff
    });
    const power = new PowerSystem(world, { buildingDefs: bDefs, tileSize: T, match, rules });
    const progress = new BuildingProgressSystem(world, { match, tileSize: T, buildingDefs: bDefs });
    const stocks = new BaseStockSystem(world, { match, tileSize: T, buildingDefs: bDefs });
    const base = new BaseBuildingSystem(world, { match, tileMap, entityFactory, buildingDefs: bDefs, unitDefs: uDefs, rules, power, progress });
    for (const sys of [new PathfindingSystem(world, tileMap), progress, stocks, power, base]) world.addSystem(sys);

    const selectionSystem = { selectedEntities: new Set(), toolActive: false };
    const controls = new BaseControls({
        application: { addToLayer: jest.fn(), view: null },
        camera: { screenWidth: 800, screenHeight: 600, screenToWorld: () => ({ x: 4 * T, y: 12 * T }) },
        world,
        tileMap,
        base,
        power,
        progress,
        transport: { lines: new Map(), flows: new Map() },
        commandSystem: new CommandSystem({ defaultPlayerId: "factionA" }),
        selectionSystem,
        faction: "factionA"
    });
    selectionSystem.selectedEntities.add(base.putUp("hq", "factionA", { tx: 2, ty: 10, width: 5, height: 5 }));
    controls.refresh();

    const powerTile = document.querySelector("[data-building=coal-power-station]");
    expect(powerTile).not.toBeNull();
    expect(powerTile.classList.contains("ui-cameo")).toBe(true);
    expect(powerTile.querySelector("canvas.ui-cameo__art")).not.toBeNull();
    expect(powerTile.querySelectorAll("[data-resource]").length).toBeGreaterThan(0);

    const lineThumbs = document.querySelectorAll(".base-line__thumb");
    expect(lineThumbs.length).toBe(Object.keys(rules.lines).length);

    controls.destroy();
    document.body.replaceChildren();
});

test("BaseControls tooltips show other-base stock and refresh when local deliveries arrive (UI54)", () => {
    const T = 48;
    const bDefs = resolveWeapons(normalizeDefinitions(read("buildings")), new Map());
    const uDefs = resolveWeapons(normalizeDefinitions(read("units")), new Map());
    const world = new World();
    const tileMap = new TileMap({ width: 80, height: 80, tileSize: T });
    const match = createMatchState({ startingResources: { food: 0, concrete: 0, steel: 0, "dirty-energy": 0, "clean-energy": 0 } });
    const entityFactory = new EntityFactory(world, {
        getBuildingInfo: (id) => bDefs.get(id),
        getUnitInfo: (id) => uDefs.get(id),
        getPlaceholderTexture: () => PIXI.Texture.EMPTY,
        getTileSize: () => T,
        getFactionColor: () => 0xffffff
    });
    const power = new PowerSystem(world, { buildingDefs: bDefs, tileSize: T, match, rules });
    const progress = new BuildingProgressSystem(world, { match, tileSize: T, buildingDefs: bDefs });
    const stocks = new BaseStockSystem(world, { match, tileSize: T, buildingDefs: bDefs });
    const base = new BaseBuildingSystem(world, { match, tileMap, entityFactory, buildingDefs: bDefs, unitDefs: uDefs, rules, power, progress });
    for (const sys of [new PathfindingSystem(world, tileMap), progress, stocks, power, base]) world.addSystem(sys);

    const selectionSystem = { selectedEntities: new Set(), toolActive: false };
    const controls = new BaseControls({
        application: { addToLayer: jest.fn(), view: null },
        camera: { screenWidth: 800, screenHeight: 600, screenToWorld: () => ({ x: 4 * T, y: 12 * T }) },
        world,
        tileMap,
        base,
        power,
        progress,
        transport: { lines: new Map(), flows: new Map() },
        commandSystem: new CommandSystem({ defaultPlayerId: "factionA" }),
        selectionSystem,
        faction: "factionA"
    });
    const hq1 = base.putUp("hq", "factionA", { tx: 2, ty: 10, width: 5, height: 5 });
    base.putUp("power", "factionA", { tx: 8, ty: 10, width: 2, height: 2 });
    base.putUp("hq", "factionA", { tx: 50, ty: 50, width: 5, height: 5 });
    world.update(1 / 15);
    deliverAt(match, "factionA", 52 * T, 52 * T, "steel", 238);

    selectionSystem.selectedEntities.add(hq1);
    controls.refresh();

    const powerTile = document.querySelector("[data-building=coal-power-station]");
    expect(powerTile.getAttribute("aria-description")).toContain("Steel 0 of 12, 238 in other bases");
    expect(powerTile.querySelector("[data-resource=steel]").classList.contains("is-missing")).toBe(true);
    expect(powerTile.textContent).not.toContain("!");

    const refineryTile = document.querySelector("[data-building=ore-works]");
    expect(refineryTile).not.toBeNull();
    expect(refineryTile.getAttribute("aria-description")).toContain("Dirty energy 0 of 4");
    expect(refineryTile.getAttribute("aria-description")).not.toMatch(/Dirty energy[^\n]*in other bases/);

    deliverAt(match, "factionA", 4 * T, 12 * T, "steel", 12);
    controls.refresh();

    const powerTileAfter = document.querySelector("[data-building=coal-power-station]");
    expect(powerTileAfter.querySelector("[data-resource=steel]").classList.contains("is-missing")).toBe(false);
    expect(powerTileAfter.getAttribute("aria-description")).toContain("Steel 12 of 12, 238 in other bases");

    controls.destroy();
    document.body.replaceChildren();
});
