/**
 * Deterministic behaviour-tree runner and AI opponent command bridge (AI01).
 *
 * Uses simulation deltaTime (ms) and Blackboard state — never wall-clock
 * timers or Math.random. Every decision that mutates the match is submitted
 * through the exact same `CommandSystem.enqueue()` path as a human player.
 */

import { COMMAND_TYPES } from "../../core/CommandSystem.js";
import { createSeededRng } from "../../core/seededRandom.js";
import { Blackboard } from "./Blackboard.js";
import { NodeStatus, TreeNode } from "./TreeNode.js";

/**
 * Deterministic execution helper that avoids `TreeNode.execute()`'s
 * `performance.now()` call while passing a shared tick context down the tree.
 */
export function runNode(node, dtMs, context) {
    if (!node) return NodeStatus.FAILURE;
    if (typeof node.tickWithContext === "function") {
        node.status = node.tickWithContext(dtMs, context);
        node.isRunning = node.status === NodeStatus.RUNNING;
        return node.status;
    }
    node.status = node.tick(dtMs, context);
    node.isRunning = node.status === NodeStatus.RUNNING;
    return node.status;
}

/** Deterministic Selector (OR) composite using shared context. */
export class ContextSelector extends TreeNode {
    constructor(name = "Selector", children = []) {
        super(name);
        this.currentChildIndex = 0;
        for (const child of children) this.addChild(child);
    }

    reset() {
        super.reset();
        this.currentChildIndex = 0;
    }

    tick(dtMs, context) {
        if (this.children.length === 0) return NodeStatus.FAILURE;
        while (this.currentChildIndex < this.children.length) {
            const child = this.children[this.currentChildIndex];
            const status = runNode(child, dtMs, context);
            if (status === NodeStatus.SUCCESS) {
                this.reset();
                return NodeStatus.SUCCESS;
            }
            if (status === NodeStatus.RUNNING) {
                return NodeStatus.RUNNING;
            }
            child.reset();
            this.currentChildIndex++;
        }
        this.reset();
        return NodeStatus.FAILURE;
    }
}

/** Deterministic Sequence (AND) composite using shared context. */
export class ContextSequence extends TreeNode {
    constructor(name = "Sequence", children = []) {
        super(name);
        this.currentChildIndex = 0;
        for (const child of children) this.addChild(child);
    }

    reset() {
        super.reset();
        this.currentChildIndex = 0;
    }

    tick(dtMs, context) {
        if (this.children.length === 0) return NodeStatus.SUCCESS;
        while (this.currentChildIndex < this.children.length) {
            const child = this.children[this.currentChildIndex];
            const status = runNode(child, dtMs, context);
            if (status === NodeStatus.FAILURE) {
                this.reset();
                return NodeStatus.FAILURE;
            }
            if (status === NodeStatus.RUNNING) {
                return NodeStatus.RUNNING;
            }
            child.reset();
            this.currentChildIndex++;
        }
        this.reset();
        return NodeStatus.SUCCESS;
    }
}

/** Decorator that flips SUCCESS <-> FAILURE and leaves RUNNING unchanged. */
export class InverterNode extends TreeNode {
    constructor(child, name = "Inverter") {
        super(name);
        if (child) this.addChild(child);
    }

    tick(dtMs, context) {
        if (this.children.length === 0) return NodeStatus.FAILURE;
        const status = runNode(this.children[0], dtMs, context);
        if (status === NodeStatus.SUCCESS) return NodeStatus.FAILURE;
        if (status === NodeStatus.FAILURE) return NodeStatus.SUCCESS;
        return NodeStatus.RUNNING;
    }
}

/** Leaf node that checks a deterministic predicate `(context) => boolean`. */
export class ConditionNode extends TreeNode {
    constructor(predicate, name = "Condition") {
        super(name);
        this.predicate = predicate;
    }

    tick(_dtMs, context) {
        return this.predicate(context) ? NodeStatus.SUCCESS : NodeStatus.FAILURE;
    }
}

/**
 * Deterministic cooldown decorator driven solely by accumulated simulation `dtMs`.
 * After the child returns SUCCESS, blocks re-execution until `cooldownMs` elapses.
 */
export class CooldownDecorator extends TreeNode {
    constructor(child, cooldownMs, name = "Cooldown") {
        super(name);
        this.cooldownMs = Math.max(0, Number(cooldownMs) || 0);
        this.remainingMs = 0;
        if (child) this.addChild(child);
    }

    reset() {
        super.reset();
    }

    tick(dtMs, context) {
        if (this.remainingMs > 0) {
            this.remainingMs = Math.max(0, this.remainingMs - Math.max(0, dtMs));
            if (this.remainingMs > 0) return NodeStatus.FAILURE;
        }
        if (this.children.length === 0) return NodeStatus.FAILURE;
        const status = runNode(this.children[0], dtMs, context);
        if (status === NodeStatus.SUCCESS) {
            this.remainingMs = this.cooldownMs;
        }
        return status;
    }
}

/**
 * Leaf node that issues a player-identical command via `context.commandSystem.enqueue()`.
 * `buildCommand(context)` returns `{ type, payload }` or `null` to fail cleanly.
 */
export class CommandActionNode extends TreeNode {
    constructor(buildCommand, name = "CommandAction") {
        super(name);
        this.buildCommand = buildCommand;
    }

    tick(_dtMs, context) {
        if (!context || !context.commandSystem) return NodeStatus.FAILURE;
        const spec = this.buildCommand(context);
        if (!spec || !spec.type || !spec.payload) return NodeStatus.FAILURE;
        const cmd = context.issueCommand(spec.type, spec.payload);
        return cmd ? NodeStatus.SUCCESS : NodeStatus.FAILURE;
    }
}

/**
 * AI opponent driven by a behaviour tree + Blackboard that acts exclusively
 * through `CommandSystem.enqueue()` (identical to a human player).
 */
export class AIOpponent {
    constructor({
        playerId = "factionB",
        faction = playerId,
        root = null,
        blackboard = null,
        seed = 1,
        decisionIntervalMs = 500
    } = {}) {
        this.playerId = String(playerId);
        this.faction = String(faction);
        this.root = root || createSkirmishOpponentTree();
        this.blackboard = blackboard || new Blackboard();
        this.rng = createSeededRng(seed);
        this.decisionIntervalMs = Math.max(0, Number(decisionIntervalMs) || 0);
        this.elapsedMs = this.decisionIntervalMs; // ready to think on first update
        this.commandsIssued = [];
        this.lastStatus = NodeStatus.RUNNING;
    }

    /** Advance decision timer and run one deterministic behaviour-tree tick when due. */
    update(dtMs, { world = null, match = null, commandSystem = null, tick = 0 } = {}) {
        const stepMs = Math.max(0, Number(dtMs) || 0);
        this.elapsedMs += stepMs;
        if (this.decisionIntervalMs > 0 && this.elapsedMs < this.decisionIntervalMs) {
            return null;
        }
        const consumedMs = this.elapsedMs;
        this.elapsedMs = 0;

        const targetTick = Math.max(0, Math.trunc(tick));
        const issuedThisTick = [];
        const context = {
            playerId: this.playerId,
            faction: this.faction,
            world,
            match,
            commandSystem,
            blackboard: this.blackboard,
            rng: this.rng,
            tick: targetTick,
            issueCommand: (type, payload) => {
                if (!commandSystem) return null;
                const cmd = commandSystem.enqueue(type, payload, {
                    tick: targetTick,
                    playerId: this.playerId
                });
                issuedThisTick.push(cmd);
                this.commandsIssued.push(cmd);
                return cmd;
            }
        };

        this.lastStatus = runNode(this.root, consumedMs, context);
        return { status: this.lastStatus, commands: issuedThisTick };
    }
}

/**
 * Default starter skirmish opponent behaviour tree (AI01).
 * Reads tactical facts from the Blackboard and emits player-identical commands:
 * 1. Defend base when an enemy threatens it
 * 2. Build units when production is available and affordable
 * 3. Send idle harvesters to known resources
 * 4. Attack known enemy target once squad reaches threshold
 */
export function createSkirmishOpponentTree() {
    return new ContextSelector("SkirmishOpponentRoot", [
        new ContextSequence("DefendBase", [
            new ConditionNode((ctx) => {
                const threat = ctx.blackboard.get("baseThreat");
                const defenders = ctx.blackboard.get("idleCombatIds", []);
                return Boolean(threat && Array.isArray(defenders) && defenders.length > 0);
            }, "HasBaseThreat"),
            new CommandActionNode((ctx) => {
                const threat = ctx.blackboard.get("baseThreat");
                const defenders = ctx.blackboard.get("idleCombatIds", []);
                const payload = { entityIds: defenders };
                if (threat.targetId) {
                    payload.targetId = threat.targetId;
                } else {
                    payload.x = threat.x;
                    payload.y = threat.y;
                }
                return { type: COMMAND_TYPES.ATTACK, payload };
            }, "IssueDefendAttack")
        ]),
        new ContextSequence("BuildArmy", [
            new ConditionNode((ctx) => {
                const plan = ctx.blackboard.get("buildOrder");
                return Boolean(plan && plan.itemId && plan.category);
            }, "HasBuildOrder"),
            new CommandActionNode((ctx) => {
                const plan = ctx.blackboard.get("buildOrder");
                ctx.blackboard.set("buildOrder", null);
                const payload = { itemId: plan.itemId, category: plan.category };
                if (plan.buildingId) payload.buildingId = plan.buildingId;
                if (plan.cost !== undefined) payload.cost = plan.cost;
                return { type: COMMAND_TYPES.BUILD, payload };
            }, "IssueBuildOrder")
        ]),
        new ContextSequence("HarvestResources", [
            new ConditionNode((ctx) => {
                const harvesters = ctx.blackboard.get("idleHarvesterIds", []);
                const node = ctx.blackboard.get("resourceTarget");
                return Boolean(Array.isArray(harvesters) && harvesters.length > 0 && node);
            }, "NeedsHarvestOrder"),
            new CommandActionNode((ctx) => {
                const harvesters = ctx.blackboard.get("idleHarvesterIds", []);
                const node = ctx.blackboard.get("resourceTarget");
                ctx.blackboard.set("idleHarvesterIds", []);
                const payload = { entityIds: harvesters };
                if (node.targetId) {
                    payload.targetId = node.targetId;
                } else {
                    payload.x = node.x;
                    payload.y = node.y;
                }
                return { type: COMMAND_TYPES.HARVEST, payload };
            }, "IssueHarvestOrder")
        ]),
        new ContextSequence("LaunchAttack", [
            new ConditionNode((ctx) => {
                const squad = ctx.blackboard.get("attackSquadIds", []);
                const target = ctx.blackboard.get("enemyTarget");
                const minSize = ctx.blackboard.get("attackThreshold", 3);
                return Boolean(target && Array.isArray(squad) && squad.length >= minSize);
            }, "SquadReady"),
            new CommandActionNode((ctx) => {
                const squad = ctx.blackboard.get("attackSquadIds", []);
                const target = ctx.blackboard.get("enemyTarget");
                ctx.blackboard.set("attackSquadIds", []);
                const payload = { entityIds: squad };
                if (target.targetId) {
                    payload.targetId = target.targetId;
                } else {
                    payload.x = target.x;
                    payload.y = target.y;
                }
                return { type: COMMAND_TYPES.ATTACK, payload };
            }, "IssueSquadAttack")
        ])
    ]);
}
