/** The base adviser in a match (LL03, LL04): joins its window, the facts, and the orders behind its buttons. */
import { Adviser } from "../ai/adviser/Adviser.js";
import { baseFacts } from "../ai/adviser/baseFacts.js";
import { MODEL_SERVICES } from "../ai/commander/modelServices.js";
import { COMMAND_TYPES } from "../core/CommandSystem.js";
import { getActiveControls } from "../core/deviceProfile.js";
import { ADVISER_COPY as copy, AdviserPanel } from "../ui/AdviserPanel.js";
import { troubleOf } from "../ui/groupTaskWords.js";
import { formatTaskCopy } from "../ui/matchTask.js";

export class BaseAdviser {
    /** @param {Commander} models - its choice of a model and count of answers hold here too */
    constructor(scene, { models, onSettings }) {
        Object.assign(this, { scene, models, onSettings });
        this.adviser = new Adviser({
            models,
            facts: () => baseFacts(this.context())
        });
    }

    context() {
        const { scene } = this;
        return {
            base: scene.base, side: scene.playerId, power: scene.power,
            shortages: scene.shortageTracker?.getActiveShortages(scene.match, scene.playerId) ?? [],
            stripMines: scene.baseControls?.getStripMines() ?? []
        };
    }

    get isOpen() {
        return Boolean(this.panel?.visible);
    }

    open() {
        if (!this.scene.base || this.scene.playback) return;
        this.panel ??= new AdviserPanel({
            faction: this.scene.playerFaction,
            onAsk: (words) => void this.ask(words),
            onStep: (step) => this.take(step),
            onSettings: this.onSettings
        });
        this.panel.open({ focus: getActiveControls() !== "touch" });
        this.show(this.adviser.look()); // free and at once; the model answers when asked
    }

    close() {
        this.panel?.close();
    }

    destroy() {
        this.adviser.destroy();
        this.panel?.destroy();
        this.panel = null;
    }

    get modelName() {
        const { model, service } = this.models.choice();
        return model || MODEL_SERVICES[service]?.defaultModel || service;
    }

    show({ by, say, steps, trouble }, asking = false) {
        const { limit } = this.models.choice();
        const isOff = this.models.whyNoModel() === "off";
        this.panel.show({
            note: asking ? formatTaskCopy(copy.asking, { model: this.modelName })
                : trouble ? formatTaskCopy(copy.fellBack, { trouble: troubleOf(trouble) })
                    : by === "model" ? formatTaskCopy(copy.byModel, { model: this.modelName }) : copy.byRules,
            say, steps,
            model: isOff ? copy.modelOff : formatTaskCopy(copy.modelOn, { model: this.modelName, used: this.models.used, limit })
        });
    }

    async ask(words) {
        if (!this.models.whyNoModel()) this.show({ by: "model", say: "", steps: [] }, true);
        const advice = await this.adviser.answer(words);
        if (advice && this.panel) this.show(advice);
    }

    /** A button of a step: the same order as from the cards. */
    take(step) {
        const { scene } = this;
        if (step.do === "look") {
            scene.shortcuts?.goTo(step.place);
            if (document.documentElement.dataset.layout === "phone") this.close();
            return;
        }
        if (step.do === "place") {
            const [entry] = scene.base.yardOf(scene.playerId).readyEntries;
            if (entry) scene.baseControls.beginPlacing(entry.itemId, entry.payer);
            if (document.documentElement.dataset.layout === "phone") this.close();
            return;
        }
        if (step.do === "dig") {
            const mine = scene.world.getEntityById(baseFacts(this.context()).idleMine);
            if (!mine) return;
            scene.selectionSystem.selectOnly([mine]);
            scene.orderMineResource(step.id);
            return;
        }
        if (step.do === "research") {
            const [yard] = scene.base.yardsOf(scene.playerId);
            if (!yard) return;
            scene.baseControls.send(COMMAND_TYPES.RESEARCH_TIER, { tier: Number(step.id), buildingId: yard.id });
            scene.showNotice(formatTaskCopy(copy.orderedResearch, step.with));
            return;
        }
        const isOrdered = scene.baseControls.makeItem(step.id, step.count ?? 1);
        scene.showNotice(isOrdered ? formatTaskCopy(copy.ordered, step.with) : copy.cantNow);
    }
}
