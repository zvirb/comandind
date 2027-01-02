/**
 * Landings and supply across the water on the screen (UI88): `Land here` on the card of landing craft, the coast that
 * lights up while you choose, the plan, how far a landing is, what a depot across the water has left, and the warning
 * before it runs dry. It only reads the match; orders go through the command system.
 */
import * as PIXI from "pixi.js";
import { COMMAND_TYPES } from "../core/CommandSystem.js";
import {
    BuildingComponent, HealthComponent, MovementComponent, TransformComponent, UnitComponent
} from "../ecs/Component.js";
import { sideOf } from "../ecs/combat/targeting.js";
import { CRAFT_STATES } from "../ecs/economy/SeaRouteSystem.js";
import { SupplyDumpComponent } from "../ecs/economy/SupplyDumpSystem.js";
import { storedAt } from "../ecs/transport/MatchLandingSystem.js";
import { TransportComponent } from "../ecs/transport/UnitTransportSystem.js";
import { WAVE_MODES, WAVE_PHASES } from "../ecs/transport/WaveLandingSystem.js";
import { beachAt, landableCoast, watersOf } from "../map/beaches.js";
import { button, el } from "./kit/controls.js";
import { createLandingPlanState, renderLandingPlanCard } from "./landingPlanCard.js";
import { TASKS_COPY } from "./matchTask.js";
import { SeaSupplyAlertTracker, SupplyUse, buildOverseasSupplyReadout, describeSeaRouteOverlay } from "./seaSupplyHud.js";

/** The step of a landing that the bar for the thing at hand shows (UI79). */
const PICK_BEACH = "land-here";
const COAST = 0x8fd3e8;
const PICKED = 0xffd23f;
/** How each kind of beach is drawn, so that colour isn't all: the part of each tile that is lit. */
const COAST_SHARE = Object.freeze({ wide: 1, narrow: 0.6, hidden: 0.3 });
const KIND_WORDS = Object.freeze({ wide: "a wide beach", narrow: "a narrow beach", hidden: "a small cove" });
/** A second beach lies this far from the first, in tiles. */
const SECOND_BEACH = Object.freeze({ from: 16, to: 60 });
const LOOK_MS = 5000;
const SHOWN_GOODS = Object.freeze(["diesel", "food", "steel", "concrete", "copper", "crystal"]);

const PHASE_WORDS = Object.freeze({
    [WAVE_PHASES.BOARDING]: "getting in",
    [WAVE_PHASES.GATHERING]: "setting sail",
    [WAVE_PHASES.SAILING]: "under way",
    [WAVE_PHASES.BOMBARDING]: "waiting while the warships shell the beach",
    [WAVE_PHASES.LANDING]: "on the beach",
    [WAVE_PHASES.RETURNING]: "going back",
    [WAVE_PHASES.HELD_STORM]: "waiting for the storm to pass"
});

const isCraft = (entity) => entity.hasComponent(TransportComponent) && entity.getComponent(MovementComponent)?.movementClass === "naval";
const placeOf = (entity) => entity.getComponent(TransformComponent);
const middleOf = (entities) => {
    const places = entities.map(placeOf);
    return { x: places.reduce((sum, { x }) => sum + x, 0) / places.length, y: places.reduce((sum, { y }) => sum + y, 0) / places.length };
};

/** What the news of a landing says to its player, or null. */
export function landingNews({ op, kind }) {
    const wave = Math.min(op.activeWaveIndex + 1, op.waves.length);
    const lost = op.lostUnitIds.length;
    const words = {
        sailed: [`Landing: wave ${wave} of ${op.waves.length} has set sail`],
        dump: ["Supply dump set up on the beach", "Vehicles refuel and are repaired beside it."],
        no_goods: ["Landing without supplies", "The base at home has no goods to spare."],
        no_room_for_dump: ["No room for a supply dump", "The goods go back home with the craft."],
        cannot_land: ["The craft can't get to the beach", "Who is still on board stays there."],
        turned_back: ["The landing has turned back", "Too many craft were lost."],
        landed: ["Everybody is ashore", [
            `${op.inlandDisembarkedIds.length} landed`,
            lost > 0 ? `${lost} lost` : null,
            op.leftIds.length > 0 ? `${op.leftIds.length} stayed at home` : null
        ].filter(Boolean).join(", ") + "."],
        cancelled: {
            no_craft_left: ["The landing has failed", "No landing craft is left."],
            no_way: ["No way across", "These craft can't get from one shore to the other."]
        }[op.heldReason] ?? ["Landing called off"]
    }[kind];
    if (!words) return null;
    if (kind === "landed" && op.inlandDisembarkedIds.length === 0) {
        return { title: "Nobody has landed", detail: "Nobody got to the craft in time. Is there a way to the water?", isBad: true };
    }
    const isBad = ["no_goods", "no_room_for_dump", "cannot_land", "turned_back"].includes(kind) || op.heldReason === "no_craft_left";
    return { title: words[0], detail: words[1] ?? "", isBad };
}

export class LandingControls {
    constructor({
        application, world, match, tileMap, getNav, landings, selectionSystem, commandSystem, playerId, unitDefs = null,
        isExplored = () => true, onNotice = () => {}, onAlert = () => {}
    }) {
        Object.assign(this, { world, match, tileMap, getNav, landings, selectionSystem, commandSystem, playerId, unitDefs, isExplored, onNotice, onAlert });
        this.graphics = new PIXI.Graphics();
        this.graphics.eventMode = "none";
        application.addToLayer(this.graphics, "ui"); // above the fog, for the player alone
        this.coast = null; // lit up while the player chooses a beach
        this.card = null;
        this.plan = null;
        this.drawn = "";
        this.use = new SupplyUse();
        this.tracker = new SeaSupplyAlertTracker();
        this.readouts = new Map(); // id of the depot -> what it has left
        this.lookedAtMs = -Infinity;
    }

    send(type, payload) {
        this.commandSystem.enqueue(type, payload, { tick: this.world.tick + 1, playerId: this.playerId });
    }

    nameOf(entity) {
        const { unitType } = entity.getComponent(UnitComponent);
        return this.unitDefs?.get?.(unitType)?.name ?? unitType;
    }

    // ---- the card of landing craft -----------------------------------------

    /** What the card says about the selected craft, or null without any. */
    craftOf(units) {
        const craft = units.filter(isCraft);
        if (craft.length === 0) return null;
        const ids = craft.map(({ id }) => id);
        const op = this.landings.landingOf(ids);
        const route = (this.match.seaRoutes ?? []).find(({ craftIds }) => craftIds.some((id) => ids.includes(id))) ?? null;
        const aboard = craft.reduce((sum, ship) => sum + ship.getComponent(TransportComponent).passengerIds.length, 0);
        const others = units.filter((unit) => !isCraft(unit) && unit.getComponent(MovementComponent));
        return {
            ids, aboard,
            riders: others.filter((unit) => unit.getComponent(MovementComponent).movementClass !== "naval").length,
            depots: this.depots().length,
            isPicking: this.isPicking(),
            landing: op && {
                id: op.id, phase: op.phase, wave: Math.min(op.activeWaveIndex + 1, op.waves.length), waves: op.waves.length,
                held: op.heldReason, landed: op.inlandDisembarkedIds.length
            },
            route: route && { toId: route.toId, state: route.craftState[ids.find((id) => route.craftState[id])]?.state }
        };
    }

    craftNodes({ ids, aboard, riders, depots, isPicking, landing, route }) {
        if (landing) {
            const cancel = button({
                label: "Call the landing off", wide: true,
                disabled: landing.phase === WAVE_PHASES.LANDING,
                disabledReason: landing.phase === WAVE_PHASES.LANDING ? "The ramps are down." : undefined,
                onClick: () => this.send(COMMAND_TYPES.WAVE_LANDING, { mode: WAVE_MODES.CANCEL, operationId: landing.id })
            });
            cancel.id = "landing-cancel";
            const full = landing.held === "beach_full" ? " The beach is full." : "";
            return [
                el("p", { id: "landing-status", role: "status" }, `Landing, wave ${landing.wave} of ${landing.waves}: ${PHASE_WORDS[landing.phase]}. ${landing.landed} ashore.${full}`),
                el("div", { class: "base-panel__row" }, cancel)
            ];
        }
        const nobody = aboard + riders === 0;
        const land = button({
            label: isPicking ? "Choose a lit beach…" : "Land here…", pressed: isPicking, disabled: nobody,
            disabledReason: nobody ? "Select who goes together with the craft." : undefined, onClick: () => this.chooseBeach()
        });
        land.id = "land-here";
        if (!nobody) land.title = "Choose a beach. Then you plan who goes first and what the craft bring.";
        const bring = button({
            label: "Bring supplies to…", disabled: depots === 0,
            disabledReason: depots === 0 ? "You have no supply dump yet. A landing can set one up." : undefined, onClick: () => this.chooseDepot(ids)
        });
        bring.id = "bring-supplies";
        if (depots > 0) bring.title = "Choose a supply dump or a base across the water. The craft keep it supplied until you tell them something else.";
        return [
            route ? el("p", { id: "sea-route-status", role: "status" }, `Carries supplies to ${this.depotName(route.toId)}.`) : null,
            el("div", { class: "base-panel__row", role: "group", "aria-label": "Across the water" }, land, bring)
        ].filter(Boolean);
    }

    isPicking() {
        return this.selectionSystem.matchTask.is(PICK_BEACH);
    }

    chooseBeach() {
        if (this.isPicking()) {
            this.stopPicking();
            return;
        }
        this.closeCard();
        const units = [...this.selectionSystem.selectedEntities].filter((unit) => unit.active && unit.hasComponent(UnitComponent) && sideOf(unit) === this.playerId);
        const craft = units.filter(isCraft);
        if (craft.length === 0) return;
        const nav = this.getNav();
        const movement = craft[0].getComponent(MovementComponent);
        const waters = watersOf(nav, movement, placeOf(craft[0]), this.tileMap.tileSize);
        if (waters === -1) return;
        const all = landableCoast(this.tileMap, nav, { movement, waters });
        this.coast = { all, known: all.filter(({ tx, ty }) => this.isExplored(tx, ty)) };
        this.choice = { units, craft, movement, waters };
        if (this.coast.known.length === 0) {
            this.coast = null;
            this.onNotice("You haven't seen a beach yet. Scout the coast first.");
            return;
        }
        this.pick();
    }

    pick() {
        const onPicked = ({ x, y }) => {
            const beach = beachAt(this.tileMap, this.getNav(), { ...this.choice, x, y });
            const { tileSize } = this.tileMap;
            if (!beach || !this.isExplored(Math.floor(beach.x / tileSize), Math.floor(beach.y / tileSize))) {
                this.onNotice(beach ? "You haven't seen that coast yet. Scout it first." : "No craft can land there. Choose a lit stretch of coast.");
                this.pick();
                return;
            }
            this.coast = { ...this.coast, isChosen: true };
            this.openCard(beach);
        };
        this.selectionSystem.pickPoint(onPicked, "deploy", { task: { id: PICK_BEACH, ...TASKS_COPY.tasks.landing } });
    }

    stopPicking() {
        if (this.isPicking()) this.selectionSystem.matchTask.cancel({ reason: "landing" });
        this.coast = null;
    }

    openCard(beach) {
        const { units, craft } = this.choice;
        const live = (list) => list.filter((unit) => unit.active && !unit.destroyed && !unit.getComponent(HealthComponent)?.isDead);
        const ships = live(craft);
        if (ships.length === 0) {
            this.stopPicking();
            return;
        }
        const kind = (unit) => unit.getComponent(MovementComponent)?.movementClass;
        const others = live(units).filter((unit) => !isCraft(unit) && kind(unit));
        const riders = others.filter((unit) => kind(unit) !== "naval" && kind(unit) !== "air");
        const aboard = ships.flatMap((ship) => ship.getComponent(TransportComponent).passengerIds);
        const ids = (list) => list.map(({ id }) => id);
        const home = this.nearestCoast(middleOf(riders.length > 0 ? riders : ships)) ?? placeOf(ships[0]);
        this.plan = { beach };
        this.card = renderLandingPlanCard(createLandingPlanState({
            world: this.world, beach, homeShore: home, backupBeach: this.secondBeach(beach),
            unitIds: [...ids(riders), ...aboard], craftIds: ids(ships),
            escortIds: ids(others.filter((unit) => kind(unit) === "naval")), helicopterIds: ids(others.filter((unit) => kind(unit) === "air")),
            unitDefs: this.unitDefs, supplies: true, keepSupplied: false
        }), {
            beachLabel: KIND_WORDS[beach.kind],
            nameOf: (id) => this.nameOf(this.world.getEntityById(id)),
            onCancel: () => this.closeCard(),
            onConfirm: ({ type, payload }) => {
                this.send(type, payload);
                this.closeCard();
            }
        });
        document.body.append(this.card);
        this.card.querySelector(".ui-button--primary")?.focus?.({ preventScroll: true });
    }

    closeCard() {
        this.card?.remove();
        this.card = null;
        this.plan = null;
        this.stopPicking();
    }

    /** The landable coast nearest to a point, in pixels. */
    nearestCoast({ x, y }) {
        const { tileSize } = this.tileMap;
        let best = null;
        for (const { tx, ty } of this.coast.all) {
            const at = { x: (tx + 0.5) * tileSize, y: (ty + 0.5) * tileSize };
            const far = Math.hypot(at.x - x, at.y - y);
            if (!best || far < best.far) best = { ...at, far };
        }
        return best && { x: best.x, y: best.y };
    }

    /** Another beach on the same land, not too near, for a landing under fire. */
    secondBeach(beach) {
        const { tileSize } = this.tileMap;
        const layer = this.getNav().layer("wheeled", 1);
        const landOf = (tx, ty) => {
            const tile = layer.nearestFit(tx, ty, -1, 3);
            return tile < 0 ? -1 : layer.componentOf(tile);
        };
        const land = landOf(Math.floor(beach.x / tileSize), Math.floor(beach.y / tileSize));
        let best = null;
        for (const { tx, ty } of this.coast.known) {
            const far = Math.hypot(tx + 0.5 - beach.x / tileSize, ty + 0.5 - beach.y / tileSize);
            if (far < SECOND_BEACH.from || far > SECOND_BEACH.to || (best && far >= best.far) || landOf(tx, ty) !== land) continue;
            best = { far, x: (tx + 0.5) * tileSize, y: (ty + 0.5) * tileSize };
        }
        return best && { x: best.x, y: best.y };
    }

    // ---- depots across the water -------------------------------------------

    /** The player's supply dumps, and bases that a sea route goes to, the oldest first. */
    depots() {
        const byRoute = new Set((this.match.seaRoutes ?? []).filter(({ side }) => side === this.playerId).map(({ toId }) => toId));
        const isOurs = (entity) => entity.active && !entity.destroyed && sideOf(entity) === this.playerId && !entity.getComponent(HealthComponent)?.isDead;
        return this.world.getEntitiesWith(BuildingComponent)
            .filter((entity) => (entity.hasComponent(SupplyDumpComponent) || byRoute.has(entity.id)) && isOurs(entity))
            .sort((a, b) => a.id - b.id);
    }

    depotName(id) {
        const building = this.world.getEntityById(id)?.getComponent(BuildingComponent);
        if (building && building.buildingType !== "supply-dump") return building.baseName || "the base across the water";
        return `supply dump ${this.depots().findIndex((depot) => depot.id === id) + 1}`;
    }

    chooseDepot(entityIds) {
        this.closeCard();
        this.selectionSystem.pickPoint(({ x, y }) => {
            let nearest = null;
            for (const depot of this.world.getEntitiesWith(BuildingComponent)) {
                const { isDropoff } = depot.getComponent(BuildingComponent);
                if (!isDropoff || !depot.active || sideOf(depot) !== this.playerId) continue;
                const at = placeOf(depot);
                const far = Math.hypot(at.x - x, at.y - y);
                if (far <= 6 * this.tileMap.tileSize && (!nearest || far < nearest.far)) nearest = { far, id: depot.id };
            }
            if (nearest) this.send(COMMAND_TYPES.SEA_ROUTE, { entityIds, depotId: nearest.id });
            else this.onNotice("Choose one of your supply dumps or bases.");
        }, "deploy", { task: { id: "sea-supplies", ...TASKS_COPY.tasks.seaSupplies } });
    }

    /** When the next craft with goods gets to this depot. */
    nextCraft(depotId) {
        let next = null;
        for (const route of this.match.seaRoutes ?? []) {
            if (route.toId !== depotId) continue;
            for (const id of route.craftIds) {
                const { state, cargo } = route.craftState[id] ?? {};
                const ship = this.world.getEntityById(id);
                if (!ship || ![CRAFT_STATES.SAILING_TO, CRAFT_STATES.UNLOADING, CRAFT_STATES.WAITING_UNDER_FIRE].includes(state)) continue;
                const at = placeOf(ship);
                const etaSeconds = Math.hypot(at.x - route.toPos.x, at.y - route.toPos.y) / ship.getComponent(MovementComponent).speed;
                if (!next || etaSeconds < next.etaSeconds) next = { craftId: id, etaSeconds, cargo, state };
            }
        }
        return next;
    }

    /** Looks at every depot now and then, and warns once before one runs dry. */
    look() {
        const now = this.world.simTimeMs;
        if (now - this.lookedAtMs < LOOK_MS) return;
        this.lookedAtMs = now;
        const depots = this.depots();
        this.readouts.clear();
        depots.forEach((depot) => {
            const { goods } = storedAt(this.match, depot);
            const stocks = Object.fromEntries(SHOWN_GOODS.map((id) => [id, goods[id] ?? 0]));
            const name = this.depotName(depot.id);
            const readout = buildOverseasSupplyReadout({
                dumpId: depot.id, name: name[0].toUpperCase() + name.slice(1), ...this.pointOf(depot), stocks,
                usePerMinute: this.use.look(depot.id, stocks, now), nextCraft: this.nextCraft(depot.id)
            });
            this.readouts.set(depot.id, readout);
            const warning = this.tracker.check(readout);
            if (warning) {
                this.onAlert({
                    kind: "custom", key: `sea-supply:${depot.id}`, title: warning.title, detail: readout.nextCraft ? "A craft is on its way." : "No craft is on its way.",
                    severity: "warn", priority: 1, soundId: "ui-alarm", ping: true, ...warning.jumpTo
                });
            }
        });
        this.use.forget((id) => this.readouts.has(id));
    }

    pointOf(entity) {
        const { x, y } = placeOf(entity);
        return { x, y };
    }

    /** What the card of a depot says about its supplies, in lines, or null for any other building. */
    depotLines(entity) {
        const readout = entity && this.readouts.get(entity.id);
        if (!readout) return null;
        const { stocks, minutesRemaining, criticalResource, nextCraft } = readout;
        const inStore = SHOWN_GOODS.filter((id) => stocks[id] >= 1).map((id) => `${id} ${Math.floor(stocks[id])}`);
        const lasts = !Number.isFinite(minutesRemaining) ? "Nothing is being used."
            : minutesRemaining === 0 ? `The ${criticalResource} has run out.`
                : `At this rate the ${criticalResource} lasts ${minutesRemaining < 1 ? "less than a minute" : `about ${Math.round(minutesRemaining)} ${Math.round(minutesRemaining) === 1 ? "minute" : "minutes"}`}.`;
        const total = nextCraft && Object.values(nextCraft.cargo).reduce((sum, amount) => sum + amount, 0);
        const hasRoute = (this.match.seaRoutes ?? []).some(({ toId, craftIds }) => toId === entity.id && craftIds.length > 0);
        const coming = !nextCraft ? (hasRoute ? "The next craft is still loading." : "No craft brings supplies. Select a landing craft and choose Bring supplies to…")
            : `The next craft brings ${total} goods ${nextCraft.etaSeconds < 5 ? "now" : `in about ${Math.ceil(nextCraft.etaSeconds / 10) * 10} seconds`}.`;
        return [inStore.length > 0 ? `In store: ${inStore.join(", ")}.` : "The store is empty.", lasts, coming];
    }

    // ---- the maps ------------------------------------------------------------

    /** The player's sea routes, for the radar and the big map. */
    shownRoutes() {
        return (this.match.seaRoutes ?? []).filter(({ side }) => side === this.playerId).map((route) => describeSeaRouteOverlay(
            route, new Map(route.craftIds.map((id) => [id, this.world.getEntityById(id)]).filter(([, ship]) => ship).map(([id, ship]) => [id, placeOf(ship)]))
        )).filter(Boolean);
    }

    update() {
        if (this.coast && !this.card && !this.isPicking()) this.stopPicking(); // the player changed their mind
        this.look();
        this.draw();
    }

    draw() {
        const { tileSize } = this.tileMap;
        const op = this.landings.landingOf([...this.selectionSystem.selectedEntities].map(({ id }) => id));
        const beach = this.plan?.beach ?? (op?.side === this.playerId ? op.currentBeach : null);
        const key = `${this.coast?.known.length ?? 0}:${beach?.x},${beach?.y}`;
        if (key === this.drawn) return;
        this.drawn = key;
        const g = this.graphics;
        g.clear();
        for (const { tx, ty, kind } of this.coast?.known ?? []) {
            const size = tileSize * COAST_SHARE[kind];
            g.rect((tx + 0.5) * tileSize - size / 2, (ty + 0.5) * tileSize - size / 2, size, size);
        }
        if (this.coast) g.fill({ color: COAST, alpha: 0.38 });
        if (!beach) return;
        g.circle(beach.x, beach.y, tileSize * 1.5).stroke({ width: 4, color: PICKED });
        g.moveTo(beach.x - 10, beach.y).lineTo(beach.x + 10, beach.y).moveTo(beach.x, beach.y - 10).lineTo(beach.x, beach.y + 10).stroke({ width: 4, color: PICKED });
    }

    /** The map has grown to the north or west. */
    shiftPosition() {
        this.closeCard();
        this.drawn = "";
    }

    destroy() {
        this.closeCard();
        this.graphics.destroy();
    }
}
