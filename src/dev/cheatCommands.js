import { FACTION_IDS, RESOURCE_IDS, producerCapabilityForUnit } from "../data/gameData.js";
import { COMMAND_TYPES } from "../core/CommandSystem.js";
import { toFixed } from "../core/fixedPoint.js";
import { FuelComponent } from "../ecs/supply/fuel.js";
import { BuildingComponent, CombatComponent, CommandComponent, HealthComponent, MovementComponent, TransformComponent, UnitComponent } from "../ecs/Component.js";
import { FarmComponent } from "../ecs/ResourceComponents.js";
import { isUnitProducerBuilding } from "../ecs/building/rallyPoints.js";
import { recomputeBuildingPartGroups } from "../ecs/building/BuildingParts.js";
import { STANCE_LIST, normalizeStance } from "../ecs/combat/stances.js";
import { setEntityVeterancyRank } from "../ecs/combat/veterancy.js";
import { SPECIES } from "../game/livestock.js";
import { addCredits, addFactionResource, addPollution, getMatchSmogTier, MIN_SPEED, MAX_SPEED } from "../game/matchState.js";
import { resolveSideId, factionOfSide } from "../game/players.js";
import { getDayNightClock, getRoundSteps } from "../game/dayNight.js";
import { addUpgrade } from "../game/upgrades.js";
import { isPumpingRig } from "../ecs/economy/NetworkLines.js";
import { canEndLine, resolveForFaction } from "../data/capabilities.js";
import { surrenderSide } from "../game/winConditions.js";
import { WIND_DIRECTIONS, WIND_STRENGTHS, getWind } from "../map/wind.js";
import { WEATHER_KINDS } from "../map/weather.js";
import { climateInitialWetState } from "../map/wetGround.js";
import { applyExplosionGroundMark, applyFireGroundMark } from "../map/shelledAndBurntGround.js";
import { applyCrystalSpreadWarning, seedInitialCrystalGround } from "../map/crystalGround.js";
import { GROW_DIRECTIONS, TILE_FLAGS } from "../map/TileMap.js";
import { generateCampaignGround } from "../map/growMap.js";
import { TERRAIN } from "../map/TileMap.js";
import { TrainComponent } from "../ecs/economy/TransportSystem.js";
import { createConsistSpecs, consistTravelBounds } from "../ecs/economy/trainConsist.js";
import { setLineFixedWagons } from "../game/lineOrders.js";
import { ContainerQuayComponent } from "../ecs/building/containerQuay.js";
import { WATER_DEPTH } from "../map/TileMap.js";
import { basesOf } from "../game/baseStocks.js";
import { SinkingShipComponent } from "../ecs/combat/navalCombat.js";
import { checkPlace, freeStands, nearestPlace, ownId, parkAt, putFinished, reasonOf, takeWords } from "./cheatPlacement.js";
import { sinkDurationForShip } from "../ecs/combat/shipWrecks.js";

/**
 * Commands for the developer cheat console. Pure logic, no DOM.
 *
 * Each command gets the running match scene (a GameScene) and its arguments,
 * and returns the line to print. Wrong input throws a CheatError.
 */

export const MAX_SPAWN = 50;
const MAX_CREDITS = 1e9;

export class CheatError extends Error {}

function parseNumber(text, { name, min, max, integer = false }) {
    const value = text === undefined || text === "" ? NaN : Number(text);
    if (!Number.isFinite(value) || value < min || value > max || (integer && !Number.isInteger(value))) {
        throw new CheatError(`${name} must be a ${integer ? "whole " : ""}number from ${min} to ${max}`);
    }
    return value;
}

/** `a`, `b`, `c`, `player1`..`player8`, or a full faction id; the default is the first faction. */
function parseFaction(text, match = null) {
    if (text === undefined) return match ? resolveSideId(match, FACTION_IDS[0]) : FACTION_IDS[0];
    const wanted = text.toLowerCase();
    if (match?.players) {
        const byPlayer = match.players.find((p) => p.id.toLowerCase() === wanted);
        if (byPlayer) return byPlayer.id;
    }
    const id = FACTION_IDS.find((f) => f.toLowerCase() === wanted || f.toLowerCase() === `faction${wanted}`);
    if (!id) throw new CheatError(`Unknown faction "${text}". Use one of: ${FACTION_IDS.join(", ")}`);
    return match ? resolveSideId(match, id) : id;
}

/** `on` / `off`, or flip the current value when left out. */
function parseSwitch(text, current) {
    if (text === undefined) return !current;
    const value = text.toLowerCase();
    if (value === "on") return true;
    if (value === "off") return false;
    throw new CheatError(`Expected "on" or "off", got "${text}"`);
}

/** The side's own version of a general name, or the name itself after the word `raw`. */
function resolveOwn(scene, id, kind, side, raw) {
    const defs = kind === "units" ? scene.base?.unitDefs : scene.base?.buildingDefs;
    if (raw) return id;
    const own = ownId(id, kind, side, scene.match, defs);
    if (!own) throw new CheatError(`${side} has no ${id}. Add "raw" to get the general one all the same.`);
    return own;
}

const named = (id, asked) => (id === asked ? id : `${id} (its own ${asked})`);

/** The middle of the screen as a tile, moved by an offset such as `-3,2`. */
function tileInView(scene, offsetArg, tileSize) {
    const { camera } = scene.services;
    const centre = camera.screenToWorld(camera.screenWidth / 2, camera.screenHeight / 2);
    if (offsetArg === undefined || offsetArg === "") return { tx: Math.floor(centre.x / tileSize), ty: Math.floor(centre.y / tileSize), isChosen: false };
    const match = /^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(offsetArg);
    if (!match) throw new CheatError(`Offset must look like -3,2 or 4,0, got "${offsetArg}"`);
    return { tx: Math.floor(centre.x / tileSize + Number(match[1])), ty: Math.floor(centre.y / tileSize + Number(match[2])), isChosen: true };
}

/** Bring a place on the map, in tiles, to the middle of the screen. */
function showTile(scene, tx, ty) {
    const camera = scene.services?.camera ?? scene.camera;
    const tileSize = scene.tileMap?.tileSize ?? 48;
    camera.centerOn(tx * tileSize, ty * tileSize);
    camera.setPosition(camera.targetX, camera.targetY);
    scene.terrainRenderer?.updateViewport?.({ x: camera.x, y: camera.y, width: camera.screenWidth / camera.scale, height: camera.screenHeight / camera.scale });
}

/** A finished building where nobody asks whether it may stand there. */
function buildAnywhere(scene, buildingId, side, offsetArg) {
    const { camera } = scene.services;
    const centre = camera.screenToWorld(camera.screenWidth / 2, camera.screenHeight / 2);
    const tileSize = scene.services.gameData.getTileSize?.() ?? scene.tileMap?.tileSize ?? 48;
    let placeX = centre.x + 110;
    let placeY = centre.y + 10;
    if (offsetArg !== undefined && offsetArg !== "") {
        const match = /^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(offsetArg);
        if (!match) throw new CheatError(`Offset must look like -3,2 or 4,0, got "${offsetArg}"`);
        placeX = centre.x + Number(match[1]) * tileSize;
        placeY = centre.y + Number(match[2]) * tileSize;
    }
    const entity = scene.entityFactory.createBuilding(buildingId, placeX, placeY, side);
    if (!entity) throw new CheatError(`Could not place building "${buildingId}"`);
    const building = entity.getComponent(BuildingComponent);
    if (building) {
        building.constructing = false;
        building.constructionProgress = 1;
        if (scene.tileMap && building.blocksGround !== false) {
            const width = Math.max(1, Math.round((building.footprintWidth || tileSize) / tileSize));
            const height = Math.max(1, Math.round((building.footprintHeight || tileSize) / tileSize));
            const tx = Math.round(placeX / tileSize - width / 2);
            const ty = Math.round(placeY / tileSize - height / 2);
            scene.tileMap.setBuildingOccupancy(entity.id, tx, ty, width, height);
        }
    }
    return entity;
}

/** A finished building by the player's rules: at the place that was asked for, or else at the nearest good one. */
function buildByRules(scene, id, side, offsetArg) {
    const { base } = scene;
    const { tx, ty, isChosen } = tileInView(scene, offsetArg, base.tileMap.tileSize);
    const { width = 1, height = 1 } = base.buildingDefs.get(id) ?? {};
    const [left, top] = [tx - Math.floor(width / 2), ty - Math.floor(height / 2)];
    const check = isChosen ? checkPlace(base, side, id, left, top) : nearestPlace(base, side, id, left, top);
    if (!check) throw new CheatError(`There is no good place for ${id} near the middle of the screen. Add "force" to skip the rules.`);
    if (!check.valid) throw new CheatError(`${id} can't stand there: ${reasonOf(check)} Add "force" to skip the rules.`);
    const entity = putFinished(base, side, id, check);
    if (!entity) throw new CheatError(`Could not place building "${id}"`);
    return { entity, at: `at tile ${check.footprint.tx},${check.footprint.ty}` };
}

/**
 * What `expand` puts up, the main building first: [general id, its place from the main one's corner]. Parts that the
 * side doesn't have are left out, and a part that can't stand at its place takes the nearest one where it may.
 */
const EXPANSIONS = Object.freeze({
    airfield: { room: [-7, -4, 20, 11], parts: [["airfield", 0, 0], ["runway-piece", -3, 0], ["runway-piece", 5, 0], ["runway-piece", -6, 0], ["runway-piece", 8, 0], ["airfield-hangar", 0, -3], ["control-tower", 4, 3], ["bomb-store", -3, 3], ["open-stand", 4, -2], ["helipad", 0, 3]] },
    station: { room: [-5, -4, 13, 9], parts: [["rail-station", 0, 0], ["platform-piece", -3, 0], ["platform-piece", 3, 0], ["rail-siding", 0, 2], ["rail-ramp", 3, -2]] },
    yard: { parts: [["naval-yard", 0, 0], ["slipway-piece", 2, 4], ["slipway-piece", 2, 6], ["dry-dock", 6, 0], ["harbour-crane", -2, 0], ["torpedo-store", -2, 2]] },
    pier: { parts: [["pier", 0, 0], ["pier-berth", 0, 6], ["harbour-crane", 2, 0]] },
    harbour: { parts: [["naval-yard", 0, 0], ["slipway-piece", 2, 4], ["slipway-piece", 2, 6], ["dry-dock", 6, 0], ["harbour-crane", -2, 0], ["torpedo-store", -2, 2], ["pier", 10, 0], ["pier-berth", 10, 6]] }
});
/** How far from its place a part may move, in tiles. */
const PART_REACH = 12;

/** An airfield, station or harbour with its parts, where a player could have built it. */
function expandByRules(scene, kind, side, offsetArg) {
    const { base } = scene;
    const { room = null, parts } = EXPANSIONS[kind];
    const isCoast = offsetArg === "coast";
    const view = tileInView(scene, isCoast ? undefined : offsetArg, base.tileMap.tileSize);
    const own = (id) => ownId(id, "buildings", side, scene.match, base.buildingDefs);
    const mainId = own(parts[0][0]);
    if (!mainId) throw new CheatError(`${side} has no ${parts[0][0]}.`);
    const isFree = (left, top, width, height) => {
        for (let y = top; y < top + height; y++) {
            for (let x = left; x < left + width; x++) {
                if (base.tileMap.getTerrain(x, y) !== TERRAIN.GROUND || base.tileMap.getBuildingAt(x, y) !== 0 || base.tileMap.getElevation(x, y) !== 0) return false;
            }
        }
        return true;
    };
    const suits = room ? ({ tx, ty }) => isFree(tx + room[0], ty + room[1], room[2], room[3]) : undefined;
    const main = (suits && nearestPlace(base, side, mainId, view.tx, view.ty, { suits })) || nearestPlace(base, side, mainId, view.tx, view.ty);
    if (!main) {
        const check = checkPlace(base, side, mainId, view.tx, view.ty);
        throw new CheatError(`There is no good place for ${mainId} near here: ${reasonOf(check)} Look at another place, or add "force" to skip the rules.`);
    }
    putFinished(base, side, mainId, main);
    const placed = [mainId];
    const missing = [];
    for (const [id, dx, dy] of parts.slice(1)) {
        const partId = own(id);
        if (!partId) continue;
        const place = nearestPlace(base, side, partId, main.footprint.tx + dx, main.footprint.ty + dy, { reach: PART_REACH });
        if (place) {
            putFinished(base, side, partId, place);
            placed.push(partId);
        } else missing.push(partId);
    }
    const { tx, ty, width, height } = main.footprint;
    return { centre: { tx: tx + width / 2, ty: ty + height / 2 }, text: `${placed.join(", ")}${missing.length > 0 ? `; no room for ${missing.join(", ")}` : ""}` };
}

export const COMMANDS = {
    spawn: {
        usage: "spawn <unit> [count] [a|b|c] [dx,dy] [raw]",
        help: "Spawn units in the middle of the screen (optional tile offset dx,dy). A general name such as main-tank gives the side's own unit; raw keeps the general one",
        run(scene, args) {
            const { raw, rest: [asked, count = "1", faction, offsetArg] } = takeWords(args, "raw");
            const ids = scene.services.gameData.getAvailableUnits().map((unit) => unit.id);
            if (!ids.includes(asked)) {
                throw new CheatError(`${asked ? `Unknown unit "${asked}"` : "Which unit?"}. Units: ${ids.join(", ")}`);
            }
            const n = parseNumber(count, { name: "count", min: 1, max: MAX_SPAWN, integer: true });
            const side = parseFaction(faction, scene.match);
            const unitId = resolveOwn(scene, asked, "units", side, raw);
            let offset = null;
            if (offsetArg !== undefined && offsetArg !== "") {
                const match = /^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(offsetArg);
                if (!match) throw new CheatError(`Offset must look like -3,0 or 4.5,0, got "${offsetArg}"`);
                offset = { x: Number(match[1]), y: Number(match[2]) };
            }
            // Aircraft take free stands at their airfield, unless a place was asked for; the others fly
            const stands = offset ? [] : freeStands(scene, unitId, n, side);
            for (const stand of stands) parkAt(scene.entityFactory.createPlayerUnit(unitId, stand.x, stand.y, side), stand);
            const others = n - stands.length;
            const spawned = others === 0 ? [] : offset
                ? scene.spawnUnits(unitId, others, side, offset)
                : scene.spawnUnits(unitId, others, side);
            const parked = stands.length > 0 ? `, ${stands.length} on stands` : "";
            return `Spawned ${stands.length + spawned.length} x ${named(unitId, asked)} for ${side}${parked}`;
        }
    },
    stance: {
        usage: `stance <${STANCE_LIST.join("|")}> [a|b|c]`,
        help: "Set engagement stance for all combat units of a side",
        run(scene, [stanceArg, faction]) {
            const stance = normalizeStance(String(stanceArg || "").toLowerCase());
            if (!STANCE_LIST.includes(stance)) {
                throw new CheatError(`Unknown stance "${stanceArg}". Use one of: ${STANCE_LIST.join(", ")}`);
            }
            const side = parseFaction(faction, scene.match);
            const ids = [];
            for (const entity of scene.world.entities) {
                if (!entity?.active || entity.destroyed) continue;
                const unit = entity.getComponent(UnitComponent);
                if (!unit || !entity.hasComponent(CombatComponent)) continue;
                if ((unit.playerId ?? unit.faction) !== side) continue;
                ids.push(entity.id);
            }
            if (ids.length === 0) return `No combat units for ${side}`;
            scene.commandSystem.enqueue(COMMAND_TYPES.STANCE, { entityIds: ids, stance }, { tick: (scene.world.tick ?? 0) + 1, playerId: side });
            return `Set stance ${stance} for ${ids.length} units of ${side}`;
        }
    },
    herd: {
        usage: "herd <species> [count]",
        help: "Spawn wild or farm animals in the middle of the screen",
        run(scene, [species, count = "1"]) {
            const ids = Object.keys(SPECIES);
            if (!ids.includes(species)) {
                throw new CheatError(`${species ? `Unknown species "${species}"` : "Which species?"}. Species: ${ids.join(", ")}`);
            }
            const n = parseNumber(count, { name: "count", min: 1, max: MAX_SPAWN, integer: true });
            const spawned = scene.spawnAnimals(species, n);
            return `Spawned ${spawned.length} x ${species}`;
        }
    },
    credits: {
        usage: "credits <amount> [a|b|c]",
        help: "Add credits (a negative amount takes them away)",
        run(scene, [amount, faction]) {
            const value = parseNumber(amount, { name: "amount", min: -MAX_CREDITS, max: MAX_CREDITS, integer: true });
            const side = parseFaction(faction, scene.match);
            return `${side} now has ${addCredits(scene.match, side, value)} credits`;
        }
    },
    resource: {
        usage: `resource <${RESOURCE_IDS.join("|")}> <amount> [a|b|c]`,
        help: "Add a specific resource (a negative amount takes it away)",
        run(scene, [resourceType, amount, faction]) {
            const type = resourceType ? resourceType.toLowerCase() : "";
            if (!RESOURCE_IDS.includes(type)) {
                throw new CheatError(`${resourceType ? `Unknown resource "${resourceType}"` : "Which resource?"}. Resources: ${RESOURCE_IDS.join(", ")}`);
            }
            const value = parseNumber(amount, { name: "amount", min: -MAX_CREDITS, max: MAX_CREDITS, integer: true });
            const side = parseFaction(faction, scene.match);
            return `${side} now has ${addFactionResource(scene.match, side, type, value)} ${type}`;
        }
    },
    fuel: {
        usage: "fuel <percent> [a|b|c]",
        help: "Fill the tanks of a side's vehicles to this level, 0 is empty",
        run(scene, [percent, faction]) {
            const value = parseNumber(percent, { name: "percent", min: 0, max: 100 });
            const side = parseFaction(faction, scene.match);
            let count = 0;
            for (const entity of scene.world.entities) {
                const fuel = entity.getComponent(FuelComponent);
                const unit = entity.getComponent(UnitComponent);
                if (!fuel || (unit?.playerId ?? unit?.faction) !== side) continue;
                fuel.amount = (fuel.capacity * value) / 100;
                count++;
            }
            return `${count} vehicles of ${side} have ${value}% fuel`;
        }
    },
    pollution: {
        usage: "pollution <amount> [a|b|c]",
        help: "Adjust global smog/pollution (0-100) and faction emissions",
        run(scene, [amount, faction]) {
            const value = parseNumber(amount, { name: "amount", min: -100, max: 100, integer: true });
            const side = parseFaction(faction);
            const next = addPollution(scene.match, side, value, 1);
            const tier = getMatchSmogTier(scene.match);
            return `Pollution is now ${next}/100 (${tier.label})`;
        }
    },
    reveal: {
        usage: "reveal [on|off]",
        help: "Reveal the whole map",
        run(scene, [state]) {
            scene.match.revealMap = parseSwitch(state, scene.match.revealMap);
            return `Reveal map: ${scene.match.revealMap ? "on" : "off"}`;
        }
    },
    instant: {
        usage: "instant [on|off]",
        help: "Build and train instantly",
        run(scene, [state]) {
            scene.match.instantBuild = parseSwitch(state, scene.match.instantBuild);
            return `Instant build: ${scene.match.instantBuild ? "on" : "off"} (no visible effect until production exists)`;
        }
    },
    speed: {
        usage: "speed <x>",
        help: `Set game speed, ${MIN_SPEED} (frozen) to ${MAX_SPEED}; 1 is normal`,
        run(scene, [speed]) {
            scene.match.speed = parseNumber(speed, { name: "speed", min: MIN_SPEED, max: MAX_SPEED });
            return `Game speed: ${scene.match.speed}x`;
        }
    },
    time: {
        usage: "time <noon|dusk|midnight|dawn|always-day|always-night|cycle|minutes>",
        help: "Set time of day or jump to a round minute (0-240)",
        run(scene, [value]) {
            if (!value) throw new CheatError("Use noon, dusk, midnight, dawn, always-day, always-night, cycle, or minutes (0-240)");
            const lower = value.toLowerCase();
            const rules = scene.services?.gameData?.rules?.dayNight;
            const timing = getRoundSteps(rules);
            const tick = Math.trunc(scene.world?.tick ?? 0);

            if (lower === "always-day" || lower === "day") {
                scene.match.timeOfDay = "day";
                scene.match.timeOffsetSteps = 0;
            } else if (lower === "always-night" || lower === "night") {
                scene.match.timeOfDay = "night";
                scene.match.timeOffsetSteps = 0;
            } else if (lower === "cycle") {
                scene.match.timeOfDay = "cycle";
                scene.match.timeOffsetSteps = 0;
            } else if (lower === "noon" || lower === "dusk" || lower === "midnight" || lower === "dawn") {
                const target = {
                    noon: timing.noonStep,
                    dusk: timing.duskStep,
                    midnight: timing.midnightStep,
                    dawn: timing.dawnStep
                }[lower];
                scene.match.timeOfDay = "cycle";
                scene.match.timeOffsetSteps = target - (tick % timing.roundSteps);
            } else {
                const minutes = parseNumber(value, { name: "minutes", min: 0, max: 240 });
                scene.match.timeOfDay = "cycle";
                scene.match.timeOffsetSteps = Math.round(minutes * 60 * timing.stepsPerSecond) - tick;
            }

            scene.dayNight?.refreshNow?.();
            scene.updateResourceHud?.();
            const clock = scene.dayNight?.getClock?.() ?? getDayNightClock(
                Math.max(0, tick + (scene.match.timeOffsetSteps || 0)),
                { mode: scene.match.timeOfDay, rules }
            );
            return `Time: ${clock.hudText}`;
        }
    },
    lights: {
        usage: "lights <on|off|auto> [all|<baseNumber>] [a|b|c]",
        help: "Set base lighting mode (on, off, or auto) for all or one base",
        run(scene, [modeArg, baseArg = "all", faction]) {
            const mode = String(modeArg || "").toLowerCase();
            if (!["on", "off", "auto"].includes(mode)) {
                throw new CheatError(`Expected "on", "off", or "auto", got "${modeArg ?? ""}"`);
            }
            const side = parseFaction(faction, scene.match);
            let baseId = "all";
            if (baseArg && baseArg.toLowerCase() !== "all") {
                const idx = parseNumber(baseArg, { name: "baseNumber", min: 1, max: 99, integer: true }) - 1;
                const list = scene.match?.bases?.[side] ?? [];
                if (!list[idx]) throw new CheatError(`Base ${idx + 1} not found for ${side}`);
                baseId = list[idx].id;
            }
            scene.commandSystem.enqueue(COMMAND_TYPES.SET_BASE_LIGHTS, { baseId, mode }, {
                tick: (scene.world?.tick ?? 0) + 1,
                playerId: side
            });
            return `Queued lights=${mode} for ${side} (${baseId})`;
        }
    },
    weather: {
        usage: `weather [auto|off|${WEATHER_KINDS.join("|")}]`,
        help: "Show the weather, set one kind for good, go back to the map's own weather, or switch it off",
        run(scene, [kindRaw]) {
            if (!scene.weather) throw new CheatError("There is no weather in this match.");
            const kind = kindRaw?.toLowerCase();
            if (kind && !["auto", "off", ...WEATHER_KINDS].includes(kind)) {
                throw new CheatError(`Unknown weather "${kindRaw}". Use auto, off, or one of: ${WEATHER_KINDS.join(", ")}`);
            }
            if (kind === "off") {
                // One step of clear sky first, so that sight, light and ground go back to normal
                scene.match.weatherOn = true;
                scene.match.weatherOverride = "clear";
                scene.weather.update();
            }
            if (kind) {
                scene.match.weatherOn = kind !== "off";
                scene.match.weatherOverride = WEATHER_KINDS.includes(kind) ? kind : null;
            }
            scene.weather.refresh();
            scene.updateResourceHud?.();
            return `Weather: ${scene.match.weatherOn ? scene.weather.weather.hudText : "off"}`;
        }
    },

    wind: {
        usage: "wind [forecast|auto|<E|SE|S|SW|W|NW|N|NE> [calm|breeze|strong]]",
        help: "Inspect or change the map wind, or jump to a forecast turn",
        run(scene, [arg1, arg2]) {
            const seed = scene.mapSeed ?? 1;
            const rules = scene.services?.gameData?.rules?.wind;
            const tick = Math.trunc(scene.world?.tick ?? 0);

            if (!arg1) {
                const wind = scene.getWind?.() ?? getWind(seed, Math.max(0, tick + (scene.match.windOffsetSteps || 0)), { ...rules, override: scene.match.windOverride || null });
                return `Wind: ${wind.hudText}`;
            }

            const lower = arg1.toLowerCase();
            if (lower === "auto") {
                scene.match.windOverride = null;
                scene.match.windOffsetSteps = 0;
            } else if (lower === "forecast") {
                scene.match.windOverride = null;
                let chosen = null;
                const probe = getWind(seed, 0, rules);
                for (let epoch = 0; epoch < 32; epoch++) {
                    const targetStep = epoch * probe.epochSteps + Math.max(0, probe.epochSteps - Math.round(40 * (probe.epochSteps / (4 * 60))));
                    const sample = getWind(seed, targetStep, rules);
                    if (sample.strengthIndex >= 1 && sample.dx !== 0 && sample.next.directionIndex !== sample.directionIndex) {
                        chosen = targetStep;
                        break;
                    }
                }
                if (chosen === null) chosen = probe.epochSteps - 600;
                scene.match.windOffsetSteps = chosen - tick;
            } else {
                const dir = WIND_DIRECTIONS.find((d) => d.id.toLowerCase() === lower || d.label.toLowerCase() === lower);
                if (!dir) {
                    throw new CheatError(`Unknown wind direction "${arg1}". Use forecast, auto, or one of: ${WIND_DIRECTIONS.map((d) => d.id).join(", ")}`);
                }
                const str = arg2 ? arg2.toLowerCase() : "strong";
                if (!WIND_STRENGTHS.includes(str)) {
                    throw new CheatError(`Unknown wind strength "${arg2}". Use one of: ${WIND_STRENGTHS.join(", ")}`);
                }
                scene.match.windOverride = { direction: dir.id, strength: str };
            }

            const wind = scene.windSystem?.refresh?.() ?? scene.getWind?.() ?? getWind(seed, Math.max(0, tick + (scene.match.windOffsetSteps || 0)), { ...rules, override: scene.match.windOverride || null });
            scene.terrainRenderer?.setWind?.(wind);
            scene.updateResourceHud?.();
            return `Wind: ${wind.hudText}`;
        }
    },
    build: {
        usage: "build <building> [a|b|c] [healthPercent] [dx,dy] [raw] [force]",
        help: "Place a finished building at the nearest good place or at a tile offset dx,dy. A general name such as barracks gives the side's own building and the player's rules count; raw and force switch these off",
        run(scene, args) {
            const { raw, force, rest: [asked, faction, healthPct = "100", offsetArg] } = takeWords(args, "raw", "force");
            const ids = scene.services.gameData.getAvailableBuildings().map((b) => b.id);
            if (!ids.includes(asked)) {
                throw new CheatError(`${asked ? `Unknown building "${asked}"` : "Which building?"}. Buildings: ${ids.join(", ")}`);
            }
            const side = parseFaction(faction, scene.match);
            const pct = parseNumber(healthPct, { name: "healthPercent", min: 1, max: 100 });
            const buildingId = resolveOwn(scene, asked, "buildings", side, raw);
            const { entity, at } = scene.base && !force
                ? buildByRules(scene, buildingId, side, offsetArg)
                : { entity: buildAnywhere(scene, buildingId, side, offsetArg), at: "" };
            const health = entity.getComponent(HealthComponent);
            if (health && pct < 100) {
                health.currentHealth = Math.max(1, Math.round((health.maxHealth * pct) / 100));
            }
            scene.buildingDamageSystem?.update?.();
            return `Built ${named(buildingId, asked)} for ${side} at ${pct}% HP${at ? `, ${at}` : ""}`;
        }
    },
    queue: {
        usage: "queue <item> [ready|0-99] [a|b|c]",
        help: "Start building/training an item at a percentage or ready to place",
        run(scene, [itemId, progressArg = "0", faction]) {
            if (!scene.base) throw new CheatError("Base building system is not active.");
            if (!itemId) throw new CheatError("Which item? Pass a building, unit, or upgrade id.");
            const side = parseFaction(faction);
            const isBuilding = Boolean(scene.base.buildingDefs?.has(itemId));
            const isUnit = Boolean(scene.base.unitDefs?.has(itemId));
            const isUpgrade = Boolean(scene.base.rules?.upgrades && Object.hasOwn(scene.base.rules.upgrades, itemId));
            if (!isBuilding && !isUnit && !isUpgrade) {
                throw new CheatError(`Unknown item "${itemId}".`);
            }
            const lower = String(progressArg).toLowerCase();
            const wantReady = lower === "ready";
            if (wantReady && !isBuilding) {
                throw new CheatError(`Only buildings can be queued as "ready" (got "${itemId}").`);
            }
            const percent = wantReady ? 100 : parseNumber(progressArg, { name: "percent", min: 0, max: 99 });
            const category = isUnit ? "unit" : isUpgrade ? "upgrade" : "building";
            const ok = isUnit
                ? scene.base.startUnit(side, itemId)
                : scene.base.startBuilding(side, itemId, category);
            if (!ok) {
                throw new CheatError(`Could not queue "${itemId}" for ${side}.`);
            }
            const yard = scene.base.yardOf(side);
            let queue = yard.queue;
            let producerIds = scene.base.yardsOf(side).map(({ id }) => id);
            if (isUnit) {
                const def = scene.base.unitDefs.get(itemId);
                const cap = producerCapabilityForUnit(def);
                queue = scene.base.unitQueueOf(side, cap);
                producerIds = scene.base.producersOf(side, cap).map(({ id }) => id);
            }
            const entry = queue.items[queue.items.length - 1];
            if (entry && wantReady) {
                const { completed } = queue.update(entry.buildTimeMs + 1, scene.match, producerIds, scene.base.payFrom(side));
                scene.base.syncReadyEntries?.(side, yard);
                for (const done of completed) {
                    if (done.category === "upgrade") {
                        addUpgrade(scene.match, side, done.itemId);
                    } else {
                        yard.ready.push(done.itemId);
                        yard.readyEntries.push({
                            itemId: done.itemId,
                            payer: done.payer,
                            paid: { ...(done.build?.paid || {}) }
                        });
                    }
                }
            } else if (entry && percent > 0) {
                const advanceMs = (entry.buildTimeMs * percent) / 100;
                queue.update(advanceMs, scene.match, producerIds, scene.base.payFrom(side));
            }
            scene.baseControls?.refresh?.();
            return wantReady
                ? `Queued ${itemId} ready to place for ${side}`
                : `Queued ${itemId} at ${percent}% for ${side}`;
        }
    },
    win: {
        usage: "win",
        help: "End the match as a win",
        run(scene) {
            scene.endMatch("won");
            return "Match won";
        }
    },
    lose: {
        usage: "lose",
        help: "End the match as a loss",
        run(scene) {
            scene.endMatch("lost");
            return "Match lost";
        }
    },
    surrender: {
        usage: "surrender [side]",
        help: "Surrender a side (defaults to the human player) and keep the match going if 2+ rival teams remain",
        run(scene, [faction]) {
            const side = faction ? parseFaction(faction, scene.match) : scene.playerId;
            const res = surrenderSide(side, {
                match: scene.match,
                world: scene.world,
                buildingDefs: scene.services?.gameData?.buildings,
                onVisualChange: (entity) => scene.entityFactory?.refreshEntityOwnerVisual(entity)
            });
            if (!res.ok) throw new CheatError(`Could not surrender ${side}: ${res.reason}`);
            scene.checkMatchOutcome?.();
            return `${side} surrendered (${res.retiredIds.length} entities retired)`;
        }
    },
    defeat: {
        usage: "defeat [side] [attacker]",
        help: "Destroy a side's vital assets (optionally attributing the defeat to attacker) and evaluate match outcome",
        run(scene, [faction, attacker]) {
            const side = faction ? parseFaction(faction, scene.match) : scene.playerId;
            const killer = attacker ? parseFaction(attacker, scene.match) : null;
            if (killer && scene.match?.lastAttackerBySide) {
                scene.match.lastAttackerBySide[side] = killer;
            }
            let count = 0;
            for (const entity of [...scene.world.entities]) {
                const b = entity.getComponent(BuildingComponent);
                const u = entity.getComponent(UnitComponent);
                const owner = b?.playerId ?? u?.playerId ?? b?.faction ?? u?.faction;
                if (owner !== side) continue;
                const isHq = Boolean(b?.isHeadquarters || b?.buildingType === "hq");
                const isBuilder = Boolean(u?.isBuilder);
                const killIt = scene.winCondition === "destroy-hq"
                    ? (isHq || isBuilder)
                    : (scene.winCondition === "destroy-all" ? true : (Boolean(b) || isBuilder));
                if (!killIt) continue;
                const hp = entity.getComponent(HealthComponent);
                if (hp) {
                    hp.currentHealth = 0;
                    hp.isDead = true;
                    if (killer) hp.killedBy = killer;
                }
                entity.active = false;
                count++;
            }
            scene.checkMatchOutcome?.();
            return `Defeated ${side}${killer ? ` by ${killer}` : ""} (${count} assets lost)`;
        }
    },
    rally: {
        usage: "rally <dx,dy|clear> [buildingType] [a|b|c]",
        help: "Set or clear a producer's rally point (tile offset from building) and select it",
        run(scene, [targetArg, buildingType, faction]) {
            if (!targetArg) throw new CheatError("Use rally <dx,dy|clear> [buildingType] [a|b|c]");
            const side = parseFaction(faction, scene.match);
            const buildingDefs = scene.services?.gameData?.buildings ?? scene.base?.buildingDefs ?? null;
            const candidates = Array.from(scene.world?.entities || []).filter((entity) => {
                if (!isUnitProducerBuilding(entity, buildingDefs)) return false;
                const b = entity.getComponent(BuildingComponent);
                if ((b.playerId ?? b.faction) !== side) return false;
                if (buildingType && b.buildingType !== buildingType) return false;
                return true;
            });
            if (candidates.length === 0) {
                throw new CheatError(`No standing unit producer${buildingType ? ` "${buildingType}"` : ""} for ${side}`);
            }
            const producer = candidates[candidates.length - 1];
            const tileSize = scene.services?.gameData?.getTileSize?.() ?? scene.tileMap?.tileSize ?? 48;
            let x = null;
            let y = null;
            if (targetArg.toLowerCase() !== "clear") {
                const match = /^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(targetArg);
                if (!match) throw new CheatError(`Offset must look like -6,3 or "clear", got "${targetArg}"`);
                const at = producer.getComponent(TransformComponent);
                if (!at) throw new CheatError("Producer has no position");
                x = at.x + Number(match[1]) * tileSize;
                y = at.y + Number(match[2]) * tileSize;
            }
            const cmdComp = producer.getComponent(CommandComponent);
            if (cmdComp) cmdComp.rallyPoint = x === null ? null : { x, y };
            scene.commandSystem?.enqueue?.(
                COMMAND_TYPES.SET_RALLY,
                { entityIds: [producer.id], x, y },
                { tick: (scene.world?.tick ?? 0) + 1, playerId: side }
            );
            scene.selectionSystem?.selectOnly?.([producer]);
            scene.baseControls?.refresh?.();
            return x === null
                ? `Cleared rally point for ${producer.getComponent(BuildingComponent).buildingType} (${side})`
                : `Set rally point for ${producer.getComponent(BuildingComponent).buildingType} (${side}) to (${Math.round(x)}, ${Math.round(y)})`;
        }
    },
    rank: {
        usage: "rank <0-5|ladder> [a|b|c]",
        help: "Set veterancy rank (0-5 or 1..5 ladder) on selected or side units",
        run(scene, [rankArg, faction]) {
            if (!rankArg) throw new CheatError("Use rank <0-5|ladder> [a|b|c]");
            const lower = rankArg.toLowerCase();
            const isLadder = lower === "ladder";
            const fixedRank = isLadder ? null : parseNumber(rankArg, { name: "rank", min: 0, max: 5, integer: true });
            const side = parseFaction(faction, scene.match);
            const selected = faction === undefined && scene.selectionSystem?.selectedEntities
                ? Array.from(scene.selectionSystem.selectedEntities).filter((e) => {
                    const u = e?.getComponent?.(UnitComponent);
                    const hp = e?.getComponent?.(HealthComponent);
                    return u && e.active && !e.destroyed && (!hp || !hp.isDead) && (u.playerId ?? u.faction) === side;
                })
                : [];
            const targets = selected.length > 0
                ? selected
                : Array.from(scene.world?.entities || []).filter((e) => {
                    const u = e?.getComponent?.(UnitComponent);
                    const hp = e?.getComponent?.(HealthComponent);
                    return u && e.active && !e.destroyed && (!hp || !hp.isDead) && (u.playerId ?? u.faction) === side;
                });
            if (targets.length === 0) {
                throw new CheatError(`No living units found for ${side}`);
            }
            const rules = scene.services?.gameData?.rules?.veterancy;
            const emotionSystem = scene.emotionSystem ?? null;
            for (let i = 0; i < targets.length; i++) {
                const nextRank = isLadder ? (i % 5) + 1 : fixedRank;
                setEntityVeterancyRank(targets[i], nextRank, {
                    rules,
                    emotionSystem,
                    grantThresholdXp: true
                });
            }
            if (isLadder && selected.length === 0) {
                scene.selectionSystem?.selectOnly?.(targets.slice(-5));
            }
            scene.selectionSystem?.refreshVisuals?.();
            scene.baseControls?.refresh?.();
            return isLadder
                ? `Set ${targets.length} unit(s) of ${side} across ranks 1-5`
                : `Set ${targets.length} unit(s) of ${side} to rank ${fixedRank}`;
        }
    },

    line: {
        usage: "line <power-line|pipeline|railway|sea-cable|sea-pipe> [a|b|c] [viaDx,viaDy]",
        help: "Connect the two nearest valid endpoints with a line (optional detour tile offset from midpoint)",
        run(scene, [kind, faction, viaArg]) {
            if (!scene.base) throw new CheatError("Base building system is not active.");
            const rule = scene.base.rules?.lines?.[kind];
            if (!rule) {
                const kinds = Object.keys(scene.base.rules?.lines || {}).join(", ");
                throw new CheatError(`Unknown line kind "${kind}". Use one of: ${kinds}`);
            }
            const side = parseFaction(faction, scene.match);
            const tileSize = scene.tileMap?.tileSize ?? 48;
            const candidates = [];
            for (const entity of scene.world.entities) {
                if (!entity?.active || entity.destroyed) continue;
                const b = entity.getComponent(BuildingComponent);
                const tr = entity.getComponent(TransformComponent);
                if (!tr) continue;
                if (b && !b.constructing && (b.playerId ?? b.faction) === side && canEndLine(b, rule.ends, scene.base.buildingDefs, b.faction)) {
                    candidates.push({ entity, x: tr.x, y: tr.y, isRig: false });
                } else if (isPumpingRig(entity, rule)) {
                    const u = entity.getComponent(UnitComponent);
                    if ((u?.playerId ?? u?.faction) === side) {
                        candidates.push({ entity, x: tr.x, y: tr.y, isRig: true });
                    }
                }
            }
            if (candidates.length < 2) {
                throw new CheatError(`Need at least 2 valid endpoints for ${kind} on ${side} (found ${candidates.length}).`);
            }
            const pair = [candidates[candidates.length - 2], candidates[candidates.length - 1]];
            let via = [];
            if (viaArg) {
                const m = /^(-?\d+),(-?\d+)$/.exec(viaArg);
                if (!m) throw new CheatError(`viaDx,viaDy must look like 0,-6, got "${viaArg}"`);
                const midX = Math.floor((pair[0].x + pair[1].x) / (2 * tileSize)) + Number(m[1]);
                const midY = Math.floor((pair[0].y + pair[1].y) / (2 * tileSize)) + Number(m[2]);
                via = [[midX, midY]];
            }
            let refusal = "";
            const { onRefused } = scene.base;
            scene.base.onRefused = (_side, reason) => { refusal = reason; };
            const ok = scene.base.buildLine(side, { kind, fromId: pair[0].entity.id, toId: pair[1].entity.id, via });
            scene.power?.update?.();
            scene.transport?.lines?.clear?.();
            scene.baseControls?.refresh?.();
            scene.base.onRefused = onRefused;
            if (!ok) throw new CheatError(`Could not build ${kind} between entities ${pair[0].entity.id} and ${pair[1].entity.id}${refusal ? `: ${refusal}` : "."}`);
            return `Built ${kind} for ${side} (${pair[0].entity.id} -> ${pair[1].entity.id})`;
        }
    },

    farm: {
        usage: "farm <1|2|3> [a|b|c] [dx,dy] [force]",
        help: "Place a finished farm upgraded to tier 1, 2, or 3 with stocked livestock (optional tile offset dx,dy)",
        run(scene, args) {
            const { force, rest: [tierArg = "1", faction, offsetArg] } = takeWords(args, "force");
            const tier = parseNumber(tierArg, { name: "tier", min: 1, max: 3, integer: true });
            const side = parseFaction(faction, scene.match);
            const farmId = resolveOwn(scene, "farm", "buildings", side, false);
            const entity = scene.base && !force
                ? buildByRules(scene, farmId, side, offsetArg).entity
                : buildAnywhere(scene, farmId, side, offsetArg ?? "0,0");
            const farmComp = entity.getComponent(FarmComponent);
            if (farmComp && tier > 1) {
                const freePool = { food: 999, concrete: 999, steel: 999, copper: 999, "clean-energy": 999 };
                for (let t = 1; t < tier; t++) {
                    farmComp.upgrade(freePool);
                    scene.economy?.herds?.layFields?.();
                    scene.economy?.herds?.stock?.(entity);
                }
            }
            scene.economy?.herds?.layFields?.();
            return `Built tier ${tier} farm for ${side}`;
        }
    },

    expand: {
        usage: "expand <airfield|station|yard|pier|harbour> [dx,dy|coast] [a|b|c] [force]",
        help: "Spawn an expanded airfield, train station, naval yard, pier or full coastal harbour with modular parts (B20)",
        run(scene, args) {
            const { force, rest: [kind = "airfield", offsetArg, faction] } = takeWords(args, "force");
            const side = parseFaction(faction, scene.match);
            if (scene.base && !force) {
                const wanted = kind.toLowerCase();
                if (!Object.hasOwn(EXPANSIONS, wanted)) throw new CheatError(`Unknown expansion preset "${kind}". Use airfield, station, yard, pier or harbour.`);
                const { centre, text } = expandByRules(scene, wanted, side, offsetArg);
                showTile(scene, centre.tx, centre.ty);
                return `Built ${wanted} for ${side} at tile ${Math.floor(centre.tx)},${Math.floor(centre.ty)}: ${text}`;
            }
            const ownerFaction = factionOfSide(scene.match, side);
            const defs = scene.base?.buildingDefs ?? scene.services.gameData.buildings;
            const camera = scene.services?.camera ?? scene.camera;
            if (!camera) throw new CheatError("Camera is not ready.");
            const centre = camera.screenToWorld(camera.screenWidth / 2, camera.screenHeight / 2);
            const tileSize = scene.services.gameData.getTileSize?.() ?? scene.tileMap?.tileSize ?? 48;
            const tileMap = scene.tileMap;
            const k = kind.toLowerCase();
            let baseTx = Math.floor(centre.x / tileSize);
            let baseTy = Math.floor(centre.y / tileSize);

            const recenterCamera = (tx, ty) => showTile(scene, tx + 0.5, ty + 1);

            const findOrCarveShore = () => {
                if (!tileMap) return null;
                // Prefer a natural East-facing shore (water East, grass West — matches `two-shores` west bank).
                for (let y = 20; y < tileMap.height - 20; y++) {
                    for (let x = 20; x < tileMap.width - 20; x++) {
                        let ok = true;
                        for (let dy = -8; dy <= 8 && ok; dy++) {
                            for (let dx = -5; dx <= -1; dx++) {
                                if (tileMap.getTerrain(x + dx, y + dy) !== TERRAIN.GROUND || tileMap.getBuildingAt(x + dx, y + dy) !== 0) {
                                    ok = false;
                                    break;
                                }
                            }
                            if (!ok) break;
                            for (let dx = 0; dx <= 8; dx++) {
                                if (tileMap.getTerrain(x + dx, y + dy) !== TERRAIN.WATER || tileMap.getBuildingAt(x + dx, y + dy) !== 0) {
                                    ok = false;
                                    break;
                                }
                            }
                        }
                        if (ok) return { x, y, facing: 1 };
                    }
                }
                let naturalSouth = null;
                let fallbackWater = null;
                for (let y = 16; y < tileMap.height - 20 && !naturalSouth; y++) {
                    for (let x = 16; x < tileMap.width - 20 && !naturalSouth; x++) {
                        let landOk = true;
                        let waterOk = true;
                        for (let dy = -3; dy <= -1 && landOk; dy++) {
                            for (let dx = -7; dx <= 9; dx++) {
                                if (tileMap.getTerrain(x + dx, y + dy) !== TERRAIN.GROUND || tileMap.getBuildingAt(x + dx, y + dy) !== 0) {
                                    landOk = false;
                                    break;
                                }
                            }
                        }
                        if (landOk) {
                            for (let dy = 0; dy <= 7 && waterOk; dy++) {
                                for (let dx = -7; dx <= 9; dx++) {
                                    if (tileMap.getTerrain(x + dx, y + dy) !== TERRAIN.WATER || tileMap.getBuildingAt(x + dx, y + dy) !== 0) {
                                        waterOk = false;
                                        break;
                                    }
                                }
                            }
                            if (waterOk) naturalSouth = { x, y, facing: 2 };
                        }
                        if (!fallbackWater) {
                            let seaPatch = true;
                            for (let dy = 2; dy <= 8 && seaPatch; dy++) {
                                for (let dx = -7; dx <= 9; dx++) {
                                    if (tileMap.getTerrain(x + dx, y + dy) !== TERRAIN.WATER || tileMap.getBuildingAt(x + dx, y + dy) !== 0) {
                                        seaPatch = false;
                                        break;
                                    }
                                }
                            }
                            if (seaPatch) fallbackWater = { x, y, facing: 2 };
                        }
                    }
                }
                if (naturalSouth) return naturalSouth;
                if (fallbackWater) {
                    const { x, y } = fallbackWater;
                    for (let dy = -4; dy <= -1; dy++) {
                        for (let dx = -8; dx <= 9; dx++) {
                            tileMap.setTerrain(x + dx, y + dy, TERRAIN.GROUND);
                            tileMap.setElevation(x + dx, y + dy, 0);
                        }
                    }
                    scene.terrainRenderer?.markDirty?.();
                    return { x, y, facing: 2 };
                }
                return null;
            };

            let shoreFacing = 2;
            if (offsetArg === "coast" || k === "harbour") {
                const shore = findOrCarveShore();
                if (!shore) throw new CheatError("No suitable sea coastline found on this map. Use --water two-shores.");
                baseTx = shore.x;
                baseTy = shore.y;
                shoreFacing = shore.facing;
                recenterCamera(shoreFacing === 1 ? baseTx + 2 : baseTx, shoreFacing === 1 ? baseTy - 1.5 : baseTy);
            } else if (offsetArg !== undefined && offsetArg !== "") {
                const match = /^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(offsetArg);
                if (!match) throw new CheatError(`Offset must look like -5,0, 4,2 or coast, got "${offsetArg}"`);
                baseTx += Math.round(Number(match[1]));
                baseTy += Math.round(Number(match[2]));
                recenterCamera(baseTx, baseTy);
            }

            const put = (id, tx, ty, w, h, facing = null, parentId = null) => {
                const resolvedId = resolveForFaction(id, "buildings", ownerFaction, defs) || id;
                const ent = scene.entityFactory.createBuilding(resolvedId, (tx + w / 2) * tileSize, (ty + h / 2) * tileSize, side);
                if (!ent) return null;
                const b = ent.getComponent(BuildingComponent);
                if (b) {
                    b.constructing = false;
                    b.constructionProgress = 1;
                    b.footprintWidth = w * tileSize;
                    b.footprintHeight = h * tileSize;
                    if (Number.isInteger(facing)) b.coastFacing = facing;
                    if (parentId !== null) b.attachedToId = parentId;
                    if (tileMap && b.blocksGround !== false) {
                        tileMap.setBuildingOccupancy(ent.id, tx, ty, w, h);
                    }
                }
                return ent;
            };

            if (k === "airfield") {
                const afId = resolveForFaction("airfield", "buildings", ownerFaction, defs) || "airfield";
                const afDef = defs?.get?.(afId);
                const afW = afDef?.width ?? (ownerFaction === "factionC" ? 3 : 5);
                const afH = afDef?.height ?? (ownerFaction === "factionC" ? 2 : 3);
                const afTx = baseTx - Math.floor(afW / 2);
                const afTy = baseTy - 1;
                put("power-adv", baseTx - 1, baseTy - 10, 2, 3);
                const af = put("airfield", afTx, afTy, afW, afH);
                put("runway-piece", afTx - 3, afTy, 3, 3, null, af?.id);
                put("runway-piece", afTx - 6, afTy, 3, 3, null, af?.id);
                put("runway-piece", afTx + afW, afTy, 3, 3, null, af?.id);
                put("runway-piece", afTx + afW + 3, afTy, 3, 3, null, af?.id);
                put("airfield-hangar", afTx, afTy - 3, 4, 3, null, af?.id);
                put("bomb-store", afTx - 3, afTy - 2, 2, 2, null, af?.id);
                put("open-stand", afTx + afW, afTy - 2, 2, 2, null, af?.id);
                put("control-tower", afTx + afW - 1, afTy + afH, 1, 1, null, af?.id);
                if (side !== "factionB" && ownerFaction !== "factionB") put("helipad", afTx, afTy + afH, 2, 2, null, af?.id);
            } else if (k === "station") {
                put("power-adv", baseTx - 1, baseTy - 10, 2, 3);
                const st = put("rail-station", baseTx - 1, baseTy - 1, 3, 2);
                put("platform-piece", baseTx - 4, baseTy - 1, 3, 2, null, st?.id);
                put("platform-piece", baseTx + 2, baseTy - 1, 3, 2, null, st?.id);
                put("rail-siding", baseTx - 1, baseTy + 1, 3, 1, null, st?.id);
                put("rail-ramp", baseTx + 2, baseTy - 3, 2, 2, null, st?.id);
            } else if (k === "yard") {
                put("power-adv", baseTx - 8, baseTy - 8, 2, 3);
                const yd = put("naval-yard", baseTx - 3, baseTy - 2, 6, 4, 2);
                put("slipway-piece", baseTx - 1, baseTy + 2, 2, 2, 2, yd?.id);
                put("slipway-piece", baseTx - 1, baseTy + 4, 2, 2, 2, yd?.id);
                put("dry-dock", baseTx + 3, baseTy - 2, 3, 3, 2, yd?.id);
                put("harbour-crane", baseTx - 5, baseTy - 2, 2, 2, null, yd?.id);
                put("torpedo-store", baseTx - 5, baseTy, 2, 2, null, yd?.id);
            } else if (k === "pier") {
                put("power-adv", baseTx - 8, baseTy - 8, 2, 3);
                const pr = put("pier", baseTx - 1, baseTy - 3, 2, 6, 2);
                put("pier-berth", baseTx - 1, baseTy + 3, 2, 3, 2, pr?.id);
                put("harbour-crane", baseTx + 1, baseTy - 3, 2, 2, null, pr?.id);
            } else if (k === "harbour") {
                if (shoreFacing === 1) {
                    put("power-adv", baseTx - 6, baseTy - 10, 2, 3);
                    const yd = put("naval-yard", baseTx - 2, baseTy - 3, 4, 6, 1);
                    put("slipway-piece", baseTx + 2, baseTy - 1, 2, 2, 1, yd?.id);
                    put("slipway-piece", baseTx + 4, baseTy - 1, 2, 2, 1, yd?.id);
                    put("dry-dock", baseTx - 1, baseTy + 3, 3, 3, 1, yd?.id);
                    put("harbour-crane", baseTx - 4, baseTy - 3, 2, 2, null, yd?.id);
                    put("torpedo-store", baseTx - 4, baseTy - 1, 2, 2, null, yd?.id);
                    const pr = put("pier", baseTx - 2, baseTy - 6, 6, 2, 1);
                    put("pier-berth", baseTx + 4, baseTy - 6, 3, 2, 1, pr?.id);
                    put("harbour-crane", baseTx - 4, baseTy - 6, 2, 2, null, pr?.id);
                } else {
                    put("power-adv", baseTx - 6, baseTy - 10, 2, 3);
                    const yd = put("naval-yard", baseTx - 5, baseTy - 2, 6, 4, 2);
                    put("slipway-piece", baseTx - 3, baseTy + 2, 2, 2, 2, yd?.id);
                    put("slipway-piece", baseTx - 3, baseTy + 4, 2, 2, 2, yd?.id);
                    put("dry-dock", baseTx + 1, baseTy - 2, 3, 3, 2, yd?.id);
                    put("harbour-crane", baseTx - 7, baseTy - 2, 2, 2, null, yd?.id);
                    put("torpedo-store", baseTx - 7, baseTy, 2, 2, null, yd?.id);
                    const pr = put("pier", baseTx + 5, baseTy - 2, 2, 6, 2);
                    put("pier-berth", baseTx + 5, baseTy + 4, 2, 3, 2, pr?.id);
                    put("harbour-crane", baseTx + 7, baseTy - 2, 2, 2, null, pr?.id);
                }
            } else {
                throw new CheatError(`Unknown expansion preset "${kind}". Use airfield, station, yard, pier or harbour.`);
            }
            recomputeBuildingPartGroups(scene.world, defs, tileSize);
            if (scene.base?.power) scene.base.power.dirty = true;
            if (scene.powerSystem) scene.powerSystem.dirty = true;
            return `Built expanded ${k} for ${side}`;
        }
    },

    fault: {
        usage: "fault <step|draw> [once|always] [message...]",
        help: "Throw a synthetic error inside a match step or draw frame (E12)",
        run(scene, [phaseRaw = "step", modeRaw = "once", ...rest]) {
            const phase = phaseRaw.toLowerCase();
            if (phase !== "step" && phase !== "draw") {
                throw new CheatError(`Fault phase must be "step" or "draw", got "${phaseRaw}"`);
            }
            const mode = modeRaw.toLowerCase();
            if (mode !== "once" && mode !== "always") {
                throw new CheatError(`Fault mode must be "once" or "always", got "${modeRaw}"`);
            }
            const message = rest.join(" ").trim() || `Synthetic ${phase} fault`;
            if (typeof scene.injectFault !== "function") {
                throw new CheatError("Active scene does not support fault injection.");
            }
            scene.injectFault({ phase: phase === "draw" ? "render" : "step", mode, message });
            return `Scheduled ${mode} ${phase} fault: ${message}`;
        }
    },

    wetground: {
        usage: "wetground <dry|normal|wet|mud>",
        help: "Set ambient ground moisture and churn a visible mud patch at camera center (M20)",
        run(scene, [modeRaw = "normal"]) {
            const map = scene.tileMap;
            if (!map) throw new CheatError("No active tile map.");
            const mode = modeRaw.toLowerCase();
            if (!["dry", "normal", "wet", "mud"].includes(mode)) {
                throw new CheatError(`Expected dry, normal, wet, or mud, got "${modeRaw}"`);
            }
            map.wetState ??= climateInitialWetState(map.biome);
            map.wetState.frozen = false;
            map.ground?.clearAll?.();
            if (mode === "dry") {
                map.wetState.ambient = 10;
            } else if (mode === "normal") {
                map.wetState.ambient = 85;
            } else if (mode === "wet") {
                map.wetState.ambient = 185;
            } else {
                map.wetState.ambient = 185;
                const cam = scene.services?.camera;
                const ts = map.tileSize || 48;
                const cx = cam ? Math.floor((cam.x + cam.screenWidth / cam.scale / 2) / ts) : Math.floor(map.width / 2);
                const cy = cam ? Math.floor((cam.y + cam.screenHeight / cam.scale / 2) / ts) : Math.floor(map.height / 2);
                for (let dy = -5; dy <= 5; dy++) {
                    for (let dx = -7; dx <= 7; dx++) {
                        if (Math.hypot(dx * 0.85, dy) <= 5.2) {
                            const val = Math.hypot(dx * 0.85, dy) <= 3.0 ? 245 : 215;
                            map.ground?.setWet(cx + dx, cy + dy, val);
                        }
                    }
                }
            }
            scene.pathfindingSystem?.nav?.refreshCosts?.(0, 0, map.width - 1, map.height - 1);
            scene.terrainRenderer?.invalidateAll?.();
            return `Ground moisture set to ${mode} (ambient=${map.wetState.ambient})`;
        }
    },

    heights: {
        usage: "heights",
        help: "Raise a stepped plateau with a ramp east of the camera centre and dig a two-level pit west of it, to see screen lift, pit shade and cliff shadows (M69)",
        run(scene) {
            const map = scene.tileMap;
            if (!map) throw new CheatError("No active tile map.");
            const cam = scene.services?.camera;
            const ts = map.tileSize || 48;
            const cx = cam ? Math.floor((cam.x + cam.screenWidth / cam.scale / 2) / ts) : Math.floor(map.width / 2);
            const cy = cam ? Math.floor((cam.y + cam.screenHeight / cam.scale / 2) / ts) : Math.floor(map.height / 2);
            const fill = (x0, x1, y0, y1, level) => {
                for (let y = cy + y0; y <= cy + y1; y++) {
                    for (let x = cx + x0; x <= cx + x1; x++) if (map.inBounds(x, y)) map.setHeight(x, y, level);
                }
            };
            fill(2, 10, -4, 3, 1); // plateau
            fill(6, 10, -4, 0, 2); // its higher top
            fill(-10, -3, -3, 3, -1); // pit bench
            fill(-8, -4, -2, 2, -2); // pit floor
            for (let y = cy - 1; y <= cy + 1; y++) {
                for (const x of [cx + 1, cx + 2]) if (map.inBounds(x, y)) map.setFlag(x, y, TILE_FLAGS.RAMP | TILE_FLAGS.RAMP_EW);
            }
            scene.pathfindingSystem?.nav?.refreshCosts?.(0, 0, map.width - 1, map.height - 1);
            scene.terrainRenderer?.invalidateAll?.();
            return `Plateau east and pit west of tile ${cx},${cy}`;
        }
    },

    battleground: {
        usage: "battleground <clear|shell|burn|battle|rain>",
        help: "Apply deterministic shelling, burning, combined battle scars, or rain near camera center (M21)",
        run(scene, [modeRaw = "battle"]) {
            const map = scene.tileMap;
            if (!map?.ground) throw new CheatError("No active tile map ground state.");
            const mode = modeRaw.toLowerCase();
            if (!["clear", "shell", "burn", "battle", "rain"].includes(mode)) {
                throw new CheatError(`Expected clear, shell, burn, battle, or rain, got "${modeRaw}"`);
            }
            const cam = scene.services?.camera;
            const ts = map.tileSize || 48;
            const cx = cam ? Math.floor((cam.x + cam.screenWidth / cam.scale / 2) / ts) : Math.floor(map.width / 2);
            const cy = cam ? Math.floor((cam.y + cam.screenHeight / cam.scale / 2) / ts) : Math.floor(map.height / 2);
            const wx = (dx) => (cx + dx + 0.5) * ts;
            const wy = (dy) => (cy + dy + 0.5) * ts;
            if (mode === "clear") {
                map.ground.clearAll();
                if (scene.match?.weatherOn) scene.match.weatherOverride = null;
                scene.groundSystem?.setRain?.(null);
            } else if (mode === "rain") {
                if (scene.match?.weatherOn) scene.match.weatherOverride = "rain";
                scene.groundSystem?.setRain?.(1);
                scene.groundSystem?.applyRain?.(1, 35);
            } else if (mode === "shell") {
                applyExplosionGroundMark(map, wx(-2), wy(-1), { weapon: { warhead: "high-explosive", damage: 88, splash: { radius: 2, edgeDamage: 0.25 } }, tileSize: ts, world: scene.world });
                applyExplosionGroundMark(map, wx(2.5), wy(1.2), { weapon: { warhead: "high-explosive", damage: 50, splash: { radius: 1.5, edgeDamage: 0.25 } }, tileSize: ts, world: scene.world });
                applyExplosionGroundMark(map, wx(0.2), wy(2.8), { weapon: { warhead: "armour-piercing", damage: 30 }, tileSize: ts, world: scene.world });
            } else if (mode === "burn") {
                applyFireGroundMark(map, wx(-1.5), wy(0.5), { radiusTiles: 2.3, intensity: 220, tileSize: ts, world: scene.world });
                applyFireGroundMark(map, wx(2.0), wy(-1.0), { radiusTiles: 1.8, intensity: 190, tileSize: ts, world: scene.world });
            } else {
                // Combined battle scars: spaced bomb/artillery craters, tank churn, and napalm/flamethrower burns
                applyExplosionGroundMark(map, wx(-4.2), wy(-1.3), { weapon: { warhead: "high-explosive", damage: 88, splash: { radius: 2, edgeDamage: 0.25 } }, tileSize: ts, world: scene.world });
                applyExplosionGroundMark(map, wx(1.1), wy(1.9), { weapon: { warhead: "high-explosive", damage: 50, splash: { radius: 1.5, edgeDamage: 0.25 } }, tileSize: ts, world: scene.world });
                applyExplosionGroundMark(map, wx(3.8), wy(-1.1), { weapon: { warhead: "high-explosive", damage: 50, splash: { radius: 1.5, edgeDamage: 0.25 } }, tileSize: ts, world: scene.world });
                applyExplosionGroundMark(map, wx(-1.2), wy(-2.3), { weapon: { warhead: "armour-piercing", damage: 30 }, tileSize: ts, world: scene.world });
                applyFireGroundMark(map, wx(-2.4), wy(0.7), { radiusTiles: 2.5, intensity: 235, tileSize: ts, world: scene.world });
                applyFireGroundMark(map, wx(2.1), wy(-0.4), { radiusTiles: 2.1, intensity: 215, tileSize: ts, world: scene.world });
                applyFireGroundMark(map, wx(0.0), wy(0.3), { radiusTiles: 1.8, intensity: 245, tileSize: ts, world: scene.world });
            }
            scene.terrainRenderer?.invalidateAll?.();
            return `Battleground mode "${mode}" applied around (${cx},${cy})`;
        }
    },

    crystalground: {
        usage: "crystalground <seed|harvest|warn|clear>",
        help: "Refresh, harvest clean (keeping ground blight), pre-spread warn, or clear crystal-touched ground near camera center (M22)",
        run(scene, [modeRaw = "seed"]) {
            const map = scene.tileMap;
            if (!map?.ground) throw new CheatError("No active tile map ground state.");
            const mode = modeRaw.toLowerCase();
            if (!["seed", "harvest", "warn", "clear"].includes(mode)) {
                throw new CheatError(`Expected seed, harvest, warn, or clear, got "${modeRaw}"`);
            }
            const cam = scene.services?.camera;
            const ts = map.tileSize || 48;
            const cx = cam ? Math.floor((cam.x + cam.screenWidth / cam.scale / 2) / ts) : Math.floor(map.width / 2);
            const cy = cam ? Math.floor((cam.y + cam.screenHeight / cam.scale / 2) / ts) : Math.floor(map.height / 2);
            if (mode === "clear") {
                map.ground.clearAll();
            } else if (mode === "warn") {
                applyCrystalSpreadWarning(map, cx, cy, { progress: 0.9 });
                applyCrystalSpreadWarning(map, cx + 1, cy, { progress: 0.7 });
            } else if (mode === "seed") {
                seedInitialCrystalGround(map, scene.world, { share: 1.0 });
            } else {
                const rfs = scene.world?.resourceFieldSystem;
                const entries = rfs?.nodeEntries;
                if (entries) {
                    let count = 0;
                    for (const entry of entries.values()) {
                        const { entity, node, pos } = entry || {};
                        if (!entity?.active || !node || !pos || node.resourceType !== "crystal") continue;
                        const tx = Math.floor(pos.x / ts);
                        const ty = Math.floor(pos.y / ts);
                        if (Math.hypot(tx - cx, ty - cy) <= 10) {
                            node.addAmount(-node.currentAmount);
                            scene.economy?.setCrystalDepleted?.(pos.x, pos.y, true);
                            count++;
                        }
                    }
                    if (rfs.treeEntries) {
                        for (const entry of rfs.treeEntries.values()) {
                            const { entity, pos } = entry || {};
                            if (!entity?.active || !pos) continue;
                            const tx = Math.floor(pos.x / ts);
                            const ty = Math.floor(pos.y / ts);
                            if (Math.hypot(tx - cx, ty - cy) <= 12) {
                                entity.active = false;
                            }
                        }
                    }
                    if (Array.isArray(scene.terrainRenderer?.grid?.blossomTrees)) {
                        scene.terrainRenderer.grid.blossomTrees = scene.terrainRenderer.grid.blossomTrees.filter(
                            (t) => Math.hypot(t.x - cx, t.y - cy) > 12
                        );
                    }
                    scene.terrainRenderer?.invalidateAll?.();
                    return `Harvested ${count} crystal nodes clean around (${cx},${cy})`;
                }
            }
            scene.terrainRenderer?.invalidateAll?.();
            return `Crystalground mode "${mode}" applied around (${cx},${cy})`;
        }
    },

    tracks: {
        usage: "tracks <mud|snow|trail|rain|clear>",
        help: "Prepare mud patch, frozen snow, worn trail, rain toggle, or clear tracks near camera center (M23)",
        run(scene, [modeRaw = "mud"]) {
            const map = scene.tileMap;
            if (!map?.ground) throw new CheatError("No active tile map ground state.");
            const mode = modeRaw.toLowerCase();
            if (!["mud", "snow", "trail", "rain", "clear"].includes(mode)) {
                throw new CheatError(`Expected mud, snow, trail, rain, or clear, got "${modeRaw}"`);
            }
            const cam = scene.services?.camera;
            const ts = map.tileSize || 48;
            const cx = cam ? Math.floor((cam.x + cam.screenWidth / cam.scale / 2) / ts) : Math.floor(map.width / 2);
            const cy = cam ? Math.floor((cam.y + cam.screenHeight / cam.scale / 2) / ts) : Math.floor(map.height / 2);
            if (mode === "clear") {
                map.ground.clearAll();
            } else if (mode === "rain") {
                if (scene.match?.weatherOn) scene.match.weatherOverride = "rain";
                scene.groundSystem?.setRain?.(1.0);
                scene.terrainRenderer?.invalidateAll?.();
                return "Rain enabled (1.0) on groundSystem";
            } else if (mode === "snow") {
                map.biome = "winter";
                map.wetState = { ...(map.wetState || {}), ambient: 85, frozen: true };
                scene.terrainRenderer?.setBiome?.("winter");
            } else if (mode === "mud") {
                for (let dy = -3; dy <= 3; dy++) {
                    for (let dx = -6; dx <= 6; dx++) {
                        if ((dx * dx) / 36 + (dy * dy) / 9 <= 1.0) {
                            map.ground.setWet(cx + dx, cy + dy, 232);
                        }
                    }
                }
            } else if (mode === "trail") {
                for (let dx = -5; dx <= 5; dx++) {
                    map.ground.setWorn(cx + dx, cy, 165);
                    map.ground.setWorn(cx + dx, cy + 1, 130);
                }
            }
            scene.terrainRenderer?.invalidateAll?.();
            return `Tracks mode "${mode}" applied around (${cx},${cy})`;
        }
    },

    "campaign-map": {
        usage: "campaign-map [size] [seed]",
        help: "Reset to a generated square campaign map (e.g. 128) with starter base and explored map",
        run(scene, [sizeArg = "128", seedArg = "1951"]) {
            if (typeof scene.setupCampaignMap !== "function") {
                throw new CheatError("Active scene does not support campaign-map setup.");
            }
            const size = parseNumber(sizeArg, { name: "size", min: 32, max: 1024, integer: true });
            const seed = parseNumber(seedArg, { name: "seed", min: 1, max: 999999, integer: true });
            scene.setupCampaignMap({ size, seed });
            return `Campaign map ready: ${size}x${size} (seed ${seed})`;
        }
    },

    grow: {
        usage: "grow <direction> [seed]",
        help: "Double the map in one direction with generated campaign ground and seam crossings",
        run(scene, [directionArg = "northeast", seedArg = "1952"]) {
            const direction = String(directionArg || "").toLowerCase();
            if (!Object.hasOwn(GROW_DIRECTIONS, direction)) {
                throw new CheatError(`Unknown direction "${directionArg}". Use one of: ${Object.keys(GROW_DIRECTIONS).join(", ")}`);
            }
            if (!scene.tileMap || typeof scene.growMap !== "function") {
                throw new CheatError("Active scene cannot grow the map.");
            }
            const seed = parseNumber(seedArg, { name: "seed", min: 1, max: 999999, integer: true });
            const ground = generateCampaignGround({
                width: scene.tileMap.width * 2,
                height: scene.tileMap.height * 2,
                seed,
                biome: scene.tileMap.biome || "temperate",
                tileSize: scene.tileMap.tileSize
            });
            const shift = scene.growMap(direction, ground);
            return `Grew map ${direction} to ${shift.width}x${shift.height} (${shift.seamCrossings?.length ?? 0} crossings)`;
        }
    },

    bigmap: {
        usage: "bigmap [on|off]",
        help: "Open or close the full-screen radar big map overlay",
        run(scene, [mode]) {
            const isOpen = Boolean(scene.bigMap?.isOpen?.());
            const next = parseSwitch(mode, isOpen);
            if (next) {
                const ok = scene.openBigMap?.();
                if (!ok) throw new CheatError("Big map could not open (build a radar first).");
                return "Big map open";
            }
            scene.closeBigMap?.();
            return "Big map closed";
        }
    },

    mist: {
        usage: "mist [0..1|off]",
        help: "Set morning mist opacity over water tiles (M37)",
        run(scene, [arg]) {
            if (!scene.terrainRenderer?.setMistOpacity) {
                throw new CheatError("Active scene does not support morning mist.");
            }
            const next = arg === undefined || arg === "on"
                ? 0.42
                : arg === "off"
                    ? 0
                    : parseNumber(arg, { name: "mist", min: 0, max: 0.85 });
            scene.terrainRenderer.setMistOpacity(next);
            scene.mistOverride = arg === "off" ? 0 : next;
            return `Mist opacity: ${next.toFixed(2)}`;
        }
    },

    "mission-demo": {
        usage: "mission-demo [finish]",
        help: "Apply CM03 sample mission base damage (1 destroyed to rubble, 2 damaged) and activate mission goals; pass finish to show Finish now / Look after my base first",
        run(scene, args = []) {
            if (typeof scene.activateMissionDemo !== "function") {
                throw new CheatError("Active scene does not support mission-demo.");
            }
            const completeLastGoal = String(args?.[0] || "").toLowerCase() === "finish";
            const info = scene.activateMissionDemo({ completeLastGoal });
            return `Mission demo active: ${info.destroyed} destroyed, ${info.damaged} damaged${completeLastGoal ? " (awaiting finish choice)" : ""}`;
        }
    },

    traincurve: {
        usage: "traincurve [a|b|c] [carriages=2|ec56] [distanceTiles]",
        help: "Build a 90-degree curved railway with an articulated train consist near the camera (EC77/EC56)",
        run(scene, [factionArg, carriagesArg = "2", distArg]) {
            const side = parseFaction(factionArg, scene.match);
            const isEc56Preset = String(carriagesArg).toLowerCase() === "ec56";
            const presetWagons = ["flat-wagon", "tank-wagon", "cooled-wagon", "shielded-wagon"];
            const carCount = isEc56Preset
                ? presetWagons.length
                : parseNumber(carriagesArg, { name: "carriages", min: 1, max: 6, integer: true });
            const tileSize = scene.tileMap?.tileSize ?? 48;
            const cam = scene.services?.camera ?? scene.camera;
            const cx = Math.floor(((cam?.x ?? 0) + (cam?.screenWidth ?? 1280) / (2 * (cam?.scale ?? 1))) / tileSize);
            const cy = Math.floor(((cam?.y ?? 0) + (cam?.screenHeight ?? 720) / (2 * (cam?.scale ?? 1))) / tileSize);
            const cornerX = Math.max(14, Math.min((scene.tileMap?.width ?? 128) - 10, cx + 1));
            const cornerY = Math.max(8, Math.min((scene.tileMap?.height ?? 128) - 18, cy - 11));
            const stAX = cornerX - 10;
            const stAY = cornerY;
            const stBX = cornerX + 1;
            const stBY = cornerY + 9;

            // Clear a tidy grass corridor along the L-shaped railway and both stations
            for (let y = stAY - 3; y <= stBY + 3; y++) {
                for (let x = stAX - 2; x <= stBX + 4; x++) {
                    if (x < 1 || y < 1 || x >= scene.tileMap.width - 1 || y >= scene.tileMap.height - 1) continue;
                    scene.tileMap.setTerrain(x, y, TERRAIN.GROUND);
                    scene.tileMap.setTree?.(x, y, 0);
                }
            }
            scene.terrainRenderer?.markRegionDirty?.(stAX - 3, stAY - 4, stBX - stAX + 8, stBY - stAY + 8);
            scene.terrainRenderer?.invalidateChunk?.(Math.floor(cornerX / 16), Math.floor(cornerY / 16));

            // Fund plenty of steel so the line builds cleanly
            addFactionResource(scene.match, side, "steel", 200);
            const firstBase = scene.match.bases?.[side]?.[0];
            if (firstBase?.goods) firstBase.goods.steel = (firstBase.goods.steel ?? 0) + 200;
            const stA = scene.base.putUp("rail-station", side, { tx: stAX, ty: stAY, width: 3, height: 2 });
            const stB = scene.base.putUp("rail-station", side, { tx: stBX, ty: stBY, width: 3, height: 2 });
            const via = [[cornerX, cornerY], [cornerX, stBY]];
            scene.commandSystem.enqueue(
                COMMAND_TYPES.BUILD_LINE,
                { kind: "railway", fromId: stA.id, toId: stB.id, via },
                { tick: scene.world.tick + 1, playerId: side }
            );
            // Step a few ticks so line posts stand and the train consist spawns
            for (let i = 0; i < 6; i++) {
                scene.commandSystem.processTick(scene.world.tick + 1, { world: scene.world, match: scene.match, onEvent: (e) => scene.base.handleCommand(e) });
                scene.world.update(1 / 15);
            }
            const eng = scene.world.getEntitiesWith(TrainComponent).find((e) => {
                const tr = e.getComponent(TrainComponent);
                return tr.from === stA.id || tr.to === stA.id;
            });
            if (!eng) throw new CheatError("Railway train did not spawn.");
            const train = eng.getComponent(TrainComponent);
            train.consist = isEc56Preset ? [...presetWagons] : Array(carCount).fill("freight");
            train.moving = true;
            train.wait = 0;
            train.heading = 1;
            const line = scene.transport?.lines?.get?.(side)?.find((l) => l.from === train.from && l.to === train.to);
            if (line) {
                if (isEc56Preset) {
                    setLineFixedWagons(scene.match, side, line, presetWagons);
                }
                scene.transport.ensureConsistCars(side, eng, line);
                const specs = createConsistSpecs(train.consist, line.rule.train.consist);
                const totalTiles = line.points.slice(1).reduce((s, p, i) => s + Math.hypot(p.x - line.points[i].x, p.y - line.points[i].y), 0) / tileSize;
                const bounds = consistTravelBounds(totalTiles, specs);
                const target = distArg !== undefined
                    ? Number(distArg)
                    : Math.min(bounds.maxCenter - 0.5, Math.max(bounds.minCenter + 0.5, 6.2));
                train.distance = target;
                scene.transport.runTrain(eng, line, 0);
            }
            if (cam) {
                if (typeof cam.zoom === "function") cam.zoom(1.15);
                if (typeof cam.centerOn === "function") {
                    cam.centerOn((cornerX - 1.2) * tileSize, (cornerY + 1.4) * tileSize);
                }
                if (typeof cam.setPosition === "function") {
                    cam.setPosition(cam.targetX ?? cam.x, cam.targetY ?? cam.y);
                }
                scene.terrainRenderer?.updateViewport?.({
                    x: cam.x,
                    y: cam.y,
                    width: cam.screenWidth / (cam.scale || 1),
                    height: cam.screenHeight / (cam.scale || 1)
                });
            }
            scene.baseControls?.refresh?.();
            return `Train curve (${side}): 1 engine + ${carCount} carriages rounding (${cornerX},${cornerY})`;
        }
    },
    wreckdemo: {
        usage: "wreckdemo [role] [a|b|c] [style]",
        help: "Sculpt a shallow harbour mouth and sink a ship (default: UNCC frigate) across the channel with foam, oil, driftwood and crates (NV13)",
        run(scene, [role = "frigate", faction = "a", style = "sink-break"]) {
            const side = parseFaction(faction, scene.match);
            const map = scene.tileMap;
            if (!map) throw new CheatError("No active tile map.");
            const tileSize = map.tileSize || 48;
            const cx = Math.max(24, Math.floor(map.width / 2) - 24);
            const cy = Math.max(24, Math.floor(map.height / 2) - 24);
            const grid = scene.terrainRenderer?.grid;

            // Carve a 5-tile-wide shallow harbour mouth flanked by twin rocky headlands.
            for (let y = Math.max(0, cy - 20); y <= Math.min(map.height - 1, cy + 20); y++) {
                for (let x = Math.max(0, cx - 20); x <= Math.min(map.width - 1, cx + 20); x++) {
                    const dx = x - cx;
                    const dy = y - cy;
                    const inHeadland = Math.abs(dy) <= 2 && Math.abs(dx) >= 3;
                    const tId = inHeadland
                        ? (Math.abs(dx) === 3 ? TERRAIN.SHORE : TERRAIN.GROUND)
                        : TERRAIN.WATER;
                    const depth = tId !== TERRAIN.WATER
                        ? WATER_DEPTH.NONE
                        : (Math.abs(dy) <= 4 ? WATER_DEPTH.SHALLOW : (Math.abs(dy) <= 8 ? WATER_DEPTH.MIDDLE : WATER_DEPTH.DEEP));
                    map.setTerrain(x, y, tId);
                    if (tId === TERRAIN.WATER) map.setWaterDepth?.(x, y, depth);
                    if (grid?.tiles) {
                        const idx = y * grid.width + x;
                        grid.tiles[idx] = tId;
                        if (grid.waterDepth) grid.waterDepth[idx] = depth;
                    }
                }
            }
            if (scene.terrainRenderer) {
                scene.terrainRenderer.autotileGrid = null;
                scene.terrainRenderer.redrawAll?.(grid ?? scene.terrainRenderer.grid);
                scene.terrainRenderer.invalidateAll?.();
            }
            scene.pathfindingSystem?.nav?.refresh(cx - 20, cy - 20, cx + 20, cy + 20);

            const wx = (cx + 0.5) * tileSize;
            const wy = (cy + 0.5) * tileSize;
            const ship = scene.entityFactory.createUnit(role, wx, wy, side);
            if (!ship) throw new CheatError(`Could not spawn ship "${role}"`);
            const tr = ship.getComponent(TransformComponent);
            if (tr) tr.rotation = 0; // Lying broadside East-West across the N-S mouth
            const hp = ship.getComponent(HealthComponent);
            if (hp) { hp.currentHealth = 0; hp.isDead = true; }
            const unit = ship.getComponent(UnitComponent);
            if (unit) unit.canMove = false;
            ship.addComponent(new SinkingShipComponent({
                durationSeconds: Math.min(4.5, sinkDurationForShip(role, scene.gameData?.units)),
                sinkStyle: style,
                scuttled: false,
                initialRotation: 0,
                shipType: role,
                faction: side
            }));
            scene.world.refreshEntity?.(ship);

            // Spawn a friendly gunboat north of the mouth so the player can see the blocked channel.
            const gunboat = scene.entityFactory.createUnit("gunboat", wx, (cy - 4.5) * tileSize, side);
            const gTr = gunboat?.getComponent?.(TransformComponent);
            if (gTr) gTr.rotation = Math.PI / 2;

            scene.loadSeaArt?.();
            const cam = scene.services?.camera;
            if (cam) {
                if (typeof cam.zoom === "function") cam.zoom(1.1);
                if (typeof cam.centerOn === "function") cam.centerOn(wx, wy - tileSize * 1.1);
                if (typeof cam.setPosition === "function") cam.setPosition(cam.targetX ?? cam.x, cam.targetY ?? cam.y);
                scene.terrainRenderer?.updateViewport?.({
                    x: cam.x,
                    y: cam.y,
                    width: cam.screenWidth / (cam.scale || 1),
                    height: cam.screenHeight / (cam.scale || 1)
                });
            }
            return `Harbour mouth sculpted at (${cx},${cy}); ${role} sinking (${style}) across channel.`;
        }
    },
    shipdirections: {
        usage: "shipdirections [role] [a|b|c]",
        help: "Sculpt a 48x48 deep-water arena and spawn 8 ships sailing outward in N, NE, E, SE, S, SW, W, NW (GV128)",
        run(scene, [role = "frigate", faction = "a"]) {
            const side = parseFaction(faction, scene.match);
            const map = scene.tileMap;
            if (!map) throw new CheatError("No active tile map.");
            const tileSize = map.tileSize || 48;
            const cx = Math.max(28, Math.floor(map.width / 2) - 20);
            const cy = Math.max(28, Math.floor(map.height / 2) - 20);
            const halfSpan = 24;
            const minX = Math.max(0, cx - halfSpan);
            const maxX = Math.min(map.width - 1, cx + halfSpan);
            const minY = Math.max(0, cy - halfSpan);
            const maxY = Math.min(map.height - 1, cy + halfSpan);
            const grid = scene.terrainRenderer?.grid;

            for (let y = minY; y <= maxY; y++) {
                for (let x = minX; x <= maxX; x++) {
                    map.setTerrain(x, y, TERRAIN.WATER);
                    map.setWaterDepth?.(x, y, WATER_DEPTH.DEEP);
                    if (grid?.tiles) {
                        const idx = y * grid.width + x;
                        grid.tiles[idx] = TERRAIN.WATER;
                        if (grid.waterDepth) grid.waterDepth[idx] = WATER_DEPTH.DEEP;
                    }
                }
            }
            if (scene.terrainRenderer) {
                scene.terrainRenderer.autotileGrid = null;
                scene.terrainRenderer.redrawAll?.(grid ?? scene.terrainRenderer.grid);
                scene.terrainRenderer.invalidateAll?.();
            }
            scene.pathfindingSystem?.nav?.refresh(minX, minY, maxX, maxY);

            // Clear any units inside the sculpted arena so repeated calls never overlap.
            const wx = (cx + 0.5) * tileSize;
            const wy = (cy + 0.5) * tileSize;
            const arenaMinPxX = minX * tileSize;
            const arenaMaxPxX = (maxX + 1) * tileSize;
            const arenaMinPxY = minY * tileSize;
            const arenaMaxPxY = (maxY + 1) * tileSize;
            const toRemove = [];
            for (const entity of scene.world.entities || []) {
                if (!entity?.hasComponent?.(UnitComponent)) continue;
                const t = entity.getComponent(TransformComponent);
                if (!t) continue;
                if (t.x >= arenaMinPxX && t.x <= arenaMaxPxX && t.y >= arenaMinPxY && t.y <= arenaMaxPxY) {
                    toRemove.push(entity);
                }
            }
            for (const entity of toRemove) scene.world.removeEntity(entity);

            const isLarge = ["cruiser", "aircraft-carrier", "container-ship"].includes(role);
            const ringTiles = isLarge ? 7.5 : 5.5;
            const headings = [
                -Math.PI / 2,
                -Math.PI / 4,
                0,
                Math.PI / 4,
                Math.PI / 2,
                (3 * Math.PI) / 4,
                Math.PI,
                (-3 * Math.PI) / 4
            ];
            let spawned = 0;
            for (const theta of headings) {
                const cosT = Math.cos(theta);
                const sinT = Math.sin(theta);
                const sx = wx + cosT * ringTiles * tileSize;
                const sy = wy + sinT * ringTiles * tileSize;
                const ship = scene.entityFactory.createUnit(role, sx, sy, side);
                if (!ship) throw new CheatError(`Could not spawn ship "${role}"`);
                const tr = ship.getComponent(TransformComponent);
                if (tr) tr.rotation = theta;
                const combat = ship.getComponent(CombatComponent);
                if (combat) {
                    combat.turretRotation = theta;
                    if (Array.isArray(combat.turrets)) {
                        for (const t of combat.turrets) {
                            t.fRotation = toFixed(theta + (t.restAngleRad || 0));
                        }
                    }
                }
                const mv = ship.getComponent(MovementComponent);
                if (mv) {
                    mv.hullX = cosT;
                    mv.hullY = sinT;
                    mv.hullRotation = tr ? tr.fRotation : null;
                    mv.setTarget(sx + cosT * 14 * tileSize, sy + sinT * 14 * tileSize);
                    mv.pathPlanned = true;
                }
                spawned++;
            }

            scene.skirmishAI = null;
            if (scene.match) scene.match.revealMap = true;
            scene.loadSeaArt?.();
            const cam = scene.services?.camera;
            if (cam) {
                if (typeof cam.zoom === "function") cam.zoom(isLarge ? 0.54 : 0.68);
                if (typeof cam.centerOn === "function") cam.centerOn(wx, wy);
                if (typeof cam.setPosition === "function") cam.setPosition(cam.targetX ?? cam.x, cam.targetY ?? cam.y);
                scene.terrainRenderer?.updateViewport?.({
                    x: cam.x,
                    y: cam.y,
                    width: cam.screenWidth / (cam.scale || 1),
                    height: cam.screenHeight / (cam.scale || 1)
                });
            }
            return `Spawned ${spawned} ${role} (${side}) sailing in 8 directions around (${cx},${cy}).`;
        }
    },
    quaydemo: {
        usage: "quaydemo [n|e|s|w] [a|b|c]",
        help: "Sculpt a deep-water coastline and place a container quay with stacks and cranes facing n, e, s or w (NV17)",
        run(scene, [dirRaw = "s", faction = "a"]) {
            const dirMap = { n: 0, north: 0, e: 1, east: 1, s: 2, south: 2, w: 3, west: 3 };
            const dirKey = String(dirRaw).toLowerCase();
            if (!(dirKey in dirMap)) {
                throw new CheatError(`Direction must be n, e, s, or w, got "${dirRaw}"`);
            }
            const facing = dirMap[dirKey];
            const side = parseFaction(faction, scene.match);
            const map = scene.tileMap;
            if (!map) throw new CheatError("No active tile map.");
            const tileSize = map.tileSize || 48;
            const cx = Math.max(24, Math.floor(map.width / 2) - 24);
            const cy = Math.max(24, Math.floor(map.height / 2) - 24);

            // Clear a generous coastal region with 3 land rows & deep water in front.
            const w = facing === 0 || facing === 2 ? 8 : 5;
            const h = facing === 0 || facing === 2 ? 5 : 8;
            const tx = cx - Math.floor(w / 2);
            const ty = cy - Math.floor(h / 2);
            const shoreX = facing === 1 ? tx + 3 : (facing === 3 ? tx + 2 : cx);
            const shoreY = facing === 2 ? ty + 3 : (facing === 0 ? ty + 2 : cy);

            const grid = scene.terrainRenderer?.grid;
            for (let y = Math.max(0, cy - 22); y <= Math.min(map.height - 1, cy + 22); y++) {
                for (let x = Math.max(0, cx - 22); x <= Math.min(map.width - 1, cx + 22); x++) {
                    const isWater = (facing === 2 && y >= shoreY)
                        || (facing === 0 && y < shoreY)
                        || (facing === 1 && x >= shoreX)
                        || (facing === 3 && x < shoreX);
                    const isShore = !isWater && (
                        (facing === 2 && y === shoreY - 1)
                        || (facing === 0 && y === shoreY)
                        || (facing === 1 && x === shoreX - 1)
                        || (facing === 3 && x === shoreX)
                    );
                    const tId = isWater ? TERRAIN.WATER : (isShore ? TERRAIN.SHORE : TERRAIN.GROUND);
                    map.setTerrain(x, y, tId);
                    const dist = facing === 2 ? y - shoreY
                        : facing === 0 ? shoreY - 1 - y
                            : facing === 1 ? x - shoreX
                                : shoreX - 1 - x;
                    const depth = isWater
                        ? (dist <= 2 ? WATER_DEPTH.SHALLOW : (dist <= 5 ? WATER_DEPTH.MIDDLE : WATER_DEPTH.DEEP))
                        : WATER_DEPTH.NONE;
                    if (isWater) map.setWaterDepth?.(x, y, depth);
                    if (grid?.tiles) {
                        const idx = y * grid.width + x;
                        grid.tiles[idx] = tId;
                        if (grid.waterDepth) grid.waterDepth[idx] = depth;
                    }
                }
            }
            if (scene.terrainRenderer) {
                scene.terrainRenderer.autotileGrid = null;
                scene.terrainRenderer.redrawAll?.(grid ?? scene.terrainRenderer.grid);
                scene.terrainRenderer.invalidateAll?.();
            }

            const placeX = (tx + w / 2) * tileSize;
            const placeY = (ty + h / 2) * tileSize;
            // Spawn a power plant 7 tiles inland (within powerRange, near/off frame edge) so the quay runs powered.
            const landX = placeX + (facing === 1 ? -7 : (facing === 3 ? 7 : 0)) * tileSize;
            const landY = placeY + (facing === 2 ? -7 : (facing === 0 ? 7 : 0)) * tileSize;
            const powerPlant = scene.entityFactory.createBuilding("power", landX, landY, side);
            if (powerPlant) {
                const pb = powerPlant.getComponent(BuildingComponent);
                if (pb) {
                    pb.constructing = false;
                    pb.constructionProgress = 1;
                    pb.powered = true;
                }
            }
            const entity = scene.entityFactory.createBuilding("container-quay", placeX, placeY, side, { facing });
            if (!entity) throw new CheatError("Could not spawn container-quay.");
            const b = entity.getComponent(BuildingComponent);
            if (b) {
                b.constructing = false;
                b.constructionProgress = 1;
                b.powered = true;
                b.working = true;
            }
            if (scene.power) {
                scene.power.dirty = true;
                scene.power.update?.(0);
            }
            map.setBuildingOccupancy(entity.id, tx, ty, w, h);
            const quay = entity.getComponent(ContainerQuayComponent);
            if (quay) {
                const sample = [
                    { material: "steel", amount: 2, boxKind: "open-box" },
                    { material: "diesel", amount: 2, boxKind: "tank-frame" },
                    { material: "crystal", amount: 2, boxKind: "shielded-box" },
                    { material: "food", amount: 2, boxKind: "cooled-box" },
                    { material: "helium", amount: 2, boxKind: "bottle-frame" },
                    { material: "animals", amount: 2, boxKind: "slatted-box" },
                    { material: "concrete", amount: 2, boxKind: "closed-box" },
                    { material: "steel", amount: 2, boxKind: "open-box" },
                    { material: "diesel", amount: 2, boxKind: "tank-frame" },
                    { material: "crystal", amount: 2, boxKind: "shielded-box" },
                    { material: "food", amount: 2, boxKind: "cooled-box" },
                    { material: "plastics", amount: 2, boxKind: "closed-box" }
                ];
                quay.stacks = sample.map((s) => ({ ...s, creditedBaseId: null }));
                for (const c of quay.cranes) c.busy = true;
            }
            const cam = scene.services?.camera;
            if (cam) {
                if (typeof cam.zoom === "function") cam.zoom(1.9);
                if (typeof cam.centerOn === "function") cam.centerOn(placeX, placeY);
                if (typeof cam.setPosition === "function") cam.setPosition(cam.targetX ?? cam.x, cam.targetY ?? cam.y);
                scene.terrainRenderer?.updateViewport?.({
                    x: cam.x,
                    y: cam.y,
                    width: cam.screenWidth / (cam.scale || 1),
                    height: cam.screenHeight / (cam.scale || 1)
                });
            }
            scene.baseControls?.refresh?.();
            return `Container quay demo (${dirKey}, facing=${facing}, ${side}) at (${tx},${ty})`;
        }
    },
    secondbase: {
        usage: "secondbase [build|line] [a|b|c]",
        help: "Stage two bases joined by a railway with a stopped Advanced power plant at HQ 2 showing EC69 reasons",
        run(scene, [modeRaw = "build", factionArg = "a"]) {
            const mode = String(modeRaw).toLowerCase() === "line" ? "line" : "build";
            const side = parseFaction(factionArg, scene.match);
            const map = scene.tileMap;
            if (!map || !scene.base) throw new CheatError("No active base system.");
            const tileSize = map.tileSize || 48;
            const cam = scene.services?.camera ?? scene.camera;
            const w = map.width || 128;
            const h = map.height || 128;
            const cx = Math.floor(((cam?.x ?? 0) + (cam?.screenWidth ?? 1280) / (2 * (cam?.scale ?? 1))) / tileSize);
            const cy = Math.floor(((cam?.y ?? 0) + (cam?.screenHeight ?? 720) / (2 * (cam?.scale ?? 1))) / tileSize);

            const baseY = Math.max(12, Math.min(h - 14, cy));
            let hq1 = scene.base.yardsOf(side)[0] ?? null;
            let hq1Tx;
            let hq1Ty;
            if (hq1) {
                const tr1 = hq1.getComponent(TransformComponent);
                hq1Tx = Math.max(6, Math.min(w - 10, Math.floor(tr1.x / tileSize) - 2));
                hq1Ty = Math.max(6, Math.min(h - 10, Math.floor(tr1.y / tileSize) - 2));
            } else {
                hq1Tx = Math.max(8, Math.min(w - 44, cx - 22));
                hq1Ty = baseY;
            }
            const hq2Tx = hq1Tx + 30 <= w - 12 ? hq1Tx + 30 : Math.max(8, hq1Tx - 30);
            const hq2Ty = hq1Ty;
            const dir = hq2Tx > hq1Tx ? 1 : -1;
            const st1Tx = dir > 0 ? hq1Tx + 6 : hq1Tx - 4;
            const st2Tx = dir > 0 ? hq2Tx - 5 : hq2Tx + 6;
            const stY = hq1Ty + 1;

            const minX = Math.max(1, Math.min(hq1Tx, hq2Tx, st1Tx, st2Tx) - 4);
            const maxX = Math.min(w - 2, Math.max(hq1Tx, hq2Tx, st1Tx, st2Tx) + 10);
            const minY = Math.max(1, hq1Ty - 4);
            const maxY = Math.min(h - 2, hq1Ty + 12);
            for (let y = minY; y <= maxY; y++) {
                for (let x = minX; x <= maxX; x++) {
                    map.setTerrain(x, y, TERRAIN.GROUND);
                    map.setTree?.(x, y, 0);
                }
            }
            scene.terrainRenderer?.markRegionDirty?.(minX, minY, maxX - minX + 1, maxY - minY + 1);

            const realFaction = scene.base.factionOf(side);
            const idFor = (role) => resolveForFaction(role, "buildings", realFaction, scene.base.buildingDefs) || role;
            const hqId = idFor("hq");
            const powerId = idFor("power");
            const refineryId = idFor("refinery");
            const factoryId = idFor("factory");
            const advPowerId = idFor("power-adv");
            const stationId = idFor("rail-station");

            const putIfFree = (type, tx, ty) => {
                const def = scene.base.buildingDefs.get(type);
                if (!def) return null;
                return scene.base.putUp(type, side, { tx, ty, width: def.width, height: def.height });
            };
            if (!hq1) {
                for (const u of scene.world.getEntitiesWith(UnitComponent, TransformComponent)) {
                    if ((u.getComponent(UnitComponent)?.playerId ?? u.getComponent(UnitComponent)?.faction) !== side) continue;
                    const ut = u.getComponent(UnitComponent)?.unitType || "";
                    if (ut.includes("builder") || ut.includes("mcv")) {
                        const pos = u.getComponent(TransformComponent);
                        if (pos.x >= minX * tileSize && pos.x <= maxX * tileSize && pos.y >= minY * tileSize && pos.y <= maxY * tileSize) {
                            u.active = false;
                        }
                    }
                }
                hq1 = putIfFree(hqId, hq1Tx, hq1Ty);
            }
            putIfFree(powerId, hq1Tx, hq1Ty + 6);
            putIfFree(refineryId, hq1Tx + 2, hq1Ty + 6);
            putIfFree(factoryId, hq1Tx, hq1Ty + 10);
            const hq2 = putIfFree(hqId, hq2Tx, hq2Ty);
            putIfFree(powerId, hq2Tx + 1, hq2Ty + 6);
            const st1 = putIfFree(stationId, st1Tx, stY);
            const st2 = putIfFree(stationId, st2Tx, stY);
            scene.base.markTierResearched(side, 2);

            // Step once so BaseStockSystem discovers the new faction depots and builds both bases
            scene.world.update(1 / 15);
            scene.world.update(1 / 15);
            if (scene.baseStocks?.refresh) scene.baseStocks.refresh();

            // Place a steel reserve needed by HQ 1 so steel reports "Headquarters 1 needs its own"
            scene.commandSystem.enqueue(
                COMMAND_TYPES.BUILD_LINE,
                { kind: "railway", fromId: st1.id, toId: st2.id },
                { tick: scene.world.tick + 1, playerId: side }
            );
            addFactionResource(scene.match, side, "steel", 80);
            const basesNow = basesOf(scene.match, side);
            const b1 = basesNow.find((b) => b.depots.some((d) => d.id === hq1.id)) ?? basesNow[0];
            if (b1?.goods) b1.goods.steel = (b1.goods.steel ?? 0) + 80;
            for (let i = 0; i < 6; i++) {
                scene.commandSystem.processTick(scene.world.tick + 1, { world: scene.world, match: scene.match, onEvent: (e) => scene.base.handleCommand(e) });
                scene.world.update(1 / 15);
            }

            const refreshed = basesOf(scene.match, side);
            const base1 = refreshed.find((b) => b.depots.some((d) => d.id === hq1.id)) ?? refreshed[0];
            const base2 = refreshed.find((b) => b.depots.some((d) => d.id === hq2.id)) ?? refreshed[refreshed.length - 1];
            const eng0 = scene.world.getEntitiesWith(TrainComponent).find((e) => {
                const tr = e.getComponent(TrainComponent);
                return tr.from === st1.id || tr.to === st1.id;
            });
            if (eng0) {
                const t0 = eng0.getComponent(TrainComponent);
                t0.cargo = {};
                t0.wagonLoads = [];
            }
            if (base1?.goods && base2?.goods && base1 !== base2) {
                Object.assign(base1.goods, { food: 40, concrete: 40, steel: 14, copper: 10, crystal: 12, diesel: 40 });
                Object.assign(base2.goods, { food: 4, concrete: 20, steel: 0, copper: 0, crystal: 10, diesel: 0 });
                if (scene.match.resources?.[side]) {
                    Object.assign(scene.match.resources[side], {
                        food: 44, concrete: 60, steel: 14, copper: 10, crystal: 22, diesel: 40, "dirty-energy": 40
                    });
                }
            }

            // HQ 1 builds a Vehicle Factory (steel: 22), holding back all steel at HQ 1
            scene.commandSystem.enqueue(COMMAND_TYPES.BUILD, { itemId: factoryId, category: "building", buildingId: hq1.id }, { tick: scene.world.tick + 1, playerId: side });
            // HQ 2 builds an Advanced power plant (needs steel and copper; concrete/crystal/food are covered)
            scene.commandSystem.enqueue(COMMAND_TYPES.BUILD, { itemId: advPowerId, category: "building", buildingId: hq2.id }, { tick: scene.world.tick + 1, playerId: side });
            for (let i = 0; i < 6; i++) {
                scene.commandSystem.processTick(scene.world.tick + 1, { world: scene.world, match: scene.match, onEvent: (e) => scene.base.handleCommand(e) });
                scene.world.update(1 / 15);
            }

            // Re-fetch current bases and re-pin exact stocks and mid-track train carrying 4 copper toward HQ 2
            const latestBases = basesOf(scene.match, side);
            const cur1 = latestBases.find((b) => b.depots.some((d) => d.id === hq1.id)) ?? latestBases[0];
            const cur2 = latestBases.find((b) => b.depots.some((d) => d.id === hq2.id)) ?? latestBases[latestBases.length - 1];
            if (cur1?.goods && cur2?.goods && cur1 !== cur2) {
                cur1.goods.steel = 14;
                cur1.goods.copper = 10;
                cur2.goods.steel = 0;
                cur2.goods.copper = 0;
                cur2.goods.concrete = Math.max(20, cur2.goods.concrete || 0);
                cur2.goods.crystal = Math.max(10, cur2.goods.crystal || 0);
                if (scene.match.resources?.[side]) {
                    scene.match.resources[side].steel = 14;
                    scene.match.resources[side].copper = 10;
                    scene.match.resources[side].concrete = (cur1.goods.concrete || 0) + (cur2.goods.concrete || 0);
                    scene.match.resources[side].crystal = (cur1.goods.crystal || 0) + (cur2.goods.crystal || 0);
                }
            }
            const eng = scene.world.getEntitiesWith(TrainComponent).find((e) => {
                const tr = e.getComponent(TrainComponent);
                return tr.from === st1.id || tr.to === st1.id;
            });
            const line = scene.transport?.lines?.get?.(side)?.find((l) => l.from === Math.min(st1.id, st2.id) && l.to === Math.max(st1.id, st2.id));
            if (eng && line) {
                const tr = eng.getComponent(TrainComponent);
                tr.heading = st2.id > st1.id ? 1 : -1;
                tr.moving = true;
                tr.wait = 0;
                tr.cargo = { copper: 4 };
                tr.wagonLoads = [{ carIndex: 1, wagonKind: "flat-wagon", resourceType: "copper", amount: 4 }];
                const specs = createConsistSpecs(tr.consist || ["freight"], line.rule.train.consist);
                const lenTiles = line.points.slice(1).reduce((s, p, i) => s + Math.hypot(p.x - line.points[i].x, p.y - line.points[i].y), 0) / tileSize;
                const bounds = consistTravelBounds(lenTiles, specs);
                tr.distance = (bounds.minCenter + bounds.maxCenter) / 2;
                scene.transport.runTrain(eng, line, 0);
            }
            scene.base.refreshPausedReasons(side, { force: true });
            scene.stepShortageWarnings?.();
            scene.refreshAlertFeed?.();

            if (mode === "line" && line) {
                scene.selectionSystem?.clearSelection?.();
                scene.baseControls?.pickLine?.(line);
            } else {
                scene.selectionSystem?.clearSelection?.();
                scene.selectionSystem?.selectEntity?.(hq2);
                if (scene.baseControls) scene.baseControls.page = "buildings";
            }
            scene.baseControls?.refresh?.();

            if (cam) {
                const focusTx = mode === "line" ? (st1Tx + st2Tx) / 2 + 1 : (st2Tx + hq2Tx) / 2 + 2;
                if (typeof cam.zoom === "function") cam.zoom(mode === "line" ? 0.9 : 1.0);
                if (typeof cam.centerOn === "function") cam.centerOn(focusTx * tileSize, (hq2Ty + 2.5) * tileSize);
                if (typeof cam.setPosition === "function") cam.setPosition(cam.targetX ?? cam.x, cam.targetY ?? cam.y);
                scene.terrainRenderer?.updateViewport?.({
                    x: cam.x,
                    y: cam.y,
                    width: cam.screenWidth / (cam.scale || 1),
                    height: cam.screenHeight / (cam.scale || 1)
                });
            }
            const hq2Entry = scene.base.lineOf(side, hq2.id)[0];
            return `Second base (${mode}, ${side}): ${hq2Entry?.pausedMessage || "ready"}`;
        }
    },
    superweapon: {
        usage: "superweapon <ready|fire> [weapon|a|b|c] [tx,ty] [a|b|c]",
        help: "Charge a side's superweapon or fire atomic-bomber / crystal-gas-rocket / splinter-missile",
        run(scene, args) {
            const sw = scene.superweaponSystem ?? scene.world?.superweaponSystem;
            if (!sw) throw new CheatError("Superweapon system is not active.");
            const sub = (args[0] || "").toLowerCase();
            if (sub === "ready") {
                const side = parseFaction(args[1], scene.match);
                const slot = sw.setReady(side);
                if (!slot) throw new CheatError("Superweapons are disabled for this match.");
                scene.baseControls?.refresh?.();
                return `${slot.weaponId} is ready for ${side}`;
            }
            if (sub === "fire") {
                const knownWeapons = new Set(["atomic-bomber", "crystal-gas-rocket", "splinter-missile"]);
                let weaponId = null;
                let idx = 1;
                if (knownWeapons.has((args[idx] || "").toLowerCase())) {
                    weaponId = args[idx].toLowerCase();
                    idx++;
                }
                const ts = scene.tileMap?.tileSize ?? 48;
                const cam = scene.services?.camera;
                let targetX = cam ? (cam.x + (cam.screenWidth / (cam.scale || 1)) * 0.5) : ts * 32;
                let targetY = cam ? (cam.y + (cam.screenHeight / (cam.scale || 1)) * 0.5) : ts * 32;
                if (args[idx] && /^\d+(?:\.\d+)?,\d+(?:\.\d+)?$/.test(args[idx])) {
                    const [tx, ty] = args[idx].split(",").map(Number);
                    targetX = (tx + 0.5) * ts;
                    targetY = (ty + 0.5) * ts;
                    idx++;
                }
                const side = parseFaction(args[idx], scene.match);
                const res = sw.fire(side, { weaponId, x: targetX, y: targetY, force: true });
                if (!res?.ok) throw new CheatError(`Superweapon refused: ${res?.reason || "unknown"}`);
                scene.baseControls?.refresh?.();
                return `Fired ${res.weaponId} (${side}) at (${Math.round(res.targetX / ts)},${Math.round(res.targetY / ts)})`;
            }
            throw new CheatError("Use superweapon ready [a|b|c] or superweapon fire [atomic-bomber|crystal-gas-rocket|splinter-missile] [tx,ty] [a|b|c]");
        }
    }
};

export function helpText() {
    const width = Math.max(...Object.values(COMMANDS).map((c) => c.usage.length));
    return Object.values(COMMANDS).map((c) => `${c.usage.padEnd(width)}  ${c.help}`).join("\n");
}

/**
 * Run one typed line.
 *
 * @param {string} line
 * @param {object|null} scene - the running match, or null outside one
 * @returns {{ok: boolean, text: string}}
 */
export function runCheat(line, scene) {
    const [name, ...args] = line.trim().split(/\s+/);
    if (!name) return { ok: true, text: "" };
    const key = name.toLowerCase();
    if (key === "help") return { ok: true, text: helpText() };
    if (!Object.hasOwn(COMMANDS, key)) {
        return { ok: false, text: `Unknown command "${name}". Type help for the list.` };
    }
    if (!scene) return { ok: false, text: "Start a match first." };
    try {
        return { ok: true, text: COMMANDS[key].run(scene, args) };
    } catch (error) {
        if (!(error instanceof CheatError)) throw error;
        return { ok: false, text: error.message };
    }
}
