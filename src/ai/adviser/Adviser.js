/**
 * The base adviser (LL03, LL05): answers a question about the base with a model, or with the game's own rules when
 * there is none or it fails. It gives no orders: the player presses a button for that.
 */

import { askModel, ModelError } from "../commander/modelServices.js";
import { adviceQuestion, readAdvice } from "./advice.js";
import { ruleAdvice } from "./rules.js";

export const GENERAL_QUESTION = "What should I do next in my base?";
const MOST_WORDS = 300;

export class Adviser {
    /**
     * @param {object} options
     * @param {() => object} options.facts - `baseFacts` of now
     * @param {Commander} options.models - whose choice of a model, limit and count of answers hold here too
     */
    constructor({ facts, models, ask = askModel }) {
        Object.assign(this, { facts, models, ask });
        this.stop = new AbortController();
        this.turn = 0;
    }

    destroy() {
        this.stop.abort();
    }

    /** At once and free, without a model. */
    look() {
        return { by: "rules", say: "", steps: ruleAdvice(this.facts()), trouble: null };
    }

    /** @returns {Promise<{by: string, say: string, steps: object[], trouble: string|null}|null>} null when a newer question came */
    async answer(words = "") {
        const turn = ++this.turn;
        const off = this.models.whyNoModel();
        if (off) return { ...this.look(), trouble: off === "off" ? null : off };
        try {
            const facts = this.facts();
            this.models.used++;
            const text = await this.ask(this.models.choice(), adviceQuestion(String(words).trim().slice(0, MOST_WORDS) || GENERAL_QUESTION, facts), { signal: this.stop.signal });
            if (turn !== this.turn || this.stop.signal.aborted) return null;
            const advice = readAdvice(text, this.facts()); // what is open may have changed meanwhile
            if (!advice) throw new ModelError("bad_answer");
            return { by: "model", trouble: null, ...advice };
        } catch (error) {
            if (turn !== this.turn || this.stop.signal.aborted) return null;
            if (!(error instanceof ModelError)) console.error("The adviser could not ask its model:", error);
            return { ...this.look(), trouble: error instanceof ModelError ? error.reason : "no_answer" };
        }
    }
}
