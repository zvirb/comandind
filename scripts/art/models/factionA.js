/**
 * Faction A — UN Containment Command (`factionA`) 3D low-poly unit models.
 *
 * Identity (DS02, DS13): Heavy armour and fortification. Wide, squat,
 * chamfered cast-steel monoliths, broad dual/quad tracks, twin vertical
 * diesel exhaust stacks, brass valves/bezels, thick barrels, concrete/steel
 * heaviness, and generous flat team-colour panels on glacis/turret/skirts.
 */

import {
    axleFaces,
    barrelFaces,
    boxFaces,
    cylinderFaces,
    deathPose,
    domeFaces,
    frustumBoxFaces,
    muzzleFlashFaces,
    prismFaces,
    renderMesh,
    rotateXFaces,
    tracksFaces,
    translateFaces
} from "../render3d.js";

const P = Object.freeze({
    hull: "#6F755D",
    hullTop: "#80876C",
    dark: "#464B3F",
    iron: "#2B2F34",
    steel: "#5B626B",
    brass: "#C59B38",
    amber: "#E89D24",
    plinth: "#8D8A7E",
    glass: "#9CB4C4",
    track: "#25292E",
    link: "#626973",
    skin: "#D9B69A",
    uniform: "#646953",
    helmet: "#4B5041",
    orange: "#D97724",
    crystal: "#2EE6B8",
    barrel: "#2F343A"
});

function exhaustStacks(xOffset, yPos, zBase, height = 10, radius = 1.6) {
    const out = [];
    for (const s of [-1, 1]) {
        out.push(...cylinderFaces(s * xOffset, yPos, zBase, radius, radius * 0.9, height, 6, P.iron));
        out.push(...cylinderFaces(s * xOffset, yPos, zBase + height, radius * 1.15, radius * 0.95, 1.4, 6, P.brass));
    }
    return out;
}

function buildInfantryBase(anim, frame, frames, { weaponType }) {
    const isMoving = anim === "move";
    const isProne = anim === "prone";
    const isFiring = anim === "fire";
    const isIdle = anim === "idle";
    const phase = isMoving ? (frame / frames) * Math.PI * 2 : 0;
    const stride = isMoving ? Math.sin(phase) * 3.2 : 0;
    const bob = isIdle ? (frame % 2) * 0.6 : isMoving ? Math.abs(Math.sin(phase)) * 1.1 : 0;
    const f = [];

    if (isProne) {
        // Low crawling silhouette on the ground
        const crawl = (frame % 2) * 1.2;
        f.push(...boxFaces(0, -4 + crawl * 0.4, 0, 7, 11, 3.2, P.uniform, { teamTop: true }));
        f.push(...boxFaces(-2.2, -9.5 + crawl * 0.5, 0, 2.4, 4.5, 2.2, P.iron));
        f.push(...boxFaces(2.2, -9.5 - crawl * 0.5, 0, 2.4, 4.5, 2.2, P.iron));
        f.push(...domeFaces(0, 3.2, 1.6, 3.4, 3.4, 3.0, 2, 7, weaponType === "engineer" ? P.brass : P.helmet, { full: false }));
        f.push(...barrelFaces(2.6, 0, 9.5, 2.2, 0.95, 5, P.barrel));
        return f;
    }

    // Boots & legs
    f.push(...boxFaces(-2.2, stride, 0, 2.8, 3.4, 5.2, P.iron));
    f.push(...boxFaces(2.2, -stride, 0, 2.8, 3.4, 5.2, P.iron));
    // Bulky trench-coat torso with team-coloured shoulder pads
    f.push(...frustumBoxFaces(0, 0, 4.6 + bob, 9.2, 6.2, 8.6, 5.6, 8.8, P.uniform, { teamSides: true }));
    f.push(...boxFaces(0, 0, 10.6 + bob, 11.2, 5.8, 3.2, P.hullTop, { team: true }));
    // Backpack / gear
    f.push(...boxFaces(0, -4.0, 6.6 + bob, 6.6, 3.2, 6.2, weaponType === "engineer" ? P.brass : P.dark));
    // Wide 1950s steel pot helmet
    f.push(...domeFaces(0, 0.2, 13.6 + bob, 3.2, 3.2, 2.6, 2, 7, P.skin, { full: true }));
    const helmColor = weaponType === "engineer" ? P.orange : P.helmet;
    f.push(...domeFaces(0, 0.1, 15.2 + bob, 4.4, 4.6, 3.6, 2, 8, helmColor, { teamTop: weaponType !== "engineer" }));
    f.push(...cylinderFaces(0, 0.1, 14.8 + bob, 4.8, 4.6, 0.9, 8, helmColor));

    // Role weapon / tool
    const recoil = isFiring && frame === 0 ? -1.8 : isFiring && frame === 1 ? -0.8 : 0;
    if (weaponType === "rifle") {
        f.push(...barrelFaces(4.2, -1 + recoil, 12.2 + recoil, 10.0 + bob, 1.0, 5, P.barrel));
        f.push(...boxFaces(4.2, -0.5 + recoil, 8.8 + bob, 1.6, 4.0, 2.2, "#6E4A2E"));
        if (isFiring && frame === 0) f.push(...muzzleFlashFaces(4.2, 12.4, 10.0 + bob, 3.2));
    } else if (weaponType === "rocket") {
        // Heavy shoulder-mounted steel anti-armour tube
        f.push(...barrelFaces(4.8, -7.0 + recoil, 11.8 + recoil, 13.2 + bob, 1.85, 6, P.dark, { rEnd: 2.1 }));
        f.push(...cylinderFaces(4.8, 11.4 + recoil, 11.4 + bob, 2.1, 2.1, 0.9, 6, P.brass));
        f.push(...boxFaces(-4.8, -1.5, 6.2 + bob, 3.0, 4.0, 6.2, P.steel));
        if (isFiring && frame === 0) f.push(...muzzleFlashFaces(4.8, 13.0, 13.2 + bob, 4.2, "#FF9F43"));
    } else {
        // Engineer wrench + satchel charge / repair kit
        f.push(...boxFaces(-5.0, 0.6, 6.6 + bob, 3.4, 4.2, 4.2, P.brass));
        f.push(...barrelFaces(4.6, -1.0, 7.6, 10.2 + bob, 0.95, 5, P.steel));
        f.push(...boxFaces(4.6, 7.6, 8.8 + bob, 3.4, 1.8, 2.8, P.steel));
        if (isFiring && frame === 0) f.push(...muzzleFlashFaces(4.6, 8.6, 10.2 + bob, 2.8, P.crystal));
    }
    return f;
}

const MODELS = {
    rifle: (ctx, info) => buildInfantryBase(info.animation, info.frame, info.frames, { weaponType: "rifle" }),
    rocket: (ctx, info) => buildInfantryBase(info.animation, info.frame, info.frames, { weaponType: "rocket" }),
    engineer: (ctx, info) => buildInfantryBase(info.animation, info.frame, info.frames, { weaponType: "engineer" }),

    scout: (ctx, { animation, frame, frames }) => {
        const isMoving = animation === "move";
        const isFiring = animation === "fire";
        const bounce = isMoving && frame % 2 === 0 ? 0.5 : 0;
        const f = [];
        // 4 chunky armoured wheels
        for (const [wx, wy] of [[-11, 9], [11, 9], [-11, -8], [11, -8]]) {
            f.push(...axleFaces(wx - 2.3, wx + 2.3, wy, 4.6, 4.6, 8, P.track));
            f.push(...axleFaces(wx - 2.5, wx + 2.5, wy, 4.6, 2.0, 6, P.steel));
        }
        // Stubby sloped cast-steel hull
        f.push(...frustumBoxFaces(0, 0.5, 4.2 + bounce, 20, 28, 17, 23, 7.5, P.hull, {
            yShift: -1,
            topColor: P.hullTop
        }));
        // Flat armoured nose plate, team stripe & headlights
        f.push(...boxFaces(0, 8.2, 11.4 + bounce, 14, 5.2, 0.8, P.hullTop, { team: true }));
        f.push(...boxFaces(0, 13.5, 5.2 + bounce, 14, 3, 2.5, P.dark));
        f.push(...boxFaces(-6.2, 14.5, 7.0 + bounce, 2.6, 1.4, 2.0, P.amber, { emissive: true }));
        f.push(...boxFaces(6.2, 14.5, 7.0 + bounce, 2.6, 1.4, 2.0, P.amber, { emissive: true }));
        // Compact armoured cupola + roof MG
        f.push(...cylinderFaces(0, -1.5, 11.4 + bounce, 6.2, 5.4, 4.4, 8, P.dark, { teamTop: true }));
        const recoil = isFiring && frame === 0 ? -2.0 : 0;
        f.push(...barrelFaces(0, 2 + recoil, 15.5 + recoil, 14.0 + bounce, 1.0, 5, P.barrel));
        f.push(...exhaustStacks(6.5, -11.5, 9.5 + bounce, 5.5, 1.2));
        if (isFiring && frame === 0) f.push(...muzzleFlashFaces(0, 16.5, 14.0 + bounce, 4.0));
        return f;
    },

    apc: (ctx, { animation, frame, frames }) => {
        const isMoving = animation === "move";
        const isFiring = animation === "fire";
        const f = [];
        f.push(...tracksFaces(11, -0.5, 31, 5.5, 7.5, { frame, frames, isMoving, skirtColor: P.hull }));
        // Long tall boxy troop carrier hull
        f.push(...frustumBoxFaces(0, -0.5, 4.5, 19, 32, 17.5, 29, 10.5, P.hull, {
            topColor: P.hullTop
        }));
        // Team-colour dorsal band & side armour panels (~30% coverage)
        f.push(...boxFaces(0, -5.5, 14.8, 15.5, 9.5, 0.8, P.hullTop, { team: true }));
        f.push(...boxFaces(-9.2, -2.5, 7.8, 1.2, 15.5, 4.2, P.hullTop, { team: true }));
        f.push(...boxFaces(9.2, -2.5, 7.8, 1.2, 15.5, 4.2, P.hullTop, { team: true }));
        // Rear hatch & ramp seams
        f.push(...boxFaces(0, -15.8, 5.5, 12, 1.8, 8.2, P.dark));
        f.push(...boxFaces(0, 13.8, 9.5, 12, 2.2, 2.6, P.glass));
        // Forward cupola & light gun
        f.push(...boxFaces(0, 4.5, 14.8, 10, 10, 4.2, P.dark));
        const recoil = isFiring && frame === 0 ? -2.0 : 0;
        f.push(...barrelFaces(0, 8 + recoil, 19 + recoil, 17.2, 1.15, 5, P.barrel));
        f.push(...exhaustStacks(7.5, -12, 13, 6.5, 1.3));
        if (isFiring && frame === 0) f.push(...muzzleFlashFaces(0, 20.0, 17.2, 4.2));
        return f;
    },

    "light-tank": (ctx, { animation, frame, frames }) => {
        const isMoving = animation === "move";
        const isFiring = animation === "fire";
        const f = [];
        f.push(...tracksFaces(10.5, -0.5, 29, 5.2, 7.2, { frame, frames, isMoving, skirtColor: P.hull }));
        f.push(...frustumBoxFaces(0, 0, 4.0, 18, 28, 16, 23, 6.8, P.hull, { yShift: -0.8, topColor: P.hullTop }));
        // Glacis team panel
        f.push(...boxFaces(0, 9.2, 10.6, 12.5, 4.8, 0.7, P.hullTop, { team: true }));
        // Compact chamfered turret
        f.push(...frustumBoxFaces(0, -1, 10.6, 13, 14, 10.5, 11, 5.8, P.dark, { topColor: P.hullTop, teamTop: true }));
        f.push(...cylinderFaces(-2.2, -2.5, 16.4, 2.6, 2.2, 1.8, 6, P.brass));
        const recoil = isFiring && frame === 0 ? -3.0 : isFiring && frame === 1 ? -1.2 : 0;
        f.push(...barrelFaces(0, 4.5 + recoil, 22 + recoil, 13.8, 1.5, 6, P.barrel));
        f.push(...barrelFaces(0, 20 + recoil, 22.8 + recoil, 13.8, 2.0, 6, P.iron));
        f.push(...exhaustStacks(6.5, -11.5, 9.5, 6.5, 1.3));
        if (isFiring && frame === 0) f.push(...muzzleFlashFaces(0, 23.8, 13.8, 5.2));
        return f;
    },

    "main-tank": (ctx, { animation, frame, frames }) => {
        const isMoving = animation === "move";
        const isFiring = animation === "fire";
        const f = [];
        // Wide dual tracks + bolted side skirts
        f.push(...tracksFaces(13, -0.5, 34, 6.4, 8.8, { frame, frames, isMoving, skirtColor: P.hull }));
        // Broad sloped cast-steel slab hull (olive steel!)
        f.push(...frustumBoxFaces(0, 0, 4.6, 22, 33, 19.5, 28, 8.2, P.hull, { yShift: -1.5, topColor: P.hullTop }));
        // Crisp team-colour glacis & side skirt plates (~28% coverage)
        f.push(...boxFaces(0, 10.5, 12.6, 15.5, 5.2, 0.8, P.hullTop, { team: true }));
        f.push(...boxFaces(-13.8, 0, 7.2, 1.2, 18, 3.0, P.hullTop, { team: true }));
        f.push(...boxFaces(13.8, 0, 7.2, 1.2, 18, 3.0, P.hullTop, { team: true }));
        // Glacis brass tow hooks / headlamps
        f.push(...boxFaces(-7.5, 15.8, 6.8, 2.8, 1.8, 2.0, P.brass));
        f.push(...boxFaces(7.5, 15.8, 6.8, 2.8, 1.8, 2.0, P.brass));
        // Rear engine deck + twin vertical exhaust stacks
        f.push(...boxFaces(0, -11, 12.2, 16, 8, 2.2, P.iron));
        f.push(...exhaustStacks(8.2, -13, 12.5, 9.0, 1.6));
        // Wide low chamfered main turret with team roof stripe
        f.push(...frustumBoxFaces(0, -0.5, 12.6, 17, 18, 14, 14.5, 6.8, P.dark, {
            yShift: -0.6,
            topColor: P.hullTop
        }));
        f.push(...boxFaces(0, -0.2, 19.2, 11.2, 9.5, 0.8, P.hullTop, { team: true }));
        // Commander cupola
        f.push(...cylinderFaces(-3.4, -2.5, 19.2, 3.2, 2.8, 2.4, 7, P.dark));
        // Thick main cannon + muzzle brake
        const recoil = isFiring && frame === 0 ? -4.0 : isFiring && frame === 1 ? -1.8 : 0;
        f.push(...barrelFaces(0, 6.5 + recoil, 28.5 + recoil, 16.0, 2.0, 6, P.barrel));
        f.push(...boxFaces(0, 28.0 + recoil, 14.0, 4.8, 3.4, 4.0, P.iron));
        if (isFiring && frame === 0) f.push(...muzzleFlashFaces(0, 30.5, 16.0, 7.0));
        return f;
    },

    harvester: (ctx, { animation, frame, frames }) => {
        const isMoving = animation === "move";
        const isHarvesting = animation === "harvest";
        const f = [];
        f.push(...tracksFaces(13, -1, 33, 6.2, 8.6, { frame, frames, isMoving, skirtColor: P.dark }));
        // Cab front (olive steel + team cab roof panel)
        f.push(...boxFaces(0, 8.5, 5.2, 21, 13, 11.5, P.hull, { teamTop: true }));
        f.push(...boxFaces(0, 14.2, 11.2, 15, 2.2, 3.8, P.glass));
        // Massive rear crystal ore hopper filled with glowing crystal chunks
        f.push(...frustumBoxFaces(0, -6.5, 5.2, 22, 19, 24, 21, 13.5, P.plinth, { topColor: P.iron }));
        const crystalRise = isHarvesting ? (frame % 2) * 1.4 : 0;
        f.push(...domeFaces(-4, -7, 17.5 + crystalRise, 4.2, 4.2, 4.6, 2, 5, P.crystal, { emissive: true }));
        f.push(...domeFaces(4, -5, 17.8 + crystalRise * 0.7, 3.8, 4.5, 5.0, 2, 5, P.crystal, { emissive: true }));
        f.push(...domeFaces(0, -10, 17.2, 3.5, 3.5, 3.8, 2, 5, P.amber, { emissive: true }));
        // Front articulated scoop / dozer blades
        const scoopLift = isHarvesting ? Math.sin((frame / frames) * Math.PI * 2) * 2.2 : 0;
        f.push(...boxFaces(0, 17.8, 1.5 + scoopLift, 24, 4.5, 5.5, P.brass));
        f.push(...boxFaces(-8, 16.0, 3.5, 3.2, 4.5, 3.2, P.iron));
        f.push(...boxFaces(8, 16.0, 3.5, 3.2, 4.5, 3.2, P.iron));
        f.push(...exhaustStacks(9.5, 2.5, 15.0, 9.0, 1.5));
        return f;
    },

    artillery: (ctx, { animation, frame, frames }) => {
        const isMoving = animation === "move";
        const isFiring = animation === "fire";
        const f = [];
        f.push(...tracksFaces(12.5, -1, 35, 5.6, 7.6, { frame, frames, isMoving, skirtColor: P.hull }));
        f.push(...boxFaces(0, -1, 4.4, 21, 34, 6.2, P.hull));
        // Forward deck team-colour stripe
        f.push(...boxFaces(0, 8.5, 10.4, 16, 7.5, 0.8, P.hullTop, { team: true }));
        // Heavy rear bracing spades planted into earth
        f.push(...boxFaces(-8.5, -20.5, 0, 5.5, 5.5, 6.0, P.iron));
        f.push(...boxFaces(8.5, -20.5, 0, 5.5, 5.5, 6.0, P.iron));
        // Rear armoured gun shield
        f.push(...boxFaces(0, -6.5, 10.6, 17, 14, 7.8, P.dark, { teamTop: true }));
        // High-angle braced siege howitzer barrel
        const recoil = isFiring && frame === 0 ? -3.5 : isFiring && frame === 1 ? -1.4 : 0;
        const barrel = barrelFaces(0, 0, 30, 0, 2.6, 6, P.barrel, { rEnd: 2.2 });
        const muzzle = boxFaces(0, 29.5, -2.5, 5.8, 3.6, 5.2, P.iron);
        const elevated = translateFaces(rotateXFaces([...barrel, ...muzzle], 0.48), 0, -6 + recoil, 15.5 - recoil * 0.4);
        f.push(...elevated);
        f.push(...exhaustStacks(8.2, 11.5, 10.0, 6.5, 1.3));
        if (isFiring && frame === 0) f.push(...muzzleFlashFaces(0, 22, 29, 7.8, "#FFB347"));
        return f;
    },

    aa: (ctx, { animation, frame, frames }) => {
        const isMoving = animation === "move";
        const isFiring = animation === "fire";
        const f = [];
        f.push(...tracksFaces(11, -0.5, 30, 5.4, 7.4, { frame, frames, isMoving, skirtColor: P.hull }));
        f.push(...frustumBoxFaces(0, 0, 4.2, 19, 28, 17, 24, 6.8, P.hull, { topColor: P.hullTop }));
        // Wide flak turret ring + twin elevated autocannon barrels
        f.push(...cylinderFaces(0, -1, 10.8, 7.6, 7.0, 4.8, 8, P.dark, { teamTop: true }));
        f.push(...boxFaces(0, 9.2, 10.8, 13, 4.5, 0.8, P.hullTop, { team: true }));
        const recoil = isFiring && frame === 0 ? -2.4 : 0;
        const barrels = [
            ...barrelFaces(-3.0, 0, 19, 0, 1.15, 5, P.barrel),
            ...barrelFaces(3.0, 0, 19, 0, 1.15, 5, P.barrel),
            ...boxFaces(0, -1.5, -2.2, 8.2, 5.5, 4.2, P.iron)
        ];
        f.push(...translateFaces(rotateXFaces(barrels, 0.62), 0, -1 + recoil * 0.5, 15.5));
        f.push(...boxFaces(0, -8.5, 15.0, 4.2, 2.2, 5.5, P.brass));
        f.push(...exhaustStacks(7.2, -11.5, 9.5, 5.5, 1.2));
        if (isFiring && frame === 0) {
            f.push(...muzzleFlashFaces(-3.0, 13.5, 26.5, 3.8));
            f.push(...muzzleFlashFaces(3.0, 13.5, 26.5, 3.8));
        }
        return f;
    },

    "special-1": (ctx, { animation, frame, frames }) => {
        // Heavy Siege / Bunker Breaker Tank: quad tracks, extra-thick prow, giant mortar cannon
        const isMoving = animation === "move";
        const isFiring = animation === "fire";
        const f = [];
        f.push(...tracksFaces(17, 11, 18, 6.6, 9.2, { frame, frames, isMoving, skirtColor: P.dark }));
        f.push(...tracksFaces(17, -11, 18, 6.6, 9.2, { frame, frames, isMoving, skirtColor: P.dark }));
        // Massive chamfered bunker hull
        f.push(...frustumBoxFaces(0, 0, 5.0, 29, 41, 25, 35, 10.5, P.hull, {
            topColor: P.hullTop
        }));
        f.push(...boxFaces(0, 12.5, 15.2, 20, 6.8, 0.9, P.hullTop, { team: true }));
        // Sloped bulldozer fortification prow
        f.push(...frustumBoxFaces(0, 21.5, 1.5, 33, 6, 29, 4, 8.5, P.brass));
        // Heavy pillbox casemate turret
        f.push(...frustumBoxFaces(0, -2.5, 15.2, 22, 22, 18, 17, 8.5, P.dark, { teamTop: true }));
        f.push(...cylinderFaces(-4.8, -5.5, 23.6, 3.8, 3.2, 2.8, 7, P.brass));
        const recoil = isFiring && frame === 0 ? -4.8 : isFiring && frame === 1 ? -2.0 : 0;
        f.push(...barrelFaces(0, 7 + recoil, 33 + recoil, 19.2, 3.4, 8, P.barrel));
        f.push(...boxFaces(0, 32.5 + recoil, 16.0, 7.6, 4.4, 6.4, P.iron));
        f.push(...exhaustStacks(10.5, -16.5, 14.5, 12.0, 2.0));
        if (isFiring && frame === 0) f.push(...muzzleFlashFaces(0, 36.5, 19.2, 9.5, "#FF9F43"));
        return f;
    },

    "special-2": (ctx, { animation, frame, frames }) => {
        // Mobile Field Bastion / Repair Cruiser: plated support hull + brass crane arm + dual defence guns
        const isMoving = animation === "move";
        const isFiring = animation === "fire";
        const f = [];
        f.push(...tracksFaces(13, 0, 34, 6.2, 8.6, { frame, frames, isMoving, skirtColor: P.hull }));
        f.push(...frustumBoxFaces(0, 0, 4.6, 22, 33, 20, 29, 9.8, P.hull, { topColor: P.hullTop }));
        f.push(...boxFaces(0, 6.5, 14.2, 17, 6.8, 0.8, P.hullTop, { team: true }));
        f.push(...boxFaces(-10.8, -2.5, 8.2, 1.2, 16, 4.2, P.hullTop, { team: true }));
        f.push(...boxFaces(10.8, -2.5, 8.2, 1.2, 16, 4.2, P.hullTop, { team: true }));
        // Repair beacon dome & rotating crane gantry
        f.push(...cylinderFaces(0, -3.5, 14.2, 7.8, 6.8, 4.2, 8, P.brass));
        f.push(...domeFaces(0, -3.5, 18.2, 4.2, 4.2, 3.4, 2, 7, P.amber, { emissive: true }));
        const crane = translateFaces(rotateXFaces(boxFaces(0, 8, 0, 3.2, 16, 2.6, P.brass), 0.35), 7.5, -4, 17);
        f.push(...crane);
        // Twin hull anti-infantry turrets
        const recoil = isFiring && frame === 0 ? -2.0 : 0;
        f.push(...boxFaces(-6.2, 9.5, 13.8, 6.2, 6.5, 3.8, P.dark));
        f.push(...barrelFaces(-6.2, 12 + recoil, 20 + recoil, 15.8, 1.0, 5, P.barrel));
        f.push(...barrelFaces(6.2, 12 + recoil, 20 + recoil, 15.8, 1.0, 5, P.barrel));
        f.push(...exhaustStacks(8.2, -13.5, 13.5, 8.0, 1.5));
        if (isFiring && frame === 0) {
            f.push(...muzzleFlashFaces(-6.2, 21.0, 15.8, 3.5));
            f.push(...muzzleFlashFaces(6.2, 21.0, 15.8, 3.5));
        }
        return f;
    },

    builder: (ctx, { animation, frame, frames }) => {
        // Massive construction HQ crawler with gantry crane & deploy hydraulic animation
        const isMoving = animation === "move";
        const isDeploying = animation === "deploy";
        const t = isDeploying ? frame / Math.max(1, frames - 1) : 0;
        const spread = t * 7.5;
        const f = [];
        f.push(...tracksFaces(17.5 + spread * 0.4, 0, 44, 7.6, 10.2, { frame, frames, isMoving, skirtColor: P.dark }));
        // Wide multi-deck industrial hull
        f.push(...frustumBoxFaces(0, 0, 5.4, 30 + spread, 42, 27 + spread * 0.5, 37, 11.5, P.hull, {
            topColor: P.hullTop
        }));
        // Team-colour deck panels (~25% coverage)
        f.push(...boxFaces(-14.2 - spread * 0.25, 0, 9.0, 1.4, 24, 4.5, P.hullTop, { team: true }));
        f.push(...boxFaces(14.2 + spread * 0.25, 0, 9.0, 1.4, 24, 4.5, P.hullTop, { team: true }));
        // Front armoured bridge cab
        f.push(...boxFaces(0, 12.5, 16.5, 22, 10, 6.8, P.dark, { teamTop: true }));
        f.push(...boxFaces(0, 17.6, 18.8, 16, 1.5, 3.0, P.glass));
        // Heavy rear crane housing & folding brass gantry boom
        f.push(...boxFaces(0, -6.5, 16.5, 20, 18, 7.5 + t * 5.0, P.plinth));
        const boomAngle = 0.25 + t * 0.55;
        const boom = translateFaces(rotateXFaces(boxFaces(0, 10, 0, 4.6, 22, 3.4, P.brass), boomAngle), 0, -6, 22 + t * 3);
        f.push(...boom);
        // Deploying outrigger pads
        for (const [ox, oy] of [[-19, 17], [19, 17], [-19, -17], [19, -17]]) {
            f.push(...boxFaces(ox + Math.sign(ox) * spread * 0.7, oy, 0, 6.0, 6.0, 4.5, P.brass));
        }
        f.push(...exhaustStacks(12, -16, 16.0, 12.5, 2.0));
        return f;
    },

    "heavy-tank": (ctx, { animation, frame, frames }) => {
        // Tier 4 flagship: quad heavy tracks, colossal double-barrel turret, heavy brass/steel bastion
        const isMoving = animation === "move";
        const isFiring = animation === "fire";
        const f = [];
        f.push(...tracksFaces(18.5, 11.5, 19, 7.4, 9.8, { frame, frames, isMoving, skirtColor: P.hull }));
        f.push(...tracksFaces(18.5, -11.5, 19, 7.4, 9.8, { frame, frames, isMoving, skirtColor: P.hull }));
        f.push(...frustumBoxFaces(0, 0, 5.2, 31, 43, 27, 37, 10.5, P.hull, {
            yShift: -1.0,
            topColor: P.hullTop
        }));
        // Glacis & side-skirt team plates (~25% coverage)
        f.push(...boxFaces(0, 13.8, 15.5, 21, 6.8, 0.9, P.hullTop, { team: true }));
        f.push(...boxFaces(-14.6, 0, 9.0, 1.4, 24, 4.2, P.hullTop, { team: true }));
        f.push(...boxFaces(14.6, 0, 9.0, 1.4, 24, 4.2, P.hullTop, { team: true }));
        // Twin front tow plates + amber running lights
        f.push(...boxFaces(-10, 21.0, 7.2, 4.0, 2.0, 2.8, P.brass));
        f.push(...boxFaces(10, 21.0, 7.2, 4.0, 2.0, 2.8, P.brass));
        // Colossal bevelled twin-gun turret
        f.push(...frustumBoxFaces(0, -1.5, 15.6, 24, 24, 20, 19, 8.8, P.dark, {
            topColor: P.hullTop,
            teamTop: true
        }));
        f.push(...cylinderFaces(0, -5.0, 24.4, 4.2, 3.6, 3.0, 8, P.brass));
        // Twin giant barrels with heavy recoil brakes
        const recoil = isFiring && frame === 0 ? -5.0 : isFiring && frame === 1 ? -2.2 : 0;
        for (const bx of [-4.6, 4.6]) {
            f.push(...barrelFaces(bx, 8 + recoil, 34 + recoil, 20.0, 2.6, 7, P.barrel));
            f.push(...boxFaces(bx, 33.5 + recoil, 17.5, 5.8, 3.8, 5.0, P.iron));
        }
        // Rear stacked quad-style smokestacks
        f.push(...exhaustStacks(12, -16.5, 15.0, 12.5, 2.1));
        if (isFiring && frame === 0) {
            f.push(...muzzleFlashFaces(-4.6, 37.0, 20.0, 7.5));
            f.push(...muzzleFlashFaces(4.6, 37.0, 20.0, 7.5));
        }
        return f;
    },

    air: (ctx, { animation, frame }) => {
        // Thick-winged twin-boom armoured ground-attack prop gunship
        const isFiring = animation === "fire";
        const f = [];
        const z = 14;
        // Bulky central fuselage
        f.push(...frustumBoxFaces(0, 1, z, 11, 24, 8, 20, 7.5, P.hull, { topColor: P.hullTop }));
        f.push(...domeFaces(0, 5, z + 6.8, 3.8, 5.2, 3.5, 2, 6, P.glass));
        // Broad armoured straight wings + team wing bands + rocket pods
        f.push(...boxFaces(0, 1.5, z + 2.8, 48, 12, 2.2, P.hullTop));
        for (const side of [-1, 1]) {
            f.push(...boxFaces(side * 16.5, 1.5, z + 4.9, 6.2, 11.4, 0.5, P.hullTop, { team: true }));
            // Twin tail booms
            f.push(...boxFaces(side * 10, -10.5, z + 2.0, 3.6, 22, 3.8, P.dark));
            // Vertical tail fins
            f.push(...prismFaces([[side * 10 - 1.2, -21], [side * 10 + 1.2, -21], [side * 10 + 1.2, -14], [side * 10 - 1.2, -14]], z + 2.0, 8.5, P.hull, { team: true }));
            // Underwing rocket pods
            f.push(...barrelFaces(side * 18, -3, 10, z + 1.2, 2.2, 6, P.brass));
            // Twin spinning propeller discs
            const propW = frame % 2 === 0 ? 12.5 : 3.2;
            f.push(...boxFaces(side * 10, 8.2, z + 3.0, propW, 0.8, frame % 2 === 0 ? 2.4 : 12.0, P.steel, { noShadow: true }));
        }
        // Horizontal tailplane connecting twin booms
        f.push(...boxFaces(0, -19.5, z + 5.8, 23, 5.0, 1.6, P.hullTop));
        if (isFiring && frame === 0) {
            f.push(...muzzleFlashFaces(-18, 11.5, z + 1.2, 5.0, "#FFB347"));
            f.push(...muzzleFlashFaces(18, 11.5, z + 1.2, 5.0, "#FFB347"));
        }
        return f;
    },

    bomber: (ctx, { animation, frame }) => {
        // Massive four-engine armoured carpet bomber
        const isFiring = animation === "fire";
        const f = [];
        const z = 18;
        // Heavy cylindrical-slab fuselage
        f.push(...frustumBoxFaces(0, 0, z, 15, 50, 12, 44, 9.5, P.hull, { topColor: P.hullTop }));
        f.push(...domeFaces(0, 21, z + 3.2, 5.8, 6.5, 4.8, 2, 7, P.glass, { full: true }));
        f.push(...cylinderFaces(0, -4, z + 9.2, 4.2, 3.6, 2.6, 6, P.brass));
        // Wide massive high-lift wing + twin team-colour wing bands
        f.push(...boxFaces(0, 3.5, z + 4.8, 72, 16, 2.8, P.hullTop));
        f.push(...boxFaces(-22, 3.5, z + 7.5, 10, 15.2, 0.5, P.hullTop, { team: true }));
        f.push(...boxFaces(22, 3.5, z + 7.5, 10, 15.2, 0.5, P.hullTop, { team: true }));
        // Rear cruciform heavy tail
        f.push(...boxFaces(0, -23, z + 5.2, 28, 7.5, 2.0, P.dark));
        f.push(...boxFaces(0, -23, z + 6.5, 3.2, 9.0, 13.5, P.hull, { team: true }));
        // Four engine nacelles with spinning props
        for (const ex of [-25, -13.5, 13.5, 25]) {
            f.push(...barrelFaces(ex, -2.5, 14.5, z + 3.5, 3.2, 6, P.dark));
            const pSpin = frame % 2 === 0;
            f.push(...boxFaces(ex, 15.2, z + 2.8, pSpin ? 10.5 : 2.2, 0.8, pSpin ? 2.2 : 10.5, P.steel, { noShadow: true }));
        }
        if (isFiring && frame === 0) {
            f.push(...muzzleFlashFaces(0, -2, z - 2.0, 7.0, "#FF9F43"));
        }
        return f;
    }
};

/** Render a Faction A unit onto `ctx` (used by art/units/a-role/draw.js and cameos). */
export function renderUnit(ctx, info, role) {
    const builder = MODELS[role];
    if (!builder) throw new Error(`Unknown Faction A unit role: ${role}`);
    let faces = builder(ctx, info);

    const isDeath = info.animation === "death";
    const pose = isDeath ? deathPose(info.frame, info.frames) : null;
    if (pose) {
        if (pose.sinkZ) faces = translateFaces(faces, 0, 0, pose.sinkZ);
        if (pose.showFlash) {
            faces.push(...muzzleFlashFaces(0, 0, 12, pose.flashRadius, "#FF7F3F"));
        }
    }

    const isAir = role === "air" || role === "bomber";
    renderMesh(ctx, faces, {
        layer: info.layer,
        angle: info.angle,
        width: info.width,
        height: info.height,
        anchor: info.anchor || (isAir ? [0.5, 0.5] : role === "rifle" || role === "rocket" || role === "engineer" ? [0.5, 0.72] : role === "builder" || role === "heavy-tank" || role === "special-1" ? [0.5, 0.62] : [0.5, 0.58]),
        scale: info.scale ?? 1,
        offsetX: info.offsetX ?? 0,
        offsetY: info.offsetY ?? 0,
        charAmount: pose ? pose.charAmount : 0,
        deathTilt: pose ? pose.tilt : 0,
        outline: info.outline ?? true,
        shadow: info.shadow ?? true,
        isAir,
        solidSilhouette: info.solidSilhouette ?? false
    });
}
