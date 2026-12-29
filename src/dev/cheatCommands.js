import { FACTION_IDS, RESOURCE_IDS, producerCapabilityForUnit } from "../data/gameData.js";
import { COMMAND_TYPES } from "../core/CommandSystem.js";
import { FuelComponent } from "../ecs/supply/fuel.js";
import { BuildingComponent, CombatComponent, CommandComponent, HealthComponent, TransformComponent, UnitComponent } from "../ecs/Component.js";
import { FarmComponent } from "../ecs/ResourceComponents.js";
import { isUnitProducerBuilding } from "../ecs/building/rallyPoints.js";
import { recomputeBuildingPartGroups } from "../ecs/building/BuildingParts.js";
import { STANCE_LIST, normalizeStance } from "../ecs/combat/stances.js";
import { setEntityVeterancyRank } from "../ecs/combat/veterancy.js";
import { SPECIES } from "../game/livestock.js";
import { addCredits, addFactionResource, addPollution, getMatchSmogTier, MIN_SPEED, MAX_SPEED } from "../game/matchState.js";
import { resolveSideId, factionOfSide } from "../game/players.js";
import { TERRAIN } from "../map/TileMap.js";
import { getDayNightClock, getRoundSteps } from "../game/dayNight.js";
import { addUpgrade } from "../game/upgrades.js";
import { isPumpingRig } from "../ecs/economy/NetworkLines.js";
import { canEndLine, resolveForFaction } from "../data/capabilities.js";
import { surrenderSide } from "../game/winConditions.js";
import { WIND_DIRECTIONS, WIND_STRENGTHS, getWind } from "../map/wind.js";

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

export const COMMANDS = {
    spawn: {
        usage: "spawn <unit> [count] [a|b|c] [dx,dy]",
        help: "Spawn units in the middle of the screen (optional tile offset dx,dy)",
        run(scene, [unitId, count = "1", faction, offsetArg]) {
            const ids = scene.services.gameData.getAvailableUnits().map((unit) => unit.id);
            if (!ids.includes(unitId)) {
                throw new CheatError(`${unitId ? `Unknown unit "${unitId}"` : "Which unit?"}. Units: ${ids.join(", ")}`);
            }
            const n = parseNumber(count, { name: "count", min: 1, max: MAX_SPAWN, integer: true });
            const side = parseFaction(faction, scene.match);
            let offset = null;
            if (offsetArg !== undefined && offsetArg !== "") {
                const match = /^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(offsetArg);
                if (!match) throw new CheatError(`Offset must look like -3,0 or 4.5,0, got "${offsetArg}"`);
                offset = { x: Number(match[1]), y: Number(match[2]) };
            }
            const spawned = offset
                ? scene.spawnUnits(unitId, n, side, offset)
                : scene.spawnUnits(unitId, n, side);
            return `Spawned ${spawned.length} x ${unitId} for ${side}`;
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
            return `Reveal map: ${scene.match.revealMap ? "on" : "off"} (no visible effect until fog of war exists)`;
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
        usage: "build <building> [a|b|c] [healthPercent] [dx,dy]",
        help: "Place a finished building near view centre (optionally damaged, optional tile offset dx,dy)",
        run(scene, [buildingId, faction, healthPct = "100", offsetArg]) {
            const ids = scene.services.gameData.getAvailableBuildings().map((b) => b.id);
            if (!ids.includes(buildingId)) {
                throw new CheatError(`${buildingId ? `Unknown building "${buildingId}"` : "Which building?"}. Buildings: ${ids.join(", ")}`);
            }
            const side = parseFaction(faction, scene.match);
            const pct = parseNumber(healthPct, { name: "healthPercent", min: 1, max: 100 });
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
            const health = entity.getComponent(HealthComponent);
            if (health && pct < 100) {
                health.currentHealth = Math.max(1, Math.round((health.maxHealth * pct) / 100));
            }
            scene.buildingDamageSystem?.update?.();
            return `Built ${buildingId} for ${side} at ${pct}% HP`;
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
            const ok = scene.base.buildLine(side, { kind, fromId: pair[0].entity.id, toId: pair[1].entity.id, via });
            scene.power?.update?.();
            scene.transport?.lines?.clear?.();
            scene.baseControls?.refresh?.();
            if (!ok) throw new CheatError(`Could not build ${kind} between entities ${pair[0].entity.id} and ${pair[1].entity.id}.`);
            return `Built ${kind} for ${side} (${pair[0].entity.id} -> ${pair[1].entity.id})`;
        }
    },

    farm: {
        usage: "farm <1|2|3> [a|b|c] [dx,dy]",
        help: "Place a finished farm upgraded to tier 1, 2, or 3 with stocked livestock (optional tile offset dx,dy)",
        run(scene, [tierArg = "1", faction, offsetArg]) {
            const tier = parseNumber(tierArg, { name: "tier", min: 1, max: 3, integer: true });
            const side = parseFaction(faction, scene.match);
            const { camera } = scene.services;
            const centre = camera.screenToWorld(camera.screenWidth / 2, camera.screenHeight / 2);
            const tileSize = scene.services.gameData.getTileSize?.() ?? scene.tileMap?.tileSize ?? 48;
            let placeX = centre.x;
            let placeY = centre.y;
            if (offsetArg !== undefined && offsetArg !== "") {
                const match = /^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(offsetArg);
                if (!match) throw new CheatError(`Offset must look like -5,0 or 4,2, got "${offsetArg}"`);
                placeX = centre.x + Number(match[1]) * tileSize;
                placeY = centre.y + Number(match[2]) * tileSize;
            }
            const entity = scene.entityFactory.createBuilding("farm", placeX, placeY, side);
            if (!entity) throw new CheatError("Could not place farm.");
            const b = entity.getComponent(BuildingComponent);
            if (b) {
                b.constructing = false;
                b.constructionProgress = 1;
                if (scene.tileMap && b.blocksGround !== false) {
                    const width = Math.max(1, Math.round((b.footprintWidth || tileSize * 3) / tileSize));
                    const height = Math.max(1, Math.round((b.footprintHeight || tileSize * 3) / tileSize));
                    scene.tileMap.setBuildingOccupancy(entity.id, Math.round(placeX / tileSize - width / 2), Math.round(placeY / tileSize - height / 2), width, height);
                }
            }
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
        usage: "expand <airfield|station|yard|pier|harbour> [dx,dy|coast] [a|b|c]",
        help: "Spawn an expanded airfield, train station, naval yard, pier or full coastal harbour with modular parts (B20)",
        run(scene, [kind = "airfield", offsetArg, faction]) {
            const side = parseFaction(faction, scene.match);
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

            const recenterCamera = (tx, ty) => {
                camera.centerOn((tx + 0.5) * tileSize, (ty + 1) * tileSize);
                camera.setPosition(camera.targetX, camera.targetY);
                scene.terrainRenderer?.updateViewport?.({
                    x: camera.x,
                    y: camera.y,
                    width: camera.screenWidth / camera.scale,
                    height: camera.screenHeight / camera.scale
                });
            };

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
