/**
 * Faction A 1950s UNCC Air Defence Missile Site (GA-W31, sprite id `a-1950-air-defence-missile-site`, 3x3 tiles, headroom 2.6).
 * Real-world inspiration: US Army Nike Ajax surface-to-air missile batteries (1954).
 * - Exact 3x3 poured-concrete compound pad with hollow 4-strip pale UN blue (`#6FB1E4`) `markTeam` curb trim.
 * - West/Center: flat blast-deflector concrete launch apron ringed by a U-shaped sloped earth revetment berm,
 *   carrying three slim white finned 2-stage Nike Ajax SAMs on olive elevating rails:
 *     - `unpowered`: rails lowered nearly flat (`-0.08 rad`), radar still, lights dark.
 *     - `idle`: rails elevated to ~55° (`-0.96 rad`), gentle radar sweep.
 *     - `active`: rails raised steeply to ~72° (`-1.25 rad`) with slight tracking yaw and launch-rail ignition
 *       exhaust + smoke plume under alternating rails (`f === 2` center, `f === 4` outer; guarded during `build`).
 * - North-East: short bolted open-lattice steel radar tower on concrete footings with rotating open-mesh
 *   acquisition dish and aviation beacon (apex <= 2.25 inside `headroomTiles: 2.6`).
 * - South-East: riveted olive M33 fire-control van on rubber tires and leveling jacks with warm slit window,
 *   brass gauge box, louvered vents, UN blue side stripe, radio whip, and armored control cables to rails & tower.
 */
import {
    Z_DEPTH_SCALE,
    createGroundPlate,
    createScaffoldGroup,
    createDamageScorchGroup,
    createRubbleGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

function addStrut(THREE, parent, a, b, radius, mat) {
    const va = new THREE.Vector3(a[0], a[1], a[2]);
    const vb = new THREE.Vector3(b[0], b[1], b[2]);
    const diff = vb.clone().sub(va);
    const len = diff.length();
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 6), mat);
    mesh.position.copy(va).add(vb).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), diff.normalize());
    parent.add(mesh);
}

export function buildBuilding(THREE, materials, { widthTiles = 3, heightTiles = 3, palette }) {
    const pal = palette || materials.PALETTES.gdi;
    const { markTeam } = materials;

    const concrete = materials.createArmorMaterial("#85877F", { seed: 3151, seamCount: 3, rivetDensity: 0.12, wear: 0.42 });
    const concreteDark = materials.createArmorMaterial("#585B55", { seed: 3152, seamCount: 2, rivetDensity: 0.12, wear: 0.50 });
    const earth = materials.createArmorMaterial("#7D7056", { seed: 3153, seamCount: 1, rivetDensity: 0.0, wear: 0.56 });
    const olive = materials.createArmorMaterial("#62684B", { seed: 3154, seamCount: 3, rivetDensity: 0.52, wear: 0.42 });
    const oliveDark = materials.createArmorMaterial("#434834", { seed: 3155, seamCount: 2, rivetDensity: 0.40, wear: 0.50 });
    const missileWhite = materials.createArmorMaterial("#ECEAE2", { seed: 3156, seamCount: 1, rivetDensity: 0.06, wear: 0.14 });
    const roofSteel = materials.createArmorMaterial("#4D5359", { seed: 3157, seamCount: 2, rivetDensity: 0.22, wear: 0.40 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#282D32", { seed: 3158, roughness: 0.52, metalness: 0.74 });
    const meshSteel = materials.createMetalMaterial("#C2CBD1", { seed: 3159, roughness: 0.34, metalness: 0.78 });
    const brass = materials.createMetalMaterial("#C2A04E", { seed: 3160, roughness: 0.32, metalness: 0.82 });
    const unBlue = materials.createArmorMaterial("#6FB1E4", { seed: 3161, seamCount: 1, rivetDensity: 0.06, wear: 0.20 });
    const sandbag = materials.createArmorMaterial("#9D8B68", { seed: 3162, seamCount: 1, rivetDensity: 0.0, wear: 0.54 });
    const finRed = materials.createArmorMaterial("#B84A3A", { seed: 3163, seamCount: 0, rivetDensity: 0.0, wear: 0.24 });
    const rubber = new THREE.MeshStandardMaterial({ color: "#1F2124", roughness: 0.92, metalness: 0.08 });
    const cableMat = new THREE.MeshStandardMaterial({ color: "#181A1D", roughness: 0.82, metalness: 0.22 });
    const scorchMat = new THREE.MeshStandardMaterial({ color: "#262523", roughness: 0.96, metalness: 0.04 });

    const lampAmber = materials.createEmissiveMaterial("#FFD06A", 1.45);
    const beaconRed = materials.createEmissiveMaterial("#E85A4A", 1.65);
    const flashCore = materials.createEmissiveMaterial("#FFF4C2", 3.6);
    const flashOuter = materials.createEmissiveMaterial("#FF8022", 2.8);
    const smokeMat = new THREE.MeshStandardMaterial({
        color: "#CFCBC2",
        roughness: 0.96,
        metalness: 0.0,
        transparent: true,
        opacity: 0.68
    });

    const emissiveMats = [lampAmber, beaconRed];
    const baseEmissiveIntensities = [1.45, 1.65];

    const root = new THREE.Group();
    const fullD = heightTiles * Z_DEPTH_SCALE;

    // --- 1. Ground Plate (3x3) & Hollow 4-Strip UN Blue `markTeam` Curb Border ---
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#6B6D65",
        curbColor: "#30332E",
        seed: 3150
    });
    plate.scale.set(0.94, 1.0, 0.94);
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const rimW = 2.64;
    const rimD = 3.74;
    for (const side of [-1, 1]) {
        const curbNS = new THREE.Mesh(new THREE.BoxGeometry(rimW + 0.06, 0.045, 0.066), unBlue);
        curbNS.position.set(0, 0.136, side * (rimD * 0.5));
        markTeam(curbNS);
        body.add(curbNS);

        const curbEW = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.045, rimD - 0.06), unBlue);
        curbEW.position.set(side * (rimW * 0.5), 0.136, 0);
        markTeam(curbEW);
        body.add(curbEW);
    }

    // --- 2. Flat Concrete Launch Apron & U-Shaped Earth Revetment Berm ---
    const apron = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.06, 2.70), concrete);
    apron.position.set(-0.26, 0.14, -0.02);
    body.add(apron);

    // West outer earth bank (low enough not to hide noses in side profile)
    const bermW = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 2.94), earth);
    bermW.position.set(-1.26, 0.20, -0.06);
    bermW.rotation.z = 0.24;
    body.add(bermW);
    const bermWTop = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 2.86), earth);
    bermWTop.position.set(-1.30, 0.32, -0.06);
    body.add(bermWTop);

    // North blast bank
    const bermN = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.28, 0.30), earth);
    bermN.position.set(-0.42, 0.22, -1.48);
    bermN.rotation.x = 0.26;
    body.add(bermN);

    // Short South-West curved earth wing
    const bermSW = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.22, 0.24), earth);
    bermSW.position.set(-0.88, 0.19, 1.38);
    bermSW.rotation.x = -0.26;
    body.add(bermSW);

    // Sandbag clusters bracing the launcher pad corners
    for (const [sx, sz, ry] of [
        [-1.06, -1.24, 0.4],
        [-0.86, -1.30, 0.1],
        [-1.04, 1.18, -0.35],
        [0.44, -1.24, -0.3]
    ]) {
        const bag = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.11, 0.13), sandbag);
        bag.position.set(sx, 0.21, sz);
        bag.rotation.y = ry;
        body.add(bag);
    }

    // --- 3. Three Slim White Finned Nike Ajax Missiles on Olive Elevating Rails ---
    const launcherYaws = [];
    const railPivots = [];
    const missileGroups = [];
    const exhaustGroups = [];
    const railPositions = [
        [0.06, -0.78],
        [0.10, -0.06],
        [0.14, 0.66]
    ];
    // Aim up-left-back (-112°): perpendicular to 45° camera for heroic 3/4 side silhouette & clear exhaust plumes
    const BASE_RAIL_YAW = -1.95;

    for (let i = 0; i < railPositions.length; i++) {
        const [rx, rz] = railPositions[i];

        // Dark concrete blast-deflector plate under each rail tail (extends along +X/+Z behind tail)
        const deflector = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.04, 0.36), scorchMat);
        deflector.position.set(rx + 0.18, 0.175, rz + 0.08);
        deflector.rotation.y = 0.38;
        body.add(deflector);

        const padBase = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.08, 0.40), concreteDark);
        padBase.position.set(rx, 0.20, rz);
        body.add(padBase);

        const yawGroup = new THREE.Group();
        yawGroup.position.set(rx, 0.26, rz);
        yawGroup.rotation.y = BASE_RAIL_YAW;
        body.add(yawGroup);
        launcherYaws.push(yawGroup);

        // Twin olive steel trunnion stanchions
        for (const side of [-1, 1]) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.24, 0.16), oliveDark);
            post.position.set(side * 0.11, 0.12, 0);
            yawGroup.add(post);
        }

        // Elevating rail pivot (+Z forward => negative rotation.x tilts nose skyward)
        const railPivot = new THREE.Group();
        railPivot.position.set(0, 0.20, 0);
        railPivot.rotation.x = -0.84; // Default idle ~48° launch readiness in clear 3/4 profile
        yawGroup.add(railPivot);
        railPivots.push(railPivot);

        // Heavy olive steel I-beam launcher rail
        const railBeam = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.07, 1.24), olive);
        railBeam.position.set(0, -0.04, 0.26);
        railPivot.add(railBeam);
        const railStop = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.12, 0.06), darkSteel);
        railStop.position.set(0, 0.02, -0.36);
        railPivot.add(railStop);

        // Subtle UN blue stencil band on launcher rail cheek
        const railTrim = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.032, 0.34), unBlue);
        railTrim.position.set(0, -0.04, 0.06);
        markTeam(railTrim);
        railPivot.add(railTrim);

        // Hydraulic elevating ram underneath rail
        const ram = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.28, 6), meshSteel);
        ram.position.set(0, -0.14, 0.26);
        ram.rotation.x = 0.55;
        railPivot.add(ram);

        // 2-Stage Nike Ajax Missile resting on rail
        const mGroup = new THREE.Group();
        mGroup.position.set(0, 0.075, 0.28);
        railPivot.add(mGroup);
        missileGroups.push(mGroup);

        // Rear Olive Booster Stage (thick cylinder + 3 big delta booster fins)
        const booster = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.054, 0.52, 10), olive);
        booster.rotation.x = Math.PI * 0.5;
        booster.position.set(0, 0, -0.36);
        mGroup.add(booster);

        const nozzleRing = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.056, 0.07, 10), darkSteel);
        nozzleRing.rotation.x = Math.PI * 0.5;
        nozzleRing.position.set(0, 0, -0.64);
        mGroup.add(nozzleRing);

        for (let f = 0; f < 3; f++) {
            const ang = (f * Math.PI * 2) / 3 + Math.PI / 6;
            const fin = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.14, 0.22), oliveDark);
            fin.position.set(Math.cos(ang) * 0.095, Math.sin(ang) * 0.095, -0.49);
            fin.rotation.z = ang - Math.PI * 0.5;
            mGroup.add(fin);
        }

        // Interstage steel collar
        const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.054, 0.08, 10), darkSteel);
        collar.rotation.x = Math.PI * 0.5;
        collar.position.set(0, 0, -0.06);
        mGroup.add(collar);

        // Forward Slim White Sustainer Stage + Tapered Nose Cone + Cruciform Fins
        const sustainer = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.045, 0.68, 12), missileWhite);
        sustainer.rotation.x = Math.PI * 0.5;
        sustainer.position.set(0, 0, 0.32);
        mGroup.add(sustainer);

        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.06, 12), finRed);
        band.rotation.x = Math.PI * 0.5;
        band.position.set(0, 0, 0.50);
        mGroup.add(band);

        const nose = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.26, 12), missileWhite);
        nose.rotation.x = Math.PI * 0.5;
        nose.position.set(0, 0, 0.79);
        mGroup.add(nose);

        // Rear sustainer delta fins (4 cruciform)
        for (let f = 0; f < 4; f++) {
            const ang = (f * Math.PI) / 2;
            const fin = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.13, 0.18), missileWhite);
            fin.position.set(Math.cos(ang) * 0.075, Math.sin(ang) * 0.075, 0.08);
            fin.rotation.z = ang - Math.PI * 0.5;
            mGroup.add(fin);
        }
        // Small forward steering canards
        for (let f = 0; f < 4; f++) {
            const ang = (f * Math.PI) / 2;
            const canard = new THREE.Mesh(new THREE.BoxGeometry(0.010, 0.065, 0.075), darkSteel);
            canard.position.set(Math.cos(ang) * 0.055, Math.sin(ang) * 0.055, 0.62);
            canard.rotation.z = ang - Math.PI * 0.5;
            mGroup.add(canard);
        }

        // Launch ignition exhaust flame & billowing smoke plume parented to mGroup behind booster nozzle
        const ex = new THREE.Group();
        ex.position.set(0, 0, -0.68);
        const fCore = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), flashCore);
        const fCone = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.32, 8), flashOuter);
        fCone.rotation.x = -Math.PI * 0.5;
        fCone.position.set(0, 0, -0.13);
        const puffA = new THREE.Mesh(new THREE.DodecahedronGeometry(0.19, 0), smokeMat);
        puffA.position.set(0, 0.06, -0.20);
        const puffB = new THREE.Mesh(new THREE.DodecahedronGeometry(0.15, 0), smokeMat);
        puffB.position.set(0.10, 0.08, -0.22);
        ex.add(fCore, fCone, puffA, puffB);
        ex.visible = false;
        mGroup.add(ex);
        exhaustGroups.push(ex);
    }

    // Small steel launcher manifold junction box beside rail #2
    const jBox = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.20), oliveDark);
    jBox.position.set(0.46, 0.24, -0.10);
    body.add(jBox);

    // --- 4. Short Bolted Open-Lattice Steel Radar Tower (North-East) ---
    const towerX = 0.78;
    const towerZ = -0.98;
    const tower = new THREE.Group();
    tower.position.set(towerX, 0.12, towerZ);
    body.add(tower);

    // Concrete footings
    const baseHalf = 0.34;
    const topHalf = 0.19;
    const towerH = 1.18;
    for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
            const foot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.16), concreteDark);
            foot.position.set(sx * baseHalf, 0.06, sz * baseHalf);
            tower.add(foot);
        }
    }

    const cornerAt = (sx, sz, t) => {
        const half = baseHalf + (topHalf - baseHalf) * t;
        return [sx * half, 0.08 + towerH * t, sz * half];
    };
    const signs = [[-1, -1], [1, -1], [1, 1], [-1, 1]];

    // 4 tapered steel corner legs
    for (const [sx, sz] of signs) {
        addStrut(THREE, tower, cornerAt(sx, sz, 0), cornerAt(sx, sz, 1), 0.026, olive);
    }
    // 3 bays of horizontal + X-bracing
    const levels = [0.0, 0.34, 0.68, 1.0];
    for (let l = 0; l < levels.length - 1; l++) {
        const t0 = levels[l];
        const t1 = levels[l + 1];
        for (let e = 0; e < 4; e++) {
            const [ax, az] = signs[e];
            const [bx, bz] = signs[(e + 1) % 4];
            addStrut(THREE, tower, cornerAt(ax, az, t1), cornerAt(bx, bz, t1), 0.015, darkSteel);
            addStrut(THREE, tower, cornerAt(ax, az, t0), cornerAt(bx, bz, t1), 0.011, darkSteel);
            addStrut(THREE, tower, cornerAt(bx, bz, t0), cornerAt(ax, az, t1), 0.011, darkSteel);
        }
    }

    // Steel top platform deck + hollow UN blue handrail trim
    const deckY = 0.08 + towerH;
    const plat = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.06, 0.54), roofSteel);
    plat.position.set(0, deckY + 0.03, 0);
    tower.add(plat);
    for (const side of [-1, 1]) {
        const rNS = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.035, 0.035), unBlue);
        rNS.position.set(0, deckY + 0.075, side * 0.27);
        markTeam(rNS);
        tower.add(rNS);
        const rEW = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.035, 0.52), unBlue);
        rEW.position.set(side * 0.27, deckY + 0.075, 0);
        markTeam(rEW);
        tower.add(rEW);
    }

    // Rotating Nike Ajax Acquisition Open-Mesh Radar Dish (apex <= 2.22 < 2.6)
    const radarSpin = new THREE.Group();
    radarSpin.position.set(0, deckY + 0.14, 0);
    tower.add(radarSpin);

    const drive = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.16, 10), oliveDark);
    drive.position.set(0, 0.04, 0);
    radarSpin.add(drive);

    const dishY = 0.34;
    const segs = 6;
    const halfSpan = 0.48;
    const dishH = 0.36;
    const pt = (u) => ({ x: u * halfSpan, z: -0.06 + u * u * 0.14 });
    for (let i = 0; i <= segs; i++) {
        const { x, z } = pt(-1 + (2 * i) / segs);
        const isEdge = i === 0 || i === segs || i === segs / 2;
        const rib = new THREE.Mesh(
            new THREE.BoxGeometry(isEdge ? 0.028 : 0.016, dishH, isEdge ? 0.028 : 0.018),
            isEdge ? darkSteel : meshSteel
        );
        rib.position.set(x, dishY, z);
        radarSpin.add(rib);
    }
    for (const ry of [dishY - dishH * 0.5, dishY, dishY + dishH * 0.5]) {
        for (let i = 0; i < segs; i++) {
            const p0 = pt(-1 + (2 * i) / segs);
            const p1 = pt(-1 + (2 * (i + 1)) / segs);
            const dx = p1.x - p0.x;
            const dz = p1.z - p0.z;
            const len = Math.hypot(dx, dz) + 0.01;
            const bar = new THREE.Mesh(
                new THREE.BoxGeometry(len, ry === dishY ? 0.016 : 0.026, 0.024),
                ry === dishY ? meshSteel : darkSteel
            );
            bar.position.set((p0.x + p1.x) * 0.5, ry, (p0.z + p1.z) * 0.5);
            bar.rotation.y = -Math.atan2(dz, dx);
            radarSpin.add(bar);
        }
    }
    // Feed boom + brass horn + top aviation beacon
    addStrut(THREE, radarSpin, [-0.14, dishY - 0.10, 0.0], [0, dishY, 0.30], 0.011, darkSteel);
    addStrut(THREE, radarSpin, [0.14, dishY - 0.10, 0.0], [0, dishY, 0.30], 0.011, darkSteel);
    const horn = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.09, 0.06), brass);
    horn.position.set(0, dishY, 0.30);
    radarSpin.add(horn);

    const beaconStem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.14, 6), darkSteel);
    beaconStem.position.set(0, dishY + dishH * 0.5 + 0.07, -0.06);
    radarSpin.add(beaconStem);
    const topBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 6), beaconRed);
    topBeacon.position.set(0, dishY + dishH * 0.5 + 0.16, -0.06);
    radarSpin.add(topBeacon);

    // --- 5. M33 Fire-Control Van (South-East, facing apron) ---
    const van = new THREE.Group();
    van.position.set(0.66, 0.12, 1.38);
    van.rotation.y = -Math.PI * 0.5;
    body.add(van);

    // Wheels & axles
    for (const wz of [-0.34, 0.32]) {
        const ax = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.68, 8), darkSteel);
        ax.rotation.z = Math.PI * 0.5;
        ax.position.set(0, 0.12, wz);
        van.add(ax);
        for (const side of [-1, 1]) {
            const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.085, 14), rubber);
            tire.rotation.z = Math.PI * 0.5;
            tire.position.set(side * 0.31, 0.12, wz);
            van.add(tire);
            const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.096, 8), olive);
            hub.rotation.z = Math.PI * 0.5;
            hub.position.set(side * 0.31, 0.12, wz);
            van.add(hub);
        }
    }
    // Corner leveling jacks
    for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
            const jLeg = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.18, 0.036), darkSteel);
            jLeg.position.set(sx * 0.35, 0.09, sz * 0.46);
            van.add(jLeg);
        }
    }

    // Riveted olive control van shelter body + dark roof + UN blue waist band
    const vanBody = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.48, 1.04), olive);
    vanBody.position.set(0, 0.42, 0);
    van.add(vanBody);
    const vanRoof = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.06, 1.08), roofSteel);
    vanRoof.position.set(0, 0.68, 0);
    van.add(vanRoof);

    for (const side of [-1, 1]) {
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.072, 0.96), unBlue);
        stripe.position.set(side * 0.326, 0.54, 0);
        markTeam(stripe);
        van.add(stripe);
    }

    // Door, steps & warm amber control window
    const vDoor = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.36, 0.04), darkSteel);
    vDoor.position.set(-0.10, 0.36, 0.525);
    van.add(vDoor);
    const vStep = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.05, 0.16), concreteDark);
    vStep.position.set(-0.10, 0.04, 0.60);
    van.add(vStep);
    const vWin = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.12, 0.04), lampAmber);
    vWin.position.set(0.16, 0.48, 0.525);
    van.add(vWin);
    const eWin = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.14, 0.38), lampAmber);
    eWin.position.set(0.325, 0.46, -0.14);
    van.add(eWin);
    const louvre = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.24, 0.28), darkSteel);
    louvre.position.set(-0.325, 0.36, 0.20);
    van.add(louvre);
    const dialCab = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.16, 0.20), brass);
    dialCab.position.set(-0.325, 0.38, -0.22);
    van.add(dialCab);
    const acBox = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.26), oliveDark);
    acBox.position.set(0, 0.77, -0.20);
    van.add(acBox);
    const whip = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.014, 0.62, 6), darkSteel);
    whip.position.set(0.22, 1.00, 0.36);
    van.add(whip);
    const whipTip = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 5), lampAmber);
    whipTip.position.set(0.22, 1.32, 0.36);
    van.add(whipTip);

    // --- 6. Thick Black Armored Field Cables Linking Van, Radar Tower & Launcher Manifold ---
    const addCable = (pts) => {
        const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
        body.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.024, 6, false), cableMat));
    };
    // Van -> Radar tower
    addCable([
        [0.92, 0.18, 1.06],
        [0.96, 0.145, 0.42],
        [0.88, 0.145, -0.28],
        [0.80, 0.18, -0.78]
    ]);
    // Van -> Launcher manifold box
    addCable([
        [0.18, 0.18, 1.18],
        [0.36, 0.145, 0.94],
        [0.54, 0.145, 0.42],
        [0.46, 0.20, -0.06]
    ]);

    // --- 7. Build Scaffold, Damage Scorches & Rubble (3x3 footprint) ---
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles * 0.90, heightTiles * 0.90, 1.95, 3170);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [-0.78, 0.18, -0.52, 0.32, false],
        [0.64, 0.84, 1.36, 0.26, false],
        [-0.64, 0.18, 0.68, 0.34, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 3171);
    rubble.scale.set(0.88, 0.82, Math.min(0.86, (fullD - 0.14) / fullD));
    root.add(rubble);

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
                    animateMotion(mode, f, total) {
                        const t = total > 0 ? f / total : 0;
                        const phase = t * Math.PI * 2;
                        const hideFx = mode !== "active" || (anim === "build" && t < 0.86);

                        if (mode === "unpowered") {
                            radarSpin.rotation.y = 0.55;
                            lampAmber.emissiveIntensity = 0.0;
                            beaconRed.emissiveIntensity = 0.0;
                            for (let i = 0; i < 3; i++) {
                                launcherYaws[i].rotation.y = BASE_RAIL_YAW;
                                railPivots[i].rotation.x = -0.08;
                                missileGroups[i].position.z = 0.28;
                                exhaustGroups[i].visible = false;
                            }
                        } else if (mode === "active") {
                            radarSpin.rotation.y = phase;
                            beaconRed.emissiveIntensity = f % 2 === 0 ? 2.6 : 0.9;
                            lampAmber.emissiveIntensity = 1.85;
                            for (let i = 0; i < 3; i++) {
                                const fireNow = !hideFx && ((f === 2 && i === 1) || (f === 4 && i === 2));
                                launcherYaws[i].rotation.y = BASE_RAIL_YAW + Math.sin(phase) * 0.10;
                                railPivots[i].rotation.x = -1.12;
                                missileGroups[i].position.z = fireNow ? 0.64 : 0.28;
                                exhaustGroups[i].visible = fireNow;
                            }
                        } else if (mode === "idle") {
                            radarSpin.rotation.y = phase;
                            for (let i = 0; i < 3; i++) {
                                launcherYaws[i].rotation.y = BASE_RAIL_YAW;
                                railPivots[i].rotation.x = -0.84;
                                missileGroups[i].position.z = 0.28;
                                exhaustGroups[i].visible = false;
                            }
                        } else {
                            radarSpin.rotation.y = 0.55;
                            for (let i = 0; i < 3; i++) {
                                launcherYaws[i].rotation.y = BASE_RAIL_YAW;
                                railPivots[i].rotation.x = mode === "critical" ? -0.28 : -0.76;
                                missileGroups[i].position.z = 0.28;
                                exhaustGroups[i].visible = false;
                            }
                        }
                    }
                },
                anim,
                frameIdx,
                totalFrames
            );
        }
    };
}
