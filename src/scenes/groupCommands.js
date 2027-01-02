/**
 * Commands for a group in a match (LC06): joins the window, the map and the commander. GameScene makes one, calls
 * `update` with its other windows, and hands over the results of orders.
 */
import { COMMAND_TYPES, ENDS_GROUP_TASK } from "../core/CommandSystem.js";
import { getActiveControls } from "../core/deviceProfile.js";
import { Commander } from "../ai/commander/Commander.js";
import { withPointed } from "../ai/commander/answer.js";
import { keyOf } from "../ai/commander/modelKeys.js";
import { MODEL_SERVICES } from "../ai/commander/modelServices.js";
import { BuildingComponent, TransformComponent, UnitComponent } from "../ecs/Component.js";
import { canTakeTask, groupTasksOf } from "../ecs/orders/GroupTaskSystem.js";
import { AiCommandPanel } from "../ui/AiCommandPanel.js";
import { GROUP_COPY, refusalOf, resultOf, sayOf, taskName, troubleOf } from "../ui/groupTaskWords.js";
import { formatTaskCopy } from "../ui/matchTask.js";
import { loadSettings } from "../ui/settingsStore.js";
import { BaseAdviser } from "./baseAdviser.js";

const PICK = "aiCommandPlace";
/** The window and the commander look at the match this often, in real time. */
const LOOK_MS = 400;
/** A result stays readable for so long. */
const RESULT_MS = 8000;

export class GroupCommands {
    constructor(scene) {
        this.scene = scene;
        this.pointed = null;
        this.note = null; // { text, ids } about the last words
        const { world, match, playerId } = scene;
        this.commander = new Commander({
            world, match, side: playerId,
            send: (payload) => scene.commandSystem.enqueue(COMMAND_TYPES.GROUP_TASK, payload, { tick: world.tick + 1, playerId }),
            choice: () => {
                const { advisor } = loadSettings();
                return { ...advisor, model: advisor.model || MODEL_SERVICES[advisor.service]?.defaultModel || "", key: keyOf(advisor.service) };
            },
            tell: (plan, event) => this.told(plan, event)
        });
        this.adviser = new BaseAdviser(scene, { models: this.commander, onSettings: () => this.openSettings() });
        this.seenReports = new Set(groupTasksOf(match).reports.map(({ id }) => id));
    }

    destroy() {
        this.commander.destroy();
        this.adviser.destroy();
        this.panel?.destroy();
        this.panel = null;
    }

    get selection() {
        return this.scene.selectionSystem;
    }

    units() {
        if (this.selection.commandsDisabled || this.scene.playback) return [];
        return [...this.selection.selectedEntities].filter((entity) => entity.active && entity.getComponent(UnitComponent)?.playerId === this.scene.playerId && canTakeTask(entity));
    }

    nameOf(type) {
        const { gameData } = this.scene.services;
        const of = (defs) => (defs?.get ? defs.get(type) : defs?.[type])?.name;
        return of(gameData?.units) ?? of(gameData?.buildings) ?? String(type);
    }

    get isOpen() {
        return Boolean(this.panel?.visible) || this.adviser.isOpen;
    }

    close() {
        this.panel?.close();
        this.adviser.close();
    }

    openSettings() {
        this.scene.openInGameMenu(); // a match against the computer waits meanwhile
        this.scene.openSettings("advisor");
    }

    /** The base adviser, with the same key when no fighters are picked. */
    toggleAdviser() {
        const wasOpen = this.adviser.isOpen;
        this.close();
        if (!wasOpen) this.adviser.open();
    }

    toggle() {
        if (this.panel?.visible) {
            this.panel.close();
            return;
        }
        if (this.units().length === 0) {
            this.toggleAdviser();
            return;
        }
        this.adviser.close();
        this.panel ??= new AiCommandPanel({
            faction: this.scene.playerFaction,
            onWords: (words) => this.say(words),
            onCommand: (order) => this.command(order),
            onPoint: () => {
                if (this.pointed) this.forgetPlace();
                else this.pick((place) => {
                    this.pointed = place;
                    this.panel.open({ focus: false }); // a phone had put it away
                }, GROUP_COPY.point);
            },
            onGiveBack: () => this.giveBack(),
            onSettings: () => this.openSettings()
        });
        this.panel.open({ focus: getActiveControls() !== "touch" }); // on a phone the keyboard would cover it
        this.look();
    }

    /** On a phone the window lies over the map, so it goes once an order is given or a place is wanted. */
    makeRoom() {
        if (document.documentElement.dataset.layout === "phone") this.panel?.close();
    }

    forgetPlace() {
        this.pointed = null;
        this.look();
    }

    /** The next click on the map says where, or on whom. */
    pick(use, name, { needsTarget = false } = {}) {
        const task = this.scene.matchTask;
        if (task?.is(PICK)) task.cancel({ reason: "toggle" });
        this.scene.baseControls?.endTool();
        this.makeRoom();
        this.selection.pickPoint(({ x, y }) => {
            const hit = this.selection.getEntityAtPosition(x, y);
            use({ x, y, ...(hit?.active && { targetId: hit.id }) });
            this.selection.showCommandMarker(x, y, "move");
            this.look();
        }, "guard", { task: { id: PICK, name, mouse: needsTarget ? GROUP_COPY.pickTarget : GROUP_COPY.pickPlace, touch: needsTarget ? GROUP_COPY.pickTargetTouch : GROUP_COPY.pickPlaceTouch } });
    }

    command(order) {
        const ids = this.units().map(({ id }) => id);
        if (ids.length === 0) {
            this.scene.showNotice(GROUP_COPY.nobody);
            return;
        }
        this.note = null;
        const give = (place) => {
            this.pointed = null;
            const { problem } = this.commander.command(ids, order, place);
            if (problem) this.scene.showNotice(formatTaskCopy(GROUP_COPY.needsTarget, { name: taskName(order.task) }));
        };
        const { problem } = withPointed(order, this.pointed);
        if (problem) this.pick(give, taskName(order.task), { needsTarget: problem === "needs_target" });
        else {
            give(this.pointed);
            this.makeRoom();
        }
    }

    say(words) {
        const ids = this.units().map(({ id }) => id);
        if (ids.length === 0) {
            this.scene.showNotice(GROUP_COPY.nobody);
            return;
        }
        const place = this.pointed;
        this.pointed = null;
        this.note = null;
        void this.commander.say(ids, words, place);
        this.makeRoom();
        this.look();
    }

    giveBack() {
        const ids = this.units().map(({ id }) => id);
        this.commander.forget(ids);
        this.note = null;
        if (ids.length > 0) this.commander.send({ task: "none", entityIds: ids });
    }

    /** What the commander has to say about words of the player. */
    told(plan, event) {
        const notes = [];
        if (plan.trouble) notes.push(formatTaskCopy(GROUP_COPY.fellBack, { trouble: troubleOf(plan.trouble) }));
        if (event === "needs") {
            const name = plan.order ? taskName(plan.order.task) : "";
            if (plan.problem === "unclear") notes.push(plan.why || GROUP_COPY.unclear);
            else if (plan.problem === "needs_kind") notes.push(GROUP_COPY.needsKind);
            else {
                notes.push(formatTaskCopy(plan.problem === "needs_target" ? GROUP_COPY.needsTarget : GROUP_COPY.needsPlace, { name }));
                this.pick((place) => this.commander.complete(plan, place), name, { needsTarget: plan.problem === "needs_target" });
            }
        } else if (plan.why && event !== "done") notes.push(formatTaskCopy(GROUP_COPY.why, { why: plan.why }));
        if (event === "done" || event === "fallback") return;
        this.note = notes.length > 0 ? { text: notes.join(" "), ids: new Set(plan.ids) } : null;
        if (event === "needs" && this.note) this.scene.showNotice(this.note.text, RESULT_MS);
        this.look();
    }

    /** Results of orders, from every step. */
    onResults(results) {
        for (const result of results) {
            if (result.playerId !== this.scene.playerId) continue;
            if (ENDS_GROUP_TASK.has(result.type) && result.affectedIds?.length > 0) this.commander.forget(result.affectedIds);
            if (result.type === COMMAND_TYPES.GROUP_TASK && !result.ok && result.reason) this.scene.showNotice(refusalOf(result.reason));
        }
    }

    /** Called with every picture. */
    update() {
        const now = performance.now();
        const key = [...this.selection.selectedEntities].map(({ id }) => id).join();
        if (now - (this.lookedAt ?? -Infinity) < LOOK_MS && key === this.pickedKey) return;
        this.lookedAt = now;
        this.pickedKey = key;
        this.look();
    }

    /** Second looks of the model, results, and the window. */
    look() {
        const { world, match, playerId } = this.scene;
        if (!this.scene.playback) this.commander.update();
        for (const report of groupTasksOf(match).reports) {
            if (this.seenReports.has(report.id)) continue;
            this.seenReports.add(report.id);
            if (report.side === playerId && !this.scene.playback) this.scene.showNotice(resultOf(report, (type) => this.nameOf(type)), RESULT_MS);
        }
        if (!this.panel?.visible) return;
        const units = this.units();
        const tasks = [...new Set(units.map((entity) => world.groupTaskSystem.taskOf(entity)).filter(Boolean))];
        const plans = [...new Set(units.map((entity) => this.commander.planOf(entity)).filter(Boolean))];
        const lines = [units.length === 0 ? GROUP_COPY.nobody : units.length === 1 ? GROUP_COPY.groupOne : formatTaskCopy(GROUP_COPY.group, { count: units.length })];
        const { model, service, limit } = this.commander.choice();
        for (const task of tasks.slice(0, 3)) lines.push(sayOf(task, (type) => this.nameOf(type)));
        if (plans.some(({ state }) => state === "asking")) lines.push(formatTaskCopy(GROUP_COPY.asking, { model }));
        if (this.note && units.some(({ id }) => this.note.ids.has(id))) lines.push(this.note.text);
        this.panel.update({
            lines, canOrder: units.length > 0, canGiveBack: tasks.length > 0,
            pointed: this.pointed && this.placeText(this.pointed),
            model: this.commander.whyNoModel() === "off" ? GROUP_COPY.modelOff : formatTaskCopy(GROUP_COPY.modelOn, { model: model || GROUP_COPY.settings.services[service], used: this.commander.used, limit }),
            active: tasks.length === 1 ? tasks[0].task : null
        });
    }

    placeText({ x, y, targetId }) {
        const { tileSize } = this.scene.world.groupTaskSystem.map;
        const tile = { x: Math.floor(x / tileSize), y: Math.floor(y / tileSize) };
        const target = targetId ? this.scene.world.getEntityById(targetId) : null;
        const type = target?.getComponent(BuildingComponent)?.buildingType ?? target?.getComponent(UnitComponent)?.unitType;
        return type && target.hasComponent(TransformComponent) ? formatTaskCopy(GROUP_COPY.pointedTarget, { ...tile, name: this.nameOf(type) }) : formatTaskCopy(GROUP_COPY.pointed, tile);
    }
}
