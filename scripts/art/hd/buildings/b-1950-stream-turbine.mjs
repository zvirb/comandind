/**
 * Faction B 1950s NALF Stream Turbine (GB-W26, sprite id `b-1950-stream-turbine`, 2x2 tiles, headroom 1.0).
 * Real-world inspiration: village grain mills converted into makeshift low-profile hydro power stations (1947-1956).
 * Completely distinct silhouette vs UNCC 5x3 concrete TVA dam (`a-1950-river-station`):
 * - Low compacted gravel & earth pad edged with rough fieldstone boulders and timber stakes.
 * - Rough-stone village mill house tucked in the rear-east quadrant with a patched corrugated-tin
 *   mono-pitch roof, exposed timber eaves, small warm-lit wooden window, heavy timber plank door,
 *   and a perforated desert camo net draped over the east corner.
 * - West side: elevated weathered wooden plank millrace flume on timber trestle legs bringing stream
 *   water straight to an open patched cast-iron turbine wheel & splash box on the mill side wall.
 * - Front-east side: exposed iron pulley wheel, flat leather drive belt running across to a salvaged
 *   dynamo bolted to timber skids, small wooden battery crate, ceramic insulators, and a warm amber
 *   charge lamp.
 * - Targeted NALF crimson (#B83A2D) `markTeam` trim: wooden door stripe, dynamo hood band, and small
 *   cloth pennant at the roof corner (never a whole roof slab). Zero Cherenkovite glow.
 */
import {
    Z_DEPTH_SCALE,
    createGroundPlate,
    createScaffoldGroup,
    createDamageScorchGroup,
    createRubbleGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
        a |= 0;
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function createRoughStoneMat(THREE, seed = 2621) {
    const size = 256;
    const rng = mulberry32(seed);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#5D5447";
    ctx.fillRect(0, 0, size, size);
    const rows = 8;
    const rowH = size / rows;
    for (let r = 0; r < rows; r++) {
        let x = r % 2 === 0 ? 0 : -16;
        while (x < size) {
            const w = 28 + Math.round(rng() * 34);
            const shade = Math.round((rng() - 0.5) * 44);
            const cr = Math.max(0, Math.min(255, 134 + shade));
            const cg = Math.max(0, Math.min(255, 122 + shade));
            const cb = Math.max(0, Math.min(255, 102 + shade));
            ctx.fillStyle = `rgb(${cr},${cg},${cb})`;
            ctx.fillRect(x + 2, r * rowH + 2, w - 4, rowH - 4);
            ctx.fillStyle = "rgba(255,244,220,0.12)";
            ctx.fillRect(x + 2, r * rowH + 2, w - 4, 2);
            x += w;
        }
    }
    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    return new THREE.MeshStandardMaterial({ map, roughness: 0.94, metalness: 0.04 });
}

function createPatchedTinMat(THREE, seed = 2622) {
    const size = 256;
    const rng = mulberry32(seed);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#7D7A70";
    ctx.fillRect(0, 0, size, size);
    for (let x = 0; x < size; x += 8) {
        ctx.fillStyle = "rgba(255,248,230,0.14)";
        ctx.fillRect(x, 0, 3, size);
        ctx.fillStyle = "rgba(38,30,22,0.22)";
        ctx.fillRect(x + 4, 0, 3, size);
    }
    // Mismatched sheet patch + rust
    ctx.fillStyle = "rgba(116,66,38,0.42)";
    ctx.fillRect(34, 48, 86, 68);
    ctx.fillStyle = "rgba(154,152,140,0.34)";
    ctx.fillRect(142, 118, 74, 82);
    for (let i = 0; i < 14; i++) {
        ctx.fillStyle = "rgba(122,64,34,0.28)";
        ctx.beginPath();
        ctx.ellipse(rng() * size, rng() * size, 10 + rng() * 20, 6 + rng() * 14, rng() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
    }
    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map, roughness: 0.72, metalness: 0.44 });
}

function createCamoNetMat(THREE, seed = 2623) {
    const size = 128;
    const rng = mulberry32(seed);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, size, size);
    const palette = ["#8E7F56", "#6D6642", "#595439", "#A29064"];
    for (let y = 0; y < size; y += 8) {
        for (let x = 0; x < size; x += 8) {
            if (rng() > 0.30) {
                ctx.fillStyle = palette[Math.floor(rng() * palette.length)];
                ctx.fillRect(x, y, 7, 6);
            }
        }
    }
    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({
        map,
        transparent: true,
        alphaTest: 0.35,
        side: THREE.DoubleSide,
        roughness: 0.92,
        metalness: 0.02
    });
}

export function buildBuilding(THREE, materials, { widthTiles = 2, heightTiles = 2 }) {
    const { markTeam } = materials;

    const stoneMat = createRoughStoneMat(THREE, 2621);
    const tinMat = createPatchedTinMat(THREE, 2622);
    const camoMat = createCamoNetMat(THREE, 2623);
    const timber = materials.createArmorMaterial("#785838", { seed: 2624, seamCount: 3, rivetDensity: 0.0, wear: 0.56 });
    const timberDark = materials.createArmorMaterial("#4F3A26", { seed: 2625, seamCount: 2, rivetDensity: 0.0, wear: 0.62 });
    const iron = materials.createMetalMaterial("#3C4042", { seed: 2626, roughness: 0.56, metalness: 0.72 });
    const patchIron = materials.createMetalMaterial("#6D5140", { seed: 2627, roughness: 0.66, metalness: 0.58 });
    const beltMat = new THREE.MeshStandardMaterial({ color: "#3A2B20", roughness: 0.88, metalness: 0.06 });
    const crimson = materials.createArmorMaterial("#B83A2D", { seed: 2628, seamCount: 1, rivetDensity: 0.08, wear: 0.30 });
    const porcelain = new THREE.MeshStandardMaterial({ color: "#E4E0D5", roughness: 0.32, metalness: 0.06 });
    const waterMat = new THREE.MeshStandardMaterial({ color: "#38687E", roughness: 0.24, metalness: 0.16 });
    const foamMat = new THREE.MeshStandardMaterial({ color: "#DCEBF2", roughness: 0.38, metalness: 0.02, transparent: true, opacity: 0.78 });

    const windowWarm = materials.createEmissiveMaterial("#FFD884", 1.35);
    const chargeLamp = materials.createEmissiveMaterial("#FFAD3B", 1.65);
    const emissiveMats = [windowWarm, chargeLamp];
    const baseEmissiveIntensities = [1.35, 1.65];

    const root = new THREE.Group();

    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#8A7A62",
        curbColor: "#463C30",
        seed: 2620
    });
    plate.scale.set(0.92, 1.0, 0.92);
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE;

    // --- 1. Rough Fieldstone Corner Boulders & Subtle Crimson Perimeter Corner Posts ---
    for (const [bx, bz, sx, sz] of [
        [-0.78, -1.04, 0.22, 0.18],
        [0.74, -1.02, 0.20, 0.20],
        [-0.76, 1.06, 0.24, 0.18],
        [0.76, 1.04, 0.22, 0.16]
    ]) {
        const rock = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.16, sz), stoneMat);
        rock.position.set(bx, 0.16, bz);
        rock.rotation.y = (bx + bz) * 0.4;
        body.add(rock);
    }

    // Hollow perimeter timber rails / low curb trim tagged subtly in corners
    for (const side of [-1, 1]) {
        const railNS = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.04, 0.05), timberDark);
        railNS.position.set(0, 0.125, side * 1.12);
        body.add(railNS);

        const markTab = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.045, 0.06), crimson);
        markTab.position.set(side * 0.36, 0.135, side * 1.12);
        markTeam(markTab);
        body.add(markTab);
    }

    // --- 2. Rough-Stone Village Mill House (Rear-East Quadrant) ---
    const millX = 0.28;
    const millZ = -0.34;
    const millW = 0.92;
    const millH = 0.68;
    const millD = 1.18;

    const mill = new THREE.Mesh(new THREE.BoxGeometry(millW, millH, millD), stoneMat);
    mill.position.set(millX, 0.10 + millH * 0.5, millZ);
    body.add(mill);

    // Patched corrugated-tin mono-pitch roof sloping down toward +Z
    const roof = new THREE.Mesh(new THREE.BoxGeometry(millW + 0.18, 0.07, millD + 0.22), tinMat);
    roof.position.set(millX, 0.84, millZ + 0.02);
    roof.rotation.x = 0.16;
    roof.rotation.z = -0.04;
    body.add(roof);

    // Perforated camo net draped over rear-east corner eaves
    const netTop = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.025, 0.72), camoMat);
    netTop.position.set(millX + 0.30, 0.91, millZ - 0.30);
    netTop.rotation.set(0.16, 0.12, -0.18);
    body.add(netTop);
    const netDrop = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.42, 0.64), camoMat);
    netDrop.position.set(millX + 0.56, 0.70, millZ - 0.28);
    netDrop.rotation.z = 0.14;
    body.add(netDrop);

    // Timber plank doorway with crimson painted team lintel strip & small warm window
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.42, 0.045), timber);
    door.position.set(millX + 0.18, 0.32, millZ + millD * 0.5 + 0.015);
    body.add(door);
    const doorTrim = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 0.055), crimson);
    doorTrim.position.set(millX + 0.18, 0.54, millZ + millD * 0.5 + 0.02);
    markTeam(doorTrim);
    body.add(doorTrim);

    const winFrame = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.045), timberDark);
    winFrame.position.set(millX - 0.20, 0.48, millZ + millD * 0.5 + 0.015);
    body.add(winFrame);
    const winGlass = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.052), windowWarm);
    winGlass.position.set(millX - 0.20, 0.48, millZ + millD * 0.5 + 0.018);
    body.add(winGlass);

    // Small crimson cloth pennant on iron rod at front-west roof corner
    const flagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.46, 5), iron);
    flagPole.position.set(millX - 0.42, 1.08, millZ + 0.44);
    body.add(flagPole);
    const flagCloth = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.11, 0.022), crimson);
    flagCloth.position.set(millX - 0.30, 1.24, millZ + 0.44);
    markTeam(flagCloth);
    body.add(flagCloth);

    // --- 3. West Side: Elevated Wooden Plank Millrace Flume & Stream Water ---
    const flumeX = -0.48;
    const flumeY = 0.62;

    // Trestle legs supporting wooden flume
    for (const tz of [-0.94, -0.46, 0.02]) {
        for (const tx of [-0.18, 0.18]) {
            const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.56, 0.06), timberDark);
            leg.position.set(flumeX + tx, 0.36, tz);
            body.add(leg);
        }
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 0.07), timberDark);
        cap.position.set(flumeX, flumeY - 0.05, tz);
        body.add(cap);
    }

    // Wooden U-shaped plank channel trough
    const troughFloor = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.045, 1.26), timber);
    troughFloor.position.set(flumeX, flumeY, -0.50);
    body.add(troughFloor);
    for (const side of [-1, 1]) {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.16, 1.26), timber);
        wall.position.set(flumeX + side * 0.16, flumeY + 0.08, -0.50);
        body.add(wall);
    }

    // Flowing water strip inside flume & lower tailrace pond channel
    const flumeWater = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.04, 1.22), waterMat);
    flumeWater.position.set(flumeX, flumeY + 0.06, -0.48);
    body.add(flumeWater);

    const tailChannel = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.045, 1.18), waterMat);
    tailChannel.position.set(flumeX, 0.115, 0.52);
    body.add(tailChannel);

    const splashRipples = [];
    for (let i = 0; i < 3; i++) {
        const rip = new THREE.Mesh(new THREE.BoxGeometry(0.22 - i * 0.04, 0.022, 0.16), foamMat);
        rip.position.set(flumeX + (i % 2 === 0 ? -0.05 : 0.06), 0.145, 0.24 + i * 0.28);
        body.add(rip);
        splashRipples.push(rip);
    }

    // --- 4. Patched Cast-Iron Turbine Wheel, Pulley & Drive Belt to Salvaged Dynamo ---
    const wheelX = -0.34;
    const wheelY = 0.42;
    const wheelZ = 0.16;

    // Patched iron splash hood over rear half of wheel
    const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.30, 12, 1, false, 0, Math.PI), patchIron);
    hood.rotation.z = Math.PI / 2;
    hood.position.set(wheelX - 0.12, wheelY, wheelZ);
    body.add(hood);

    const turbineWheel = new THREE.Group();
    turbineWheel.position.set(wheelX - 0.14, wheelY, wheelZ);
    body.add(turbineWheel);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.032, 6, 14), iron);
    rim.rotation.y = Math.PI / 2;
    turbineWheel.add(rim);
    for (let p = 0; p < 6; p++) {
        const a = (p / 6) * Math.PI * 2;
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.036, 0.44), p % 2 === 0 ? iron : patchIron);
        spoke.rotation.x = a;
        turbineWheel.add(spoke);
    }

    // Horizontal iron axle protruding east into front courtyard driving a pulley & dynamo
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.72, 8), iron);
    shaft.rotation.z = Math.PI / 2;
    shaft.position.set(-0.04, 0.36, 0.44);
    body.add(shaft);

    const millPulley = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.08, 12), iron);
    millPulley.rotation.z = Math.PI / 2;
    millPulley.position.set(-0.02, 0.36, 0.44);
    body.add(millPulley);

    // Salvaged lorry dynamo bolted to timber skids at front-east yard
    const dynX = 0.44;
    const dynZ = 0.66;
    const skid = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.08, 0.48), timberDark);
    skid.position.set(dynX, 0.14, dynZ);
    body.add(skid);

    const dynBody = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.38, 12), iron);
    dynBody.rotation.z = Math.PI / 2;
    dynBody.position.set(dynX + 0.06, 0.34, dynZ);
    body.add(dynBody);

    // Crimson `markTeam` band around dynamo casing
    const dynBand = new THREE.Mesh(new THREE.CylinderGeometry(0.168, 0.168, 0.09, 12, 1, true), crimson);
    dynBand.rotation.z = Math.PI / 2;
    dynBand.position.set(dynX + 0.06, 0.34, dynZ);
    markTeam(dynBand);
    body.add(dynBand);

    const dynPulley = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.07, 10), patchIron);
    dynPulley.rotation.z = Math.PI / 2;
    dynPulley.position.set(dynX - 0.16, 0.34, dynZ);
    body.add(dynPulley);

    // Flat dark-leather drive belt spanning between mill pulley & dynamo pulley
    const beltTop = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.022, 0.56), beltMat);
    beltTop.position.set(0.14, 0.44, 0.55);
    beltTop.rotation.y = -0.62;
    body.add(beltTop);
    const beltBot = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.022, 0.56), beltMat);
    beltBot.position.set(0.14, 0.27, 0.55);
    beltBot.rotation.y = -0.62;
    body.add(beltBot);

    // Small wooden battery box, porcelain insulator post & warm amber charge lamp
    const batBox = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.18, 0.20), timber);
    batBox.position.set(dynX + 0.16, 0.21, dynZ + 0.30);
    body.add(batBox);

    const lampPost = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.020, 0.34, 6), iron);
    lampPost.position.set(dynX + 0.28, 0.32, dynZ - 0.16);
    body.add(lampPost);
    const lampBulb = new THREE.Mesh(new THREE.SphereGeometry(0.044, 8, 6), chargeLamp);
    lampBulb.position.set(dynX + 0.28, 0.50, dynZ - 0.16);
    body.add(lampBulb);

    for (const px of [-0.08, 0.08]) {
        const ins = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.028, 0.12, 6), porcelain);
        ins.position.set(dynX + 0.08 + px, 0.52, dynZ);
        body.add(ins);
    }

    // --- 5. Standard Build Scaffold, Damage Scorch & Destroyed Rubble ---
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles * 0.90, heightTiles * 0.90, 1.02, 2630);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [0.18, 0.54, -0.10, 0.32, false],
        [0.32, 0.42, 0.48, 0.38, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 2631);
    rubble.scale.set(0.84, 0.80, Math.min(0.84, (fullD - 0.12) / fullD));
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
                        const phase = total > 0 ? f / total : 0;
                        if (mode === "unpowered") {
                            turbineWheel.rotation.x = 0.0;
                            for (const r of splashRipples) r.visible = false;
                            flumeWater.visible = false;
                            windowWarm.emissiveIntensity = 0.0;
                            chargeLamp.emissiveIntensity = 0.0;
                        } else if (mode === "active") {
                            turbineWheel.rotation.x = phase * Math.PI * 2;
                            flumeWater.visible = true;
                            for (let i = 0; i < splashRipples.length; i++) {
                                splashRipples[i].visible = true;
                                splashRipples[i].position.z = 0.22 + ((f + i) % 3) * 0.20;
                            }
                            windowWarm.emissiveIntensity = 1.65;
                            chargeLamp.emissiveIntensity = f % 2 === 0 ? 2.5 : 1.1;
                        } else if (mode === "idle") {
                            turbineWheel.rotation.x = phase * Math.PI;
                            flumeWater.visible = true;
                            for (let i = 0; i < splashRipples.length; i++) {
                                splashRipples[i].visible = true;
                                splashRipples[i].position.z = 0.24 + ((f + i) % 2) * 0.14;
                            }
                            windowWarm.emissiveIntensity = 1.35;
                            chargeLamp.emissiveIntensity = 1.65;
                        } else {
                            turbineWheel.rotation.x = 0.0;
                            flumeWater.visible = mode !== "build" || (total > 0 && f / total >= 0.86);
                            for (const r of splashRipples) r.visible = mode !== "build" || (total > 0 && f / total >= 0.86);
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
