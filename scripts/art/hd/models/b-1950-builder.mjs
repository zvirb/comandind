/**
 * Faction B 1950s NALF Camouflaged Workshop Truck (GB-V01, sprite id `b-1950-builder`, `builder` 3x size).
 * Period look (1947-1956 surplus 8x8 heavy tank-transporter field workshop):
 *   - Facing North (-Z), +Y up, +X East.
 *   - Long eight-wheeled (8x8) riveted ladder chassis with 4 axles of chunky lugged rubber
 *     tyres on steel rims (spinning in `move`).
 *   - Prominent bonneted 1950s cab up front with polished chrome radiator grille, wrap-around
 *     chrome bumper, twin chrome-bezel round headlamps, split flat glass windscreen, cab roof
 *     hatch, twin wing mirrors, and vertical exhaust stack.
 *   - Rear timber-planked workshop flatbed covered partway by patched olive-tan canvas arches
 *     and draped perforated desert camouflage netting, loaded with strapped oil drums, wooden
 *     crates, spare tyre, and a folding riveted steel lattice crane boom along the spine.
 *   - Animations: `idle` (subtle cab idle & exhaust puff), `move` (8 spinning wheels & gentle
 *     canvas vibration), `fire` (brief amber warning beacon pulse), `deploy` (4-frame outrigger
 *     jacks drop, crane boom raises, canvas side flaps fold out & workshop lamps light),
 *     `death` (collapsed crane & tilted frame).
 * Zero futuristic tech, screens, or green crystals.
 */
function seededRng(seed) {
    let s = seed >>> 0;
    return () => {
        s |= 0;
        s = (s + 0x6d2b79f5) | 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function createCamoNetMaterial(THREE, seed = 1201) {
    const size = 256;
    const rng = seededRng(seed);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");

    ctx.clearRect(0, 0, size, size);
    ctx.strokeStyle = "rgba(68,60,40,0.82)";
    ctx.lineWidth = 3;
    for (let i = 0; i <= size; i += 16) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, size);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(size, i);
        ctx.stroke();
    }
    const colors = ["#A89466", "#736F48", "#8C7B52", "#5D5B3B", "#B8A272"];
    for (let i = 0; i < 165; i++) {
        ctx.save();
        ctx.translate(rng() * size, rng() * size);
        ctx.rotate((rng() - 0.5) * 1.4);
        ctx.fillStyle = colors[Math.floor(rng() * colors.length)];
        const w = 14 + rng() * 26;
        const h = 7 + rng() * 14;
        ctx.fillRect(-w * 0.5, -h * 0.5, w, h);
        ctx.restore();
    }

    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    return new THREE.MeshStandardMaterial({
        map,
        transparent: true,
        alphaTest: 0.25,
        roughness: 0.94,
        metalness: 0.02,
        side: THREE.DoubleSide
    });
}

function createWoodPlankMaterial(THREE, seed = 1202) {
    const size = 128;
    const rng = seededRng(seed);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = "#5B432A";
    ctx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += 16) {
        const d = Math.round((rng() - 0.5) * 20);
        ctx.fillStyle = `rgb(${118 + d},${88 + d},${56 + d})`;
        ctx.fillRect(0, y + 1, size, 13);
    }
    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    return new THREE.MeshStandardMaterial({ map, roughness: 0.90, metalness: 0.05 });
}

function buildTruckWheel(THREE, treadMat, rimMat, darkSteel, treadMeshes) {
    const g = new THREE.Group();

    const tyre = new THREE.Mesh(new THREE.CylinderGeometry(0.49, 0.49, 0.42, 16), treadMat);
    tyre.rotation.z = Math.PI / 2;
    g.add(tyre);
    treadMeshes.push(tyre);

    // Chunky tread lugs so wheel spin reads clearly
    for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        const lug = new THREE.Mesh(new THREE.BoxGeometry(0.43, 0.07, 0.10), darkSteel);
        lug.position.set(0, Math.cos(a) * 0.47, Math.sin(a) * 0.47);
        lug.rotation.x = -a;
        g.add(lug);
    }

    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.45, 10), rimMat);
    rim.rotation.z = Math.PI / 2;
    g.add(rim);

    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.49, 8), darkSteel);
    hub.rotation.z = Math.PI / 2;
    g.add(hub);

    return g;
}

export function buildUnit(THREE, materials, spec) {
    const pal = spec.palette || materials.PALETTES.nod;
    const { markTeam } = materials;

    const oliveBody = materials.createArmorMaterial("#788062", { seed: 1210, seamCount: 4, rivetDensity: 0.85 });
    const slatePatch = materials.createArmorMaterial("#62696E", { seed: 1211, seamCount: 3, rivetDensity: 0.65 });
    const canvasTan = materials.createArmorMaterial("#B8A276", { seed: 1212, seamCount: 3, rivetDensity: 0.12 });
    const canvasOlive = materials.createArmorMaterial("#807D56", { seed: 1213, seamCount: 2, rivetDensity: 0.10 });
    const camoNetMat = createCamoNetMaterial(THREE, 1201);
    const woodDeck = createWoodPlankMaterial(THREE, 1202);
    const crateMat = materials.createArmorMaterial("#997D52", { seed: 1214, seamCount: 2, rivetDensity: 0.08 });
    const crimson = materials.createArmorMaterial(pal.crimsonPrimary || "#C92424", { seed: 1215, seamCount: 2, rivetDensity: 0.40 });
    const chrome = materials.createMetalMaterial("#EDF1F6", { seed: 1216, roughness: 0.28, metalness: 0.50 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#2E3338", { seed: 1217, roughness: 0.52, metalness: 0.48 });
    const rustSteel = materials.createMetalMaterial("#8C503B", { seed: 1218, roughness: 0.64, metalness: 0.40 });
    const drumAmber = materials.createMetalMaterial("#BD7B30", { seed: 1219, roughness: 0.46, metalness: 0.42 });
    const rimSteel = materials.createMetalMaterial("#B2B8C0", { seed: 1220, roughness: 0.34, metalness: 0.44 });
    const windscreen = new THREE.MeshStandardMaterial({
        color: "#6A8290",
        roughness: 0.16,
        metalness: 0.55
    });
    const headlampMat = materials.createEmissiveMaterial("#FFF0B8", 1.25);
    const beaconAmber = materials.createEmissiveMaterial("#FFB020", 1.5);
    const workLampGlow = materials.createEmissiveMaterial("#FFD270", 0.0);
    const exhaustMat = new THREE.MeshStandardMaterial({
        color: "#68645D",
        roughness: 0.98,
        metalness: 0.0,
        transparent: true,
        opacity: 0.42
    });
    const treadMatA = materials.createTreadMaterial(0.0, "#24262A");
    const treadMatB = materials.createTreadMaterial(0.5, "#24262A");

    const root = new THREE.Group();
    const hull = new THREE.Group();
    root.add(hull);

    // --- 1. Riveted 8x8 Chassis Ladder Frame & 4 Axles ---
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.38, 5.26), darkSteel);
    chassis.position.set(0, 0.54, 0.0);
    hull.add(chassis);

    const treadMeshes = [];
    const wheelGroups = [];
    const axleZs = [-1.96, -0.68, 0.62, 1.92];
    for (const az of axleZs) {
        const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 2.74, 8), darkSteel);
        axle.rotation.z = Math.PI / 2;
        axle.position.set(0, 0.49, az);
        hull.add(axle);

        for (const side of [-1, 1]) {
            const wg = buildTruckWheel(THREE, treadMatA, rimSteel, darkSteel, treadMeshes);
            wg.position.set(side * 1.32, 0.49, az);
            hull.add(wg);
            wheelGroups.push(wg);
        }
    }

    // Steel mudguard wheel fenders along both sides
    for (const side of [-1, 1]) {
        const fender = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.10, 4.96), slatePatch);
        fender.position.set(side * 1.30, 1.04, -0.02);
        hull.add(fender);
    }

    // --- 2. Prominent Chrome-Nosed Bonneted 1950s Cab (-Z North front) ---
    const cabGroup = new THREE.Group();
    hull.add(cabGroup);

    // Long surplus bonnet / engine hood
    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.72, 1.38), oliveBody);
    hood.position.set(0, 1.18, -2.04);
    cabGroup.add(hood);

    const hoodTop = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.12, 1.32), slatePatch);
    hoodTop.position.set(0, 1.56, -2.04);
    cabGroup.add(hoodTop);

    // Polished chrome radiator grille & wrap-around front bumper
    const grilleFrame = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.62, 0.12), chrome);
    grilleFrame.position.set(0, 1.16, -2.74);
    cabGroup.add(grilleFrame);
    const grilleRecess = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.48, 0.13), darkSteel);
    grilleRecess.position.set(0, 1.16, -2.745);
    cabGroup.add(grilleRecess);
    for (let gx = -0.44; gx <= 0.45; gx += 0.22) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.48, 0.15), chrome);
        bar.position.set(gx, 1.16, -2.755);
        cabGroup.add(bar);
    }

    const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(2.86, 0.26, 0.26), chrome);
    frontBumper.position.set(0, 0.72, -2.84);
    cabGroup.add(frontBumper);

    // Twin round chrome-bezel headlamps
    for (const side of [-1, 1]) {
        const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.18, 10), chrome);
        bezel.rotation.x = Math.PI / 2;
        bezel.position.set(side * 1.02, 1.16, -2.66);
        cabGroup.add(bezel);
        const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.20, 10), headlampMat);
        lens.rotation.x = Math.PI / 2;
        lens.position.set(side * 1.02, 1.16, -2.68);
        cabGroup.add(lens);
    }

    // Main riveted upright cab
    const cabBody = new THREE.Mesh(new THREE.BoxGeometry(2.38, 1.18, 1.18), oliveBody);
    cabBody.position.set(0, 1.54, -0.96);
    cabGroup.add(cabBody);

    const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.14, 1.12), slatePatch);
    cabRoof.position.set(0, 2.18, -0.96);
    cabGroup.add(cabRoof);

    // Team-coloured cab roof stripe & door panels
    const cabStripe = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.08, 0.62), crimson);
    cabStripe.position.set(0, 2.26, -0.96);
    markTeam(cabStripe);
    cabGroup.add(cabStripe);

    for (const side of [-1, 1]) {
        const doorTeam = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.44, 0.76), crimson);
        doorTeam.position.set(side * 1.21, 1.38, -0.96);
        markTeam(doorTeam);
        cabGroup.add(doorTeam);

        // Side cab glass & wing mirror
        const sWin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 0.62), windscreen);
        sWin.position.set(side * 1.20, 1.82, -0.98);
        cabGroup.add(sWin);
        const mirrorArm = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.04, 0.04), chrome);
        mirrorArm.position.set(side * 1.32, 1.80, -1.46);
        cabGroup.add(mirrorArm);
        const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, 0.14), chrome);
        mirror.position.set(side * 1.46, 1.80, -1.46);
        cabGroup.add(mirror);
    }

    // Split flat glass windscreen with center divider & brow visor
    for (const side of [-1, 1]) {
        const pane = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.42, 0.08), windscreen);
        pane.position.set(side * 0.56, 1.84, -1.56);
        cabGroup.add(pane);
    }
    const brow = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.08, 0.26), darkSteel);
    brow.position.set(0, 2.10, -1.62);
    brow.rotation.x = 0.20;
    cabGroup.add(brow);

    // Cab roof amber beacon
    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.16, 8), beaconAmber);
    beacon.position.set(-0.68, 2.34, -1.16);
    cabGroup.add(beacon);

    // Vertical exhaust stack behind cab (right side) + idle exhaust puff
    const exhaustPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 1.38, 8), chrome);
    exhaustPipe.position.set(1.28, 1.72, -0.26);
    cabGroup.add(exhaustPipe);
    const exhaustPuff = new THREE.Mesh(new THREE.SphereGeometry(0.16, 7, 5), exhaustMat);
    exhaustPuff.position.set(1.28, 2.58, -0.26);
    cabGroup.add(exhaustPuff);

    // --- 3. Rear Timber-Planked Workshop Flatbed ---
    const bed = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.18, 3.04), woodDeck);
    bed.position.set(0, 1.12, 1.24);
    hull.add(bed);

    const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.22, 0.18), darkSteel);
    rearBumper.position.set(0, 0.78, 2.74);
    hull.add(rearBumper);

    // Low steel side bed rails
    for (const side of [-1, 1]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.30, 3.00), darkSteel);
        rail.position.set(side * 1.32, 1.34, 1.24);
        hull.add(rail);
    }

    // Strapped oil drums, wooden supply crates & spare tyre on flatbed
    for (const [dx, dz, mat] of [
        [-0.86, 2.18, drumAmber], [-0.86, 1.76, rustSteel], [0.88, 2.22, rustSteel]
    ]) {
        const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.56, 10), mat);
        drum.position.set(dx, 1.49, dz);
        hull.add(drum);
    }
    const crateA = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.42, 0.56), crateMat);
    crateA.position.set(0.84, 1.42, 1.62);
    hull.add(crateA);

    // Spare tyre strapped to rear tailgate
    const spareTyre = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.12, 7, 12), treadMatA);
    spareTyre.position.set(-0.34, 1.26, 2.78);
    hull.add(spareTyre);

    // Interior warm workshop lamps (illuminated in `deploy`)
    const shopLamps = [];
    for (const side of [-1, 1]) {
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), workLampGlow);
        lamp.position.set(side * 0.92, 1.62, 0.72);
        hull.add(lamp);
        shopLamps.push(lamp);
    }

    // --- 4. Patched Canvas Tilt Arches, Folding Flaps & Draped Desert Camo Netting ---
    const archGeo = new THREE.CylinderGeometry(1.18, 1.18, 1.76, 14, 1, true, Math.PI / 2, Math.PI);
    const canvasRoof = new THREE.Mesh(archGeo, canvasTan);
    canvasRoof.rotation.x = Math.PI / 2;
    canvasRoof.scale.set(1.08, 0.52, 1.0);
    canvasRoof.position.set(0, 1.56, 0.62);
    hull.add(canvasRoof);

    // Canvas ribs & team-coloured side banner flaps (fold outward during `deploy`)
    const flapPivots = [];
    for (const side of [-1, 1]) {
        const flapPivot = new THREE.Group();
        flapPivot.position.set(side * 1.28, 1.62, 0.62);
        hull.add(flapPivot);

        const flap = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.44, 1.72), canvasOlive);
        flap.position.set(0, -0.22, 0);
        flapPivot.add(flap);

        const banner = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.22, 1.28), crimson);
        banner.position.set(side * 0.02, -0.20, 0);
        markTeam(banner);
        flapPivot.add(banner);

        flapPivots.push({ pivot: flapPivot, side });
    }

    // Draped perforated desert camo netting across canvas tilt & forward bed edge
    const netMat = camoNetMat;
    const camoDrape = new THREE.Mesh(new THREE.PlaneGeometry(2.74, 2.02), netMat);
    camoDrape.rotation.x = -Math.PI / 2 + 0.08;
    camoDrape.position.set(0, 2.26, 0.88);
    hull.add(camoDrape);

    // --- 5. Folding Riveted Steel Lattice Crane Boom along Spine (visible above tilt!) ---
    const cranePivot = new THREE.Group();
    cranePivot.position.set(0, 2.34, 2.18);
    root.add(cranePivot);

    // Twin vertical crane mount pedestals tying boom base down to rear flatbed
    for (const sx of [-0.28, 0.28]) {
        const ped = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.96, 0.30), darkSteel);
        ped.position.set(sx, 1.72, 2.18);
        hull.add(ped);
    }

    // Twin open lattice steel side girders extending forward over canvas
    for (const sx of [-0.26, 0.26]) {
        const girder = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.30, 2.74), darkSteel);
        girder.position.set(sx, 0.16, -1.34);
        cranePivot.add(girder);
    }
    for (let cz = -2.44; cz <= -0.22; cz += 0.55) {
        const cross = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.32, 0.08), rustSteel);
        cross.position.set(0, 0.16, cz);
        cranePivot.add(cross);
    }
    const winchDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.68, 8), rimSteel);
    winchDrum.rotation.z = Math.PI / 2;
    winchDrum.position.set(0, 0.24, -0.20);
    cranePivot.add(winchDrum);
    const craneHook = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 0.24), chrome);
    craneHook.position.set(0, 0.14, -2.66);
    cranePivot.add(craneHook);

    // --- 6. Deployable Side Outrigger Stabilizer Jacks ---
    const outriggers = [];
    for (const side of [-1, 1]) {
        for (const oz of [0.16, 2.04]) {
            const g = new THREE.Group();
            g.position.set(side * 1.18, 0.58, oz);
            root.add(g);

            const arm = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.16, 0.22), darkSteel);
            arm.position.set(-side * 0.28, 0, 0);
            g.add(arm);

            const pad = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.12, 0.38), rustSteel);
            pad.position.set(side * 0.12, -0.18, 0);
            g.add(pad);

            outriggers.push({ group: g, pad, side });
        }
    }

    return {
        root,
        treadMeshes,
        treadMatA,
        treadMatB,
        applyPose(anim, frameIdx, totalFrames = 1) {
            const t = totalFrames > 1 ? frameIdx / (totalFrames - 1) : 0;
            const phase = (frameIdx / Math.max(1, totalFrames)) * Math.PI * 2;

            // Reset baseline transforms
            hull.position.y = 0;
            hull.rotation.z = 0;
            camoDrape.position.y = 2.26;
            exhaustPuff.visible = true;
            exhaustPuff.position.y = 2.58;
            workLampGlow.emissiveIntensity = 0.0;
            beaconAmber.emissiveIntensity = 1.4;
            cranePivot.rotation.set(0, 0, 0);
            for (const o of outriggers) {
                o.group.position.x = o.side * 1.18;
                o.pad.position.y = -0.18;
            }
            for (const fp of flapPivots) {
                fp.pivot.rotation.z = 0;
            }

            if (anim === "deploy") {
                const dt = (frameIdx + 1) / 4;
                cranePivot.rotation.x = dt * 0.96;
                cranePivot.rotation.y = dt * 0.22;
                for (const o of outriggers) {
                    o.group.position.x = o.side * (1.18 + dt * 0.72);
                    o.pad.position.y = -0.18 - dt * 0.28;
                }
                for (const fp of flapPivots) {
                    fp.pivot.rotation.z = -fp.side * dt * 1.12;
                }
                workLampGlow.emissiveIntensity = dt * 1.85;
                beaconAmber.emissiveIntensity = frameIdx % 2 === 0 ? 2.4 : 1.1;
            } else if (anim === "move") {
                wheelGroups.forEach((wg) => {
                    wg.rotation.x = -phase;
                });
                hull.position.y = frameIdx % 2 === 0 ? 0.03 : 0.0;
                camoDrape.position.y = frameIdx % 2 === 0 ? 2.28 : 2.25;
                exhaustPuff.position.y = 2.66 + (frameIdx % 2) * 0.14;
            } else if (anim === "fire") {
                // Unarmed builder: brief amber warning beacon pulse
                beaconAmber.emissiveIntensity = frameIdx % 2 === 0 ? 2.8 : 0.9;
                workLampGlow.emissiveIntensity = frameIdx % 2 === 0 ? 1.4 : 0.4;
            } else if (anim === "death") {
                cranePivot.rotation.set(-0.22, 0.34, 0.42);
                hull.rotation.z = 0.08 + t * 0.06;
                hull.position.y = -0.10;
                exhaustPuff.visible = false;
                beaconAmber.emissiveIntensity = 0.0;
                for (const fp of flapPivots) {
                    fp.pivot.rotation.z = fp.side * 0.24;
                }
            } else {
                // idle
                hull.position.y = frameIdx % 2 === 0 ? 0.0 : 0.015;
                exhaustPuff.position.y = 2.58 + (frameIdx % 2) * 0.08;
            }
        }
    };
}
