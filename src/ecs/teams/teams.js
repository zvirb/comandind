/**
 * Teams (U49, docs/gameplay/teams-and-parade.md): units that belong together until the player says otherwise.
 *
 * A unit knows its team by `UnitComponent.teamId`, and `match.teams` holds what a team has besides its members: its
 * side, number, name, shape and which kinds it started with. Everything that changes them goes through the command
 * system, so replays, saves and every computer in a match have the same teams. TeamSystem does what takes time.
 *
 * Pure rules: no DOM, PIXI, wall clock or Math.random().
 */

import { BuildingComponent, HealthComponent, MovementComponent, UnitComponent } from "../Component.js";
import { sideOf } from "../combat/targeting.js";
import { isHunter } from "../economy/HerdSystem.js";
import { isWorkVehicle } from "../economy/workVehicleRules.js";
import { VALID_FORMATIONS, classifyMarchRole } from "../formationMath.js";
import { TEAM_BEHAVIOURS, TEAM_PACES, changeSettings, forgetHalf, standardOf } from "./teamwork.js";

export const TEAM_ACTIONS = Object.freeze(["make", "join", "leave", "split", "name", "number", "shape", "fill", "pace", "behaviour"]);
/** Without a team these set the standard of the side, for its new teams and for groups without one (U51). */
const WITH_STANDARD = ["pace", "behaviour"];
/** Armed units that it takes to make one. */
export const TEAM_LEAST = 2;
export const TEAM_NUMBERS = 9;
export const TEAM_NAME_LENGTH = 24;
export const TEAM_SHAPES = VALID_FORMATIONS;

/** What a team is called, by what most of it is. */
const NAMES = { infantry: "Rifles", tank: "Armour", gun: "Battery", scout: "Scouts", truck: "Carriers", air: "Squadron", naval: "Flotilla" };
const MIXED_NAME = "Battle Group";

const unitOf = (entity) => entity.getComponent(UnitComponent);
export const isAlive = (entity) => Boolean(entity) && !entity.destroyed && !entity.getComponent(HealthComponent)?.isDead;

/** `{ nextId, list }` of a match; older saves get an empty one. */
export function teamsOf(match) {
    return match ? (match.teams ??= { nextId: 1, list: [] }) : { nextId: 1, list: [] };
}
export const teamById = (match, id) => (id === null || id === undefined ? null : match?.teams?.list.find((team) => team.id === id) ?? null);
export const teamOfUnit = (match, entity) => teamById(match, entity?.getComponent(UnitComponent)?.teamId);
export const teamWithNumber = (match, side, number) => match?.teams?.list.find((team) => team.side === side && team.number === number) ?? null;

/** Everybody in a team, also those who ride in a carrier or sit in a building. Oldest first. */
export function membersOf(world, teamId) {
    return [...world.entities].filter((entity) => entity.getComponent(UnitComponent)?.teamId === teamId && isAlive(entity)).sort((a, b) => a.id - b.id);
}

/** Whoever fights or goes along with fighters. Buildings, trains and everything that works for the base stay out. */
export function canJoinTeam(entity) {
    if (!isAlive(entity) || !entity.hasComponent(UnitComponent) || !entity.hasComponent(MovementComponent)) return false;
    if (entity.hasComponent(BuildingComponent) || unitOf(entity).isBuilder || unitOf(entity).commanderless) return false;
    return !isWorkVehicle(entity) && !["MobileMineComponent", "SupplySourceComponent", "TrainComponent", "TrainCarComponent"].some((name) => entity.hasComponent(name));
}

/** The units of a selection that can make a team together, or none. */
export function teamMates(entities) {
    const mates = entities.filter(canJoinTeam);
    return mates.filter(isHunter).length >= TEAM_LEAST ? mates : [];
}

/** The lowest number from 1 to 9 that no team of this side has and that is not in `taken`, or null. */
export function freeTeamNumber(match, side, taken = []) {
    for (let number = 1; number <= TEAM_NUMBERS; number++) {
        if (!taken.includes(number) && !teamWithNumber(match, side, number)) return number;
    }
    return null;
}

const ordinal = (n) => {
    const ending = n % 100 >= 11 && n % 100 <= 13 ? "th" : { 1: "st", 2: "nd", 3: "rd" }[n % 10] ?? "th";
    return `${n}${ending}`;
};

/** A name such as "2nd Rifles" that no other team of the side has. */
export function suggestTeamName(match, side, members) {
    const counts = {};
    for (const entity of members) {
        const { movementClass } = entity.getComponent(MovementComponent);
        const kind = movementClass === "air" || movementClass === "naval" ? movementClass : classifyMarchRole(entity);
        counts[kind] = (counts[kind] ?? 0) + 1;
    }
    const most = Object.keys(counts).find((kind) => counts[kind] * 2 > members.length);
    const word = NAMES[most] ?? MIXED_NAME;
    const used = new Set((match?.teams?.list ?? []).filter((team) => team.side === side).map(({ name }) => name));
    let n = 1;
    while (used.has(`${ordinal(n)} ${word}`)) n++;
    return `${ordinal(n)} ${word}`;
}

/** What a player typed, without line breaks and the like and not too long. Empty when nothing is left. */
export function cleanTeamName(text) {
    // eslint-disable-next-line no-control-regex
    const words = String(text ?? "").replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\ufeff]/g, " ").replace(/\s+/g, " ").trim();
    return [...words].slice(0, TEAM_NAME_LENGTH).join("").trim();
}

const change = (kinds, type, by) => {
    const count = (kinds[type] ?? 0) + by;
    if (count > 0) kinds[type] = count;
    else delete kinds[type];
};

/** Take a unit out of its team on purpose: nobody fills its place, and it keeps half of its teamwork. */
export function leaveTeam(match, entity) {
    const unit = unitOf(entity);
    const team = teamById(match, unit.teamId);
    if (team) change(team.kinds, unit.unitType, -1);
    if (team) forgetHalf(unit);
    unit.teamId = null;
}

/** A unit becomes a member. `isNew` is somebody beyond those that the team has places for. */
export function enterTeam(match, team, entity, isNew = true) {
    const unit = unitOf(entity);
    if (unit.teamId === team.id) return;
    leaveTeam(match, entity);
    unit.teamId = team.id;
    unit.newSinceMs = unit.fillsTeamId = null;
    if (isNew) change(team.kinds, unit.unitType, 1);
}

/** Teams without anybody left are gone, and nobody may point at them. */
export function dropEmptyTeams(world, match) {
    const teams = match?.teams;
    if (!teams || teams.list.length === 0) return;
    const used = new Set();
    for (const entity of world.entities) {
        const id = entity.getComponent(UnitComponent)?.teamId ?? null;
        if (id !== null && isAlive(entity)) used.add(id);
    }
    teams.list = teams.list.filter(({ id }) => used.has(id));
}

/** The shape in which a move is carried out when everybody in it is of one team, or null. */
export function shapeOfMove(match, entities) {
    const team = entities.length > 1 ? teamOfUnit(match, entities[0]) : null;
    return team?.shape && entities.every((entity) => unitOf(entity)?.teamId === team.id) ? team.shape : null;
}

/** Fields of the command, or what is wrong with them. */
export function teamPayload(p) {
    const out = { action: p.action };
    if (Array.isArray(p.entityIds)) out.entityIds = p.entityIds;
    for (const field of ["teamId", "number", "name", "shape", "enabled", "pace", "behaviour"]) if (p[field] !== undefined) out[field] = p[field];
    if (typeof out.name === "string") out.name = cleanTeamName(out.name);
    return out;
}

export function teamPayloadErrors({ action, entityIds, teamId, number, name, shape, enabled, pace, behaviour }) {
    if (!TEAM_ACTIONS.includes(action)) return [`team action must be one of: ${TEAM_ACTIONS.join(", ")}`];
    const errors = [];
    const needsUnits = ["make", "join", "leave"].includes(action);
    if (needsUnits && !(entityIds?.length > 0)) errors.push(`team ${action} requires entityIds`);
    if ((!needsUnits || action === "join") && !(WITH_STANDARD.includes(action) && (teamId ?? null) === null)) {
        if (!Number.isInteger(teamId) || teamId < 1) errors.push(`team ${action} requires teamId`);
    }
    if (number !== undefined && number !== null && !(Number.isInteger(number) && number >= 1 && number <= TEAM_NUMBERS)) errors.push("team number must be 1 to 9 or null");
    if (action === "number" && number === undefined) errors.push("team number requires number");
    if (action === "name" && !cleanTeamName(name)) errors.push("team name must not be empty");
    if (action === "shape" && shape !== null && !TEAM_SHAPES.includes(shape)) errors.push(`team shape must be null or one of: ${TEAM_SHAPES.join(", ")}`);
    if (["fill", "behaviour"].includes(action) && typeof enabled !== "boolean") errors.push(`team ${action} requires enabled`);
    if (action === "pace" && !TEAM_PACES.includes(pace)) errors.push(`team pace must be one of: ${TEAM_PACES.join(", ")}`);
    if (action === "behaviour" && !Object.hasOwn(TEAM_BEHAVIOURS, behaviour ?? "")) errors.push(`team behaviour must be one of: ${Object.keys(TEAM_BEHAVIOURS).join(", ")}`);
    return errors;
}

/**
 * Carry out one command about teams.
 * @param {object} payload - see teamPayload
 * @param {{world: World, match: object, side: string, entities: Entity[]}} context - `entities` are those of the payload
 * @returns {{ok: boolean, affectedIds: number[], teamId?: number, reason?: string}}
 */
export function applyTeamCommand({ action, teamId, number, name, shape = null, enabled, pace, behaviour }, { world, match, side, entities }) {
    const refuse = (reason) => ({ ok: false, affectedIds: [], reason });
    if (!match) return refuse("missing_match");
    const own = entities.filter((entity) => sideOf(entity) === side);
    const ids = (list) => list.map(({ id }) => id).sort((a, b) => a - b);

    if (action === "make") {
        const mates = teamMates(own);
        if (mates.length === 0) return refuse("team_too_small");
        const teams = teamsOf(match);
        const team = {
            id: teams.nextId++, side, number: null, name: "", shape: null, fillUp: false,
            pace: standardOf(match, side).pace, off: [...standardOf(match, side).off], // which behaviours are switched off (U51)
            kinds: {}, // how many of each kind it has places for
            gaps: {} // since when one of a kind is missing, in ms of the match
        };
        for (const entity of mates) enterTeam(match, team, entity);
        teams.list.push(team);
        dropEmptyTeams(world, match); // those that all of them came from
        team.name = suggestTeamName(match, side, mates);
        // Null is the wish for no number. Otherwise the one asked for, or the lowest that is free
        if (number !== null) team.number = number !== undefined && !teamWithNumber(match, side, number) ? number : freeTeamNumber(match, side);
        return { ok: true, affectedIds: ids(mates), teamId: team.id };
    }
    if (action === "leave") {
        const members = own.filter((entity) => unitOf(entity)?.teamId);
        if (members.length === 0) return refuse("no_team");
        for (const entity of members) leaveTeam(match, entity);
        dropEmptyTeams(world, match);
        return { ok: true, affectedIds: ids(members) };
    }

    if (WITH_STANDARD.includes(action) && (teamId ?? null) === null) {
        changeSettings(match, side, null, { pace, behaviour, enabled });
        return { ok: true, affectedIds: [] };
    }
    const team = teamById(match, teamId);
    if (!team || team.side !== side) return refuse("no_team");
    const done = (affected = membersOf(world, team.id)) => ({ ok: true, affectedIds: ids(affected), teamId: team.id });
    if (action === "join") {
        const joining = own.filter((entity) => canJoinTeam(entity) && unitOf(entity).teamId !== team.id);
        if (joining.length === 0) return refuse("cannot_join");
        for (const entity of joining) enterTeam(match, team, entity);
        dropEmptyTeams(world, match);
        return done(joining);
    }
    if (action === "split") {
        const members = membersOf(world, team.id);
        for (const entity of members) leaveTeam(match, entity);
        match.teams.list = match.teams.list.filter((other) => other !== team);
        return done(members);
    }
    if (action === "name") team.name = cleanTeamName(name);
    if (action === "shape") team.shape = shape;
    if (action === "fill") team.fillUp = enabled;
    if (WITH_STANDARD.includes(action)) changeSettings(match, side, team, { pace, behaviour, enabled });
    if (action === "number") {
        if (number !== null && number !== team.number && teamWithNumber(match, side, number)) return refuse("number_taken");
        team.number = number;
    }
    return done();
}
