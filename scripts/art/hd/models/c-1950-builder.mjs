/**
 * Faction C 1950s GEC Expedition Builder Tractor (GC-V01, sprite id `c-1950-builder`, like `builder`).
 * Period look (Swiss army heavy artillery tractors and mobile workshop
 * trailers, 1947-1956): Alpine articulated heavy diesel tractor in crisp
 * slate-ivory and olive-grey steel riding on four narrow raised crawler track
 * pods (front & rear pairs joined by an articulated central hitch — no legs,
 * Q54); glazed forward precision survey theodolite cab with brass rooftop
 * theodolite and warm amber beacon, single slim vertical stainless exhaust
 * stack, louvered rear generator/winch house, folding steel lattice jib crane
 * (raises upright in `deploy`), and modular precast laboratory wall forms
 * strapped along both rear flanks (slide out with lowering stabilizer jacks
 * in `deploy`).
 * No Cherenkovite cyan glow or bare copper at Tier 1.
 * Facing North (-Z), +Y up, +X East.
 */
export function buildUnit(THREE, materials) {
    const { markTeam } = materials;

    const ivoryMain = materials.createArmorMaterial("#DED8C8", { seed: 2201, seamCount: 3, rivetDensity: 0.55, wear: 0.34 });
    const ivoryLight = materials.createArmorMaterial("#EDE9DD", { seed: 2202, seamCount: 2, rivetDensity: 0.4, wear: 0.26 });
    const slateSteel = materials.createArmorMaterial("#5A6266", { seed: 2203, seamCount: 3, rivetDensity: 0.7, wear: 0.44 });
    const darkSteel = materials.createMetalMaterial("#2E343A", { seed: 2204, roughness: 0.52, metalness: 0.72 });
    const stainless = materials.createMetalMaterial("#C8D0D6", { seed: 2205, roughness: 0.38, metalness: 0.74 });
    const brass = materials.createMetalMaterial("#B89A58", { seed: 2206, roughness: 0.36, metalness: 0.78 });
    const concrete = materials.createArmorMaterial("#A2A6A4", { seed: 2207, seamCount: 2, rivetDensity: 0.1, wear: 0.38 });
    const timber = materials.createArmorMaterial("#7D5F3D", { seed: 2208, seamCount: 1, rivetDensity: 0, wear: 0.40 });
    const hazardMat = materials.createArmorMaterial("#D9AE38", { seed: 2209, seamCount: 1, rivetDensity: 0, wear: 0.32 });
    const glassMat = materials.createGlassMaterial("#6B93AB");
    const headlightMat = materials.createEmissiveMaterial("#FFF2BE", 1.45);
    const beaconMat = materials.createEmissiveMaterial("#FFA822", 1.55);

    const treadMatA = materials.createTreadMaterial(0.0, "#23272B");
    const treadMatB = materials.createTreadMaterial(0.5, "#23272B");
    const treadMeshes = [];

    const root = new THREE.Group();

    // --- Four Articulated Narrow Raised Crawler Track Pods (no legs, Q54) ---
    for (const unitZ of [-1.46, 1.34]) {
        for (const side of [-1, 1]) {
            const tx = side * 1.32;
            const podFrame = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.72, 2.24), darkSteel);
            podFrame.position.set(tx, 0.54, unitZ);
            root.add(podFrame);

            const beltTop = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.14, 2.34), treadMatA);
            beltTop.position.set(tx, 0.90, unitZ);
            root.add(beltTop);
            treadMeshes.push(beltTop);

            const beltBot = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.14, 2.02), treadMatA);
            beltBot.position.set(tx, 0.14, unitZ);
            root.add(beltBot);
            treadMeshes.push(beltBot);

            for (const endDir of [-1, 1]) {
                const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.64, 12), slateSteel);
                wheel.rotation.z = Math.PI / 2;
                wheel.position.set(tx, 0.52, unitZ + endDir * 1.04);
                root.add(wheel);
            }
            for (const midZ of [-0.46, 0.46]) {
                const rw = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.62, 10), stainless);
                rw.rotation.z = Math.PI / 2;
                rw.position.set(tx, 0.40, unitZ + midZ);
                root.add(rw);
            }

            // Crisp narrow slate-ivory raised mudguard fender over each pod
            const fender = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.12, 2.48), slateSteel);
            fender.position.set(tx, 1.08, unitZ);
            root.add(fender);

            const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.11, 1.56), ivoryLight);
            stripe.position.set(side * 1.69, 1.09, unitZ);
            markTeam(stripe);
            root.add(stripe);
        }
    }

    // --- Central Articulated Hitch Waist & Dual Unit Chassis ---
    const frontChassis = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.62, 2.38), slateSteel);
    frontChassis.position.set(0, 0.92, -1.46);
    root.add(frontChassis);

    const rearChassis = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.62, 2.48), slateSteel);
    rearChassis.position.set(0, 0.92, 1.34);
    root.add(rearChassis);

    // Articulated steel swivel joint between front tractor and rear workshop trailer
    const hitchBar = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.88, 12), darkSteel);
    hitchBar.rotation.x = Math.PI / 2;
    hitchBar.position.set(0, 0.84, -0.06);
    root.add(hitchBar);
    const hitchDeck = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.14, 0.66), hazardMat);
    hitchDeck.position.set(0, 1.18, -0.06);
    root.add(hitchDeck);

    // Front bumper push-bar & twin headlamps
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(3.16, 0.26, 0.34), darkSteel);
    bumper.position.set(0, 0.88, -2.76);
    root.add(bumper);
    const hazBar = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.15, 0.36), hazardMat);
    hazBar.position.set(0, 0.88, -2.77);
    root.add(hazBar);
    for (const hx of [-1.06, 1.06]) {
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.15, 0.12), headlightMat);
        lamp.position.set(hx, 1.24, -2.66);
        root.add(lamp);
    }

    // --- Forward Glazed Precision Survey Theodolite Cab (-Z North) ---
    const cabLower = new THREE.Mesh(new THREE.BoxGeometry(2.24, 0.72, 1.88), ivoryMain);
    cabLower.position.set(0, 1.56, -1.46);
    root.add(cabLower);

    const cabUpper = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.68, 1.66), glassMat);
    cabUpper.position.set(0, 2.24, -1.46);
    root.add(cabUpper);

    // Dark-steel corner mullions framing the panoramic survey glazing
    for (const sx of [-1.03, 1.03]) {
        for (const sz of [-2.28, -1.46, -0.64]) {
            const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.72, 0.10), darkSteel);
            pillar.position.set(sx, 2.24, sz);
            root.add(pillar);
        }
    }
    const centerMullion = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.70, 0.10), darkSteel);
    centerMullion.position.set(0, 2.24, -2.28);
    root.add(centerMullion);

    const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(2.20, 0.14, 1.82), ivoryLight);
    cabRoof.position.set(0, 2.64, -1.46);
    markTeam(cabRoof);
    root.add(cabRoof);

    // Signature brass rooftop survey theodolite & amber beacon
    const theoBase = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.16, 12), darkSteel);
    theoBase.position.set(0.38, 2.78, -1.58);
    root.add(theoBase);
    const theoScope = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.48, 10), brass);
    theoScope.rotation.x = Math.PI / 2;
    theoScope.position.set(0.38, 2.98, -1.60);
    root.add(theoScope);
    const theoLens = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.06, 10), glassMat);
    theoLens.rotation.x = Math.PI / 2;
    theoLens.position.set(0.38, 2.98, -1.86);
    root.add(theoLens);

    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), beaconMat);
    beacon.position.set(-0.78, 2.82, -1.88);
    root.add(beacon);

    // Single slim vertical stainless diesel exhaust stack behind cab
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 1.62, 10), stainless);
    exhaust.position.set(0.92, 2.34, -0.44);
    root.add(exhaust);
    const exCap = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.08, 10), darkSteel);
    exCap.position.set(0.92, 3.16, -0.44);
    root.add(exCap);

    // --- Rear Louvered Generator / Workshop House ---
    const rearDeck = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.26, 2.52), slateSteel);
    rearDeck.position.set(0, 1.36, 1.34);
    root.add(rearDeck);

    const workshopBox = new THREE.Mesh(new THREE.BoxGeometry(2.24, 0.94, 2.26), ivoryMain);
    workshopBox.position.set(0, 1.94, 1.34);
    root.add(workshopBox);

    const workshopTop = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.12, 2.12), ivoryLight);
    workshopTop.position.set(0, 2.46, 1.34);
    markTeam(workshopTop);
    root.add(workshopTop);

    // --- Folding Steel Lattice Jib Crane (folds forward over roof, raises in deploy) ---
    const boomPivot = new THREE.Group();
    boomPivot.position.set(-0.18, 2.46, 1.96);
    root.add(boomPivot);

    const boomLen = 4.10;
    for (const side of [-0.26, 0.26]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.13, boomLen), stainless);
        rail.position.set(side, 0.18, -boomLen * 0.5);
        boomPivot.add(rail);
    }
    for (let z = -0.35; z >= -boomLen + 0.35; z -= 0.66) {
        const cross = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.08, 0.08), hazardMat);
        cross.position.set(0, 0.18, z);
        boomPivot.add(cross);
    }
    const hookHead = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.28, 0.34), darkSteel);
    hookHead.position.set(0, 0.18, -boomLen);
    boomPivot.add(hookHead);

    // --- Modular Precast Concrete Lab Forms on Both Rear Flanks (slide out in deploy) ---
    const sideForms = [];
    for (const side of [-1, 1]) {
        const fg = new THREE.Group();
        fg.position.set(side * 1.44, 1.72, 1.34);
        root.add(fg);

        const slab = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.86, 2.18), concrete);
        fg.add(slab);
        for (const sz of [-0.72, 0.0, 0.72]) {
            const strap = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.92, 0.11), timber);
            strap.position.set(0, 0, sz);
            fg.add(strap);
        }
        sideForms.push({ group: fg, side });
    }

    // --- Four Corner Outrigger Stabilizer Jacks (lower in deploy) ---
    const jacks = [];
    for (const [jx, jz] of [[-1.78, -2.18], [1.78, -2.18], [-1.78, 2.18], [1.78, 2.18]]) {
        const jg = new THREE.Group();
        jg.position.set(jx, 0.88, jz);
        root.add(jg);
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.68, 0.22), darkSteel);
        leg.position.set(0, -0.18, 0);
        jg.add(leg);
        const pad = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.11, 0.50), brass);
        pad.position.set(0, -0.54, 0);
        jg.add(pad);
        jacks.push(jg);
    }

    return {
        root,
        turret: null,
        muzzles: [],
        treadMeshes,
        treadMatA,
        treadMatB,
        applyPose(anim, frameIdx, totalFrames) {
            if (anim === "deploy") {
                const t = totalFrames > 1 ? frameIdx / (totalFrames - 1) : 1;
                boomPivot.rotation.x = t * 0.84;
                for (const sf of sideForms) {
                    sf.group.position.x = sf.side * (1.44 + t * 0.58);
                }
                for (const jg of jacks) {
                    jg.position.y = 0.88 - t * 0.24;
                }
                beaconMat.emissiveIntensity = frameIdx % 2 === 0 ? 2.4 : 1.0;
            } else {
                boomPivot.rotation.x = 0.12;
                for (const sf of sideForms) {
                    sf.group.position.x = sf.side * 1.44;
                }
                for (const jg of jacks) {
                    jg.position.y = 0.88;
                }
                beaconMat.emissiveIntensity = anim === "move" && frameIdx % 2 === 0 ? 2.0 : 1.35;
            }
        }
    };
}
