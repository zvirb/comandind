/**
 * Closing a mine, and what becomes of its pit (EC91). A mine closes only when its side says so: the crew takes the
 * machines down for about a minute, and then a part of their price goes to the nearest base. Once nobody digs in the pit
 * any more, it goes back to nature in the steps of pitRecovery.js, until a mine unpacks there again.
 *
 * Everything that lasts lies in the pit (`recovery`, `filled`, `closedBy` of a patch), in MobileMineComponent
 * (`closingMs`) and in the match's herds, so saved matches carry it. Pure and deterministic.
 */

import { atBase, baseAt } from "../../game/baseStocks.js";
import { addFactionResource } from "../../game/matchState.js";
import { gainTownTrust } from "../../game/neutralTowns.js";
import { groundBesidePit } from "../../map/pitGrowth.js";
import { RECOVERY_STEPS, YOUNG_FROM, finishRecoveryStep, pitAreaOf, planNature, reopenPit, tilesOfPit } from "../../map/pitRecovery.js";
import { MovementComponent, TransformComponent, UnitComponent } from "../Component.js";
import { System } from "../System.js";
import { sideOf } from "../combat/targeting.js";
import { registerWildHerds } from "./herdRespawn.js";
import { MobileMineComponent } from "./MobileMineSystem.js";
import { mineLevels, patchOf } from "./mineLevels.js";

const ENERGY = new Set(["dirty-energy", "clean-energy"]);
const LOOK_MS = 1000; // how often it looks for wheels and shells on young ground
const herdIdOf = (site) => `back-at-${site.id}`;

export class MineRecoverySystem extends System {
    /**
     * @param {World} world
     * @param {object} options
     * @param {object} options.match
     * @param {TileMap} options.tileMap
     * @param {object[]} options.stripMines
     * @param {object} options.rules `rules.mining`
     * @param {Map<string, object>} [options.unitDefs]
     * @param {number} [options.seed]
     * @param {(event: object) => void} [options.onEvent]
     * @param {(tx: number, ty: number) => void} [options.onGroundChanged]
     */
    constructor(world, { match, tileMap, stripMines, rules, unitDefs = null, seed = 1, onEvent = null, onGroundChanged = null }) {
        super(world);
        this.priority = 0.52; // after the mines and their levels
        Object.assign(this, { match, tileMap, stripMines, rules, unitDefs, seed, onEvent, onGroundChanged });
        world.mineRecoverySystem = this;
    }

    matchesEntity(entity) {
        return Boolean(entity?.hasComponent(MobileMineComponent));
    }

    setSites(stripMines) {
        this.stripMines = stripMines;
    }

    /** What closing this mine gives back and how long it takes, or null if it can't be closed. */
    offerOf(entity) {
        const { closing } = this.rules ?? {};
        const mine = entity?.getComponent(MobileMineComponent);
        if (!closing || !mine?.unpacked || mine.unitType !== "mobile-mine" || mine.closingMs > 0 || !entity.active) return null;
        return { seconds: closing.seconds, refund: this.refundOf(mine) };
    }

    refundOf(mine) {
        const { refundShare, worksShare } = this.rules.closing;
        const back = {};
        const add = (costs, share) => {
            for (const [type, amount] of Object.entries(costs ?? {})) if (!ENERGY.has(type)) back[type] = (back[type] ?? 0) + amount * share;
        };
        add(this.unitDefs?.get(mine.unitType)?.costs, refundShare);
        for (const level of mineLevels(this.rules).slice(1, mine.level)) add(level.costs, worksShare);
        return Object.fromEntries(Object.entries(back).map(([type, amount]) => [type, Math.floor(amount)]).filter(([, amount]) => amount > 0));
    }

    /** The crew begins to take the machines down. What it digs deeper for just now is given up. */
    close(entity) {
        const offer = this.offerOf(entity);
        if (!offer) return false;
        const mine = entity.getComponent(MobileMineComponent);
        mine.deeperMs = 0;
        mine.closingMs = Math.max(1, offer.seconds * 1000);
        return true;
    }

    /** Pits that are green again, for the smog. */
    greenPits() {
        return this.stripMines.filter(({ recovery }) => recovery?.step > RECOVERY_STEPS.indexOf("meadow")).length;
    }

    /** How many times as fast the smog falls. */
    smogClearing() {
        const { smogClearing = 0, smogPits = 0 } = this.rules?.recovery ?? {};
        return 1 + smogClearing * Math.min(smogPits, this.greenPits());
    }

    update(deltaTime) {
        const ms = deltaTime * 1000;
        const dug = new Set();
        for (const entity of this.entities) {
            const mine = entity.getComponent(MobileMineComponent);
            if (!mine.unpacked || !entity.active) continue;
            if (mine.closingMs > 0) {
                mine.closingMs = Math.max(0, mine.closingMs - ms);
                if (mine.closingMs < 1e-6) {
                    this.takeDown(entity, mine);
                    continue;
                }
            }
            dug.add(mine.stripMineId);
        }
        if (!this.rules?.recovery || !this.tileMap) return;
        for (const site of this.stripMines) {
            if (dug.has(site.id)) {
                if (site.recovery) this.reopen(site);
                continue;
            }
            if (!site.recovery) {
                const patch = site.seamPockets?.find(({ closedBy }) => closedBy);
                if (!patch || !site.pitTiles?.length) continue;
                site.recovery = { step: 0, ms: 0, heldMs: 0, by: patch.closedBy, ...planNature(site, { biome: this.tileMap.biome, seed: this.seed }) };
            }
            this.recover(site, ms);
        }
    }

    takeDown(entity, mine) {
        mine.closingMs = 0;
        const side = sideOf(entity);
        const site = this.stripMines.find(({ id }) => id === mine.stripMineId);
        const patch = patchOf(site, mine);
        // The last closed patch says who gets the thanks
        for (const other of site?.seamPockets ?? []) if (other.closedBy) other.closedBy = side;
        if (patch) patch.closedBy = side;
        const back = this.refundOf(mine);
        const ore = Math.floor(mine.storedAmount);
        if (ore > 0) back[mine.resourceType] = (back[mine.resourceType] ?? 0) + ore;
        const { x, y } = entity.getComponent(TransformComponent);
        atBase(this.match, side, baseAt(this.match, side, x, y), (stock) => {
            for (const [type, amount] of Object.entries(back)) addFactionResource(stock, side, type, amount);
        });
        this.onEvent?.({ type: "mobile-mine:closed", entityId: entity.id, side, siteId: site?.id ?? null, back });
        entity.active = false;
    }

    recover(site, ms) {
        const { recovery } = site;
        if (recovery.step >= RECOVERY_STEPS.length) return;
        if (recovery.step >= YOUNG_FROM && this.isDisturbed(site, ms)) return;
        recovery.ms += ms;
        const name = RECOVERY_STEPS[recovery.step];
        if (recovery.ms + 1e-6 < this.rules.recovery.seconds[name] * 1000) return;
        recovery.ms = 0;
        const changed = finishRecoveryStep(this.tileMap, site);
        const trees = recovery.plants.filter(({ kind }) => kind === "tree");
        if (name === "edge") this.sendOff(site, recovery.lake);
        if (name === "bushes") this.sendOff(site, trees, { onFoot: false });
        if (name === "soil") this.clear(site, recovery.lake);
        if (name === "saplings") this.clear(site, trees, { onFoot: false });
        for (const { x, y } of changed) this.onGroundChanged?.(x, y);
        const trust = this.rules.recovery.trust[name];
        if (trust) {
            for (const town of this.match?.neutralTowns ?? []) {
                if (Math.hypot(town.x - site.centerX, town.y - site.centerY) <= this.rules.recovery.trustTiles) gainTownTrust(this.match, town.id, recovery.by, trust);
            }
        }
        if (name === "wood") this.bringHerd(site);
        this.onEvent?.({ type: "pit:recovered", siteId: site.id, step: name, side: recovery.by });
    }

    /** Wheels that drive over young ground, or fresh craters and ash in it, stop it from growing for a while. */
    isDisturbed(site, ms) {
        const { recovery } = site;
        recovery.lookMs = (recovery.lookMs ?? 0) - ms;
        if (recovery.lookMs <= 0) {
            recovery.lookMs = LOOK_MS;
            const tiles = tilesOfPit(site);
            const { ground } = this.tileMap;
            const scars = ground ? tiles.reduce((sum, { x, y }) => sum + (ground.getShelled(x, y) >= 40) + (ground.getBurnt(x, y) >= 40), 0) : 0;
            if (scars > (recovery.scars ?? 0) || this.unitsOn(tiles, { onFoot: false }).some((entity) => entity.getComponent(MovementComponent).isMoving)) recovery.heldMs = this.rules.recovery.holdSeconds * 1000;
            recovery.scars = scars;
        }
        if (!(recovery.heldMs > 0)) return false;
        recovery.heldMs = Math.max(0, recovery.heldMs - ms);
        return true;
    }

    unitsOn(tiles, { onFoot = true } = {}) {
        const { tileSize } = this.tileMap;
        const keys = new Set(tiles.map(({ x, y }) => `${x},${y}`));
        return this.world.getEntitiesWith(TransformComponent, UnitComponent, MovementComponent).filter((entity) => {
            if (!entity.active || entity.getComponent(MobileMineComponent)?.unpacked) return false;
            const movement = entity.getComponent(MovementComponent);
            if (movement.movementClass === "air" || (!onFoot && movement.movementClass === "infantry")) return false;
            const { x, y } = entity.getComponent(TransformComponent);
            return keys.has(`${Math.floor(x / tileSize)},${Math.floor(y / tileSize)}`);
        });
    }

    /** Whoever is parked where a lake or trees will be drives off in good time. */
    sendOff(site, tiles, options) {
        for (const { entity, x, y } of this.waysOut(site, tiles, options)) {
            const movement = entity.getComponent(MovementComponent);
            if (!movement.isMoving) movement.setTarget(x, y);
        }
    }

    /** Whoever still stands on these tiles gets out onto the ground beside the pit. */
    clear(site, tiles, options) {
        for (const { entity, x, y } of this.waysOut(site, tiles, options)) Object.assign(entity.getComponent(TransformComponent), { x, y });
    }

    /** The nearest ground beside the pit for each unit on these tiles. */
    waysOut(site, tiles, options) {
        const { tileSize } = this.tileMap;
        const { pitTiles, rampTiles } = pitAreaOf(site);
        return this.unitsOn(tiles, options).flatMap((entity) => {
            const at = entity.getComponent(TransformComponent);
            const ground = groundBesidePit(this.tileMap, { pitTiles, rampTiles }, at.x / tileSize - 0.5, at.y / tileSize - 0.5);
            return ground ? [{ entity, x: (ground.x + 0.5) * tileSize, y: (ground.y + 0.5) * tileSize }] : [];
        });
    }

    bringHerd(site) {
        if (!this.match || (this.match.wildHerds ?? []).some(({ id }) => id === herdIdOf(site))) return;
        registerWildHerds(this.match, [{ id: herdIdOf(site), x: site.x, y: site.y, width: site.width, height: site.height }], this.tileMap.biome, this.tileMap.tileSize);
    }

    /** A mine, whoever's, unpacked here again: the pit opens as it was on the first day. */
    reopen(site) {
        const changed = reopenPit(this.tileMap, site);
        if (changed.length > 0) this.clear(site, changed);
        for (const { x, y } of changed) this.onGroundChanged?.(x, y);
        if (this.match?.wildHerds) this.match.wildHerds = this.match.wildHerds.filter(({ id }) => id !== herdIdOf(site));
        this.onEvent?.({ type: "pit:reopened", siteId: site.id });
    }
}
