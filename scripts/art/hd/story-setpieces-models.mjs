/**
 * GT12 — Three.js HD PBR 3D models for the 9 Storyboard I campaign set-piece
 * props (`art/shared/n-story-*`):
 *   1. Station One dome (idle, charging, full-load cyan-white, venting shutters,
 *      railway-shell breached, shattered wreck) — Panels 4.6, 5.1, 5.2
 *   2. Alpine Cooling Station (active, sabotaged burning wreck) — Panels 4.8, 5.2
 *   3. Geneva Sealed Crystal Furnace on pad (cold/zero smoke, damaged, rubble)
 *   4. Geneva Sealed Crystal Furnace on low-loader flatbed — Panel 2.4
 *   5. UN-banded Geneva Precision Tank (`c-1950-precision-tank` + wet `#6BA4D8` band)
 *   6. UN-banded Geneva Oscillating Tank (`c-1950-oscillating-light-tank` + wet `#6BA4D8` band)
 *   7. Truce Medical Tent (white canvas, pale-blue `#7CC4E8` + white band/flag,
 *      ZERO red cross/crescent, 3 chairs & figures at map table) — Panel 4.2
 *   8. Marsa Zarqa unarmed evacuee family (fisherman w/ compass, child, mother)
 *   9. Marsa Zarqa evacuee handcart & puller — Panels 2.1, 3.1
 */
import { createInfantryRig, resetRigPose, applyWalkPose } from "/hd/infantry-rig.mjs";
import { buildUnit as buildPrecisionTank } from "/hd/models/c-1950-precision-tank.mjs";
import { buildUnit as buildOscillatingTank } from "/hd/models/c-1950-oscillating-light-tank.mjs";

const UN_PALE_BLUE = "#6BA4D8";
const MED_PALE_BLUE = "#7CC4E8";

function buildStationOne(THREE, _materials) {
    const root = new THREE.Group();
    const concrete = new THREE.MeshStandardMaterial({ color: "#C6C4BC", roughness: 0.90 });
    const slateIvory = new THREE.MeshStandardMaterial({ color: "#DFDCD2", roughness: 0.72, metalness: 0.08 });
    const steel = new THREE.MeshStandardMaterial({ color: "#4A525A", roughness: 0.48, metalness: 0.72 });
    const glassMat = new THREE.MeshStandardMaterial({
        color: "#A8D4EA",
        emissive: "#0E94F5",
        emissiveIntensity: 0.25,
        transparent: true,
        opacity: 0.62,
        roughness: 0.18,
        metalness: 0.12
    });
    const coreMat = new THREE.MeshStandardMaterial({
        color: "#76D8FF",
        emissive: "#0E94F5",
        emissiveIntensity: 0.65,
        roughness: 0.12
    });
    const ringMat = new THREE.MeshStandardMaterial({
        color: "#0E94F5",
        emissive: "#0E94F5",
        emissiveIntensity: 0.55,
        roughness: 0.18
    });
    const flareMat = new THREE.MeshStandardMaterial({
        color: "#FFFFFF",
        emissive: "#78E8FF",
        emissiveIntensity: 3.2,
        roughness: 0.1
    });

    const intactGroup = new THREE.Group();
    root.add(intactGroup);

    // Crater collar concrete foundation
    const base = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.6, 0.7, 16), concrete);
    base.position.y = 0.35;
    intactGroup.add(base);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(2.75, 2.95, 0.55, 16), slateIvory);
    rim.position.y = 0.95;
    intactGroup.add(rim);

    // Buttress pylons around the crater power dome (8 slim tapered Geneva ribs)
    for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.55, 0.65), slateIvory);
        pylon.position.set(Math.sin(a) * 2.85, 1.12, Math.cos(a) * 2.85);
        pylon.rotation.y = a;
        intactGroup.add(pylon);
    }

    // Internal glowing Cherenkovite core ring
    const core = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.35, 1.25, 14), coreMat);
    core.position.y = 1.45;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.65, 0.22, 8, 20), ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 1.55;
    intactGroup.add(core, ring);

    // Glass-and-steel safety dome petals (8 hinged shutters that open in `venting` & `breached`)
    const shutters = [];
    for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const pivot = new THREE.Group();
        pivot.position.set(Math.sin(a) * 2.48, 1.25, Math.cos(a) * 2.48);
        pivot.rotation.y = a;

        const petal = new THREE.Mesh(
            new THREE.SphereGeometry(2.48, 6, 8, -Math.PI / 8, Math.PI / 4, 0, Math.PI * 0.48),
            glassMat
        );
        petal.position.set(0, -0.05, -2.48);
        pivot.add(petal);

        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.3, 0.16), steel);
        rib.position.set(0, 1.05, -0.95);
        rib.rotation.x = -0.58;
        pivot.add(rib);

        intactGroup.add(pivot);
        shutters.push(pivot);
    }

    // Breach flash & shell shards
    const breachGroup = new THREE.Group();
    const blast = new THREE.Mesh(new THREE.DodecahedronGeometry(1.15, 0), flareMat);
    blast.position.set(0.25, 2.35, 0.10);
    breachGroup.add(blast);
    for (let s = 0; s < 6; s++) {
        const a = (s / 6) * Math.PI * 2;
        const shard = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.95, 0.08), steel);
        shard.position.set(Math.cos(a) * 1.15, 2.6 + (s % 2) * 0.55, Math.sin(a) * 1.15);
        shard.rotation.set(0.6 * (s % 3), a, 0.4);
        breachGroup.add(shard);
    }
    breachGroup.visible = false;
    intactGroup.add(breachGroup);

    // Wreck group (collapsed ribs & vitrified dark slag)
    const wreckGroup = new THREE.Group();
    const slagBase = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.5, 0.52, 12), new THREE.MeshStandardMaterial({ color: "#3B3C3A", roughness: 0.96 }));
    slagBase.position.y = 0.26;
    wreckGroup.add(slagBase);
    const vitrified = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.65, 0.42, 10), new THREE.MeshStandardMaterial({ color: "#284B66", emissive: "#0E94F5", emissiveIntensity: 0.35, roughness: 0.4 }));
    vitrified.position.y = 0.62;
    wreckGroup.add(vitrified);
    for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const bent = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.8, 0.18), new THREE.MeshStandardMaterial({ color: "#33373B", roughness: 0.72, metalness: 0.5 }));
        bent.position.set(Math.cos(a) * 1.7, 0.85, Math.sin(a) * 1.7);
        bent.rotation.set(0.85, a, 0.5);
        wreckGroup.add(bent);
    }
    wreckGroup.visible = false;
    root.add(wreckGroup);

    function applyPose(anim, frameIdx = 0, totalFrames = 4) {
        const phase = (frameIdx / Math.max(1, totalFrames)) * Math.PI * 2;
        const pulse = 0.5 + 0.5 * Math.sin(phase);
        const isWreck = anim === "wreck";
        intactGroup.visible = !isWreck;
        wreckGroup.visible = isWreck;
        breachGroup.visible = anim === "breached";

        if (isWreck) return;
        const openAngle = anim === "venting" ? 0.48 + pulse * 0.10
            : anim === "breached" ? 0.68
            : 0.0;
        shutters.forEach((p, idx) => {
            p.rotation.x = anim === "breached" && idx === 2 ? -0.95 : -openAngle;
        });

        if (anim === "full-load") {
            coreMat.color.set("#FFFFFF");
            coreMat.emissive.set("#A8F4FF");
            coreMat.emissiveIntensity = 3.6 + pulse * 0.4;
            ringMat.emissive.set("#7CE8FF");
            ringMat.emissiveIntensity = 3.2;
            glassMat.emissive.set("#94ECFF");
            glassMat.emissiveIntensity = 1.65;
        } else if (anim === "charging") {
            coreMat.color.set("#A2E4FF");
            coreMat.emissive.set("#0E94F5");
            coreMat.emissiveIntensity = 1.4 + pulse * 1.4;
            ringMat.emissive.set("#0E94F5");
            ringMat.emissiveIntensity = 1.2 + pulse * 1.1;
            glassMat.emissive.set("#0E94F5");
            glassMat.emissiveIntensity = 0.55 + pulse * 0.4;
        } else if (anim === "venting" || anim === "breached") {
            coreMat.color.set("#FFFFFF");
            coreMat.emissive.set(anim === "breached" ? "#D6FAFF" : "#5AD8FF");
            coreMat.emissiveIntensity = anim === "breached" ? 4.4 : 2.8;
            ringMat.emissiveIntensity = 2.6;
            glassMat.emissiveIntensity = 1.1;
            blast.scale.setScalar(0.88 + pulse * 0.28);
        } else {
            // idle
            coreMat.color.set("#76D8FF");
            coreMat.emissive.set("#0E94F5");
            coreMat.emissiveIntensity = 0.55 + pulse * 0.2;
            ringMat.emissive.set("#0E94F5");
            ringMat.emissiveIntensity = 0.45;
            glassMat.emissive.set("#0E94F5");
            glassMat.emissiveIntensity = 0.18;
        }
    }
    applyPose("idle", 0, 4);
    return { root, applyPose };
}

function buildAlpineCoolingStation(THREE, _materials) {
    const root = new THREE.Group();
    const concrete = new THREE.MeshStandardMaterial({ color: "#B8BAB4", roughness: 0.90 });
    const snowMat = new THREE.MeshStandardMaterial({ color: "#E6ECF2", roughness: 0.80 });
    const steel = new THREE.MeshStandardMaterial({ color: "#525B63", roughness: 0.48, metalness: 0.68 });
    const brass = new THREE.MeshStandardMaterial({ color: "#B89452", roughness: 0.34, metalness: 0.78 });
    const coolantMat = new THREE.MeshStandardMaterial({ color: "#7CC4E8", emissive: "#3CA0D8", emissiveIntensity: 0.45, roughness: 0.2 });

    const activeGrp = new THREE.Group();
    root.add(activeGrp);

    const pad = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.28, 2.8), concrete);
    pad.position.y = 0.14;
    activeGrp.add(pad);
    const rimSnow = new THREE.Mesh(new THREE.BoxGeometry(3.48, 0.08, 0.42), snowMat);
    rimSnow.position.set(0, 0.30, -1.2);
    activeGrp.add(rimSnow);

    // Twin riveted heat-exchanger drums + brass valves
    for (const sx of [-0.72, 0.72]) {
        const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.95, 12), steel);
        drum.rotation.z = Math.PI / 2;
        drum.position.set(sx, 0.95, -0.25);
        activeGrp.add(drum);
        const tube = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.16), coolantMat);
        tube.position.set(sx, 1.05, 0.32);
        activeGrp.add(tube);
        const valve = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.035, 6, 10), brass);
        valve.position.set(sx, 0.95, 0.58);
        activeGrp.add(valve);
    }
    // Connecting manifold pipes + circulation fan
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 2.1, 8), brass);
    pipe.rotation.z = Math.PI / 2;
    pipe.position.set(0, 1.52, -0.25);
    activeGrp.add(pipe);

    const fanHub = new THREE.Group();
    fanHub.position.set(0, 0.95, 0.92);
    for (let i = 0; i < 4; i++) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.62, 0.05), steel);
        blade.rotation.z = (i * Math.PI) / 4;
        fanHub.add(blade);
    }
    activeGrp.add(fanHub);

    // Sabotaged burning wreck group (Panel 5.2 plunger charge)
    const wreckGrp = new THREE.Group();
    const scarPad = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.24, 2.7), new THREE.MeshStandardMaterial({ color: "#363330", roughness: 0.96 }));
    scarPad.position.y = 0.12;
    wreckGrp.add(scarPad);
    for (const [bx, bz, rz] of [[-0.65, -0.1, 0.45], [0.75, 0.1, -0.55]]) {
        const broken = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.52, 1.6, 10), new THREE.MeshStandardMaterial({ color: "#383432", roughness: 0.85 }));
        broken.rotation.z = Math.PI / 2 + rz;
        broken.position.set(bx, 0.62, bz);
        wreckGrp.add(broken);
    }
    const flames = [];
    const fireMat = new THREE.MeshStandardMaterial({ color: "#FF922B", emissive: "#FF5C1A", emissiveIntensity: 2.2, roughness: 0.2 });
    const smokeMat = new THREE.MeshStandardMaterial({ color: "#2D2A28", transparent: true, opacity: 0.72, roughness: 1.0 });
    for (let f = 0; f < 3; f++) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.95, 7), fireMat);
        cone.position.set(-0.5 + f * 0.5, 1.15, (f % 2) * 0.25);
        wreckGrp.add(cone);
        flames.push(cone);
    }
    const puffs = [];
    for (let p = 0; p < 2; p++) {
        const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 0), smokeMat);
        puff.position.set(-0.2 + p * 0.45, 1.9 + p * 0.45, 0);
        wreckGrp.add(puff);
        puffs.push(puff);
    }
    wreckGrp.visible = false;
    root.add(wreckGrp);

    function applyPose(anim, frameIdx = 0, totalFrames = 4) {
        const phase = (frameIdx / Math.max(1, totalFrames)) * Math.PI * 2;
        const isWreck = anim === "wreck";
        activeGrp.visible = !isWreck;
        wreckGrp.visible = isWreck;
        fanHub.rotation.z = phase;
        flames.forEach((fl, i) => {
            fl.scale.y = 0.82 + 0.32 * Math.sin(phase + i * 1.4);
        });
        puffs.forEach((pf, i) => {
            pf.position.y = 1.85 + ((frameIdx + i * 2) % 4) * 0.22;
        });
    }
    applyPose("active", 0, 4);
    return { root, applyPose };
}

function buildFurnaceAssembly(THREE, { scale = 1, horizontal = false } = {}) {
    const g = new THREE.Group();
    const ivory = new THREE.MeshStandardMaterial({ color: "#DEDBD2", roughness: 0.62, metalness: 0.14 });
    const steel = new THREE.MeshStandardMaterial({ color: "#505961", roughness: 0.44, metalness: 0.72 });
    const trimBlue = new THREE.MeshStandardMaterial({ color: "#5E9AD2", roughness: 0.55 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.75, 2.55, 1.75), ivory);
    body.position.y = 1.28;
    const collar = new THREE.Mesh(new THREE.BoxGeometry(1.90, 0.22, 1.90), steel);
    collar.position.y = 2.48;
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.05, 0.14), steel);
    door.position.set(0, 0.85, 0.90);
    const plaque = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.22, 0.08), trimBlue);
    plaque.position.set(0, 1.78, 0.90);
    // Twin tall clean steel chimneys — STRICTLY ZERO SMOKE PUFFS (Panels 2.4 & 3.3!)
    for (const sx of [-0.46, 0.46]) {
        const flue = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 1.65, 10), steel);
        flue.position.set(sx, 3.35, -0.25);
        g.add(flue);
    }
    g.add(body, collar, door, plaque);
    if (horizontal) {
        g.rotation.z = Math.PI / 2;
        g.position.set(1.2, 0.72, 0);
    }
    g.scale.setScalar(scale);
    return g;
}

function buildSmokelessFurnacePad(THREE) {
    const root = new THREE.Group();
    const pad = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.24, 3.4), new THREE.MeshStandardMaterial({ color: "#9C9B94", roughness: 0.92 }));
    pad.position.y = 0.12;
    root.add(pad);

    const intact = buildFurnaceAssembly(THREE, { scale: 0.92 });
    intact.position.y = 0.24;
    root.add(intact);

    const lampOn = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), new THREE.MeshStandardMaterial({ color: "#FFF2C8", emissive: "#FFD07A", emissiveIntensity: 1.5 }));
    lampOn.position.set(0.95, 2.35, 0.95);
    intact.add(lampOn);

    const rubble = new THREE.Group();
    const toppled = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.95, 1.9), new THREE.MeshStandardMaterial({ color: "#686660", roughness: 0.92 }));
    toppled.position.set(0.1, 0.55, 0);
    toppled.rotation.z = 0.35;
    rubble.add(toppled);
    const flue = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.18, 1.4, 8), new THREE.MeshStandardMaterial({ color: "#3D4145", roughness: 0.8 }));
    flue.rotation.x = Math.PI / 2;
    flue.position.set(-0.55, 0.42, 0.4);
    rubble.add(flue);
    rubble.visible = false;
    root.add(rubble);

    function applyPose(anim, frameIdx = 0) {
        const isRubble = anim === "rubble";
        intact.visible = !isRubble;
        rubble.visible = isRubble;
        lampOn.visible = anim === "cold" && frameIdx % 2 === 0;
        if (anim === "damaged") {
            intact.rotation.z = 0.08;
        } else {
            intact.rotation.z = 0;
        }
    }
    applyPose("cold", 0);
    return { root, applyPose };
}

function buildFurnaceLowLoader(THREE) {
    const root = new THREE.Group();
    const steel = new THREE.MeshStandardMaterial({ color: "#494E52", roughness: 0.58, metalness: 0.6 });
    const cabMat = new THREE.MeshStandardMaterial({ color: "#D6D3C9", roughness: 0.65 });
    const tireMat = new THREE.MeshStandardMaterial({ color: "#232528", roughness: 0.92 });

    const deck = new THREE.Group();
    root.add(deck);
    const bed = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.24, 4.4), steel);
    bed.position.set(0, 0.42, 0.55);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.55, 1.18, 1.35), cabMat);
    cab.position.set(0, 0.92, -2.0);
    deck.add(bed, cab);

    const wheels = [];
    for (const wz of [-2.1, -0.7, 1.5, 2.2]) {
        for (const sx of [-0.95, 0.95]) {
            const w = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 10), tireMat);
            w.rotation.z = Math.PI / 2;
            w.position.set(sx, 0.32, wz);
            deck.add(w);
            wheels.push(w);
        }
    }

    const cargo = buildFurnaceAssembly(THREE, { scale: 0.52, horizontal: true });
    cargo.position.set(0.70, 0.92, 0.72);
    deck.add(cargo);

    function applyPose(anim, frameIdx = 0) {
        deck.position.y = anim === "moving" ? (frameIdx % 2 === 0 ? 0.03 : 0.0) : 0;
        deck.rotation.z = anim === "wreck" ? 0.14 : 0;
        wheels.forEach((w) => { w.rotation.x = frameIdx * 0.6; });
    }
    applyPose("parked", 0);
    return { root, applyPose };
}

function buildUnBandedGenevaTank(THREE, materials, isLight = false) {
    const built = isLight
        ? buildOscillatingTank(THREE, materials, {})
        : buildPrecisionTank(THREE, materials, {});
    const unBandMat = new THREE.MeshStandardMaterial({
        color: UN_PALE_BLUE,
        roughness: 0.42,
        metalness: 0.14
    });
    // Bake the wet pale-blue UN turret band & stripes directly (team: false!)
    built.root.traverse((obj) => {
        if (obj.isMesh && obj.userData?.team) {
            obj.material = unBandMat;
            delete obj.userData.team;
        }
    });
    // Combine turret onto hull pivot for unified single-sheet set-piece render
    const { hull, turret } = built.layers;
    if (turret && built.markers?.turretPivot) {
        turret.position.copy(built.markers.turretPivot);
    }
    function applyPose(anim, frameIdx = 0) {
        if (built.applyFrame) {
            built.applyFrame("hull", anim === "move" ? frameIdx : 0);
            built.applyFrame("turret", anim === "fire" && frameIdx === 1 ? 1 : 0);
        }
        if (hull) hull.position.y = anim === "move" ? (frameIdx % 2 === 0 ? 0.03 : 0) : 0;
    }
    applyPose("idle", 0);
    return { root: built.root, applyPose };
}

function buildTruceMedicalTent(THREE) {
    const root = new THREE.Group();
    const canvasWhite = new THREE.MeshStandardMaterial({ color: "#F1EFE8", roughness: 0.90 });
    const paleBlue = new THREE.MeshStandardMaterial({ color: MED_PALE_BLUE, roughness: 0.70 });
    const wood = new THREE.MeshStandardMaterial({ color: "#684B32", roughness: 0.88 });
    const sand = new THREE.MeshStandardMaterial({ color: "#B8A586", roughness: 0.96 });
    const lampMat = new THREE.MeshStandardMaterial({ color: "#FFE2A4", emissive: "#FFB84D", emissiveIntensity: 1.4 });

    const pad = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.12, 3.0), sand);
    pad.position.y = 0.06;
    root.add(pad);

    // Interior: map table with 3 chairs & 3 figures (Panel 4.2: NO chair empty!)
    const table = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.42, 0.78), wood);
    table.position.set(0, 0.33, 0);
    root.add(table);
    const mapSheet = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.03, 0.56), new THREE.MeshStandardMaterial({ color: "#E6DFC8", roughness: 0.9 }));
    mapSheet.position.set(0, 0.55, 0);
    root.add(mapSheet);
    const coatColors = ["#5B6B56", "#3E3B38", "#E6E4DC"]; // UN doctor, Front priest, Geneva chemist
    for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + 0.4;
        const fx = Math.cos(a) * 0.78;
        const fz = Math.sin(a) * 0.58;
        const fig = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.62, 0.24), new THREE.MeshStandardMaterial({ color: coatColors[i], roughness: 0.86 }));
        fig.position.set(fx, 0.48, fz);
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), new THREE.MeshStandardMaterial({ color: "#CFA07E", roughness: 0.85 }));
        head.position.set(fx, 0.88, fz);
        root.add(fig, head);
    }

    // Timber corner posts & ridged white canvas roof + pale-blue medical band (ZERO red!)
    for (const sx of [-1.6, 1.6]) {
        for (const sz of [-1.15, 1.15]) {
            const p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.25, 6), wood);
            p.position.set(sx, 0.68, sz);
            root.add(p);
        }
    }
    const roofL = new THREE.Mesh(new THREE.BoxGeometry(3.45, 0.08, 1.55), canvasWhite);
    roofL.position.set(0, 1.48, -0.62);
    roofL.rotation.x = 0.38;
    const roofR = new THREE.Mesh(new THREE.BoxGeometry(3.45, 0.08, 1.55), canvasWhite);
    roofR.position.set(0, 1.48, 0.62);
    roofR.rotation.x = -0.38;
    const ridgeBand = new THREE.Mesh(new THREE.BoxGeometry(3.48, 0.12, 0.26), paleBlue);
    ridgeBand.position.set(0, 1.76, 0);
    root.add(roofL, roofR, ridgeBand);

    // Side curtains shown when `closed`
    const closedFlaps = new THREE.Group();
    for (const sz of [-1.12, 1.12]) {
        const flap = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.05, 0.06), canvasWhite);
        flap.position.set(0, 0.65, sz);
        closedFlaps.add(flap);
    }
    closedFlaps.visible = false;
    root.add(closedFlaps);

    // Pale-blue medical flag mast (never red cross or crescent!)
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 2.55, 6), wood);
    mast.position.set(1.55, 1.38, -1.10);
    const flagPivot = new THREE.Group();
    flagPivot.position.set(1.55, 2.38, -1.10);
    const flagBlue = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.48, 0.04), paleBlue);
    flagBlue.position.x = 0.41;
    const flagStripe = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.11, 0.05), canvasWhite);
    flagStripe.position.x = 0.41;
    flagPivot.add(flagBlue, flagStripe);
    root.add(mast, flagPivot);

    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.10, 6, 5), lampMat);
    lamp.position.set(0, 1.15, 0);
    root.add(lamp);

    function applyPose(anim, frameIdx = 0, totalFrames = 4) {
        closedFlaps.visible = anim === "closed";
        lamp.visible = anim !== "damaged";
        flagPivot.rotation.y = anim === "open" ? Math.sin((frameIdx / Math.max(1, totalFrames)) * Math.PI * 2) * 0.25 : 0;
        root.rotation.z = anim === "damaged" ? 0.07 : 0;
    }
    applyPose("open", 0, 4);
    return { root, applyPose };
}

function makeCivilianPerson(THREE, materials, { uniformColor, vestColor, hatColor, scale = 1, seed = 1 }) {
    const rig = createInfantryRig(THREE, materials, {
        uniformColor, vestColor, helmetColor: hatColor, bootsColor: "#3D3229", skinColor: "#C89572", accentColor: "#6E5A46", bulkScale: 0.9, seed
    });
    rig.root.traverse((o) => {
        if (o.isMesh && o.userData?.team) { o.visible = false; delete o.userData.team; }
    });
    rig.helmetMount.clear();
    if (rig.backpackMount) rig.backpackMount.clear();
    rig.root.scale.setScalar(scale);
    return rig;
}

function buildMarsaZarqaEvacuees(THREE, materials) {
    const root = new THREE.Group();
    // Fisherman (holding brass compass), child from the roof (with blanket), elder/mother
    const father = makeCivilianPerson(THREE, materials, { uniformColor: "#5C6D78", vestColor: "#B8A98E", hatColor: "#8C6F52", scale: 0.95, seed: 41 });
    father.root.position.set(-0.62, 0, 0.15);
    const compass = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.05, 8), new THREE.MeshStandardMaterial({ color: "#D4AE52", metalness: 0.8, roughness: 0.25 }));
    compass.position.set(0.12, 1.42, -0.58);
    father.root.add(compass);

    const child = makeCivilianPerson(THREE, materials, { uniformColor: "#9E7858", vestColor: "#D6CCB8", hatColor: "#3F352E", scale: 0.68, seed: 42 });
    child.root.position.set(0.12, 0, 0.25);
    const blanket = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.58, 7), new THREE.MeshStandardMaterial({ color: "#8E7A62", roughness: 0.95 }));
    blanket.rotation.z = Math.PI / 2;
    blanket.position.set(0, 1.48, 0.42);
    child.root.add(blanket);

    const mother = makeCivilianPerson(THREE, materials, { uniformColor: "#6B504A", vestColor: "#C8B89E", hatColor: "#E0D6C4", scale: 0.90, seed: 43 });
    mother.root.position.set(0.75, 0, -0.18);

    root.add(father.root, child.root, mother.root);
    const rigs = [father, child, mother];

    function applyPose(anim, frameIdx = 0) {
        rigs.forEach((r, i) => {
            if (anim === "walk") {
                applyWalkPose(r, (frameIdx + i * 2) % 6);
            } else {
                resetRigPose(r);
            }
        });
    }
    applyPose("idle", 0);
    return { root, applyPose };
}

function buildMarsaZarqaCart(THREE, materials) {
    const root = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: "#684B32", roughness: 0.90 });
    const rug = new THREE.MeshStandardMaterial({ color: "#8E4B3E", roughness: 0.94 });
    const bedding = new THREE.MeshStandardMaterial({ color: "#DFD6C4", roughness: 0.92 });
    const clay = new THREE.MeshStandardMaterial({ color: "#B26B46", roughness: 0.88 });
    const brass = new THREE.MeshStandardMaterial({ color: "#C89548", metalness: 0.72, roughness: 0.34 });

    const cart = new THREE.Group();
    cart.position.set(0, 0, 0.35);
    const bed = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.16, 2.2), wood);
    bed.position.y = 0.72;
    cart.add(bed);
    const wheels = [];
    for (const sx of [-0.96, 0.96]) {
        const w = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.08, 6, 12), wood);
        w.rotation.y = Math.PI / 2;
        w.position.set(sx, 0.56, 0.15);
        cart.add(w);
        wheels.push(w);
    }
    const cargoRug = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 1.45, 8), rug);
    cargoRug.rotation.z = Math.PI / 2;
    cargoRug.position.set(0, 1.05, 0.10);
    const cargoBed = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.45, 0.95), bedding);
    cargoBed.position.set(0, 1.04, 0.72);
    const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.13, 0.58, 8), clay);
    jar.position.set(-0.42, 1.08, -0.42);
    const kettle = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), brass);
    kettle.position.set(0.38, 0.96, -0.42);
    cart.add(cargoRug, cargoBed, jar, kettle);
    root.add(cart);

    const puller = makeCivilianPerson(THREE, materials, { uniformColor: "#8E8068", vestColor: "#DFD5C2", hatColor: "#5E5246", scale: 0.92, seed: 55 });
    puller.root.position.set(0, 0, -1.65);
    root.add(puller.root);

    function applyPose(anim, frameIdx = 0) {
        if (anim === "push") {
            applyWalkPose(puller, frameIdx % 6);
            cart.position.y = frameIdx % 2 === 0 ? 0.03 : 0;
            wheels.forEach((w) => { w.rotation.x = frameIdx * 0.55; });
        } else {
            resetRigPose(puller);
            cart.position.y = 0;
        }
    }
    applyPose("idle", 0);
    return { root, applyPose };
}

export function buildStorySetpiece(THREE, materials, spec) {
    switch (spec.kind) {
        case "station-one": return buildStationOne(THREE, materials);
        case "alpine-cooling-station": return buildAlpineCoolingStation(THREE, materials);
        case "smokeless-furnace-pad": return buildSmokelessFurnacePad(THREE);
        case "smokeless-furnace-lowloader": return buildFurnaceLowLoader(THREE);
        case "gec-tank-un-band": return buildUnBandedGenevaTank(THREE, materials, false);
        case "gec-light-tank-un-band": return buildUnBandedGenevaTank(THREE, materials, true);
        case "truce-medical-tent": return buildTruceMedicalTent(THREE);
        case "marsa-zarqa-evacuees": return buildMarsaZarqaEvacuees(THREE, materials);
        case "marsa-zarqa-cart": return buildMarsaZarqaCart(THREE, materials);
        default: throw new Error(`Unknown GT12 story set-piece kind: ${spec.kind}`);
    }
}
