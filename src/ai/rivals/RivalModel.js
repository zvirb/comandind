/**
 * An AI model that leads a computer opponent (LL06). Every minute and a half it reads what that side sees and has,
 * and sets its plan: attack or wait, what to prepare for, and raids. The computer player does the rest as always, so a
 * slow, silent or wrong model never stops it: the last plan goes on.
 */

import { TransformComponent, UnitComponent } from "../../ecs/Component.js";
import { canTakeTask } from "../../ecs/orders/GroupTaskSystem.js";
import { askModel, ModelError } from "../commander/modelServices.js";
import { situationReport } from "../commander/report.js";
import { cleanPlan, ENEMY_KINDS, MOODS, planErrors, planOf, RAIDS } from "./rivalPlan.js";

const FIRST_MS = 60000;
const EVERY_MS = 90000;
const MOST_WHY = 140;

const SYSTEM_TEXT = `You lead one side in a real-time strategy game against the player. The side builds, mines and fights by itself. You set its plan for the next minutes. Answer from the report only.

Answer with JSON:
- mood: "attack" to go early with fewer units, "steady" for the usual attacks, "defend" to wait for a bigger army and build more guns
- prepare: one or two kinds of enemy that the army and the guns should be ready for, or none: ${ENEMY_KINDS.join(", ")}
- raid: "harass_harvest" to send a few units after the enemy's trucks and mines beside the attacks, "harass_base" against the edge of its base, or "none"
- why: at most 12 words

Rules:
- Attack when you are stronger or the enemy has shown little. Defend when your base was hit or your army is small.
- Prepare for what the report shows or what was learned earlier. Don't invent enemies.
- Keep the plan you have unless something in the report speaks for a change.`;

const SCHEMA = Object.freeze({
    type: "object",
    properties: {
        mood: { type: "string", enum: Object.keys(MOODS) },
        prepare: { type: "array", items: { type: "string", enum: [...ENEMY_KINDS] } },
        raid: { type: "string", enum: [...RAIDS] },
        why: { type: "string", description: "At most 12 words" }
    },
    required: ["mood", "prepare", "raid", "why"],
    additionalProperties: false
});

const planText = ({ mood, prepare, raid }) => `mood ${mood}, prepare for ${prepare.join(" and ") || "nothing special"}, raid ${raid}`;

/** What the side knows: its own things and what it sees, like a person in its place. */
export function rivalQuestion({ world, match, side, learned = [] }) {
    const army = world.groupTaskSystem.ownOf(side).filter((entity) => entity.hasComponent(UnitComponent) && entity.hasComponent(TransformComponent) && canTakeTask(entity));
    const lines = ["Report:", situationReport({ world, match, side, units: army }).text];
    const stock = Object.entries(match.resources?.[side] ?? {}).filter(([, amount]) => amount >= 1).map(([id, amount]) => `${Math.floor(amount)} ${id}`);
    if (stock.length > 0) lines.push(`In store: ${stock.join(", ")}.`);
    if (learned.length > 0) lines.push(`Learned about this player in earlier matches: ${learned.join(", ")}.`);
    lines.push(`Your plan now: ${planText(planOf(match, side) ?? cleanPlan())}.`);
    return { system: SYSTEM_TEXT, user: lines.join("\n"), schema: SCHEMA };
}

/** @returns {{plan: object, why: string}|null} null when it is no plan */
export function readPlan(text) {
    let answer;
    try {
        answer = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
    } catch {
        return null;
    }
    const plan = { mood: answer?.mood, prepare: Array.isArray(answer?.prepare) ? [...new Set(answer.prepare)].slice(0, 2) : [], raid: answer?.raid ?? "none" };
    if (planErrors(plan).length > 0) return null;
    return { plan: cleanPlan({ ...plan, by: "model" }), why: typeof answer.why === "string" ? answer.why.replace(/\s+/g, " ").trim().slice(0, MOST_WHY) : "" };
}

export class RivalModel {
    /**
     * @param {object} options
     * @param {string} options.side - the computer player that it leads
     * @param {Commander} options.models - whose choice of a model, limit and count of answers hold here too
     * @param {(plan: object) => void} options.send - gives the `ai_plan` command
     * @param {string[]} [options.learned] - what stands out about the player, in words of `traitsOf`
     */
    constructor({ world, match, side, models, send, learned = [], ask = askModel }) {
        Object.assign(this, { world, match, side, models, send, learned, ask });
        this.stop = new AbortController();
        this.nextMs = (world.simTimeMs ?? 0) + FIRST_MS;
        this.isAsking = false;
        this.trouble = null;
        this.changes = 0;
        this.why = "";
    }

    destroy() {
        this.stop.abort();
    }

    /** Called about once a second while the match runs. */
    update() {
        const now = this.world.simTimeMs ?? 0;
        if (this.isAsking || now < this.nextMs || this.match.surrendered?.[this.side] || this.match.eliminations?.[this.side]) return null;
        this.nextMs = now + EVERY_MS;
        this.trouble = this.models.whyNoModel();
        if (this.trouble) return null;
        return this.think();
    }

    async think() {
        this.isAsking = true;
        try {
            const question = rivalQuestion(this);
            this.models.used++;
            const text = await this.ask(this.models.choice(), question, { signal: this.stop.signal });
            if (this.stop.signal.aborted) return;
            const answer = readPlan(text);
            if (!answer) throw new ModelError("bad_answer");
            this.why = answer.why;
            const old = planOf(this.match, this.side) ?? cleanPlan();
            if (planText(old) === planText(answer.plan)) return;
            this.changes++;
            this.send(answer.plan);
        } catch (error) {
            if (this.stop.signal.aborted) return;
            if (!(error instanceof ModelError)) console.error("The opponent could not ask its model:", error);
            this.trouble = error instanceof ModelError ? error.reason : "no_answer";
        } finally {
            this.isAsking = false;
        }
    }
}
