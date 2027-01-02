/**
 * Opponents that learned how the player plays (LC10) and one that an AI model leads (LL06), in a match. GameScene
 * makes one before its computer players, and calls `step` after every step and `look` with every picture.
 */
import { HabitWatch, keepHabits, loadHabits, planFromHabits, traitsOf, withMatch } from "../ai/rivals/habits.js";
import { RivalModel } from "../ai/rivals/RivalModel.js";
import { setPlan } from "../ai/rivals/rivalPlan.js";
import { MODEL_SERVICES } from "../ai/commander/modelServices.js";
import { COMMAND_TYPES } from "../core/CommandSystem.js";
import { labelOfSide } from "../game/winConditions.js";
import { troubleOf } from "../ui/groupTaskWords.js";
import { formatTaskCopy } from "../ui/matchTask.js";
import { RIVAL_COPY, traitWords } from "../ui/rivalWords.js";

const LOOK_MS = 1000;
const copy = RIVAL_COPY.match;
const levelOf = ({ aiDifficulty, type }) => aiDifficulty ?? type ?? "normal";

export class Rivals {
    /** @param {{isSaved: boolean}} options - whether the match goes on from a saved one, which has its plans already */
    constructor(scene, { isSaved }) {
        this.scene = scene;
        this.watch = null;
        this.model = null;
        const { params, match, world, playerId, services } = scene;
        const isOffline = scene.isSinglePlayerMatch() && !params.online && !params.campaign;
        const opponents = match.players?.filter(({ id, isHuman, faction }) => id !== playerId && isHuman === false && faction !== "civilian") ?? [];
        if (!isOffline || opponents.length === 0) return;

        const habits = params.learns && !params.replay ? loadHabits() : null;
        if (!params.replay && !isSaved) {
            // The plans go into the recording of the match, what is known about the player doesn't
            const plans = opponents.map((player) => [player.id, planFromHabits(habits, levelOf(player))]).filter(([, plan]) => plan);
            scene.params = { ...params, rivalPlans: Object.fromEntries(plans) };
        }
        if (!isSaved) for (const [side, plan] of Object.entries(scene.params.rivalPlans ?? {})) setPlan(match, side, plan);
        if (params.replay) return;
        // A match that goes on from a saved one shows only its second half
        if (params.learns && !isSaved) this.watch = new HabitWatch({ side: playerId, tileSize: scene.tileMap.tileSize, unitDefs: services.gameData?.units });

        const { commander } = scene.groupCommands;
        if (!params.modelOpponent || commander.whyNoModel()) return;
        const { id: side } = opponents[0];
        this.name = labelOfSide(match, side, services.gameData?.factions);
        this.model = new RivalModel({
            world, match, side, models: commander, learned: traitsOf(habits).map((trait) => RIVAL_COPY.traits[trait]),
            send: (plan) => scene.commandSystem.enqueue(COMMAND_TYPES.AI_PLAN, plan, { tick: world.tick + 1, playerId: side })
        });
    }

    get modelName() {
        const { model, service } = this.scene.groupCommands.commander.choice();
        return model || MODEL_SERVICES[service]?.defaultModel || service;
    }

    step() {
        this.watch?.look(this.scene.world);
    }

    look() {
        const { model } = this;
        if (!model || this.scene.match.paused) return;
        const now = performance.now();
        if (now - (this.lookedAt ?? -Infinity) < LOOK_MS) return;
        if (this.lookedAt === undefined) this.scene.showNotice(formatTaskCopy(copy.leads, { model: this.modelName, name: this.name }));
        this.lookedAt = now;
        void model.update();
        if (model.trouble && model.trouble !== this.toldTrouble) this.scene.showNotice(formatTaskCopy(copy.silent, { trouble: troubleOf(model.trouble), name: this.name }));
        this.toldTrouble = model.trouble;
    }

    /** Learn from the match once, when it ends or the player leaves it. Gives the lines for the screen after it. */
    finish() {
        const lines = [];
        const seen = this.watch?.summary();
        this.watch = null;
        if (seen) {
            const habits = withMatch(loadHabits(), seen);
            keepHabits(habits);
            const traits = traitWords(habits);
            if (habits.matches >= 2) lines.push(traits ? formatTaskCopy(copy.learned, { traits }) : copy.learnedNothing);
        }
        if (this.model) {
            const { changes: count, why } = this.model;
            const text = count === 0 ? copy.ledSame : count === 1 ? copy.ledOnce : copy.ledChanged;
            lines.push(formatTaskCopy(text, { model: this.modelName, name: this.name, count, why }));
        }
        this.destroy();
        return lines;
    }

    destroy() {
        this.model?.destroy();
        this.model = null;
    }
}
