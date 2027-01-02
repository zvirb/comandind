/**
 * Waypoints and shift-click command queueing (U05, Q43).
 *
 * Pure deterministic module: no DOM or PixiJS imports.
 */

import {
    CommandComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent
} from "../Component.js";

export const QUEUEABLE_ORDERS = Object.freeze([
    "move",
    "attack",
    "attack-move",
    "build",
    "patrol",
    "guard"
]);

const POSITIONAL_ORDERS = new Set(["move", "attack-move", "build", "patrol"]);

/** The place of an order, or where the unit stands that it is about. */
export function resolveTargetPoint(target) {
    if (!target || typeof target !== "object") return null;
    if (Number.isFinite(target.x) && Number.isFinite(target.y)) {
        return { x: target.x, y: target.y };
    }
    if (target.entity && typeof target.entity.getComponent === "function") {
        const pos = target.entity.getComponent(TransformComponent);
        if (pos) return { x: pos.x, y: pos.y };
    }
    return null;
}

/**
 * Issue or shift-queue a command on `entity`.
 * Non-queued orders replace the active order and clear existing waypoints.
 */
export function queueUnitOrder(entity, { command, target = null, queued = false } = {}) {
    const cmd = entity?.getComponent?.(CommandComponent);
    if (!cmd || !command) {
        return { ok: false, active: null, queuedCount: 0 };
    }
    const hadActive = Boolean(cmd.currentCommand);
    cmd.issueCommand(command, target, Boolean(queued));

    const becameActive = !queued || !hadActive;
    if (becameActive && POSITIONAL_ORDERS.has(command)) {
        const pt = resolveTargetPoint(target);
        const movement = entity.getComponent(MovementComponent);
        if (pt && movement) movement.setTarget(pt.x, pt.y);
    }

    return {
        ok: true,
        active: { command: cmd.currentCommand, target: cmd.commandTarget },
        queuedCount: cmd.commandQueue.length
    };
}

function isOrderComplete(entity, cmd, arrivalRadiusPx, isTargetGone) {
    const command = cmd.currentCommand;
    if (!command) return false;

    if (POSITIONAL_ORDERS.has(command)) {
        const pt = resolveTargetPoint(cmd.commandTarget);
        const pos = entity.getComponent(TransformComponent);
        if (!pt || !pos) return true;
        return Math.hypot(pt.x - pos.x, pt.y - pos.y) <= arrivalRadiusPx;
    }

    if (command === "attack") {
        if (typeof isTargetGone === "function" && isTargetGone(cmd.commandTarget)) {
            return true;
        }
        const targetEntity = cmd.commandTarget?.entity;
        if (targetEntity) {
            if (!targetEntity.active) return true;
            const health = targetEntity.getComponent?.(HealthComponent);
            if (health?.isDead) return true;
        }
        return false;
    }

    return false;
}

/**
 * Advance `entity`'s command queue when its active order finishes.
 * Starts moving toward the next positional order automatically.
 */
export function advanceUnitCommandQueue(entity, { arrivalRadiusPx = 12, isTargetGone = null } = {}) {
    const cmd = entity?.getComponent?.(CommandComponent);
    if (!cmd || !cmd.currentCommand) {
        return { advanced: false, currentCommand: null, commandTarget: null, remaining: 0 };
    }

    if (!isOrderComplete(entity, cmd, arrivalRadiusPx, isTargetGone)) {
        return {
            advanced: false,
            currentCommand: cmd.currentCommand,
            commandTarget: cmd.commandTarget,
            remaining: cmd.commandQueue.length
        };
    }

    const next = cmd.commandQueue.shift() || null;
    if (!next) {
        cmd.currentCommand = null;
        cmd.commandTarget = null;
        return { advanced: true, currentCommand: null, commandTarget: null, remaining: 0 };
    }

    cmd.currentCommand = next.command;
    cmd.commandTarget = next.target ?? null;
    if (POSITIONAL_ORDERS.has(cmd.currentCommand)) {
        const pt = resolveTargetPoint(cmd.commandTarget);
        const movement = entity.getComponent(MovementComponent);
        if (pt && movement) movement.setTarget(pt.x, pt.y);
    }

    return {
        advanced: true,
        currentCommand: cmd.currentCommand,
        commandTarget: cmd.commandTarget,
        remaining: cmd.commandQueue.length
    };
}

/**
 * Build sequential waypoint segments for rendering visible shift-click lines
 * from `entity`'s current position through active and queued orders.
 */
export function getWaypointPolyline(entity) {
    const pos = entity?.getComponent?.(TransformComponent);
    const cmd = entity?.getComponent?.(CommandComponent);
    if (!pos || !cmd || !cmd.currentCommand) return [];

    const orders = [
        { command: cmd.currentCommand, target: cmd.commandTarget },
        ...cmd.commandQueue
    ];
    const segments = [];
    let prev = { x: pos.x, y: pos.y };

    orders.forEach((order, index) => {
        const pt = resolveTargetPoint(order.target);
        if (!pt) return;
        segments.push({
            from: { x: prev.x, y: prev.y },
            to: { x: pt.x, y: pt.y },
            command: order.command,
            index
        });
        prev = pt;
    });

    return segments;
}
