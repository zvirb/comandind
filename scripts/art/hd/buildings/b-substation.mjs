/**
 * Faction B NALF Pole Transformers (GB-B22, sprite id `b-substation`, 2x2 tiles, headroom 1.8).
 * 1950s look: Three drum transformers on a timber frame, a switch box and a hand-painted warning sign.
 * - Exact 2x2 dusty gravel pad bordered by rough tarred timber fence posts and wire
 *   rails with a front gate opening.
 * - Bolted creosote-tarred timber H-frame platform elevating three cylindrical
 *   grey/weathered-iron drum pole transformers with white/green-glass porcelain bushings.
 * - Overhead timber wire-arrival gantry cross-arm (`y = 1.06`) with porcelain/glass
 *   suspension insulators hanging at `y = 0.80` (>= 27 px up, well above the 14 px min)
 *   and conductor drops to the three drum transformers.
 * - Front sheet-metal knife-switch cabinet with team-marked door panel, heavy cable drops,
 *   a hand-painted white-and-red warning signboard on wooden stakes, and prominent status
 *   lamps: clearly lit in `idle`/`active`, completely OFF (`emissiveIntensity = 0`, dark
 *   unlit glass) in `unpowered` per GB-B22 Do item 6.
 */
import {
    Z_DEPTH_SCALE,
    createGroundPlate,
    createScaffoldGroup,
    createDamageScorchGroup,
    createRubbleGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

function createWarningSignMaterial(THREE) {
    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 96;
    const ctx = canvas.getContext("2d");
    // Weathered cream/white painted board
    ctx.fillStyle = "#EAE3D0";
    ctx.fillRect(0, 0, 128, 96);
    // Hand-painted red border
    ctx.strokeStyle = "#B63226";
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, 118, 86);
    // Red top header bar
    ctx.fillStyle = "#B63226";
    ctx.fillRect(10, 10, 108, 24);
    // Bold hand-painted warning stripes / lightning glyph
    ctx.fillStyle = "#1E1D1B";
    ctx.beginPath();
    ctx.moveTo(68, 40);
    ctx.lineTo(48, 66);
    ctx.lineTo(64, 66);
    ctx.lineTo(54, 86);
    ctx.lineTo(82, 58);
    ctx.lineTo(66, 58);
    ctx.closePath();
    ctx.fill();
    // Side hazard ticks
    ctx.fillStyle = "#B63226";
    ctx.fillRect(20, 48, 16, 8);
    ctx.fillRect(92, 48, 16, 8);
    ctx.fillRect(20, 66, 16, 8);
    ctx.fillRect(92, 66, 16, 8);
    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map, roughness: 0.78, metalness: 0.05 });
}

export function buildBuilding(THREE, materials, { widthTiles = 2, heightTiles = 2, palette }) {
    const pal = palette || materials.PALETTES.nod;
    const { markTeam } = materials;

    const tarWood = materials.createArmorMaterial("#583E2B", { seed: 2221, seamCount: 4, rivetDensity: 0.08, wear: 0.45 });
    const plankWood = materials.createArmorMaterial("#75543B", { seed: 2222, seamCount: 3, rivetDensity: 0.12, wear: 0.40 });
    const drumGrey = materials.createArmorMaterial("#626668", { seed: 2223, seamCount: 2, rivetDensity: 0.30, wear: 0.42 });
    const drumRust = materials.createArmorMaterial("#6F5444", { seed: 2224, seamCount: 2, rivetDensity: 0.28, wear: 0.48 });
    const iron = materials.createMetalMaterial("#343536", { seed: 2225, roughness: 0.62, metalness: 0.64 });
    const wireSteel = materials.createMetalMaterial("#7E848A", { seed: 2226, roughness: 0.48, metalness: 0.70 });
    const teamPaint = materials.createArmorMaterial(pal.accent || "#B82929", { seed: 2227, seamCount: 1, rivetDensity: 0.15, wear: 0.28 });
    const porcelain = materials.createArmorMaterial("#ECE8DC", { seed: 2228, seamCount: 0, rivetDensity: 0, wear: 0.12 });
    const glassIns = new THREE.MeshStandardMaterial({ color: "#6FA892", roughness: 0.22, metalness: 0.15 });
    const warnSignMat = createWarningSignMaterial(THREE);

    // Live vs unpowered glass indicator lamps (explicitly darkened when unpowered!)
    const amberLampMat = new THREE.MeshStandardMaterial({
        color: "#FFB838",
        emissive: new THREE.Color("#FF9E1B"),
        emissiveIntensity: 1.9,
        roughness: 0.22,
        metalness: 0.08
    });
    const greenLampMat = new THREE.MeshStandardMaterial({
        color: "#52E86E",
        emissive: new THREE.Color("#29C94B"),
        emissiveIntensity: 1.9,
        roughness: 0.22,
        metalness: 0.08
    });

    const UP = new THREE.Vector3(0, 1, 0);
    function makeRod(parent, a, b, rBot, rTop, mat, segs = 7) {
        const va = new THREE.Vector3(a[0], a[1], a[2]);
        const vb = new THREE.Vector3(b[0], b[1], b[2]);
        const dir = vb.clone().sub(va);
        const len = dir.length();
        if (len < 1e-4) return null;
        const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, len, segs), mat);
        m.position.copy(va.add(vb).multiplyScalar(0.5));
        m.quaternion.setFromUnitVectors(UP, dir.normalize());
        parent.add(m);
        return m;
    }

    const root = new THREE.Group();
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#655A4C",
        curbColor: "#2E2822",
        seed: 2220
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullW = widthTiles;
    const fullD = heightTiles * Z_DEPTH_SCALE;
    const fx = fullW * 0.5 - 0.14;
    const fz = fullD * 0.5 - 0.16;

    // --- Rough Timber-Post & Wire Perimeter Fence (front gate opening) ---
    const fencePosts = [
        [-fx, -fz], [0, -fz], [fx, -fz],
        [-fx, 0], [fx, 0],
        [-fx, fz], [-0.30, fz], [0.30, fz], [fx, fz]
    ];
    for (const [px, pz] of fencePosts) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.36, 7), tarWood);
        post.position.set(px, 0.28, pz);
        body.add(post);
    }
    const fenceSpans = [
        [[-fx, -fz], [fx, -fz]],
        [[-fx, -fz], [-fx, fz]],
        [[fx, -fz], [fx, fz]],
        [[-fx, fz], [-0.30, fz]],
        [[0.30, fz], [fx, fz]]
    ];
    for (const [[x0, z0], [x1, z1]] of fenceSpans) {
        for (const ry of [0.22, 0.32, 0.42]) {
            makeRod(body, [x0, ry, z0], [x1, ry, z1], 0.008, 0.008, wireSteel, 5);
        }
    }

    // --- Sturdy Bolted Tarred-Timber H-Frame Platform & Overhead Gantry ---
    const poleX = 0.66;
    const poleZ = -0.34;
    const beamY = 1.06;

    for (const sx of [-1, 1]) {
        // Heavy vertical timber utility poles
        makeRod(body, [sx * poleX, 0.10, poleZ], [sx * poleX, beamY + 0.14, poleZ], 0.068, 0.054, tarWood, 9);
        // Secondary support leg behind to brace platform
        makeRod(body, [sx * poleX, 0.10, poleZ + 0.28], [sx * poleX, 0.46, poleZ + 0.28], 0.048, 0.042, tarWood, 8);
        // Iron clamping collar bands at deck & gantry
        for (const by of [0.44, beamY]) {
            const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.066, 0.06, 9), iron);
            collar.position.set(sx * poleX, by, poleZ);
            body.add(collar);
        }
        // Angled timber knee brace up to gantry cross-arm
        makeRod(body, [sx * poleX, 0.72, poleZ], [sx * (poleX - 0.22), beamY - 0.03, poleZ], 0.024, 0.024, tarWood, 6);
        // Pole-top live indicator beacon (bright amber when live, OFF when unpowered)
        const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.052, 9, 7), amberLampMat);
        beacon.position.set(sx * poleX, beamY + 0.20, poleZ);
        body.add(beacon);
    }

    // Elevated bolted timber plank platform carrying the 3 drum transformers
    for (const bz of [poleZ - 0.08, poleZ + 0.24]) {
        const stringer = new THREE.Mesh(new THREE.BoxGeometry(poleX * 2 + 0.24, 0.08, 0.09), tarWood);
        stringer.position.set(0, 0.40, bz);
        body.add(stringer);
    }
    const deck = new THREE.Mesh(new THREE.BoxGeometry(poleX * 2 + 0.18, 0.06, 0.48), plankWood);
    deck.position.set(0, 0.46, poleZ + 0.08);
    body.add(deck);

    // Overhead bolted timber gantry cross-beam at y = 1.06 (>= 35 px up)
    const gBeam = new THREE.Mesh(new THREE.BoxGeometry(poleX * 2 + 0.32, 0.082, 0.105), plankWood);
    gBeam.position.set(0, beamY, poleZ);
    body.add(gBeam);
    // Team-marked painted header strip strapped onto gantry cross-beam
    const gBanner = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.045), teamPaint);
    gBanner.position.set(0, beamY + 0.09, poleZ + 0.065);
    markTeam(gBanner);
    body.add(gBanner);

    // --- Three Cylindrical Oil-Drum Pole Transformers on the Timber Frame ---
    const drumXs = [-0.40, 0.0, 0.40];
    const insBottomY = 0.82;
    for (let i = 0; i < drumXs.length; i++) {
        const dx = drumXs[i];
        const dMat = i === 1 ? drumRust : drumGrey;
        const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.32, 12), dMat);
        drum.position.set(dx, 0.65, poleZ + 0.08);
        body.add(drum);
        // Iron drum mounting hoops
        for (const hy of [0.56, 0.74]) {
            const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.014, 6, 12), iron);
            hoop.rotation.x = Math.PI / 2;
            hoop.position.set(dx, hy, poleZ + 0.08);
            body.add(hoop);
        }
        // Top cap rim
        const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.152, 0.152, 0.032, 12), iron);
        lid.position.set(dx, 0.82, poleZ + 0.08);
        body.add(lid);

        // Two porcelain/glass HV bushings per drum transformer
        for (const ox of [-0.055, 0.055]) {
            const bush = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.030, 0.13, 8), porcelain);
            bush.position.set(dx + ox, 0.88, poleZ + 0.08);
            body.add(bush);
            const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.038, 0.022, 8), glassIns);
            ring.position.set(dx + ox, 0.87, poleZ + 0.08);
            body.add(ring);
        }

        // Overhead suspension insulator hanging from gantry beam at y = 0.82 (>= 27 px up)
        makeRod(body, [dx, beamY - 0.04, poleZ], [dx, insBottomY, poleZ], 0.011, 0.011, iron, 6);
        for (const dy of [0.97, 0.92, 0.87]) {
            const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.040, 0.022, 9), i === 1 ? porcelain : glassIns);
            disc.position.set(dx, dy, poleZ);
            body.add(disc);
        }
        // Conductor drop wire from gantry insulator into drum bushing
        makeRod(body, [dx, insBottomY, poleZ], [dx, 0.92, poleZ + 0.08], 0.010, 0.010, iron, 6);
    }

    // --- Front Sheet-Metal Knife-Switch Box (with Team Panel + Live Status Lamps) ---
    const swX = -0.36;
    const swZ = 0.72;
    const swLegL = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.42, 0.055), tarWood);
    swLegL.position.set(swX - 0.18, 0.28, swZ);
    body.add(swLegL);
    const swLegR = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.42, 0.055), tarWood);
    swLegR.position.set(swX + 0.18, 0.28, swZ);
    body.add(swLegR);

    const swBox = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.36, 0.26), drumGrey);
    swBox.position.set(swX, 0.44, swZ);
    body.add(swBox);
    const swHood = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.05, 0.34), iron);
    swHood.rotation.x = 0.14;
    swHood.position.set(swX, 0.64, swZ + 0.01);
    body.add(swHood);

    // Team-marked painted door panel on switch box
    const swDoor = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.18, 0.03), teamPaint);
    swDoor.position.set(swX, 0.44, swZ + 0.135);
    markTeam(swDoor);
    body.add(swDoor);

    // Heavy insulated cable drop from timber platform to switch box
    makeRod(body, [-0.40, 0.50, poleZ + 0.20], [swX - 0.08, 0.56, swZ - 0.10], 0.022, 0.022, iron, 6);
    makeRod(body, [0.0, 0.50, poleZ + 0.20], [swX + 0.08, 0.56, swZ - 0.10], 0.020, 0.020, iron, 6);

    // Three prominent caged status lamps on top of the switch box (vivid in idle, OFF in unpowered)
    const lampL = new THREE.Mesh(new THREE.SphereGeometry(0.055, 9, 7), greenLampMat);
    lampL.position.set(swX - 0.14, 0.71, swZ);
    body.add(lampL);
    const lampM = new THREE.Mesh(new THREE.SphereGeometry(0.055, 9, 7), amberLampMat);
    lampM.position.set(swX, 0.71, swZ);
    body.add(lampM);
    const lampR = new THREE.Mesh(new THREE.SphereGeometry(0.055, 9, 7), greenLampMat);
    lampR.position.set(swX + 0.14, 0.71, swZ);
    body.add(lampR);

    // --- Hand-Painted White-and-Red Warning Sign on Twin Wooden Stakes ---
    const signX = 0.44;
    const signZ = 0.80;
    for (const sx of [-0.14, 0.14]) {
        const stake = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.50, 0.042), tarWood);
        stake.position.set(signX + sx, 0.34, signZ);
        body.add(stake);
    }
    const signBoard = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.30, 0.042), warnSignMat);
    signBoard.position.set(signX, 0.50, signZ + 0.015);
    body.add(signBoard);

    // Standard DS14 building states
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 1.35, 2230);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [0.34, 0.14, 0.22, 0.22, false],
        [-0.38, 0.48, poleZ + 0.08, 0.16, false],
        [0.08, 0.14, -0.34, 0.26, true],
        [0.38, 0.48, poleZ + 0.08, 0.18, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 2231);
    root.add(rubble);

    const emissiveMats = [amberLampMat, greenLampMat];
    const baseEmissiveIntensities = [1.9, 1.9];

    return {
        root,
        applyPose(anim, frameIdx, totalFrames) {
            applyStandardBuildingState(
                {
                    body,
                    scaffold,
                    rubble,
                    lightScorch,
                    heavyScorch,
                    emissiveMats,
                    baseEmissiveIntensities,
                    animateMotion(mode, f) {
                        if (mode === "active") {
                            const pulse = f % 2 === 0;
                            amberLampMat.emissiveIntensity = pulse ? 2.5 : 1.3;
                            greenLampMat.emissiveIntensity = pulse ? 1.5 : 2.5;
                        }
                    }
                },
                anim,
                frameIdx,
                totalFrames
            );

            // Enforce crisp GB-B22 live vs unpowered look (all lamps completely OFF when unpowered!)
            const isOff = anim === "unpowered" || anim === "destroyed" || (anim === "build" && frameIdx < totalFrames - 1);
            if (isOff) {
                amberLampMat.emissiveIntensity = 0;
                amberLampMat.color.set("#1F2326");
                greenLampMat.emissiveIntensity = 0;
                greenLampMat.color.set("#1B2120");
            } else {
                amberLampMat.color.set("#FFC84A");
                greenLampMat.color.set("#52EB72");
                if (anim === "critical") {
                    amberLampMat.emissiveIntensity = 0.65;
                    greenLampMat.emissiveIntensity = 0.25;
                } else if (anim === "damaged") {
                    amberLampMat.emissiveIntensity = 1.4;
                    greenLampMat.emissiveIntensity = 1.2;
                } else if (anim === "idle" || (anim === "build" && frameIdx === totalFrames - 1)) {
                    amberLampMat.emissiveIntensity = 2.0;
                    greenLampMat.emissiveIntensity = 2.0;
                }
            }
        }
    };
}
