/**
 * Shows what HerdSystem runs: seamless neighbor-connected wheat fields that
 * ripen and sway in the wind, contoured fenced pastures with swung-open gates,
 * watering troughs, hay racks, gatepost storm lanterns, and animals that walk,
 * run, graze, look around, and fall when hunted (EC14 / RA12 / RA13).
 *
 * Integrates DayNightSystem smoothly across soil beds, crops, stook shadows,
 * pastures, fences, troughs, gate lanterns, and fallen animals.
 * Read-only visual layer: never alters simulation state.
 */

import * as PIXI from "pixi.js";
import { HealthComponent, SpriteComponent, TransformComponent } from "../ecs/Component.js";
import { AnimalComponent } from "../ecs/ResourceComponents.js";
import { System } from "../ecs/System.js";
import { entityTintAt, lerpColor } from "../game/dayNight.js";
import { SPECIES } from "../game/livestock.js";
import { AtlasSprite } from "./AtlasSprite.js";
import { ANIMAL_FALL_MS, advanceAnimalMotion, animalFallAnimation, animalMotionPicture, startAnimalMotion } from "./animalMotion.js";
import {
    FIELD_PALETTES,
    WHEAT_DISPLAY_SCALE,
    WHEAT_VARIANTS,
    computeFieldTileMask,
    createWheatCanopyTextures,
    farmGroundTintAt,
    farmPropTintAt,
    farmSunShadowAlpha,
    gateLanternAlpha,
    pickPastureProps
} from "./farmFieldArt.js";

/** Under the lines and rubble on the ground (-1 and -0.5). */
const FIELD_Z = -2;
/** Wheat frames: 0 to 4 grow, 5 is just cut. */
const CUT = 5;
const CUT_SHARE = 0.12;
/** Fallen hunted animals lie briefly then fade out cleanly. */
const LIE_MS = 7000;
const FADE_MS = 2000;
const MAX_FALLEN = 60;
const FALLEN_Z = -0.4;
const HEADLAND_INSET = 4.5;

function createLanternGlowTexture(PIXI) {
    if (typeof document === "undefined" || !PIXI?.CanvasSource || !PIXI?.Texture) return null;
    const canvas = document.createElement("canvas");
    canvas.width = 64;
    canvas.height = 64;
    let ctx = null;
    try {
        ctx = canvas.getContext("2d");
    } catch {
        ctx = null;
    }
    if (!ctx || typeof ctx.createRadialGradient !== "function") return null;
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0, "rgba(255, 226, 158, 0.95)");
    g.addColorStop(0.45, "rgba(255, 184, 90, 0.45)");
    g.addColorStop(1, "rgba(255, 160, 60, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    const source = new PIXI.CanvasSource({ resource: canvas, scaleMode: "linear" });
    return new PIXI.Texture({ source });
}

export class FarmLookSystem extends System {
    constructor(world, {
        application,
        textures,
        herds,
        tileMap,
        biome,
        dayNight = null,
        getWind = null,
        reducedMotion = false
    }) {
        super(world);
        this.requiredComponents = [AnimalComponent, SpriteComponent];
        this.priority = 9.5; // before RenderingSystem
        const palette = FIELD_PALETTES[biome] ?? FIELD_PALETTES.temperate;
        Object.assign(this, {
            application,
            textures,
            herds,
            tileMap,
            biome: biome || "temperate",
            palette,
            dayNight,
            getWind,
            reducedMotion
        });
        this.fields = new Map(); // farm id -> field bundle
        this.motions = new Map(); // entity -> { sprite, motion, scaleY }
        this.fallen = []; // { sprite, start, x, y }
        this.stepMs = 0;
        this.wheatArt = createWheatCanopyTextures(PIXI);
        this.lanternTex = createLanternGlowTexture(PIXI);
        this.lastLightSig = "";
    }

    update(deltaTime) {
        this.stepMs = deltaTime * 1000;
    }

    onEntityRemoved(entity) {
        const entry = this.motions.get(entity);
        this.motions.delete(entity);
        if (entry && entity.getComponent(HealthComponent)?.isDead) this.fall(entry);
    }

    lightSignature() {
        const dn = this.dayNight ?? this.world?.dayNight ?? null;
        const clock = dn?.lighting?.clock;
        if (!clock) return "day";
        const sunQ = Math.round(clock.sunlight * 32);
        const moonQ = Math.round((clock.clearMoon ?? 0) * 10);
        const srcLen = dn.lighting?.sources?.length ?? 0;
        return `${sunQ}:${moonQ}:${srcLen}`;
    }

    currentClock() {
        return (this.dayNight ?? this.world?.dayNight)?.lighting?.clock ?? null;
    }

    tileLightAt(tile) {
        const dn = this.dayNight ?? this.world?.dayNight ?? null;
        if (!dn?.getTileLight) return 1;
        const w = this.tileMap.width;
        return dn.getTileLight(tile % w, Math.floor(tile / w));
    }

    render(interpolation = 1) {
        super.render(interpolation);
        if (this.destroyed) return;
        const now = (this.world?.simTimeMs ?? 0) + (interpolation - 1) * this.stepMs;
        const clock = this.currentClock();
        const sig = this.lightSignature();
        const lightChanged = sig !== this.lastLightSig;
        this.lastLightSig = sig;

        for (const entity of this.entities) this.showAnimal(entity, interpolation, now);
        this.showFallen(now, clock);
        for (const id of [...this.fields.keys()]) if (!this.herds.farms.has(id)) this.clear(id);
        for (const [id, laid] of this.herds.farms) {
            const rebuilt = this.showFields(id, laid);
            if (rebuilt || lightChanged) this.applyFieldLighting(this.fields.get(id), clock);
            this.animateWheat(this.fields.get(id), now, clock);
        }
    }

    showAnimal(entity, interpolation, now) {
        const spriteComponent = entity.getComponent(SpriteComponent);
        const { sprite } = spriteComponent;
        const animal = entity.getComponent(AnimalComponent);
        if (sprite instanceof AtlasSprite && sprite.spriteDef.facings > 1) {
            const transform = entity.getComponent(TransformComponent);
            const { x, y } = transform.getInterpolated(interpolation);
            const scaleY = Math.abs(transform.scaleY || 1);
            let entry = this.motions.get(entity);
            if (entry?.sprite !== sprite) {
                sprite.setSmooth();
                entry = {
                    sprite,
                    scaleY,
                    motion: startAnimalMotion({ x, y, heading: transform.rotation, now, seed: animal.seed || entity.id })
                };
                this.motions.set(entity, entry);
            }
            entry.scaleY = scaleY;
            const stridePx = (SPECIES[animal.species]?.stridePx ?? 18) * Math.max(0.55, scaleY);
            advanceAnimalMotion(entry.motion, {
                x, y, now,
                course: transform.rotation,
                moving: animal.path.length > 0,
                fleeing: Boolean(animal.fleeing),
                stridePx
            });
            const { animation, frame } = animalMotionPicture(entry.motion, (name) => sprite.frameCount(name));
            sprite.showFrame(animation, frame);
            spriteComponent.heading = entry.motion.heading;
            return;
        }
        const animation = `${animal.species}-${animal.path.length > 0 ? "walk" : "graze"}`;
        if (sprite?.setAnimation && sprite.animation !== animation) sprite.setAnimation(animation);
    }

    fall({ motion, sprite, scaleY }) {
        const anim = animalFallAnimation((name) => sprite.frameCount(name));
        if (!anim) return;
        const body = new AtlasSprite(sprite.spriteDef, sprite.frameTextures, { animation: anim, teamColor: sprite.teamColor });
        body.setSmooth();
        body.setHeading(motion.heading);
        body.showFrame(anim, 0);
        body.position.set(motion.x, motion.y);
        const artScale = sprite.displayScale ?? 1;
        body.scale.set(scaleY * artScale, scaleY * artScale);
        body.zIndex = FALLEN_Z;
        body.eventMode = "none";
        this.application.addToLayer(body, "buildings");
        this.fallen.push({ sprite: body, start: motion.now, x: motion.x, y: motion.y, anim });
        if (this.fallen.length > MAX_FALLEN) this.fallen.shift().sprite.destroy({ children: true });
    }

    showFallen(now, clock = null) {
        const dn = this.dayNight ?? this.world?.dayNight ?? null;
        const tSize = this.tileMap?.tileSize || 48;
        this.fallen = this.fallen.filter(({ sprite, start, x, y, anim = "death" }) => {
            const age = now - start;
            if (age >= LIE_MS + FADE_MS) {
                sprite.destroy({ children: true });
                return false;
            }
            const count = sprite.frameCount(anim);
            sprite.showFrame(anim, Math.min(count - 1, Math.floor((Math.max(0, age) / ANIMAL_FALL_MS) * count)));
            sprite.alpha = Math.min(1, (LIE_MS + FADE_MS - age) / FADE_MS);
            if (clock && clock.sunlight < 1 && !dn?.isGroundLit) {
                const tileLight = dn?.getTileLight ? dn.getTileLight(Math.floor(x / tSize), Math.floor(y / tSize)) : clock.ambientLight;
                sprite.tint = entityTintAt(clock, tileLight);
            } else {
                sprite.tint = 0xffffff;
            }
            return true;
        });
    }

    /** The map grew on its north or west side (LM02). */
    shiftPosition({ x = 0, y = 0 }) {
        for (const { motion } of this.motions.values()) {
            motion.x += x;
            motion.y += y;
        }
        for (const item of this.fallen) {
            item.x += x;
            item.y += y;
            item.sprite.position.set(item.x, item.y);
        }
    }

    clear(id) {
        this.fields.get(id)?.container.destroy({ children: true });
        this.fields.delete(id);
    }

    showFields(id, { farm, wheat, pen }) {
        const tier = farm.tier || 1;
        const key = JSON.stringify([this.tileMap.width, tier, wheat, pen]);
        let rebuilt = false;
        if (this.fields.get(id)?.key !== key) {
            this.clear(id);
            this.fields.set(id, this.drawFields(key, wheat, pen, tier, farm));
            rebuilt = true;
        }
        const field = this.fields.get(id);
        const frame = farm.ripe < CUT_SHARE ? CUT : Math.min(CUT - 1, Math.floor(((farm.ripe - CUT_SHARE) / (1 - CUT_SHARE)) * CUT));
        if (frame === field.frame) return rebuilt;
        field.frame = frame;
        for (const item of field.wheat) {
            if (this.wheatArt) {
                item.sprite.texture = this.wheatArt.stages[frame][item.variant];
                if (item.shadow) {
                    item.shadow.visible = frame === CUT;
                    if (frame === CUT) item.shadow.texture = this.wheatArt.stookShadows[item.variant];
                }
            } else {
                const texture = this.textures?.getFrameTexture("farm-resources", "wheat", frame);
                if (texture) item.sprite.texture = texture;
            }
        }
        return rebuilt;
    }

    drawFields(key, tiles, pen, tier = 1, farm = null) {
        const container = new PIXI.Container();
        container.eventMode = "none";
        container.zIndex = FIELD_Z;

        const soilLayer = tiles.length > 0 ? this.drawWheatBed(tiles) : null;
        if (soilLayer) {
            container.addChild(soilLayer.ground);
            container.addChild(soilLayer.furrowSun);
        }

        const penLayer = pen ? this.drawPen(pen, tier) : null;
        if (penLayer) container.addChild(penLayer.root);

        const { tileSize, width } = this.tileMap;
        const tileSet = new Set(tiles);
        const farmCenter = farm?.state
            ? {
                x: farm.state.tileX + (farm.state.footprintWidth || 3) / 2,
                y: farm.state.tileY + (farm.state.footprintHeight || 3) / 2
            }
            : null;
        const wheat = tiles.map((tile) => {
            const tx = tile % width;
            const ty = Math.floor(tile / width);
            const variant = Math.abs(tx * 7 + ty * 13) % WHEAT_VARIANTS;
            const m = computeFieldTileMask(tileSet, width, tile);
            // Pull exposed outer-edge tiles slightly inward so wheat meets headland soil organically
            const offX = (m.w ? 0 : 1.5) - (m.e ? 0 : 1.5);
            const offY = (m.n ? 0 : 1.5) - (m.s ? 0 : 1.5);
            const cx = (tx + 0.5) * tileSize + offX;
            const cy = (ty + 0.5) * tileSize + offY;
            const scaleX = WHEAT_DISPLAY_SCALE * (m.w && m.e ? 1.02 : 0.94);
            const scaleY = WHEAT_DISPLAY_SCALE * (m.n && m.s ? 1.02 : 0.94);

            let shadow = null;
            if (this.wheatArt) {
                shadow = container.addChild(new PIXI.Sprite());
                shadow.anchor.set(0.5, 0.5);
                shadow.position.set(cx, cy);
                shadow.scale.set(scaleX, scaleY);
                shadow.visible = false;
            }

            const sprite = container.addChild(new PIXI.Sprite());
            if (this.wheatArt) {
                sprite.anchor.set(0.5, 0.5);
                sprite.position.set(cx, cy);
                sprite.scale.set(scaleX, scaleY);
            } else {
                sprite.anchor.set(0.5, 0.57);
                sprite.position.set(cx, cy);
                sprite.scale.set(1.16, 1.5);
            }
            return { tile, tx, ty, variant, sprite, shadow };
        });

        this.application.addToLayer(container, "buildings");
        return { key, container, wheat, soilLayer, penLayer, tiles, pen, farmCenter, frame: null };
    }

    /** Continuous neighbor-merged ploughed soil bed with outer headland verges and furrow highlights. */
    drawWheatBed(tiles) {
        const { tileSize: t, width } = this.tileMap;
        const set = new Set(tiles);
        const p = this.palette;
        const ground = new PIXI.Graphics();
        const furrowSun = new PIXI.Graphics();

        // Outer soft headland verge around exposed edges only
        for (const tile of tiles) {
            const tx = tile % width;
            const ty = Math.floor(tile / width);
            const m = computeFieldTileMask(set, width, tile);
            const x0 = tx * t + (m.w ? 0 : 1.5);
            const y0 = ty * t + (m.n ? 0 : 1.5);
            const x1 = (tx + 1) * t - (m.e ? 0 : 1.5);
            const y1 = (ty + 1) * t - (m.s ? 0 : 1.5);
            if (!m.n || !m.s || !m.w || !m.e) {
                ground.roundRect(x0, y0, x1 - x0, y1 - y0, 6);
            } else {
                ground.rect(x0, y0, x1 - x0, y1 - y0);
            }
        }
        ground.fill({ color: p.verge, alpha: 0.72 });

        // Continuous ploughed soil interior (zero seam on shared interior edges)
        for (const tile of tiles) {
            const tx = tile % width;
            const ty = Math.floor(tile / width);
            const m = computeFieldTileMask(set, width, tile);
            const x0 = tx * t + (m.w ? -0.5 : HEADLAND_INSET);
            const y0 = ty * t + (m.n ? -0.5 : HEADLAND_INSET);
            const x1 = (tx + 1) * t - (m.e ? -0.5 : HEADLAND_INSET);
            const y1 = (ty + 1) * t - (m.s ? -0.5 : HEADLAND_INSET);
            const r = (!m.n && !m.w) || (!m.n && !m.e) || (!m.s && !m.w) || (!m.s && !m.e) ? 5 : 0;
            if (r > 0) ground.roundRect(x0, y0, x1 - x0, y1 - y0, r);
            else ground.rect(x0, y0, x1 - x0, y1 - y0);
        }
        ground.fill(p.soil);

        // Desert irrigation rill border between verge and soil
        if (p.rillColor) {
            for (const tile of tiles) {
                const tx = tile % width;
                const ty = Math.floor(tile / width);
                const m = computeFieldTileMask(set, width, tile);
                const x0 = tx * t + (m.w ? 0 : HEADLAND_INSET);
                const y0 = ty * t + (m.n ? 0 : HEADLAND_INSET);
                const x1 = (tx + 1) * t - (m.e ? 0 : HEADLAND_INSET);
                const y1 = (ty + 1) * t - (m.s ? 0 : HEADLAND_INSET);
                if (!m.s) ground.moveTo(x0, y1).lineTo(x1, y1);
                if (!m.e) ground.moveTo(x1, y0).lineTo(x1, y1);
            }
            ground.stroke({ width: 1.8, color: p.rillColor, alpha: 0.72 });
        }

        // Continuous ridge-and-furrow troughs & sunlit crests
        for (const tile of tiles) {
            const tx = tile % width;
            const ty = Math.floor(tile / width);
            const m = computeFieldTileMask(set, width, tile);
            const x0 = tx * t + (m.w ? 0 : HEADLAND_INSET + 2);
            const x1 = (tx + 1) * t - (m.e ? 0 : HEADLAND_INSET + 2);
            const yMin = ty * t + (m.n ? 0 : HEADLAND_INSET + 2);
            const yMax = (ty + 1) * t - (m.s ? 0 : HEADLAND_INSET + 2);
            for (let row = 0; row < 6; row++) {
                const ry = ty * t + 4 + row * 8;
                if (ry < yMin || ry > yMax) continue;
                ground.moveTo(x0, ry).lineTo(x1, ry);
                furrowSun.moveTo(x0, ry - 2).lineTo(x1, ry - 2);
            }
        }
        ground.stroke({ width: 2.0, color: p.furrowDark, alpha: 0.78 });
        furrowSun.stroke({ width: 1.4, color: p.furrowSun, alpha: 0.48 });

        return { ground, furrowSun };
    }

    /** Contoured pasture meadow, worn aprons, watering trough, hay rack, 3D split-rail fence, open gate & lantern. */
    drawPen({ tiles, gate }, tier = 2) {
        const { tileSize: t, width } = this.tileMap;
        const p = this.palette;
        const inside = new Set(tiles);
        const root = new PIXI.Container();
        const bed = new PIXI.Graphics();
        const shadows = new PIXI.Graphics();
        const props = new PIXI.Graphics();
        const water = new PIXI.Graphics();
        const fences = new PIXI.Graphics();
        const postsG = new PIXI.Graphics();

        // Outer soft turf edge merging neighbor tiles
        for (const tile of tiles) {
            const tx = tile % width;
            const ty = Math.floor(tile / width);
            const m = computeFieldTileMask(inside, width, tile);
            const x0 = tx * t + (m.w ? -0.5 : 1);
            const y0 = ty * t + (m.n ? -0.5 : 1);
            const x1 = (tx + 1) * t - (m.e ? -0.5 : 1);
            const y1 = (ty + 1) * t - (m.s ? -0.5 : 1);
            const r = (!m.n && !m.w) || (!m.n && !m.e) || (!m.s && !m.w) || (!m.s && !m.e) ? 6 : 0;
            if (r > 0) bed.roundRect(x0, y0, x1 - x0, y1 - y0, r);
            else bed.rect(x0, y0, x1 - x0, y1 - y0);
        }
        bed.fill(p.pastureEdge);

        // Inner lush meadow turf
        for (const tile of tiles) {
            const tx = tile % width;
            const ty = Math.floor(tile / width);
            const m = computeFieldTileMask(inside, width, tile);
            const x0 = tx * t + (m.w ? -0.5 : 3);
            const y0 = ty * t + (m.n ? -0.5 : 3);
            const x1 = (tx + 1) * t - (m.e ? -0.5 : 3);
            const y1 = (ty + 1) * t - (m.s ? -0.5 : 3);
            bed.rect(x0, y0, x1 - x0, y1 - y0);
        }
        bed.fill(p.pastureBase);

        // Deterministic grass tufts and subtle clover flecks
        for (const tile of tiles) {
            const x = (tile % width) * t;
            const y = Math.floor(tile / width) * t;
            for (let i = 0; i < 5; i++) {
                const tx = x + 6 + (tile * 13 + i * 19) % (t - 12);
                const ty = y + 8 + (tile * 7 + i * 23) % (t - 12);
                bed.moveTo(tx - 2, ty - 4).lineTo(tx, ty).lineTo(tx + 2.2, ty - 3.5);
            }
        }
        bed.stroke({ width: 1.4, color: p.pastureTuft, alpha: 0.72 });

        // Worn earth apron at gate & deterministic watering trough / hay rack / Tier 3 feed bunk
        const picked = pickPastureProps(tiles, gate, width);
        const drawApron = (tile, rx = 18, ry = 13) => {
            if (tile === null || tile === undefined) return;
            const cx = (tile % width + 0.5) * t;
            const cy = (Math.floor(tile / width) + 0.55) * t;
            bed.ellipse(cx, cy, rx, ry).fill({ color: p.wornDirt, alpha: 0.65 });
            bed.ellipse(cx, cy, rx * 0.62, ry * 0.58).fill({ color: p.wornCore, alpha: 0.45 });
        };
        if (gate?.inside !== undefined) drawApron(gate.inside, 16, 12);
        drawApron(picked.trough, 19, 13);
        drawApron(picked.hay, 17, 12);
        drawApron(picked.bunk, 19, 12);

        // Watering trough (bevelled timber + stone brackets + live water sheet)
        if (picked.trough !== null) {
            const cx = (picked.trough % width + 0.5) * t;
            const cy = (Math.floor(picked.trough / width) + 0.5) * t;
            shadows.ellipse(cx + 4, cy + 5, 16, 8).fill({ color: 0x101214, alpha: 0.34 });
            props.roundRect(cx - 14, cy - 6, 28, 12, 2).fill(p.fencePost);
            props.roundRect(cx - 14, cy - 7, 28, 4, 1).fill(p.fenceRailHi);
            props.rect(cx - 11, cy - 6, 2, 12).rect(cx + 9, cy - 6, 2, 12).fill(0x3a3e42);
            water.rect(cx - 11, cy - 4, 22, 6).fill(0xffffff);
        }

        // Hay fodder rack (timber A-frame stuffed with golden hay)
        const drawHayRack = (tile, wide = false) => {
            if (tile === null) return;
            const cx = (tile % width + 0.5) * t;
            const cy = (Math.floor(tile / width) + 0.5) * t;
            const hw = wide ? 15 : 11;
            shadows.ellipse(cx + 4, cy + 5, hw + 3, 7).fill({ color: 0x101214, alpha: 0.30 });
            props.rect(cx - hw, cy - 4, hw * 2, 9).fill(p.fenceRailLow);
            props.roundRect(cx - hw + 1, cy - 6, hw * 2 - 2, 8, 2).fill(p.hayBase);
            props.rect(cx - hw + 2, cy - 6, hw * 2 - 4, 3).fill(p.hayHi);
            for (let sx = -hw + 4; sx <= hw - 4; sx += 5) {
                props.moveTo(cx + sx, cy - 6).lineTo(cx + sx - 1.5, cy + 4);
            }
            props.stroke({ width: 1.3, color: p.fencePostTop });
        };
        drawHayRack(picked.hay, false);
        drawHayRack(picked.bunk, true);

        // 3D split-rail timber fence perimeter (2 rails Tier 2, 3 rails Tier 3)
        const posts = new Map();
        const rails = [];
        let gateSeg = null;
        for (const tile of tiles) {
            const [tx, ty] = [tile % width, Math.floor(tile / width)];
            for (const [dx, dy, x1, y1, x2, y2] of [
                [0, -1, 0, 0, 1, 0],
                [0, 1, 0, 1, 1, 1],
                [-1, 0, 0, 0, 0, 1],
                [1, 0, 1, 0, 1, 1]
            ]) {
                const next = tile + dx + dy * width;
                if (inside.has(next)) continue;
                const [a, b] = [{ x: (tx + x1) * t, y: (ty + y1) * t }, { x: (tx + x2) * t, y: (ty + y2) * t }];
                for (const { x, y } of [a, b]) {
                    const key = `${x},${y}`;
                    const post = posts.get(key) ?? { x, y, runs: new Set() };
                    post.runs.add(dx === 0 ? "ew" : "ns");
                    posts.set(key, post);
                }
                if (gate?.inside === tile && gate.outside === next) gateSeg = [a, b];
                else rails.push([a, b]);
            }
        }

        const railHeights = tier >= 3 ? [-13, -8.5, -4] : [-10.5, -5];

        // Fence sun shadow cast SE onto turf
        for (const [a, b] of rails) {
            shadows.moveTo(a.x + 2.5, a.y + 1).lineTo(b.x + 2.5, b.y + 1);
        }
        shadows.stroke({ width: 3.4, color: 0x101214, alpha: 0.28 });

        // 3-tone split-rail timber bars (dark underside, weathered mid-tone, sunlit top bevel)
        for (const [dy, w, color] of [
            [1.0, 2.2, p.fenceRailLow],
            [0.0, 2.4, p.fenceRailMid],
            [-0.9, 1.0, p.fenceRailHi]
        ]) {
            for (const [a, b] of rails) {
                for (const h of railHeights) fences.moveTo(a.x, a.y + h + dy).lineTo(b.x, b.y + h + dy);
            }
            fences.stroke({ width: w, color });
        }

        // Swung-open timber gate leaf at the open side
        if (gateSeg) {
            const [ga, gb] = gateSeg;
            const len = Math.hypot(gb.x - ga.x, gb.y - ga.y) * 0.72;
            const baseAng = Math.atan2(gb.y - ga.y, gb.x - ga.x) - 1.15;
            const gx = ga.x + Math.cos(baseAng) * len;
            const gy = ga.y + Math.sin(baseAng) * len;
            for (const h of railHeights) {
                fences.moveTo(ga.x, ga.y + h).lineTo(gx, gy + h);
            }
            fences.stroke({ width: 2.2, color: p.fenceRailMid });
            fences.moveTo(ga.x, ga.y + railHeights[0]).lineTo(gx, gy + railHeights[railHeights.length - 1]);
            fences.stroke({ width: 1.5, color: p.fenceRailLow });
        }

        // Bevel-capped timber posts sorted back-to-front. Where the fence turns a corner and beside the gate they are stout
        const postH = tier >= 3 ? 17 : 14;
        const isGatePost = ({ x, y }) => Boolean(gateSeg?.some((end) => end.x === x && end.y === y));
        for (const post of [...posts.values()].sort((a, b) => a.y - b.y)) {
            const { x, y } = post;
            shadows.moveTo(x, y).lineTo(x + 6, y + 3);
            if (post.runs.size > 1 || isGatePost(post)) {
                postsG.rect(x - 4, y - postH - 3, 8, postH + 5).fill(p.fencePost);
                postsG.rect(x - 4.5, y - postH - 4, 9, 3).fill(p.fencePostTop);
                postsG.rect(x + 1.8, y - postH - 1, 2.2, postH + 3).fill(p.fenceRailLow);
                continue;
            }
            postsG.rect(x - 2.6, y - postH, 5.2, postH + 2).fill(p.fencePost);
            postsG.rect(x - 2.6, y - postH, 5.2, 2.2).fill(p.fencePostTop);
            postsG.rect(x + 1.1, y - postH + 2.2, 1.5, postH - 0.2).fill(p.fenceRailLow);
        }
        shadows.stroke({ width: 2.2, color: 0x101214, alpha: 0.26 });

        // Gatepost storm lantern (kindles automatically at dusk/night)
        let lanternBulb = null;
        let lanternGlow = null;
        const lanternAnchor = gateSeg ? gateSeg[0] : (posts.values().next().value ?? null);
        if (lanternAnchor) {
            const lx = lanternAnchor.x;
            const ly = lanternAnchor.y - postH - 8;
            postsG.rect(lx - 1.5, ly + 1, 3, 5).fill(0x282b2e);
            postsG.roundRect(lx - 2.8, ly - 3, 5.6, 5.2, 1.2).fill(0x3a3530);
            lanternBulb = new PIXI.Graphics();
            lanternBulb.circle(lx, ly - 0.5, 2.2).fill(0xffd982);
            lanternBulb.alpha = 0;

            if (this.lanternTex) {
                lanternGlow = new PIXI.Sprite(this.lanternTex);
                lanternGlow.anchor.set(0.5, 0.5);
                lanternGlow.position.set(lx, ly + 6);
                lanternGlow.scale.set(2.1, 1.6);
                lanternGlow.blendMode = "add";
                lanternGlow.alpha = 0;
            }
        }

        root.addChild(bed, shadows, props, water, fences, postsG);
        if (lanternGlow) root.addChild(lanternGlow);
        if (lanternBulb) root.addChild(lanternBulb);

        return {
            root,
            bed,
            shadows,
            props,
            water,
            fences,
            postsG,
            lanternBulb,
            lanternGlow,
            avgTile: tiles[Math.floor(tiles.length / 2)] ?? tiles[0]
        };
    }

    /** Apply current day/dusk/night shading with realistic radial falloff from homestead & gate lantern. */
    applyFieldLighting(field, clock) {
        if (!field) return;
        const p = this.palette;
        const shadowAlpha = farmSunShadowAlpha(clock);
        const lanternOn = gateLanternAlpha(clock);
        // Where the night is laid over the ground, fields lie under it and need no dark of their own (M98)
        const own = (this.dayNight ?? this.world?.dayNight)?.isGroundLit ? null : clock;
        const w = this.tileMap.width;
        const proximityOf = (tx, ty) => {
            let best = 0;
            if (field.farmCenter) {
                const d = Math.hypot(tx + 0.5 - field.farmCenter.x, ty + 0.5 - field.farmCenter.y);
                if (d < 3.8) best = Math.max(best, Math.pow(1 - d / 3.8, 1.45));
            }
            if (field.pen?.gate?.inside !== undefined) {
                const gt = field.pen.gate.inside;
                const gx = gt % w + 0.5;
                const gy = Math.floor(gt / w) + 0.8;
                const d = Math.hypot(tx + 0.5 - gx, ty + 0.5 - gy);
                if (d < 2.2) best = Math.max(best, Math.pow(1 - d / 2.2, 1.5) * 0.72);
            }
            return best;
        };

        if (field.soilLayer) {
            const soilLight = field.tiles.length > 0
                ? field.tiles.reduce((sum, t) => sum + this.tileLightAt(t), 0) / field.tiles.length
                : 1;
            field.soilLayer.ground.tint = farmGroundTintAt(own, soilLight, 0.16);
            field.soilLayer.furrowSun.alpha = shadowAlpha;
        }

        for (const item of field.wheat) {
            const tl = this.tileLightAt(item.tile);
            const prox = proximityOf(item.tx, item.ty);
            item.sprite.tint = farmPropTintAt(own, tl, prox);
            if (item.shadow) item.shadow.alpha = shadowAlpha;
        }

        if (field.penLayer) {
            const pl = field.penLayer;
            const tl = this.tileLightAt(pl.avgTile);
            const px = pl.avgTile % w;
            const py = Math.floor(pl.avgTile / w);
            const prox = Math.max(proximityOf(px, py), 0.25);
            const groundTint = farmGroundTintAt(own, tl, prox * 0.7);
            const propTint = farmPropTintAt(own, tl, prox * 0.85);
            pl.bed.tint = groundTint;
            pl.props.tint = propTint;
            pl.fences.tint = propTint;
            pl.postsG.tint = propTint;
            pl.shadows.alpha = shadowAlpha;
            const waterNightMix = own ? 1 - own.sunlight : 0;
            const waterCol = lerpColor(p.waterDay, p.waterNight, waterNightMix);
            pl.water.tint = lerpColor(waterCol, 0xffe4bd, lanternOn * 0.25);
            if (pl.lanternBulb) pl.lanternBulb.alpha = lanternOn;
            if (pl.lanternGlow) pl.lanternGlow.alpha = lanternOn * 0.62;
        }
    }

    /** Gentle travelling wind-wave skew across growing wheat rows (calmer at night). */
    animateWheat(field, now, clock) {
        if (!field || !this.wheatArt) return;
        const growing = field.frame !== null && field.frame >= 1 && field.frame <= 4;
        if (!growing || this.reducedMotion) {
            for (const item of field.wheat) {
                if (item.sprite.skew.x !== 0) item.sprite.skew.set(0, 0);
            }
            return;
        }
        const wind = this.getWind?.() ?? null;
        const strength = wind ? 0.45 + (wind.strengthIndex ?? 1) * 0.35 : 0.7;
        const nightCalm = clock ? 0.55 + 0.45 * clock.sunlight : 1;
        const amp = 0.022 * field.frame * strength * nightCalm;
        const speed = 0.0014 * (0.7 + strength * 0.5);
        for (const item of field.wheat) {
            const wave = Math.sin(now * speed + item.tx * 0.75 + item.ty * 0.42);
            item.sprite.skew.set(wave * amp, 0);
        }
    }

    destroy() {
        for (const { sprite } of this.fallen) sprite.destroy({ children: true });
        this.fallen.length = 0;
        this.motions.clear();
        for (const id of [...this.fields.keys()]) this.clear(id);
        this.wheatArt?.destroy?.();
        this.wheatArt = null;
        if (this.lanternTex) {
            this.lanternTex.source?.destroy?.();
            this.lanternTex.destroy?.(false);
            this.lanternTex = null;
        }
        super.destroy();
    }
}
