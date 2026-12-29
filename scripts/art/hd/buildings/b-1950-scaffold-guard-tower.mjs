/**
 * Faction B 1950s NALF Scaffold Guard Tower (GB-W33, sprite id `b-1950-scaffold-guard-tower`, 1x1 tiles).
 * Period look (1947-1956 improvised desert & border watchtower):
 * tall cross-braced timber and welded scaffold-pipe tower wrapped in camouflage
 * netting, sandbagged elevated platform with team-marked corrugated-iron skirt,
 * slanted lean-to corrugated tin roof, external wooden ladder, pintle-mounted
 * heavy machine gun, and white parachute-flare rack (glows when firing flares
 * at night in active mode).
 */
import {
    Z_DEPTH_SCALE,
    createGroundPlate,
    createScaffoldGroup,
    createDamageScorchGroup,
    createRubbleGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

export function buildBuilding(THREE, materials, { widthTiles = 1, heightTiles = 1, palette }) {
    const pal = palette || materials.PALETTES.nod;
    const { markTeam } = materials;

    const timber = materials.createArmorMaterial("#7A5A3A", { seed: 3301, seamCount: 3, rivetDensity: 0.05 });
    const pipeSteel = materials.createMetalMaterial("#4B5054", { seed: 3302, roughness: 0.58, metalness: 0.62 });
    const tinRoof = materials.createArmorMaterial("#5C5B56", { seed: 3303, seamCount: 4, rivetDensity: 0.22 });
    const sandbag = materials.createArmorMaterial("#A89674", { seed: 3304, seamCount: 1, rivetDensity: 0.04 });
    const camoNet = materials.createArmorMaterial("#6E6548", { seed: 3305, seamCount: 2, rivetDensity: 0.02 });
    const skirtPaint = materials.createArmorMaterial(pal.armorHighlight || "#8A4638", { seed: 3306, seamCount: 2, rivetDensity: 0.20 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#282A2C", { seed: 3307, roughness: 0.52, metalness: 0.68 });

    const flareGlow = materials.createEmissiveMaterial("#FFF6D0", 0.0);
    const muzzleGlow = materials.createEmissiveMaterial("#FF9A30", 0.0);
    const emissiveMats = [flareGlow, muzzleGlow];
    const baseEmissiveIntensities = [0.0, 0.0];

    const root = new THREE.Group();

    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#756752",
        curbColor: "#3D352A",
        seed: 3300
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE;

    // --- Rough Stone/Timber Footings & Tall Timber + Scaffold-Pipe Posts ---
    const corners = [
        [-0.29, -0.29],
        [0.29, -0.29],
        [-0.29, 0.29],
        [0.29, 0.29]
    ];
    for (let i = 0; i < corners.length; i++) {
        const [px, pz] = corners[i];
        const pad = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.16), sandbag);
        pad.position.set(px, 0.14, pz);
        body.add(pad);

        const mat = i % 2 === 0 ? timber : pipeSteel;
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.50, 0.08), mat);
        post.position.set(px * 0.88, 0.88, pz * 0.88);
        post.rotation.z = px > 0 ? 0.05 : -0.05;
        post.rotation.x = pz > 0 ? -0.05 : 0.05;
        body.add(post);
    }

    // Irregular cross-bracing & draped camouflage netting panels
    for (const h of [0.54, 1.04]) {
        const s = h > 0.8 ? 0.50 : 0.56;
        const b1 = new THREE.Mesh(new THREE.BoxGeometry(s, 0.045, 0.04), timber);
        b1.position.set(0, h, s * 0.46);
        body.add(b1);
        const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.045, s), pipeSteel);
        b2.position.set(-s * 0.46, h, 0);
        body.add(b2);
    }
    const diag = new THREE.Mesh(new THREE.BoxGeometry(0.70, 0.04, 0.035), timber);
    diag.rotation.z = 0.72;
    diag.position.set(0, 0.82, 0.24);
    body.add(diag);

    // Draped camo net on left & front-left flank
    const netPanel = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.78, 0.50), camoNet);
    netPanel.position.set(-0.27, 1.18, 0.02);
    body.add(netPanel);

    // External wooden ladder on the right side
    for (const lz of [-0.07, 0.07]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.028, 1.52, 0.028), timber);
        rail.position.set(0.28, 0.88, lz);
        body.add(rail);
    }
    for (let ry = 0.26; ry <= 1.52; ry += 0.21) {
        const rung = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.024, 0.16), timber);
        rung.position.set(0.28, ry, 0);
        body.add(rung);
    }

    // --- Elevated Sandbagged Platform & Team-Marked Corrugated-Iron Skirt ---
    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.08, 0.78), timber);
    deck.position.set(0, 1.62, 0);
    body.add(deck);

    for (const [rx, rz, rw, rd] of [
        [0, 0.36, 0.78, 0.06],
        [0, -0.36, 0.78, 0.06],
        [-0.36, 0, 0.06, 0.78],
        [0.36, 0, 0.06, 0.78]
    ]) {
        const skirt = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.28, rd), skirtPaint);
        skirt.position.set(rx, 1.80, rz);
        markTeam(skirt);
        body.add(skirt);
    }

    // Sandbags stacked on front & side parapet
    for (const [bx, bz, bw, bd] of [
        [-0.18, 0.39, 0.28, 0.11],
        [0.18, 0.39, 0.28, 0.11],
        [-0.39, 0.0, 0.11, 0.42]
    ]) {
        const bag = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.10, bd), sandbag);
        bag.position.set(bx, 1.96, bz);
        body.add(bag);
    }

    // --- Pintle-Mounted Heavy Machine Gun ---
    const gunPivot = new THREE.Group();
    gunPivot.position.set(0, 1.98, 0.14);
    body.add(gunPivot);

    const pintle = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.18, 6), darkSteel);
    pintle.position.set(0, -0.02, 0);
    gunPivot.add(pintle);

    const gunBody = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.30), darkSteel);
    gunBody.position.set(0, 0.08, 0.10);
    gunPivot.add(gunBody);

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.38, 8), darkSteel);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.08, 0.38);
    gunPivot.add(barrel);

    const muzzleFlash = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.20, 6), muzzleGlow);
    muzzleFlash.rotation.x = Math.PI / 2;
    muzzleFlash.position.set(0, 0.08, 0.62);
    muzzleFlash.visible = false;
    gunPivot.add(muzzleFlash);

    // --- Slanted Lean-To Corrugated Tin Roof (asymmetric silhouette) ---
    for (const [cx, cz, ch, cy] of [
        [-0.32, 0.32, 0.50, 2.18],
        [0.32, 0.32, 0.50, 2.18],
        [-0.32, -0.32, 0.36, 2.11],
        [0.32, -0.32, 0.36, 2.11]
    ]) {
        const up = new THREE.Mesh(new THREE.BoxGeometry(0.05, ch, 0.05), timber);
        up.position.set(cx, cy, cz);
        body.add(up);
    }

    const roof = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.05, 0.86), tinRoof);
    roof.position.set(0, 2.36, 0);
    roof.rotation.x = 0.18;
    body.add(roof);

    // --- White Parachute-Flare Rack & Launched Flare Orb ---
    const flareRack = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.10), pipeSteel);
    flareRack.position.set(0.24, 2.02, 0.30);
    body.add(flareRack);

    const flareOrb = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), flareGlow);
    flareOrb.position.set(0.24, 2.58, 0.34);
    flareOrb.visible = false;
    body.add(flareOrb);

    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 2.3, 3310);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [0.0, 2.34, 0.0, 0.24, false],
        [-0.22, 1.78, 0.22, 0.22, false],
        [0.20, 0.96, 0.20, 0.22, true],
        [0.0, 0.36, -0.22, 0.22, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 3311);
    rubble.scale.set(0.88, 0.85, Math.min(0.88, (fullD - 0.1) / fullD));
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
                        const phase = (f / Math.max(1, total)) * Math.PI * 2;
                        if (mode === "active") {
                            gunPivot.rotation.y = Math.sin(phase) * 0.45;
                            muzzleFlash.visible = f % 2 === 0;
                            muzzleGlow.emissiveIntensity = f % 2 === 0 ? 2.8 : 0.0;
                            flareOrb.visible = true;
                            flareOrb.position.y = 2.48 + Math.abs(Math.sin(phase)) * 0.22;
                            flareGlow.emissiveIntensity = 2.6;
                        } else if (mode === "idle") {
                            gunPivot.rotation.y = Math.sin(phase * 0.5) * 0.18;
                            muzzleFlash.visible = false;
                            muzzleGlow.emissiveIntensity = 0.0;
                            flareOrb.visible = false;
                            flareGlow.emissiveIntensity = 0.0;
                        } else {
                            gunPivot.rotation.y = 0;
                            muzzleFlash.visible = false;
                            flareOrb.visible = false;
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
