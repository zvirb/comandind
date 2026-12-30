/**
 * Faction A 1950s UNCC Heavy Machine-Gun Crew (GA-V25, sprite id `a-1950-machine-gunner`, like `rifle`).
 * Real-world inspiration: Browning M1919A4 and Vickers machine-gun teams in Korea and Suez (1950-1956).
 * - Pale UN-blue steel helmet (`#7AA8D4`, `markTeam` dome & rim — NO red cross).
 * - Padded olive-grey greatcoat (`#58604E`, `bulkScale: 1.06`), brass-link ammo bandolier diagonally
 *   across chest, hip ammo pouches, and rear canvas pack carrying a steel .30-cal ammunition box.
 * - Long perforated-jacket belt-fed heavy machine gun with spade/pistol grips, short brass ammo belt,
 *   and folded steel tripod legs tucked beneath in idle/walk, flared downward in aim/fire.
 * Facing North (-Z), +Y up, +X East.
 */
import {
    createInfantryRig,
    resetRigPose,
    applyWalkPose,
    applyFirePose,
    applyDiePose
} from "/lib/infantry-rig.mjs";

export function buildUnit(THREE, materials, spec = {}) {
    const pal = spec.palette || materials.PALETTES.gdi;
    const { markTeam } = materials;

    const rig = createInfantryRig(THREE, materials, {
        uniformColor: "#58604E",
        vestColor: "#6B6754",
        helmetColor: "#78A6D0",
        bootsColor: "#2C2824",
        skinColor: "#D2A17E",
        accentColor: pal.accent,
        bulkScale: 1.06,
        seed: 2501
    });

    const greatcoatMat = materials.createArmorMaterial("#565E4C", { seed: 2502, seamCount: 2, rivetDensity: 0, wear: 0.65 });
    const webbingMat = materials.createArmorMaterial("#9B8C68", { seed: 2503, seamCount: 1, rivetDensity: 0, wear: 0.58 });
    const packMat = materials.createArmorMaterial("#7D7254", { seed: 2504, seamCount: 2, rivetDensity: 0, wear: 0.58 });
    const ammoCanMat = materials.createArmorMaterial("#46503E", { seed: 2505, seamCount: 1, rivetDensity: 0.2, wear: 0.52 });
    const gunSteel = materials.createMetalMaterial("#343A40", { seed: 2506, roughness: 0.44, metalness: 0.72 });
    const gunDark = materials.createMetalMaterial("#24292E", { seed: 2507, roughness: 0.52, metalness: 0.68 });
    const brass = materials.createMetalMaterial("#C29E4E", { seed: 2508, roughness: 0.34, metalness: 0.78 });
    const unBlue = materials.createArmorMaterial("#7AA8D4", { seed: 2509, seamCount: 1, rivetDensity: 0.1 });

    // --- Pale UN-Blue Steel Helmet (team-marked) ---
    rig.helmetMount.clear();
    const helmetGroup = new THREE.Group();
    rig.helmetMount.add(helmetGroup);

    const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.43, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.62),
        unBlue
    );
    dome.position.set(0, 0.04, 0.0);
    markTeam(dome);
    helmetGroup.add(dome);

    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.48, 0.08, 12), unBlue);
    rim.position.set(0, -0.02, 0.0);
    markTeam(rim);
    helmetGroup.add(rim);

    // --- Padded Greatcoat Skirt, Collar & Diagonal Brass-Link Ammo Bandolier ---
    const coatSkirt = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.40, 0.70), greatcoatMat);
    coatSkirt.position.set(0, -0.14, 0.0);
    rig.hips.add(coatSkirt);

    const coatCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.16, 10), greatcoatMat);
    coatCollar.position.set(0, 0.90, 0.0);
    rig.torso.add(coatCollar);

    // Diagonal brass-link cartridge bandolier across front chest
    const bandolier = new THREE.Group();
    bandolier.position.set(0.0, 0.54, -0.43);
    bandolier.rotation.z = -0.68;
    rig.torso.add(bandolier);

    const beltBacking = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.14, 0.06), webbingMat);
    bandolier.add(beltBacking);
    for (let i = -4; i <= 4; i++) {
        const round = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.16, 6), brass);
        round.position.set(i * 0.088, 0.0, -0.032);
        bandolier.add(round);
    }

    // Hip canvas ammo pouches
    for (const sx of [-1, 1]) {
        const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.24, 0.28), webbingMat);
        pouch.position.set(sx * 0.50, 0.10, 0.02);
        rig.hips.add(pouch);
    }

    // --- Rear Pack & Olive Steel .30-cal Ammunition Tin ---
    const packMain = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.52, 0.28), packMat);
    packMain.position.set(0, 0.06, 0.09);
    rig.backpackMount.add(packMain);

    const ammoCan = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.30, 0.22), ammoCanMat);
    ammoCan.position.set(0.08, -0.04, 0.26);
    rig.backpackMount.add(ammoCan);

    const canLid = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.05, 0.24), brass);
    canLid.position.set(0.08, 0.12, 0.26);
    rig.backpackMount.add(canLid);

    // --- Belt-Fed Heavy Machine Gun (Browning M1919A4 / Vickers silhouette) ---
    const mgGroup = new THREE.Group();
    mgGroup.rotation.set(0, 0, -0.04);
    rig.weaponMount.add(mgGroup);

    // Spade/pistol grip block & boxy steel receiver
    const rearGrip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 0.18), gunDark);
    rearGrip.position.set(0, 0.22, 0.06);
    mgGroup.add(rearGrip);

    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.44, 0.22), gunSteel);
    receiver.position.set(0, -0.06, 0.0);
    mgGroup.add(receiver);

    // Side-draped short brass ammo belt feeding into receiver
    const feedBelt = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.05), brass);
    feedBelt.position.set(-0.15, -0.10, -0.04);
    feedBelt.rotation.z = 0.28;
    mgGroup.add(feedBelt);

    // Perforated cooling barrel jacket & muzzle booster
    const jacket = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.076, 0.72, 10), gunSteel);
    jacket.position.set(0, -0.60, -0.02);
    mgGroup.add(jacket);

    for (const py of [-0.36, -0.56, -0.76]) {
        const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.080, 0.080, 0.05, 10), gunDark);
        ring.position.set(0, py, -0.02);
        mgGroup.add(ring);
    }

    const barrelTip = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.044, 0.22, 8), gunDark);
    barrelTip.position.set(0, -1.04, -0.02);
    mgGroup.add(barrelTip);

    // Articulated tripod legs (folded along barrel in idle/walk; deployed downward on fire/aim)
    const tripodPivot = new THREE.Group();
    tripodPivot.position.set(0, -0.44, 0.05);
    mgGroup.add(tripodPivot);

    const tripodLegs = [];
    for (const lx of [-0.06, 0.06, 0.0]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.020, 0.54, 6), gunDark);
        leg.position.set(lx, -0.45, 0.09);
        tripodPivot.add(leg);
        tripodLegs.push(leg);
    }

    function setTripodDeployed(deployed) {
        if (deployed) {
            tripodLegs[0].position.set(-0.16, -0.54, 0.28);
            tripodLegs[0].rotation.set(Math.PI / 2 - 0.20, 0.36, 0.0);
            tripodLegs[1].position.set(0.16, -0.54, 0.28);
            tripodLegs[1].rotation.set(Math.PI / 2 - 0.20, -0.36, 0.0);
            tripodLegs[2].position.set(0.0, -0.26, 0.28);
            tripodLegs[2].rotation.set(Math.PI / 2 + 0.32, 0.0, 0.0);
        } else {
            tripodLegs[0].position.set(-0.06, -0.45, 0.09);
            tripodLegs[0].rotation.set(0.0, 0.0, 0.0);
            tripodLegs[1].position.set(0.06, -0.45, 0.09);
            tripodLegs[1].rotation.set(0.0, 0.0, 0.0);
            tripodLegs[2].position.set(0.0, -0.42, 0.11);
            tripodLegs[2].rotation.set(0.0, 0.0, 0.0);
        }
    }

    function applyFrame(layerName, colIdx) {
        if (layerName !== "sheet") return;
        setTripodDeployed(false);

        if (colIdx === 0) {
            resetRigPose(rig);
        } else if (colIdx >= 1 && colIdx < 7) {
            applyWalkPose(rig, colIdx - 1);
        } else if (colIdx >= 7 && colIdx <= 10) {
            applyFirePose(rig, colIdx - 7, "heavy");
            rig.hips.position.y -= 0.12;
            rig.rightArm.shoulder.rotation.x -= 0.14;
            rig.leftArm.shoulder.rotation.x -= 0.12;
            setTripodDeployed(true);
        } else if (colIdx >= 11 && colIdx <= 16) {
            const step = colIdx - 11;
            applyDiePose(rig, step);
            const t = Math.min(1, step / 5);
            rig.hips.position.z = 0.16 * t;
            rig.hips.rotation.x = -1.32 * t;
            rig.leftLeg.hip.rotation.x = 0.72 * t;
            rig.leftLeg.knee.rotation.x = -1.15 * t;
            rig.rightLeg.hip.rotation.x = 0.55 * t;
            rig.rightLeg.knee.rotation.x = -1.00 * t;
            rig.rightArm.shoulder.rotation.x = 0.25 + 0.20 * t;
            rig.rightArm.elbow.rotation.x = 0.70 + 0.25 * t;
        }
    }

    applyFrame("sheet", 0);

    return {
        root: rig.root,
        layers: { sheet: rig.root },
        markers: {},
        applyFrame
    };
}
