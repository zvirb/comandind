/**
 * Faction C 1950s GEC Harbour Mine Station (GC-W30, sprite id `c-1950-harbour-mine-station`, 2x2 tiles, headroom 1.2).
 * Real-world inspiration: WWII controlled minefield & indicator-loop shore stations (Moreton Bay, Australia).
 * Built inside `zScaleGroup` (`scale.z = Z_DEPTH_SCALE`) in true isotropic tile units (`|x|,|z|<=0.90`, apex<=1.14).
 * - Strict Tier-2 GEC palette: alpine slate-ivory (`#DED8C8`/`#EDE9DD`), Gotthard granite (`#7D8182`),
 *   slate mono-pitch roof (`#4D565E`), stainless (`#C8D2D8`), dark steel (`#32383E`), brass (`#B89A58`),
 *   optical blue-grey glass (`#6B93AB`). ZERO bare copper and ZERO cyan glow.
 * - Distinct shore layout vs NALF `b-1950-torpedo-boathouse` (2x3 wooden pile shack): compact concrete
 *   control house on west/rear granite seawall plinth with wide armoured lookout window (lit amber in
 *   idle/active, dark in unpowered), narrow-gauge steel rail track running down a sloped concrete slipway
 *   carrying two round black horned sea mines on steel trolleys, and a thick armoured indicator-loop cable
 *   conduit emerging from a stainless junction drum down the east apron toward `+Z`.
 * - Targeted GEC `markTeam` trim ONLY on the mono-pitch roof fascia / eaves band (never the slate roof slab).
 */
import {
    Z_DEPTH_SCALE,
    createDamageScorchGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

function seededRng(seed) {
    let s = seed >>> 0;
    return () => {
        s |= 0;
        s = (s + 0x6d2b79f5) | 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function createSeawallConcreteMaterial(THREE, seed = 3001) {
    const size = 256;
    const rng = seededRng(seed);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#8C9091";
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 1200; i++) {
        const v = Math.round(132 + (rng() - 0.5) * 34);
        ctx.fillStyle = `rgb(${v},${v + 2},${v + 3})`;
        ctx.fillRect(rng() * size, rng() * size, 3, 3);
    }
    ctx.strokeStyle = "rgba(56,62,68,0.28)";
    ctx.lineWidth = 2;
    for (let p = 64; p < size; p += 64) {
        ctx.beginPath();
        ctx.moveTo(p, 0);
        ctx.lineTo(p, size);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, p);
        ctx.lineTo(size, p);
        ctx.stroke();
    }
    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map, roughness: 0.88, metalness: 0.08 });
}

function makeHornedMine(THREE, mineMat, hornMat, collarMat, r = 0.135) {
    const g = new THREE.Group();
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), mineMat);
    g.add(sphere);

    const seam = new THREE.Mesh(new THREE.TorusGeometry(r * 1.01, 0.012, 6, 16), collarMat);
    seam.rotation.x = Math.PI / 2;
    g.add(seam);

    // Classic Hertz contact horns studded around upper hemisphere
    const dirs = [
        [0, 1, 0],
        [0.72, 0.68, 0],
        [-0.72, 0.68, 0],
        [0, 0.68, 0.72],
        [0, 0.68, -0.72],
        [0.52, 0.62, 0.52],
        [-0.52, 0.62, 0.52],
        [0.52, 0.62, -0.52],
        [-0.52, 0.62, -0.52]
    ];
    for (const [dx, dy, dz] of dirs) {
        const horn = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, 0.068, 6), hornMat);
        const v = new THREE.Vector3(dx, dy, dz).normalize();
        horn.position.copy(v.clone().multiplyScalar(r + 0.022));
        horn.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v);
        g.add(horn);
    }
    return g;
}

function makeStationScaffold(THREE, materials, h = 1.06) {
    const g = new THREE.Group();
    const steel = materials.createMetalMaterial("#C8D2D8", { seed: 3008, roughness: 0.50, metalness: 0.56 });
    const hw = 0.82;
    const hd = 0.82;
    for (const sx of [-hw, hw]) {
        for (const sz of [-hd, hd]) {
            const p = new THREE.Mesh(new THREE.BoxGeometry(0.055, h, 0.055), steel);
            p.position.set(sx, h * 0.5, sz);
            g.add(p);
        }
    }
    for (const hy of [0.36, h - 0.06]) {
        for (const sz of [-hd, hd]) {
            const bx = new THREE.Mesh(new THREE.BoxGeometry(hw * 2, 0.042, 0.042), steel);
            bx.position.set(0, hy, sz);
            g.add(bx);
        }
        for (const sx of [-hw, hw]) {
            const bz = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.042, hd * 2), steel);
            bz.position.set(sx, hy, 0);
            g.add(bz);
        }
    }
    return g;
}

function addCableSeg(THREE, parent, a, b, mat, r = 0.028) {
    const va = new THREE.Vector3(a[0], a[1], a[2]);
    const vb = new THREE.Vector3(b[0], b[1], b[2]);
    const diff = vb.clone().sub(va);
    const len = diff.length();
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 7), mat);
    mesh.position.copy(va.add(vb).multiplyScalar(0.5));
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), diff.normalize());
    parent.add(mesh);
}

export function buildBuilding(THREE, materials, { palette }) {
    const pal = palette || materials.PALETTES.scrin;
    const { markTeam } = materials;

    const seawallMat = createSeawallConcreteMaterial(THREE, 3001);
    const granite = materials.createArmorMaterial("#7D8182", { seed: 3002, seamCount: 2, rivetDensity: 0.0, wear: 0.42 });
    const ivory = materials.createArmorMaterial("#DED8C8", { seed: 3003, seamCount: 2, rivetDensity: 0.08, wear: 0.24 });
    const ivoryLit = materials.createArmorMaterial("#EDE9DD", { seed: 3004, seamCount: 1, rivetDensity: 0.06, wear: 0.20 });
    const slateRoof = materials.createArmorMaterial("#4D565E", { seed: 3005, seamCount: 2, rivetDensity: 0.14, wear: 0.34 });
    const steelDark = materials.createMetalMaterial("#32383E", { seed: 3006, roughness: 0.46, metalness: 0.72 });
    const mineBlack = materials.createMetalMaterial("#22262C", { seed: 3007, roughness: 0.56, metalness: 0.64 });
    const stainless = materials.createMetalMaterial("#C8D2D8", { seed: 3009, roughness: 0.34, metalness: 0.74 });
    const brass = materials.createMetalMaterial("#B89A58", { seed: 3010, roughness: 0.38, metalness: 0.76 });
    const glassMat = new THREE.MeshStandardMaterial({ color: "#6B93AB", roughness: 0.26, metalness: 0.34 });
    const cableMat = materials.createMetalMaterial("#202428", { seed: 3011, roughness: 0.74, metalness: 0.24 });
    const teamColor = materials.createArmorMaterial(pal.teamPrimary || pal.goldPrimary || "#2E7D8C", { seed: 3012, seamCount: 1, rivetDensity: 0.04 });

    // Warm incandescent lookout window lamp (NO cyan glow in Tier 2!)
    const windowGlow = materials.createEmissiveMaterial("#F6C976", 1.25);
    const beaconGlow = materials.createEmissiveMaterial("#FFB04A", 1.45);
    const emissiveMats = [windowGlow, beaconGlow];
    const baseEmissiveIntensities = [1.25, 1.45];

    const root = new THREE.Group();
    const zScaleGroup = new THREE.Group();
    zScaleGroup.scale.set(1, 1, Z_DEPTH_SCALE);
    root.add(zScaleGroup);

    // Gotthard granite seawall base pad (kept visible in build & destroyed)
    const baseSlab = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.10, 1.76), seawallMat);
    baseSlab.position.set(0, 0.05, 0);
    baseSlab.receiveShadow = true;
    zScaleGroup.add(baseSlab);

    const body = new THREE.Group();
    zScaleGroup.add(body);

    // --- 1. Raised Rear/West Granite Terrace & Sloped Forward Slipway Ramp ---
    const terrace = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.12, 0.92), granite);
    terrace.position.set(0, 0.16, -0.40);
    terrace.receiveShadow = true;
    body.add(terrace);

    // West front quay retaining block
    const westQuay = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.10, 0.78), granite);
    westQuay.position.set(-0.44, 0.15, 0.45);
    westQuay.receiveShadow = true;
    body.add(westQuay);

    // Sloped concrete slipway apron carrying rails into the harbour (+Z)
    const slipway = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.10, 0.96), seawallMat);
    slipway.position.set(0.32, 0.13, 0.38);
    slipway.rotation.x = 0.09;
    slipway.receiveShadow = true;
    body.add(slipway);

    // --- 2. Compact Slate-Ivory Reinforced-Concrete Control House (Rear-West) ---
    const houseX = -0.34;
    const houseZ = -0.22;
    const houseMain = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.56, 0.88), ivory);
    houseMain.position.set(houseX, 0.50, houseZ);
    body.add(houseMain);

    // Corner concrete buttresses & steel vent louvres
    for (const bx of [-0.44, 0.44]) {
        const pil = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.58, 0.12), granite);
        pil.position.set(houseX + bx, 0.51, houseZ + 0.41);
        body.add(pil);
    }

    // Wide armoured optical lookout window facing `+Z` (warm incandescent lamp behind glass)
    const winBrow = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.06, 0.14), slateRoof);
    winBrow.position.set(houseX, 0.67, houseZ + 0.44);
    body.add(winBrow);

    const winSill = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.05, 0.10), granite);
    winSill.position.set(houseX, 0.44, houseZ + 0.44);
    body.add(winSill);

    const winBackdrop = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.18, 0.03), windowGlow);
    winBackdrop.position.set(houseX, 0.555, houseZ + 0.435);
    body.add(winBackdrop);

    const winGlass = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.18, 0.02), glassMat);
    winGlass.position.set(houseX, 0.555, houseZ + 0.455);
    body.add(winGlass);
    // Steel window mullions
    for (const mx of [-0.18, 0.0, 0.18]) {
        const mul = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.20, 0.04), steelDark);
        mul.position.set(houseX + mx, 0.555, houseZ + 0.46);
        body.add(mul);
    }

    // Side brass instrument gauge box & control mast
    const dialBox = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.08), ivoryLit);
    dialBox.position.set(-0.56, 0.42, 0.30);
    body.add(dialBox);
    const dialFace = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.02, 10), brass);
    dialFace.rotation.x = Math.PI / 2;
    dialFace.position.set(-0.56, 0.43, 0.345);
    body.add(dialFace);

    // Slate mono-pitch roof sloping gently toward +Z with targeted GEC `markTeam` eaves fascia band
    const roofGroup = new THREE.Group();
    roofGroup.position.set(houseX, 0.84, houseZ);
    roofGroup.rotation.x = 0.14;
    body.add(roofGroup);

    const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.08, 1.04), slateRoof);
    roofGroup.add(roofSlab);

    const fasciaFront = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.065, 0.05), teamColor);
    fasciaFront.position.set(0, -0.005, 0.52);
    markTeam(fasciaFront);
    roofGroup.add(fasciaFront);

    const fasciaBack = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.065, 0.05), teamColor);
    fasciaBack.position.set(0, -0.005, -0.52);
    markTeam(fasciaBack);
    roofGroup.add(fasciaBack);

    for (const sx of [-0.535, 0.535]) {
        const fSide = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.065, 1.04), teamColor);
        fSide.position.set(sx, -0.005, 0);
        markTeam(fSide);
        roofGroup.add(fSide);
    }

    // Small roof vent pipe & warning signal mast (apex <= 1.12)
    const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.16, 10), stainless);
    vent.position.set(houseX - 0.24, 0.94, houseZ - 0.24);
    body.add(vent);

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.020, 0.28, 6), steelDark);
    mast.position.set(houseX + 0.30, 0.97, houseZ - 0.18);
    body.add(mast);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.044, 8, 6), beaconGlow);
    beacon.position.set(houseX + 0.30, 1.12, houseZ - 0.18);
    body.add(beacon);

    // Steel side loading shed behind east rails
    const mineBay = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.42, 0.44), ivory);
    mineBay.position.set(0.32, 0.43, -0.58);
    body.add(mineBay);
    const bayRoof = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.06, 0.48), slateRoof);
    bayRoof.position.set(0.32, 0.66, -0.58);
    body.add(bayRoof);
    const bayDoor = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.30, 0.04), steelDark);
    bayDoor.position.set(0.32, 0.37, -0.35);
    body.add(bayDoor);

    // --- 3. Narrow-Gauge Steel Rail Track & Two Black Horned Sea Mines on Trolleys ---
    const trackX = 0.32;
    for (const rx of [-0.12, 0.12]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.036, 1.14), steelDark);
        rail.position.set(trackX + rx, 0.20, 0.24);
        rail.rotation.x = 0.09;
        body.add(rail);
    }
    for (let i = 0; i < 6; i++) {
        const tz = -0.22 + i * 0.20;
        const ty = 0.22 - tz * 0.09;
        const sleeper = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.022, 0.045), granite);
        sleeper.position.set(trackX, ty, tz);
        body.add(sleeper);
    }

    const trolleys = [];
    for (const [mz, my] of [[0.02, 0.26], [0.48, 0.22]]) {
        const trolley = new THREE.Group();
        trolley.position.set(trackX, my, mz);
        body.add(trolley);

        const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.045, 0.28), steelDark);
        trolley.add(chassis);
        for (const wx of [-0.13, 0.13]) {
            for (const wz of [-0.09, 0.09]) {
                const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.024, 8), stainless);
                wheel.rotation.z = Math.PI / 2;
                wheel.position.set(wx, -0.022, wz);
                trolley.add(wheel);
            }
        }
        const mine = makeHornedMine(THREE, mineBlack, brass, stainless, 0.13);
        mine.position.set(0, 0.145, 0);
        trolley.add(mine);
        trolleys.push(trolley);
    }

    // --- 4. Stainless Cable Drum & Thick Armoured Indicator-Loop Cable Down Beach Apron ---
    const drumPost = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.18), steelDark);
    drumPost.position.set(0.68, 0.25, -0.10);
    body.add(drumPost);
    const cableReel = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.14, 12), stainless);
    cableReel.rotation.z = Math.PI / 2;
    cableReel.position.set(0.68, 0.34, -0.10);
    body.add(cableReel);
    const cableWrap = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.10, 12), cableMat);
    cableWrap.rotation.z = Math.PI / 2;
    cableWrap.position.set(0.68, 0.34, -0.10);
    body.add(cableWrap);

    // Thick armoured sea loop cable snaking from reel down east apron edge toward +Z
    addCableSeg(THREE, body, [0.68, 0.24, -0.02], [0.72, 0.18, 0.28], cableMat, 0.028);
    addCableSeg(THREE, body, [0.72, 0.18, 0.28], [0.66, 0.14, 0.60], cableMat, 0.028);
    addCableSeg(THREE, body, [0.66, 0.14, 0.60], [0.68, 0.10, 0.84], cableMat, 0.028);

    // Second thinner shore cable feeding from control house to junction reel
    addCableSeg(THREE, body, [0.12, 0.24, -0.10], [0.60, 0.24, -0.10], cableMat, 0.020);

    // Concrete mooring bollards along west seawall front edge
    for (const bx of [-0.64, -0.22]) {
        const bol = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.050, 0.12, 8), steelDark);
        bol.position.set(bx, 0.25, 0.68);
        body.add(bol);
    }

    // Scaffold, damage scorch & destroyed rubble
    const scaffold = makeStationScaffold(THREE, materials, 1.06);
    zScaleGroup.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [-0.24, 0.90, -0.18, 0.22, false],
        [0.14, 0.28, 0.20, 0.26, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = new THREE.Group();
    const charMat = new THREE.MeshStandardMaterial({ color: "#26292D", roughness: 0.96, metalness: 0.08 });
    const chunks = [
        [-0.28, 0.18, -0.18, 0.68, 0.22, 0.60, 0.18, ivory],
        [0.24, 0.16, 0.16, 0.56, 0.14, 0.54, -0.24, slateRoof],
        [-0.08, 0.12, 0.34, 0.64, 0.10, 0.38, 0.10, charMat]
    ];
    for (const [x, y, z, sx, sy, sz, ry, mat] of chunks) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
        m.position.set(x, y, z);
        m.rotation.y = ry;
        rubble.add(m);
    }
    const lostMine = makeHornedMine(THREE, mineBlack, steelDark, stainless, 0.12);
    lostMine.position.set(0.32, 0.18, 0.42);
    rubble.add(lostMine);
    rubble.visible = false;
    zScaleGroup.add(rubble);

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
                        const activeOk = mode === "active" && !(anim === "build" && t < 0.86);
                        if (mode === "unpowered") {
                            windowGlow.emissiveIntensity = 0.05;
                            beaconGlow.emissiveIntensity = 0.05;
                            trolleys[1].position.set(trackX, 0.22, 0.48);
                        } else if (activeOk) {
                            windowGlow.emissiveIntensity = 1.65;
                            beaconGlow.emissiveIntensity = f % 2 === 0 ? 2.6 : 0.75;
                            const shift = f === 2 ? 0.12 : (f === 3 ? 0.16 : (f === 4 ? 0.12 : 0.0));
                            trolleys[1].position.set(trackX, 0.22 - shift * 0.09, 0.48 + shift);
                        } else {
                            windowGlow.emissiveIntensity = 1.15;
                            beaconGlow.emissiveIntensity = 1.25;
                            trolleys[1].position.set(trackX, 0.22, 0.48);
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
