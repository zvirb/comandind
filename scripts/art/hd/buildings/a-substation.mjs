/**
 * Faction A UNCC Transformer Yard (GA-B22, sprite id `a-substation`, 2x2 tiles, headroom 1.8).
 * 1950s look: Grey ribbed transformers on concrete behind a wire fence, under a steel gantry.
 * - Exact 2x2 concrete yard pad bordered by steel fence posts and open horizontal
 *   wire-fence rails with a front maintenance gate opening.
 * - Two heavy grey ribbed oil-cooled steel power transformers with cooling fins,
 *   overhead oil conservator drums, and tall brown/white porcelain HV bushings.
 * - Riveted galvanised steel portal gantry (`y = 1.02`) with suspension ceramic
 *   insulators hanging at `y = 0.78` (>= 26 px up, well above the 14 px minimum)
 *   and conductor drops to the transformer bushings.
 * - Front switchgear cabinet with UN team-marked identification panel and vivid
 *   indicator lamps: clearly lit in `idle`/`active`, completely off (`emissive = 0`,
 *   dark unlit glass) in `unpowered` per GA-B22 Do item 6.
 */
import {
    Z_DEPTH_SCALE,
    createGroundPlate,
    createScaffoldGroup,
    createDamageScorchGroup,
    createRubbleGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

export function buildBuilding(THREE, materials, { widthTiles = 2, heightTiles = 2, palette }) {
    const pal = palette || materials.PALETTES.gdi;
    const { markTeam } = materials;

    const concrete = materials.createArmorMaterial("#878B8E", { seed: 2201, seamCount: 2, rivetDensity: 0.12, wear: 0.30 });
    const tankGrey = materials.createArmorMaterial("#6D757D", { seed: 2202, seamCount: 3, rivetDensity: 0.35, wear: 0.32 });
    const finSteel = materials.createMetalMaterial("#565E66", { seed: 2203, roughness: 0.56, metalness: 0.62 });
    const galvMain = materials.createMetalMaterial("#B2BCC4", { seed: 2204, roughness: 0.40, metalness: 0.72 });
    const galvDark = materials.createMetalMaterial("#5C6670", { seed: 2205, roughness: 0.52, metalness: 0.68 });
    const teamPanel = materials.createArmorMaterial(pal.armorHighlight || "#7BA6CF", { seed: 2206, seamCount: 1, rivetDensity: 0.15, wear: 0.22 });
    const porcelainBrown = materials.createArmorMaterial("#6D442F", { seed: 2207, seamCount: 0, rivetDensity: 0, wear: 0.14 });
    const porcelainWhite = materials.createArmorMaterial("#EDEAE2", { seed: 2208, seamCount: 0, rivetDensity: 0, wear: 0.10 });
    const warnYellow = materials.createArmorMaterial("#D8A628", { seed: 2209, seamCount: 0, rivetDensity: 0, wear: 0.25 });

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
    function makeStrut(parent, a, b, radius, mat) {
        const va = new THREE.Vector3(a[0], a[1], a[2]);
        const vb = new THREE.Vector3(b[0], b[1], b[2]);
        const dir = vb.clone().sub(va);
        const len = dir.length();
        if (len < 1e-4) return null;
        const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 6), mat);
        m.position.copy(va.add(vb).multiplyScalar(0.5));
        m.quaternion.setFromUnitVectors(UP, dir.normalize());
        parent.add(m);
        return m;
    }

    const root = new THREE.Group();
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#737679",
        curbColor: "#32353A",
        seed: 2200
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullW = widthTiles;
    const fullD = heightTiles * Z_DEPTH_SCALE;
    const fx = fullW * 0.5 - 0.14;
    const fz = fullD * 0.5 - 0.16;

    // --- Open Wire-Mesh Perimeter Fence around the 2x2 yard (front gate opening) ---
    const fenceH = 0.34;
    const fencePosts = [
        [-fx, -fz], [0, -fz], [fx, -fz],
        [-fx, 0], [fx, 0],
        [-fx, fz], [-0.30, fz], [0.30, fz], [fx, fz]
    ];
    for (const [px, pz] of fencePosts) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, fenceH, 6), galvDark);
        post.position.set(px, 0.12 + fenceH * 0.5, pz);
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
            makeStrut(body, [x0, ry, z0], [x1, ry, z1], 0.009, galvMain);
        }
    }
    // Small hazard gate posts flanking south entry
    for (const gx of [-0.30, 0.30]) {
        const gcap = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 0.055), warnYellow);
        gcap.position.set(gx, 0.47, fz);
        body.add(gcap);
    }

    // --- Two Grey Ribbed Oil-Cooled Steel Transformers on Concrete Plinths ---
    const txPositions = [-0.42, 0.42];
    const bushingTips = [];

    for (const tx of txPositions) {
        // Containment concrete plinth
        const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.09, 1.02), concrete);
        plinth.position.set(tx, 0.145, -0.06);
        body.add(plinth);

        // Main ribbed steel tank
        const tank = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.72), tankGrey);
        tank.position.set(tx, 0.42, -0.06);
        body.add(tank);

        // Side cooling radiator fins (authentic 1950s oil-cooled tank ribs)
        for (const sx of [-1, 1]) {
            for (const fOff of [-0.26, -0.13, 0.0, 0.13, 0.26]) {
                const fin = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.36, 0.042), finSteel);
                fin.position.set(tx + sx * 0.265, 0.40, -0.06 + fOff);
                body.add(fin);
            }
        }
        // Front/rear cooling ribs
        for (const rx of [-0.14, 0, 0.14]) {
            const rF = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.34, 0.07), finSteel);
            rF.position.set(tx + rx, 0.40, 0.32);
            body.add(rF);
        }

        // Overhead cylindrical oil conservator drum on steel brackets
        const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.48, 10), tankGrey);
        drum.rotation.x = Math.PI / 2;
        drum.position.set(tx + (tx < 0 ? -0.14 : 0.14), 0.74, -0.10);
        body.add(drum);
        for (const dz of [-0.24, 0.04]) {
            makeStrut(body, [tx + (tx < 0 ? -0.12 : 0.12), 0.65, dz], [tx + (tx < 0 ? -0.14 : 0.14), 0.74, dz], 0.015, galvDark);
        }

        // Two tall ribbed brown porcelain HV bushings per tank
        for (const bz of [-0.22, 0.06]) {
            const bx = tx + (tx < 0 ? 0.09 : -0.09);
            const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.032, 0.26, 8), porcelainBrown);
            stalk.position.set(bx, 0.77, bz);
            body.add(stalk);
            for (const dy of [0.69, 0.75, 0.81, 0.86]) {
                const shed = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.048, 0.022, 9), porcelainBrown);
                shed.position.set(bx, dy, bz);
                body.add(shed);
            }
            const cap = new THREE.Mesh(new THREE.SphereGeometry(0.022, 7, 6), galvMain);
            cap.position.set(bx, 0.91, bz);
            body.add(cap);
            bushingTips.push([bx, 0.91, bz]);
        }
    }

    // --- Riveted Galvanised Steel H-Frame Portal Gantry (beam at y = 1.04) ---
    const gxHalf = 0.72;
    const gz = -0.78;
    const beamY = 1.04;
    for (const sx of [-1, 1]) {
        // Tapered lattice gantry leg pair
        makeStrut(body, [sx * gxHalf, 0.12, gz - 0.11], [sx * gxHalf, beamY + 0.08, gz], 0.028, galvMain);
        makeStrut(body, [sx * gxHalf, 0.12, gz + 0.11], [sx * gxHalf, beamY + 0.08, gz], 0.028, galvMain);
        makeStrut(body, [sx * gxHalf, 0.44, gz - 0.075], [sx * gxHalf, 0.44, gz + 0.075], 0.016, galvDark);
        makeStrut(body, [sx * gxHalf, 0.74, gz - 0.042], [sx * gxHalf, 0.74, gz + 0.042], 0.016, galvDark);
        // Masthead live status beacon (bright amber when live, completely dark when unpowered)
        const topBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.052, 9, 7), amberLampMat);
        topBeacon.position.set(sx * gxHalf, beamY + 0.16, gz);
        body.add(topBeacon);
    }

    // Horizontal steel portal gantry cross-beam + truss chord
    const gBeam = new THREE.Mesh(new THREE.BoxGeometry(gxHalf * 2 + 0.24, 0.075, 0.095), galvMain);
    gBeam.position.set(0, beamY, gz);
    body.add(gBeam);
    const gRail = new THREE.Mesh(new THREE.BoxGeometry(gxHalf * 2 + 0.14, 0.036, 0.055), galvDark);
    gRail.position.set(0, beamY - 0.10, gz);
    body.add(gRail);

    // Three white ceramic suspension insulator strings hanging down to y = 0.78 (>= 26 px up)
    const insXs = [-0.46, 0.0, 0.46];
    for (const ix of insXs) {
        makeStrut(body, [ix, beamY - 0.04, gz], [ix, 0.78, gz], 0.012, galvDark);
        for (const dy of [0.94, 0.89, 0.84]) {
            const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.040, 0.045, 0.022, 10), porcelainWhite);
            disc.position.set(ix, dy, gz);
            body.add(disc);
        }
        const clamp = new THREE.Mesh(new THREE.SphereGeometry(0.022, 7, 6), galvDark);
        clamp.position.set(ix, 0.78, gz);
        body.add(clamp);
    }
    // Thin overhead conductor busbars connecting gantry insulators to transformer HV bushings
    makeStrut(body, [-0.46, 0.78, gz], bushingTips[0], 0.011, galvDark);
    makeStrut(body, [0.0, 0.78, gz], bushingTips[1], 0.011, galvDark);
    makeStrut(body, [0.0, 0.78, gz], bushingTips[2], 0.011, galvDark);
    makeStrut(body, [0.46, 0.78, gz], bushingTips[3], 0.011, galvDark);

    // --- Front Switchgear & Control Cabinet (with UN Team Panel + Live Status Lamps) ---
    const cab = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.44, 0.30), tankGrey);
    cab.position.set(-0.36, 0.34, 0.80);
    body.add(cab);
    const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.05, 0.36), galvDark);
    cabRoof.position.set(-0.36, 0.57, 0.80);
    body.add(cabRoof);

    // UN team-marked identification strip on front cabinet + gantry header plate
    const cabTeam = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.14, 0.03), teamPanel);
    cabTeam.position.set(-0.36, 0.38, 0.955);
    markTeam(cabTeam);
    body.add(cabTeam);

    const gantrySign = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.05), teamPanel);
    gantrySign.position.set(0, beamY + 0.09, gz + 0.05);
    markTeam(gantrySign);
    body.add(gantrySign);

    // Prominent caged indicator lamps on switchgear roof & front (vivid in idle, OFF in unpowered)
    const lampLeft = new THREE.Mesh(new THREE.SphereGeometry(0.056, 9, 7), greenLampMat);
    lampLeft.position.set(-0.50, 0.65, 0.80);
    body.add(lampLeft);
    const lampMid = new THREE.Mesh(new THREE.SphereGeometry(0.056, 9, 7), amberLampMat);
    lampMid.position.set(-0.36, 0.65, 0.80);
    body.add(lampMid);
    const lampRight = new THREE.Mesh(new THREE.SphereGeometry(0.056, 9, 7), greenLampMat);
    lampRight.position.set(-0.22, 0.65, 0.80);
    body.add(lampRight);

    // Grounded cable conduit trench running south-east from transformers to cabinet
    const conduit = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 0.72), finSteel);
    conduit.position.set(-0.36, 0.135, 0.42);
    body.add(conduit);

    // Standard DS14 building states
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 1.35, 2210);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [0.36, 0.15, 0.18, 0.24, false],
        [-0.42, 0.65, -0.06, 0.18, false],
        [0.10, 0.15, -0.34, 0.28, true],
        [0.42, 0.65, -0.10, 0.20, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 2211);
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

            // Enforce crisp GA-B22 live vs unpowered look (all lamps completely OFF when unpowered!)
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
