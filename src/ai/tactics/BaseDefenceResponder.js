/**
 * Deterministic base defence responder (AI06).
 *
 * Monitors threats near friendly buildings (and recent building-damage events),
 * selects enough nearby friendly combat units (including units away from base)
 * to intercept raiders without unnecessarily abandoning winning attacks against
 * lone scouts, and issues player-identical `COMMAND_TYPES.ATTACK` commands.
 *
 * Pure module: no DOM, PIXI, wall-clock timers, or Math.random.
 */

import { COMMAND_TYPES } from "../../core/CommandSystem.js";
import { NodeStatus, TreeNode } from "../behaviorTree/TreeNode.js";

const DEFAULT_THREAT_RADIUS = 260;
const DEFAULT_OVERMATCH_RATIO = 1.5;
const DEFAULT_HOLD_AFTER_CLEAR_MS = 2500;

const BUILDING_PRIORITY = Object.freeze({
    hq: 1.5,
    superweapon: 1.5,
    refinery: 1.35,
    factory: 1.3,
    tech: 1.3,
    power: 1.2,
    "power-adv": 1.25,
    barracks: 1.15
});

function distance(ax, ay, bx, by) {
    return Math.hypot((Number(bx) || 0) - (Number(ax) || 0), (Number(by) || 0) - (Number(ay) || 0));
}

function strengthOf(u) {
    const s = Number(u?.strength);
    return Number.isFinite(s) && s > 0 ? s : 1;
}

/**
 * Identify enemy combat units threatening any friendly building within
 * `threatRadius` or recently reported in `damagingAttackerIds`.
 * Returns threats sorted by descending urgency (deterministic tie-break by id).
 */
export function detectBaseThreats({
    friendlyBuildings = [],
    enemyUnits = [],
    threatRadius = DEFAULT_THREAT_RADIUS,
    damagingAttackerIds = null
} = {}) {
    if (!friendlyBuildings.length || !enemyUnits.length) return [];
    const flagged = damagingAttackerIds instanceof Set
        ? damagingAttackerIds
        : new Set(Array.isArray(damagingAttackerIds) ? damagingAttackerIds : []);

    const threats = [];
    for (const enemy of enemyUnits) {
        if (!enemy || enemy.id === undefined || enemy.id === null) continue;
        let minDist = Infinity;
        let closestBuilding = null;
        for (const b of friendlyBuildings) {
            if (!b) continue;
            const d = distance(enemy.x, enemy.y, b.x, b.y);
            if (d < minDist) {
                minDist = d;
                closestBuilding = b;
            }
        }
        const isDamaging = flagged.has(enemy.id);
        if (!isDamaging && minDist > threatRadius) continue;

        const bWeight = BUILDING_PRIORITY[closestBuilding?.type] || 1;
        const proximity = Math.max(0.1, 1 - Math.min(minDist, threatRadius) / Math.max(1, threatRadius));
        const urgency = strengthOf(enemy) * bWeight * (isDamaging ? 2 : 1) + proximity;
        threats.push({
            enemy,
            building: closestBuilding,
            distance: minDist,
            isDamaging,
            urgency
        });
    }

    threats.sort((a, b) => {
        if (Math.abs(b.urgency - a.urgency) > 1e-9) return b.urgency - a.urgency;
        return String(a.enemy.id).localeCompare(String(b.enemy.id));
    });
    return threats;
}

/**
 * Select the closest friendly combat units to intercept `threats`, recalling
 * proportionally enough strength (`overmatchRatio * totalThreatStrength`) and
 * never pulling unarmed support units (`canAttack === false`).
 */
export function selectDefenders({
    friendlyUnits = [],
    threats = [],
    overmatchRatio = DEFAULT_OVERMATCH_RATIO,
    minDefenders = 1
} = {}) {
    if (!friendlyUnits.length || !threats.length) return [];
    const primary = threats[0].enemy;
    const totalThreatStrength = threats.reduce((sum, t) => sum + strengthOf(t.enemy), 0);
    const neededStrength = totalThreatStrength * Math.max(1, Number(overmatchRatio) || DEFAULT_OVERMATCH_RATIO);

    const eligible = friendlyUnits
        .filter((u) => u && u.canAttack !== false)
        .map((u) => ({
            unit: u,
            dist: distance(u.x, u.y, primary.x, primary.y),
            strength: strengthOf(u)
        }))
        .sort((a, b) => {
            if (Math.abs(a.dist - b.dist) > 1e-9) return a.dist - b.dist;
            return String(a.unit.id).localeCompare(String(b.unit.id));
        });

    const chosen = [];
    let accumulated = 0;
    for (const item of eligible) {
        chosen.push(item.unit);
        accumulated += item.strength;
        if (chosen.length >= minDefenders && accumulated >= neededStrength) {
            break;
        }
    }
    return chosen;
}

/**
 * Stateful deterministic base defence responder.
 */
export class BaseDefenceResponder {
    constructor({
        threatRadius = DEFAULT_THREAT_RADIUS,
        overmatchRatio = DEFAULT_OVERMATCH_RATIO,
        holdAfterClearMs = DEFAULT_HOLD_AFTER_CLEAR_MS
    } = {}) {
        this.threatRadius = Math.max(40, Number(threatRadius) || DEFAULT_THREAT_RADIUS);
        this.overmatchRatio = Math.max(1, Number(overmatchRatio) || DEFAULT_OVERMATCH_RATIO);
        this.holdAfterClearMs = Math.max(0, Number(holdAfterClearMs) || 0);

        this.alertActive = false;
        this.activeThreatId = null;
        this.recalledIds = [];
        this.lastThreatSeenMs = -Infinity;
    }

    update({
        simTimeMs = 0,
        friendlyBuildings = [],
        friendlyUnits = [],
        enemyUnits = [],
        damagingAttackerIds = null
    } = {}) {
        const threats = detectBaseThreats({
            friendlyBuildings,
            enemyUnits,
            threatRadius: this.threatRadius,
            damagingAttackerIds
        });

        if (threats.length === 0) {
            const elapsed = simTimeMs - this.lastThreatSeenMs;
            if (this.alertActive && elapsed >= this.holdAfterClearMs) {
                this.alertActive = false;
                this.activeThreatId = null;
                this.recalledIds = [];
            }
            return {
                alertActive: this.alertActive,
                threat: null,
                defenderIds: [],
                command: null
            };
        }

        this.alertActive = true;
        this.lastThreatSeenMs = simTimeMs;
        const primary = threats[0].enemy;
        this.activeThreatId = primary.id;

        const defenders = selectDefenders({
            friendlyUnits,
            threats,
            overmatchRatio: this.overmatchRatio
        });
        const defenderIds = defenders.map((u) => u.id);
        this.recalledIds = defenderIds;

        if (defenderIds.length === 0) {
            return { alertActive: true, threat: primary, defenderIds: [], command: null };
        }

        return {
            alertActive: true,
            threat: primary,
            defenderIds,
            command: {
                type: COMMAND_TYPES.ATTACK,
                payload: {
                    entityIds: defenderIds,
                    targetId: primary.id
                }
            }
        };
    }
}

/**
 * Behaviour-tree leaf node pulling units home through AI01 `CommandSystem.enqueue()`.
 */
export class BaseDefenceActionNode extends TreeNode {
    constructor(responder, name = "BaseDefenceAction") {
        super(name);
        this.responder = responder;
    }

    tick(_dtMs, context) {
        if (!context || !context.commandSystem || !context.blackboard || !this.responder) {
            return NodeStatus.FAILURE;
        }
        const bb = context.blackboard;
        const result = this.responder.update({
            simTimeMs: bb.get("simTimeMs", 0),
            friendlyBuildings: bb.get("friendlyBuildings", []),
            friendlyUnits: bb.get("friendlyUnits", []),
            enemyUnits: bb.get("enemyUnits", []),
            damagingAttackerIds: bb.get("damagingAttackerIds", null)
        });
        bb.set("baseAlertActive", result.alertActive);
        bb.set("recalledDefenderIds", result.defenderIds);
        if (!result.command) return NodeStatus.FAILURE;

        const cmd = context.issueCommand(result.command.type, result.command.payload);
        return cmd ? NodeStatus.SUCCESS : NodeStatus.FAILURE;
    }
}

/** Convenience factory matching AI01/AI02/AI04/AI05 style. */
export function createBaseDefenceNode(responder) {
    return new BaseDefenceActionNode(responder);
}
