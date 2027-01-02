import { System } from "../ecs/System.js";
import { placeOfFlock, seesBirdsAt } from "../game/treeBirds.js";
import { tileRandom } from "./terrainVariety.js";

/** Part of a flock that is drawn on each graphics level, one bird at least. */
const SHARE = { "very-low": 0.3, low: 0.5 };
const FLAPS_PER_SECOND = 12;
const BURST_MS = 700;
/**
 * Pictures of the birds: pigeons, pale enough to stand out over dark trees, with a small dark one
 * here and there, crows in winter, and the big one that now and then sits alone.
 */
const PIGEON = "n-bird-pigeon";
const SMALL = "n-bird-small";
const CROW = "n-bird-crow";
const SIZE = { small: 0.75, pigeon: 0.85, crow: 0.7, big: 1 };

/** Draws the flocks that fly up from trees (M34), each with its shadow on the ground. */
export class TreeBirdsLook extends System {
    constructor(world, { match, application, textures, tileSize, biome, sight, getQuality = () => "high", onFlock = () => {} }) {
        super(world);
        Object.assign(this, { match, application, textures, tileSize, biome, sight, getQuality, onFlock });
        this.flocks = new Map(); // flock id -> { birds: [{ sprite, shadow }], burst, seen }
    }

    matchesEntity() { return false; }

    render() {
        const { flocks } = this.match.treeBirds ?? {};
        if (!flocks || this.destroyed) return;
        for (const id of this.flocks.keys()) {
            if (!flocks.some((f) => f.id === id)) this.drop(id);
        }
        if (flocks.length === 0) return;
        const { wholeMap, viewerSides, grid } = this.sight();
        const now = this.world.simTimeMs;
        for (const flock of flocks) {
            const at = placeOfFlock(flock, now);
            const isSeen = wholeMap || (grid && seesBirdsAt(grid, viewerSides, at.x, at.y));
            const look = this.flocks.get(flock.id) ?? (isSeen ? this.make(flock, now) : null);
            if (look) this.place(look, flock, at, now, Boolean(isSeen));
        }
    }

    make(flock, now) {
        const isCrow = flock.big || this.biome === "winter";
        const add = (id, name, layer, size) => {
            const sprite = this.textures?.createAnimatedSprite?.(id, name);
            if (!sprite) return null;
            sprite.setSmooth();
            sprite.scale.set(size);
            this.application.addToLayer(sprite, layer);
            return sprite;
        };
        const count = Math.max(1, Math.round(flock.count * (SHARE[this.getQuality()] ?? 1)));
        const look = { birds: [], burst: null };
        for (let i = 0; i < count; i++) {
            const isSmall = !isCrow && i % 3 === 2;
            const scale = flock.big ? SIZE.big : isCrow ? SIZE.crow : isSmall ? SIZE.small : SIZE.pigeon;
            const sprite = add(isCrow ? CROW : isSmall ? SMALL : PIGEON, "takeoff", "effects", scale);
            const shadow = add("n-bird-shadow", flock.big ? "medium" : "small", "units", scale);
            if (sprite) look.birds.push({ sprite, shadow });
        }
        if (now - flock.from < BURST_MS) {
            look.burst = add("n-bird-burst", "burst", "effects", 1);
            this.onFlock({ x: (flock.x + 0.5) * this.tileSize, y: (flock.y + 0.5) * this.tileSize });
        }
        this.flocks.set(flock.id, look);
        return look;
    }

    place({ birds, burst }, flock, at, now, isSeen) {
        const { tileSize } = this;
        const since = now - flock.from;
        birds.forEach(({ sprite, shadow }, i) => {
            sprite.visible = isSeen;
            if (shadow) shadow.visible = isSeen;
            if (!isSeen) return;
            const random = (n) => tileRandom(i, flock.id, 400 + n);
            // Each bird keeps its own place in the flock and sways a little around it
            const sway = (since / 1000) * (1.5 + random(0)) + random(1) * 6;
            const x = (at.x + ((random(2) - 0.5) * 2.4 + Math.cos(sway) * 0.25) * at.spread) * tileSize;
            const y = (at.y + ((random(3) - 0.5) * 1.8 + Math.sin(sway) * 0.2) * at.spread) * tileSize;
            const lift = at.lift * (0.75 + random(4) * 0.5) * tileSize;
            const left = flock.until - now;
            const name = since < 400 ? "takeoff" : left < 500 ? "land" : Math.sin(sway * 1.3) > 0.75 ? "glide" : "flap";
            const frames = sprite.frameCount(name);
            if (frames > 0) sprite.showFrame(name, Math.floor((since / 1000) * FLAPS_PER_SECOND + random(5) * frames) % frames);
            const heading = at.heading + (random(6) - 0.5) * 0.5;
            sprite.setHeading(heading);
            sprite.position.set(x, y - lift);
            sprite.zIndex = y;
            sprite.alpha = Math.min(1, left / 300);
            if (!shadow) return;
            shadow.setHeading(heading);
            shadow.position.set(x + lift * 0.45, y + lift * 0.2);
            shadow.zIndex = y;
            shadow.alpha = sprite.alpha * 0.6;
        });
        if (!burst) return;
        burst.visible = isSeen && since < BURST_MS;
        const frames = burst.frameCount("burst");
        if (burst.visible && frames > 0) burst.showFrame("burst", Math.min(frames - 1, Math.floor((since / BURST_MS) * frames)));
        burst.position.set((flock.x + 0.5) * tileSize, (flock.y - 0.2) * tileSize);
    }

    drop(id) {
        const { birds, burst } = this.flocks.get(id);
        for (const sprite of [burst, ...birds.flatMap((bird) => [bird.sprite, bird.shadow])]) sprite?.destroy({ children: true });
        this.flocks.delete(id);
    }

    destroy() {
        for (const id of [...this.flocks.keys()]) this.drop(id);
        super.destroy();
    }
}
