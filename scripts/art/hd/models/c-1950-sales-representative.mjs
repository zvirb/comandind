/**
 * Faction C 1950s GEC Sales Representative (GC-V24, sprite id `c-1950-sales-representative`, like `engineer`).
 * Period look (travelling salesmen and electricity exhibitions of the 1950s; unarmed):
 * - Pinched grey felt fedora hat with wide brim and flush team-marked hatband.
 * - Slim charcoal-grey tailored 1950s suit with white shirt collar, narrow tie, and pocket square.
 * - Polished dark leather Oxford shoes contrasting slightly dusty lower trouser cuffs.
 * - Rectangular stainless-edged leather sample suitcase (left hand): closed in idle/walk,
 *   swings open in action cols 7..10 into a warmly lit miniature electric showcase
 *   featuring a tungsten lamp bulb, white-enamel mini cooker, and tabletop radio (zero screens).
 * - Strictly unarmed (zero weapons, zero muzzle flashes) and NO bare copper (Tier 1).
 * Facing North (-Z), +Y up, +X East.
 */
import {
    createInfantryRig,
    resetRigPose,
    applyWalkPose,
    applyDiePose
} from "/lib/infantry-rig.mjs";

export function buildUnit(THREE, materials, spec = {}) {
    const pal = spec.palette || materials.PALETTES.voltaic;
    const { markTeam } = materials;

    const rig = createInfantryRig(THREE, materials, {
        uniformColor: "#5E656E",
        vestColor: "#596069",
        helmetColor: "#6B727B",
        bootsColor: "#1B1918",
        skinColor: "#D6AA89",
        accentColor: pal.accent,
        bulkScale: 0.88,
        seed: 1951
    });

    // Hide default sci-fi visor mesh on headGroup
    for (const ch of rig.headGroup.children) {
        if (ch.isMesh && ch.position.z < -0.2) ch.visible = false;
    }

    // Hide armored vest shoulder pads so torso reads as a slim tailored 1950s suit
    for (const ch of rig.torso.children) {
        if (ch.isMesh && ch.userData.team) ch.visible = false;
    }

    const suit = materials.createArmorMaterial("#757D87", { seed: 1952, seamCount: 1, rivetDensity: 0, wear: 0.22 });
    const trouserMat = materials.createArmorMaterial("#636B75", { seed: 1953, seamCount: 1, rivetDensity: 0, wear: 0.26 });
    const fedoraWool = materials.createArmorMaterial("#7C848F", { seed: 1954, seamCount: 1, rivetDensity: 0, wear: 0.20 });
    const hairMat = new THREE.MeshStandardMaterial({ color: "#2A2420", roughness: 0.86, metalness: 0.0 });
    const shirtWhite = new THREE.MeshStandardMaterial({ color: "#F5F3EE", roughness: 0.76, metalness: 0.0 });
    const tieSlate = new THREE.MeshStandardMaterial({ color: "#20303E", roughness: 0.58, metalness: 0.10 });
    const teamBand = materials.createArmorMaterial("#EDE9DD", { seed: 1955, seamCount: 0, rivetDensity: 0, wear: 0.14 });
    const leatherDark = materials.createArmorMaterial("#523726", { seed: 1956, seamCount: 1, rivetDensity: 0, wear: 0.28 });
    const velvetInner = new THREE.MeshStandardMaterial({ color: "#2F3D4B", roughness: 0.94, metalness: 0.0 });
    const stainless = materials.createMetalMaterial("#CED8DE", { seed: 1957, roughness: 0.25, metalness: 0.84 });
    const darkSteel = materials.createMetalMaterial("#343A40", { seed: 1958, roughness: 0.44, metalness: 0.72 });
    const brass = materials.createMetalMaterial("#C6A65C", { seed: 1959, roughness: 0.30, metalness: 0.82 });
    const enamelWhite = new THREE.MeshStandardMaterial({ color: "#F2F0E8", roughness: 0.20, metalness: 0.06 });
    const bakelite = new THREE.MeshStandardMaterial({ color: "#583929", roughness: 0.28, metalness: 0.08 });
    const oxfordShoe = new THREE.MeshStandardMaterial({ color: "#1A1817", roughness: 0.16, metalness: 0.28 });
    const dustCuff = materials.createArmorMaterial("#8D8272", { seed: 1960, seamCount: 0, rivetDensity: 0, wear: 0.42 });
    const lampBulbOff = new THREE.MeshStandardMaterial({ color: "#EAE5CE", roughness: 0.25, metalness: 0.05 });
    const lampBulbOn = new THREE.MeshStandardMaterial({
        color: "#FFF8D8",
        emissive: "#FFD966",
        emissiveIntensity: 3.2,
        roughness: 0.14,
        metalness: 0.0
    });
    const radioDialOn = new THREE.MeshStandardMaterial({
        color: "#FFECA8",
        emissive: "#FFC84A",
        emissiveIntensity: 2.1,
        roughness: 0.22,
        metalness: 0.0
    });

    // Apply trousers, dusty lower cuff rim, and glossy polished Oxford shoes
    for (const leg of [rig.leftLeg, rig.rightLeg]) {
        leg.hip.traverse((obj) => {
            if (!obj.isMesh) return;
            if (obj.position.y > -0.45) {
                obj.material = trouserMat;
            } else {
                obj.material = oxfordShoe;
            }
        });
        const cuff = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.36), dustCuff);
        cuff.position.set(0, -0.36, 0);
        leg.knee.add(cuff);
    }

    // --- Tailored Suit Jacket Hem, Lapels, White Shirt & Narrow Tie ---
    const jacketHem = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.24, 0.64), suit);
    jacketHem.position.set(0, 0.12, 0);
    rig.torso.add(jacketHem);

    const shirtV = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.56, 0.08), shirtWhite);
    shirtV.position.set(0, 0.72, -0.365);
    rig.torso.add(shirtV);

    const tie = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.48, 0.06), tieSlate);
    tie.position.set(0, 0.66, -0.405);
    rig.torso.add(tie);

    const tieKnot = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.065), tieSlate);
    tieKnot.position.set(0, 0.92, -0.41);
    rig.torso.add(tieKnot);

    for (const side of [-1, 1]) {
        const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.44, 0.08), suit);
        lapel.position.set(side * 0.20, 0.76, -0.375);
        lapel.rotation.z = side * -0.18;
        rig.torso.add(lapel);

        const collar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.08), shirtWhite);
        collar.position.set(side * 0.10, 0.98, -0.37);
        collar.rotation.z = side * 0.24;
        rig.torso.add(collar);
    }

    // Subtle team-marked pocket square & sleeve cuff trim
    const pocketSquare = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.07, 0.05), teamBand);
    pocketSquare.position.set(-0.26, 0.76, -0.365);
    markTeam(pocketSquare);
    rig.torso.add(pocketSquare);

    const armband = new THREE.Mesh(new THREE.CylinderGeometry(0.168, 0.168, 0.13, 10, 1, true), teamBand);
    armband.position.set(0, -0.18, 0);
    markTeam(armband);
    rig.leftArm.shoulder.add(armband);

    // Subtle white shirt cuffs peeking from suit sleeves
    for (const arm of [rig.leftArm, rig.rightArm]) {
        const cuff = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.06, 0.27), shirtWhite);
        cuff.position.set(0, -0.38, 0);
        arm.elbow.add(cuff);
    }

    // --- 1950s Grey Felt Fedora Hat with Flush Team-Marked Hatband ---
    rig.helmetMount.clear();
    const fedora = new THREE.Group();
    fedora.position.set(0, 0.02, 0);
    rig.helmetMount.add(fedora);

    const hairBack = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.16, 0.34), hairMat);
    hairBack.position.set(0, -0.02, 0.11);
    fedora.add(hairBack);

    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.48, 0.04, 16), fedoraWool);
    brim.scale.set(1.02, 1.0, 1.18);
    brim.position.set(0, 0.06, -0.02);
    fedora.add(brim);

    const crownBase = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.32, 0.22, 14), fedoraWool);
    crownBase.scale.set(1.0, 1.0, 1.14);
    crownBase.position.set(0, 0.19, -0.01);
    fedora.add(crownBase);

    // Pinched top crease ridges running front-to-back along fedora crown
    for (const sx of [-0.11, 0.11]) {
        const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.46), fedoraWool);
        ridge.position.set(sx, 0.31, -0.01);
        fedora.add(ridge);
    }

    const hatBand = new THREE.Mesh(new THREE.TorusGeometry(0.318, 0.032, 6, 16), teamBand);
    hatBand.rotation.x = Math.PI / 2;
    hatBand.scale.set(1.0, 1.14, 1.0);
    hatBand.position.set(0, 0.115, -0.01);
    markTeam(hatBand);
    fedora.add(hatBand);

    // --- Sample Suitcase (opens into miniature lit electric display in action cols 7..10) ---
    const suitcase = new THREE.Group();
    suitcase.position.set(-0.04, -0.24, -0.04);
    rig.leftHandMount.add(suitcase);

    // Bottom tray of suitcase
    const caseBase = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.46, 0.18), leatherDark);
    caseBase.position.set(0, 0, -0.05);
    suitcase.add(caseBase);

    // Stainless edge frame & corner protectors
    const caseTrim = new THREE.Mesh(new THREE.BoxGeometry(0.70, 0.48, 0.03), stainless);
    caseTrim.position.set(0, 0, 0.025);
    suitcase.add(caseTrim);
    const caseStripe = new THREE.Mesh(new THREE.BoxGeometry(0.71, 0.065, 0.195), teamBand);
    caseStripe.position.set(0, -0.12, -0.05);
    markTeam(caseStripe);
    suitcase.add(caseStripe);

    const caseHandle = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.022, 6, 10, Math.PI), darkSteel);
    caseHandle.position.set(0, 0.24, -0.05);
    suitcase.add(caseHandle);

    // Brass latches
    for (const sx of [-0.21, 0.21]) {
        const latch = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.045, 0.045), brass);
        latch.position.set(sx, 0.23, 0.02);
        suitcase.add(latch);
    }

    // Velvet interior recessed plane + miniature 1950s electric appliance showcase (revealed when opened)
    const displayGroup = new THREE.Group();
    displayGroup.visible = false;
    suitcase.add(displayGroup);

    const velvet = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.38, 0.04), velvetInner);
    velvet.position.set(0, 0, -0.14);
    displayGroup.add(velvet);

    // Mini white-enamel electric cooker (two dark hotplates + brass knobs)
    const cooker = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.19, 0.13), enamelWhite);
    cooker.position.set(-0.16, -0.06, -0.21);
    displayGroup.add(cooker);
    for (const rx of [-0.21, -0.11]) {
        const burner = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.025, 8), darkSteel);
        burner.position.set(rx, 0.04, -0.21);
        displayGroup.add(burner);
    }
    const cookerKnob = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.032, 0.025), brass);
    cookerKnob.position.set(-0.16, -0.02, -0.28);
    displayGroup.add(cookerKnob);

    // Mini tabletop Bakelite radio with warm glowing tuning dial (no digital screen)
    const radio = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.15, 0.12), bakelite);
    radio.position.set(0.15, -0.08, -0.21);
    displayGroup.add(radio);
    const dial = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.055, 0.025), radioDialOn);
    dial.position.set(0.15, -0.055, -0.275);
    displayGroup.add(dial);
    const rKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.028, 8), brass);
    rKnob.rotation.x = Math.PI * 0.5;
    rKnob.position.set(0.21, -0.105, -0.275);
    displayGroup.add(rKnob);

    // Hinged suitcase lid with glowing miniature tungsten lamp mounted inside
    const lidPivot = new THREE.Group();
    lidPivot.position.set(0, 0.23, -0.14);
    suitcase.add(lidPivot);
    const caseLid = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.46, 0.06), leatherDark);
    caseLid.position.set(0, -0.23, -0.02);
    lidPivot.add(caseLid);
    const lidTrim = new THREE.Mesh(new THREE.BoxGeometry(0.70, 0.48, 0.02), stainless);
    lidTrim.position.set(0, -0.23, -0.05);
    lidPivot.add(lidTrim);
    const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.14, 6), stainless);
    lampStem.position.set(0, -0.14, 0.06);
    lampStem.rotation.x = Math.PI * 0.35;
    lidPivot.add(lampStem);
    const lampBulb = new THREE.Mesh(new THREE.SphereGeometry(0.082, 10, 8), lampBulbOff);
    lampBulb.position.set(0, -0.11, 0.12);
    lidPivot.add(lampBulb);

    function applyCarryPose(swing = 0) {
        rig.leftArm.shoulder.rotation.set(0.08 + swing * 0.5, 0.06, -0.14);
        rig.leftArm.elbow.rotation.set(0.16, 0, 0);
        suitcase.position.set(-0.04, -0.22, -0.04);
        suitcase.rotation.set(-0.12 - swing * 0.3, Math.PI * 0.5, 0.14);

        rig.rightArm.shoulder.rotation.set(0.20 - swing, -0.08, 0.14);
        rig.rightArm.elbow.rotation.set(0.24, 0, 0);
    }

    function applyFrame(layerName, colIdx) {
        if (layerName !== "sheet") return;
        displayGroup.visible = false;
        lidPivot.rotation.set(0, 0, 0);
        lampBulb.material = lampBulbOff;
        lampStem.visible = false;
        lampBulb.visible = false;
        suitcase.rotation.set(0, 0, 0);

        if (colIdx === 0) {
            resetRigPose(rig);
            applyCarryPose(0);
        } else if (colIdx >= 1 && colIdx < 7) {
            const step = colIdx - 1;
            applyWalkPose(rig, step);
            const stride = Math.sin((step / 6) * Math.PI * 2);
            applyCarryPose(-stride * 0.24);
        } else if (colIdx >= 7 && colIdx <= 10) {
            // Standing upright pitching Geneva's power: suitcase opens forward like a lit tabletop tray
            const step = colIdx - 7;
            resetRigPose(rig);
            rig.hips.position.set(0, 1.38, 0);
            rig.leftLeg.hip.rotation.set(-0.06, 0, -0.04);
            rig.leftLeg.knee.rotation.set(0, 0, 0);
            rig.rightLeg.hip.rotation.set(0.08, 0, 0.04);
            rig.rightLeg.knee.rotation.set(0, 0, 0);
            const sway = Math.sin(step * Math.PI * 1.5);
            rig.torso.rotation.set(0.04, sway * 0.08, 0);

            displayGroup.visible = true;
            lampStem.visible = true;
            lampBulb.visible = true;
            lampBulb.material = lampBulbOn;
            lidPivot.rotation.x = -2.1;

            // Left arm holds suitcase out in front at waist/chest height, facing up and outward (-Z/+Y)
            rig.leftArm.shoulder.rotation.set(0.62, 0.16, -0.18);
            rig.leftArm.elbow.rotation.set(0.38, 0, 0);
            suitcase.position.set(0.18, -0.26, -0.24);
            suitcase.rotation.set(-0.22, 0.0, 0.0);

            // Right hand gestures persuasively toward the lit display
            rig.rightArm.shoulder.rotation.set(0.84 + sway * 0.12, -0.24, 0.16);
            rig.rightArm.elbow.rotation.set(0.46 - sway * 0.08, 0, 0);
        } else if (colIdx >= 11 && colIdx <= 16) {
            const step = colIdx - 11;
            const t = Math.min(1, step / 5);
            applyDiePose(rig, step);
            suitcase.position.set(-0.04, -0.22, -0.04);
            suitcase.rotation.set(-0.12, Math.PI * 0.5, 0.14);
            rig.hips.position.set(0, 1.38 - t * 0.80, 0.56 * t);
            rig.hips.rotation.set(-t * 1.24, 0.04 * t, 0.04 * t);
            rig.torso.rotation.set(-0.08 * t, 0, 0);
            rig.leftLeg.hip.rotation.set(1.26 * t, 0, 0.06 * t);
            rig.leftLeg.knee.rotation.set(-1.86 * t, 0, 0);
            rig.rightLeg.hip.rotation.set(1.14 * t, 0, -0.06 * t);
            rig.rightLeg.knee.rotation.set(-1.78 * t, 0, 0);
            rig.leftArm.shoulder.rotation.set(0.30 + t * 0.78, 0.24 * t, 0.14 * t);
            rig.leftArm.elbow.rotation.set(0.42 + t * 0.58, 0, 0);
            rig.rightArm.shoulder.rotation.set(0.38 + t * 0.72, -0.20 * t, -0.14 * t);
            rig.rightArm.elbow.rotation.set(0.42 + t * 0.58, 0, 0);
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
