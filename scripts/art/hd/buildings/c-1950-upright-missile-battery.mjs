/**
 * Faction C 1950s GEC Upright Missile Battery (GC-W29, sprite id `c-1950-upright-missile-battery`, 2x2 tiles, headroom 1.6).
 * Real-world inspiration: vertically launched guided missiles backed by 1950s Geneva analog fire-control computers.
 * Distinct silhouette vs UNCC `a-1950-air-defence-missile-site` (3x3 earth berm, tilted rails, lattice radar, van):
 * - Clean 2x2 pale slate-ivory (`#DED8C8`) concrete launch slab with Gotthard-granite curb and hollow
 *   4-strip `#EDE9DD` `markTeam` perimeter trim (never filling whole roof slabs).
 * - Four round vertical steel silo tubes (`#32383E` lids, `#C8D2D8` bolted stainless collars) in a crisp 2x2 grid:
 *     - `unpowered`: all 4 round steel lids closed flat, upright missile hidden inside, hut window dark.
 *     - `idle`: 3 lids closed, front-right lid hinged open revealing the pointed `#EDE9DD` ivory nose cone
 *       and fins of an upright missile poised inside its vertical tube.
 *     - `active`: open tube's ivory missile lifts skyward (`f === 2 || f === 4`, apex <= 1.38 < 1.60, guarded
 *       during `build`) with warm orange rocket exhaust glow and billowing white launch smoke out of the mouth.
 * - Low `#4D565E` slate-roofed analog computer control hut along the south-east edge with warm lit `#6B93AB`
 *   optical glass window, brass analog dial cabinet, stainless door, hollow `markTeam` fascia strip, and
 *   ONE thin dark armored control cable running across the pale concrete slab to the 4-tube junction manifold.
 */
import {
    Z_DEPTH_SCALE,
    createGroundPlate,
    createScaffoldGroup,
    createDamageScorchGroup,
    createRubbleGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

export function buildBuilding(THREE, materials, { widthTiles = 2, heightTiles = 2, palette }) {
    const pal = palette || materials.PALETTES.voltaic;
    const { markTeam } = materials;

    const ivory = materials.createArmorMaterial(pal.armorPrimary || "#DED8C8", { seed: 2951, seamCount: 2, rivetDensity: 0.10, wear: 0.20 });
    const ivoryHi = materials.createArmorMaterial("#EDE9DD", { seed: 2952, seamCount: 1, rivetDensity: 0.06, wear: 0.14 });
    const graniteDark = materials.createArmorMaterial("#5A5E60", { seed: 2954, seamCount: 2, rivetDensity: 0.10, wear: 0.42 });
    const slate = materials.createArmorMaterial("#4D565E", { seed: 2955, seamCount: 3, rivetDensity: 0.16, wear: 0.26 });
    const stainless = materials.createMetalMaterial("#C8D2D8", { seed: 2956, roughness: 0.26, metalness: 0.80 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#32383E", { seed: 2957, roughness: 0.48, metalness: 0.72 });
    const brass = materials.createMetalMaterial("#B89A58", { seed: 2958, roughness: 0.30, metalness: 0.82 });
    const copper = materials.createMetalMaterial("#B87348", { seed: 2959, roughness: 0.32, metalness: 0.78 });
    const opticalGlass = new THREE.MeshStandardMaterial({ color: "#6B93AB", roughness: 0.16, metalness: 0.42 });
    const pitDark = new THREE.MeshStandardMaterial({ color: "#121518", roughness: 0.96, metalness: 0.04 });
    const cableMat = new THREE.MeshStandardMaterial({ color: "#22262B", roughness: 0.78, metalness: 0.28 });

    const windowWarm = materials.createEmissiveMaterial("#FFE8AD", 1.40);
    const beaconAmber = materials.createEmissiveMaterial("#F5B841", 1.60);
    const flashCore = materials.createEmissiveMaterial("#FFF4C2", 3.6);
    const flashOuter = materials.createEmissiveMaterial("#FF8022", 2.8);
    const smokeMat = new THREE.MeshStandardMaterial({
        color: "#EAE7DF",
        roughness: 0.94,
        metalness: 0.0,
        transparent: true,
        opacity: 0.72
    });

    const emissiveMats = [windowWarm, beaconAmber];
    const baseEmissiveIntensities = [1.40, 1.60];

    const root = new THREE.Group();
    const fullD = heightTiles * Z_DEPTH_SCALE;

    // --- 1. Clean Pale Slate-Ivory Concrete Launch Slab (2x2) ---
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#9D9B90",
        curbColor: "#40464A",
        seed: 2950
    });
    plate.scale.set(0.93, 1.0, 0.93);
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    // Raised pale concrete launch deck inset
    const deck = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.09, 2.34), ivory);
    deck.position.set(0, 0.155, 0);
    body.add(deck);

    // Hollow 4-strip `#EDE9DD` `markTeam` perimeter curb border
    const rimW = 1.68;
    const rimD = 2.40;
    for (const side of [-1, 1]) {
        const curbNS = new THREE.Mesh(new THREE.BoxGeometry(rimW + 0.06, 0.044, 0.062), ivoryHi);
        curbNS.position.set(0, 0.185, side * (rimD * 0.5));
        markTeam(curbNS);
        body.add(curbNS);

        const curbEW = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.044, rimD - 0.06), ivoryHi);
        curbEW.position.set(side * (rimW * 0.5), 0.185, 0);
        markTeam(curbEW);
        body.add(curbEW);
    }

    // --- 2. Four Round Vertical Silo Tubes (2x2 Grid, Front-Right Open in Idle/Active) ---
    const tubeCoords = [
        [-0.44, -0.78],
        [0.26, -0.78],
        [-0.44, 0.04],
        [0.26, 0.04] // Hero tube #3
    ];
    let heroLidPivot = null;
    let heroMissile = null;
    let heroExhaust = null;

    for (let i = 0; i < tubeCoords.length; i++) {
        const [tx, tz] = tubeCoords[i];
        const silo = new THREE.Group();
        silo.position.set(tx, 0.20, tz);
        body.add(silo);

        // Bolted stainless collar ring & dark recessed shaft mouth
        const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.065, 22), stainless);
        collar.position.set(0, 0.032, 0);
        silo.add(collar);
        const rimDark = new THREE.Mesh(new THREE.TorusGeometry(0.215, 0.018, 6, 22), darkSteel);
        rimDark.rotation.x = Math.PI * 0.5;
        rimDark.position.set(0, 0.065, 0);
        silo.add(rimDark);
        const mouth = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.195, 0.04, 18), pitDark);
        mouth.position.set(0, 0.052, 0);
        silo.add(mouth);

        // Heavy hinged circular steel silo lid (rear hinge along -Z edge)
        const lidPivot = new THREE.Group();
        lidPivot.position.set(0, 0.072, -0.215);
        silo.add(lidPivot);

        const lidDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.222, 0.042, 20), darkSteel);
        lidDisc.position.set(0, 0.02, 0.215);
        lidPivot.add(lidDisc);
        const lidInner = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.048, 16), slate);
        lidInner.position.set(0, 0.024, 0.215);
        lidPivot.add(lidInner);
        const lidBar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.030, 0.036), stainless);
        lidBar.position.set(0, 0.046, 0.215);
        lidPivot.add(lidBar);
        // Hinge knuckle
        const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.14, 8), stainless);
        hinge.rotation.z = Math.PI * 0.5;
        hinge.position.set(0, 0.01, 0);
        lidPivot.add(hinge);

        if (i === 3) {
            heroLidPivot = lidPivot;

            // Upright Geneva guided missile inside hero tube #3
            const mGroup = new THREE.Group();
            mGroup.position.set(0, 0.06, 0);
            silo.add(mGroup);
            heroMissile = mGroup;

            const mBody = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.088, 0.50, 14), ivoryHi);
            mBody.position.set(0, 0.26, 0);
            mGroup.add(mBody);
            const band = new THREE.Mesh(new THREE.CylinderGeometry(0.080, 0.080, 0.055, 14), copper);
            band.position.set(0, 0.42, 0);
            mGroup.add(band);
            const nose = new THREE.Mesh(new THREE.ConeGeometry(0.078, 0.28, 14), ivoryHi);
            nose.position.set(0, 0.65, 0);
            mGroup.add(nose);
            const noseTip = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.07, 10), brass);
            noseTip.position.set(0, 0.80, 0);
            mGroup.add(noseTip);
            for (let f = 0; f < 4; f++) {
                const ang = (f * Math.PI) / 2 + Math.PI / 4;
                const fin = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.20, 0.12), slate);
                fin.position.set(Math.cos(ang) * 0.105, 0.22, Math.sin(ang) * 0.105);
                fin.rotation.y = -ang;
                mGroup.add(fin);
            }

            // Warm rocket ignition glow & billowing smoke rising out of the silo mouth (active only)
            const ex = new THREE.Group();
            ex.position.set(0, 0.14, 0);
            const glowRing = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.18, 0.14, 14), flashOuter);
            const glowCore = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), flashCore);
            glowCore.position.set(0, 0.12, 0.04);
            const puffA = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 0), smokeMat);
            puffA.position.set(-0.16, 0.10, 0.10);
            const puffB = new THREE.Mesh(new THREE.DodecahedronGeometry(0.15, 0), smokeMat);
            puffB.position.set(0.18, 0.12, 0.06);
            ex.add(glowRing, glowCore, puffA, puffB);
            ex.visible = false;
            silo.add(ex);
            heroExhaust = ex;
        }
    }

    // Tiny central junction box + amber status lamp between the 4 tubes
    const jManifold = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.16), darkSteel);
    jManifold.position.set(-0.09, 0.24, -0.37);
    body.add(jManifold);
    const jLamp = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), beaconAmber);
    jLamp.position.set(-0.09, 0.30, -0.37);
    body.add(jLamp);

    // --- 3. Low Slate-Roofed Analog Computer Control Hut (South-East) ---
    const hutX = 0.20;
    const hutZ = 0.86;
    const hutW = 1.06;
    const hutD = 0.52;

    const hutPlinth = new THREE.Mesh(new THREE.BoxGeometry(hutW + 0.06, 0.12, hutD + 0.06), graniteDark);
    hutPlinth.position.set(hutX, 0.26, hutZ);
    body.add(hutPlinth);
    const hutBody = new THREE.Mesh(new THREE.BoxGeometry(hutW, 0.34, hutD), ivory);
    hutBody.position.set(hutX, 0.49, hutZ);
    body.add(hutBody);
    const hutRoof = new THREE.Mesh(new THREE.BoxGeometry(hutW + 0.10, 0.065, hutD + 0.10), slate);
    hutRoof.position.set(hutX, 0.69, hutZ);
    body.add(hutRoof);

    // Hollow `#EDE9DD` `markTeam` eaves fascia strip around computer hut roof rim
    for (const side of [-1, 1]) {
        const fNS = new THREE.Mesh(new THREE.BoxGeometry(hutW + 0.12, 0.036, 0.036), ivoryHi);
        fNS.position.set(hutX, 0.695, hutZ + side * (hutD * 0.5 + 0.055));
        markTeam(fNS);
        body.add(fNS);
        const fEW = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.036, hutD + 0.08), ivoryHi);
        fEW.position.set(hutX + side * (hutW * 0.5 + 0.055), 0.695, hutZ);
        markTeam(fEW);
        body.add(fEW);
    }

    // Lit warm optical-glass control window on South face
    const wFrame = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.16, 0.04), opticalGlass);
    wFrame.position.set(hutX + 0.10, 0.50, hutZ + hutD * 0.5 + 0.01);
    body.add(wFrame);
    const wGlow = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.10, 0.044), windowWarm);
    wGlow.position.set(hutX + 0.10, 0.50, hutZ + hutD * 0.5 + 0.016);
    body.add(wGlow);

    // Stainless steel entry door on West end & brass analog dial cabinet on East end
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.28, 0.22), stainless);
    door.position.set(hutX - hutW * 0.5 - 0.01, 0.44, hutZ);
    body.add(door);
    const dialCab = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.20, 0.24), brass);
    dialCab.position.set(hutX + hutW * 0.5 + 0.015, 0.48, hutZ);
    body.add(dialCab);
    const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.045, 0.10, 8), darkSteel);
    vent.position.set(hutX - 0.30, 0.77, hutZ - 0.06);
    body.add(vent);
    const aerial = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.013, 0.42, 6), copper);
    aerial.position.set(hutX + 0.38, 0.92, hutZ - 0.12);
    body.add(aerial);

    // --- 4. ONE Thin Dark Armored Control Cable From Hut to Central Tube Manifold ---
    const cableCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.08, 0.22, 0.60),
        new THREE.Vector3(-0.10, 0.208, 0.28),
        new THREE.Vector3(-0.09, 0.208, -0.06),
        new THREE.Vector3(-0.09, 0.22, -0.32)
    ]);
    body.add(new THREE.Mesh(new THREE.TubeGeometry(cableCurve, 14, 0.016, 6, false), cableMat));

    // --- 5. Build Scaffold, Damage Scorches & Rubble (2x2 footprint) ---
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles * 0.92, heightTiles * 0.92, 1.25, 2965);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [-0.44, 0.22, -0.38, 0.24, false],
        [0.20, 0.74, 0.86, 0.22, false],
        [0.48, 0.22, -0.32, 0.26, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 2966);
    rubble.scale.set(0.86, 0.82, Math.min(0.86, (fullD - 0.12) / fullD));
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
                        const hideFx = mode !== "active" || (anim === "build" && t < 0.86);

                        if (mode === "unpowered") {
                            heroLidPivot.rotation.x = 0.0;
                            heroMissile.visible = false;
                            heroExhaust.visible = false;
                            windowWarm.emissiveIntensity = 0.0;
                            beaconAmber.emissiveIntensity = 0.0;
                        } else if (mode === "active") {
                            heroLidPivot.rotation.x = -1.68;
                            heroMissile.visible = true;
                            const firing = !hideFx && (f === 2 || f === 4);
                            heroMissile.position.y = firing ? 0.36 : 0.06;
                            heroExhaust.visible = firing;
                            beaconAmber.emissiveIntensity = f % 2 === 0 ? 2.6 : 0.9;
                        } else if (mode === "idle") {
                            heroLidPivot.rotation.x = -1.66;
                            heroMissile.visible = true;
                            heroMissile.position.y = -0.08;
                            heroExhaust.visible = false;
                        } else {
                            // damaged / critical
                            heroLidPivot.rotation.x = mode === "critical" ? -0.45 : -1.48;
                            heroMissile.visible = mode !== "critical";
                            heroMissile.position.y = -0.08;
                            heroExhaust.visible = false;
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
