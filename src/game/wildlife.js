import { createRngFn, deriveSeed } from "../core/seededRandom.js";
import { TERRAIN, WATER_DEPTH } from "../map/TileMap.js";
import { hasSea } from "../data/matchArt.js";

// Each entry names an existing animated sheet, its habitat and its behaviour.
const regions = {
    temperate: [
        ["bird-crow", "wood", "bird"], ["bird-small", "open", "bird"], ["bird-owl", "wood", "bird"],
        ["beast-eagle", "rock", "shy"],
        ["beast-wolf", "wood", "hunter"], ["beast-lynx", "rock", "hunter"],
        ["beast-brown-bear", "wood", "hunter"], ["beast-adder", "rock", "shy"]
    ],
    desert: [
        ["bird-crow", "open", "bird"], ["bird-small", "wood", "bird"],
        ["beast-scorpion", "rock", "shy"], ["beast-cobra", "open", "shy"],
        ["beast-hyena", "open", "hunter"], ["beast-leopard", "rock", "hunter"],
        ["beast-crocodile", "bank", "hunter"]
    ],
    winter: [
        ["arctic-snowy-owl", "wood", "bird"], ["arctic-gull", "bank", "bird"],
        ["arctic-fox-white", "open", "shy"], ["arctic-hare-white", "wood", "shy"],
        ["beast-white-wolf", "open", "hunter"], ["beast-wolverine", "rock", "hunter"],
        ["arctic-auk", "coast", "bird"], ["arctic-ringed-seal", "coast", "shy"],
        ["beast-polar-bear", "coast", "hunter"], ["beast-walrus", "coast", "shy"]
    ],
    wetland: [
        ["jungle-parrot", "wood", "bird"], ["jungle-heron", "bank", "bird"],
        ["jungle-kingfisher", "bank", "bird"], ["jungle-monkey-macaque", "wood", "shy"],
        ["beast-elephant", "open", "shy"], ["beast-hippo", "bank", "shy"],
        ["jungle-turtles-log", "bank", "basking"], ["jungle-sloth", "wood", "shy"],
        ["beast-giant-snake", "bank", "hunter"], ["beast-tiger", "wood", "hunter"], ["beast-black-panther", "wood", "hunter"],
        ["beast-alligator", "bank", "hunter"], ["beast-crocodile", "bank", "hunter"]
    ],
    australia: [
        ["aus-kookaburra", "wood", "bird"], ["bird-small", "open", "bird"],
        ["beast-cassowary", "wood", "shy"], ["beast-brown-snake", "rock", "shy"],
        ["beast-dingo", "open", "hunter"], ["beast-crocodile", "bank", "hunter"]
    ]
};
const ocean = [
    ["bird-gull", "coast", "bird"], ["sea-seal", "coast", "shy"],
    ["sea-dolphin", "channel", "swimmer"], ["sea-shark", "deep", "swimmer"],
    ["sea-killer-whale", "deep", "swimmer"]
];
const polar = [["arctic-beluga", "channel", "swimmer"], ["arctic-narwhal", "deep", "swimmer"]];
const aliases = { arctic: "winter", jungle: "wetland", "western-australia": "australia" };
const offsets = [[1,0], [0,1], [-1,0], [0,-1]];
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const bearing = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
export const WILDLIFE_STEP = 0.25;

function habitatAt(map, x, y) {
    const t = map.getTerrain(x, y);
    if (t === TERRAIN.WATER) {
        const depth = map.getWaterDepth(x, y);
        return depth === WATER_DEPTH.DEEP ? "deep" : depth === WATER_DEPTH.MIDDLE ? "channel" : null;
    }
    const h = typeof map.getHeight === "function" ? map.getHeight(x, y) : 0;
    if (h < 0) return null;
    if (typeof map.getBuildingAt === "function" && map.getBuildingAt(x, y) !== 0) return null;
    if (![TERRAIN.GROUND, TERRAIN.EARTH, TERRAIN.TREES, TERRAIN.SHORE].includes(t)
        || !map.isPassable(x, y, "infantry")) return null;
    const around = offsets.map(([dx, dy]) => map.getTerrain(x + dx, y + dy));
    if (t === TERRAIN.SHORE || around.includes(TERRAIN.WATER)) return "bank";
    if (around.includes(TERRAIN.CLIFF)) return "rock";
    if (t === TERRAIN.TREES || around.includes(TERRAIN.TREES)) return "wood";
    return "open";
}

/** State is in tiles, stored on match and copied by save/checkpoint serialization. */
export function populateWildlife(map, { biome, seed, starts = [], predators = "normal" }) {
    const region = aliases[biome] ?? biome;
    const random = createRngFn(deriveSeed(seed, "wildlife"));
    const sea = hasSea({ tiles: map.terrain, width: map.width });
    const roster = [...(regions[region] ?? regions.temperate)];
    if (sea) roster.push(...ocean, ...(region === "winter" ? polar : []));
    const animals = [];
    const protectedStarts = starts.map(({ x, y }) => ({ x, y }));
    const occupied = new Set();
    const sites = { bank: [], rock: [], wood: [], open: [], deep: [], channel: [] };
    const sample = (x, y) => {
        const habitat = habitatAt(map, x, y);
        if (habitat) sites[habitat].push({ x: x + 0.5, y: y + 0.5 });
    };
    // Bounded sampling even on 768-tile sea maps. Look for perches near the opening view too.
    for (let i = 0; i < Math.min(8000, map.width * map.height); i++) {
        sample(Math.floor(random() * map.width), Math.floor(random() * map.height));
    }
    function place(entry, site) {
        const [name, habitat, kind] = entry;
        const key = Math.floor(site.y / 3) * map.width + Math.floor(site.x / 3);
        if (occupied.has(key) || (kind === "hunter" && protectedStarts.some((s) => distance(site, s) < 18))) return false;
        occupied.add(key);
        animals.push({ ...site, home: { ...site }, prevX: site.x, prevY: site.y,
            sprite: "n-" + name, kind, habitat, heading: random() * 2 * Math.PI,
            action: "idle", wait: 1 + random() * 5, scared: 0, cooldown: 0, lift: 0, prevLift: 0 });
        return true;
    }
    for (const start of protectedStarts) {
        for (let i = 0; i < 32; i++) {
            const x = Math.floor(start.x + random() * 14 - 7);
            const y = Math.floor(start.y + random() * 10 - 5);
            const site = { x: x + 0.5, y: y + 0.5 };
            if (distance(start, site) < 4 || !["open", "wood"].includes(habitatAt(map, x, y))) continue;
            if (place(roster[0], site)) break;
        }
    }
    const rounds = Math.min(9, Math.max(1, Math.ceil(map.width * map.height / 14000)));
    for (let i = 0; i < rounds; i++) {
        for (const entry of roster) {
            const [, habitat, kind] = entry;
            if (kind === "hunter" && (predators === "off" || (predators === "few" && random() > 0.34))) continue;
            if (habitat === "coast" && !sea) continue;
            const pool = sites[habitat === "coast" ? "bank" : habitat];
            for (let attempt = 0; pool.length && attempt < 24; attempt++) {
                if (place(entry, pool[Math.floor(random() * pool.length)])) break;
            }
        }
    }
    return { animals, starts: protectedStarts, elapsed: 0, tick: 0, seed: deriveSeed(seed, "patrol") };
}

function canEnter(map, a, x, y) {
    const tx = Math.floor(x), ty = Math.floor(y);
    if (!map.inBounds(tx, ty)) return false;
    if (a.kind === "swimmer") {
        return map.getTerrain(tx, ty) === TERRAIN.WATER
            && map.getWaterDepth(tx, ty) >= (a.habitat === "deep" ? WATER_DEPTH.DEEP : WATER_DEPTH.MIDDLE);
    }
    if (a.kind === "bird" && a.lift > 0.2) return true;
    const h = typeof map.getHeight === "function" ? map.getHeight(tx, ty) : 0;
    if (h < 0) return false;
    if (typeof map.getBuildingAt === "function" && map.getBuildingAt(tx, ty) !== 0) return false;
    const t = map.getTerrain(tx, ty);
    if (t === TERRAIN.WATER || t === TERRAIN.CLIFF) return false;
    return map.canMoveBetween(Math.floor(a.x), Math.floor(a.y), tx, ty, "infantry");
}

/** Four decisions per second, independent of rendering and visibility. */
export function stepWildlife(state, map, nearby, night = false) {
    const random = createRngFn(deriveSeed(state.seed, ++state.tick));
    for (const a of state.animals) {
        a.prevX = a.x;
        a.prevY = a.y;
        a.prevLift = a.lift;
        a.cooldown -= WILDLIFE_STEP;
        a.scared -= WILDLIFE_STEP;
        a.wait -= WILDLIFE_STEP;
        const hunter = a.kind === "hunter";
        const bird = a.kind === "bird";
        const swimmer = a.kind === "swimmer";
        let threat, prey, soldier, soldiers = 0;
        for (const other of nearby(a)) {
            const d = distance(a, other);
            if (d > 7 || other.health?.isDead) continue;
            if (other.loud || (other.engine && d < 6) || (!hunter && !other.prey && d < 4)) {
                if (!threat || d < distance(a, threat)) threat = other;
            } else if (hunter && other.prey && d < (night ? 7 : 4)) {
                if (!prey || d < distance(a, prey)) prey = other;
            } else if (hunter && other.soldier) {
                soldiers++;
                if (!soldier || d < distance(a, soldier)) soldier = other;
            }
        }
        if (a.kind === "basking") {
            a.action = threat ? "dive" : "idle";
            continue;
        }
        if (soldiers >= 4) threat ??= soldier;
        if (threat) {
            a.heading = bearing(threat, a) + (random() - 0.5) * 0.6;
            a.scared = bird ? 3 : 4;
        }
        const target = prey ?? (soldiers <= 2 && soldier && distance(a, soldier) < 3 ? soldier : null);
        const homeDist = distance(a, a.home);
        let speed = 0;
        if (a.scared > 0) {
            speed = bird ? 3.5 : 2.4;
        } else if (hunter && target && homeDist < 9 && a.cooldown <= 0) {
            a.heading = bearing(a, target);
            if (distance(a, target) < 1.1 && canEnter(map, a, target.x, target.y)) {
                target.health.takeDamage(target.prey ? 12 : 6);
                a.cooldown = 3;
                a.wait = 0.5;
                a.action = "attack";
                continue;
            }
            speed = 2.1;
        } else if (homeDist > 5 || (bird && a.lift > 0 && homeDist > 1)) {
            a.heading = bearing(a, a.home);
            speed = bird ? 2.5 : 1;
        } else if (a.wait <= 0) {
            a.heading += (random() - 0.5) * 3;
            a.wait = 3 + random() * 5;
            a.travel = 1 + random() * 2;
        }
        if (!speed && a.travel > 0) {
            speed = bird ? 2.4 : 0.75;
            a.travel -= WILDLIFE_STEP;
        }
        if (bird) {
            const bx = Math.floor(a.x);
            const by = Math.floor(a.y);
            const bh = typeof map.getHeight === "function" ? map.getHeight(bx, by) : 0;
            const bt = map.getTerrain(bx, by);
            const bOcc = typeof map.getBuildingAt === "function" ? map.getBuildingAt(bx, by) : 0;
            const land = bh >= 0 && bOcc === 0 && bt !== TERRAIN.WATER && bt !== TERRAIN.CLIFF && map.isPassable(bx, by, "infantry");
            a.lift = Math.max(0, Math.min(1, a.lift + (speed || !land ? 0.35 : -0.25)));
        }
        if (speed) {
            for (const turn of [0, 0.85, -0.85, Math.PI]) {
                const heading = a.heading + turn;
                const x = a.x + Math.cos(heading) * speed * WILDLIFE_STEP;
                const y = a.y + Math.sin(heading) * speed * WILDLIFE_STEP;
                if (!canEnter(map, a, x, y)) continue;
                if (hunter && state.tick < 1200 && state.starts.some((s) => distance({ x, y }, s) < 15)) continue;
                a.x = x;
                a.y = y;
                a.heading = heading;
                break;
            }
        }
        a.action = bird && a.lift ? "fly" : !speed ? "idle" : swimmer ? "swim" : speed > 1 ? "run" : "walk";
    }
}
