/**
 * Faction C 1950s GEC Alpine Airfield & Mooring Mast (GC-W14, sprite id `c-1950-tactical-airfield`, 3x2 tiles, headroom 2.4).
 * Real-world inspiration: Swiss Alpine military airfields & 1950s airship mooring masts.
 * Built in true isotropic tile units inside `zScaleGroup` (`scale.z = Z_DEPTH_SCALE`).
 * - Compact dark mountain tarmac strip & apron (`3x2`, `build f0` & `destroyed`) with crisp
 *   white threshold bars, centreline dashes, circular mast tie-down pad, and flush edge lamps.
 * - NW apron: thin-shell slate-ivory concrete arched mountain hangar with granite buttresses,
 *   optical-glass clerestory strip, warm lit interior bay, and hollow `markTeam` arch trim.
 * - NE apron: precision tubular steel folding helium airship mooring mast on a concrete ring
 *   with helium storage bottles, copper/stainless feed pipes, gimballed brass nose-cone
 *   coupling head (swivels in `active`), and pulsing amber obstruction beacon.
 * Distinct compact `3x2` silhouette vs `6x3` UNCC `a-1950-airbase` and NALF `b-1950-smugglers-airstrip`.
 * Zero digital screens, zero brand text, zero green crystal glow.
 */
import {
    Z_DEPTH_SCALE,
    createDamageScorchGroup,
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

function createAlpineTarmacMaterial(THREE, seed = 2731) {
    const w = 512;
    const h = 384;
    const rng = mulberry32(seed);
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");

    // Clean alpine apron concrete perimeter
    ctx.fillStyle = "#8C8F90";
    ctx.fillRect(0, 0, w, h);

    // Dark mountain tarmac E-W strip occupying south ~48%
    const ryTop = Math.round(h * 0.48);
    const ryH = Math.round(h * 0.45);
    ctx.fillStyle = "#484D52";
    ctx.fillRect(14, ryTop, w - 28, ryH);

    // Fine asphalt aggregate grit
    for (let i = 0; i < 2400; i++) {
        const d = Math.round((rng() - 0.5) * 32);
        const v = Math.max(40, Math.min(180, 76 + d));
        ctx.fillStyle = `rgba(${v},${v + 2},${v + 4},0.32)`;
        ctx.fillRect(14 + rng() * (w - 28), ryTop + rng() * ryH, 2, 2);
    }

    // White runway edges, compact threshold bars & centreline dashes
    ctx.fillStyle = "#EBE8DE";
    ctx.fillRect(22, ryTop + 8, w - 44, 5);
    ctx.fillRect(22, ryTop + ryH - 13, w - 44, 5);
    for (let i = 0; i < 4; i++) {
        const by = ryTop + 26 + i * 32;
        ctx.fillRect(30, by, 34, 13);
        ctx.fillRect(w - 64, by, 34, 13);
    }
    const cy = ryTop + ryH * 0.5;
    for (let x = 92; x < w - 102; x += 56) {
        ctx.fillRect(x, cy - 4, 30, 8);
    }

    // Crisp white mooring-mast circle marking on NE concrete apron
    ctx.strokeStyle = "rgba(235,232,222,0.75)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(w * 0.72, h * 0.25, 42, 0, Math.PI * 2);
    ctx.stroke();

    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map, roughness: 0.90, metalness: 0.05 });
}

function makeIsoScaffold(THREE, materials, w, d, h) {
    const g = new THREE.Group();
    const steel = materials.createMetalMaterial("#9FAAB2", { seed: 2738, roughness: 0.40, metalness: 0.72 });
    const hw = w * 0.45;
    const hd = d * 0.44;
    for (const sx of [-hw, hw]) {
        for (const sz of [-hd, hd]) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.055, h, 0.055), steel);
            post.position.set(sx, h * 0.5, sz);
            g.add(post);
        }
    }
    const barX = new THREE.BoxGeometry(hw * 2, 0.044, 0.044);
    const barZ = new THREE.BoxGeometry(0.044, 0.044, hd * 2);
    for (const hy of [0.30, h - 0.08]) {
        for (const sz of [-hd, hd]) {
            const b = new THREE.Mesh(barX, steel);
            b.position.set(0, hy, sz);
            g.add(b);
        }
        for (const sx of [-hw, hw]) {
            const b = new THREE.Mesh(barZ, steel);
            b.position.set(sx, hy, 0);
            g.add(b);
        }
    }
    return g;
}

function makeIsoRubble(THREE, materials, seed) {
    const g = new THREE.Group();
    const ivory = materials.createArmorMaterial("#DED8C8", { seed, seamCount: 1, rivetDensity: 0.0, wear: 0.5 });
    const granite = materials.createArmorMaterial("#6D7377", { seed: seed + 1, seamCount: 1, rivetDensity: 0.0, wear: 0.6 });
    const steel = materials.createMetalMaterial("#454D54", { seed: seed + 2, roughness: 0.55, metalness: 0.7 });
    const chunks = [
        [-0.64, 0.14, -0.26, 0.92, 0.20, 0.56, 0.14, ivory],
        [0.62, 0.12, -0.28, 0.68, 0.14, 0.18, -0.32, steel],
        [0.12, 0.10, 0.26, 0.52, 0.14, 0.40, 0.22, granite]
    ];
    for (const [x, y, z, sx, sy, sz, ry, mat] of chunks) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
        m.position.set(x, y, z);
        m.rotation.set(0.05, ry, 0.06);
        g.add(m);
    }
    return g;
}

export function buildBuilding(THREE, materials, spec = {}) {
    const { markTeam } = materials;
    const widthTiles = spec.widthTiles || 3;
    const heightTiles = spec.heightTiles || 2;

    const root = new THREE.Group();
    const zScaleGroup = new THREE.Group();
    zScaleGroup.scale.set(1, 1, Z_DEPTH_SCALE);
    root.add(zScaleGroup);

    const tarmacMat = createAlpineTarmacMaterial(THREE, 2731);
    const ivoryMain = materials.createArmorMaterial("#DED8C8", { seed: 2732, seamCount: 2, rivetDensity: 0.2, wear: 0.24 });
    const ivoryHi = materials.createArmorMaterial("#EDE9DD", { seed: 2733, seamCount: 1, rivetDensity: 0.1, wear: 0.18 });
    const granite = materials.createArmorMaterial("#757B7F", { seed: 2734, seamCount: 2, rivetDensity: 0.3, wear: 0.36 });
    const slate = materials.createArmorMaterial("#4D565E", { seed: 2735, seamCount: 1, rivetDensity: 0.2, wear: 0.30 });
    const stainless = materials.createMetalMaterial("#C8D2D8", { seed: 2736, roughness: 0.26, metalness: 0.84 });
    const darkSteel = materials.createMetalMaterial("#32383E", { seed: 2737, roughness: 0.46, metalness: 0.72 });
    const brass = materials.createMetalMaterial("#B89A58", { seed: 2739, roughness: 0.32, metalness: 0.82 });
    const copperPipe = materials.createMetalMaterial("#B56D3B", { seed: 2740, roughness: 0.32, metalness: 0.82 });
    const opticalGlass = new THREE.MeshStandardMaterial({ color: "#6B93AB", roughness: 0.14, metalness: 0.46 });
    const bayDark = new THREE.MeshStandardMaterial({ color: "#1A2228", roughness: 0.94, metalness: 0.0 });
    const bayLamp = new THREE.MeshStandardMaterial({
        color: "#FFF2C8",
        emissive: "#FFD47A",
        emissiveIntensity: 1.5,
        roughness: 0.2,
        metalness: 0.0
    });
    const beaconAmber = new THREE.MeshStandardMaterial({
        color: "#FFD264",
        emissive: "#FFA21E",
        emissiveIntensity: 1.8,
        roughness: 0.2,
        metalness: 0.0
    });

    const edgeLampMats = [];
    const emissiveMats = [bayLamp, beaconAmber];
    const baseEmissiveIntensities = new Map([
        [bayLamp, 1.5],
        [beaconAmber, 1.8]
    ]);

    // --- Compact 3x2 Mountain Tarmac Apron ---
    const pad = new THREE.Mesh(new THREE.BoxGeometry(widthTiles * 0.96, 0.07, heightTiles * 0.95), tarmacMat);
    pad.position.set(0, 0.035, 0);
    zScaleGroup.add(pad);

    const body = new THREE.Group();
    zScaleGroup.add(body);

    // Flush amber runway edge lights
    for (let i = 0; i < 3; i++) {
        const lx = -1.02 + i * 1.02;
        for (const lz of [0.02, 0.86]) {
            const lm = new THREE.MeshStandardMaterial({
                color: "#FFE6A0",
                emissive: "#FFA828",
                emissiveIntensity: 1.0,
                roughness: 0.2,
                metalness: 0.0
            });
            edgeLampMats.push(lm);
            emissiveMats.push(lm);
            baseEmissiveIntensities.set(lm, 1.0);
            const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.050, 0.05, 8), lm);
            lamp.position.set(lx, 0.095, lz);
            body.add(lamp);
        }
    }

    // --- NW Apron: Thin-Shell Slate-Ivory Concrete Arched Mountain Hangar ---
    const hanX = -0.48;
    const hanZ = -0.44;
    const hanW = 1.62;
    const hanD = 0.86;
    const hanR = 0.43;

    // Granite buttressed side bases
    for (const dx of [-hanW * 0.5 + 0.06, hanW * 0.5 - 0.06]) {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.34, hanD), granite);
        wall.position.set(hanX + dx, 0.24, hanZ);
        body.add(wall);
    }
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(hanW, 0.62, 0.08), slate);
    backWall.position.set(hanX, 0.38, hanZ - hanD * 0.5 + 0.04);
    body.add(backWall);

    // Curved smooth thin-shell ivory barrel roof
    const shellGeo = new THREE.CylinderGeometry(hanR, hanR, hanW, 18, 1, true, 0, Math.PI);
    shellGeo.rotateZ(Math.PI * 0.5);
    const shellMat = ivoryMain.clone();
    shellMat.side = THREE.DoubleSide;
    const shell = new THREE.Mesh(shellGeo, shellMat);
    shell.position.set(hanX, 0.38, hanZ);
    shell.scale.set(1.0, 0.94, hanD / (hanR * 2));
    body.add(shell);

    // Hollow `markTeam` arch trim ribs on east/west hangar ends (never fill roof slab!)
    for (const rx of [-0.79, 0.79]) {
        const rib = new THREE.Mesh(new THREE.TorusGeometry(hanR + 0.014, 0.040, 6, 18, Math.PI), ivoryHi);
        rib.rotation.y = Math.PI * 0.5;
        rib.position.set(hanX + rx, 0.38, hanZ);
        rib.scale.set(hanD / (hanR * 2), 0.94, 1.0);
        markTeam(rib);
        body.add(rib);
    }

    // Glazed optical clerestory louver & recessed lit hangar bay
    const clerestory = new THREE.Mesh(new THREE.BoxGeometry(hanW - 0.22, 0.10, 0.05), opticalGlass);
    clerestory.position.set(hanX, 0.62, hanZ + hanD * 0.5 - 0.05);
    body.add(clerestory);
    const bayBack = new THREE.Mesh(new THREE.BoxGeometry(hanW - 0.28, 0.48, 0.06), bayDark);
    bayBack.position.set(hanX, 0.31, hanZ + 0.14);
    body.add(bayBack);
    const litStrip = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.08, 0.05), bayLamp);
    litStrip.position.set(hanX, 0.52, hanZ + 0.20);
    body.add(litStrip);

    // --- NE Apron: Precision Folding Helium Airship Mooring Mast ---
    const mastX = 0.84;
    const mastZ = -0.44;
    const ringBase = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.10, 14), granite);
    ringBase.position.set(mastX, 0.12, mastZ);
    body.add(ringBase);

    // Horizontal pressurized helium storage bottles & copper feed line at mast foot
    for (const dz of [-0.28, 0.28]) {
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.46, 10), stainless);
        cyl.rotation.z = Math.PI * 0.5;
        cyl.position.set(mastX - 0.08, 0.22, mastZ + dz);
        body.add(cyl);
    }
    const hePipe = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.48, 8), copperPipe);
    hePipe.position.set(mastX, 0.88, mastZ);
    body.add(hePipe);

    // Helper for angled tubular mast struts using quaternion setFromUnitVectors (no lookAt!)
    function addStrut(a, b, r, mat) {
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        const dz = b[2] - a[2];
        const len = Math.hypot(dx, dy, dz);
        const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 6), mat);
        m.position.set((a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, (a[2] + b[2]) * 0.5);
        m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx, dy, dz).normalize());
        body.add(m);
    }

    const mastH = 1.62; // clean inside headroom 2.4 -> border-alpha-cells=0
    const bR = 0.22;
    const tR = 0.075;
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (const [cx, cz] of corners) {
        addStrut([mastX + cx * bR, 0.16, mastZ + cz * bR], [mastX + cx * tR, mastH, mastZ + cz * tR], 0.022, stainless);
    }
    // Horizontal brace rings along lattice mast + team-marked upper collar ring
    for (const hy of [0.58, 1.04, 1.44]) {
        const t = (hy - 0.16) / (mastH - 0.16);
        const hr = bR * (1 - t) + tR * t;
        const brace = new THREE.Mesh(new THREE.TorusGeometry(hr * 1.25, 0.020, 6, 4), hy > 1.3 ? ivoryHi : slate);
        brace.rotation.x = Math.PI * 0.5;
        brace.rotation.z = Math.PI * 0.25;
        brace.position.set(mastX, hy, mastZ);
        if (hy > 1.3) markTeam(brace);
        body.add(brace);
    }

    // Swivelling gimballed brass nose-cone mooring coupling head & amber beacon
    const headPivot = new THREE.Group();
    headPivot.position.set(mastX, mastH + 0.04, mastZ);
    body.add(headPivot);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.10, 0.10, 10), darkSteel);
    headPivot.add(collar);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.22, 10), brass);
    cone.rotation.z = -Math.PI * 0.5;
    cone.position.set(0.16, 0.02, 0);
    headPivot.add(cone);
    const tipRing = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.018, 6, 10), stainless);
    tipRing.rotation.y = Math.PI * 0.5;
    tipRing.position.set(0.24, 0.02, 0);
    headPivot.add(tipRing);

    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 6), beaconAmber);
    beacon.position.set(0, 0.14, 0);
    headPivot.add(beacon);

    const scaffold = makeIsoScaffold(THREE, materials, widthTiles, heightTiles, 1.50);
    zScaleGroup.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [hanX + 0.14, 0.80, hanZ, 0.30, false],
        [0.12, 0.14, 0.42, 0.28, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = makeIsoRubble(THREE, materials, 2749);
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
                        const phase = (f / Math.max(1, total)) * Math.PI * 2;
                        if (mode === "idle") {
                            headPivot.rotation.y = 0.25 + Math.sin(phase) * 0.18;
                            beaconAmber.emissiveIntensity = 1.2 + Math.sin(phase) * 0.4;
                            for (const lm of edgeLampMats) lm.emissiveIntensity = 0.85;
                        } else if (mode === "active") {
                            headPivot.rotation.y = phase;
                            beaconAmber.emissiveIntensity = f % 2 === 0 ? 2.9 : 0.8;
                            for (let i = 0; i < edgeLampMats.length; i++) {
                                const col = Math.floor(i / 2);
                                edgeLampMats[i].emissiveIntensity = (col === (f % 3)) ? 2.6 : 0.6;
                            }
                        } else {
                            headPivot.rotation.y = 0.25;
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
