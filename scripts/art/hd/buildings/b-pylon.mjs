/**
 * Faction B NALF Timber Pole (GB-B23, sprite id `b-pylon`, 1x1 tile, headroom 1.8).
 * 1950s look: Two tarred poles tied into an A with one cross arm.
 * - Pair of creosote-tarred timber poles leaning inward into an A-frame on a
 *   compact packed-gravel footing with driven iron anchor stakes.
 * - Bolted dark-iron binding collars, cross-ties, diagonal brace, and a
 *   team-marked painted tin identification plate for readability at small zoom.
 * - Single weathered timber cross-arm with iron knee braces and green-glass /
 *   porcelain suspension insulators terminating at (+/-0.17, 0.42, 0) -> exact
 *   (+/-8 px, -14 px) where lineArt.js attaches the two overhead power wires.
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
    const pal = palette || materials.PALETTES.nod;
    const { markTeam } = materials;

    const gravel = materials.createArmorMaterial("#6E604E", { seed: 2321, seamCount: 1, rivetDensity: 0.05, wear: 0.48 });
    const stone = materials.createArmorMaterial("#5A5147", { seed: 2322, seamCount: 2, rivetDensity: 0.10, wear: 0.42 });
    const tarWood = materials.createArmorMaterial("#593F2C", { seed: 2323, seamCount: 4, rivetDensity: 0.08, wear: 0.45 });
    const armWood = materials.createArmorMaterial("#73533A", { seed: 2324, seamCount: 3, rivetDensity: 0.12, wear: 0.40 });
    const iron = materials.createMetalMaterial("#3A3634", { seed: 2325, roughness: 0.64, metalness: 0.62 });
    const teamPlate = materials.createArmorMaterial(pal.accent || "#B82929", { seed: 2326, seamCount: 1, rivetDensity: 0.16, wear: 0.28 });
    const porcelain = materials.createArmorMaterial("#E8E4DA", { seed: 2327, seamCount: 0, rivetDensity: 0, wear: 0.12 });
    const glassIns = new THREE.MeshStandardMaterial({
        color: "#6FA892",
        roughness: 0.22,
        metalness: 0.15
    });
    const lanternMat = materials.createEmissiveMaterial("#FFA83C", 1.2);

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
    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE;

    // Compact packed desert earth / stone footing so cross-arm stands clear above it
    const apron = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.04, 0.50 * Z_DEPTH_SCALE), gravel);
    apron.position.set(0, 0.02, 0);
    body.add(apron);

    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.05, 0.36 * Z_DEPTH_SCALE), stone);
    pad.position.set(0, 0.045, 0);
    body.add(pad);

    // Driven iron anchor stakes at base corners
    for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
            const stake = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.12, 0.036), iron);
            stake.position.set(sx * 0.18, 0.09, sz * 0.14 * Z_DEPTH_SCALE);
            body.add(stake);
        }
    }

    // Two creosote-tarred wooden poles leaned into an A-frame
    const baseX = 0.165;
    const topX = 0.024;
    const topY = 1.44;
    for (const sx of [-1, 1]) {
        makeRod(body, [sx * baseX, 0.05, 0], [sx * topX, topY, 0], 0.044, 0.030, tarWood, 8);
        // Rusted iron base shoe collar
        const shoe = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.12, 8), iron);
        shoe.position.set(sx * (baseX - 0.008), 0.11, 0);
        body.add(shoe);
    }

    // Horizontal helper: interpolated pole X at height y
    const poleX = (y) => baseX + (topX - baseX) * Math.min(1, Math.max(0, (y - 0.05) / (topY - 0.05)));

    // Timber cross-ties and iron clamping bands binding the A-frame
    for (const ty of [0.30, 0.80, 1.06, 1.32]) {
        const xHalf = poleX(ty) + 0.045;
        const tie = new THREE.Mesh(new THREE.BoxGeometry(xHalf * 2, 0.042, 0.068), armWood);
        tie.position.set(0, ty, 0.02);
        body.add(tie);
        // Bolted iron strap band
        const band = new THREE.Mesh(new THREE.BoxGeometry(xHalf * 2 + 0.015, 0.020, 0.088), iron);
        band.position.set(0, ty, 0);
        body.add(band);
    }

    // Diagonal brace timbers inside lower bay
    makeRod(body, [-poleX(0.30), 0.30, 0.015], [poleX(0.60), 0.60, 0.015], 0.016, 0.016, tarWood, 6);
    makeRod(body, [poleX(0.30), 0.30, -0.015], [-poleX(0.60), 0.60, -0.015], 0.016, 0.016, tarWood, 6);

    // Top iron cap collar & amber glass warning lantern
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.06, 0.095), iron);
    cap.position.set(0, topY, 0);
    body.add(cap);
    const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 6), lanternMat);
    lantern.position.set(0, topY + 0.065, 0);
    body.add(lantern);

    // Team-marked painted tin identification plate strapped across the upper bay
    const plateMesh = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.13, 0.095), teamPlate);
    plateMesh.position.set(0, 0.93, 0.01);
    markTeam(plateMesh);
    body.add(plateMesh);

    // Single bolted timber cross-arm at y = 0.60 with iron knee braces
    const armY = 0.60;
    const armGroup = new THREE.Group();
    armGroup.position.set(0, armY, 0);
    body.add(armGroup);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.056, 0.078), armWood);
    armGroup.add(arm);

    for (const sx of [-1, 1]) {
        // Iron end strap
        const endStrap = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.064, 0.086), iron);
        endStrap.position.set(sx * 0.215, 0, 0);
        armGroup.add(endStrap);

        // Diagonal iron knee-brace from pole up to arm
        makeRod(armGroup, [sx * poleX(0.44), -0.16, 0.015], [sx * 0.165, -0.02, 0.015], 0.012, 0.012, iron, 6);

        // Hanging porcelain / green-glass insulator stack ending at (+/-0.17, 0.42, 0) -> (+/-8 px, -14 px)
        const insX = sx * 0.17;
        makeRod(armGroup, [insX, -0.02, 0], [insX, -0.18, 0], 0.010, 0.010, iron, 6);
        const topDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.026, 9), glassIns);
        topDisc.position.set(insX, -0.065, 0);
        armGroup.add(topDisc);
        const midDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.024, 9), porcelain);
        midDisc.position.set(insX, -0.11, 0);
        armGroup.add(midDisc);
        const botDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.034, 0.022, 9), glassIns);
        botDisc.position.set(insX, -0.15, 0);
        armGroup.add(botDisc);
        const pin = new THREE.Mesh(new THREE.SphereGeometry(0.019, 8, 6), iron);
        pin.position.set(insX, -0.18, 0);
        armGroup.add(pin);
    }

    // Standard DS14 building states (compact scaffold for 1x1 pole)
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 0.88, 2328);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [0.08, 0.075, 0.10, 0.11, false],
        [-0.09, 0.075, -0.07, 0.13, true],
        [0.06, 0.075, -0.10, 0.10, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 2329);
    rubble.scale.set(0.84, 0.72, Math.min(0.84, (fullD - 0.1) / fullD));
    root.add(rubble);

    const emissiveMats = [lanternMat];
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
                            lanternMat.emissiveIntensity = f % 2 === 0 ? 1.85 : 0.75;
                        } else if (mode === "idle") {
                            lanternMat.emissiveIntensity = 1.2;
                        }
                    }
                },
                anim,
                frameIdx,
                totalFrames
            );
            armGroup.rotation.z = anim === "critical" ? -0.16 : anim === "damaged" ? -0.05 : 0;
        }
    };
}
