/**
 * The player's words become commands for a group (LC05). With a model it asks the model, and asks again while the
 * group is at work: when something changed, or after a while. Without one, or when it fails, known words do.
 *
 * It only ever sends `group_task` orders, like a click of the player's. So nothing in a match waits for a model, and
 * saves, replays and matches online work although two answers are never the same. Its plans live outside the match:
 * after loading a save the groups go on, and only the model's second looks are gone.
 */

import { askModel, MODEL_SERVICES, ModelError } from "./modelServices.js";
import { questionFor, readAnswer, MOST_WORDS, withPointed } from "./answer.js";
import { commandFromWords } from "./keywords.js";
import { situationReport } from "./report.js";

/** Times of the match, in milliseconds: the soonest second look when something changed, and the latest. */
const LOOK_MS = 20000;
const LATEST_MS = 90000;
/** After an answer the order takes effect in the next step or two. */
const SETTLE_MS = 1000;
/** So many commands in a row come from one sentence. */
const MOST_FOLLOW_UPS = 8;
/** After these results nobody is sent out again without the player. */
const BEATEN = new Set(["all_lost", "too_many_lost"]);

export class Commander {
    /**
     * @param {object} options
     * @param {(payload: object) => void} options.send - gives a `group_task` order as the player
     * @param {() => {service: string, endpoint: string, model: string, key: string, limit: number}} options.choice
     * @param {(plan: object, event: string) => void} [options.tell] - "ordered", "changed", "needs", "fallback" or "done"
     */
    constructor({ world, match, side, send, choice, tell = () => {}, ask = askModel }) {
        Object.assign(this, { world, match, side, send, choice, tell, ask });
        this.plans = [];
        this.nextId = 1;
        this.used = 0;
        this.stop = new AbortController();
    }

    destroy() {
        this.stop.abort();
        this.plans = [];
    }

    get now() {
        return this.world.simTimeMs ?? 0;
    }

    /** Whether the model answers words now, and why not: "off", "key", "limit" or null. */
    whyNoModel() {
        const { service, key, limit } = this.choice();
        if (!MODEL_SERVICES[service]) return "off";
        if (MODEL_SERVICES[service].needsKey && !key) return "key";
        return this.used >= limit ? "limit" : null;
    }

    planOf(entity) {
        return this.plans.find(({ ids }) => ids.includes(entity.id)) ?? null;
    }

    unitsOf(plan) {
        return plan.ids.map((id) => this.world.getEntityById(id)).filter((entity) => entity?.active);
    }

    /** These units got another order: their plans go on without them. */
    forget(entityIds) {
        const gone = new Set(entityIds);
        for (const plan of this.plans) plan.ids = plan.ids.filter((id) => !gone.has(id));
        this.plans = this.plans.filter(({ ids }) => ids.length > 0);
    }

    isLive(plan) {
        return !this.stop.signal.aborted && this.plans.includes(plan);
    }

    /** One of the 24 commands by its button. */
    command(entityIds, order, pointed = null) {
        const { order: full, problem } = withPointed(order, pointed);
        if (problem) return { problem };
        this.forget(entityIds);
        this.send({ ...full, entityIds });
        return { problem: null };
    }

    /**
     * Words for a group. Resolves when the order is given or can't be.
     * @param {{x: number, y: number, targetId?: number}|null} pointed - what the player pointed at
     */
    async say(entityIds, words, pointed = null) {
        const text = String(words).replace(/\s+/g, " ").trim().slice(0, MOST_WORDS);
        if (!text || entityIds.length === 0) return null;
        this.forget(entityIds);
        const plan = { id: this.nextId++, ids: [...entityIds], words: text, pointed, state: "asking", why: "", problem: null, trouble: null, by: "model", task: null, taskId: null, sentMs: -Infinity, askedMs: this.now, seen: "", followUps: 0 };
        this.plans.push(plan);
        const trouble = this.whyNoModel();
        if (trouble) this.useWords(plan, trouble);
        else await this.askAbout(plan);
        return plan;
    }

    /** The player pointed at what a plan was missing. */
    complete(plan, pointed) {
        if (!this.isLive(plan) || !plan.order) return;
        plan.pointed = pointed;
        this.use(plan, { ...withPointed(plan.order, pointed), why: plan.why });
    }

    async askAbout(plan, { task = null, ended = null } = {}) {
        const isFirst = plan.taskId === null;
        plan.isAsking = true;
        plan.askedMs = this.now;
        plan.seen = this.signOf(plan, task);
        try {
            const report = situationReport({ world: this.world, match: this.match, side: this.side, units: this.unitsOf(plan) });
            this.used++;
            const text = await this.ask(this.choice(), questionFor(plan.words, report, { pointed: plan.pointed, task, ended }), { signal: this.stop.signal });
            if (!this.isLive(plan)) return; // the player has taken them back meanwhile
            const answer = readAnswer(text, report, { pointed: plan.pointed });
            plan.trouble = null;
            if (answer.problem === "bad_answer") throw new ModelError("bad_answer");
            // A second look may only change a command that is complete
            if (!isFirst && answer.problem) return;
            this.use(plan, answer, { task, ended });
        } catch (error) {
            if (!this.isLive(plan)) return;
            const reason = error instanceof ModelError ? error.reason : "no_answer";
            if (!(error instanceof ModelError)) console.error("The commander could not ask its model:", error);
            if (isFirst) this.useWords(plan, reason);
            else {
                plan.trouble = reason; // the group just goes on
                if (ended) this.finish(plan);
            }
        } finally {
            plan.isAsking = false;
        }
    }

    /** Known words instead of the model. */
    useWords(plan, trouble) {
        plan.by = "words";
        plan.trouble = trouble === "off" ? null : trouble;
        const { tileSize, width, height } = this.world.groupTaskSystem.map;
        const answer = commandFromWords(plan.words, { size: { width, height }, tileSize }, { pointed: plan.pointed });
        if (trouble !== "off") this.tell(plan, "fallback");
        this.use(plan, { ...answer, why: "" });
    }

    use(plan, { order, problem, why }, { task = null, ended = null } = {}) {
        if (why) plan.why = why;
        plan.problem = problem;
        plan.order = order;
        if (problem) {
            plan.state = "needs";
            this.tell(plan, "needs");
            return;
        }
        if (task && ["keep", "none"].includes(order.task)) return; // only the player ends a command that runs
        if (order.task === "keep") { // there is nothing yet to go on with
            if (ended) this.finish(plan);
            else this.use(plan, { order: null, problem: "unclear", why });
            return;
        }
        if (order.task === "none") {
            if (!ended) this.send({ task: "none", entityIds: plan.ids });
            this.finish(plan);
            return;
        }
        const isChange = plan.task !== null;
        Object.assign(plan, { state: "busy", task: order.task, taskId: null, until: order.until, sentMs: this.now });
        this.send({ ...order, entityIds: [...plan.ids] });
        this.tell(plan, isChange ? "changed" : "ordered");
    }

    finish(plan) {
        plan.state = "done";
        this.plans = this.plans.filter((other) => other !== plan);
        this.tell(plan, "done");
    }

    /** What makes a second look worth its price: losses, pulling back, enemies that come or go. */
    signOf(plan, task) {
        if (!task) return "";
        const system = this.world.groupTaskSystem;
        const units = this.unitsOf(plan);
        const { x, y } = units[0]?.getComponent("TransformComponent") ?? { x: 0, y: 0 };
        const reach = 15 * system.map.tileSize;
        const close = system.sightOf(this.side).filter((enemy) => enemy.isMobile && Math.hypot(enemy.x - x, enemy.y - y) < reach).length;
        return [units.length, task.phase === "home", Math.ceil(close / 3), Math.ceil(system.knownBuildings(this.side).length / 3)].join("/");
    }

    /** Called about once a second while the match runs. */
    update() {
        const system = this.world.groupTaskSystem;
        for (const plan of [...this.plans]) {
            plan.ids = this.unitsOf(plan).map(({ id }) => id);
            if (plan.ids.length === 0) this.finish(plan);
            if (plan.state !== "busy" || plan.isAsking || this.now - plan.sentMs < SETTLE_MS) continue;
            const task = system.taskOf(this.world.getEntityById(plan.ids[0]));
            if (task) {
                plan.taskId = task.id;
                plan.seen ||= this.signOf(plan, task); // how things stood when it began
            }
            const ended = task ? null : (this.match.groupTasks?.reports ?? []).find(({ id }) => id === plan.taskId) ?? null;
            if (!task && !ended) this.finish(plan); // refused, or nothing came of it
            else if (plan.by !== "model" || this.whyNoModel()) {
                if (ended) this.finish(plan);
            } else if (ended) {
                if (plan.until !== "told" || BEATEN.has(ended.result) || plan.followUps++ >= MOST_FOLLOW_UPS) this.finish(plan);
                else this.askAbout(plan, { ended });
            } else {
                const since = this.now - plan.askedMs;
                if (since >= LATEST_MS || (since >= LOOK_MS && this.signOf(plan, task) !== plan.seen)) this.askAbout(plan, { task });
            }
        }
    }
}
