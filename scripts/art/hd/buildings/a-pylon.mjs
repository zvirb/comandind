/**
 * Faction A UNCC Steel Pylon (GA-B23, sprite id `a-pylon`, 1x1 tile, headroom 1.8).
 * 1950s look: A plain galvanised lattice mast with one cross arm.
 * - Four-leg tapered galvanised steel square lattice tower on concrete corner piers.
 * - Single cross-arm with knee braces and white ceramic disc suspension insulators
 *   terminating at (+/-0.17, 0.42, 0) -> exact (+/-8 px, -14 px) where lineArt.js
 *   attaches the two overhead power wires.
 * - Crisp UN team-marked identification plate / collar band for readability at small zoom.
 * - Standard DS14 building states via applyStandardBuildingState.
 */
import {
    Z_DEPTH_SCALE,
    createScaffoldGroup,
    createDamageScorchGroup,
    createRubbleGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

export function buildBuilding(THREE, materials, { widthTiles = 1, heightTiles = 1, palette }) {
    const pal = palette || materials.PALETTES.gdi;
    const { markTeam } = materials;

    const concrete = materials.createArmorMaterial("#8D9192", { seed: 2301, seamCount: 2, rivetDensity: 0.14, wear: 0.36 });
    const gravel = materials.createArmorMaterial("#73716A", { seed: 2302, seamCount: 1, rivetDensity: 0.05, wear: 0.42 });
    const galvMain = materials.createMetalMaterial("#B4BEC6", { seed: 2303, roughness: 0.40, metalness: 0.72 });
    const galvDark = materials.createMetalMaterial("#68727C", { seed: 2304, roughness: 0.50, metalness: 0.68 });
    const teamPlate = materials.createArmorMaterial(pal.armorHighlight || "#7BA6CF", { seed: 2305, seamCount: 1, rivetDensity: 0.15, wear: 0.22 });
    const porcelain = materials.createArmorMaterial("#ECEAE2", { seed: 2306, seamCount: 0, rivetDensity: 0, wear: 0.12 });
    const warnRed = materials.createArmorMaterial("#C84632", { seed: 2307, seamCount: 0, rivetDensity: 0, wear: 0.20 });
    const beaconMat = materials.createEmissiveMaterial("#FFB038", 1.2);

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
    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE;

    // Compact concrete footing so the cross-arm & insulators stand cleanly in open air above it
    const apron = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.04, 0.56 * Z_DEPTH_SCALE), gravel);
    apron.position.set(0, 0.02, 0);
    body.add(apron);

    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.05, 0.44 * Z_DEPTH_SCALE), concrete);
    pad.position.set(0, 0.045, 0);
    body.add(pad);

    // 4 raised concrete corner footings
    const baseHW = 0.16;
    const baseHD = 0.16 * Z_DEPTH_SCALE;
    for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
            const pier = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.11, 0.085), concrete);
            pier.position.set(sx * baseHW, 0.075, sz * baseHD);
            body.add(pier);
        }
    }

    // Tapered 4-leg galvanised steel lattice mast (tall & slim so it reads at smallest zoom)
    const levels = [
        { y: 0.11, hw: 0.16, hd: 0.16 * Z_DEPTH_SCALE },
        { y: 0.40, hw: 0.118, hd: 0.118 * Z_DEPTH_SCALE },
        { y: 0.72, hw: 0.082, hd: 0.082 * Z_DEPTH_SCALE },
        { y: 1.04, hw: 0.050, hd: 0.050 * Z_DEPTH_SCALE },
        { y: 1.32, hw: 0.012, hd: 0.012 * Z_DEPTH_SCALE }
    ];
    const pts = (lv) => [
        [-lv.hw, lv.y, -lv.hd],
        [lv.hw, lv.y, -lv.hd],
        [lv.hw, lv.y, lv.hd],
        [-lv.hw, lv.y, lv.hd]
    ];

    for (let i = 0; i < levels.length - 1; i++) {
        const a = pts(levels[i]);
        const b = pts(levels[i + 1]);
        for (let c = 0; c < 4; c++) {
            const n = (c + 1) % 4;
            makeStrut(body, a[c], b[c], i < 2 ? 0.022 : 0.018, galvMain);
            makeStrut(body, a[c], a[n], 0.015, galvDark);
            makeStrut(body, a[c], b[n], 0.012, galvDark);
            makeStrut(body, a[n], b[c], 0.012, galvDark);
        }
    }

    // Apex finial cap & aviation marker beacon
    const apex = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.030, 0.16, 6), galvMain);
    apex.position.set(0, 1.40, 0);
    body.add(apex);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 6), beaconMat);
    beacon.position.set(0, 1.49, 0);
    body.add(beacon);

    // Crisp UN team-marked identification collar plate at upper-mid waist (clear of footing)
    const teamBand = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.12, 0.16 * Z_DEPTH_SCALE), teamPlate);
    teamBand.position.set(0, 0.84, 0);
    markTeam(teamBand);
    body.add(teamBand);

    // Single plain galvanised steel cross-arm at y = 0.60 with knee braces
    const armY = 0.60;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.048, 0.072), galvMain);
    arm.position.set(0, armY, 0);
    body.add(arm);

    for (const sx of [-1, 1]) {
        const capEnd = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.054, 0.078), warnRed);
        capEnd.position.set(sx * 0.22, armY, 0);
        body.add(capEnd);
        makeStrut(body, [sx * 0.09, 0.46, 0], [sx * 0.19, armY - 0.02, 0], 0.014, galvDark);
        // Hanging porcelain disc suspension insulators ending at (+/-0.17, 0.42, 0) -> (+/-8 px, -14 px)
        const insX = sx * 0.17;
        makeStrut(body, [insX, armY - 0.02, 0], [insX, 0.42, 0], 0.010, galvDark);
        for (const dy of [0.54, 0.495, 0.45]) {
            const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.038, 0.022, 10), porcelain);
            disc.position.set(insX, dy, 0);
            body.add(disc);
        }
        const pin = new THREE.Mesh(new THREE.SphereGeometry(0.020, 8, 6), galvDark);
        pin.position.set(insX, 0.42, 0);
        body.add(pin);
    }

    // Standard DS14 building states (scaffold kept compact for thin 1x1 mast)
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 0.90, 2308);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [0.08, 0.08, 0.10, 0.11, false],
        [-0.10, 0.08, -0.06, 0.13, true],
        [0.06, 0.08, -0.10, 0.11, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 2309);
    rubble.scale.set(0.84, 0.72, Math.min(0.84, (fullD - 0.1) / fullD));
    root.add(rubble);

    const emissiveMats = [beaconMat];
    const baseEmissiveIntensities = [1.2];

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
                            beaconMat.emissiveIntensity = f % 2 === 0 ? 1.85 : 0.75;
                        } else if (mode === "idle") {
                            beaconMat.emissiveIntensity = 1.2;
                        }
                    }
                },
                anim,
                frameIdx,
                totalFrames
            );
            arm.rotation.z = anim === "critical" ? -0.14 : anim === "damaged" ? -0.04 : 0;
        }
    };
}
