/**
 * Read-only visual rendering system for ambient civilian townspeople (TW02, TW13)
 * and town traffic vehicles (TW05).
 *
 * Uses existing pre-rendered HD PBR sprites under `art/shared/` (`n-civ-*`,
 * `n-town-veh-*`) and `art/units/n-civilian` on `STANDING_LAYER` (`"units"`).
 * Zero simulation mutation; nothing here is saved.
 */

import * as PIXI from "pixi.js";
import { System } from "../ecs/System.js";
import { NEUTRAL_FACTION } from "../data/gameData.js";
import { generateResidentIdentity } from "../game/civilianArchetypes.js";
import { entityTintAt } from "../game/dayNight.js";
import { visibleTownspeople } from "../game/townspeople.js";
import { AtlasSprite } from "./AtlasSprite.js";
import { resolveAnimation } from "./atlasManifest.js";
import { STANDING_LAYER } from "./StandingLayerSystem.js";
import { cameraViewBounds, isPointInView } from "./vehicleMotion.js";

const IDLE_GESTURE_ANIM = Object.freeze({
    "check-watch": "idle-watch",
    "wipe-brow": "idle-brow",
    "shift-load": "idle-basket",
    "talk-hands": "idle-talk",
    "lean-stick": "idle-stick",
    "adjust-specs": "idle-specs"
});

const MOVE_EPSILON_SQ = 1e-6;

function spriteClimateFor(raw) {
    if (raw === "desert") return "desert";
    if (raw === "winter" || raw === "arctic") return "winter";
    if (raw === "wetland" || raw === "jungle") return "wetland";
    return "temperate";
}

function hashIndex(input) {
    const str = String(input ?? "0");
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
        h ^= str.charCodeAt(i);
        h = Math.imul(h, 16777619) >>> 0;
    }
    return h;
}

/** Map townTraffic sprite IDs / kinds to packed `art/shared/n-town-veh-*` IDs. */
export function resolveTownVehicleSpriteId(vehicle, textures = null) {
    const rawId = vehicle?.spriteId || "";
    const kind = vehicle?.kind || "";
    const has = (id) => Boolean(id && textures?.getSpriteConfig?.(id));

    let candidates = [];
    if (rawId === "n-town-veh-car" || kind === "car") {
        const variant = 1 + (hashIndex(vehicle?.id) % 4);
        candidates = [`n-town-veh-car-${variant}`, "n-town-veh-car-1", rawId];
    } else if (rawId === "n-town-veh-van" || kind === "van") {
        candidates = ["n-town-veh-delivery-van", rawId, "n-town-veh-car-1"];
    } else if (rawId === "n-town-veh-pickup" || kind === "pickup") {
        candidates = ["n-town-veh-farm-truck", rawId, "n-town-veh-car-1"];
    } else {
        candidates = [rawId, kind ? `n-town-veh-${kind}` : null, "n-town-veh-car-1"];
    }

    for (const id of candidates) {
        if (has(id)) return id;
    }
    return candidates.find(Boolean) || "n-town-veh-car-1";
}

/** Map resident identity & climate to packed `n-civ-*` or `n-civilian` sprite ID. */
export function resolveTownspersonSpriteId(identity, climate, textures = null) {
    const clim = spriteClimateFor(climate);
    const candidates = [
        identity?.archetypeId ? `n-civ-${identity.archetypeId}-${clim}` : null,
        identity?.archetypeId ? `n-civ-${identity.archetypeId}-temperate` : null,
        "n-civilian"
    ];
    for (const id of candidates) {
        if (id && textures?.getSpriteConfig?.(id)) return id;
    }
    return "n-civilian";
}

export class CivilianLookSystem extends System {
    constructor(world, {
        application,
        textures = null,
        gameData = null,
        camera = null,
        getMatch = () => world?.match,
        dayNight = null,
        getClimate = () => "temperate",
        tileSize = 48,
        getQuality = () => "high",
        isTileSeen = () => true
    } = {}) {
        super(world);
        this.priority = 9.6;
        Object.assign(this, {
            application,
            textures,
            gameData,
            camera,
            getMatch,
            dayNight,
            getClimate,
            tileSize,
            getQuality,
            isTileSeen
        });
        this.peoplePool = new Map(); // residentId -> { sprite, spriteId, prevX, prevY, heading }
        this.vehiclePool = new Map(); // vehicleId -> { sprite, spriteId }
        this.identityCache = new Map(); // residentId -> identity
        this.shownPeople = []; // who is in the picture: { id, town, x, y, identity }, in tiles
        this.stats = { peopleRendered: 0, vehiclesRendered: 0 };
    }

    _attachSprite(sprite) {
        if (!sprite) return null;
        sprite.eventMode = "none";
        if (this.application && typeof this.application.addToLayer === "function") {
            this.application.addToLayer(sprite, STANDING_LAYER);
        } else if (this.application?.stage) {
            this.application.stage.addChild(sprite);
        }
        return sprite;
    }

    _createPersonSprite(spriteId) {
        if (this.textures?.getSpriteConfig?.(spriteId)) {
            const anim = this.textures.createAnimatedSprite(spriteId, "idle");
            if (anim) {
                anim.setSmooth?.();
                return this._attachSprite(anim);
            }
        }
        if (typeof this.gameData?.getPlaceholderTexture === "function") {
            // A stand-in without a name on it (B31), or the plain square where there are none
            const tex = this.gameData.getStandInTexture?.("unit", "civilian", NEUTRAL_FACTION)
                ?? this.gameData.getPlaceholderTexture("unit", "civilian", NEUTRAL_FACTION);
            if (tex) {
                const sprite = new PIXI.Sprite({ texture: tex, roundPixels: true });
                sprite.anchor?.set?.(0.5, 0.5);
                return this._attachSprite(sprite);
            }
        }
        return null;
    }

    _createVehicleSprite(spriteId) {
        if (this.textures?.getSpriteConfig?.(spriteId)) {
            const anim = this.textures.createAnimatedSprite(spriteId, "parked");
            if (anim) return this._attachSprite(anim);
        }
        if (typeof this.gameData?.getPlaceholderTexture === "function") {
            // A stand-in without a name on it (B31), or the plain square where there are none
            const tex = this.gameData.getStandInTexture?.("unit", "cargo-truck", NEUTRAL_FACTION)
                ?? this.gameData.getPlaceholderTexture("unit", "cargo-truck", NEUTRAL_FACTION);
            if (tex) {
                const sprite = new PIXI.Sprite({ texture: tex, roundPixels: true });
                sprite.anchor?.set?.(0.5, 0.5);
                return this._attachSprite(sprite);
            }
        }
        return null;
    }

    _identityFor(matchSeed, town, person, index, region) {
        const key = `${matchSeed}:${town.id}:${person.id}`;
        let id = this.identityCache.get(key);
        if (!id) {
            id = generateResidentIdentity({
                matchSeed,
                townId: town.id,
                residentIndex: index,
                region
            });
            this.identityCache.set(key, id);
        }
        return id;
    }

    _hideUnused(pool, activeKeys) {
        for (const [key, entry] of pool) {
            if (!activeKeys.has(key) && entry.sprite) {
                entry.sprite.visible = false;
            }
        }
    }

    render() {
        super.render();
        if (this.destroyed) return;

        const match = this.getMatch?.() ?? this.world?.match;
        const activePeople = new Set();
        this.shownPeople = [];
        const activeVehicles = new Set();

        if (!match) {
            this._hideUnused(this.peoplePool, activePeople);
            this._hideUnused(this.vehiclePool, activeVehicles);
            this.stats.peopleRendered = 0;
            this.stats.vehiclesRendered = 0;
            return;
        }

        const view = cameraViewBounds(this.camera, this.tileSize * 2);
        const tileSize = this.tileSize || 48;
        const defaultClimate = this.getClimate?.() || "temperate";
        const quality = this.getQuality?.() || "high";
        const clock = this.dayNight?.lighting?.clock ?? null;
        const tint = clock ? entityTintAt(clock) : 0xffffff;
        const matchSeed = match.seed ?? 1;
        const nowMs = this.world?.simTimeMs ?? 0;

        // 1. Ambient townspeople
        const towns = Array.isArray(match.neutralTowns) ? match.neutralTowns : [];
        for (const town of towns) {
            if (!town) continue;
            const visible = visibleTownspeople(town, { graphicsQuality: quality });
            const region = spriteClimateFor(town.climate || defaultClimate);
            for (let i = 0; i < visible.length; i++) {
                const p = visible[i];
                if (!p || !p.id) continue;
                const wx = (Number(p.x) || 0) * tileSize;
                const wy = (Number(p.y) || 0) * tileSize;
                if (view && !isPointInView(view, wx, wy, tileSize * 2)) continue;
                if (!this.isTileSeen(Math.floor(wx / tileSize), Math.floor(wy / tileSize))) continue;

                const identity = this._identityFor(matchSeed, town, p, i, region);
                const spriteId = resolveTownspersonSpriteId(identity, region, this.textures);
                let entry = this.peoplePool.get(p.id);
                if (!entry || entry.spriteId !== spriteId || !entry.sprite || entry.sprite.destroyed) {
                    if (entry?.sprite && !entry.sprite.destroyed) {
                        entry.sprite.parent?.removeChild?.(entry.sprite);
                        entry.sprite.destroy?.({ children: true, texture: false });
                    }
                    const sprite = this._createPersonSprite(spriteId);
                    if (!sprite) continue;
                    entry = { sprite, spriteId, prevX: p.x, prevY: p.y, heading: Math.PI / 2 };
                    this.peoplePool.set(p.id, entry);
                }

                const dx = (Number(p.x) || 0) - entry.prevX;
                const dy = (Number(p.y) || 0) - entry.prevY;
                const moving = (dx * dx + dy * dy) > MOVE_EPSILON_SQ;
                if (moving) entry.heading = Math.atan2(dy, dx);
                entry.prevX = Number(p.x) || 0;
                entry.prevY = Number(p.y) || 0;

                const s = entry.sprite;
                s.x = wx;
                s.y = wy;
                s.zIndex = Math.round(wy + 6);
                const scale = (identity.scale || 1) * (s.displayScale ?? 1);
                s.scale?.set?.(scale, scale);
                s.tint = tint;
                s.visible = true;

                if (s instanceof AtlasSprite) {
                    s.setHeading(entry.heading);
                    let animName = "idle";
                    if (moving) {
                        animName = s.frameCount("walk") > 0 ? "walk" : (s.frameCount("move") > 0 ? "move" : "idle");
                    } else {
                        const gestureAnim = IDLE_GESTURE_ANIM[identity.idleGesture];
                        animName = (gestureAnim && s.frameCount(gestureAnim) > 0)
                            ? gestureAnim
                            : (s.frameCount("idle-watch") > 0 ? "idle-watch" : "idle");
                    }
                    const resolved = resolveAnimation(s.spriteDef, animName);
                    const count = s.frameCount(resolved);
                    if (count > 0) {
                        const fps = s.spriteDef?.animations?.[resolved]?.fps || 6;
                        const frame = count > 1 ? (Math.floor((nowMs * fps) / 1000) + i) % count : 0;
                        s.showFrame(resolved, frame);
                    }
                }
                activePeople.add(p.id);
                this.shownPeople.push({ id: p.id, town, x: Number(p.x) || 0, y: Number(p.y) || 0, identity });
            }
        }

        // 2. Ambient town traffic vehicles
        const trafficByTown = match.townTraffic?.byTown;
        if (trafficByTown && typeof trafficByTown === "object") {
            for (const state of Object.values(trafficByTown)) {
                const vehicles = Array.isArray(state?.vehicles) ? state.vehicles : [];
                for (let i = 0; i < vehicles.length; i++) {
                    const v = vehicles[i];
                    if (!v || !v.id) continue;
                    const wx = (Number(v.x) || 0) * tileSize;
                    const wy = (Number(v.y) || 0) * tileSize;
                    if (view && !isPointInView(view, wx, wy, tileSize * 2)) continue;
                    if (!this.isTileSeen(Math.floor(wx / tileSize), Math.floor(wy / tileSize))) continue;

                    const spriteId = resolveTownVehicleSpriteId(v, this.textures);
                    let entry = this.vehiclePool.get(v.id);
                    if (!entry || entry.spriteId !== spriteId || !entry.sprite || entry.sprite.destroyed) {
                        if (entry?.sprite && !entry.sprite.destroyed) {
                            entry.sprite.parent?.removeChild?.(entry.sprite);
                            entry.sprite.destroy?.({ children: true, texture: false });
                        }
                        const sprite = this._createVehicleSprite(spriteId);
                        if (!sprite) continue;
                        entry = { sprite, spriteId };
                        this.vehiclePool.set(v.id, entry);
                    }

                    const s = entry.sprite;
                    s.x = wx;
                    s.y = wy;
                    s.zIndex = Math.round(wy + 8);
                    const scale = s.displayScale ?? 1;
                    s.scale?.set?.(scale, scale);
                    s.tint = tint;
                    s.visible = true;

                    if (s instanceof AtlasSprite) {
                        s.setHeading(Number(v.headingRad) || 0);
                        const animName = v.crushed
                            ? "burnt"
                            : v.inAccident
                                ? "crashed"
                                : (v.speedScale > 0 && v.state !== "parked" && v.state !== "abandoned")
                                    ? "driving"
                                    : "parked";
                        const resolved = resolveAnimation(s.spriteDef, animName);
                        const count = s.frameCount(resolved);
                        if (count > 0) {
                            const fps = s.spriteDef?.animations?.[resolved]?.fps || 8;
                            const frame = count > 1 ? (Math.floor((nowMs * fps) / 1000) + i) % count : 0;
                            s.showFrame(resolved, frame);
                        }
                    } else {
                        s.rotation = Number(v.headingRad) || 0;
                    }
                    activeVehicles.add(v.id);
                }
            }
        }

        this._hideUnused(this.peoplePool, activePeople);
        this._hideUnused(this.vehiclePool, activeVehicles);
        this.stats.peopleRendered = activePeople.size;
        this.stats.vehiclesRendered = activeVehicles.size;
    }

    destroy() {
        for (const pool of [this.peoplePool, this.vehiclePool]) {
            for (const entry of pool.values()) {
                if (entry?.sprite && !entry.sprite.destroyed) {
                    entry.sprite.parent?.removeChild?.(entry.sprite);
                    entry.sprite.destroy?.({ children: true, texture: false });
                }
            }
            pool.clear();
        }
        this.identityCache.clear();
        super.destroy();
    }
}
