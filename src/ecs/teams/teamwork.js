/**
 * Teamwork (U51, docs/gameplay/teams-and-parade.md): who acts as a team now, how well, and which of the ten behaviours
 * may run. TeamworkSystem does the thinking; every behaviour (U53 to U62) registers itself there.
 *
 * Pure rules: no DOM, PIXI, wall clock or Math.random().
 */

import { AIComponent, CommandComponent, HealthComponent, UnitComponent } from "../Component.js";
import { STANCES } from "../combat/stances.js";
import { sideOf } from "../combat/targeting.js";
import { isUnitPanicking } from "../emotion/panic.js";

export const TEAMWORK_MOST = 1000;
export const TEAM_PACES = Object.freeze(["careful", "fast"]);

/** `rules.json` has the same numbers under `teamwork`. */
export const TEAMWORK_DEFAULTS = Object.freeze({
    levels: [
        { from: 0, name: "Fresh", chance: 0.4, reactSeconds: 2.5 },
        { from: 300, name: "Drilled", chance: 0.6, reactSeconds: 1.8 },
        { from: 600, name: "Practised", chance: 0.8, reactSeconds: 1.1 },
        { from: 1000, name: "As one", chance: 0.95, reactSeconds: 0.5 }
    ],
    missSeconds: 20,
    slowerShare: 0.25,
    fightPoints: 3,
    orderPoints: 1,
    hitSeconds: 5,
    sameTiles: 3
});

/**
 * The ten behaviours. Of those with a place only one runs at a time, the lowest place first; the others go along with
 * any of them. `isCareful` ones are left out by a team that is set to `fast`, and those that don't `move` go on while
 * everybody holds position. `goesWith` names those that it can run beside, since only a few members take part. Only a mine and a place
 * to check stop a move for as long as they take; the check has a limit of its own.
 */
export const TEAM_BEHAVIOURS = Object.freeze({
    mines: { place: 1, moves: true, takesItsTime: true },
    retreat: { place: 2, moves: true },
    umbrella: { place: 3, moves: true },
    shield: { place: 4, moves: true },
    turns: { place: 5, moves: true, goesWith: ["shield"] },
    check: { place: 6, moves: true, isCareful: true, takesItsTime: true },
    leapfrog: { place: 7, moves: true, isCareful: true },
    armour: { place: null, moves: false },
    targets: { place: null, moves: false },
    relocate: { place: null, moves: true }
});

/** What a player can switch off: each behaviour, and whether damaged ones drive off to be mended by themselves (U55). */
export const TEAM_SWITCHES = Object.freeze([...Object.keys(TEAM_BEHAVIOURS), "repair"]);

/**
 * The group that a unit would act with: its team, or everybody with the same patrol, ward, convoy or scouting order.
 * @returns {{key: string, slot: number}|null} `slot` spreads the thinking over the steps
 */
export function groupKeyOf(entity) {
    const teamId = entity.getComponent(UnitComponent)?.teamId ?? null;
    if (teamId !== null) return { key: `T${teamId}`, slot: teamId };
    const orders = entity.getComponent(CommandComponent);
    const ai = entity.getComponent(AIComponent);
    const command = orders?.currentCommand;
    if (command === "convoy" || command === "scout") {
        const id = orders.commandTarget?.groupId;
        return Number.isInteger(id) ? { key: `${command === "convoy" ? "C" : "S"}${id}`, slot: id } : null;
    }
    if (Number.isInteger(ai?.escortTargetId)) return { key: `E${ai.escortTargetId}`, slot: ai.escortTargetId };
    // The first place of a patrol is where each of them stood
    if (command !== "patrol" || !(ai?.patrolLegs?.length >= 2)) return null;
    const legs = ai.patrolLegs.slice(1).map(({ x, y }) => [Math.round(x), Math.round(y)]);
    return { key: `P${legs.join(";")}`, slot: Math.abs(legs[0][0] + legs[0][1]) };
}

/** Whether somebody is there to act at all: not in a carrier or a building, and not in panic. */
export function canAct(entity, now) {
    return entity.active && !entity.destroyed && !entity.getComponent(HealthComponent)?.isDead && !isUnitPanicking(entity, now);
}

/**
 * Everybody who acts as a team with this unit now, itself included and oldest first, or null when it acts for itself.
 * The one place that answers this.
 */
export function actsWith(world, entity) {
    const now = world.simTimeMs ?? 0;
    const own = canAct(entity, now) ? groupKeyOf(entity) : null;
    if (!own || sideOf(entity) === null) return null;
    const members = [...world.entities].filter((other) => other.hasComponent(UnitComponent) && canAct(other, now)
        && sideOf(other) === sideOf(entity) && groupKeyOf(other)?.key === own.key);
    return members.length >= 2 ? members.sort((a, b) => a.id - b.id) : null;
}

export const teamworkOf = (entity) => entity.getComponent(UnitComponent)?.teamwork ?? 0;

/** The average, so that one recruit lowers it a little and ten lower it a lot. */
export function averageTeamwork(members) {
    return members.length > 0 ? Math.trunc(members.reduce((sum, entity) => sum + teamworkOf(entity), 0) / members.length) : 0;
}

export function addTeamwork(entity, points) {
    const unit = entity.getComponent(UnitComponent);
    unit.teamwork = Math.min(TEAMWORK_MOST, Math.max(0, Math.trunc((unit.teamwork ?? 0) + points)));
}

/** Whoever leaves a team keeps half of it. */
export function forgetHalf(unit) {
    if (unit.teamwork > 0) unit.teamwork = Math.trunc(unit.teamwork / 2);
}

/** What the player sees: the name of the level, and how often and how fast they act, in a straight line between levels. */
export function levelOf(teamwork, rules = TEAMWORK_DEFAULTS) {
    const { levels } = rules;
    const at = Math.max(0, levels.findLastIndex(({ from }) => teamwork >= from));
    const [low, high] = [levels[at], levels[at + 1] ?? levels[at]];
    const share = high.from > low.from ? Math.max(0, teamwork - low.from) / (high.from - low.from) : 0;
    return {
        index: at,
        name: low.name,
        chance: low.chance + (high.chance - low.chance) * share,
        reactMs: Math.round((low.reactSeconds + (high.reactSeconds - low.reactSeconds) * share) * 1000)
    };
}

export const holdsPosition = (entity) => entity.getComponent(CommandComponent)?.stance === STANCES.HOLD;

/** What a side has set for its new teams and for groups without a team: everything on, and careful. */
export function standardOf(match, side) {
    return match?.teamwork?.sides?.[side] ?? { pace: "careful", off: [] };
}

/** `pace` and the list of switched off behaviours of a team, or the standard of the side. */
export function settingsOf(match, side, team = null) {
    const standard = standardOf(match, side);
    return { pace: team?.pace ?? standard.pace, off: team?.off ?? standard.off };
}

/** Change one setting of a team, or the standard of a side when there is no team. */
export function changeSettings(match, side, team, { pace, behaviour, enabled }) {
    let target = team;
    if (!target) {
        const teamwork = teamworkStateOf(match);
        target = teamwork.sides[side] ??= { pace: "careful", off: [] };
    }
    if (pace !== undefined) target.pace = pace;
    if (behaviour !== undefined) {
        const off = (target.off ?? standardOf(match, side).off).filter((id) => id !== behaviour);
        target.off = enabled ? off : [...off, behaviour].sort();
    }
}

/** `{ groups, sides }` of a match; older saves get an empty one. */
export function teamworkStateOf(match) {
    return (match.teamwork ??= { groups: {}, sides: {} });
}
