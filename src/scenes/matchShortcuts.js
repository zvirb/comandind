/**
 * What the keys of core/keyMap.js do in a match: jumping over the map, picking
 * units and giving orders. GameScene hands over each key that no window, card
 * or line has taken.
 */

import { CommandComponent, MovementComponent, TransformComponent } from "../ecs/Component.js";
import { isBuildingEntity } from "../ecs/selectionMath.js";
import { areSidesEnemies, sideOf } from "../ecs/combat/targeting.js";
import { isHunter } from "../ecs/economy/HerdSystem.js";
import { isMcvEntity } from "../ecs/deploy/McvDeploySystem.js";
import { FoodHarvesterComponent } from "../ecs/economy/FoodHarvesterSystem.js";
import { columnUnits } from "../ecs/orders/ConvoySystem.js";
import { canLand } from "../ecs/air/fieldLanding.js";
import { canScout } from "../ecs/orders/ScoutSystem.js";
import { canJoinTeam, freeTeamNumber, teamMates, teamOfUnit, teamWithNumber } from "../ecs/teams/teams.js";
import { MetalTruckComponent } from "../ecs/economy/MetalTruckSystem.js";
import { HarvesterComponent } from "../ecs/ResourceComponents.js";
import { COMMAND_TYPES } from "../core/CommandSystem.js";
import { basesOf } from "../game/baseStocks.js";
import { nextAllBasesLightMode } from "../game/baseLights.js";
import { STANCE_WORDS } from "../ui/cardKinds.js";
import { TASKS_COPY } from "../ui/matchTask.js";
import { PlaceTool } from "../ui/PlaceTool.js";
import { getActiveControls } from "../core/deviceProfile.js";
import { DEFAULT_TILE_SIZE } from "../map/TileMap.js";
import { canTakeBack } from "../ecs/orders/places.js";
import { SCROLL_AXES } from "./gameInput.js";

/** Pressed twice within this time, a group key also goes to the group. */
const DOUBLE_PRESS_MS = 400;
/** Shots at the same place are one alert, until it has been quiet there for so long. */
const ALERT_QUIET_MS = 10000;
const ALERT_AREA_PX = 480;
const MAX_ALERTS = 8;

const at = (entity) => entity.getComponent(TransformComponent);

/** A builder that stands about, or a truck that has found no work. */
export function isIdleWorker(entity) {
    const movement = entity.getComponent(MovementComponent);
    if (!movement || movement.isMoving || entity.getComponent(CommandComponent)?.currentCommand) return false;
    if (isMcvEntity(entity)) return true;
    const work = entity.getComponent(MetalTruckComponent) ?? entity.getComponent(FoodHarvesterComponent) ?? entity.getComponent(HarvesterComponent);
    return Boolean(work) && ["idle", "seeking"].includes(work.state);
}

export class MatchShortcuts {
    constructor(scene, { now = () => performance.now() } = {}) {
        this.scene = scene;
        this.now = now;
        this.places = []; // the middle of the view, for F1 to F4
        this.alerts = []; // newest first
        this.placing = null; // PlaceTool, once it is needed
        this.jump = null; // the last jump: { kind, index, x, y }
        this.idleId = 0;
        this.group = { index: -1, time: -Infinity };
        this.actions = {
            home: () => this.goHome(),
            nextBase: () => this.goToNextBase(),
            lastAlert: () => this.goToAlert(),
            goPlace: (index) => this.goToPlace(index),
            savePlace: (index) => this.savePlace(index),
            zoomIn: () => this.camera.stepZoom(1),
            zoomOut: () => this.camera.stepZoom(-1),
            selectScreen: () => this.pick(this.selection.selectAllUnits(), "You have no units."),
            selectArmy: () => this.pick(this.selection.selectArmy(), "You have no units with guns yet."),
            nextType: () => this.pick(this.selection.selectNextType(1)),
            previousType: () => this.pick(this.selection.selectNextType(-1)),
            nextIdle: () => this.pickNextIdle(),
            pickGroup: (index) => this.pickGroup(index),
            setGroup: (index) => this.setGroup(index, false),
            addToGroup: (index) => this.setGroup(index, true),
            makeTeam: () => this.makeTeam(),
            splitTeam: () => this.splitTeam(),
            attackMove: () => this.orderAttackMove(),
            stop: () => this.orderStop(),
            guard: () => this.orderGuard(),
            hold: () => this.orderHold(),
            stanceAggressive: () => this.orderStance("aggressive"),
            stanceGuard: () => this.orderStance("guard"),
            stanceReturnFire: () => this.orderStance("return_fire"),
            holdFire: () => this.orderStance("hold_fire"),
            patrol: () => this.orderPatrol(),
            takeBack: () => this.takeBack(),
            convoy: () => this.orderConvoy(),
            scout: () => this.orderScout(),
            aiCommand: () => this.scene.groupCommands?.toggle(),
            formation: () => this.orderFormation(),
            scatter: () => this.orderScatter(),
            unpack: () => scene.orderUnpack(),
            refuel: () => scene.orderRefuel(),
            land: () => this.orderLand(),
            hunt: () => scene.orderHunt(),
            airDrop: () => scene.orderAirDrop(),
            baseLights: () => this.cycleBaseLights(),
            pause: () => scene.togglePause(),
            quickSave: () => scene.quickSave(),
            keyList: () => scene.openKeyList(),
            bigMap: () => scene.toggleBigMap?.(),
            techTree: () => scene.openTechTree?.()
        };
    }

    /** Lays the places of an order, and moves those of picked units (U84). */
    get placeTool() {
        if (!this.placing) {
            const { scene } = this;
            this.placing = new PlaceTool({
                selection: this.selection, world: scene.world, tileSize: scene.world.tileMap?.tileSize ?? DEFAULT_TILE_SIZE,
                send: (type, payload) => this.send(type, payload),
                isTouch: () => getActiveControls() === "touch", scaleOf: () => this.camera?.scale || 1
            });
            this.selection.placeTool = this.placing;
        }
        return this.placing;
    }

    get camera() {
        return this.scene.services.camera;
    }

    get selection() {
        return this.scene.selectionSystem;
    }

    /** Do what the key stands for. Holding a key down repeats the scrolling and zooming only. */
    run({ id, index }, event = {}) {
        const scroll = SCROLL_AXES[id];
        if (scroll) {
            this.scene.scrollInput.key(scroll.axis, scroll.sign * this.camera.getEffectiveKeySpeed());
            return;
        }
        if (event.repeat && !id.startsWith("zoom")) return;
        this.actions[id]?.(index);
    }

    say(message) {
        this.scene.showNotice(message);
    }

    // ---- looking around ----------------------------------------------------

    /** The middle of the view, where the picture is going rather than where it is. */
    view() {
        const { camera } = this;
        return {
            x: camera.targetX + (camera.screenWidth - camera.sidebarWidthPx) / 2 / camera.scale,
            y: camera.targetY + camera.screenHeight / 2 / camera.scale
        };
    }

    /** Show a place at once. The next press of the same key goes on from there, while the view stays put. */
    goTo({ x, y }, kind = null, index = 0) {
        const { camera } = this;
        camera.centerOn(x, y);
        camera.setPosition(camera.targetX, camera.targetY);
        this.jump = { kind, index, x: camera.targetX, y: camera.targetY };
    }

    /** Which of these places to show next: the first one, or the one after when the last jump came here. */
    step(kind, count, first = 0) {
        const { jump, camera } = this;
        const stayed = jump?.kind === kind && jump.x === camera.targetX && jump.y === camera.targetY;
        return (stayed ? jump.index + 1 : first) % count;
    }

    goHome() {
        const { base, playerId } = this.scene;
        const yards = base?.yardsOf(playerId) ?? [];
        const homes = yards.length > 0 ? yards : this.selection.ownUnits().filter((entity) => isMcvEntity(entity));
        const rest = homes.length > 0 ? homes : this.ownBuildings();
        if (rest.length === 0) {
            this.say("You have no headquarters.");
            return;
        }
        const index = this.step("home", rest.length);
        this.goTo(at(rest[index]), "home", index);
    }

    ownBuildings() {
        const { world, playerId } = this.scene;
        return [...world.entities].filter((entity) => entity.active && isBuildingEntity(entity) && sideOf(entity) === playerId);
    }

    goToNextBase() {
        const { match, playerId, baseControls } = this.scene;
        const bases = basesOf(match, playerId).filter(({ depots }) => depots.length > 0);
        if (bases.length === 0) {
            this.say("You have no base yet.");
            return;
        }
        const here = bases.findIndex(({ id }) => id === baseControls?.localBase()?.id);
        const index = this.step("base", bases.length, here + 1);
        this.goTo(bases[index].depots[0], "base", index);
    }

    /** Something happened that the player may want to look at. */
    alert({ x, y, entityIds = null }) {
        const time = this.scene.world.simTimeMs;
        const ids = Array.isArray(entityIds) && entityIds.length > 0 ? [...entityIds] : null;
        const same = Number.isFinite(x) && Number.isFinite(y)
            ? this.alerts.find((one) => Math.hypot(one.x - x, one.y - y) < ALERT_AREA_PX && time - one.time < ALERT_QUIET_MS)
            : null;
        if (same) {
            same.time = time;
            if (ids) same.entityIds = ids;
        } else {
            this.alerts = [{ x, y, time, ...(ids ? { entityIds: ids } : {}) }, ...this.alerts].slice(0, MAX_ALERTS);
        }
        if (!same && this.jump?.kind === "alert") this.jump = null; // the newest one comes first again
    }

    /** A shot has landed: an alert when it hit something of the player's. */
    shotLanded({ attackerSide, hits = [] }) {
        const { playerId } = this.scene;
        if (attackerSide === playerId) return;
        const hit = hits.find(({ target }) => target && sideOf(target) === playerId);
        if (hit && at(hit.target)) this.alert(at(hit.target));
    }

    goToAlert() {
        if (this.alerts.length === 0) {
            this.say("Nothing has happened yet.");
            return;
        }
        const index = this.step("alert", this.alerts.length);
        const chosen = this.alerts[index];
        if (Number.isFinite(chosen.x) && Number.isFinite(chosen.y)) this.goTo(chosen, "alert", index);
        if (Array.isArray(chosen.entityIds) && chosen.entityIds.length > 0) {
            this.scene.selectEntitiesByIds?.(chosen.entityIds);
        }
    }

    savePlace(index) {
        this.places[index] = this.view();
        this.say(`Place ${index + 1} saved. F${index + 1} brings you back here.`);
    }

    goToPlace(index) {
        if (this.places[index]) this.goTo(this.places[index]);
        else this.say(`Nothing is saved here yet. Shift and F${index + 1} saves the place you look at.`);
    }

    /** The map grew: everything on it has moved, see growMap. */
    shiftPosition(shift) {
        this.places = this.places.map((place) => shift.point(place));
        this.alerts = this.alerts.map((alert) => ({ ...alert, ...shift.point({ x: alert.x, y: alert.y }) }));
        this.jump = null;
        this.placing?.shiftPosition(shift);
    }

    // ---- picking units -----------------------------------------------------

    pick(entities, none = "Pick a group with more than one kind of unit first.") {
        this.scene.baseControls?.refresh();
        if (entities.length === 0) this.say(none);
    }

    pickNextIdle() {
        const idle = this.selection.ownUnits().filter(isIdleWorker);
        if (idle.length === 0) {
            this.say("Every builder and truck is busy.");
            return;
        }
        const next = idle.find(({ id }) => id > this.idleId) ?? idle[0];
        this.idleId = next.id;
        this.pick(this.selection.selectOnly([next]));
        this.goTo(at(next));
    }

    setGroup(index, add) {
        if (this.selection.selectedEntities.size === 0) {
            this.say("Pick some units first, then make them a group.");
            return;
        }
        const team = this.teamAt(index);
        if (team && add) {
            this.joinTeam(team);
            return;
        }
        if (team) this.send(COMMAND_TYPES.TEAM, { action: "number", teamId: team.id, number: null }); // the player wants it for this group
        this.selection.createControlGroup(index + 1, { add });
        this.say(add ? `Added to group ${index + 1}.` : `Group ${index + 1} is set. ${index + 1} picks it, twice goes there.`);
    }

    pickGroup(index) {
        const time = this.now();
        const twice = this.group.index === index && time - this.group.time <= DOUBLE_PRESS_MS;
        this.group = { index, time };
        const team = this.teamAt(index);
        const units = team ? this.selection.selectTeam(team.id) : this.selection.selectControlGroup(index + 1);
        this.pick(units, `Group ${index + 1} is empty. Ctrl and ${index + 1} puts what you picked in it.`);
        if (!twice || units.length === 0) return;
        // The one nearest the middle, since the middle of two far-off halves shows neither
        const places = units.map(at);
        const middle = { x: places.reduce((sum, { x }) => sum + x, 0) / places.length, y: places.reduce((sum, { y }) => sum + y, 0) / places.length };
        const off = ({ x, y }) => Math.hypot(x - middle.x, y - middle.y);
        this.goTo(places.reduce((best, place) => (off(place) < off(best) ? place : best)));
    }

    // ---- teams (U49) --------------------------------------------------------

    teamAt(index) {
        return teamWithNumber(this.scene.match, this.scene.playerId, index + 1);
    }

    makeTeam() {
        if (this.selection.commandsDisabled) return;
        const mates = teamMates([...this.selection.selectedEntities].filter(({ active }) => active));
        if (mates.length === 0) {
            this.say("Pick at least two units with guns first, then make them a team.");
            return;
        }
        const groups = Array.from({ length: 9 }, (_, i) => i + 1).filter((number) => this.selection.controlGroup(number).length > 0);
        const number = freeTeamNumber(this.scene.match, this.scene.playerId, groups);
        this.send(COMMAND_TYPES.TEAM, { action: "make", entityIds: mates.map(({ id }) => id), number });
        this.say(number ? `They are a team now. ${number} or a double-click picks all of it.` : "They are a team now. A double-click on one picks all of them.");
    }

    splitTeam() {
        if (this.selection.commandsDisabled) return;
        const teams = new Set([...this.selection.selectedEntities].map((entity) => teamOfUnit(this.scene.match, entity)).filter(Boolean));
        for (const { id } of teams) this.send(COMMAND_TYPES.TEAM, { action: "split", teamId: id });
        if (teams.size === 0) this.say("Pick a team first.");
    }

    joinTeam(team) {
        const entityIds = this.ids(canJoinTeam, "Work vehicles and buildings can't join a team.");
        if (!entityIds) return;
        this.send(COMMAND_TYPES.TEAM, { action: "join", teamId: team.id, entityIds });
        this.say(`Joined ${team.name}.`);
    }

    get matchTask() {
        return this.scene?.matchTask ?? this.selection?.matchTask ?? null;
    }

    /** The next click picks the team to join. */
    pickTeamToJoin() {
        const task = this.matchTask;
        if (task?.is("joinTeam")) {
            task.cancel({ reason: "toggle" });
            return;
        }
        if (!this.ids(canJoinTeam, "Work vehicles and buildings can't join a team.")) return;
        this.scene.baseControls?.endTool();
        this.selection.pickPoint(({ x, y }) => {
            const hit = this.selection.getEntityAtPosition(x, y);
            const team = hit && sideOf(hit) === this.scene.playerId ? teamOfUnit(this.scene.match, hit) : null;
            if (team) this.joinTeam(team);
            else this.say("That unit has no team.");
        }, null, { task: { id: "joinTeam", ...TASKS_COPY.tasks.joinTeam } });
    }

    // ---- orders --------------------------------------------------------------

    send(type, payload) {
        const { commandSystem, world } = this.scene;
        commandSystem.enqueue(type, payload, { tick: world.tick + 1 });
    }

    /** The ids of the picked units that this order is for, or null with a word to the player. */
    ids(filter, none) {
        if (this.selection.commandsDisabled) return null;
        const ids = [...this.selection.selectedEntities]
            .filter((entity) => entity.active && !isBuildingEntity(entity) && filter(entity)).map(({ id }) => id);
        if (ids.length === 0) this.say(none);
        return ids.length > 0 ? ids : null;
    }

    armed() {
        return this.ids((entity) => isHunter(entity) && entity.hasComponent(MovementComponent), "Pick units with guns first.");
    }

    /** The next clicks on the map say where: with Shift one more place, without it the last one (U84). */
    layPlaces(order) {
        this.scene.baseControls?.endTool();
        this.placeTool.lay(order);
    }

    /** An order of one or several places. */
    sendPlaces(type, entityIds, [first, ...rest]) {
        this.send(type, { entityIds, ...first, ...(rest.length > 0 && { places: [first, ...rest] }) });
    }

    /** The last order in line that has not started, or the last place of a convoy, goes (U84). */
    takeBack() {
        const entityIds = [...this.selection.selectedEntities].filter((entity) => entity.active && canTakeBack(entity, this.scene.world)).map(({ id }) => id);
        if (this.selection.commandsDisabled || entityIds.length === 0) return false;
        this.send(COMMAND_TYPES.TAKE_BACK, { entityIds });
        return true;
    }

    /** Trucks and guards in a column (U50). */
    orderConvoy() {
        if (this.matchTask?.is("convoy")) {
            this.matchTask.cancel({ reason: "toggle" });
            return;
        }
        const entityIds = this.ids((entity) => columnUnits([entity]).length > 0, "Pick the vehicles for the convoy first.");
        if (entityIds) this.layPlaces({ id: "convoy", mode: "convoy", entityIds, canClose: true, use: (places, ids) => this.sendPlaces(COMMAND_TYPES.CONVOY, ids, places) });
    }

    /** Look at all the ground round a click, or in the rectangle that is dragged (U50). */
    orderScout() {
        if (this.matchTask?.is("scout")) {
            this.matchTask.cancel({ reason: "toggle" });
            return;
        }
        const entityIds = this.ids(canScout, "Pick units that can scout first. Aircraft, builders and trucks can't.");
        if (!entityIds) return;
        this.scene.baseControls?.endTool();
        this.selection.pickPoint(({ x, y, endX, endY }) => {
            this.send(COMMAND_TYPES.SCOUT, { entityIds, x, y, ...(endX === undefined ? {} : { endX, endY }) });
            this.selection.showCommandMarker(endX === undefined ? x : (x + endX) / 2, endY === undefined ? y : (y + endY) / 2, "move");
        }, "scout", { isArea: true, task: { id: "scout", ...TASKS_COPY.tasks.scout } });
    }

    /** Line formation button for touch/card orders (UI16 / DS30 §3): drag or tap start/end. */
    orderFormation() {
        if (this.matchTask?.is("formation")) {
            this.matchTask.cancel({ reason: "toggle" });
            return;
        }
        const entityIds = this.ids((entity) => entity.hasComponent(MovementComponent), "Pick at least two moving units first.");
        if (!entityIds || entityIds.length < 2) {
            if (entityIds) this.say("Pick at least two moving units first.");
            return;
        }
        this.scene.baseControls?.endTool();
        this.selection.pickPoint(({ x, y, endX, endY }) => {
            const hasLine = Number.isFinite(endX) && Number.isFinite(endY) && Math.hypot(endX - x, endY - y) > 4;
            this.send(COMMAND_TYPES.MOVE, {
                entityIds,
                x,
                y,
                ...(hasLine ? { endX, endY, formation: "line" } : {})
            });
            this.selection.showCommandMarker(hasLine ? (x + endX) / 2 : x, hasLine ? (y + endY) / 2 : y, "move");
        }, "formation", {
            isArea: true,
            task: {
                id: "formation",
                kind: "order",
                name: "Line formation",
                stepMouse: "Drag across the ground where the line should stand.",
                stepTouch: "Drag across the ground where the line should stand."
            }
        });
    }

    orderLand() {
        if (this.matchTask?.is("land")) {
            this.matchTask.cancel({ reason: "toggle" });
            return;
        }
        const entityIds = this.ids(canLand, "Pick helicopters first. Planes need a runway.");
        if (!entityIds) return;
        this.scene.baseControls?.endTool();
        this.selection.pickPoint(({ x, y }, { shiftKey = false } = {}) => {
            this.send(COMMAND_TYPES.LAND, { entityIds, x, y, queued: shiftKey });
            this.selection.showCommandMarker(x, y, "move");
        }, "deploy", { task: { id: "land", ...TASKS_COPY.tasks.land } });
    }

    orderAttackMove() {
        if (this.matchTask?.is("attackMove")) {
            this.matchTask.cancel({ reason: "toggle" });
            return;
        }
        const entityIds = this.armed();
        if (entityIds) this.layPlaces({ id: "attackMove", mode: "attack-move", kind: "attack", entityIds, use: (places, ids) => this.sendPlaces(COMMAND_TYPES.ATTACK, ids, places) });
    }

    orderGuard() {
        if (this.matchTask?.is("guard")) {
            this.matchTask.cancel({ reason: "toggle" });
            return;
        }
        const entityIds = this.armed();
        if (!entityIds) return;
        const friendAt = ({ x, y }) => {
            const hit = this.selection.getEntityAtPosition?.(x, y);
            const isFriendly = hit
                && hit.active
                && !isBuildingEntity(hit)
                && !entityIds.includes(hit.id)
                && !areSidesEnemies(this.scene.playerId, sideOf(hit), this.scene.world);
            return isFriendly ? { targetId: hit.id } : null;
        };
        this.layPlaces({
            id: "guard", mode: "guard", kind: "guard", entityIds, target: friendAt,
            use: (places, ids) => {
                const [{ targetId }] = places;
                if (places.length === 1 && targetId) this.send(COMMAND_TYPES.GUARD, { entityIds: ids, targetId });
                else this.sendPlaces(COMMAND_TYPES.GUARD, ids, places);
            }
        });
    }

    orderPatrol() {
        if (this.matchTask?.is("patrol")) {
            this.matchTask.cancel({ reason: "toggle" });
            return;
        }
        const entityIds = this.ids((entity) => entity.hasComponent(MovementComponent), "Pick the units to patrol first.");
        if (entityIds) this.layPlaces({ id: "patrol", mode: "patrol", entityIds, canClose: true, use: (places, ids) => this.sendPlaces(COMMAND_TYPES.PATROL, ids, places) });
    }

    orderScatter() {
        const entityIds = this.ids((entity) => entity.hasComponent(MovementComponent), "Pick the units to scatter first.");
        if (entityIds) {
            this.matchTask?.cancel({ reason: "order" });
            this.send(COMMAND_TYPES.SCATTER, { entityIds });
        }
    }

    orderStop() {
        const entityIds = this.ids((entity) => entity.hasComponent(MovementComponent), "Pick the units to stop first.");
        if (entityIds) {
            this.matchTask?.cancel({ reason: "order" });
            this.send(COMMAND_TYPES.STOP, { entityIds });
        }
    }

    orderHold() {
        const entityIds = this.armed();
        if (!entityIds) return;
        this.matchTask?.cancel({ reason: "order" });
        this.send(COMMAND_TYPES.STOP, { entityIds });
        this.send(COMMAND_TYPES.STANCE, { entityIds, stance: "hold" });
        this.say(STANCE_WORDS.hold.text);
    }

    /** How the picked units act by themselves from now on. Their orders go on, only holding a position begins with a stop. */
    orderStance(stance) {
        if (stance === "hold") {
            this.orderHold();
            return;
        }
        const entityIds = this.armed();
        if (!entityIds) return;
        this.matchTask?.cancel({ reason: "order" });
        this.send(COMMAND_TYPES.STANCE, { entityIds, stance });
        this.say(STANCE_WORDS[stance].text);
    }

    /** Cycle lights across all of the player's bases: on -> auto -> off -> on (B12). */
    cycleBaseLights() {
        const { match, playerId } = this.scene;
        if (!match) return;
        const mode = nextAllBasesLightMode(match, playerId);
        this.send(COMMAND_TYPES.SET_BASE_LIGHTS, { baseId: "all", mode });
        const messages = {
            on: "All bases: lights on.",
            auto: "All bases: lights off when enemy aircraft approach.",
            off: "All bases: going dark (5s)."
        };
        this.say(messages[mode]);
    }
}
