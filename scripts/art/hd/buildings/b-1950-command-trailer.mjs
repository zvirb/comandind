/**
 * Faction B 1950s NALF Mobile Command Trailers (GB-W01, sprite id `b-1950-command-trailer`, 5x5 tiles).
 * Period look (1947-1956 desert headquarters caravan): open sandy compound with
 * three riveted canvas-and-chrome wheeled command trailers drawn up in a U-shape
 * around a central courtyard, field map table under a striped canvas awning, a
 * parked crane truck on the east apron (boom pivots & hoists in `active`), guyed
 * radio whip aerials, oil drums, and draped olive/tan camouflage netting poles.
 * Zero futuristic tech or green crystals.
 */
import {
    Z_DEPTH_SCALE,
    createGroundPlate,
    createScaffoldGroup,
    createDamageScorchGroup,
    createRubbleGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

export function buildBuilding(THREE, materials, { widthTiles = 5, heightTiles = 5, palette }) {
    const pal = palette || materials.PALETTES.nod;
    const { markTeam } = materials;

    const canvasTan = materials.createArmorMaterial("#B09972", { seed: 831, seamCount: 3, rivetDensity: 0.12 });
    const canvasOlive = materials.createArmorMaterial("#6D6E4C", { seed: 832, seamCount: 3, rivetDensity: 0.12 });
    const chrome = materials.createMetalMaterial("#D0D5DC", { seed: 833, roughness: 0.22, metalness: 0.90 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#282B30", { seed: 834, roughness: 0.56, metalness: 0.65 });
    const trailerBody = materials.createArmorMaterial("#484A44", { seed: 835, seamCount: 3, rivetDensity: 0.50 });
    const teamAccent = materials.createArmorMaterial(pal.accent || "#B82929", { seed: 836, seamCount: 2, rivetDensity: 0.25 });
    const timber = materials.createArmorMaterial("#684D32", { seed: 837, seamCount: 2, rivetDensity: 0.08 });
    const rubber = materials.createArmorMaterial("#1E1E22", { seed: 838, seamCount: 1, rivetDensity: 0.04 });
    const drumAmber = materials.createMetalMaterial("#A86E2A", { seed: 839, roughness: 0.50, metalness: 0.52 });
    const netMat = new THREE.MeshStandardMaterial({
        color: "#7C7451",
        roughness: 0.92,
        metalness: 0.04,
        transparent: true,
        opacity: 0.56,
        side: THREE.DoubleSide
    });

    const mapLantern = materials.createEmissiveMaterial("#FFB84D", 1.35);
    const truckLamp = materials.createEmissiveMaterial("#FFE699", 1.2);
    const radioDot = materials.createEmissiveMaterial("#FF3B30", 1.85);
    const emissiveMats = [mapLantern, truckLamp, radioDot];
    const baseEmissiveIntensities = [1.35, 1.2, 1.85];

    const root = new THREE.Group();

    // Open sandy packed-earth desert compound apron (exact 5x5 footprint)
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#8C7B60",
        curbColor: "#4C4030",
        seed: 830
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE;

    // Helper: riveted canvas-and-chrome wheeled command trailer
    function addTrailer(x, z, rotY, len, w, canvasMat, hero = false) {
        const g = new THREE.Group();
        g.position.set(x, 0.08, z);
        g.rotation.y = rotY;

        // Wheels
        for (const wx of [-len * 0.34, len * 0.28]) {
            for (const wz of [-w * 0.48, w * 0.48]) {
                const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.12, 12), rubber);
                tire.rotation.x = Math.PI / 2;
                tire.position.set(wx, 0.18, wz);
                g.add(tire);
                const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.14, 8), chrome);
                hub.rotation.x = Math.PI / 2;
                hub.position.set(wx, 0.18, wz);
                g.add(hub);
            }
        }
        // Chassis steel frame
        const chassis = new THREE.Mesh(new THREE.BoxGeometry(len, 0.12, w * 0.92), darkSteel);
        chassis.position.set(0, 0.28, 0);
        g.add(chassis);

        // Main caravan shell
        const shell = new THREE.Mesh(new THREE.BoxGeometry(len * 0.98, 0.72, w), trailerBody);
        shell.position.set(0, 0.68, 0);
        g.add(shell);

        // Chrome beltline trim band (story panel 3.4 caravan flair)
        const trim = new THREE.Mesh(new THREE.BoxGeometry(len + 0.04, 0.08, w + 0.04), chrome);
        trim.position.set(0, 0.62, 0);
        g.add(trim);

        // Rounded ribbed canvas roof cover
        const roof = new THREE.Mesh(new THREE.BoxGeometry(len * 0.96, 0.18, w * 0.96), canvasMat);
        roof.position.set(0, 1.08, 0);
        g.add(roof);

        // Team-marked identification stripe on roof
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(len * (hero ? 0.64 : 0.48), 0.06, w * 0.42), teamAccent);
        stripe.position.set(0, 1.19, 0);
        markTeam(stripe);
        g.add(stripe);

        if (hero) {
            // Tow hitch & rooftop vent hood
            const hitch = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.18), chrome);
            hitch.position.set(len * 0.5 + 0.18, 0.28, 0);
            g.add(hitch);
            const vent = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.16, 0.36), chrome);
            vent.position.set(-len * 0.18, 1.24, 0);
            g.add(vent);
        }

        body.add(g);
    }

    // --- Three Command Trailers in open U-formation around central courtyard ---
    // North hero command caravan (chrome trim, story panel 3.4 style)
    addTrailer(-0.20, -1.64, 0.06, 2.75, 1.14, canvasTan, true);
    // West radio/signals trailer angled slightly inward
    addTrailer(-1.66, 0.36, Math.PI / 2 - 0.14, 2.25, 0.98, canvasOlive, false);
    // South-west supply/quarters trailer
    addTrailer(-0.88, 2.18, -0.08, 1.95, 0.94, canvasTan, false);

    // --- Central Field Map Table under Striped Canvas Awning ---
    const ax = -0.18;
    const az = 0.24;
    for (const [ox, oz] of [[-0.68, -0.58], [0.68, -0.58], [-0.68, 0.58], [0.68, 0.58]]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 1.12, 6), timber);
        pole.position.set(ax + ox, 0.62, az + oz);
        body.add(pole);
    }
    const awning = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.07, 1.32), canvasTan);
    awning.rotation.x = 0.08;
    awning.position.set(ax, 1.16, az);
    body.add(awning);
    const awningStripe = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.08, 0.34), teamAccent);
    awningStripe.rotation.x = 0.08;
    awningStripe.position.set(ax, 1.17, az);
    markTeam(awningStripe);
    body.add(awningStripe);

    // Wooden map table & rolled maps underneath awning
    const tableTop = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.08, 0.66), timber);
    tableTop.position.set(ax, 0.52, az);
    body.add(tableTop);
    const mapSheet = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.03, 0.48), canvasTan);
    mapSheet.position.set(ax, 0.57, az);
    body.add(mapSheet);
    const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), mapLantern);
    lantern.position.set(ax + 0.32, 0.64, az + 0.16);
    body.add(lantern);

    // --- Parked Flatbed Crane Truck on East Apron ---
    const tx = 1.48;
    const tz = 0.62;
    const truckGroup = new THREE.Group();
    truckGroup.position.set(tx, 0.08, tz);
    body.add(truckGroup);

    for (const wz of [-0.72, 0.24, 0.88]) {
        for (const wx of [-0.46, 0.46]) {
            const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.14, 10), rubber);
            tire.rotation.z = Math.PI / 2;
            tire.position.set(wx, 0.20, wz);
            truckGroup.add(tire);
        }
    }
    const bed = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.16, 2.18), darkSteel);
    bed.position.set(0, 0.36, 0.06);
    truckGroup.add(bed);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.56, 0.68), trailerBody);
    cab.position.set(0, 0.72, 0.82);
    truckGroup.add(cab);
    const cabTrim = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.10, 0.24), chrome);
    cabTrim.position.set(0, 0.56, 1.12);
    truckGroup.add(cabTrim);
    for (const lx of [-0.30, 0.30]) {
        const hl = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 6), truckLamp);
        hl.position.set(lx, 0.58, 1.18);
        truckGroup.add(hl);
    }

    // Articulated crane boom pivoting off truck flatbed
    const boomPivot = new THREE.Group();
    boomPivot.position.set(0, 0.48, -0.34);
    truckGroup.add(boomPivot);
    const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.28, 8), teamAccent);
    turret.position.set(0, 0.14, 0);
    markTeam(turret);
    boomPivot.add(turret);
    const boom = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 1.56), darkSteel);
    boom.rotation.x = -0.44;
    boom.position.set(0, 0.62, -0.62);
    boomPivot.add(boom);
    const hookGroup = new THREE.Group();
    hookGroup.position.set(0, 0.94, -1.28);
    boomPivot.add(hookGroup);
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.56, 6), chrome);
    cable.position.set(0, -0.28, 0);
    hookGroup.add(cable);
    const slung = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.26, 8), drumAmber);
    slung.position.set(0, -0.58, 0);
    hookGroup.add(slung);

    // --- Stacked Oil Drums (SE corner) & Tall Guyed Whip Radio Aerials ---
    for (const [dx, dz] of [[1.76, 2.02], [1.46, 2.08], [1.62, 1.76]]) {
        const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.34, 8), drumAmber);
        drum.position.set(dx, 0.24, dz);
        body.add(drum);
    }

    for (const [ax2, az2, h] of [[-1.56, -2.06, 2.15], [1.62, -1.94, 1.85]]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.045, h, 6), chrome);
        pole.position.set(ax2, 0.08 + h * 0.5, az2);
        body.add(pole);
        const dot = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), radioDot);
        dot.position.set(ax2, 0.08 + h + 0.04, az2);
        body.add(dot);
    }

    // --- Overhead Draped Camouflage Netting (semi-transparent so caravans read cleanly) ---
    const netCanopy = new THREE.Mesh(new THREE.PlaneGeometry(2.65, 1.95), netMat);
    netCanopy.rotation.x = -Math.PI / 2 + 0.08;
    netCanopy.position.set(-0.96, 1.48, -0.46);
    body.add(netCanopy);
    for (const [px, pz] of [[-2.20, -1.36], [0.28, -1.36], [-2.20, 0.44], [0.28, 0.44]]) {
        const np = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.04, 1.50, 6), timber);
        np.position.set(px, 0.78, pz);
        body.add(np);
    }

    // Scaffold, damage scorches, rubble (5x5 footprint)
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 2.25, 840);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [-0.20, 1.24, -1.64, 0.68, false],
        [-0.18, 1.22, 0.24, 0.54, false],
        [1.48, 1.06, 0.62, 0.58, true],
        [-1.66, 1.22, 0.36, 0.56, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 841);
    rubble.scale.set(0.92, 0.88, Math.min(0.90, (fullD - 0.1) / fullD));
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
                        if (mode === "idle") {
                            boomPivot.rotation.y = 0.25 + Math.sin(phase) * 0.06;
                            hookGroup.position.y = 0.94;
                            radioDot.emissiveIntensity = f % 2 === 0 ? 2.3 : 0.6;
                        } else if (mode === "active") {
                            boomPivot.rotation.y = 0.25 + Math.sin(phase) * 0.45;
                            hookGroup.position.y = 0.94 + Math.cos(phase) * 0.14;
                            radioDot.emissiveIntensity = f % 2 === 0 ? 3.2 : 0.8;
                            mapLantern.emissiveIntensity = f % 2 === 0 ? 2.0 : 1.1;
                        } else {
                            boomPivot.rotation.y = 0.25;
                            hookGroup.position.y = 0.94;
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
