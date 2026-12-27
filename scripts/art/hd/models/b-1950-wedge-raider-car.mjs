/**
 * Faction B 1950s NALF Wedge Raider Car (GB-V09, sprite id `b-1950-wedge-raider-car`, like `scout`).
 * Period look (story panel 1.4 desert wedge car, 1950s land speed record cars
 * and long-range desert patrols): low dark-slate pointed wedge body with bright
 * chrome trim strips along spine and flanks, four wide open desert wheels on
 * exposed tubular axles/wishbones (wider rear tires), open cockpit with sloped
 * windscreen and goggled desert driver in headscarf, tall swept team-marked rear
 * tail fin and nose stripe, rear twin chrome exhaust pipes, and twin light MGs
 * behind the cockpit (recoil + dual muzzle flashes on fire).
 * Facing North (-Z), +Y up, +X East.
 */
export function buildUnit(THREE, materials, spec = {}) {
    const pal = spec.palette || materials.PALETTES.nod;
    const { markTeam } = materials;

    const slateDark = materials.createArmorMaterial("#2F353B", { seed: 1421, seamCount: 2, rivetDensity: 0.4, wear: 0.48 });
    const slateMain = materials.createArmorMaterial("#3E454D", { seed: 1422, seamCount: 3, rivetDensity: 0.5, wear: 0.42 });
    const slateLight = materials.createArmorMaterial("#535B64", { seed: 1423, seamCount: 2, rivetDensity: 0.3, wear: 0.36 });
    const teamRed = materials.createArmorMaterial(pal.accent || "#B82929", { seed: 1424, seamCount: 1, rivetDensity: 0, wear: 0.30 });
    const chrome = materials.createMetalMaterial("#CDD5DC", { seed: 1425, roughness: 0.22, metalness: 0.90 });
    const darkSteel = materials.createMetalMaterial("#252A2F", { seed: 1426, roughness: 0.52, metalness: 0.72 });
    const gunSteel = materials.createMetalMaterial("#4A5159", { seed: 1427, roughness: 0.42, metalness: 0.78 });
    const brass = materials.createMetalMaterial("#B89852", { seed: 1428, roughness: 0.36, metalness: 0.76 });
    const leather = materials.createArmorMaterial("#5A3A24", { seed: 1429, seamCount: 1, rivetDensity: 0, wear: 0.5 });
    const scarfMat = materials.createArmorMaterial("#CFC09E", { seed: 1430, seamCount: 1, rivetDensity: 0, wear: 0.45 });
    const skinMat = materials.createArmorMaterial("#C28E6B", { seed: 1431, seamCount: 0, rivetDensity: 0, wear: 0.2 });
    const glassMat = materials.createArmorMaterial("#2A3B42", { seed: 1432, seamCount: 0, rivetDensity: 0, wear: 0.1 });
    const headlampMat = materials.createEmissiveMaterial("#FFF2BE", 1.8);
    const taillightMat = materials.createEmissiveMaterial("#C83020", 1.1);

    const treadMatA = materials.createTreadMaterial(0.0, "#202428");
    const treadMatB = materials.createTreadMaterial(0.5, "#202428");

    const root = new THREE.Group();
    const hull = new THREE.Group();
    root.add(hull);

    // --- Exposed Tubular Axles & 4 Wide Open Desert Wheels ---
    const treadMeshes = [];
    const wheelGroups = [];

    const axleSpecs = [
        { z: -1.24, r: 0.40, w: 0.34, span: 2.02, wx: 0.96 }, // narrower front desert wheels
        { z: 1.18, r: 0.46, w: 0.44, span: 2.24, wx: 1.06 }   // wider beefy rear drive wheels
    ];
    for (const ax of axleSpecs) {
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, ax.span, 8), darkSteel);
        tube.rotation.z = Math.PI / 2;
        tube.position.set(0, ax.r, ax.z);
        hull.add(tube);

        // Exposed chrome upper wishbone strut
        for (const side of [-1, 1]) {
            const wish = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.055, 0.09), chrome);
            wish.position.set(side * (ax.wx * 0.62), ax.r + 0.16, ax.z);
            wish.rotation.z = side * -0.18;
            hull.add(wish);
        }

        for (const side of [-1, 1]) {
            const wg = new THREE.Group();
            wg.position.set(side * ax.wx, ax.r, ax.z);
            hull.add(wg);
            wheelGroups.push(wg);

            const tire = new THREE.Mesh(new THREE.CylinderGeometry(ax.r, ax.r, ax.w, 16), treadMatA);
            tire.rotation.z = Math.PI / 2;
            wg.add(tire);
            treadMeshes.push(tire);

            for (let k = 0; k < 8; k++) {
                const ang = (k / 8) * Math.PI * 2;
                const lug = new THREE.Mesh(new THREE.BoxGeometry(ax.w + 0.015, 0.055, 0.07), darkSteel);
                lug.position.set(0, Math.cos(ang) * (ax.r - 0.01), Math.sin(ang) * (ax.r - 0.01));
                lug.rotation.x = -ang;
                wg.add(lug);
            }

            const rim = new THREE.Mesh(new THREE.CylinderGeometry(ax.r * 0.56, ax.r * 0.56, ax.w + 0.025, 12), chrome);
            rim.rotation.z = Math.PI / 2;
            wg.add(rim);

            const cap = new THREE.Mesh(new THREE.CylinderGeometry(ax.r * 0.28, ax.r * 0.28, ax.w + 0.055, 8), darkSteel);
            cap.rotation.z = Math.PI / 2;
            wg.add(cap);
        }
    }

    // --- Low Pointed Wedge Body (Story Panel 1.4 silhouette) ---
    // Flat low belly pan
    const pan = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.22, 3.30), slateDark);
    pan.position.set(0, 0.34, 0.08);
    hull.add(pan);

    // Wide rear engine deck fairing
    const rearDeck = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.52, 1.56), slateMain);
    rearDeck.position.set(0, 0.72, 0.88);
    hull.add(rearDeck);

    // Mid tapered cockpit flanks
    const midTub = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.44, 1.48), slateMain);
    midTub.position.set(0, 0.64, -0.34);
    hull.add(midTub);

    // Pointed wedge nose cone (-Z North)
    const noseCone = new THREE.Mesh(new THREE.ConeGeometry(0.66, 1.62, 4), slateLight);
    noseCone.rotation.x = -Math.PI / 2;
    noseCone.rotation.y = Math.PI / 4;
    noseCone.scale.set(1.24, 1.0, 0.48);
    noseCone.position.set(0, 0.58, -1.60);
    hull.add(noseCone);

    // Tapered chrome-trimmed nose ridge & radiator scoop
    const noseRidge = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 1.66), chrome);
    noseRidge.position.set(0, 0.80, -1.22);
    noseRidge.rotation.x = 0.14;
    hull.add(noseRidge);

    // Side chrome trim strips running nose-to-tail (iconic 1950s workshop flair)
    for (const side of [-1, 1]) {
        const trim = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.09, 2.86), chrome);
        trim.position.set(side * 0.68, 0.72, 0.18);
        hull.add(trim);

        // Twin side chrome exhaust headers sweeping back
        const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.068, 1.44, 8), chrome);
        exhaust.rotation.x = Math.PI / 2;
        exhaust.position.set(side * 0.80, 0.56, 1.02);
        hull.add(exhaust);

        // Recessed front headlamps tucked along nose shoulders
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.12, 10), headlampMat);
        lamp.rotation.x = Math.PI / 2;
        lamp.position.set(side * 0.44, 0.64, -1.36);
        hull.add(lamp);

        // Rear taillights
        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.10, 0.08), taillightMat);
        tail.position.set(side * 0.52, 0.84, 1.68);
        hull.add(tail);
    }

    // Rear louver engine vents
    for (let i = 0; i < 3; i++) {
        const louver = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.05, 0.10), darkSteel);
        louver.position.set(0, 1.00, 0.92 + i * 0.22);
        hull.add(louver);
    }

    // Sloped chrome-framed windscreen ahead of open cockpit
    const screen = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.24, 0.08), glassMat);
    screen.position.set(0, 0.98, -0.58);
    screen.rotation.x = -0.62;
    hull.add(screen);
    const screenBar = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.05, 0.10), chrome);
    screenBar.position.set(0, 1.08, -0.52);
    hull.add(screenBar);

    // --- Open Cockpit Driver (Headscarf, Leather Jacket & Goggles) ---
    const dTorso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.42, 0.34), leather);
    dTorso.position.set(0, 0.96, -0.14);
    dTorso.rotation.x = 0.22;
    hull.add(dTorso);
    const dHead = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), skinMat);
    dHead.position.set(0, 1.28, -0.18);
    hull.add(dHead);
    const dScarf = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.65),
        scarfMat
    );
    dScarf.position.set(0, 1.31, -0.16);
    hull.add(dScarf);
    const dGoggles = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.08, 0.10), glassMat);
    dGoggles.position.set(0, 1.29, -0.35);
    hull.add(dGoggles);

    // --- Tall Swept Rear Tail Fin & Team-Marked Stripes (added AFTER base body) ---
    const finBase = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.88, 1.04), slateMain);
    finBase.position.set(0, 1.36, 1.34);
    finBase.rotation.x = -0.24;
    hull.add(finBase);

    const finRedCap = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.62, 0.72), teamRed);
    finRedCap.position.set(0, 1.54, 1.48);
    finRedCap.rotation.x = -0.24;
    markTeam(finRedCap);
    hull.add(finRedCap);

    // Nose wedge stripe (clean outer surface)
    const noseStripe = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.07, 0.84), teamRed);
    noseStripe.position.set(0, 0.72, -1.32);
    noseStripe.rotation.x = 0.14;
    markTeam(noseStripe);
    hull.add(noseStripe);

    // Rear haunch side stripes
    for (const side of [-1, 1]) {
        const flankStripe = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, 1.24), teamRed);
        flankStripe.position.set(side * 0.79, 0.82, 0.90);
        markTeam(flankStripe);
        hull.add(flankStripe);
    }

    // Gun mount pedestal behind cockpit
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.24, 10), darkSteel);
    pedestal.position.set(0, 1.04, 0.36);
    hull.add(pedestal);

    // ==========================
    // TURRET LAYER (Twin light MGs behind cockpit + dual muzzle flashes)
    // ==========================
    const turret = new THREE.Group();
    root.add(turret);

    const yoke = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.14, 0.22), darkSteel);
    yoke.position.set(0, 0.08, 0);
    turret.add(yoke);

    const gunsGroup = new THREE.Group();
    turret.add(gunsGroup);

    const muzzlesLocal = [];
    for (const sx of [-0.24, 0.24]) {
        const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 0.42), darkSteel);
        receiver.position.set(sx, 0.18, -0.06);
        gunsGroup.add(receiver);

        const ammoBox = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.15, 0.18), brass);
        ammoBox.position.set(sx + (sx < 0 ? -0.11 : 0.11), 0.20, -0.04);
        gunsGroup.add(ammoBox);

        const jacket = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.052, 0.36, 8), darkSteel);
        jacket.rotation.x = Math.PI / 2;
        jacket.position.set(sx, 0.19, -0.44);
        gunsGroup.add(jacket);

        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.56, 8), gunSteel);
        barrel.rotation.x = Math.PI / 2;
        barrel.position.set(sx, 0.19, -0.78);
        gunsGroup.add(barrel);

        muzzlesLocal.push(new THREE.Vector3(sx, 0.19, -1.06));
    }

    // Dual muzzle flashes (shown only on turret col 1)
    const flashCoreMat = materials.createEmissiveMaterial("#FFF6B8", 2.6);
    const flashOuterMat = materials.createEmissiveMaterial("#FF7E1A", 2.1);
    const flashGroup = new THREE.Group();
    flashGroup.visible = false;
    turret.add(flashGroup);

    for (const m of muzzlesLocal) {
        const fg = new THREE.Group();
        fg.position.copy(m).add(new THREE.Vector3(0, 0, -0.04));
        fg.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), flashCoreMat));
        const fCone = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.40, 8), flashOuterMat);
        fCone.rotation.x = -Math.PI / 2;
        fCone.position.set(0, 0, -0.18);
        fg.add(fCone);
        flashGroup.add(fg);
    }

    return {
        root,
        layers: { hull, turret },
        markers: {
            turretPivot: new THREE.Vector3(0, 1.14, 0.36),
            muzzles: muzzlesLocal
        },
        applyFrame(layerName, colIdx) {
            if (layerName === "hull") {
                const mat = colIdx % 2 === 0 ? treadMatA : treadMatB;
                for (const m of treadMeshes) m.material = mat;
                const spin = colIdx % 2 === 1 ? 0.39 : 0;
                for (const wg of wheelGroups) wg.rotation.x = -spin;
            } else if (layerName === "turret") {
                gunsGroup.position.z = colIdx === 1 ? 0.14 : 0;
                flashGroup.visible = colIdx === 1;
            }
        }
    };
}
