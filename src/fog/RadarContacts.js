/**
 * What the radar map may show of the other sides: only what stands in the
 * player's sight at this moment. It also tells when an enemy comes into view.
 *
 * It watches the match and never changes it, so it isn't saved. Times are
 * match seconds.
 */

import { BuildingMemory } from "./BuildingMemory.js";
import { BuildingComponent, MovementComponent, TransformComponent, UnitComponent } from "../ecs/Component.js";
import { sideOf } from "../ecs/combat/targeting.js";
import { NEUTRAL_FACTION } from "../data/gameData.js";
import { teamOfSide } from "../game/players.js";
import {
    AIR_WARNING_RANGE_TILES,
    RADIO_INTERCEPT_SECONDS,
    hasWorkingListeningPost,
    workingAirWarningRadars,
    workingListeningPosts
} from "../ecs/building/radar.js";
import { getMagneticAnomalyAt, hasOpticalImmunity, normalizeAnomalyRules, scrambleRadarBlip } from "../map/magneticAnomaly.js";
import { isLandedInField } from "../ecs/air/fieldLanding.js";
import { isHelicopterType } from "../ecs/building/BuildingParts.js";
import { ownSightTiles } from "../ecs/combat/artillerySpotting.js";
import { VisibilityGrid } from "./VisibilityGrid.js";

/** Time between two looks at the battlefield. */
export const LOOK_SECONDS = 0.25;
/** An enemy counts as new again after it was out of sight for this long. */
export const FORGET_SECONDS = 10;
/** How long a ping stays on the map. */
export const PING_SECONDS = 4;
/** An enemy that shows up this near to a ping, while it still shows, belongs to it. */
export const PING_GROUP_TILES = 10;
/** Tile radius used to group nearby radio-intercept pings (B08). */
export const RADIO_GROUP_TILES = 8;
/** Maximum concurrent radio-order intercept markers retained on the map (B08). */
export const MAX_RADIO_INTERCEPTS = 12;

const IGNORED_RADIO_COMMANDS = new Set([
    "surrender",
    "post_defeat_choice",
    "set_map_mark",
    "hand_over_stores",
    "civilian_order",
    "cancel_build",
    "cancel_research",
    "set_line",
    "set_base_lights"
]);

/** Tiles a unit or building sees around itself (see `ownSightTiles`), and a little more from high ground. */
export function sightOf(entity, tileSize, map = null, rimRangeBonusTiles = 1) {
    let bonus = 0;
    if (map && rimRangeBonusTiles > 0 && entity.getComponent(MovementComponent)?.movementClass !== "air") {
        const at = entity.getComponent(TransformComponent);
        if (at && tileSize > 0) {
            const tx = Math.floor(at.x / tileSize);
            const ty = Math.floor(at.y / tileSize);
            const elev = typeof map.getHeight === "function"
                ? map.getHeight(tx, ty)
                : (typeof map.getElevation === "function"
                    ? map.getElevation(tx, ty)
                    : ((map.terrainHeight ?? map.elevation) && tx >= 0 && ty >= 0 && tx < map.width && ty < map.height
                        ? (map.terrainHeight ?? map.elevation)[ty * map.width + tx]
                        : 0));
            bonus = elev > 0 ? rimRangeBonusTiles : 0;
        }
    }
    return ownSightTiles(entity, tileSize) + bonus;
}

export class RadarContacts {
    /**
     * @param {object} options
     * @param {World} options.world
     * @param {string} options.faction - the player's
     * @param {() => {width: number, height: number, tileSize: number, bolideCraters?: object[]}} options.getMap - the match's map, which can grow
     * @param {() => boolean} [options.isOn] - whether the player has a radar; without one nothing is reported
     * @param {(ping: {x: number, y: number}) => void} [options.onSpotted]
     */
    constructor({
        world,
        faction,
        getMap,
        isOn = () => true,
        onSpotted = () => {},
        dayNight = null,
        anomalyRules = null,
        getViewerSides = null,
        seeWholeMap = null
    }) {
        Object.assign(this, { world, faction, getMap, isOn, onSpotted, dayNight, getViewerSides, seeWholeMap });
        this.anomalyRules = normalizeAnomalyRules(anomalyRules);
        this.grid = null;
        /** Other sides' buildings as they were last seen (FW03) */
        this.memory = new BuildingMemory({
            getTileSize: () => this.getMap?.()?.tileSize || 48,
            isTileSeen: (tx, ty) => this.isTileSeen(tx, ty)
        });
        this.time = 0;
        this.nextLook = 0;
        this.visible = new Set(); // ids of what is in sight and isn't ours
        this.earlyAirWarningIds = new Set(); // enemy aircraft revealed beyond normal sight by UNCC Radar Station (B08)
        this.directSightIds = new Set(); // ids observed from outside crater anomalies or via optical rangefinder
        this.lastSeen = null; // enemy id -> time; null before the first look, which reports nothing
        this.pings = []; // { x, y, time, kind }, in world pixels
        this.intercepts = []; // { x, y, side, time, until }, in world pixels (B08)
    }

    _isHostileSide(side, viewers = this._activeViewerSides()) {
        if (!side || side === NEUTRAL_FACTION || viewers.includes(side)) return false;
        const sideTeam = teamOfSide(this.world, side);
        if (sideTeam && sideTeam !== "none") {
            for (const viewer of viewers) {
                const viewerTeam = teamOfSide(this.world, viewer);
                if (viewerTeam && viewerTeam !== "none" && viewerTeam === sideTeam) return false;
            }
        }
        return true;
    }

    _isHelicopterInTheAir(entity) {
        return isHelicopterType(entity.getComponent(UnitComponent)?.unitType) && !entity.getComponent("FuelComponent")?.flight?.isDown && !isLandedInField(entity);
    }

    _isAircraftEntity(entity) {
        const u = entity.getComponent?.(UnitComponent);
        const m = entity.getComponent?.(MovementComponent);
        return u?.unitClass === "air" || m?.movementClass === "air";
    }

    _activeViewerSides() {
        if (typeof this.getViewerSides === "function") {
            const list = this.getViewerSides();
            return Array.isArray(list) ? list.filter(Boolean) : [];
        }
        return this.faction ? [this.faction] : [];
    }

    _isWholeMap() {
        return typeof this.seeWholeMap === "function" && Boolean(this.seeWholeMap());
    }

    isTileSeen(tx, ty) {
        const grid = this.dayNight?.visibilityGrid ?? this.grid;
        return this._isWholeMap() || this._activeViewerSides().some((side) => grid?.isTileVisible(side, tx, ty));
    }

    /**
     * What the player knows of a building: the building itself while it is in sight or an ally's, how it looked when
     * somebody last saw it, or null if nobody has (FW03).
     */
    lookOf(entity) {
        return this.shows(entity) ? entity.getComponent(BuildingComponent) : this.memory.lookOf(entity);
    }

    /** Whether the player may see this on the radar: all of their own/allied viewers', others only while in sight (or whole map). */
    shows(entity, sight = null) {
        if (sight?.wholeMap ?? this._isWholeMap()) return true;
        const viewers = sight?.viewerSides ?? this._activeViewerSides();
        const owner = sideOf(entity);
        if (owner && viewers.includes(owner)) return true;
        return this.visible.has(entity.id);
    }

    /** Displayed radar/minimap world position for an entity, applying bolide magnetic anomaly jitter when unhardened. */
    blipPosition(entity, at = entity?.getComponent(TransformComponent)) {
        if (!at) return { x: 0, y: 0, scrambled: false };
        const map = this.getMap?.() || {};
        const craters = map.bolideCraters || [];
        if (craters.length === 0) return { x: at.x, y: at.y, scrambled: false };
        const tileSize = map.tileSize || 48;
        const tick = this.world?.tick ?? Math.floor(this.time * 15);
        return scrambleRadarBlip({
            entity,
            x: at.x,
            y: at.y,
            viewerFaction: this.faction,
            craters,
            tileSize,
            tick,
            directLineOfSight: this.directSightIds.has(entity.id),
            rules: this.anomalyRules,
            mapWidth: map.width || 0,
            mapHeight: map.height || 0
        });
    }

    update(seconds) {
        this.time += seconds;
        if (this.time < this.nextLook) return;
        this.nextLook = this.time + LOOK_SECONDS;
        this.look();
    }

    look() {
        const map = this.getMap();
        const { width, height, tileSize } = map;
        const craters = map.bolideCraters || [];
        const rimBonus = this.anomalyRules.rimRangeBonusTiles;
        const wholeMap = this._isWholeMap();
        const viewers = this._activeViewerSides();
        const viewerSet = new Set(viewers);
        const ours = [];
        const others = [];
        for (const entity of this.world.entities) {
            if (!entity.active || entity.destroyed || !entity.hasComponent(TransformComponent)) continue;
            const owner = entity.getComponent(UnitComponent) ?? entity.getComponent(BuildingComponent);
            if (!owner) continue;
            const side = sideOf(entity);
            if (side && viewerSet.has(side)) ours.push(entity);
            else others.push(entity);
        }
        if (wholeMap) {
            this.visible = new Set(others.map((entity) => entity.id));
            if (this.grid?.width === width && this.grid?.height === height) {
                for (const viewer of viewers) {
                    const seen = this.grid.visible?.get?.(viewer);
                    if (seen) seen.fill(1);
                }
            }
        } else if (this.dayNight && viewers.length === 1) {
            const viewer = viewers[0];
            this.visible = new Set(others.filter((entity) => this.dayNight.canSeeEntity(viewer, entity)).map((entity) => entity.id));
        } else if (this.dayNight && viewers.length > 1) {
            this.visible = new Set(
                others
                    .filter((entity) => viewers.some((viewer) => this.dayNight.canSeeEntity(viewer, entity)))
                    .map((entity) => entity.id)
            );
        } else {
            const hasElev = Boolean(map && (typeof map.getHeight === "function" || typeof map.getElevation === "function" || map.terrainHeight || map.elevation));
            if (this.grid?.width !== width || this.grid?.height !== height) {
                this.grid = new VisibilityGrid(width, height, { tileMap: map, highGroundBonusTiles: rimBonus });
            } else if (this.grid.tileMap !== map) {
                this.grid.setTileMap(map);
            }
            this.grid.syncEntities(ours, {
                tileSize,
                getSightRadius: (entity) => (hasElev ? sightOf(entity, tileSize) : sightOf(entity, tileSize, map, rimBonus))
            });
            this.visible = new Set(others.filter((entity) => this.isInSight(entity, tileSize, viewers)).map((entity) => entity.id));
        }

        this.directSightIds = new Set();
        if (craters.length > 0) {
            const cleanObservers = ours.filter((obs) => {
                if (hasOpticalImmunity(obs, this.anomalyRules)) return true;
                const pos = obs.getComponent(TransformComponent);
                return !getMagneticAnomalyAt(pos.x, pos.y, craters, { tileSize, rules: this.anomalyRules });
            }).map((obs) => ({
                id: obs.id,
                pos: obs.getComponent(TransformComponent),
                reachPx: (sightOf(obs, tileSize, map, rimBonus) + 0.5) * tileSize
            }));
            for (const entity of [...ours, ...others]) {
                const pos = entity.getComponent(TransformComponent);
                if (!pos) continue;
                for (const obs of cleanObservers) {
                    if (obs.id === entity.id) continue;
                    if (Math.hypot(pos.x - obs.pos.x, pos.y - obs.pos.y) <= obs.reachPx) {
                        this.directSightIds.add(entity.id);
                        break;
                    }
                }
            }
        }

        this.earlyAirWarningIds = new Set();
        const isOn = this.isOn();
        if (isOn && !wholeMap) {
            const airRadars = workingAirWarningRadars(this.world.entities, viewers);
            // Helicopters are heard before they are seen (U38)
            const ears = workingListeningPosts(this.world.entities, viewers);
            if (airRadars.length + ears.length > 0) {
                const placesOf = (posts) => posts
                    .map((r) => r.getComponent(TransformComponent))
                    .filter(Boolean);
                const [radarPositions, earPositions] = [placesOf(airRadars), placesOf(ears)];
                const airRangePx = AIR_WARNING_RANGE_TILES * tileSize;
                const isWarnedOf = (pos, places) => places.some((place) => Math.hypot(pos.x - place.x, pos.y - place.y) <= airRangePx);
                for (const entity of others) {
                    if (!this._isAircraftEntity(entity) || !this._isHostileSide(sideOf(entity), viewers)) continue;
                    const pos = entity.getComponent(TransformComponent);
                    if (!pos) continue;
                    if (isWarnedOf(pos, radarPositions) || (this._isHelicopterInTheAir(entity) && isWarnedOf(pos, earPositions))) {
                        if (!this.visible.has(entity.id)) {
                            this.earlyAirWarningIds.add(entity.id);
                        }
                        this.visible.add(entity.id);
                    }
                }
            }
        }

        this.memory.look({
            world: this.world,
            isOurs: (entity) => viewerSet.has(sideOf(entity)),
            shows: (entity) => this.visible.has(entity.id)
        });

        this.pings = this.pings.filter((ping) => this.time - ping.time < PING_SECONDS);
        this.intercepts = isOn && hasWorkingListeningPost(this.world.entities, viewers)
            ? this.intercepts.filter((item) => this.time < item.until)
            : [];
        const first = this.lastSeen === null;
        this.lastSeen ??= new Map();
        for (const [id, time] of this.lastSeen) {
            if (this.time - time > FORGET_SECONDS) this.lastSeen.delete(id);
        }
        for (const entity of others) {
            if (!this.visible.has(entity.id) || sideOf(entity) === null) continue;
            const isNew = !this.lastSeen.has(entity.id);
            this.lastSeen.set(entity.id, this.time);
            // Who sees the whole map anyway is not told of each enemy on it (QA45)
            if (isNew && !first && isOn && !wholeMap) {
                const shown = this.blipPosition(entity, entity.getComponent(TransformComponent));
                const kind = this.earlyAirWarningIds.has(entity.id) ? "air" : "spotted";
                this.report({ ...shown, kind }, PING_GROUP_TILES * tileSize);
            }
        }
    }

    /** Active radio-order intercept markers while a friendly Listening Post is powered (B08). */
    activeIntercepts() {
        if (!this.isOn() || !hasWorkingListeningPost(this.world?.entities || [], this._activeViewerSides())) {
            return [];
        }
        return this.intercepts.filter((item) => this.time < item.until);
    }

    /** Record an enemy order location if a friendly Listening Post is working (B08). */
    recordEnemyOrder({ side, x, y } = {}) {
        if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
        if (!this.isOn()) return false;
        const viewers = this._activeViewerSides();
        if (!this._isHostileSide(side, viewers)) return false;
        if (!hasWorkingListeningPost(this.world?.entities || [], viewers)) return false;
        const map = this.getMap?.() || {};
        const tileSize = map.tileSize || 48;
        const mergeDistPx = 2 * tileSize;
        const until = this.time + RADIO_INTERCEPT_SECONDS;
        this.intercepts = this.intercepts.filter((item) => this.time < item.until);
        const existing = this.intercepts.find((item) => Math.hypot(item.x - x, item.y - y) <= mergeDistPx);
        if (existing) {
            existing.x = x;
            existing.y = y;
            existing.side = side;
            existing.time = this.time;
            existing.until = until;
        } else {
            this.intercepts.push({ x, y, side, time: this.time, until });
            if (this.intercepts.length > MAX_RADIO_INTERCEPTS) this.intercepts.shift();
        }
        this.report({ x, y, kind: "radio" }, RADIO_GROUP_TILES * tileSize);
        return true;
    }

    /** Inspect an executed command and briefly mark where the enemy gave the order (B08). */
    recordOrderCommand(command, result = null) {
        if (!command || (result && !result.ok)) return false;
        if (IGNORED_RADIO_COMMANDS.has(command.type)) return false;
        const side = result?.playerId ?? command.playerId;
        if (!this._isHostileSide(side)) return false;
        const payload = command.payload || {};
        const map = this.getMap?.() || {};
        const tileSize = map.tileSize || 48;

        let ox = null;
        let oy = null;
        const ids = Array.isArray(result?.affectedIds) && result.affectedIds.length > 0
            ? result.affectedIds
            : (Array.isArray(payload.entityIds) ? payload.entityIds : []);
        if (ids.length > 0 && this.world?.getEntityById) {
            let sumX = 0;
            let sumY = 0;
            let count = 0;
            for (const id of ids) {
                const ent = this.world.getEntityById(id);
                if (!ent || !ent.active || ent.destroyed) continue;
                if (sideOf(ent) !== side) continue;
                const pos = ent.getComponent?.(TransformComponent);
                if (!pos) continue;
                sumX += pos.x;
                sumY += pos.y;
                count++;
            }
            if (count > 0) {
                ox = sumX / count;
                oy = sumY / count;
            }
        }
        if (ox === null && (payload.buildingId != null || payload.entityId != null) && this.world?.getEntityById) {
            const ent = this.world.getEntityById(payload.buildingId ?? payload.entityId);
            const pos = ent?.active && !ent.destroyed ? ent.getComponent?.(TransformComponent) : null;
            if (pos) {
                ox = pos.x;
                oy = pos.y;
            }
        }
        if (ox === null && Number.isFinite(payload.tileX) && Number.isFinite(payload.tileY)) {
            ox = (payload.tileX + 0.5) * tileSize;
            oy = (payload.tileY + 0.5) * tileSize;
        }
        if (ox === null && this.world?.entities) {
            let fallback = null;
            for (const ent of this.world.entities) {
                if (!ent || !ent.active || ent.destroyed) continue;
                const b = ent.getComponent?.(BuildingComponent);
                if (!b || b.constructing || b.selling) continue;
                if ((b.playerId ?? b.faction) !== side) continue;
                const pos = ent.getComponent?.(TransformComponent);
                if (!pos) continue;
                if (b.isHeadquarters || b.buildingType === "hq") {
                    ox = pos.x;
                    oy = pos.y;
                    break;
                }
                if (!fallback) fallback = pos;
            }
            if (ox === null && fallback) {
                ox = fallback.x;
                oy = fallback.y;
            }
        }
        if (ox === null && Number.isFinite(payload.x) && Number.isFinite(payload.y)) {
            ox = payload.x;
            oy = payload.y;
        }
        if (!Number.isFinite(ox) || !Number.isFinite(oy)) return false;
        return this.recordEnemyOrder({ side, x: ox, y: oy });
    }

    isInSight(entity, tileSize, viewers = this._activeViewerSides()) {
        const building = entity.getComponent(BuildingComponent);
        if (building?.buried) return false;
        if (viewers.length === 0) return false;
        const { x, y } = entity.getComponent(TransformComponent);
        const [halfW, halfH] = [(building?.footprintWidth ?? 0) / 2, (building?.footprintHeight ?? 0) / 2];
        const tile = (at) => Math.floor(at / tileSize);
        for (let ty = tile(y - halfH); ty <= tile(y + Math.max(0, halfH - 1)); ty++) {
            for (let tx = tile(x - halfW); tx <= tile(x + Math.max(0, halfW - 1)); tx++) {
                if (viewers.some((viewer) => this.grid.isTileVisible(viewer, tx, ty))) return true;
            }
        }
        return false;
    }

    report({ x, y, kind = "spotted" }, groupDistance) {
        if (this.pings.some((ping) => Math.hypot(ping.x - x, ping.y - y) < groupDistance)) return;
        const ping = { x, y, time: this.time, kind };
        this.pings.push(ping);
        this.onSpotted(ping);
    }

    /** The map grew: everything on it has moved, see growMap. */
    shiftPosition(shift) {
        const { x = 0, y = 0, dx = 0, dy = 0, width, height } = shift || {};
        for (const ping of this.pings) {
            ping.x += x;
            ping.y += y;
        }
        for (const intercept of this.intercepts) {
            intercept.x += x;
            intercept.y += y;
        }
        this.memory.shiftPosition(shift ?? {});
        if (this.grid && Number.isInteger(width) && Number.isInteger(height)) {
            if (this.grid.width !== width || this.grid.height !== height) {
                this.grid.resize(width, height, dx, dy);
            }
        } else {
            this.grid = null;
        }
    }
}
