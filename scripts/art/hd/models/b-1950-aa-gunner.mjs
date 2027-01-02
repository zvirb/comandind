/**
 * Faction B 1950s NALF Heavy Anti-Air Gunner (GB-V30, sprite id `b-1950-aa-gunner`, like `rocket`).
 * Real-world inspiration: DShK 1938/46 12.7 mm infantry AA and ground mounts of the early 1950s.
 * - Broad-shouldered dusty work vest (`#756448`, `bulkScale: 1.08`) over sand shirt (`#B4A076`).
 * - Desert headscarf with brass-rimmed dust goggles pushed onto brow and crimson team headband,
 *   waist sash, and shoulder tabs (`markTeam` — NO faith symbol).
 * - Heavy brass 12.7 mm cartridge belt slung diagonally across chest + olive steel 12.7 mm ammo
 *   box strapped on the back pack.
 * - Long ribbed-barrel DShK 12.7 mm heavy machine gun on `weaponMount` (`-Y` forward, `-Z` top,
 *   `+Z` down) with spade grips, rectangular muzzle brake, ring AA spider sight (`-Z`), and folded
 *   tripod legs (`+Z`) that splay downward on kneeling `"launcher"` fire frames (`7..10`; zero baked
 *   muzzle flash cones).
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
    const pal = spec.palette || materials.PALETTES.nod;
    const { markTeam } = materials;

    const rig = createInfantryRig(THREE, materials, {
        uniformColor: "#B4A076",
        vestColor: "#756448",
        helmetColor: "#D6C8A8",
        bootsColor: "#3A2C1E",
        skinColor: "#BD8864",
        accentColor: pal.accent,
        bulkScale: 1.08,
        seed: 3001
    });

    const vestMat = materials.createArmorMaterial("#756448", { seed: 3002, seamCount: 2, rivetDensity: 0, wear: 0.58 });
    const scarfCream = materials.createArmorMaterial("#D6C8A8", { seed: 3003, seamCount: 1, rivetDensity: 0, wear: 0.45 });
    const scarfCheck = materials.createArmorMaterial("#4A3E34", { seed: 3004, seamCount: 1, rivetDensity: 0, wear: 0.45 });
    const teamBand = materials.createArmorMaterial(pal.accent || "#B82929", { seed: 3005, seamCount: 1, rivetDensity: 0, wear: 0.35 });
    const ammoOlive = materials.createArmorMaterial("#5C684C", { seed: 3006, seamCount: 1, rivetDensity: 0.18, wear: 0.48 });
    const webbingMat = materials.createArmorMaterial("#9B8A62", { seed: 3007, seamCount: 1, rivetDensity: 0, wear: 0.52 });
    const gunSteel = materials.createMetalMaterial("#525B66", { seed: 3008, roughness: 0.42, metalness: 0.70 });
    const darkSteel = materials.createMetalMaterial("#32383F", { seed: 3009, roughness: 0.50, metalness: 0.72 });
    const brass = materials.createMetalMaterial("#D0A94E", { seed: 3010, roughness: 0.30, metalness: 0.80 });
    const lensMat = new THREE.MeshStandardMaterial({ color: "#6B93AB", roughness: 0.16, metalness: 0.38 });

    // --- Desert Headscarf, Brass-Rimmed Goggles & Crimson Team Headband (NO faith symbol) ---
    rig.helmetMount.clear();
    const headScarf = new THREE.Group();
    rig.helmetMount.add(headScarf);

    const wrap = new THREE.Mesh(
        new THREE.SphereGeometry(0.42, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.66),
        scarfCream
    );
    wrap.position.set(0, 0.04, 0.02);
    headScarf.add(wrap);

    for (const ang of [-0.55, 0.0, 0.55]) {
        const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.020, 4, 14, Math.PI * 0.95), scarfCheck);
        stripe.rotation.set(0.08, ang, Math.PI / 2);
        stripe.position.set(0, 0.04, 0.02);
        headScarf.add(stripe);
    }

    const band = new THREE.Mesh(new THREE.TorusGeometry(0.375, 0.068, 6, 14), teamBand);
    band.rotation.x = Math.PI / 2;
    band.position.set(0, 0.17, 0.02);
    markTeam(band);
    headScarf.add(band);

    // Dust goggles pushed onto front brow
    const goggleStrap = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.022, 4, 14), darkSteel);
    goggleStrap.rotation.x = Math.PI / 2;
    goggleStrap.position.set(0, 0.08, 0.01);
    headScarf.add(goggleStrap);
    for (const gx of [-0.14, 0.14]) {
        const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.092, 0.08, 10), brass);
        rim.rotation.x = Math.PI / 2;
        rim.position.set(gx, 0.09, -0.375);
        headScarf.add(rim);
        const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.03, 10), lensMat);
        glass.rotation.x = Math.PI / 2;
        glass.position.set(gx, 0.09, -0.41);
        headScarf.add(glass);
    }

    // Rear short scarf tail
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.46, 0.15), scarfCream);
    tail.position.set(0.0, -0.16, 0.29);
    tail.rotation.set(0.22, 0, 0);
    headScarf.add(tail);

    // --- Broad Dusty Work Vest, Crimson Waist Sash, Shoulder Tabs & 12.7 mm Brass Belt ---
    const vestFlap = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.34, 0.76), vestMat);
    vestFlap.position.set(0, -0.09, 0.0);
    rig.hips.add(vestFlap);

    const sash = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.16, 0.80), teamBand);
    sash.position.set(0, 0.10, 0.0);
    markTeam(sash);
    rig.hips.add(sash);

    for (const sx of [-0.36, 0.36]) {
        const tab = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.06, 0.28), teamBand);
        tab.position.set(sx, 0.91, 0.0);
        markTeam(tab);
        rig.torso.add(tab);
    }

    // Heavy diagonal brass 12.7 mm cartridge belt across chest
    const chestBelt = new THREE.Group();
    chestBelt.position.set(0, 0.56, -0.46);
    chestBelt.rotation.z = -0.62;
    rig.torso.add(chestBelt);
    chestBelt.add(new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.16, 0.06), webbingMat));
    for (let i = -4; i <= 4; i++) {
        const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.028, 0.20, 6), brass);
        shell.position.set(i * 0.098, 0, -0.036);
        chestBelt.add(shell);
    }

    // --- Rear Olive Steel 12.7 mm Ammunition Box on Pack ---
    const packFrame = new THREE.Mesh(new THREE.BoxGeometry(0.70, 0.54, 0.18), webbingMat);
    packFrame.position.set(0, 0.04, 0.08);
    rig.backpackMount.add(packFrame);

    const ammoBox = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.44, 0.34), ammoOlive);
    ammoBox.position.set(0, 0.02, 0.28);
    rig.backpackMount.add(ammoBox);
    const boxLid = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.08, 0.36), gunSteel);
    boxLid.position.set(0, 0.24, 0.28);
    rig.backpackMount.add(boxLid);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.05, 0.06), darkSteel);
    handle.position.set(0, 0.30, 0.28);
    rig.backpackMount.add(handle);
    const brassLatch = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.06), brass);
    brassLatch.position.set(0, 0.18, 0.46);
    rig.backpackMount.add(brassLatch);

    // --- DShK 1938/46 12.7 mm Heavy AA Machine Gun (`-Y` forward, `-Z` top, `+Z` down) ---
    const dshk = new THREE.Group();
    dshk.rotation.set(0, 0, -0.04);
    rig.weaponMount.add(dshk);

    // Rear spade grips block
    const spadeBar = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.16), darkSteel);
    spadeBar.position.set(0, 0.24, 0.02);
    dshk.add(spadeBar);
    for (const gx of [-0.12, 0.12]) {
        const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.20, 6), gunSteel);
        grip.rotation.x = Math.PI / 2;
        grip.position.set(gx, 0.26, 0.02);
        dshk.add(grip);
    }

    // Heavy milled steel receiver + left-side ammo drum/can
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.56, 0.22), gunSteel);
    receiver.position.set(0, -0.08, 0.0);
    dshk.add(receiver);
    const feedCan = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.28, 0.24), ammoOlive);
    feedCan.position.set(-0.18, -0.10, 0.02);
    dshk.add(feedCan);
    const feedStrip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.04), brass);
    feedStrip.position.set(-0.11, -0.10, -0.08);
    dshk.add(feedStrip);

    // Ribbed/finned heavy 12.7 mm air-cooled barrel + chunky rectangular muzzle brake
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.062, 0.78, 10), gunSteel);
    barrel.position.set(0, -0.72, -0.02);
    dshk.add(barrel);
    for (const ry of [-0.46, -0.58, -0.70, -0.82]) {
        const fin = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.045, 10), darkSteel);
        fin.position.set(0, ry, -0.02);
        dshk.add(fin);
    }
    const muzzleBrake = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.18, 0.11), darkSteel);
    muzzleBrake.position.set(0, -1.14, -0.02);
    dshk.add(muzzleBrake);

    // Signature Ring AA Spider Sight mounted proud on `-Z` (TOP!)
    const sightStalk = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.06, 0.16), darkSteel);
    sightStalk.position.set(0, -0.26, -0.18);
    dshk.add(sightStalk);
    const aaRing = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.020, 6, 16), gunSteel);
    // Torus defaults to XY plane (facing Z); leave upright perpendicular to -Y barrel?
    // Wait: weapon axis is -Y, so ring face perpendicular to -Y lies in XZ plane -> rotate X by pi/2!
    aaRing.rotation.x = Math.PI / 2;
    aaRing.position.set(0, -0.26, -0.34);
    dshk.add(aaRing);
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.018, 0.018), brass);
    crossH.position.set(0, -0.26, -0.34);
    dshk.add(crossH);
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.018, 0.28), brass);
    crossV.position.set(0, -0.26, -0.34);
    dshk.add(crossV);

    // Articulated `+Z` heavy tripod legs (folded in walk, splayed downward in AA fire `7..10`)
    const tripodPivot = new THREE.Group();
    tripodPivot.position.set(0, -0.44, 0.08);
    dshk.add(tripodPivot);

    const tripodLegs = [];
    for (let i = 0; i < 3; i++) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.024, 0.60, 6), darkSteel);
        tripodPivot.add(leg);
        tripodLegs.push(leg);
    }

    function setTripodDeployed(deployed) {
        if (deployed) {
            tripodLegs[0].position.set(-0.20, -0.14, 0.30);
            tripodLegs[0].rotation.set(Math.PI / 2 - 0.16, 0.0, 0.42);
            tripodLegs[1].position.set(0.20, -0.14, 0.30);
            tripodLegs[1].rotation.set(Math.PI / 2 - 0.16, 0.0, -0.42);
            tripodLegs[2].position.set(0.0, 0.26, 0.28);
            tripodLegs[2].rotation.set(Math.PI / 2 + 0.38, 0.0, 0.0);
        } else {
            tripodLegs[0].position.set(-0.075, 0.08, 0.09);
            tripodLegs[0].rotation.set(0, 0, 0);
            tripodLegs[1].position.set(0.075, 0.08, 0.09);
            tripodLegs[1].rotation.set(0, 0, 0);
            tripodLegs[2].position.set(0.0, 0.12, 0.12);
            tripodLegs[2].rotation.set(0, 0, 0);
        }
    }

    function applyFrame(layerName, colIdx) {
        if (layerName !== "sheet") return;
        dshk.position.set(0, 0, 0);
        setTripodDeployed(false);

        if (colIdx === 0) {
            resetRigPose(rig);
            rig.rightArm.shoulder.rotation.set(0.62, 0.22, -0.10);
            rig.rightArm.elbow.rotation.set(0.66, 0, 0);
            rig.leftArm.shoulder.rotation.set(0.76, -0.48, 0.10);
            rig.leftArm.elbow.rotation.set(0.74, 0, 0);
        } else if (colIdx >= 1 && colIdx < 7) {
            applyWalkPose(rig, colIdx - 1);
            rig.rightArm.shoulder.rotation.x = 0.66;
            rig.leftArm.shoulder.rotation.x = 0.78;
        } else if (colIdx >= 7 && colIdx <= 10) {
            applyFirePose(rig, colIdx - 7, "launcher");
            // Angle heavy DShK slightly skyward for anti-air read (zero baked flash cone)
            rig.rightArm.shoulder.rotation.set(1.58, 0.12, -0.06);
            rig.rightArm.elbow.rotation.set(0.68, 0, 0);
            rig.leftArm.shoulder.rotation.set(1.42, -0.44, 0.10);
            rig.leftArm.elbow.rotation.set(0.72, 0, 0);
            setTripodDeployed(true);
        } else if (colIdx >= 11 && colIdx <= 16) {
            const stepIdx = colIdx - 11;
            applyDiePose(rig, stepIdx);
            const t = Math.min(1, stepIdx / 5);
            rig.hips.position.z = 0.16 * t;
            rig.hips.rotation.x = -1.32 * t;
            rig.leftLeg.hip.rotation.x = 0.72 * t;
            rig.leftLeg.knee.rotation.x = -1.15 * t;
            rig.rightLeg.hip.rotation.x = 0.55 * t;
            rig.rightLeg.knee.rotation.x = -1.00 * t;
            rig.rightArm.shoulder.rotation.x = 0.25 + 0.20 * t;
            rig.rightArm.elbow.rotation.x = 0.70 + 0.25 * t;
            // Tuck heavy barrel slightly back along +Y in death so muzzle stays inside 96x96
            dshk.position.y = 0.24 * t;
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
