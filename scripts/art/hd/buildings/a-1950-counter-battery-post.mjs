/**
 * Faction A 1950s UNCC Counter-Battery Post (GA-W30, sprite id `a-1950-counter-battery-post`, 3x2 tiles, headroom 2.0).
 * Real-world inspiration: US Army AN/MPQ-10 counter-mortar radar (1951) paired with twin M101 105 mm short howitzers.
 * - Asymmetric 3x2 poured-concrete compound pad with hollow 4-strip pale UN blue (`#6FB1E4`) `markTeam` curb trim.
 * - West/North-West: two circular concrete gun rings with sandbag crescents, ready-use brass shell racks,
 *   and short olive-drab riveted 105 mm howitzers on wheeled split-trail carriages (simultaneous salvo on active).
 * - North-East: riveted olive AN/MPQ-10 radar trailer on dual rubber wheels and screw outrigger jacks,
 *   carrying a generator box, brass dial panel, and a square open-frame parabolic mesh radar dish that nods
 *   up and down in idle/active (droops low and dark when unpowered).
 * - South-East: half-sunk concrete & earth-bermed plotting hut with stepped entry hatch, warm amber slit window,
 *   mushroom vent, short radio whip, cable reel, and thick black armored field cables linking hut, radar, and guns.
 */
import {
    Z_DEPTH_SCALE,
    createGroundPlate,
    createScaffoldGroup,
    createDamageScorchGroup,
    createRubbleGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

export function buildBuilding(THREE, materials, { widthTiles = 3, heightTiles = 2, palette }) {
    const pal = palette || materials.PALETTES.gdi;
    const { markTeam } = materials;

    const concrete = materials.createArmorMaterial("#84867E", { seed: 3001, seamCount: 3, rivetDensity: 0.12, wear: 0.44 });
    const concreteDark = materials.createArmorMaterial("#585B55", { seed: 3002, seamCount: 2, rivetDensity: 0.12, wear: 0.50 });
    const earth = materials.createArmorMaterial("#7D7056", { seed: 3003, seamCount: 1, rivetDensity: 0.0, wear: 0.56 });
    const olive = materials.createArmorMaterial("#62684B", { seed: 3004, seamCount: 3, rivetDensity: 0.56, wear: 0.42 });
    const oliveDark = materials.createArmorMaterial("#434834", { seed: 3005, seamCount: 2, rivetDensity: 0.42, wear: 0.50 });
    const roofSteel = materials.createArmorMaterial("#4D5359", { seed: 3006, seamCount: 3, rivetDensity: 0.24, wear: 0.42 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#282D32", { seed: 3007, roughness: 0.52, metalness: 0.74 });
    const meshSteel = materials.createMetalMaterial("#C2CBD1", { seed: 3008, roughness: 0.34, metalness: 0.78 });
    const brass = materials.createMetalMaterial("#C2A04E", { seed: 3009, roughness: 0.32, metalness: 0.82 });
    const unBlue = materials.createArmorMaterial("#6FB1E4", { seed: 3010, seamCount: 1, rivetDensity: 0.06, wear: 0.20 });
    const sandbag = materials.createArmorMaterial("#9D8B68", { seed: 3011, seamCount: 1, rivetDensity: 0.0, wear: 0.54 });
    const wood = materials.createArmorMaterial("#7A5E3E", { seed: 3012, seamCount: 2, rivetDensity: 0.0, wear: 0.48 });
    const rubber = new THREE.MeshStandardMaterial({ color: "#1F2124", roughness: 0.92, metalness: 0.08 });
    const pitDark = materials.createArmorMaterial("#25282B", { seed: 3013, seamCount: 1, rivetDensity: 0.06 });
    const cableMat = new THREE.MeshStandardMaterial({ color: "#181A1D", roughness: 0.82, metalness: 0.22 });

    const lampAmber = materials.createEmissiveMaterial("#FFD06A", 1.45);
    const beaconRed = materials.createEmissiveMaterial("#E85A4A", 1.6);
    const flashCore = materials.createEmissiveMaterial("#FFF4C2", 3.5);
    const flashOuter = materials.createEmissiveMaterial("#FF8022", 2.7);
    const smokeMat = new THREE.MeshStandardMaterial({
        color: "#696763",
        roughness: 0.96,
        metalness: 0.0,
        transparent: true,
        opacity: 0.62
    });

    const emissiveMats = [lampAmber, beaconRed];
    const baseEmissiveIntensities = [1.45, 1.6];

    const root = new THREE.Group();
    const fullD = heightTiles * Z_DEPTH_SCALE;

    // --- 1. Ground Plate (3x2) & Hollow 4-Strip UN Blue `markTeam` Curb Border ---
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#6A6C64",
        curbColor: "#2F322D",
        seed: 3000
    });
    plate.scale.set(0.95, 1.0, 0.95);
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const rimW = 2.66;
    const rimD = 2.48;
    for (const side of [-1, 1]) {
        const curbNS = new THREE.Mesh(new THREE.BoxGeometry(rimW + 0.06, 0.044, 0.065), unBlue);
        curbNS.position.set(0, 0.138, side * (rimD * 0.5));
        markTeam(curbNS);
        body.add(curbNS);

        const curbEW = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.044, rimD - 0.06), unBlue);
        curbEW.position.set(side * (rimW * 0.5), 0.138, 0);
        markTeam(curbEW);
        body.add(curbEW);
    }

    // --- 2. Two Circular Concrete Rings with Short 105 mm Howitzers ---
    const gunWallPts = [
        new THREE.Vector2(0.32, 0.0),
        new THREE.Vector2(0.47, 0.0),
        new THREE.Vector2(0.46, 0.18),
        new THREE.Vector2(0.40, 0.25),
        new THREE.Vector2(0.33, 0.25),
        new THREE.Vector2(0.32, 0.0)
    ];
    const gunWallGeo = new THREE.LatheGeometry(gunWallPts, 24);

    const gunPivots = [];
    const recoilingBarrels = [];
    const flashGroups = [];
    const smokePuffs = [];
    const BASE_GUN_YAW = -0.28;
    const BASE_GUN_ELEV = -0.58; // Short howitzer tilted ~33° upward

    const buildHowitzerRing = (cx, cz, idx) => {
        const ring = new THREE.Group();
        ring.position.set(cx, 0.12, cz);
        body.add(ring);

        // Low outer concrete collar + hollow annular wall + dark pit floor
        const apron = new THREE.Mesh(new THREE.CylinderGeometry(0.50, 0.53, 0.06, 20), concreteDark);
        apron.position.set(0, 0.02, 0);
        ring.add(apron);

        const wall = new THREE.Mesh(gunWallGeo, concrete);
        wall.position.set(0, 0.04, 0);
        ring.add(wall);

        const pitFloor = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.04, 18), pitDark);
        pitFloor.position.set(0, 0.05, 0);
        ring.add(pitFloor);

        // Sandbag crescent tucked along the front (+Z / -X) parapet arc
        const bagAngles = [-2.6, -2.15, -1.7, -1.25, 2.75];
        for (let b = 0; b < bagAngles.length; b++) {
            const ang = bagAngles[b];
            const bx = Math.cos(ang) * 0.45;
            const bz = Math.sin(ang) * 0.45;
            const bag = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.09, 0.11), sandbag);
            bag.position.set(bx, 0.25 + (b % 2) * 0.04, bz);
            bag.rotation.y = -ang + Math.PI * 0.5;
            ring.add(bag);
        }

        // Ready-use olive ammo crate & 3 brass-cased 105 mm shells at back rim
        const crateX = idx === 0 ? -0.34 : 0.34;
        const crateZ = -0.34;
        const crate = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.16), wood);
        crate.position.set(crateX, 0.09, crateZ);
        crate.rotation.y = idx === 0 ? 0.35 : -0.30;
        ring.add(crate);

        for (let s = 0; s < 3; s++) {
            const sx = (idx === 0 ? 0.26 : -0.26) + (s - 1) * 0.055;
            const casing = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.019, 0.13, 8), brass);
            casing.position.set(sx, 0.33, -0.32);
            ring.add(casing);
            const proj = new THREE.Mesh(new THREE.ConeGeometry(0.017, 0.05, 8), oliveDark);
            proj.position.set(sx, 0.42, -0.32);
            ring.add(proj);
        }

        // Short 105 mm Howitzer carriage inside the ring
        const carriage = new THREE.Group();
        carriage.position.set(0, 0.14, 0);
        carriage.rotation.y = BASE_GUN_YAW;
        ring.add(carriage);
        gunPivots.push(carriage);

        // Split trail legs angled rearward (-Z)
        for (const side of [-1, 1]) {
            const leg = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.06, 0.34), oliveDark);
            leg.position.set(side * 0.12, 0.06, -0.15);
            leg.rotation.y = side * -0.45;
            carriage.add(leg);
        }

        // Axle & rubber-tired artillery wheels
        const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.44, 8), darkSteel);
        axle.rotation.z = Math.PI * 0.5;
        axle.position.set(0, 0.14, 0.02);
        carriage.add(axle);

        for (const side of [-1, 1]) {
            const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.065, 14), rubber);
            tire.rotation.z = Math.PI * 0.5;
            tire.position.set(side * 0.21, 0.14, 0.02);
            carriage.add(tire);
            const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.072, 10), olive);
            hub.rotation.z = Math.PI * 0.5;
            hub.position.set(side * 0.21, 0.14, 0.02);
            carriage.add(hub);
        }

        // Sloped riveted olive gun shield + UN blue brow strip
        const shield = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.24, 0.04), olive);
        shield.position.set(0, 0.24, 0.09);
        shield.rotation.x = -0.22;
        carriage.add(shield);

        const shieldTrim = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.045, 0.046), unBlue);
        shieldTrim.position.set(0, 0.34, 0.07);
        shieldTrim.rotation.x = -0.22;
        markTeam(shieldTrim);
        carriage.add(shieldTrim);

        // Elevating trunnion & short stout 105 mm barrel
        const elevPivot = new THREE.Group();
        elevPivot.position.set(0, 0.23, 0.04);
        elevPivot.rotation.x = BASE_GUN_ELEV;
        carriage.add(elevPivot);

        const cradle = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.10, 0.26), oliveDark);
        cradle.position.set(0, -0.02, 0.04);
        elevPivot.add(cradle);

        const recoilGroup = new THREE.Group();
        elevPivot.add(recoilGroup);
        recoilingBarrels.push(recoilGroup);

        const breech = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.10, 0.11), darkSteel);
        breech.position.set(0, 0.02, -0.08);
        recoilGroup.add(breech);

        // Under-barrel hydro-pneumatic recuperator cylinder
        const recup = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.22, 8), olive);
        recup.rotation.x = Math.PI * 0.5;
        recup.position.set(0, -0.032, 0.10);
        recoilGroup.add(recup);

        // Short thick 105 mm howitzer tube
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.029, 0.042, 0.48, 12), darkSteel);
        tube.rotation.x = Math.PI * 0.5;
        tube.position.set(0, 0.025, 0.23);
        recoilGroup.add(tube);

        const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.040, 0.040, 0.055, 10), oliveDark);
        collar.rotation.x = Math.PI * 0.5;
        collar.position.set(0, 0.025, 0.45);
        recoilGroup.add(collar);

        // Muzzle burst + lingering gun-smoke puff (active only, guarded during build)
        const mz = new THREE.Group();
        mz.position.set(0, 0.025, 0.52);
        const fCore = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 6), flashCore);
        const fCone = new THREE.Mesh(new THREE.ConeGeometry(0.125, 0.28, 8), flashOuter);
        fCone.rotation.x = Math.PI * 0.5;
        fCone.position.set(0, 0, 0.12);
        mz.add(fCore, fCone);
        mz.visible = false;
        recoilGroup.add(mz);
        flashGroups.push(mz);

        const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(0.13, 0), smokeMat);
        puff.position.set(0, 0.05, 0.56);
        puff.visible = false;
        recoilGroup.add(puff);
        smokePuffs.push(puff);
    };

    buildHowitzerRing(-0.84, 0.44, 0);
    buildHowitzerRing(-0.32, -0.58, 1);

    // --- 3. AN/MPQ-10 Counter-Mortar Radar Trailer (North-East) ---
    const trailer = new THREE.Group();
    trailer.position.set(0.76, 0.12, -0.44);
    trailer.rotation.y = -0.34;
    body.add(trailer);

    // Chassis bed & side rails
    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.09, 1.18), oliveDark);
    deck.position.set(0, 0.22, 0);
    trailer.add(deck);

    // Drawbar hitch tongue on south (+Z) nose
    for (const side of [-1, 1]) {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.036, 0.28), darkSteel);
        arm.position.set(side * 0.10, 0.18, 0.70);
        arm.rotation.y = side * -0.32;
        trailer.add(arm);
    }
    const hitchRing = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.012, 6, 12), darkSteel);
    hitchRing.rotation.x = Math.PI * 0.5;
    hitchRing.position.set(0, 0.18, 0.84);
    trailer.add(hitchRing);

    // Twin axles & four dual rubber tires
    for (const tz of [-0.30, 0.14]) {
        const tAxle = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.82, 8), darkSteel);
        tAxle.rotation.z = Math.PI * 0.5;
        tAxle.position.set(0, 0.13, tz);
        trailer.add(tAxle);
        for (const side of [-1, 1]) {
            const w = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.10, 14), rubber);
            w.rotation.z = Math.PI * 0.5;
            w.position.set(side * 0.37, 0.13, tz);
            trailer.add(w);
            const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.112, 10), olive);
            hub.rotation.z = Math.PI * 0.5;
            hub.position.set(side * 0.37, 0.13, tz);
            trailer.add(hub);
        }
    }

    // Four deployed screw outrigger stabilizing jacks
    for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
            const leg = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.22, 0.042), darkSteel);
            leg.position.set(sx * 0.42, 0.12, sz * 0.48);
            trailer.add(leg);
            const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.072, 0.03, 8), darkSteel);
            pad.position.set(sx * 0.42, 0.015, sz * 0.48);
            trailer.add(pad);
        }
    }

    // Rear electronics & diesel generator cabinet with brass dials & louvered vents
    const cab = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.38, 0.52), olive);
    cab.position.set(0, 0.45, -0.28);
    trailer.add(cab);
    const cabCap = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.05, 0.56), roofSteel);
    cabCap.position.set(0, 0.66, -0.28);
    trailer.add(cabCap);

    // Targeted UN blue trim band along trailer cabinet waist (not whole roof)
    for (const side of [-1, 1]) {
        const cabBand = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.075, 0.48), unBlue);
        cabBand.position.set(side * 0.325, 0.52, -0.28);
        markTeam(cabBand);
        trailer.add(cabBand);
    }

    const louvre = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.22, 0.26), darkSteel);
    louvre.position.set(0.328, 0.38, -0.28);
    trailer.add(louvre);
    const dialPlate = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.12, 0.16), brass);
    dialPlate.position.set(-0.328, 0.46, -0.24);
    trailer.add(dialPlate);
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.32, 8), darkSteel);
    exhaust.position.set(0.24, 0.80, -0.44);
    trailer.add(exhaust);

    // Radar beacon lamp beside cabinet corner
    const radarLamp = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 6), beaconRed);
    radarLamp.position.set(-0.24, 0.72, -0.48);
    trailer.add(radarLamp);

    // Pedestal & Nodding Square AN/MPQ-10 Radar Dish on front half of trailer
    const pedBase = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.24, 0.14, 12), oliveDark);
    pedBase.position.set(0, 0.33, 0.24);
    trailer.add(pedBase);

    const radarYaw = new THREE.Group();
    radarYaw.position.set(0, 0.40, 0.24);
    trailer.add(radarYaw);

    // Twin riveted trunnion yoke arms holding the nodding dish pivot
    const yokeBase = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.08, 0.22), darkSteel);
    yokeBase.position.set(0, 0.04, 0);
    radarYaw.add(yokeBase);
    for (const side of [-1, 1]) {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.62, 0.16), olive);
        arm.position.set(side * 0.21, 0.35, 0);
        radarYaw.add(arm);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.08, 10), brass);
        cap.rotation.z = Math.PI * 0.5;
        cap.position.set(side * 0.21, 0.62, 0);
        radarYaw.add(cap);
    }

    const dishPivot = new THREE.Group();
    dishPivot.position.set(0, 0.62, 0);
    radarYaw.add(dishPivot);

    // Counterweight gear housing behind dish
    const gearBox = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.20, 0.18), oliveDark);
    gearBox.position.set(0, 0, -0.10);
    dishPivot.add(gearBox);

    // Signature AN/MPQ-10 Square Framed Mesh Radar Dish (open lattice frame + central mesh panel)
    const dishW = 0.68;
    const dishH = 0.62;
    const dishZ = 0.08;

    // Outer heavy square steel bezel frame
    for (const side of [-1, 1]) {
        const hBar = new THREE.Mesh(new THREE.BoxGeometry(dishW + 0.04, 0.042, 0.055), darkSteel);
        hBar.position.set(0, side * (dishH * 0.5), dishZ);
        dishPivot.add(hBar);
        const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.042, dishH, 0.055), darkSteel);
        vBar.position.set(side * (dishW * 0.5), 0, dishZ);
        dishPivot.add(vBar);
    }
    // Slight curved backing dish recess ribs (5 vertical + 5 horizontal open lattice bars)
    for (let i = -2; i <= 2; i++) {
        const x = i * 0.13;
        const ribCurve = Math.abs(i) * 0.015;
        const vRib = new THREE.Mesh(new THREE.BoxGeometry(0.018, dishH - 0.03, 0.020), meshSteel);
        vRib.position.set(x, 0, dishZ - 0.02 + ribCurve);
        dishPivot.add(vRib);
    }
    for (let j = -2; j <= 2; j++) {
        const y = j * 0.12;
        const hRib = new THREE.Mesh(new THREE.BoxGeometry(dishW - 0.03, 0.018, 0.020), meshSteel);
        hRib.position.set(0, y, dishZ - 0.01);
        dishPivot.add(hRib);
    }
    // Subtle dark backing plate slightly inset behind the square cross-ribs so it reads strongly at 50% zoom
    const dishBack = new THREE.Mesh(new THREE.BoxGeometry(dishW - 0.06, dishH - 0.06, 0.012), oliveDark);
    dishBack.position.set(0, 0, dishZ - 0.03);
    dishPivot.add(dishBack);

    // Thin UN blue corner chevron strips on the top edge of the square dish frame
    const dishTopTrim = new THREE.Mesh(new THREE.BoxGeometry(dishW * 0.55, 0.034, 0.060), unBlue);
    dishTopTrim.position.set(0, dishH * 0.5 + 0.012, dishZ);
    markTeam(dishTopTrim);
    dishPivot.add(dishTopTrim);

    // Forward tripod feed-horn boom protruding from square dish face
    for (const [fx, fy] of [[-0.24, -0.22], [0.24, -0.22], [0, 0.25]]) {
        const start = new THREE.Vector3(fx, fy, dishZ);
        const end = new THREE.Vector3(0, 0, dishZ + 0.36);
        const dir = new THREE.Vector3().subVectors(end, start);
        const len = dir.length();
        const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, len, 6), darkSteel);
        strut.position.addVectors(start, end).multiplyScalar(0.5);
        strut.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
        dishPivot.add(strut);
    }
    const feedBox = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.11, 0.09), darkSteel);
    feedBox.position.set(0, 0, dishZ + 0.36);
    dishPivot.add(feedBox);
    const feedHorn = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.08, 0.025), brass);
    feedHorn.position.set(0, 0, dishZ + 0.31);
    dishPivot.add(feedHorn);

    // --- 4. Half-Sunk Concrete & Earth-Bermed Plotting Hut (South-East) ---
    const hutX = 0.62;
    const hutZ = 0.72;
    const hut = new THREE.Group();
    hut.position.set(hutX, 0.12, hutZ);
    body.add(hut);

    // Low sloped earth revetment berm banking N, E, and S walls
    const bermN = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.26, 0.30), earth);
    bermN.position.set(0.04, 0.12, -0.44);
    bermN.rotation.x = 0.38;
    hut.add(bermN);

    const bermE = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.90), earth);
    bermE.position.set(0.54, 0.13, -0.02);
    bermE.rotation.z = -0.36;
    hut.add(bermE);

    const bermS = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.20, 0.24), earth);
    bermS.position.set(0.24, 0.09, 0.44);
    bermS.rotation.x = -0.40;
    hut.add(bermS);

    // Dug-in concrete bunker body (low profile = half-sunk feel)
    const hutBody = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.38, 0.76), concrete);
    hutBody.position.set(0, 0.19, 0);
    hut.add(hutBody);

    // Dark recessed concrete overhang roof slab
    const hutRoof = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.075, 0.84), concreteDark);
    hutRoof.position.set(0, 0.40, 0);
    hut.add(hutRoof);

    // Hollow 4-strip UN blue fascia trim around plotting hut roof rim (never fill slab)
    for (const side of [-1, 1]) {
        const trimX = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.048, 0.042), unBlue);
        trimX.position.set(0, 0.40, side * 0.43);
        markTeam(trimX);
        hut.add(trimX);
        const trimZ = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.048, 0.82), unBlue);
        trimZ.position.set(side * 0.52, 0.40, 0);
        markTeam(trimZ);
        hut.add(trimZ);
    }

    // Recessed armored entry door & low stepped concrete entry apron on West face
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.30, 0.24), darkSteel);
    door.position.set(-0.475, 0.16, 0.12);
    hut.add(door);
    const doorStep = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 0.30), concreteDark);
    doorStep.position.set(-0.56, 0.03, 0.12);
    hut.add(doorStep);

    // Warm amber slit observation window on South face (dark when unpowered)
    const winFrame = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.13, 0.045), darkSteel);
    winFrame.position.set(-0.20, 0.26, 0.382);
    hut.add(winFrame);
    const winGlow = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.085, 0.04), lampAmber);
    winGlow.position.set(-0.20, 0.26, 0.39);
    hut.add(winGlow);
    const winMullion = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.10, 0.055), darkSteel);
    winMullion.position.set(-0.20, 0.26, 0.395);
    hut.add(winMullion);

    // Small roof vent mushroom & short field-radio whip antenna
    const ventStem = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.12, 8), darkSteel);
    ventStem.position.set(0.24, 0.48, -0.14);
    hut.add(ventStem);
    const ventCap = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.065, 0.05, 10), roofSteel);
    ventCap.position.set(0.24, 0.56, -0.14);
    hut.add(ventCap);

    const whip = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.014, 0.56, 6), darkSteel);
    whip.position.set(0.36, 0.70, 0.22);
    hut.add(whip);
    const whipLamp = new THREE.Mesh(new THREE.SphereGeometry(0.026, 6, 5), lampAmber);
    whipLamp.position.set(0.36, 0.99, 0.22);
    hut.add(whipLamp);

    // Timber duckboard plank mat & wooden cable reel beside the plotting hut entrance
    for (let p = 0; p < 3; p++) {
        const plank = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.022, 0.06), wood);
        plank.position.set(-0.70, 0.132, 0.78 + p * 0.075);
        body.add(plank);
    }
    const reel = new THREE.Group();
    reel.position.set(-0.08, 0.22, 0.96);
    reel.rotation.y = 0.52;
    body.add(reel);
    const reelCore = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.12, 10), cableMat);
    reelCore.rotation.z = Math.PI * 0.5;
    reel.add(reelCore);
    for (const side of [-1, 1]) {
        const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.022, 12), wood);
        flange.rotation.z = Math.PI * 0.5;
        flange.position.set(side * 0.065, 0, 0);
        reel.add(flange);
    }

    // --- 5. Thick Black Armored Field Cables Linking Hut, Radar & Both Howitzers ---
    const addCable = (pts) => {
        const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
        const geo = new THREE.TubeGeometry(curve, 18, 0.024, 6, false);
        body.add(new THREE.Mesh(geo, cableMat));
    };
    // Plotting hut -> Radar trailer
    addCable([
        [0.44, 0.18, 0.34],
        [0.34, 0.145, 0.14],
        [0.46, 0.145, -0.06],
        [0.64, 0.22, -0.18]
    ]);
    // Plotting hut -> Howitzer Pit 1 (West/SW)
    addCable([
        [0.14, 0.16, 0.68],
        [-0.12, 0.145, 0.72],
        [-0.36, 0.145, 0.64],
        [-0.46, 0.20, 0.56]
    ]);
    // Plotting hut -> Howitzer Pit 2 (NW)
    addCable([
        [0.24, 0.16, 0.34],
        [0.06, 0.145, 0.08],
        [-0.08, 0.145, -0.22],
        [-0.04, 0.20, -0.34]
    ]);
    // Parallel field-telephone line linking Pit 1 and Pit 2
    addCable([
        [-0.78, 0.20, -0.02],
        [-0.70, 0.145, -0.26],
        [-0.64, 0.20, -0.44]
    ]);

    // --- 6. Build Scaffold, Damage Scorches & Rubble (3x2 footprint) ---
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles * 0.92, heightTiles * 0.92, 1.55, 3020);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [-0.34, 0.15, 0.10, 0.28, false],
        [0.58, 0.56, 0.72, 0.28, false],
        [0.66, 0.80, -0.66, 0.26, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 3021);
    rubble.scale.set(0.88, 0.80, Math.min(0.86, (fullD - 0.12) / fullD));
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
                            // Radar droops downward (+X rotation tilts +Z dish toward deck) and dark; blind without power
                            radarYaw.rotation.y = 0.0;
                            dishPivot.rotation.x = 0.28;
                            lampAmber.emissiveIntensity = 0.0;
                            beaconRed.emissiveIntensity = 0.0;
                            for (let i = 0; i < 2; i++) {
                                gunPivots[i].rotation.y = BASE_GUN_YAW;
                                recoilingBarrels[i].position.z = 0;
                                flashGroups[i].visible = false;
                                smokePuffs[i].visible = false;
                            }
                        } else if (mode === "active") {
                            // Radar nods briskly up and down tracking shells; both howitzers answer at once!
                            radarYaw.rotation.y = Math.sin(phase) * 0.24;
                            dishPivot.rotation.x = -0.44 + Math.sin(phase) * 0.36;
                            beaconRed.emissiveIntensity = f % 2 === 0 ? 2.6 : 0.9;
                            lampAmber.emissiveIntensity = 1.85;

                            const salvoNow = !hideFx && (f === 2 || f === 4);
                            const smokeNow = !hideFx && (f === 3 || f === 5);
                            const recoil = (f === 2 || f === 4) ? -0.10 : (f === 3 || f === 5) ? -0.05 : 0;
                            for (let i = 0; i < 2; i++) {
                                gunPivots[i].rotation.y = BASE_GUN_YAW + (f >= 2 && f <= 5 ? 0.04 : 0);
                                recoilingBarrels[i].position.z = recoil;
                                flashGroups[i].visible = salvoNow;
                                smokePuffs[i].visible = smokeNow;
                            }
                        } else if (mode === "idle") {
                            // Gentle radar nodding watch
                            radarYaw.rotation.y = Math.sin(phase) * 0.14;
                            dishPivot.rotation.x = -0.34 + Math.sin(phase) * 0.18;
                            for (let i = 0; i < 2; i++) {
                                gunPivots[i].rotation.y = BASE_GUN_YAW;
                                recoilingBarrels[i].position.z = 0;
                                flashGroups[i].visible = false;
                                smokePuffs[i].visible = false;
                            }
                        } else {
                            // damaged / critical / build finishing
                            radarYaw.rotation.y = 0.08;
                            dishPivot.rotation.x = mode === "critical" ? 0.18 : -0.36;
                            for (let i = 0; i < 2; i++) {
                                gunPivots[i].rotation.y = BASE_GUN_YAW;
                                recoilingBarrels[i].position.z = 0;
                                flashGroups[i].visible = false;
                                smokePuffs[i].visible = false;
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
