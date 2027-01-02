/**
 * Per-player match identity, side resolution, team allegiance, player colours,
 * and legacy faction-keyed save migration (GM19).
 *
 * Every player in a match owns a unique side id (`"player1"`..`"player8"`).
 * `player.faction` (`"factionA" | "factionB" | "factionC"`) only determines
 * what a player can build, its rules/data tuning, and its HUD skin/art prefix.
 * Teams (`"1"`..`"8"` or `"none"` FFA) decide who is an enemy, even when two
 * players share the same faction.
 *
 * Pure deterministic module: zero DOM, PIXI, wall-clock timers, or Math.random().
 */

import { CIVILIAN_FACTION, FACTION_IDS, NEUTRAL_FACTION, parseColor } from "../data/gameData.js";
import { NEUTRAL_COLOR, TEAM_COLORS, getTeamColors } from "../theme/colors.js";

const FACTION_SET = new Set(FACTION_IDS);
/** Factions a match player may hold: the armies plus the civilian mayor. */
const PLAYABLE_FACTION_SET = new Set([...FACTION_IDS, CIVILIAN_FACTION]);

export function playerIdForSlot(slotIndex) {
    const idx = Number.isInteger(slotIndex) && slotIndex >= 0 ? slotIndex : 0;
    return `player${idx + 1}`;
}

function normalizeColorIndex(raw, used, fallbackOrder) {
    if (Number.isInteger(raw)) {
        const wrapped = ((raw % TEAM_COLORS.length) + TEAM_COLORS.length) % TEAM_COLORS.length;
        if (!used.has(wrapped)) return wrapped;
    }
    for (const candidate of fallbackOrder) {
        const wrapped = ((candidate % TEAM_COLORS.length) + TEAM_COLORS.length) % TEAM_COLORS.length;
        if (!used.has(wrapped)) return wrapped;
    }
    for (let i = 0; i < TEAM_COLORS.length; i++) {
        if (!used.has(i)) return i;
    }
    return 0;
}

function normalizeTeamValue(team, fallback = "none") {
    if (team === undefined || team === null || team === "") return fallback;
    return String(team);
}

/**
 * Normalize a match's player list so every active player has a unique `id`,
 * valid `faction`, unique `colorIndex` (`0..7`), and explicit `team`.
 *
 * Preserves `isHuman: undefined` when neither `isHuman`, `type`, nor
 * `aiDifficulty` is provided so headless/unit tests with dummy opponent entries
 * remain passive unless marked as AI.
 */
export function normalizeMatchPlayers(
    rawPlayers,
    { playerFaction = FACTION_IDS[0], playerId = null } = {}
) {
    const fallbackOwnFaction = PLAYABLE_FACTION_SET.has(playerFaction) ? playerFaction : FACTION_IDS[0];
    const fallbackRivalFaction = FACTION_IDS.find((f) => f !== fallbackOwnFaction) || FACTION_IDS[1];

    const filtered = Array.isArray(rawPlayers) && rawPlayers.length > 0
        ? rawPlayers.filter((p) => p && p.type !== "open")
        : [
            { faction: fallbackOwnFaction, isHuman: true },
            { faction: fallbackRivalFaction }
        ];

    const usedIds = new Set();
    const usedColors = new Set();
    const players = filtered.map((p, i) => {
        const slot = Number.isInteger(p.slot) && p.slot >= 0 ? p.slot : i;
        let id = p.id ? String(p.id) : playerIdForSlot(slot);
        if (usedIds.has(id) || id === NEUTRAL_FACTION) {
            let n = i + 1;
            while (usedIds.has(`player${n}`)) n++;
            id = `player${n}`;
        }
        usedIds.add(id);

        const faction = PLAYABLE_FACTION_SET.has(p.faction) ? p.faction : FACTION_IDS[i % FACTION_IDS.length];
        // A side that only does what the mission's script says has no computer player
        const isScript = p.type === "script";
        const aiDifficulty = isScript ? null : p.aiDifficulty
            || (p.type && p.type !== "human" && p.type !== "open" ? p.type : null);
        let isHuman;
        if (isScript) isHuman = false;
        else if (typeof p.isHuman === "boolean") isHuman = p.isHuman;
        else if (p.type === "human") isHuman = true;
        else if (aiDifficulty) isHuman = false;
        else isHuman = undefined;

        const type = p.type || (isHuman === true ? "human" : (aiDifficulty || "human"));
        const factionIndex = FACTION_IDS.indexOf(faction);
        const colorIndex = normalizeColorIndex(
            p.colorIndex,
            usedColors,
            [factionIndex >= 0 ? factionIndex : i, slot, i]
        );
        usedColors.add(colorIndex);

        const team = normalizeTeamValue(p.team, "none");
        const entry = {
            ...p,
            id,
            slot,
            type,
            faction,
            aiDifficulty: aiDifficulty || null,
            colorIndex,
            team
        };
        if (isHuman !== undefined) entry.isHuman = isHuman;
        return entry;
    });

    const localPlayer = (playerId && players.find((p) => p.id === String(playerId)))
        || players.find((p) => p.isHuman === true || p.type === "human")
        || players.find((p) => p.faction === fallbackOwnFaction && p.isHuman !== false && !p.aiDifficulty)
        || players[0];

    return {
        players,
        localPlayer,
        playerId: localPlayer.id,
        playerFaction: localPlayer.faction
    };
}

function playersFrom(matchOrWorld) {
    if (!matchOrWorld) return null;
    if (Array.isArray(matchOrWorld)) return matchOrWorld;
    if (Array.isArray(matchOrWorld.players)) return matchOrWorld.players;
    if (Array.isArray(matchOrWorld.match?.players)) return matchOrWorld.match.players;
    return null;
}

/** Return the ordered list of side ids active in `match`. */
export function sidesOfMatch(match, fallback = FACTION_IDS) {
    if (Array.isArray(match?.players) && match.players.length > 0) {
        return match.players.map((p) => p.id);
    }
    if (match?.resources && typeof match.resources === "object") {
        const keys = Object.keys(match.resources);
        if (keys.length > 0) return keys;
    }
    return [...fallback];
}

/**
 * Look up a player record by unique `id`, or by `faction` ONLY when exactly
 * one player in the match uses that faction (never ambiguous on mirror matches).
 */
export function resolvePlayer(matchOrWorld, sideOrFaction) {
    if (!sideOrFaction || sideOrFaction === NEUTRAL_FACTION) return null;
    const players = playersFrom(matchOrWorld);
    if (!players || players.length === 0) return null;
    const key = String(sideOrFaction);
    const exact = players.find((p) => p.id === key);
    if (exact) return exact;
    if (FACTION_SET.has(key)) {
        const matches = players.filter((p) => p.faction === key);
        if (matches.length === 1) return matches[0];
    }
    return null;
}

/** Resolve a player id or unambiguous legacy faction id to its canonical side id. */
export function resolveSideId(matchOrWorld, sideOrFaction) {
    if (!sideOrFaction || sideOrFaction === NEUTRAL_FACTION) return sideOrFaction;
    const key = String(sideOrFaction);
    const player = resolvePlayer(matchOrWorld, key);
    if (player) return player.id;
    const resources = matchOrWorld?.resources ?? matchOrWorld?.match?.resources;
    if (resources && Object.prototype.propertyIsEnumerable.call(resources, key)) {
        return key;
    }
    return key;
}

/** Return the faction id (`factionA`..`factionC`) belonging to a side id. */
export function factionOfSide(matchOrWorld, side) {
    if (!side || side === NEUTRAL_FACTION) return side;
    if (PLAYABLE_FACTION_SET.has(side)) return side;
    const player = resolvePlayer(matchOrWorld, side);
    if (player?.faction && PLAYABLE_FACTION_SET.has(player.faction)) return player.faction;
    return FACTION_IDS[0];
}

/** Return the explicit team string for `side`, or `null` if unknown. */
export function teamOfSide(matchOrWorld, side) {
    const player = resolvePlayer(matchOrWorld, side);
    if (!player || player.team === undefined || player.team === null || player.team === "") {
        return null;
    }
    return String(player.team);
}

/**
 * Return the DS03 `TEAM_COLORS` entry for a side id, respecting an explicit
 * `colorIndexOverride` when stamped on an entity component.
 */
export function teamColorEntryOfSide(matchOrWorld, side, colorIndexOverride = null) {
    if (!side || side === NEUTRAL_FACTION) return NEUTRAL_COLOR;
    const palette = getTeamColors();
    if (Number.isInteger(colorIndexOverride)) {
        const idx = ((colorIndexOverride % palette.length) + palette.length) % palette.length;
        return palette[idx];
    }
    const player = resolvePlayer(matchOrWorld, side);
    if (player && Number.isInteger(player.colorIndex)) {
        const idx = ((player.colorIndex % palette.length) + palette.length) % palette.length;
        return palette[idx];
    }
    const faction = factionOfSide(matchOrWorld, side);
    const fIdx = FACTION_IDS.indexOf(faction);
    return palette[fIdx >= 0 ? fIdx : 0] || palette[0];
}

/**
 * Return the 0xRRGGBB player colour for a side id. Uses `TEAM_COLORS[colorIndex]`
 * when the side has a player `colorIndex` (or override), falling back to
 * `gameData.getFactionColor(faction)` for legacy faction-only setups.
 */
export function colorOfSide(matchOrWorld, side, gameData = null, colorIndexOverride = null) {
    if (Number.isInteger(colorIndexOverride)) {
        return parseColor(teamColorEntryOfSide(matchOrWorld, side, colorIndexOverride).base);
    }
    const player = resolvePlayer(matchOrWorld, side);
    if (player && Number.isInteger(player.colorIndex)) {
        return parseColor(teamColorEntryOfSide(matchOrWorld, side, player.colorIndex).base);
    }
    if (gameData && typeof gameData.getFactionColor === "function") {
        return gameData.getFactionColor(factionOfSide(matchOrWorld, side));
    }
    return parseColor(teamColorEntryOfSide(matchOrWorld, side).base);
}

/**
 * Attach non-enumerable getter/setter aliases from unique faction ids to their
 * matching `playerId` entries. Invisible to `JSON.stringify`, `Object.keys`,
 * and Jest `toEqual`. Refuses to alias any faction shared by 2+ players.
 */
export function attachUniqueFactionAliases(record, players) {
    if (!record || typeof record !== "object" || !Array.isArray(players)) return record;
    const byFaction = new Map();
    for (const p of players) {
        if (!p?.id || !FACTION_SET.has(p.faction)) continue;
        if (!byFaction.has(p.faction)) byFaction.set(p.faction, []);
        byFaction.get(p.faction).push(p);
    }
    for (const [faction, list] of byFaction.entries()) {
        if (list.length !== 1) continue;
        const pid = list[0].id;
        if (pid === faction) continue;
        if (Object.prototype.hasOwnProperty.call(record, faction)) {
            const desc = Object.getOwnPropertyDescriptor(record, faction);
            if (!desc?.configurable) continue;
            if (desc.enumerable) continue;
        }
        Object.defineProperty(record, faction, {
            configurable: true,
            enumerable: false,
            get() {
                return record[pid];
            },
            set(value) {
                record[pid] = value;
            }
        });
    }
    return record;
}

function remapObjectKeys(obj, factionToPlayerId) {
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) return obj;
    const out = {};
    for (const [k, v] of Object.entries(obj)) {
        const mapped = factionToPlayerId.get(k) ?? k;
        out[mapped] = v;
    }
    return out;
}

function remapSideInPlace(val, factionToPlayerId) {
    if (typeof val !== "string") return val;
    return factionToPlayerId.get(val) ?? val;
}

function remapQueue(queue, factionToPlayerId) {
    if (!queue || typeof queue !== "object") return;
    if (typeof queue.faction === "string") {
        queue.faction = remapSideInPlace(queue.faction, factionToPlayerId);
    }
    if (Array.isArray(queue.items)) {
        for (const item of queue.items) {
            if (!item || typeof item !== "object") continue;
            if (typeof item.faction === "string") {
                item.faction = remapSideInPlace(item.faction, factionToPlayerId);
            }
            if (item.build && typeof item.build.faction === "string") {
                item.build.faction = remapSideInPlace(item.build.faction, factionToPlayerId);
            }
        }
    }
}

/**
 * Migrate a legacy faction-keyed save payload in place so every saved side
 * (`"factionA"`, `"factionB"`, `"factionC"`) becomes its corresponding player
 * id inside `players`. Returns `{ players, migrated, factionToPlayerId }`.
 */
export function migrateSavedMatchToPlayers(savedData, normalizedPlayers) {
    const players = Array.isArray(normalizedPlayers) ? normalizedPlayers.map((p) => ({ ...p })) : [];
    if (!savedData || typeof savedData !== "object") {
        return { players, migrated: false, factionToPlayerId: new Map() };
    }

    const foundLegacyFactions = new Set();
    const recordIfLegacy = (value) => {
        if (typeof value === "string" && FACTION_SET.has(value)) foundLegacyFactions.add(value);
    };

    const match = savedData.match;
    if (match && typeof match === "object") {
        for (const key of ["resources", "credits", "emissions", "surrendered", "startingUnits", "bases", "construction", "upgrades", "lineOrders", "airDropReadyAt"]) {
            if (match[key] && typeof match[key] === "object") {
                for (const k of Object.keys(match[key])) recordIfLegacy(k);
            }
        }
        if (match.trainDue && typeof match.trainDue === "object") {
            for (const k of Object.keys(match.trainDue)) {
                const idx = k.indexOf(":");
                if (idx > 0) recordIfLegacy(k.slice(0, idx));
            }
        }
    }

    const entities = savedData.world?.entities;
    if (Array.isArray(entities)) {
        for (const entity of entities) {
            const c = entity?.components;
            if (!c) continue;
            if (c.UnitComponent && !c.UnitComponent.playerId) recordIfLegacy(c.UnitComponent.faction);
            if (c.BuildingComponent && !c.BuildingComponent.playerId) recordIfLegacy(c.BuildingComponent.faction);
            if (c.SupplySourceComponent) recordIfLegacy(c.SupplySourceComponent.faction);
            if (c.AircraftComponent) recordIfLegacy(c.AircraftComponent.faction);
        }
    }

    if (Array.isArray(savedData.commandQueue)) {
        for (const cmd of savedData.commandQueue) recordIfLegacy(cmd?.playerId);
    }

    if (foundLegacyFactions.size === 0) {
        return { players, migrated: false, factionToPlayerId: new Map() };
    }

    // Ensure every saved faction maps to a unique player entry.
    const usedIds = new Set(players.map((p) => p.id));
    const usedColors = new Set(players.map((p) => p.colorIndex).filter((c) => Number.isInteger(c)));
    const factionToPlayerId = new Map();
    const playerById = new Map(players.map((p) => [p.id, p]));

    for (const faction of FACTION_IDS) {
        if (!foundLegacyFactions.has(faction)) continue;
        let existing = players.find((p) => p.faction === faction && !Array.from(factionToPlayerId.values()).includes(p.id));
        if (!existing) {
            let slot = players.length;
            let id = playerIdForSlot(slot);
            while (usedIds.has(id)) {
                slot++;
                id = playerIdForSlot(slot);
            }
            const fIdx = FACTION_IDS.indexOf(faction);
            const colorIndex = normalizeColorIndex(null, usedColors, [fIdx, slot]);
            usedIds.add(id);
            usedColors.add(colorIndex);
            existing = {
                id,
                slot,
                type: "human",
                faction,
                aiDifficulty: null,
                colorIndex,
                team: "none"
            };
            players.push(existing);
            playerById.set(id, existing);
        }
        factionToPlayerId.set(faction, existing.id);
    }

    if (match && typeof match === "object") {
        for (const key of ["resources", "credits", "emissions", "surrendered", "startingUnits", "bases", "construction", "upgrades", "lineOrders", "airDropReadyAt"]) {
            if (match[key] && typeof match[key] === "object") {
                match[key] = remapObjectKeys(match[key], factionToPlayerId);
            }
        }
        if (match.construction && typeof match.construction === "object") {
            for (const yard of Object.values(match.construction)) {
                if (!yard || typeof yard !== "object") continue;
                remapQueue(yard.queue, factionToPlayerId);
                if (yard.unitQueues && typeof yard.unitQueues === "object") {
                    for (const uq of Object.values(yard.unitQueues)) {
                        remapQueue(uq, factionToPlayerId);
                    }
                }
            }
        }
        if (match.trainDue && typeof match.trainDue === "object") {
            const nextDue = {};
            for (const [k, v] of Object.entries(match.trainDue)) {
                const idx = k.indexOf(":");
                if (idx > 0) {
                    const prefix = k.slice(0, idx);
                    const rest = k.slice(idx + 1);
                    const mapped = factionToPlayerId.get(prefix) ?? prefix;
                    nextDue[`${mapped}:${rest}`] = v;
                } else {
                    nextDue[k] = v;
                }
            }
            match.trainDue = nextDue;
        }
        match.players = players.map((p) => ({ ...p }));
    }

    if (Array.isArray(entities)) {
        for (const entity of entities) {
            const c = entity?.components;
            if (!c) continue;
            for (const compName of ["UnitComponent", "BuildingComponent"]) {
                const comp = c[compName];
                if (!comp) continue;
                if (!comp.playerId && comp.faction && factionToPlayerId.has(comp.faction)) {
                    const pid = factionToPlayerId.get(comp.faction);
                    const p = playerById.get(pid);
                    comp.playerId = pid;
                    if (comp.team === undefined || comp.team === null) comp.team = p?.team ?? "none";
                    if (comp.colorIndex === undefined || comp.colorIndex === null) comp.colorIndex = p?.colorIndex ?? null;
                }
            }
            if (c.SupplySourceComponent?.faction && factionToPlayerId.has(c.SupplySourceComponent.faction)) {
                c.SupplySourceComponent.faction = factionToPlayerId.get(c.SupplySourceComponent.faction);
            }
            if (c.AircraftComponent?.faction && factionToPlayerId.has(c.AircraftComponent.faction)) {
                c.AircraftComponent.faction = factionToPlayerId.get(c.AircraftComponent.faction);
            }
            if (c.HealthComponent?.killedBy && factionToPlayerId.has(c.HealthComponent.killedBy)) {
                c.HealthComponent.killedBy = factionToPlayerId.get(c.HealthComponent.killedBy);
            }
            if (c.RubbleComponent && !c.RubbleComponent.playerId && c.RubbleComponent.faction && factionToPlayerId.has(c.RubbleComponent.faction)) {
                c.RubbleComponent.playerId = factionToPlayerId.get(c.RubbleComponent.faction);
            }
            if (c.WreckComponent && !c.WreckComponent.playerId && c.WreckComponent.faction && factionToPlayerId.has(c.WreckComponent.faction)) {
                c.WreckComponent.playerId = factionToPlayerId.get(c.WreckComponent.faction);
            }
        }
    }

    if (Array.isArray(savedData.commandQueue)) {
        for (const cmd of savedData.commandQueue) {
            if (cmd && typeof cmd.playerId === "string" && factionToPlayerId.has(cmd.playerId)) {
                cmd.playerId = factionToPlayerId.get(cmd.playerId);
            }
        }
    }

    return { players, migrated: true, factionToPlayerId };
}

/** Valid pair-wise scripted diplomacy states between two active sides (CM09). */
export const DIPLOMACY_RELATIONS = Object.freeze(["allied", "neutral", "hostile"]);

const DIPLOMACY_RELATION_SET = new Set(DIPLOMACY_RELATIONS);

function isDiplomaticSide(side) {
    return Boolean(side && side !== NEUTRAL_FACTION && side !== "civilian");
}

/** Stable sorted key `"<a>|<b>"` for two distinct active sides, or null. */
export function diplomacyPairKey(sideA, sideB) {
    const a = sideA ? String(sideA) : "";
    const b = sideB ? String(sideB) : "";
    if (!isDiplomaticSide(a) || !isDiplomaticSide(b) || a === b) return null;
    return a < b ? `${a}|${b}` : `${b}|${a}`;
}

function readDiplomacyMap(worldOrMatch) {
    if (!worldOrMatch || typeof worldOrMatch !== "object") return null;
    const map = worldOrMatch.diplomacy ?? worldOrMatch.match?.diplomacy;
    return map && typeof map === "object" && !Array.isArray(map) ? map : null;
}

/** Look up scripted pair-wise diplomacy override between two sides, or null if unset. */
export function getDiplomacyRelation(worldOrMatch, sideA, sideB) {
    const key = diplomacyPairKey(sideA, sideB);
    if (!key) return null;
    const map = readDiplomacyMap(worldOrMatch);
    if (!map) return null;
    const rel = map[key];
    return DIPLOMACY_RELATION_SET.has(rel) ? rel : null;
}

/**
 * Set a pair-wise diplomacy override (`"allied" | "neutral" | "hostile"`) on a match
 * and mirror it onto `world.diplomacy` when `worldOrMatch` is a World with `.match`.
 */
export function setDiplomacyRelation(worldOrMatch, sideA, sideB, relation) {
    const key = diplomacyPairKey(sideA, sideB);
    if (!key) return null;
    if (!DIPLOMACY_RELATION_SET.has(relation)) {
        throw new Error(`Invalid diplomacy relation "${String(relation)}" (expected allied, neutral, or hostile)`);
    }
    if (!worldOrMatch || typeof worldOrMatch !== "object") return null;
    const target = worldOrMatch.match && typeof worldOrMatch.match === "object"
        ? worldOrMatch.match
        : worldOrMatch;
    if (!target.diplomacy || typeof target.diplomacy !== "object" || Array.isArray(target.diplomacy)) {
        target.diplomacy = {};
    }
    target.diplomacy[key] = relation;
    if (worldOrMatch.match && typeof worldOrMatch.match === "object") {
        worldOrMatch.diplomacy = target.diplomacy;
    }
    return relation;
}

