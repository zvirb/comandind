/**
 * Draws shots, muzzle flashes and explosions of a running match (C17, DS16).
 *
 * It only reads the simulation, through the hooks of ProjectileSystem and
 * BuildingDamageSystem, and runs on match time: a paused match holds still and
 * a fast one plays fast. Nothing here is saved.
 */

import * as PIXI from "pixi.js";
import { System } from "../ecs/System.js";
import { BuildingComponent, MovementComponent, TransformComponent, UnitComponent } from "../ecs/Component.js";
import { isFieldHospitalEntity, isUnDoctorEntity } from "../ecs/economy/CrystalSicknessSystem.js";
import { liftOf } from "../ecs/air/flightHeight.js";
import { groundLiftAt } from "../map/groundLift.js";
import { isComputingTruckEntity, resolveComputingTruckRules } from "../ecs/combat/rangefinderFireControl.js";
import { halfSize } from "../ecs/combat/targeting.js";
import { PROJECTILES, TRAJECTORIES } from "../ecs/combat/weapons.js";
import { isRunningSilentBattery } from "../ecs/supply/crystalBattery.js";
import { isInfantryUnit } from "../ecs/economy/CrystalHazardSystem.js";
import { TERRAIN } from "../map/TileMap.js";
import {
    IMPACT_MATERIALS,
    SMOKE_START_FRAME,
    TRAIL_EVERY,
    TRAILS,
    collapseBlasts,
    explosionLightStrength,
    explosionPicture,
    flashGrowth,
    hasPressureRing,
    impactMaterial,
    impactPicture,
    muzzleDust,
    muzzlePicture,
    pieceAppearance,
    pieceAt,
    pressureRingAt,
    puffPicture,
    shotPicture,
    trailOf
} from "./effectLooks.js";

export const MAX_EFFECTS = 200;
/** A bullet hits at once in the engine; its streak takes this long at most, and the hit shows when it arrives. */
const MAX_TRACER_MS = 120;
const TRACER_PX_PER_MS = 4;
/** Pieces of all explosions together. They are the first thing to go when there is too much to draw. */
const MAX_PIECES = 300;
/** Smoke behind rockets: how many puffs there may be, one for every so many px, and how long each shows. */
const MAX_PUFFS = 400;
const PUFF_PX = 5;
const PUFF_MS = 700;
/** The shadow of a shell or bomb high above the ground. */
const SHADOW = Object.freeze({ id: "fx-explosions", animation: "glow", scale: 0.11 });
/** The light a fire throws on the ground and nearby units around it: radii wide and warm colour (GV151). */
const GLOW = Object.freeze({ id: "fx-explosions", animation: "glow", tint: 0xffa644, coreTint: 0xffe4ad, radiiDay: 2.0, radiiNight: 2.5, artRadius: 64 });
/** How long the line of a beam shows, in ms. */
const BEAM_MS = 180;
/** Dark edge round a trail, so that it stands out on snow and sand: how much wider than the trail, in px on the screen. */
const TRAIL_EDGE = Object.freeze({ tint: 0x1c120a, alpha: 0.4, px: 1.6 });
/** How far outside the screen a picture may start and still reach into it. */
const MARGIN = 200;

/**
 * How high a shot from or at an aircraft is, in px, and how fast it rises in px a second. [0, 0] for all others.
 * Rockets and shells go straight from one height to the other; bombs fall faster and faster.
 */
export function shotLift({ attacker, target, trajectory, traveled = 0, totalDistance = 0, speedPx = 0 }, lag = 0) {
    const from = liftOf(attacker);
    const to = liftOf(target);
    if ((from === 0 && to === 0) || totalDistance <= 0) return [0, 0];
    const part = Math.min(1, Math.max(0, (traveled + speedPx * lag) / totalDistance));
    const pace = speedPx / totalDistance;
    if (from > to && trajectory === TRAJECTORIES.BALLISTIC) return [from + (to - from) * part * part, 2 * (to - from) * part * pace];
    return [from + (to - from) * part, (to - from) * pace];
}

/** A white streak that is solid at its right end, the head, and fades out to the left, with soft long edges. */
function makeStreak() {
    const canvas = document.createElement("canvas");
    [canvas.width, canvas.height] = [64, 8];
    const context = canvas.getContext("2d");
    if (!context?.createImageData) return PIXI.Texture.WHITE;
    const image = context.createImageData(canvas.width, canvas.height);
    for (let y = 0; y < canvas.height; y++) {
        const side = Math.min(1, 2.4 * (1 - Math.abs((y + 0.5) / canvas.height - 0.5) * 2));
        for (let x = 0; x < canvas.width; x++) {
            image.data.set([255, 255, 255, Math.round(255 * side * Math.min(1, ((x + 1) / canvas.width) ** 0.8 * 1.3))], (y * canvas.width + x) * 4);
        }
    }
    context.putImageData(image, 0, 0);
    return new PIXI.Texture({ source: new PIXI.CanvasSource({ resource: canvas }) });
}

export class BattleEffectsSystem extends System {
    constructor(world, {
        application,
        textures,
        camera = null,
        projectiles,
        tileSize = 48,
        reducedMotion = false,
        maxLightAlpha = null,
        getDarkness = null,
        getWind = () => world?.getWind?.() ?? null,
        isShown = () => true, // false for what the fog hides from the player (FW06)
        isSelected = () => false,
        maxEffects = MAX_EFFECTS,
        maxPieces = MAX_PIECES,
        maxPuffs = MAX_PUFFS
    }) {
        super(world);
        this.priority = 11;
        Object.assign(this, { textures, camera, projectiles, tileSize, reducedMotion, maxLightAlpha, getDarkness, getWind, isShown, isSelected });
        this.maxEffects = Math.max(1, maxEffects);
        this.maxPieces = Math.max(0, maxPieces);
        this.maxPuffs = Math.max(0, maxPuffs);
        this.effects = []; // { picture, x, y, start, ms, ... } in match time
        this.puffs = [];
        this.sprites = []; // reused from frame to frame
        this.count = 0; // of all effects so far, to tell their versions apart
        this.tracerMs = 0;
        this.stepSeconds = 0;
        this.container = new PIXI.Container();
        this.container.eventMode = "none";
        this.warningGraphics = new PIXI.Graphics();
        this.container.addChild(this.warningGraphics);
        // Trails lie below everything else of a fight and share one picture, so the graphics card draws them in one go
        this.trailLayer = new PIXI.Container();
        this.container.addChild(this.trailLayer);
        // Short ground pressure rings lie above trails and beneath explosion smoke/fire sprites (GV151)
        this.ringGraphics = new PIXI.Graphics();
        this.ringGraphics.eventMode = "none";
        this.container.addChild(this.ringGraphics);
        this.trails = [];
        this.trailsUsed = 0;
        this.shotsOf = new WeakMap(); // how often each soldier has fired
        application.addToLayer(this.container, "effects");
    }

    /** Tighten or loosen visual effect caps without resetting live shots (P11). */
    setLimits({ maxEffects, maxPieces, maxPuffs } = {}) {
        if (Number.isFinite(maxEffects)) this.maxEffects = Math.max(1, maxEffects);
        if (Number.isFinite(maxPieces)) this.maxPieces = Math.max(0, maxPieces);
        if (Number.isFinite(maxPuffs)) this.maxPuffs = Math.max(0, maxPuffs);
    }

    matchesEntity() {
        return false;
    }

    // ---- what happened -------------------------------------------------------

    /** How far from its middle a unit or building holds its muzzle. */
    muzzleReach(attacker) {
        if (attacker.getComponent(BuildingComponent)) {
            const { halfW, halfH } = halfSize(attacker);
            return Math.min(halfW, halfH) * 0.7;
        }
        return (attacker.getComponent(MovementComponent)?.navWidth ?? 1) * this.tileSize * 0.4;
    }

    /** Px higher on the screen a thing, or else the ground at (x, y), is shown: flight and plateau height (M69). */
    liftAt(entity, x, y) {
        return entity ? liftOf(entity) : groundLiftAt(this.world?.tileMap, x, y);
    }

    shotFired({ type, weapon, attacker, target = null, x, y: groundY, targetX, targetY: targetGroundY }) {
        const y = groundY - this.liftAt(attacker, x, groundY);
        const targetY = targetGroundY - this.liftAt(target, targetX, targetGroundY);
        const angle = Math.atan2(targetY - y, targetX - x);
        const reach = this.muzzleReach(attacker);
        const from = { x: x + Math.cos(angle) * reach, y: y + Math.sin(angle) * reach };
        const flash = muzzlePicture(weapon, this.nextVersion());
        if (flash) {
            const { ms, burst, ...picture } = flash;
            this.add({ picture, burst, ...from, rotation: angle, ms, weapon });
        }
        this.blowDust(weapon, attacker, x + Math.cos(angle) * reach, groundY + Math.sin(angle) * reach);
        if (type !== PROJECTILES.INSTANT) return;
        const ms = Math.min(MAX_TRACER_MS, Math.max(0, Math.hypot(targetX - x, targetY - y) - reach) / TRACER_PX_PER_MS);
        this.tracerMs = ms;
        if (ms <= 0) return;
        const trail = this.hasTrail(attacker) ? trailOf(weapon) : null;
        const line = { ...from, toX: targetX, toY: targetY, rotation: angle, trail, minor: true };
        if (trail === TRAILS.beam) this.add({ ...line, picture: null, ms: BEAM_MS });
        else this.add({ ...line, picture: shotPicture(weapon), ms });
    }

    /** Every shot of a vehicle or building has a trail, and every third one of a soldier (C34). */
    hasTrail(attacker) {
        if (!isInfantryUnit(attacker)) return true;
        const before = this.shotsOf.get(attacker) ?? Math.abs(attacker.id ?? 0) % TRAIL_EVERY; // not all at once in a group
        this.shotsOf.set(attacker, (before + 1) % TRAIL_EVERY);
        return before === 0;
    }

    /** Current scene darkness in [0, 1] (0 day .. 1 night), compatible with M98 / DayNightSystem. */
    getDarknessValue() {
        if (typeof this.getDarkness === "function") {
            return Math.max(0, Math.min(1, Number(this.getDarkness()) || 0));
        }
        return Math.max(0, Math.min(1, Number(this.world?.dayNight?.lighting?.clock?.darkness) || 0));
    }

    /** Classify target material ("metal" | "earth" | "water" | "snow") for sparks/clods (GV151). */
    materialAt(x, y, { target = null, material = null, isWater = false } = {}) {
        return impactMaterial({
            material,
            target,
            tileMap: this.world?.tileMap,
            x,
            y,
            tileSize: this.tileSize,
            isWater,
            isInfantryTarget: target ? isInfantryUnit(target) : false
        });
    }

    /** A large gun blows up dust where it stands on dry ground. */
    blowDust(weapon, attacker, x, y) {
        if (this.reducedMotion || liftOf(attacker) > 0 || !this.isOnScreen(x, y)) return;
        const { tileMap } = this.world;
        if (tileMap?.getTerrain?.(Math.floor(x / this.tileSize), Math.floor(y / this.tileSize)) === TERRAIN.WATER) return;
        const dust = muzzleDust(weapon, this.nextVersion());
        if (!dust) return;
        const { ms, ...picture } = dust;
        const material = this.materialAt(x, y);
        this.add({ picture, x, y: y + 6 - this.liftAt(null, x, y), ms, minor: true, material });
    }

    /** An instant shot lands within the same call that fired it, so its hit waits for the streak that was just added. */
    shotLanded({ type, weapon, target = null, x, y: groundY, material = null }) {
        const y = groundY - this.liftAt(target, x, groundY);
        const { minor, clear, burst, ...picture } = impactPicture(weapon, this.nextVersion());
        const resolvedMaterial = this.materialAt(x, groundY, { target, material });
        const sparks = picture.fireball === false ? (resolvedMaterial === "metal" ? 2 : 1) : 0;
        this.add({
            picture,
            burst,
            x,
            y,
            delay: type === PROJECTILES.INSTANT ? this.tracerMs : 0,
            ms: clear,
            minor,
            material: resolvedMaterial,
            sparks
        });
    }

    buildingFell({ entity, x, y: groundY, explosionSize, footprintWidth, footprintHeight, material = null }) {
        const y = groundY - this.liftAt(entity, x, groundY);
        const resolvedMaterial = material || "metal";
        for (const blast of collapseBlasts(entity.id, explosionSize, footprintWidth, footprintHeight, this.tileSize)) {
            const { clear, burst, ...picture } = explosionPicture(blast.size, { kind: "fire", pick: this.nextVersion() });
            this.add({ picture, burst, x: x + blast.x, y: y + blast.y, delay: blast.delay, ms: clear, material: resolvedMaterial });
        }
    }

    /** Dust over a mine that digs through the rock on top of its ore (M54). */
    rockDug({ id, x, y: groundY }) {
        const y = groundY - this.liftAt(null, x, groundY);
        if (this.reducedMotion || !this.isOnScreen(x, y)) return;
        const { burst: _none, clear: _clear, ...dust } = explosionPicture("small", { kind: "ground", pick: this.nextVersion() });
        const side = this.count % 2 === 0 ? 1 : -1;
        this.add({
            picture: { ...dust, scale: dust.scale * 0.8, startFrame: SMOKE_START_FRAME, fireball: false },
            x: x + side * (8 + id % 7),
            y: y - 18,
            ms: 900,
            minor: true,
            material: this.materialAt(x, groundY)
        });
    }

    /** Visual burst or dust puff when a unit dies (C06, DS16). */
    unitDied({ entity, x, y: groundY, isInfantry = false, explosionSize = "medium", material = null }) {
        const y = groundY - this.liftAt(entity, x, groundY);
        if (isInfantry) {
            const { burst: _none, ...dust } = explosionPicture("small", { kind: "ground", pick: this.nextVersion() });
            this.add({
                picture: { ...dust, scale: dust.scale * 0.55, startFrame: SMOKE_START_FRAME, fireball: false },
                x,
                y,
                ms: 320,
                minor: true,
                material: this.materialAt(x, groundY, { material })
            });
            return;
        }
        const size = explosionSize || "medium";
        const resolvedMaterial = material || "metal";
        const { clear, burst, ...picture } = explosionPicture(size, { kind: "fire", pick: this.nextVersion() });
        this.add({ picture, burst, x, y, delay: 0, ms: clear, material: resolvedMaterial });
        if (size === "large") {
            const secondary = explosionPicture("medium", { kind: "fire", pick: this.nextVersion() });
            const { clear: secClear, burst: secBurst, ...secPicture } = secondary;
            const dx = ((entity?.id ?? 1) % 2 === 0 ? 10 : -10);
            this.add({ picture: secPicture, burst: secBurst, x: x + dx, y: y - 6, delay: 140, ms: secClear, material: resolvedMaterial });
        }
    }

    /** An aircraft has hit the ground (C27). Without fuel, or in water, it only throws up what it lands in. */
    crashed({ x, y, size = "medium", burns = true, material = null }) {
        const { clear, burst, ...picture } = explosionPicture(burns ? size : "medium", { kind: burns ? "fire" : "ground", pick: this.nextVersion() });
        const resolvedMaterial = this.materialAt(x, y, { material, isWater: !burns && this.world?.tileMap?.getTerrain?.(Math.floor(x / this.tileSize), Math.floor(y / this.tileSize)) === TERRAIN.WATER });
        this.add({ picture, burst: burns ? burst : undefined, x, y, ms: clear, material: resolvedMaterial });
    }

    /** Which version of a picture comes next. It is only for show, so it need not be the same on every computer. */
    nextVersion() {
        this.count = (this.count + 1) % 1e6;
        return Math.imul(this.count, 2654435761) >>> 8;
    }

    /** When there are too many, sparks and streaks go first, then the oldest. */
    add({ delay = 0, ...effect }) {
        if (this.effects.length >= this.maxEffects) {
            const spare = this.effects.findIndex(({ minor }) => minor);
            if (spare < 0 && effect.minor) return;
            this.effects.splice(Math.max(0, spare), 1);
        }
        this.effects.push({ ...effect, seed: this.nextVersion(), start: this.world.simTimeMs + delay });
    }

    // ---- drawing -------------------------------------------------------------

    isOnScreen(x, y) {
        if (!this.camera) return true;
        const { camera } = this;
        return x > camera.x - MARGIN && y > camera.y - MARGIN
            && x < camera.x + camera.screenWidth / camera.scale + MARGIN
            && y < camera.y + camera.screenHeight / camera.scale + MARGIN;
    }

    /** The next free sprite, with nothing left of what it showed before. */
    nextSprite(texture, x, y, rotation = 0) {
        let sprite = this.sprites[this.used];
        if (!sprite) {
            sprite = new PIXI.Sprite();
            this.sprites.push(this.container.addChild(sprite));
        }
        this.used++;
        sprite.visible = true;
        sprite.texture = texture;
        sprite.anchor.set(0.5);
        sprite.position.set(x, y);
        sprite.rotation = rotation;
        sprite.scale?.set?.(1, 1);
        sprite.skew?.set?.(0, 0);
        sprite.tint = 0xffffff;
        sprite.alpha = 1;
        sprite.blendMode = "normal";
        return sprite;
    }

    /** Put one picture on the screen. */
    draw({ id, animation, scale = 1, light = false }, frame, x, y, rotation = 0) {
        if (!this.isOnScreen(x, y)) return null;
        const texture = this.textures?.getFrameTexture(id, animation, frame, 0);
        if (!texture) return null; // the art is not loaded
        const sprite = this.nextSprite(texture, x, y, rotation);
        const { anchor = [0.5, 0.5] } = this.textures.getSpriteConfig(id) ?? {};
        sprite.anchor.set(...anchor);
        sprite.scale.set(scale);
        if (light) sprite.blendMode = "add";
        return sprite;
    }

    /** Soft warm firelight pool on nearby ground and units: weak by day, clear at night, capped for reduced motion (GV151). */
    drawGlow({ burst, x, y, weapon }, age, darkness = 0) {
        if (burst.light === false) return;
        const duration = burst.fire * 1.3;
        const left = 1 - age / duration;
        if (left <= 0) return;
        const radii = GLOW.radiiDay + (GLOW.radiiNight - GLOW.radiiDay) * darkness;
        const sprite = this.draw({ id: "fx-explosions", animation: "glow", scale: burst.radius * radii / GLOW.artRadius }, 0, x, y);
        if (!sprite) return;
        sprite.scale.y *= Math.SQRT1_2; // it lies on the ground
        const peak = explosionLightStrength({
            darkness,
            reducedMotion: this.reducedMotion,
            maxLightAlpha: this.maxLightAlpha,
            isMuzzle: Boolean(weapon)
        });
        // Early frame is warm pale gold, shifting smoothly to warm amber
        sprite.tint = (age < burst.fire * 0.28 && !this.reducedMotion) ? GLOW.coreTint : GLOW.tint;
        sprite.alpha = peak * left * left;
        sprite.blendMode = "add";
    }

    /** Pieces/sparks/clods/spray/snow that fly out by target material (GV151). */
    drawPieces({ burst, sparks = 0, ms, seed, x, y, material = "earth" }, age) {
        if (this.reducedMotion || !this.isOnScreen(x, y)) return;
        const count = burst ? burst.pieces : sparks;
        const radius = burst ? burst.radius : 10;
        const lifeMs = burst ? ms : Math.min(ms, 220);
        if (count <= 0) return;
        for (let i = 0; i < count && this.pieces < this.maxPieces; i++) {
            const piece = pieceAt(seed, i, age, { radius, clear: lifeMs });
            if (!piece) continue;
            this.pieces++;
            const style = pieceAppearance(material, piece, seed, i);
            const sprite = this.nextSprite(PIXI.Texture.WHITE, x + piece.x, y + piece.y, piece.rotation);
            sprite.width = style.width;
            sprite.height = style.height;
            sprite.tint = style.tint;
            sprite.alpha = style.alpha;
            sprite.blendMode = style.blendMode;
        }
    }

    /** Draw expanding thin ground pressure rings for active medium+ explosions (GV151, gone after 0.15 s). */
    drawPressureRings(now) {
        const g = this.ringGraphics;
        g.clear();
        for (const effect of this.effects) {
            if (!effect.burst || now < effect.start || !hasPressureRing(effect.burst)) continue;
            if (!this.isOnScreen(effect.x, effect.y)) continue;
            const ring = pressureRingAt(now - effect.start, effect.burst, { reducedMotion: this.reducedMotion });
            if (!ring) continue;
            const color = IMPACT_MATERIALS[effect.material]?.ringColor ?? IMPACT_MATERIALS.earth.ringColor;
            g.ellipse(effect.x, effect.y, ring.radius, ring.radius * Math.SQRT1_2)
                .stroke({ color, width: ring.width, alpha: ring.alpha });
        }
    }

    nextTrailSprite(x, y, rotation, length, width, tint, alpha) {
        let sprite = this.trails[this.trailsUsed];
        if (!sprite) {
            this.streak ??= makeStreak();
            sprite = new PIXI.Sprite(this.streak);
            sprite.anchor.set(1, 0.5);
            this.trails.push(this.trailLayer.addChild(sprite));
        }
        this.trailsUsed++;
        sprite.visible = true;
        sprite.position.set(x, y);
        sprite.rotation = rotation;
        sprite.scale.set(length / (sprite.texture.width || 1), width / (sprite.texture.height || 1));
        sprite.tint = tint;
        sprite.alpha = alpha;
    }

    /**
     * The trail behind a shot whose head is at (x, y) and which has flown `flown` px: a dark edge, the coloured tail
     * and a hot head. It never reaches back past the muzzle, and never gets too small to see on the screen (C34).
     */
    drawTrail({ long, wide, minLong, minWide, tint, hot }, x, y, rotation, flown, alpha = 1) {
        if (!this.isOnScreen(x, y)) return;
        const unit = 1 / (this.camera?.scale || 1);
        const length = Math.min(flown, Math.max(long, minLong * unit));
        if (!(length > 0)) return;
        const width = Math.max(wide, minWide * unit);
        this.nextTrailSprite(x, y, rotation, length, width + TRAIL_EDGE.px * unit, TRAIL_EDGE.tint, TRAIL_EDGE.alpha * alpha);
        this.nextTrailSprite(x, y, rotation, length, width, tint, alpha);
        this.nextTrailSprite(x, y, rotation, long === Infinity ? length : length * 0.45, width * 0.7, hot, alpha);
    }

    framesOf({ id, animation }) {
        return this.textures?.getSpriteConfig(id)?.animations[animation]?.frames[0].length ?? 1;
    }

    render(interpolation = 0) {
        if (this.destroyed) return;
        const stepMs = 1000 * this.stepSeconds;
        // Between two steps the last one is still being shown, as RenderingSystem does for units
        const now = this.world.simTimeMs + (interpolation - 1) * stepMs;
        const wind = this.getWind?.() ?? null;
        const vx = wind?.vx ?? 0;
        const vy = wind?.vy ?? 0;
        const darkness = this.getDarknessValue();
        this.used = 0;
        this.trailsUsed = 0;
        this.pieces = 0;
        const running = (effect) => now < effect.start + effect.ms;
        this.effects = this.effects.filter(running);
        this.puffs = this.puffs.filter(running);
        for (const { picture, x, y, start, ms, rotation } of this.puffs) {
            const count = this.framesOf(picture);
            const ageSec = Math.max(0, now - start) / 1000;
            const puff = now >= start && this.draw(
                picture,
                Math.min(count - 1, Math.floor((now - start) / ms * count)),
                x + vx * ageSec * 22,
                y + vy * ageSec * 15,
                rotation
            );
            if (puff) puff.alpha = 0.65; // they lie over each other
        }
        // While the next step is worked out between pictures, shots may be one step ahead (P12)
        const behind = this.world.hasTakenStep?.(this.projectiles) ? 2 : 1;
        this.drawShots(now, (interpolation - behind) * this.stepSeconds);
        for (const effect of this.effects) {
            const { picture, x, y, start, ms } = effect;
            if (now < start) continue;
            const part = (now - start) / ms;
            if (effect.toX !== undefined) {
                const [dx, dy] = [effect.toX - x, effect.toY - y];
                const way = Math.hypot(dx, dy);
                if (!picture) {
                    this.drawTrail(effect.trail, effect.toX, effect.toY, effect.rotation, way, 1 - part * part);
                    continue;
                }
                if (effect.trail) this.drawTrail(effect.trail, x + dx * part, y + dy * part, effect.rotation, way * part);
                this.draw(picture, picture.frame, x + dx * part, y + dy * part, effect.rotation);
                continue;
            }
            if (effect.burst) this.drawGlow(effect, now - start, darkness);
            const count = this.framesOf(picture);
            // The first frame of an explosion is a white flash, which reduced motion leaves out;
            // dust-only impacts (rifle hits, muzzle dust, infantry deaths) skip straight to smoke frames (GV151).
            const baseFirst = Number.isInteger(picture.startFrame) ? Math.min(count - 1, Math.max(0, picture.startFrame)) : 0;
            const first = Math.max(baseFirst, this.reducedMotion && picture.id === "fx-explosions" ? 1 : 0);
            const span = Math.max(1, count - first);
            const drifts = picture.id === "fx-explosions" || picture.id === "fx-muzzle-flash";
            const ageSec = drifts ? Math.max(0, now - start) / 1000 : 0;
            const sprite = this.draw(
                picture,
                Math.min(count - 1, first + Math.floor(part * span)),
                x + vx * ageSec * 16,
                y + vy * ageSec * 11,
                effect.rotation
            );
            if (sprite && picture.fireball === false) {
                const mat = IMPACT_MATERIALS[effect.material] ?? IMPACT_MATERIALS.earth;
                sprite.tint = mat.puffTint;
                sprite.alpha = mat.puffAlpha;
            }
            if (sprite && effect.weapon) sprite.scale.set(picture.scale * flashGrowth(effect.weapon, this.camera?.scale ?? 1));
            if (sprite && drifts) {
                sprite.skew?.set?.(-vx * 0.25 * part, 0);
            }
            if (effect.burst || effect.sparks > 0) this.drawPieces(effect, now - start);
        }
        for (let i = this.used; i < this.sprites.length; i++) this.sprites[i].visible = false;
        for (let i = this.trailsUsed; i < this.trails.length; i++) this.trails[i].visible = false;
        this.drawPressureRings(now);
        this.drawShellWarnings(now);
        this.drawGenevaFieldOverlays(now);
        this.drawMedicalOverlays(now);
    }

    /** Pale-blue UN Doctor care links, and the reach of a picked Field Hospital (AB20; no protected emblems). */
    drawMedicalOverlays(now) {
        const entities = this.world?.entities;
        if (!entities) return;
        const g = this.warningGraphics;
        const pulse = this.reducedMotion ? 1 : 0.76 + 0.24 * Math.sin(now / 170);
        for (const entity of entities) {
            if (!entity?.active || entity.destroyed) continue;
            const pos = entity.getComponent?.(TransformComponent);
            if (!pos || !this.isOnScreen(pos.x, pos.y)) continue;
            const unit = entity.getComponent?.(UnitComponent);
            if (isUnDoctorEntity(entity) && this.isShown(entity)) {
                if (this.isSelected(entity)) {
                    g.circle(pos.x, pos.y, this.tileSize * 0.42).stroke({ color: 0x7dd3fc, width: 1.8, alpha: 0.85 * pulse });
                }
                if (unit?.treatingTargetId != null) {
                    const patient = this.world?.getEntityById?.(unit.treatingTargetId);
                    const pPos = patient?.getComponent?.(TransformComponent);
                    if (pPos && this.isShown(patient)) {
                        g.moveTo(pos.x, pos.y).lineTo(pPos.x, pPos.y).stroke({ color: 0x7dd3fc, width: 2, alpha: 0.85 * pulse });
                        g.circle(pPos.x, pPos.y, this.tileSize * 0.38).stroke({ color: 0xf8fafc, width: 1.5, alpha: 0.8 * pulse });
                    }
                }
            }
            if (this.isSelected(entity) && isFieldHospitalEntity(entity) && this.isShown(entity)) {
                const b = entity.getComponent(BuildingComponent);
                const radius = Math.max((b?.footprintWidth || 3 * this.tileSize) * 0.5, (b?.footprintHeight || 2 * this.tileSize) * 0.5) + this.tileSize * 2.2;
                g.circle(pos.x, pos.y, radius).stroke({ color: 0x7dd3fc, width: 1.6, alpha: 0.34 * pulse });
                g.circle(pos.x, pos.y, radius * 0.92).stroke({ color: 0xf8fafc, width: 1.1, alpha: 0.25 * pulse });
            }
        }
    }

    /** Cyan silent-battery ring and Computing Truck link aura (AB19). */
    drawGenevaFieldOverlays(now) {
        const entities = this.world?.entities;
        if (!entities) return;
        const g = this.warningGraphics;
        const pulse = this.reducedMotion ? 1 : 0.78 + 0.22 * Math.sin(now / 180);
        const ctRadiusPx = resolveComputingTruckRules(this.world).radiusTiles * this.tileSize;
        for (const entity of entities) {
            if (!entity?.active || entity.destroyed) continue;
            const pos = entity.getComponent?.(TransformComponent);
            if (!pos || !this.isOnScreen(pos.x, pos.y)) continue;
            if (this.isSelected(entity) && isRunningSilentBattery(entity) && this.isShown(entity)) {
                g.circle(pos.x, pos.y, this.tileSize * 0.72).stroke({ color: 0x38bdf8, width: 2.2, alpha: 0.85 * pulse });
            }
            if (isComputingTruckEntity(entity) && this.isShown(entity)) {
                g.circle(pos.x, pos.y, ctRadiusPx).stroke({ color: 0x67e8f9, width: 1.5, alpha: 0.32 * pulse });
                g.circle(pos.x, pos.y, this.tileSize * 0.85).stroke({ color: 0x67e8f9, width: 2, alpha: 0.7 * pulse });
            }
        }
    }

    /** Incoming warning reticle for whistling stratospheric siege shells (AB12). */
    drawShellWarnings(now) {
        const g = this.warningGraphics;
        g.clear();
        const pulse = this.reducedMotion ? 1 : 0.72 + 0.28 * Math.sin(now / 90);
        for (const shot of this.projectiles.getActiveProjectiles()) {
            if (!shot.whistleWarned || !this.isOnScreen(shot.targetX, shot.targetY)) continue;
            const radiusPx = Math.max(this.tileSize * 1.25, (shot.weapon?.splash?.radius ?? 2.5) * this.tileSize);
            const rem = shot.speedPx > 0 ? Math.max(0, shot.totalDistance - shot.traveled) / shot.speedPx : 0;
            const lead = Math.max(0.2, shot.weapon?.whistleLeadSeconds ?? 1.35);
            const tighten = 1 + Math.min(1, rem / lead) * 0.35;
            const x = shot.targetX;
            const y = shot.targetY;
            g.circle(x, y, radiusPx * tighten).stroke({ color: 0xf59e0b, width: 2.5, alpha: 0.75 * pulse });
            g.circle(x, y, radiusPx * 0.45).stroke({ color: 0xef4444, width: 2, alpha: 0.9 * pulse });
            const arm = Math.max(14, radiusPx * 0.25);
            g.moveTo(x - arm, y).lineTo(x + arm, y).stroke({ color: 0xef4444, width: 2, alpha: 0.85 * pulse });
            g.moveTo(x, y - arm).lineTo(x, y + arm).stroke({ color: 0xef4444, width: 2, alpha: 0.85 * pulse });
        }
    }

    /** Shells, bombs and rockets in the air. `lag` is how many seconds the picture is behind the engine. */
    drawShots(now, lag) {
        for (const shot of this.projectiles.getActiveProjectiles()) {
            const flown = Math.hypot(shot.x - shot.startX, shot.y - shot.startY) + shot.speedPx * lag;
            if (flown < this.tileSize * 0.4) continue; // still in the barrel
            const picture = shotPicture(shot.weapon);
            const frame = picture.frame ?? Math.floor(Math.max(0, now) / 80) % this.framesOf(picture);
            const x = shot.x + shot.vx * lag;
            const y = shot.y + shot.vy * lag;
            let { rotation } = shot;
            const { arc = 1 } = picture;
            const trail = trailOf(shot.weapon);
            const behind = flown - this.tileSize * 0.3;
            const [high, rise] = shotLift(shot, lag);
            if (high > 0) {
                if (shot.z > 0) this.drawShadow(x, y);
                rotation = Math.atan2(shot.vy - rise, shot.vx);
                if (trail) this.drawTrail(trail, x, y - high, rotation, behind);
                this.draw(picture, frame, x, y - high, rotation);
                continue;
            }
            if (shot.z > 0) {
                this.drawShadow(x, y);
                // It points up on the way up and down on the way down
                const climb = 4 * shot.peakHeight * arc * (1 - 2 * shot.traveled / shot.totalDistance) * shot.speedPx / shot.totalDistance;
                rotation = Math.atan2(shot.vy - climb, shot.vx);
            }
            if (trail) this.drawTrail(trail, x, y - shot.z * arc, rotation, behind);
            this.draw(picture, frame, x, y - shot.z * arc, rotation);
        }
    }

    drawShadow(x, y) {
        const shadow = this.draw(SHADOW, 0, x, y);
        if (shadow) Object.assign(shadow, { tint: 0x000000, alpha: 0.45 });
    }

    /** Rockets leave a puff of smoke every few px of their way. */
    update(deltaTime) {
        this.stepSeconds = deltaTime;
        for (const shot of this.projectiles.getActiveProjectiles()) {
            const { weapon, traveled, speedPx, x, rotation } = shot;
            const [high, rise] = shotLift(shot);
            const y = shot.y - high;
            const climb = speedPx > 0 ? rise / speedPx : 0; // px up for each px of its way
            if (!shotPicture(weapon).smokes || !this.isOnScreen(x, y)) continue;
            const before = Math.max(0, traveled - speedPx * deltaTime);
            for (let at = Math.ceil((before + 1) / PUFF_PX) * PUFF_PX; at <= traveled; at += PUFF_PX) {
                if (this.puffs.length >= this.maxPuffs) this.puffs.shift();
                const back = traveled - at + PUFF_PX; // behind the flame
                const pick = this.nextVersion();
                this.puffs.push({
                    picture: puffPicture(pick), x: x - Math.cos(rotation) * back, y: y - (Math.sin(rotation) - climb) * back, rotation: pick % 6,
                    start: this.world.simTimeMs - back / speedPx * 1000, ms: PUFF_MS
                });
            }
        }
    }

    shiftPosition({ x = 0, y = 0 }) {
        for (const effect of [...this.effects, ...this.puffs]) {
            effect.x += x;
            effect.y += y;
            if (effect.toX !== undefined) {
                effect.toX += x;
                effect.toY += y;
            }
        }
    }

    destroy() {
        super.destroy();
        this.effects.length = 0;
        this.puffs.length = 0;
        this.sprites.length = 0;
        this.trails.length = 0;
        if (this.streak && this.streak !== PIXI.Texture.WHITE) this.streak.destroy(true);
        this.ringGraphics.destroy();
        this.warningGraphics.destroy();
        this.container.destroy({ children: true });
    }
}
