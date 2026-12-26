/**
 * Faction C — Geneva Energetics Commission (`factionC`) 3D low-poly unit models.
 *
 * Identity (DS02, DS13): Experimental tech — Tesla coils, walkers and
 * crystal-powered weapons. Tall vertical silhouettes with open daylight under
 * articulated biped/tripod/quadruped legs, glossy enamel ivory plating, dark
 * wrought-iron trusses, burnished copper induction rings, glazed porcelain
 * insulators, and glowing ozone-blue crystal cores (reserved strictly for
 * emitters, reactors and arcs). Team-colour panels sit cleanly on domed
 * carapaces, walker shoulders and structural fins (20%-35% coverage).
 */

import {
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
    translateFaces
} from "../render3d.js";

const P = Object.freeze({
    ivory: "#DBD4BF",
    ivoryTop: "#EAE4D2",
    iron: "#3B424A",
    dark: "#262B31",
    copper: "#C87643",
    brass: "#D19E4A",
    porcelain: "#E8ECEF",
    glass: "#8AC8D8",
    ozone: "#38BDF8",
    ozoneBright: "#8CE0FF",
    crystal: "#2EE6B8",
    amber: "#FFAE2B"
});

/** Single articulated walker leg from hip (hx, hy, zHip) down to foot pad at z=0. */
function walkerLeg(hx, hy, zHip, spreadX, spreadY, { stepY = 0, footColor = P.iron } = {}) {
    const out = [];
    const kx = hx + spreadX * 0.65;
    const ky = hy + spreadY * 0.45 + stepY * 0.45;
    const kz = zHip * 0.56;
    const fx = hx + spreadX;
    const fy = hy + spreadY + stepY;
    // Hip ball joint
    out.push(...domeFaces(hx, hy, zHip, 2.6, 2.6, 2.4, 2, 6, P.copper, { full: true }));
    // Upper thigh strut
    out.push(...boxFaces((hx + kx) / 2, (hy + ky) / 2, kz, 2.6, 2.6, zHip - kz, P.ivory));
    // Knee actuator joint
    out.push(...domeFaces(kx, ky, kz, 2.2, 2.2, 2.0, 2, 6, P.iron, { full: true }));
    // Lower hydraulic shin
    out.push(...boxFaces((kx + fx) / 2, (ky + fy) / 2, 1.4, 2.2, 2.2, kz - 1.2, P.iron));
    // Grounded circular/flat foot pad
    out.push(...cylinderFaces(fx, fy, 0, 3.6, 2.8, 1.8, 6, footColor));
    return out;
}

/** Stacked ribbed copper/porcelain Tesla induction spire with glowing corona orb. */
function teslaCoil(cx, cy, zBase, height = 10, radius = 3.2, pulse = false) {
    const out = [];
    out.push(...cylinderFaces(cx, cy, zBase, radius * 0.72, radius * 0.58, height, 7, P.porcelain));
    const rings = Math.max(2, Math.round(height / 3.4));
    for (let i = 0; i < rings; i++) {
        const rz = zBase + 1.6 + i * ((height - 2.4) / Math.max(1, rings - 1));
        out.push(...cylinderFaces(cx, cy, rz, radius, radius, 1.1, 8, P.copper));
    }
    const orbR = pulse ? radius * 0.88 : radius * 0.74;
    out.push(...domeFaces(cx, cy, zBase + height + orbR * 0.55, orbR, orbR, orbR, 2, 7, pulse ? P.ozoneBright : P.ozone, {
        emissive: true,
        full: true
    }));
    return out;
}

function buildInfantry(anim, frame, frames, { weaponType }) {
    const isMoving = anim === "move";
    const isProne = anim === "prone";
    const isFiring = anim === "fire";
    const isIdle = anim === "idle";
    const phase = isMoving ? (frame / frames) * Math.PI * 2 : 0;
    const stride = isMoving ? Math.sin(phase) * 3.0 : 0;
    const bob = isIdle ? (frame % 2) * 0.5 : isMoving ? Math.abs(Math.sin(phase)) * 1.0 : 0;
    const f = [];

    if (isProne) {
        f.push(...boxFaces(0, -3.5, 0, 6.4, 11, 3.0, P.ivory, { teamTop: true }));
        f.push(...boxFaces(-2.0, -9.2, 0, 2.2, 4.4, 2.0, P.iron));
        f.push(...boxFaces(2.0, -9.2, 0, 2.2, 4.4, 2.0, P.iron));
        f.push(...domeFaces(0, 3.6, 1.5, 3.4, 3.4, 3.2, 2, 7, P.porcelain, { full: false }));
        f.push(...barrelFaces(2.5, 0, 9.8, 2.0, 0.9, 5, P.copper));
        return f;
    }

    // Insulated dark boots
    f.push(...boxFaces(-2.0, stride, 0, 2.5, 3.2, 5.2, P.dark));
    f.push(...boxFaces(2.0, -stride, 0, 2.5, 3.2, 5.2, P.dark));
    // Ivory lab-security tunic + team shoulder carapace
    f.push(...frustumBoxFaces(0, 0, 4.8 + bob, 8.2, 5.6, 8.0, 5.2, 8.6, P.ivory));
    f.push(...boxFaces(0, 0, 10.6 + bob, 9.8, 5.4, 2.6, P.ivoryTop, { team: true }));
    // Copper capacitor backpack with glowing crystal tip
    f.push(...boxFaces(0, -3.8, 6.6 + bob, 5.8, 3.0, 6.4, P.copper));
    f.push(...domeFaces(0, -3.8, 13.8 + bob, 1.9, 1.9, 2.2, 2, 6, weaponType === "engineer" ? P.crystal : P.ozone, { emissive: true, full: true }));
    // Domed glazed-porcelain insulated helmet
    f.push(...domeFaces(0, 0.3, 13.8 + bob, 3.9, 3.9, 3.8, 2, 8, P.porcelain, { full: true }));
    f.push(...boxFaces(0, 3.6, 14.5 + bob, 3.8, 1.4, 1.8, P.glass, { emissive: true }));

    const recoil = isFiring && frame === 0 ? -1.4 : 0;
    if (weaponType === "rifle") {
        f.push(...barrelFaces(4.0, -0.5 + recoil, 11.2 + recoil, 10.0 + bob, 1.0, 5, P.copper));
        f.push(...domeFaces(4.0, 11.4 + recoil, 10.0 + bob, 1.5, 1.5, 1.5, 2, 5, P.ozoneBright, { emissive: true, full: true }));
        if (isFiring && frame === 0) f.push(...muzzleFlashFaces(4.0, 12.6, 10.0 + bob, 3.2, P.ozoneBright));
    } else if (weaponType === "rocket") {
        // Crystal-lens anti-armour arc projector
        f.push(...barrelFaces(4.6, -5.5 + recoil, 11.5 + recoil, 13.0 + bob, 1.6, 6, P.iron, { rEnd: 2.0 }));
        f.push(...cylinderFaces(4.6, 8.0 + recoil, 11.2 + bob, 2.4, 2.4, 1.0, 6, P.copper));
        f.push(...domeFaces(4.6, 12.0 + recoil, 13.0 + bob, 1.9, 1.9, 1.9, 2, 5, P.ozoneBright, { emissive: true, full: true }));
        if (isFiring && frame === 0) f.push(...muzzleFlashFaces(4.6, 13.2, 13.0 + bob, 4.2, P.ozoneBright));
    } else {
        // Engineer copper calibration wand & glowing crystal kit
        f.push(...boxFaces(-4.6, 0.5, 6.8 + bob, 3.0, 3.8, 3.8, P.copper));
        f.push(...barrelFaces(4.2, -0.5, 7.6, 10.2 + bob, 0.85, 5, P.copper));
        f.push(...domeFaces(4.2, 8.0, 10.2 + bob, 1.7, 1.7, 1.7, 2, 5, P.crystal, { emissive: true, full: true }));
    }
    return f;
}

const MODELS = {
    rifle: (ctx, info) => buildInfantry(info.animation, info.frame, info.frames, { weaponType: "rifle" }),
    rocket: (ctx, info) => buildInfantry(info.animation, info.frame, info.frames, { weaponType: "rocket" }),
    engineer: (ctx, info) => buildInfantry(info.animation, info.frame, info.frames, { weaponType: "engineer" }),

    scout: (ctx, { animation, frame, frames }) => {
        // Nimble tripod strider walker with bulbous glass cockpit dome
        const isMoving = animation === "move";
        const isFiring = animation === "fire";
        const pulse = animation === "idle" && frame % 2 === 1;
        const phase = isMoving ? (frame / frames) * Math.PI * 2 : 0;
        const s1 = isMoving ? Math.sin(phase) * 4.5 : 0;
        const f = [];
        f.push(...walkerLeg(0, 6.5, 11.5, 0, 5.5, { stepY: s1 }));
        f.push(...walkerLeg(-5.5, -5.0, 11.5, -5.5, -4.5, { stepY: -s1 * 0.7 }));
        f.push(...walkerLeg(5.5, -5.0, 11.5, 5.5, -4.5, { stepY: s1 * 0.7 }));
        // Compact domed lab pod
        f.push(...cylinderFaces(0, 0, 10.2, 9.0, 8.2, 5.8, 8, P.ivory));
        f.push(...domeFaces(0, 0.5, 15.8, 8.0, 8.5, 5.6, 2, 8, P.ivoryTop, { team: true }));
        f.push(...domeFaces(0, 5.5, 14.5, 4.6, 3.8, 3.8, 2, 7, P.glass, { full: true }));
        f.push(...teslaCoil(0, -4.5, 19.5, 6.5, 2.2, pulse));
        // Underslung arc emitter
        const recoil = isFiring && frame === 0 ? -1.8 : 0;
        f.push(...barrelFaces(0, 5 + recoil, 17 + recoil, 11.2, 1.15, 5, P.copper));
        if (isFiring && frame === 0) f.push(...muzzleFlashFaces(0, 18.0, 11.2, 3.8, P.ozoneBright));
        return f;
    },

    apc: (ctx, { animation, frame, frames }) => {
        // Elevated quadruped troop carrier with glass observation bay & copper arch rails
        const isMoving = animation === "move";
        const isFiring = animation === "fire";
        const pulse = animation === "idle" && frame % 2 === 1;
        const phase = isMoving ? (frame / frames) * Math.PI * 2 : 0;
        const st = isMoving ? Math.sin(phase) * 3.8 : 0;
        const f = [];
        f.push(...walkerLeg(-8.5, 8.5, 11.0, -4.2, 2.5, { stepY: st }));
        f.push(...walkerLeg(8.5, -8.5, 11.0, 4.2, -2.5, { stepY: st }));
        f.push(...walkerLeg(8.5, 8.5, 11.0, 4.2, 2.5, { stepY: -st }));
        f.push(...walkerLeg(-8.5, -8.5, 11.0, -4.2, -2.5, { stepY: -st }));
        // Tall curved enamel carrier hull
        f.push(...frustumBoxFaces(0, -0.5, 9.5, 19, 29, 16, 25, 9.5, P.ivory, { topColor: P.ivoryTop }));
        f.push(...boxFaces(0, -2.5, 18.8, 13.5, 11.5, 0.9, P.ivoryTop, { team: true }));
        f.push(...boxFaces(0, 13.5, 13.0, 11.5, 2.2, 3.2, P.glass));
        f.push(...teslaCoil(-6.2, -10.5, 18.2, 6.2, 2.1, pulse));
        f.push(...teslaCoil(6.2, -10.5, 18.2, 6.2, 2.1, pulse));
        const recoil = isFiring && frame === 0 ? -1.8 : 0;
        f.push(...barrelFaces(0, 10 + recoil, 20 + recoil, 15.2, 1.15, 5, P.copper));
        if (isFiring && frame === 0) f.push(...muzzleFlashFaces(0, 21.0, 15.2, 3.8, P.ozoneBright));
        return f;
    },

    "light-tank": (ctx, { animation, frame, frames }) => {
        // Agile biped skirmisher walker with shoulder coil & arc carbine
        const isMoving = animation === "move";
        const isFiring = animation === "fire";
        const pulse = animation === "idle" && frame % 2 === 1;
        const phase = isMoving ? (frame / frames) * Math.PI * 2 : 0;
        const st = isMoving ? Math.sin(phase) * 4.5 : 0;
        const f = [];
        f.push(...walkerLeg(-7.2, 0, 13.0, -3.5, 0, { stepY: st }));
        f.push(...walkerLeg(7.2, 0, 13.0, 3.5, 0, { stepY: -st }));
        f.push(...cylinderFaces(0, 0, 11.5, 9.2, 8.6, 4.0, 8, P.iron));
        f.push(...frustumBoxFaces(0, 0.5, 15.0, 16, 17, 13, 13, 7.6, P.ivory, { topColor: P.ivoryTop }));
        f.push(...boxFaces(0, 1.5, 22.4, 10.5, 8.5, 0.9, P.ivoryTop, { team: true }));
        f.push(...domeFaces(0, 6.2, 18.5, 4.2, 3.2, 2.8, 2, 7, P.glass, { full: true }));
        f.push(...teslaCoil(0, -6.0, 21.8, 7.5, 2.4, pulse));
        const recoil = isFiring && frame === 0 ? -2.6 : 0;
        f.push(...barrelFaces(6.8, 1 + recoil, 20 + recoil, 17.5, 1.5, 6, P.copper));
        f.push(...domeFaces(6.8, 20.4 + recoil, 17.5, 1.9, 1.9, 1.9, 2, 6, P.ozoneBright, { emissive: true, full: true }));
        if (isFiring && frame === 0) f.push(...muzzleFlashFaces(6.8, 22.2, 17.5, 4.8, P.ozoneBright));
        return f;
    },

    "main-tank": (ctx, { animation, frame, frames }) => {
        // Signature biped combat walker: domed torso, copper coil drums, twin-ring emitter cannon
        const isMoving = animation === "move";
        const isFiring = animation === "fire";
        const pulse = animation === "idle" && frame % 2 === 1;
        const phase = isMoving ? (frame / frames) * Math.PI * 2 : 0;
        const st = isMoving ? Math.sin(phase) * 5.0 : 0;
        const bob = isMoving ? Math.abs(Math.sin(phase)) * 1.4 : 0;
        const f = [];
        // Strong biped articulated walker legs
        f.push(...walkerLeg(-8.8, 0, 14.5 + bob, -4.4, 0, { stepY: st }));
        f.push(...walkerLeg(8.8, 0, 14.5 + bob, 4.4, 0, { stepY: -st }));
        // Iron waist swivel gimbal
        f.push(...cylinderFaces(0, 0, 13.0 + bob, 9.8, 9.0, 3.6, 8, P.iron));
        // Rounded enamel ivory torso carapace with clean team-colour shoulder hood (~28%)
        f.push(...domeFaces(0, 0, 16.0 + bob, 12.2, 13.0, 9.8, 3, 8, P.ivory));
        f.push(...boxFaces(0, 1.5, 23.2 + bob, 14.5, 11.0, 1.4, P.ivoryTop, { team: true }));
        f.push(...boxFaces(-10.5, 0, 17.5 + bob, 2.4, 12.5, 4.6, P.ivoryTop, { team: true }));
        f.push(...boxFaces(10.5, 0, 17.5 + bob, 2.4, 12.5, 4.6, P.ivoryTop, { team: true }));
        // Rear twin copper induction coil stacks
        f.push(...teslaCoil(-6.5, -9.0, 20.5 + bob, 8.8, 2.8, pulse));
        f.push(...teslaCoil(6.5, -9.0, 20.5 + bob, 8.8, 2.8, pulse));
        // Viewport dome + twin-ring crystal emitter cannon
        f.push(...domeFaces(0, 9.5, 19.2 + bob, 4.8, 3.5, 3.0, 2, 7, P.glass, { full: true }));
        const recoil = isFiring && frame === 0 ? -3.4 : isFiring && frame === 1 ? -1.4 : 0;
        f.push(...barrelFaces(0, 7 + recoil, 27 + recoil, 15.8 + bob, 1.85, 6, P.iron));
        f.push(...cylinderFaces(0, 18 + recoil, 13.6 + bob, 3.2, 3.2, 1.4, 7, P.copper));
        f.push(...cylinderFaces(0, 23 + recoil, 13.6 + bob, 3.6, 3.6, 1.4, 7, P.copper));
        f.push(...domeFaces(0, 27.6 + recoil, 15.8 + bob, 2.4, 2.4, 2.4, 2, 6, pulse ? P.ozoneBright : P.ozone, { emissive: true, full: true }));
        if (isFiring && frame === 0) f.push(...muzzleFlashFaces(0, 29.8, 15.8 + bob, 6.4, P.ozoneBright));
        return f;
    },

    harvester: (ctx, { animation, frame, frames }) => {
        // Quad-leg crystal-extractor rig with glowing containment sphere
        const isMoving = animation === "move";
        const isHarvesting = animation === "harvest";
        const pulse = animation === "idle" && frame % 2 === 1;
        const phase = isMoving ? (frame / frames) * Math.PI * 2 : 0;
        const st = isMoving ? Math.sin(phase) * 3.8 : 0;
        const f = [];
        f.push(...walkerLeg(-9.5, 9.0, 11.5, -4.5, 3.0, { stepY: st }));
        f.push(...walkerLeg(9.5, -9.0, 11.5, 4.5, -3.0, { stepY: st }));
        f.push(...walkerLeg(9.5, 9.0, 11.5, 4.5, 3.0, { stepY: -st }));
        f.push(...walkerLeg(-9.5, -9.0, 11.5, -4.5, -3.0, { stepY: -st }));
        f.push(...boxFaces(0, 0, 10.2, 20, 28, 7.6, P.ivory));
        f.push(...boxFaces(0, 8.5, 17.5, 14.5, 8.5, 1.0, P.ivoryTop, { team: true }));
        // Rear glass crystal containment globe
        const lift = isHarvesting ? (frame % 2) * 1.4 : 0;
        f.push(...cylinderFaces(0, -6.5, 17.5, 8.8, 8.8, 2.2, 8, P.copper));
        f.push(...domeFaces(0, -6.5, 22.8 + lift, 7.2, 7.2, 6.8, 3, 8, pulse || isHarvesting ? P.ozoneBright : P.crystal, { emissive: true, full: true }));
        f.push(...cylinderFaces(0, -6.5, 29.0, 8.2, 6.5, 1.4, 8, P.copper));
        // Magnetic extraction prongs up front
        f.push(...barrelFaces(-6.2, 12, 22, 11.8, 1.35, 5, P.copper));
        f.push(...barrelFaces(6.2, 12, 22, 11.8, 1.35, 5, P.copper));
        if (isHarvesting) {
            f.push(...muzzleFlashFaces(0, 22, 11.8, 3.6, P.crystal));
        }
        return f;
    },

    artillery: (ctx, { animation, frame }) => {
        // Elevated tripod siege platform unfolding vertical crystal-focusing rings
        const isFiring = animation === "fire";
        const pulse = animation === "idle" && frame % 2 === 1;
        const f = [];
        f.push(...walkerLeg(0, 9.5, 13.5, 0, 7.5));
        f.push(...walkerLeg(-9.5, -8.5, 13.5, -6.0, -5.0));
        f.push(...walkerLeg(9.5, -8.5, 13.5, 6.0, -5.0));
        f.push(...cylinderFaces(0, 0, 11.5, 11.5, 10.2, 4.6, 8, P.iron));
        f.push(...boxFaces(0, -2.5, 16.0, 17.5, 19.0, 5.2, P.ivory, { teamTop: true }));
        f.push(...teslaCoil(0, -10.5, 20.5, 10.5, 3.0, pulse));
        // Tall elevated crystal-focusing emitter cannon
        const recoil = isFiring && frame === 0 ? -3.0 : 0;
        const emitter = [
            ...barrelFaces(0, -4, 24, 0, 2.0, 6, P.copper),
            ...cylinderFaces(0, 9, -2.5, 4.2, 4.2, 1.8, 8, P.ivory),
            ...cylinderFaces(0, 16, -2.5, 4.8, 4.8, 1.8, 8, P.copper),
            ...domeFaces(0, 24.5, 0, 3.0, 3.0, 3.0, 2, 7, P.ozoneBright, { emissive: true, full: true })
        ];
        f.push(...translateFaces(rotateXFaces(emitter, 0.56), 0, -2.0 + recoil * 0.5, 19.0));
        if (isFiring && frame === 0) f.push(...muzzleFlashFaces(0, 19, 32, 7.5, P.ozoneBright));
        return f;
    },

    aa: (ctx, { animation, frame, frames }) => {
        // Agile tripod anti-air arc pylon with spinning copper dish ring
        const isMoving = animation === "move";
        const isFiring = animation === "fire";
        const pulse = animation === "idle" && frame % 2 === 1;
        const phase = isMoving ? (frame / frames) * Math.PI * 2 : 0;
        const st = isMoving ? Math.sin(phase) * 3.8 : 0;
        const f = [];
        f.push(...walkerLeg(0, 8.0, 12.0, 0, 5.5, { stepY: st }));
        f.push(...walkerLeg(-8.0, -6.5, 12.0, -4.8, -4.0, { stepY: -st * 0.8 }));
        f.push(...walkerLeg(8.0, -6.5, 12.0, 4.8, -4.0, { stepY: st * 0.8 }));
        f.push(...cylinderFaces(0, 0, 11.0, 9.5, 8.2, 5.2, 8, P.ivory));
        f.push(...boxFaces(0, 0, 16.0, 11.5, 11.5, 1.0, P.ivoryTop, { team: true }));
        f.push(...teslaCoil(0, 0, 17.0, 13.0, 3.4, pulse || isFiring));
        if (isFiring && frame === 0) f.push(...muzzleFlashFaces(0, 0, 34, 6.2, P.ozoneBright));
        return f;
    },

    "special-1": (ctx, { animation, frame, frames }) => {
        // Towering Heavy Arc Walker: quad-legged laboratory colossus with twin oversized Tesla coils
        const isMoving = animation === "move";
        const isFiring = animation === "fire";
        const pulse = animation === "idle" && frame % 2 === 1;
        const phase = isMoving ? (frame / frames) * Math.PI * 2 : 0;
        const st = isMoving ? Math.sin(phase) * 5.2 : 0;
        const f = [];
        f.push(...walkerLeg(-12.5, 11.0, 17.5, -6.2, 4.5, { stepY: st, footColor: P.copper }));
        f.push(...walkerLeg(12.5, -11.0, 17.5, 6.2, -4.5, { stepY: st, footColor: P.copper }));
        f.push(...walkerLeg(12.5, 11.0, 17.5, 6.2, 4.5, { stepY: -st, footColor: P.copper }));
        f.push(...walkerLeg(-12.5, -11.0, 17.5, -6.2, -4.5, { stepY: -st, footColor: P.copper }));
        // Open dark iron truss core + arched ivory lab carapace
        f.push(...boxFaces(0, 0, 15.5, 22, 24, 5.5, P.iron));
        f.push(...domeFaces(0, 0, 20.5, 14.5, 15.5, 10.5, 3, 8, P.ivory));
        f.push(...boxFaces(0, 2.5, 28.8, 17.5, 12.5, 1.4, P.ivoryTop, { team: true }));
        f.push(...boxFaces(-13.0, 0, 21.8, 2.6, 15.0, 5.0, P.ivoryTop, { team: true }));
        f.push(...boxFaces(13.0, 0, 21.8, 2.6, 15.0, 5.0, P.ivoryTop, { team: true }));
        // Twin oversized shoulder Tesla coils
        f.push(...teslaCoil(-12.2, -3.5, 24.5, 15.0, 4.2, pulse || isFiring));
        f.push(...teslaCoil(12.2, -3.5, 24.5, 15.0, 4.2, pulse || isFiring));
        f.push(...domeFaces(0, 12.0, 23.0, 5.6, 4.0, 3.6, 2, 7, P.glass, { full: true }));
        if (isFiring && frame === 0) {
            f.push(...muzzleFlashFaces(-12.2, -3.5, 42.5, 7.2, P.ozoneBright));
            f.push(...muzzleFlashFaces(12.2, -3.5, 42.5, 7.2, P.ozoneBright));
        }
        return f;
    },

    "special-2": (ctx, { animation, frame, frames }) => {
        // Delicate Crystal Beam Rig: gimballed glowing crystal lens projector on agile tripod
        const isMoving = animation === "move";
        const isFiring = animation === "fire";
        const pulse = animation === "idle" && frame % 2 === 1;
        const phase = isMoving ? (frame / frames) * Math.PI * 2 : 0;
        const st = isMoving ? Math.sin(phase) * 4.0 : 0;
        const f = [];
        f.push(...walkerLeg(0, 9.0, 13.0, 0, 6.0, { stepY: st }));
        f.push(...walkerLeg(-9.0, -7.5, 13.0, -5.2, -4.5, { stepY: -st * 0.7 }));
        f.push(...walkerLeg(9.0, -7.5, 13.0, 5.2, -4.5, { stepY: st * 0.7 }));
        f.push(...cylinderFaces(0, 0, 11.5, 10.0, 8.8, 4.2, 8, P.ivory));
        f.push(...boxFaces(0, -1.5, 15.6, 13.0, 13.0, 1.0, P.ivoryTop, { team: true }));
        // Open gimbal truss supporting large glowing crystal lens
        f.push(...boxFaces(-6.2, 0, 16.0, 2.2, 3.2, 11.0, P.copper));
        f.push(...boxFaces(6.2, 0, 16.0, 2.2, 3.2, 11.0, P.copper));
        f.push(...cylinderFaces(0, 1.5, 22.0, 6.8, 6.8, 2.2, 10, P.iron));
        f.push(...domeFaces(0, 5.0, 23.0, 4.8, 4.8, 4.8, 3, 8, pulse || isFiring ? P.ozoneBright : P.crystal, { emissive: true, full: true }));
        f.push(...barrelFaces(0, 6.5, 22.0, 23.0, 1.6, 6, P.copper));
        if (isFiring && frame === 0) f.push(...muzzleFlashFaces(0, 23.5, 23.0, 6.8, P.ozoneBright));
        return f;
    },

    builder: (ctx, { animation, frame, frames }) => {
        // Towering Mobile Laboratory Yard Walker with gantry arch & crystal core
        const isMoving = animation === "move";
        const isDeploying = animation === "deploy";
        const pulse = animation === "idle" && frame % 2 === 1;
        const t = isDeploying ? frame / Math.max(1, frames - 1) : 0;
        const spread = t * 8.0;
        const phase = isMoving ? (frame / frames) * Math.PI * 2 : 0;
        const st = isMoving ? Math.sin(phase) * 4.5 : 0;
        const f = [];
        f.push(...walkerLeg(-13.5 - spread * 0.5, 11.5, 16.5, -5.8, 4.2, { stepY: st, footColor: P.copper }));
        f.push(...walkerLeg(13.5 + spread * 0.5, -11.5, 16.5, 5.8, -4.2, { stepY: st, footColor: P.copper }));
        f.push(...walkerLeg(13.5 + spread * 0.5, 11.5, 16.5, 5.8, 4.2, { stepY: -st, footColor: P.copper }));
        f.push(...walkerLeg(-13.5 - spread * 0.5, -11.5, 16.5, -5.8, -4.2, { stepY: -st, footColor: P.copper }));
        f.push(...frustumBoxFaces(0, 0, 14.5, 25 + spread * 0.5, 30, 22, 26, 9.5, P.ivory, { topColor: P.ivoryTop }));
        f.push(...boxFaces(0, 9.5, 23.8, 17.5, 8.5, 1.0, P.ivoryTop, { team: true }));
        f.push(...boxFaces(-12.0, -2.5, 17.2, 2.2, 16.0, 5.0, P.ivoryTop, { team: true }));
        f.push(...boxFaces(12.0, -2.5, 17.2, 2.2, 16.0, 5.0, P.ivoryTop, { team: true }));
        // Central crystal dynamo dome + twin gantry coil spires
        f.push(...domeFaces(0, -3.0, 24.5 + t * 3, 7.2, 7.2, 6.2, 3, 8, pulse ? P.ozoneBright : P.ozone, { emissive: true, full: true }));
        f.push(...teslaCoil(-9.5, -9.5, 22.8, 11.5 + t * 4, 3.0, pulse));
        f.push(...teslaCoil(9.5, -9.5, 22.8, 11.5 + t * 4, 3.0, pulse));
        return f;
    },

    "heavy-tank": (ctx, { animation, frame, frames }) => {
        // Tier 4 Experimental Colossus Walker: quad heavy legs + domed reactor + twin heavy beam/arc cannons
        const isMoving = animation === "move";
        const isFiring = animation === "fire";
        const pulse = animation === "idle" && frame % 2 === 1;
        const phase = isMoving ? (frame / frames) * Math.PI * 2 : 0;
        const st = isMoving ? Math.sin(phase) * 5.0 : 0;
        const f = [];
        f.push(...walkerLeg(-14.0, 12.0, 17.0, -6.5, 4.5, { stepY: st, footColor: P.copper }));
        f.push(...walkerLeg(14.0, -12.0, 17.0, 6.5, -4.5, { stepY: st, footColor: P.copper }));
        f.push(...walkerLeg(14.0, 12.0, 17.0, 6.5, 4.5, { stepY: -st, footColor: P.copper }));
        f.push(...walkerLeg(-14.0, -12.0, 17.0, -6.5, -4.5, { stepY: -st, footColor: P.copper }));
        f.push(...boxFaces(0, 0, 15.0, 26, 28, 6.0, P.iron));
        f.push(...domeFaces(0, -1.0, 20.5, 16.0, 17.0, 11.2, 3, 9, P.ivory));
        f.push(...boxFaces(0, 2.5, 29.8, 19.0, 13.0, 1.5, P.ivoryTop, { team: true }));
        f.push(...boxFaces(-14.2, -1.0, 22.0, 2.6, 17.0, 5.2, P.ivoryTop, { team: true }));
        f.push(...boxFaces(14.2, -1.0, 22.0, 2.6, 17.0, 5.2, P.ivoryTop, { team: true }));
        // Rear central power spire + flanking crystal orbs
        f.push(...teslaCoil(0, -11.5, 26.5, 14.5, 4.2, pulse || isFiring));
        // Twin massive ringed crystal-arc cannons
        const recoil = isFiring && frame === 0 ? -4.2 : isFiring && frame === 1 ? -1.8 : 0;
        for (const bx of [-7.5, 7.5]) {
            f.push(...barrelFaces(bx, 6 + recoil, 33 + recoil, 19.5, 2.5, 6, P.iron));
            f.push(...cylinderFaces(bx, 20 + recoil, 16.8, 3.8, 3.8, 1.6, 7, P.copper));
            f.push(...cylinderFaces(bx, 27 + recoil, 16.8, 4.2, 4.2, 1.6, 7, P.copper));
            f.push(...domeFaces(bx, 33.8 + recoil, 19.5, 2.9, 2.9, 2.9, 2, 6, P.ozoneBright, { emissive: true, full: true }));
        }
        if (isFiring && frame === 0) {
            f.push(...muzzleFlashFaces(-7.5, 36.2, 19.5, 7.2, P.ozoneBright));
            f.push(...muzzleFlashFaces(7.5, 36.2, 19.5, 7.2, P.ozoneBright));
        }
        return f;
    },

    air: (ctx, { animation, frame }) => {
        // Twin-ducted-rotor experimental gyro-craft carrying slung copper discharge coil
        const isFiring = animation === "fire";
        const f = [];
        const z = 14;
        // Glossy ivory central egg-pod hull
        f.push(...domeFaces(0, 2, z + 3.5, 8.2, 15.5, 6.2, 3, 8, P.ivory, { full: true }));
        f.push(...domeFaces(0, 12.5, z + 4.5, 5.2, 5.5, 4.2, 2, 7, P.glass, { full: true }));
        f.push(...boxFaces(0, -1.5, z + 9.2, 9.5, 11.0, 1.2, P.ivoryTop, { team: true }));
        // Crossbar truss + twin ducted fan shrouds
        f.push(...boxFaces(0, 1.0, z + 3.8, 36, 4.2, 2.2, P.iron));
        for (const side of [-1, 1]) {
            const rx = side * 18.5;
            f.push(...cylinderFaces(rx, 1.0, z + 2.6, 9.2, 9.2, 3.6, 10, P.copper, { capTop: false, capBottom: false }));
            f.push(...cylinderFaces(rx, 1.0, z + 3.2, 7.4, 7.4, 2.2, 8, P.ivoryTop, { team: true, capTop: true }));
            // Spinning rotor cross-blade inside duct
            const spin = frame % 2 === 0;
            f.push(...boxFaces(rx, 1.0, z + 5.2, spin ? 14.2 : 2.6, spin ? 2.6 : 14.2, 0.9, P.iron, { noShadow: true }));
        }
        // Rear tail stabilizer fin + slung glowing discharge coil
        f.push(...prismFaces([[-1.4, -21], [1.4, -21], [1.4, -12], [-1.4, -12]], z + 2.0, 9.0, P.copper));
        f.push(...domeFaces(0, -1.0, z - 1.5, 3.6, 3.6, 3.6, 2, 6, P.ozoneBright, { emissive: true, full: true }));
        if (isFiring && frame === 0) f.push(...muzzleFlashFaces(0, 2, z - 4.5, 6.2, P.ozoneBright));
        return f;
    },

    bomber: (ctx, { animation, frame }) => {
        // Rigid 1950s laboratory sky-dreadnought airship wrapped in copper induction bands
        const isFiring = animation === "fire";
        const f = [];
        const z = 19;
        // Monumental streamlined dirigible envelope
        f.push(...domeFaces(0, 0, z + 7.5, 16.5, 37.5, 13.5, 3, 10, P.ivory, { full: true }));
        // Graduated copper induction rings girdling the envelope
        for (const ry of [-18, -6, 6, 18]) {
            const scaleR = ry === -18 || ry === 18 ? 13.6 : 16.9;
            f.push(...cylinderFaces(0, ry - 1.2, z + 7.5 - scaleR * 0.25, scaleR, scaleR, 2.4, 10, P.copper, { capTop: false, capBottom: false }));
        }
        // Crisp dorsal team stripe & broad cruciform fins
        f.push(...boxFaces(0, 0, z + 19.8, 12.0, 32.0, 1.4, P.ivoryTop, { team: true }));
        f.push(...boxFaces(0, -25.0, z + 6.5, 48.0, 11.5, 2.2, P.ivoryTop, { team: true }));
        f.push(...boxFaces(0, -25.0, z + 4.5, 2.8, 14.0, 20.0, P.copper));
        // Underslung glass/iron gondola carrying glowing crystal payload
        f.push(...boxFaces(0, 4.0, z - 6.5, 10.5, 24.0, 6.8, P.iron));
        f.push(...domeFaces(0, 14.5, z - 3.0, 4.6, 5.2, 3.6, 2, 7, P.glass, { full: true }));
        f.push(...domeFaces(0, -3.5, z - 7.5, 4.4, 4.4, 4.4, 2, 6, frame % 2 === 0 ? P.ozoneBright : P.ozone, { emissive: true, full: true }));
        if (isFiring && frame === 0) f.push(...muzzleFlashFaces(0, -3.5, z - 11.0, 8.5, P.ozoneBright));
        return f;
    }
};

/** Render a Faction C unit onto `ctx` (used by art/units/c-role/draw.js and cameos). */
export function renderUnit(ctx, info, role) {
    const builder = MODELS[role];
    if (!builder) throw new Error(`Unknown Faction C unit role: ${role}`);
    let faces = builder(ctx, info);

    const isDeath = info.animation === "death";
    const pose = isDeath ? deathPose(info.frame, info.frames) : null;
    if (pose) {
        if (pose.sinkZ) faces = translateFaces(faces, 0, 0, pose.sinkZ);
        if (pose.showFlash) {
            faces.push(...muzzleFlashFaces(0, 0, 14, pose.flashRadius, P.ozoneBright));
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
