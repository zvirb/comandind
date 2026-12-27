/**
 * Listens to a running match and lets it be heard (AU03, AU06, AU07). It only
 * reads the simulation, never changes it, so it may differ between computers.
 */

import { COMMAND_TYPES } from "../core/CommandSystem.js";
import { BuildingComponent, TransformComponent, UnitComponent } from "../ecs/Component.js";
import { PROJECTILES } from "../ecs/combat/weapons.js";
import { REPAIR_STATES } from "../ecs/combat/RepairSystem.js";
import { HarvesterComponent } from "../ecs/ResourceComponents.js";
import { BattleHeat, impactSound, weaponSound } from "./soundRules.js";

/** How often work, power and the music are looked at. */
const LOOK_MS = 150;
/** How much each thing heats up the fighting. */
const HEAT = Object.freeze({ shot: 0.012, hit: 0.01, kill: 0.07, building: 0.25 });
/** Fighting of others only counts when it can be heard. Ours counts half when it can't. */
const UNHEARD_SHARE = 0.5;

const ORDER_SOUNDS = Object.freeze({
    [COMMAND_TYPES.MOVE]: "ui-order",
    [COMMAND_TYPES.ATTACK]: "ui-attack",
    [COMMAND_TYPES.DEPLOY]: "ui-order",
    [COMMAND_TYPES.REFUEL]: "ui-order",
    [COMMAND_TYPES.AIR_DROP]: "ui-order",
    [COMMAND_TYPES.BUILD]: "ui-queued",
    [COMMAND_TYPES.UPGRADE_BUILDING]: "ui-queued"
});

const factionOf = (entity) => (entity?.getComponent(UnitComponent) ?? entity?.getComponent(BuildingComponent))?.faction;
const placeOf = (entity) => entity.getComponent(TransformComponent);

export class MatchSounds {
    constructor({ audio, world, faction, selection = null, power = null, repairs = null, isOnFoot = () => false, random = Math.random }) {
        Object.assign(this, { audio, world, faction, selection, power, repairs, isOnFoot, random });
        this.battle = new BattleHeat();
        this.lookedAt = audio.now();
        this.selected = null; // the first of the selected things, and how many
        this.radarOn = null;
        audio.setMood("calm", { next: ["skirmish"] });
    }

    // ---- what happened -------------------------------------------------------

    fought(amount, heard, ours) {
        if (heard) this.battle.add(amount);
        else if (ours) this.battle.add(amount * UNHEARD_SHARE);
    }

    isHeard(x, y) {
        const { x: left, y: top, width, height } = this.audio.view();
        return x > left - width / 4 && x < left + width * 1.25 && y > top - height / 4 && y < top + height * 1.25;
    }

    shotFired({ weapon, attacker, x, y }) {
        this.audio.play(weaponSound(weapon), { at: { x, y } });
        this.fought(HEAT.shot, this.isHeard(x, y), factionOf(attacker) === this.faction);
    }

    shotLanded({ type, weapon, x, y, attackerSide, hits = [] }) {
        const sound = impactSound(weapon);
        // Bullets hit with the shot itself: quieter, so that the gun stays in front
        this.audio.play(sound, { at: { x, y }, volume: type === PROJECTILES.INSTANT ? 0.7 : 1 });
        const ours = hits.some(({ target }) => factionOf(target) === this.faction);
        const kills = hits.filter(({ killed }) => killed);
        this.fought(HEAT.hit + HEAT.kill * kills.length, this.isHeard(x, y), ours || attackerSide === this.faction);
        for (const { target } of kills) this.fell(target);
        if (attackerSide !== this.faction && hits.some(({ target }) => this.isBase(target))) this.audio.alarm("ui-alarm");
    }

    /** What must not be lost without a warning: buildings and harvesters. */
    isBase(target) {
        return factionOf(target) === this.faction && (target.hasComponent(BuildingComponent) || target.hasComponent(HarvesterComponent));
    }

    fell(target) {
        const unit = target.getComponent(UnitComponent);
        if (unit && !this.isOnFoot(unit.unitType)) this.audio.play("vehicle-wrecked", { at: placeOf(target) });
    }

    buildingFell({ entity, x, y, explosionSize }) {
        const size = explosionSize === "huge" ? "huge" : "large";
        this.audio.play(`explosion-${size}`, { at: { x, y }, carries: true });
        this.audio.play("building-collapse", { at: { x, y } });
        this.fought(HEAT.building, this.isHeard(x, y), factionOf(entity) === this.faction);
    }

    ordered({ type, playerId, payload }) {
        if (playerId !== this.faction) return;
        if (type === COMMAND_TYPES.SELL) {
            const sold = this.world.getEntityById(payload.entityId);
            if (sold) this.audio.play("building-sold", { at: placeOf(sold) });
        } else if (type === COMMAND_TYPES.PLACE_BUILDING) this.audio.play("building-placed", { at: payload });
        else if (ORDER_SOUNDS[type]) this.audio.play(ORDER_SOUNDS[type]);
    }

    /** A builder or a mine has unpacked, or a headquarters packed up. */
    deployed(entityId) {
        const entity = this.world.getEntityById(entityId);
        if (entity) this.audio.play("unit-deploy", { at: placeOf(entity) });
    }

    // ---- what goes on --------------------------------------------------------

    /** Called every frame, also while the match is paused. */
    update(paused = false) {
        this.hearSelection();
        const now = this.audio.now();
        const passed = now - this.lookedAt;
        if (passed < LOOK_MS) return;
        this.lookedAt = now;
        if (paused) return;
        const before = this.battle.mood;
        const mood = this.battle.update(Math.min(passed, 1000));
        if (mood !== before) this.audio.setMood(mood, { next: mood === "skirmish" ? ["climax"] : ["skirmish"] });
        this.audio.music?.setHeat(this.battle.heat);
        this.hearWork();
        this.hearPower();
    }

    hearSelection() {
        const chosen = this.selection?.selectedEntities;
        if (!chosen) return;
        const [first] = chosen;
        const now = first ? `${first.id} ${chosen.size}` : null;
        if (now && now !== this.selected && factionOf(first) === this.faction) this.audio.play("ui-select");
        this.selected = now;
    }

    /** Hammering on what goes up, welding, and crystals being broken, now and then. */
    hearWork() {
        const { x, y, width, height } = this.audio.view();
        const work = [];
        for (const entity of this.world.entities) {
            const at = placeOf(entity);
            if (!at || !entity.active || at.x < x || at.y < y || at.x > x + width || at.y > y + height) continue;
            if (entity.getComponent(BuildingComponent)?.constructing) work.push(["building-hammer", at]);
            else if (this.repairs?.states.get(entity) === REPAIR_STATES.WORKING) work.push(["building-repair", at]);
            else if (entity.getComponent(HarvesterComponent)?.state === "harvesting") work.push(["crystal-gather", at]);
        }
        if (work.length === 0 || this.random() > 0.65) return;
        const [sound, at] = work[Math.floor(this.random() * work.length)];
        this.audio.play(sound, { at });
    }

    hearPower() {
        const total = this.power?.powerOf(this.faction)?.total;
        if (total && total.totalConsumed > total.totalProduced && total.totalProduced > 0) this.audio.alarm("ui-low-power");
        if (!this.power) return;
        const radar = [...this.power.entities].some((entity) => {
            const building = entity.getComponent(BuildingComponent);
            return entity.active && building.faction === this.faction && (building.isRadar ?? (building.buildingType === "radar")) && !building.constructing && building.powered !== false;
        });
        if (radar && this.radarOn === false) this.audio.play("ui-radar");
        this.radarOn = radar;
    }
}
