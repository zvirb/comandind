/**
 * Read-only runtime animal & ambient-bird observer (AU24, AU16, AU23).
 *
 * Strictly obeys:
 * - Fog of war: never plays a sound for an animal or tile the player cannot see.
 * - Combat quiet: gunfire & explosions silence calm calls and ambient birds for 30 s.
 * - Flocks: loud shots near visible woodland trigger a wing-burst flush.
 * - Social herds: visible animals call, nearby same-species neighbours answer,
 *   fleeing triggers fright, and grazers/walkers emit quiet foley.
 * - Never mutates simulation state.
 */

import { TransformComponent } from "../ecs/Component.js";
import { AnimalComponent } from "../ecs/ResourceComponents.js";
import { GROW_SECONDS } from "../game/livestock.js";
import { TERRAIN } from "../map/TileMap.js";
import { isShotQuieted, pickBiomeBird } from "./animalSoundCatalog.js";

const CALL_GAP_MS = [4200, 8800];
const FOLEY_GAP_MS = [6500, 12500];
const BIRD_GAP_DAY_MS = [5500, 11500];
const BIRD_GAP_DAWN_MS = [3200, 6200];
const BIRD_GAP_NIGHT_MS = [10000, 18000];
const ANSWER_DELAY_MS = [750, 1650];
const ANSWER_REACH_TILES = 8;
const FLOCK_COOLDOWN_MS = 25_000;
const FLOCK_REACH_TILES = 8;

const randRange = (random, [a, b]) => a + (b - a) * random();

function isWaterTerrain(t) {
    return t === TERRAIN.WATER;
}

function isTreeTerrain(t) {
    return t === TERRAIN.TREES;
}

export class AnimalSoundscape {
    constructor({
        audio,
        world,
        tileMap = null,
        biome = "temperate",
        isVisible = () => true,
        getClock = () => null,
        getZoom = () => 1,
        random = Math.random
    }) {
        Object.assign(this, { audio, world, tileMap, biome, isVisible, getClock, getZoom, random });
        this.wasFleeing = new WeakSet();
        this.lastCombatAt = -Infinity;
        this.lastFlockAt = -Infinity;
        this.flocksAreShown = false; // then `flockRose` tells of each, and shots alone wake none (M34)
        this.pendingAnswers = []; // { dueMs, species, entityId, at, young }
        const startNow = audio?.now?.() ?? 0;
        this.nextCallAt = startNow + randRange(random, CALL_GAP_MS) * 0.5;
        this.nextFoleyAt = startNow + randRange(random, FOLEY_GAP_MS) * 0.6;
        this.nextBirdAt = startNow + randRange(random, BIRD_GAP_DAY_MS) * 0.5;
    }

    tileOf(at) {
        const tileSize = this.tileMap?.tileSize || 48;
        return [Math.floor(at.x / tileSize), Math.floor(at.y / tileSize)];
    }

    canSeeWorld(at) {
        if (!at) return false;
        const [tx, ty] = this.tileOf(at);
        return Boolean(this.isVisible(tx, ty));
    }

    /** Called by `MatchSounds` when a shot or explosion occurs near the player view. */
    notifyCombat(at, now = this.audio?.now?.() ?? 0) {
        this.lastCombatAt = now;
        this.pendingAnswers = [];

        if (this.flocksAreShown || !at || !this.tileMap || !this.audio?.playAnimal) return;
        if ((now - this.lastFlockAt) < FLOCK_COOLDOWN_MS) return;

        const tileSize = this.tileMap.tileSize || 48;
        const cx = Math.floor(at.x / tileSize);
        const cy = Math.floor(at.y / tileSize);
        // Look for visible trees within FLOCK_REACH_TILES without revealing fogged woods.
        for (let dy = -FLOCK_REACH_TILES; dy <= FLOCK_REACH_TILES; dy += 2) {
            for (let dx = -FLOCK_REACH_TILES; dx <= FLOCK_REACH_TILES; dx += 2) {
                const tx = cx + dx;
                const ty = cy + dy;
                if (!this.tileMap.inBounds?.(tx, ty)) continue;
                if (!this.isVisible(tx, ty)) continue;
                const t = this.tileMap.getTerrain?.(tx, ty);
                if (isTreeTerrain(t)) {
                    const spot = { x: (tx + 0.5) * tileSize, y: (ty + 0.5) * tileSize };
                    if (this.audio.playAnimal("bird-flock", "burst", { at: spot, zoom: this.getZoom(), priority: 2 })) {
                        this.lastFlockAt = now;
                    }
                    return;
                }
            }
        }
    }

    /** A flock that the player sees rises from its tree. */
    flockRose(at) {
        this.audio?.playAnimal?.("bird-flock", "burst", { at, zoom: this.getZoom(), priority: 2 });
    }

    /** Public fog-safe hook for future wildlife/sea/town events (M34/M35/M47/M49/TW12). */
    playAnimalEvent(speciesOrSpriteId, event, at, { entityId = 0, young = false, priority = 2, volume = 1 } = {}) {
        if (!this.audio?.playAnimal || !this.canSeeWorld(at)) return false;
        return this.audio.playAnimal(speciesOrSpriteId, event, {
            at,
            zoom: this.getZoom(),
            entityId,
            young,
            priority,
            volume
        });
    }

    /** Called from `MatchSounds.update` (~150 ms cadence). */
    update(paused = false) {
        if (paused || !this.audio?.playAnimal) return;
        const view = this.audio.view?.();
        if (!view || !(view.width > 0) || !(view.height > 0)) return;
        const now = this.audio.now?.() ?? 0;
        const quieted = isShotQuieted(now, this.lastCombatAt);
        const zoom = this.getZoom();

        // 1. Scan visible animals inside camera view
        const visibleAnimals = [];
        const walking = [];
        for (const entity of this.world?.entities || []) {
            if (!entity?.active) continue;
            const animal = entity.getComponent(AnimalComponent);
            const at = animal ? entity.getComponent(TransformComponent) : null;
            if (!animal || !at) continue;
            if (at.x < view.x || at.y < view.y || at.x > view.x + view.width || at.y > view.y + view.height) continue;
            if (!this.canSeeWorld(at)) continue;

            const fleeing = Boolean(animal.fleeing);
            const was = this.wasFleeing.has(entity);
            if (fleeing && !was) {
                this.wasFleeing.add(entity);
                this.audio.playAnimal(animal.species, "fright", {
                    at: { x: at.x, y: at.y },
                    zoom,
                    entityId: entity.id,
                    young: (animal.age ?? GROW_SECONDS) < GROW_SECONDS,
                    priority: 2
                });
            } else if (!fleeing && was) {
                this.wasFleeing.delete(entity);
            }

            visibleAnimals.push({ entity, animal, at: { x: at.x, y: at.y } });
            if (Array.isArray(animal.path) && animal.path.length > 0) {
                walking.push({ entity, animal, at: { x: at.x, y: at.y } });
            }
        }

        // 2. Drain scheduled social answers (cancelled if combat started or animal went into fog)
        if (!quieted && this.pendingAnswers.length > 0) {
            const remaining = [];
            for (const ans of this.pendingAnswers) {
                if (now < ans.dueMs) {
                    remaining.push(ans);
                    continue;
                }
                if (this.canSeeWorld(ans.at)) {
                    this.audio.playAnimal(ans.species, "answer", {
                        at: ans.at,
                        zoom,
                        entityId: ans.entityId,
                        young: ans.young,
                        priority: 1,
                        volume: 0.85
                    });
                }
            }
            this.pendingAnswers = remaining;
        }

        if (quieted) return;

        // 3. Calm vocal call + optional neighbour answer
        if (visibleAnimals.length > 0 && now >= this.nextCallAt) {
            const pick = visibleAnimals[Math.floor(Math.min(0.999999, Math.max(0, this.random())) * visibleAnimals.length)];
            const young = (pick.animal.age ?? GROW_SECONDS) < GROW_SECONDS;
            const played = this.audio.playAnimal(pick.animal.species, "call", {
                at: pick.at,
                zoom,
                entityId: pick.entity.id,
                young,
                priority: 1
            });
            if (played) {
                const reachPx = ANSWER_REACH_TILES * (this.tileMap?.tileSize || 48);
                const answerer = visibleAnimals.find((other) => (
                    other.entity.id !== pick.entity.id
                    && other.animal.species === pick.animal.species
                    && Math.hypot(other.at.x - pick.at.x, other.at.y - pick.at.y) <= reachPx
                ));
                if (answerer) {
                    this.pendingAnswers.push({
                        dueMs: now + randRange(this.random, ANSWER_DELAY_MS),
                        species: answerer.animal.species,
                        entityId: answerer.entity.id,
                        at: answerer.at,
                        young: (answerer.animal.age ?? GROW_SECONDS) < GROW_SECONDS
                    });
                }
            }
            this.nextCallAt = now + randRange(this.random, CALL_GAP_MS);
        }

        // 4. Low-priority grazing / herd walking foley
        if (visibleAnimals.length > 0 && now >= this.nextFoleyAt) {
            if (walking.length >= 2) {
                const w = walking[Math.floor(Math.min(0.999999, Math.max(0, this.random())) * walking.length)];
                this.audio.playAnimal(w.animal.species, "walk", {
                    at: w.at, zoom, entityId: w.entity.id, priority: 0, volume: 0.7
                });
            } else {
                const g = visibleAnimals[Math.floor(Math.min(0.999999, Math.max(0, this.random())) * visibleAnimals.length)];
                this.audio.playAnimal(g.animal.species, "graze", {
                    at: g.at, zoom, entityId: g.entity.id, priority: 0, volume: 0.65
                });
            }
            this.nextFoleyAt = now + randRange(this.random, FOLEY_GAP_MS);
        }

        // 5. Climate- & hour-matched ambient birds (strictly from visible tiles only)
        if (now >= this.nextBirdAt) {
            const phase = this.getClock?.()?.phase ?? "day";
            const sample = this.sampleVisibleEnvironment(view);
            if (sample) {
                const bird = pickBiomeBird(this.biome, phase, {
                    nearWater: sample.nearWater,
                    nearForest: sample.nearForest,
                    random: this.random
                });
                if (bird) {
                    this.audio.playAnimal(bird, "call", {
                        at: sample.spot,
                        zoom,
                        entityId: sample.tileSeed,
                        priority: 0,
                        volume: phase === "dawn" ? 0.9 : 0.72
                    });
                }
            }
            const gap = phase === "dawn" ? BIRD_GAP_DAWN_MS : (phase === "night" ? BIRD_GAP_NIGHT_MS : BIRD_GAP_DAY_MS);
            this.nextBirdAt = now + randRange(this.random, gap);
        }
    }

    sampleVisibleEnvironment(view) {
        if (!this.tileMap) {
            const center = { x: view.x + view.width / 2, y: view.y + view.height / 2 };
            return this.canSeeWorld(center) ? { spot: center, nearWater: false, nearForest: false, tileSeed: 1 } : null;
        }
        const tileSize = this.tileMap.tileSize || 48;
        const visible = [];
        let nearWater = false;
        let nearForest = false;
        for (let gy = 0; gy < 4; gy++) {
            for (let gx = 0; gx < 5; gx++) {
                const wx = view.x + ((gx + 0.5) / 5) * view.width;
                const wy = view.y + ((gy + 0.5) / 4) * view.height;
                const tx = Math.floor(wx / tileSize);
                const ty = Math.floor(wy / tileSize);
                if (!this.tileMap.inBounds?.(tx, ty)) continue;
                if (!this.isVisible(tx, ty)) continue;
                const t = this.tileMap.getTerrain?.(tx, ty);
                if (isWaterTerrain(t)) nearWater = true;
                if (isTreeTerrain(t)) nearForest = true;
                visible.push({ spot: { x: wx, y: wy }, tileSeed: tx * 73856093 ^ ty * 19349663 });
            }
        }
        if (visible.length === 0) return null;
        const pick = visible[Math.floor(Math.min(0.999999, Math.max(0, this.random())) * visible.length)];
        return { spot: pick.spot, tileSeed: pick.tileSeed, nearWater, nearForest };
    }
}
