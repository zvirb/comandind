/**
 * Faction B — Non-Aligned Liberation Front (`factionB`) 3D low-poly unit models.
 *
 * Identity (DS02, DS13): Speed and stealth. Long, low, sharply tapered
 * 1950s land-speed-record wedges and teardrop cowlings, brushed chrome speed
 * strips, recessed louver vents, swept vertical tailfins, exposed wheels and
 * angled stealth baffle skirts. Team-colour panels sit on dorsal stripes,
 * sweeping fairings and tailfins (20%-35% coverage).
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
    hull: "#4F5C6D",
    hullTop: "#647387",
    graphite: "#2B323C",
    chrome: "#BAC6D4",
    vermilion: "#D94B3D",
    glass: "#84BCD8",
    wheel: "#1F2329",
    rim: "#8A98A8",
    link: "#5A6575",
    barrel: "#252B33",
    skin: "#D9B69A",
    suit: "#3D4652",
    visor: "#96D2F0",
    crystal: "#2EE6B8",
    amber: "#FFAE2B"
});

function twinFins(xOffset, yBack, zBase, height = 7.5, length = 9.0, team = true) {
    const out = [];
    for (const s of [-1, 1]) {
        const x = s * xOffset;
        out.push(...prismFaces([
            [x - 0.8, yBack - length],
            [x + 0.8, yBack - length],
            [x + 0.8, yBack],
            [x - 0.8, yBack]
        ], zBase, height, P.hull, { team }));
        out.push(...boxFaces(x, yBack - length * 0.45, zBase + height - 0.4, 1.8, length * 0.7, 0.9, P.chrome));
    }
    return out;
}

function chromeStrip(yStart, yEnd, zTop, width = 2.0) {
    return boxFaces(0, (yStart + yEnd) / 2, zTop, width, yEnd - yStart, 0.7, P.chrome);
}

function wheels4(xOff, yFront, yBack, radius = 4.6, width = 3.2) {
    const out = [];
    for (const [wx, wy] of [[-xOff, yFront], [xOff, yFront], [-xOff, yBack], [xOff, yBack]]) {
        out.push(...axleFaces(wx - width / 2, wx + width / 2, wy, radius, radius, 8, P.wheel));
        out.push(...axleFaces(wx - width / 2 - 0.2, wx + width / 2 + 0.2, wy, radius, radius * 0.46, 6, P.chrome));
    }
    return out;
}

function buildInfantry(anim, frame, frames, { weaponType }) {
    const isMoving = anim === "move";
    const isProne = anim === "prone";
    const isFiring = anim === "fire";
    const isIdle = anim === "idle";
    const phase = isMoving ? (frame / frames) * Math.PI * 2 : 0;
    const stride = isMoving ? Math.sin(phase) * 3.8 : 0;
    const bob = isIdle ? (frame % 2) * 0.5 : isMoving ? Math.abs(Math.sin(phase)) * 1.2 : 0;
    const f = [];

    if (isProne) {
        f.push(...boxFaces(0, -3.5, 0, 5.8, 12, 2.8, P.suit, { teamTop: true }));
        f.push(...boxFaces(-1.8, -9.8, 0, 2.0, 4.8, 1.9, P.graphite));
        f.push(...boxFaces(1.8, -9.8, 0, 2.0, 4.8, 1.9, P.graphite));
        f.push(...domeFaces(0, 3.8, 1.5, 2.9, 3.6, 2.6, 2, 7, P.chrome, { full: false }));
        f.push(...barrelFaces(2.4, 0, 10.5, 2.0, 0.75, 5, P.barrel));
        return f;
    }

    // Lean agile sprinting stance
    f.push(...boxFaces(-1.9, stride, 0, 2.2, 3.0, 5.6, P.graphite));
    f.push(...boxFaces(1.9, -stride, 0, 2.2, 3.0, 5.6, P.graphite));
    // Sleek angled torso with dorsal team stripe
    f.push(...frustumBoxFaces(0, 0.6, 5.0 + bob, 6.8, 4.8, 7.8, 5.0, 8.6, P.suit, { yShift: 1.0 }));
    f.push(...boxFaces(0, 0.8, 10.8 + bob, 8.8, 4.8, 2.2, P.hullTop, { team: true }));
    f.push(...boxFaces(0, -2.5, 7.5 + bob, 4.4, 2.4, 5.4, weaponType === "engineer" ? P.vermilion : P.chrome));
    // Swept aero visor helmet
    f.push(...domeFaces(0, 1.5, 14.0 + bob, 2.9, 4.0, 3.0, 2, 7, P.graphite, { full: true }));
    f.push(...boxFaces(0, 4.2, 14.5 + bob, 4.0, 1.6, 1.6, P.visor, { emissive: true }));
    f.push(...boxFaces(0, -1.6, 16.0 + bob, 1.6, 3.8, 1.8, P.chrome));

    const recoil = isFiring && frame === 0 ? -1.6 : 0;
    if (weaponType === "rifle") {
        f.push(...barrelFaces(3.6, 0 + recoil, 11.8 + recoil, 10.2 + bob, 0.8, 5, P.barrel));
        if (isFiring && frame === 0) f.push(...muzzleFlashFaces(3.6, 12.2, 10.2 + bob, 2.8));
    } else if (weaponType === "rocket") {
        // Sleek finned launcher tube
        f.push(...barrelFaces(4.2, -5.5 + recoil, 12.0 + recoil, 13.0 + bob, 1.5, 6, P.graphite, { rEnd: 1.2 }));
        f.push(...boxFaces(4.2, -2.0 + recoil, 12.8 + bob, 3.8, 1.2, 0.9, P.vermilion));
        if (isFiring && frame === 0) f.push(...muzzleFlashFaces(4.2, 12.8, 13.0 + bob, 3.8, "#FF7A59"));
    } else {
        // Engineer sleek kit + plasma cutter torch
        f.push(...boxFaces(-4.2, 0.4, 7.2 + bob, 2.8, 3.8, 3.6, P.vermilion));
        f.push(...barrelFaces(3.8, 0, 7.5, 10.2 + bob, 0.8, 5, P.chrome));
        if (isFiring && frame === 0) f.push(...muzzleFlashFaces(3.8, 8.2, 10.2 + bob, 2.6, P.crystal));
    }
    return f;
}

const MODELS = {
    rifle: (ctx, info) => buildInfantry(info.animation, info.frame, info.frames, { weaponType: "rifle" }),
    rocket: (ctx, info) => buildInfantry(info.animation, info.frame, info.frames, { weaponType: "rocket" }),
    engineer: (ctx, info) => buildInfantry(info.animation, info.frame, info.frames, { weaponType: "engineer" }),

    scout: (ctx, { animation, frame }) => {
        // Ultra-low 1950s record-car dart buggy with sharp nose & twin swept fins
        const isMoving = animation === "move";
        const isFiring = animation === "fire";
        const bounce = isMoving && frame % 2 === 0 ? 0.4 : 0;
        const f = [];
        f.push(...wheels4(9.8, 8.5, -10.5, 4.4, 2.8));
        // Pointed dart wedge fuselage
        f.push(...prismFaces([[-8.5, -14], [8.5, -14], [7.2, 5.5], [0, 20.5], [-7.2, 5.5]], 3.2 + bounce, 5.0, P.hull, { topColor: P.hullTop }));
        // Dorsal racing stripe (team colour) + chrome centre spear
        f.push(...boxFaces(0, -1.5, 8.1 + bounce, 7.6, 15.0, 0.7, P.hullTop, { team: true }));
        f.push(...chromeStrip(-12, 16, 8.6 + bounce, 1.4));
        // Bubble cockpit canopy
        f.push(...domeFaces(0, 1.5, 8.0 + bounce, 4.2, 6.2, 3.6, 2, 7, P.glass));
        f.push(...twinFins(6.8, -6.5, 7.6 + bounce, 5.4, 7.2, true));
        // Twin stubby nose cannons
        const recoil = isFiring && frame === 0 ? -1.8 : 0;
        f.push(...barrelFaces(-2.8, 7 + recoil, 17 + recoil, 8.8 + bounce, 0.85, 5, P.barrel));
        f.push(...barrelFaces(2.8, 7 + recoil, 17 + recoil, 8.8 + bounce, 0.85, 5, P.barrel));
        if (isFiring && frame === 0) {
            f.push(...muzzleFlashFaces(-2.8, 17.8, 8.8 + bounce, 3.2));
            f.push(...muzzleFlashFaces(2.8, 17.8, 8.8 + bounce, 3.2));
        }
        return f;
    },

    apc: (ctx, { animation, frame }) => {
        // Long sleek 6-wheel armoured cruiser transport with swept tailfins
        const isMoving = animation === "move";
        const isFiring = animation === "fire";
        const f = [];
        for (const wy of [12.5, 0, -12.5]) {
            f.push(...axleFaces(-12.5, -9.5, wy, 4.3, 4.3, 7, P.wheel));
            f.push(...axleFaces(9.5, 12.5, wy, 4.3, 4.3, 7, P.wheel));
        }
        f.push(...prismFaces([[-9.5, -18], [9.5, -18], [9.5, 9], [0, 21], [-9.5, 9]], 3.6, 8.4, P.hull, { topColor: P.hullTop }));
        // Sleek dorsal stripe & side fairings (team colour)
        f.push(...boxFaces(0, -4.5, 11.9, 10.5, 14, 0.8, P.hullTop, { team: true }));
        f.push(...boxFaces(-9.8, -1.5, 6.2, 1.0, 17, 3.0, P.hullTop, { team: true }));
        f.push(...boxFaces(9.8, -1.5, 6.2, 1.0, 17, 3.0, P.hullTop, { team: true }));
        f.push(...chromeStrip(-16, 17, 12.5, 1.6));
        f.push(...domeFaces(0, 9.0, 11.6, 5.2, 5.5, 3.2, 2, 7, P.glass));
        f.push(...twinFins(8.0, -9.5, 10.6, 5.0, 7.6, true));
        const recoil = isFiring && frame === 0 ? -1.8 : 0;
        f.push(...boxFaces(0, -2.5, 12.0, 7.0, 7.5, 3.4, P.graphite));
        f.push(...barrelFaces(0, 1.5 + recoil, 15 + recoil, 14.0, 1.0, 5, P.barrel));
        if (isMoving && frame % 2 === 0) f.push(...boxFaces(0, -18.5, 6.5, 8.0, 1.2, 1.8, P.vermilion, { emissive: true }));
        if (isFiring && frame === 0) f.push(...muzzleFlashFaces(0, 16.0, 14.0, 3.8));
        return f;
    },

    "light-tank": (ctx, { animation, frame, frames }) => {
        // Tapered low-slung fast raider tank with angled chevron fenders
        const isMoving = animation === "move";
        const isFiring = animation === "fire";
        const f = [];
        f.push(...tracksFaces(9.8, -1, 31, 4.4, 6.0, { frame, frames, isMoving, color: P.wheel, linkColor: P.link }));
        f.push(...prismFaces([[-8.6, -15.5], [8.6, -15.5], [8.6, 8], [0, 19.5], [-8.6, 8]], 3.2, 5.8, P.hull, { topColor: P.hullTop }));
        f.push(...boxFaces(0, 7.5, 8.9, 10.5, 5.2, 0.7, P.hullTop, { team: true }));
        f.push(...chromeStrip(-14, 15, 9.4, 1.5));
        // Swept low teardrop turret + rear bustle fin
        f.push(...frustumBoxFaces(0, -2.0, 8.8, 12.5, 15.0, 8.5, 10.5, 4.6, P.graphite, { yShift: -1.5, topColor: P.hullTop, teamTop: true }));
        f.push(...twinFins(5.8, -8.5, 8.2, 4.4, 6.2, false));
        const recoil = isFiring && frame === 0 ? -3.0 : isFiring && frame === 1 ? -1.2 : 0;
        f.push(...barrelFaces(0, 3 + recoil, 22 + recoil, 11.4, 1.25, 6, P.barrel));
        if (isFiring && frame === 0) f.push(...muzzleFlashFaces(0, 23.2, 11.4, 4.8));
        return f;
    },

    "main-tank": (ctx, { animation, frame, frames }) => {
        // Low wedge hull, wide-spaced chevron fenders, flat swept turret & bustle fin
        const isMoving = animation === "move";
        const isFiring = animation === "fire";
        const f = [];
        f.push(...tracksFaces(11.8, -1, 37, 4.8, 6.6, { frame, frames, isMoving, color: P.wheel, linkColor: P.link }));
        // Dramatic sharp wedge prow hull
        f.push(...prismFaces([[-10.2, -19], [10.2, -19], [10.2, 9.5], [0, 23.5], [-10.2, 9.5]], 3.6, 6.4, P.hull, { topColor: P.hullTop }));
        // Team-colour racing chevrons & side fairings (~26% coverage)
        f.push(...boxFaces(-12.2, -1.5, 5.2, 1.2, 19, 2.8, P.hullTop, { team: true }));
        f.push(...boxFaces(12.2, -1.5, 5.2, 1.2, 19, 2.8, P.hullTop, { team: true }));
        f.push(...boxFaces(0, 8.8, 9.9, 13.0, 5.6, 0.7, P.hullTop, { team: true }));
        f.push(...chromeStrip(-18, 19, 10.3, 1.8));
        // Sleek swept turret with elongated rear bustle
        f.push(...prismFaces([[-7.2, -12.5], [7.2, -12.5], [6.2, 4.5], [0, 9.5], [-6.2, 4.5]], 9.8, 5.0, P.graphite, { topColor: P.hullTop, teamTop: true }));
        f.push(...boxFaces(0, -13.0, 12.2, 1.6, 6.0, 5.2, P.vermilion));
        f.push(...twinFins(8.5, -10.5, 9.0, 5.8, 7.6, true));
        const recoil = isFiring && frame === 0 ? -3.8 : isFiring && frame === 1 ? -1.6 : 0;
        f.push(...barrelFaces(0, 6.0 + recoil, 29.0 + recoil, 12.6, 1.65, 6, P.barrel));
        f.push(...cylinderFaces(0, 28.0 + recoil, 11.0, 2.0, 1.5, 2.2, 6, P.chrome));
        if (isFiring && frame === 0) f.push(...muzzleFlashFaces(0, 30.8, 12.6, 6.4));
        return f;
    },

    harvester: (ctx, { animation, frame, frames }) => {
        // Fast curved-cowling record-car crystal hauler
        const isMoving = animation === "move";
        const isHarvesting = animation === "harvest";
        const f = [];
        f.push(...tracksFaces(11.5, -1, 35, 4.8, 6.6, { frame, frames, isMoving, color: P.wheel, linkColor: P.link }));
        // Low aero cab nose
        f.push(...prismFaces([[-9.8, -17], [9.8, -17], [9.8, 11], [0, 22], [-9.8, 11]], 3.6, 7.6, P.hull, { topColor: P.hullTop }));
        f.push(...domeFaces(0, 10.5, 10.4, 6.2, 5.6, 3.8, 2, 7, P.glass));
        f.push(...boxFaces(-10.0, 2.5, 6.0, 1.2, 18, 3.4, P.hullTop, { team: true }));
        f.push(...boxFaces(10.0, 2.5, 6.0, 1.2, 18, 3.4, P.hullTop, { team: true }));
        // Sleek tapered crystal pod bay in rear
        f.push(...frustumBoxFaces(0, -7.0, 9.6, 17.5, 19.5, 14.5, 15.5, 7.4, P.graphite));
        const glowLift = isHarvesting ? (frame % 2) * 1.4 : 0;
        f.push(...domeFaces(-3.5, -7.0, 16.0 + glowLift, 3.6, 4.0, 4.0, 2, 5, P.crystal, { emissive: true }));
        f.push(...domeFaces(3.5, -5.5, 16.2 + glowLift * 0.7, 3.4, 3.8, 4.2, 2, 5, P.amber, { emissive: true }));
        // Twin swept intake prongs up front
        const pinch = isHarvesting ? Math.sin((frame / frames) * Math.PI * 2) * 1.8 : 0;
        f.push(...boxFaces(-6.5 + pinch, 20.5, 2.2, 3.2, 6.5, 3.6, P.chrome));
        f.push(...boxFaces(6.5 - pinch, 20.5, 2.2, 3.2, 6.5, 3.6, P.chrome));
        f.push(...twinFins(8.8, -9.5, 9.8, 6.0, 7.6, true));
        return f;
    },

    artillery: (ctx, { animation, frame }) => {
        // Fast half-track rocket-pod artillery chassis
        const isFiring = animation === "fire";
        const f = [];
        f.push(...wheels4(11.0, 12.0, -9.0, 4.5, 3.0));
        f.push(...prismFaces([[-9.5, -18], [9.5, -18], [9.5, 10], [0, 21.5], [-9.5, 10]], 3.6, 6.0, P.hull, { topColor: P.hullTop }));
        f.push(...boxFaces(0, 10.5, 9.4, 12, 5.2, 0.7, P.hullTop, { team: true }));
        f.push(...domeFaces(0, 10.2, 9.2, 5.2, 5.0, 3.4, 2, 7, P.glass));
        f.push(...twinFins(8.6, -11.0, 8.8, 6.2, 7.5, true));
        // Sloped multi-tube streamlined rocket pod rack
        const recoil = isFiring && frame === 0 ? -1.8 : 0;
        const pod = [
            ...boxFaces(0, 0, 0, 13.5, 18.0, 7.0, P.graphite, { teamTop: true }),
            ...barrelFaces(-3.6, -8, 10.5, 3.5, 1.8, 6, P.chrome),
            ...barrelFaces(0, -8, 10.5, 3.5, 1.8, 6, P.chrome),
            ...barrelFaces(3.6, -8, 10.5, 3.5, 1.8, 6, P.chrome),
            ...boxFaces(0, 9.4, 1.2, 12.0, 0.9, 4.6, P.vermilion)
        ];
        f.push(...translateFaces(rotateXFaces(pod, 0.56), 0, -6.0 + recoil, 13.5));
        if (isFiring && frame === 0) {
            f.push(...muzzleFlashFaces(-3.6, 5.5, 22.0, 4.5, "#FF7A59"));
            f.push(...muzzleFlashFaces(3.6, 5.5, 22.0, 4.5, "#FF7A59"));
        }
        return f;
    },

    aa: (ctx, { animation, frame }) => {
        // High-speed wheeled quad-missile interceptor carrier
        const isFiring = animation === "fire";
        const f = [];
        f.push(...wheels4(10.5, 10.0, -10.5, 4.5, 3.0));
        f.push(...prismFaces([[-9.0, -16], [9.0, -16], [9.0, 8], [0, 19.5], [-9.0, 8]], 3.4, 6.2, P.hull, { topColor: P.hullTop }));
        f.push(...boxFaces(0, 8.2, 9.5, 11.5, 4.6, 0.7, P.hullTop, { team: true }));
        f.push(...twinFins(8.0, -9.5, 8.8, 5.4, 6.8, true));
        // Sleek elevated twin missile rail pods
        const rails = [
            ...boxFaces(0, 0, 0, 5.0, 6.5, 4.0, P.graphite),
            ...barrelFaces(-4.8, -5, 12, 2.2, 1.35, 6, P.chrome),
            ...barrelFaces(4.8, -5, 12, 2.2, 1.35, 6, P.chrome),
            ...boxFaces(-4.8, 12.2, 1.0, 2.6, 1.6, 2.4, P.vermilion),
            ...boxFaces(4.8, 12.2, 1.0, 2.6, 1.6, 2.4, P.vermilion)
        ];
        f.push(...translateFaces(rotateXFaces(rails, 0.65), 0, -2.5, 12.0));
        if (isFiring && frame === 0) {
            f.push(...muzzleFlashFaces(-4.8, 7.5, 22.0, 4.2, "#FFAE2B"));
            f.push(...muzzleFlashFaces(4.8, 7.5, 22.0, 4.2, "#FFAE2B"));
        }
        return f;
    },

    "special-1": (ctx, { animation, frame, frames }) => {
        // Stealth Raider / Cloaked Tank: ultra-low faceted optical-baffle hull
        const isMoving = animation === "move";
        const isFiring = animation === "fire";
        const f = [];
        f.push(...tracksFaces(14.5, -1, 41, 4.6, 5.6, { frame, frames, isMoving, color: P.wheel, linkColor: P.graphite }));
        // Wide razor-flat stealth wedge shroud
        f.push(...prismFaces([[-15.5, -21], [15.5, -21], [13.5, 9], [0, 28], [-13.5, 9]], 3.2, 5.2, P.graphite, { topColor: P.hull }));
        // Faceted optical-baffle dorsal plates + team chevrons
        f.push(...boxFaces(-8.5, -2.0, 8.3, 4.2, 18.0, 0.8, P.hullTop, { team: true }));
        f.push(...boxFaces(8.5, -2.0, 8.3, 4.2, 18.0, 0.8, P.hullTop, { team: true }));
        f.push(...chromeStrip(-20, 24, 8.8, 2.0));
        // Recessed low turret dome & shrouded railgun-style high-velocity cannon
        f.push(...frustumBoxFaces(0, -3.5, 8.2, 13.0, 15.0, 8.5, 10.0, 4.2, P.hull, { topColor: P.graphite, teamTop: true }));
        f.push(...twinFins(12.2, -11.5, 7.8, 7.5, 10.0, true));
        const recoil = isFiring && frame === 0 ? -4.2 : isFiring && frame === 1 ? -1.8 : 0;
        f.push(...barrelFaces(0, 4 + recoil, 32 + recoil, 10.4, 1.85, 6, P.barrel));
        f.push(...boxFaces(0, 18 + recoil, 9.6, 4.0, 18.0, 1.4, P.vermilion));
        if (isFiring && frame === 0) f.push(...muzzleFlashFaces(0, 34.0, 10.4, 7.2, "#67E8F9"));
        return f;
    },

    "special-2": (ctx, { animation, frame }) => {
        // Disruptor / Recon Skimmer: record-boat flanker with jamming dish & burst guns
        const isFiring = animation === "fire";
        const hover = Math.sin(frame * 1.4) * 0.6;
        const f = [];
        // Sleek catamaran speed pontoons
        f.push(...prismFaces([[-11.5, -18], [-7.5, -18], [-7.5, 13], [-9.5, 22], [-11.5, 13]], 2.2 + hover, 4.6, P.graphite));
        f.push(...prismFaces([[7.5, -18], [11.5, -18], [11.5, 13], [9.5, 22], [7.5, 13]], 2.2 + hover, 4.6, P.graphite));
        // Central aerodynamic fuselage pod
        f.push(...prismFaces([[-7.5, -14], [7.5, -14], [6.5, 10], [0, 20], [-6.5, 10]], 3.8 + hover, 6.2, P.hull, { topColor: P.hullTop }));
        f.push(...boxFaces(0, 4.0, 9.9 + hover, 9.0, 11.0, 0.7, P.hullTop, { team: true }));
        f.push(...domeFaces(0, 8.5, 9.6 + hover, 4.2, 5.2, 3.0, 2, 7, P.glass));
        // Signal-jammer dorsal disc & chrome mast
        f.push(...cylinderFaces(0, -5.5, 10.0 + hover, 1.4, 1.2, 6.0, 6, P.chrome));
        f.push(...cylinderFaces(0, -5.5, 15.8 + hover, 7.2, 7.2, 1.0, 10, P.vermilion, { emissive: true }));
        f.push(...twinFins(9.5, -10.5, 6.6 + hover, 6.5, 7.8, true));
        const recoil = isFiring && frame === 0 ? -1.8 : 0;
        f.push(...barrelFaces(-9.5, 12 + recoil, 24 + recoil, 5.2 + hover, 1.0, 5, P.barrel));
        f.push(...barrelFaces(9.5, 12 + recoil, 24 + recoil, 5.2 + hover, 1.0, 5, P.barrel));
        if (isFiring && frame === 0) {
            f.push(...muzzleFlashFaces(-9.5, 25.0, 5.2 + hover, 3.8));
            f.push(...muzzleFlashFaces(9.5, 25.0, 5.2 + hover, 3.8));
        }
        return f;
    },

    builder: (ctx, { animation, frame, frames }) => {
        // Sleek aerodynamic mobile command hangar / deployable stealth yard
        const isMoving = animation === "move";
        const isDeploying = animation === "deploy";
        const t = isDeploying ? frame / Math.max(1, frames - 1) : 0;
        const spread = t * 8.0;
        const f = [];
        f.push(...tracksFaces(16.0 + spread * 0.4, -1, 46, 5.4, 7.0, { frame, frames, isMoving, color: P.wheel, linkColor: P.link }));
        // Long low streamlined fuselage with chamfered prow
        f.push(...prismFaces([[-14.5 - spread * 0.2, -25], [14.5 + spread * 0.2, -25], [14.5 + spread * 0.2, 12], [0, 30], [-14.5 - spread * 0.2, 12]], 4.0, 9.6, P.hull, { topColor: P.hullTop }));
        // Team-colour dorsal wingfairing stripes
        f.push(...boxFaces(-10.0, -3.5, 13.5, 4.6, 26.0, 0.9, P.hullTop, { team: true }));
        f.push(...boxFaces(10.0, -3.5, 13.5, 4.6, 26.0, 0.9, P.hullTop, { team: true }));
        f.push(...chromeStrip(-24, 27, 14.0, 2.2));
        // Panoramic command canopy & deploying folding wing arms
        f.push(...domeFaces(0, 12.0, 13.2, 8.2, 9.2, 4.6, 2, 8, P.glass));
        f.push(...boxFaces(-16.0 - spread, -4.0, 5.2, 6.5, 22, 3.0, P.graphite));
        f.push(...boxFaces(16.0 + spread, -4.0, 5.2, 6.5, 22, 3.0, P.graphite));
        f.push(...twinFins(12.2, -14.0, 12.0, 10.0 + t * 4, 11.5, true));
        return f;
    },

    "heavy-tank": (ctx, { animation, frame, frames }) => {
        // Tier 4 Syndicate heavy raider: elongated triple-axle catamaran wedge with twin rail cannons
        const isMoving = animation === "move";
        const isFiring = animation === "fire";
        const f = [];
        f.push(...tracksFaces(16.5, 0, 46, 5.6, 7.6, { frame, frames, isMoving, color: P.wheel, linkColor: P.link }));
        f.push(...prismFaces([[-14.5, -24], [14.5, -24], [13.5, 11], [0, 29], [-13.5, 11]], 4.0, 7.8, P.hull, { topColor: P.hullTop }));
        // Side skirts & crisp team dorsal panels (~28%)
        f.push(...boxFaces(-17.0, -1.5, 5.6, 1.4, 26, 3.8, P.hullTop, { team: true }));
        f.push(...boxFaces(17.0, -1.5, 5.6, 1.4, 26, 3.8, P.hullTop, { team: true }));
        f.push(...boxFaces(0, 11.0, 11.7, 16.0, 7.2, 0.9, P.hullTop, { team: true }));
        f.push(...chromeStrip(-23, 25, 12.1, 2.2));
        // Wide low swept stealth turret with twin high-velocity cannons
        f.push(...prismFaces([[-10.2, -14], [10.2, -14], [9.0, 5], [0, 12], [-9.0, 5]], 11.6, 6.2, P.graphite, { topColor: P.hullTop, teamTop: true }));
        f.push(...twinFins(12.2, -14.0, 10.6, 9.2, 10.6, true));
        const recoil = isFiring && frame === 0 ? -4.8 : isFiring && frame === 1 ? -2.0 : 0;
        for (const bx of [-4.2, 4.2]) {
            f.push(...barrelFaces(bx, 7 + recoil, 36 + recoil, 14.8, 2.1, 6, P.barrel));
            f.push(...boxFaces(bx, 22 + recoil, 14.0, 3.2, 18, 1.4, P.vermilion));
        }
        if (isFiring && frame === 0) {
            f.push(...muzzleFlashFaces(-4.2, 37.8, 14.8, 6.6, "#67E8F9"));
            f.push(...muzzleFlashFaces(4.2, 37.8, 14.8, 6.6, "#67E8F9"));
        }
        return f;
    },

    air: (ctx, { animation, frame }) => {
        // Sleek swept-wing dart interceptor with bubble canopy & twin angled fins
        const isFiring = animation === "fire";
        const f = [];
        const z = 14;
        // Needle dart fuselage
        f.push(...prismFaces([[-4.2, -20], [4.2, -20], [4.2, 8], [0, 26], [-4.2, 8]], z, 5.2, P.hull, { topColor: P.hullTop }));
        f.push(...chromeStrip(-18, 23, z + 5.2, 1.4));
        f.push(...domeFaces(0, 6.5, z + 4.8, 2.8, 6.2, 3.0, 2, 6, P.glass));
        // Swept delta wings (left + right prisms)
        f.push(...prismFaces([[-26, -15], [-3.8, -11], [-3.8, 4], [-26, -9]], z + 1.8, 1.8, P.hullTop));
        f.push(...prismFaces([[3.8, -11], [26, -15], [26, -9], [3.8, 4]], z + 1.8, 1.8, P.hullTop));
        // Wing team flashes
        f.push(...boxFaces(-15.5, -6.5, z + 3.5, 6.5, 7.2, 0.5, P.hullTop, { team: true }));
        f.push(...boxFaces(15.5, -6.5, z + 3.5, 6.5, 7.2, 0.5, P.hullTop, { team: true }));
        f.push(...twinFins(5.8, -11.5, z + 3.0, 7.5, 8.6, true));
        // Afterburner glow pulse
        f.push(...domeFaces(0, -21.0, z + 2.6, 2.6, frame % 2 === 0 ? 4.2 : 2.6, 2.2, 2, 5, P.amber, { emissive: true, full: true, noShadow: true }));
        if (isFiring && frame === 0) {
            f.push(...muzzleFlashFaces(-12, 1.5, z + 1.5, 4.5, "#FF7A59"));
            f.push(...muzzleFlashFaces(12, 1.5, z + 1.5, 4.5, "#FF7A59"));
        }
        return f;
    },

    bomber: (ctx, { animation, frame }) => {
        // Sleek flying-wing delta stealth rocket-bomber (1950s wind-tunnel prototype)
        const isFiring = animation === "fire";
        const f = [];
        const z = 18;
        // Massive clean delta flying wing
        f.push(...prismFaces([[-39, -18], [-12, -22], [12, -22], [39, -18], [39, -12], [0, 24], [-39, -12]], z, 4.6, P.graphite, { topColor: P.hull }));
        // Dorsal fairing hump + panoramic nose cockpit
        f.push(...frustumBoxFaces(0, -2.5, z + 4.4, 15, 28, 10, 22, 4.8, P.hull, { topColor: P.hullTop }));
        f.push(...domeFaces(0, 12.5, z + 4.2, 5.2, 6.5, 3.6, 2, 7, P.glass));
        f.push(...chromeStrip(-20, 21, z + 9.0, 2.0));
        // Crisp team wing bands (~22%)
        f.push(...boxFaces(-22, -9.5, z + 4.5, 9.5, 11.0, 0.5, P.hullTop, { team: true }));
        f.push(...boxFaces(22, -9.5, z + 4.5, 9.5, 11.0, 0.5, P.hullTop, { team: true }));
        // Twin canted wingtip tailfins
        f.push(...twinFins(32, -11.0, z + 3.4, 9.2, 8.8, true));
        // Twin glowing rear turbojet exhausts
        for (const ex of [-9.5, 9.5]) {
            f.push(...domeFaces(ex, -23.0, z + 2.2, 3.2, frame % 2 === 0 ? 5.2 : 3.2, 2.2, 2, 5, P.vermilion, { emissive: true, full: true, noShadow: true }));
        }
        if (isFiring && frame === 0) {
            f.push(...muzzleFlashFaces(0, -4, z - 2.0, 7.0, "#FFAE2B"));
        }
        return f;
    }
};

/** Render a Faction B unit onto `ctx` (used by art/units/b-role/draw.js and cameos). */
export function renderUnit(ctx, info, role) {
    const builder = MODELS[role];
    if (!builder) throw new Error(`Unknown Faction B unit role: ${role}`);
    let faces = builder(ctx, info);

    const isDeath = info.animation === "death";
    const pose = isDeath ? deathPose(info.frame, info.frames) : null;
    if (pose) {
        if (pose.sinkZ) faces = translateFaces(faces, 0, 0, pose.sinkZ);
        if (pose.showFlash) {
            faces.push(...muzzleFlashFaces(0, 0, 10, pose.flashRadius, "#FF6B4A"));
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
