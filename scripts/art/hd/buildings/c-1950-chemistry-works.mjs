/**
 * Faction C 1950s GEC Basel Petrochemical & Propellant Works (GC-W19, sprite id `c-1950-chemistry-works`, 3x3 tiles, headroom 2.6).
 * Real-world inspiration: 1950s Basel petrochemical and propellant laboratories/plants.
 * Built in isotropic tile units inside `zScaleGroup` (`scale.z = Z_DEPTH_SCALE`).
 * Completely distinct modernist layout & silhouette vs UNCC `a-1950-oil-refinery` and NALF `b-1950-oil-still`:
 * - Clean Gotthard-granite & pale poured-concrete plinth with safety kerb markings (zero text).
 * - West flank: 2-storey alpine slate-ivory (#DED8C8 / #EDE9DD) process hall block running N-S
 *   with flush optical blue-grey ribbon windows, dark slate roof trim, roof exhaust louvers, and
 *   hollow `markTeam` roof perimeter trim (never solid roof fill).
 * - NE yard: two precision glass-clad catalytic fractionation columns in stainless/brass ring
 *   cages revealing stacked internal GT09 Cherenkovite blue (#0E94F5 / #1CA8FF, NEVER green!)
 *   bubble-cap trays with vertical travelling catalytic pulse in `active`.
 * - SE yard: two horizontal white-and-blue porcelain-enamel pressurized reagent tanks on granite
 *   saddles (geometric bands only, zero brand names), linked to the block and columns by a neat
 *   parallel colour-coded overhead pipe bridge (bare copper Tier-3 piping, stainless, brass, blue enamel).
 * Zero digital screens, zero modern smooth composites, zero coils/beams/lightning.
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

function createBaselPlinthMaterial(THREE, seed = 2861) {
    const size = 512;
    const rng = mulberry32(seed);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = "#B6B8B4";
    ctx.fillRect(0, 0, size, size);

    // Crisp architectural paving joints
    ctx.strokeStyle = "rgba(62, 68, 72, 0.28)";
    ctx.lineWidth = 2;
    for (let i = 0; i <= 6; i++) {
        const p = Math.round((i / 6) * size);
        ctx.beginPath();
        ctx.moveTo(p, 0);
        ctx.lineTo(p, size);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, p);
        ctx.lineTo(size, p);
        ctx.stroke();
    }

    // Subtle terrazzo grain
    for (let i = 0; i < 2000; i++) {
        ctx.fillStyle = rng() > 0.5 ? "rgba(240,242,238,0.14)" : "rgba(56,62,68,0.09)";
        ctx.fillRect(rng() * size, rng() * size, 2, 2);
    }

    // Geometric safety bay outlines (zero text/brands)
    ctx.strokeStyle = "#3E6F96";
    ctx.lineWidth = 6;
    ctx.strokeRect(240, 290, 240, 185);
    ctx.strokeStyle = "#4D565E";
    ctx.lineWidth = 4;
    ctx.strokeRect(20, 20, 472, 472);

    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map, roughness: 0.84, metalness: 0.06 });
}

function makeIsoScaffold(THREE, materials, w, d, h) {
    const g = new THREE.Group();
    const steel = materials.createMetalMaterial("#B4BEC4", { seed: 2869, roughness: 0.36, metalness: 0.76 });
    const hw = w * 0.44;
    const hd = d * 0.44;
    for (const sx of [-hw, hw]) {
        for (const sz of [-hd, hd]) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.055, h, 0.055), steel);
            post.position.set(sx, h * 0.5, sz);
            g.add(post);
        }
    }
    const barX = new THREE.BoxGeometry(hw * 2, 0.046, 0.046);
    const barZ = new THREE.BoxGeometry(0.046, 0.046, hd * 2);
    for (const hy of [0.42, 1.04, h - 0.10]) {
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
    const granite = materials.createArmorMaterial("#6D7377", { seed: seed + 1, seamCount: 1, rivetDensity: 0.0, wear: 0.55 });
    const stainless = materials.createMetalMaterial("#9BA8B2", { seed: seed + 2, roughness: 0.42, metalness: 0.78 });
    const chunks = [
        [-0.72, 0.14, 0.05, 0.78, 0.20, 0.96, 0.12, ivory],
        [0.64, 0.13, 0.56, 0.80, 0.18, 0.44, -0.20, ivory],
        [0.58, 0.13, -0.58, 0.56, 0.16, 0.52, 0.30, granite],
        [0.02, 0.10, 0.10, 0.48, 0.14, 0.40, -0.14, granite]
    ];
    for (const [x, y, z, sx, sy, sz, ry, mat] of chunks) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
        m.position.set(x, y, z);
        m.rotation.set(0.05, ry, 0.04);
        g.add(m);
    }
    const fallenTank = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.98, 10), stainless);
    fallenTank.rotation.z = Math.PI * 0.5;
    fallenTank.rotation.y = 0.45;
    fallenTank.position.set(0.42, 0.22, -0.24);
    g.add(fallenTank);
    return g;
}

export function buildBuilding(THREE, materials, spec = {}) {
    const { markTeam } = materials;
    const widthTiles = spec.widthTiles || 3;
    const heightTiles = spec.heightTiles || 3;

    const root = new THREE.Group();
    const zScaleGroup = new THREE.Group();
    zScaleGroup.scale.set(1, 1, Z_DEPTH_SCALE);
    root.add(zScaleGroup);

    const plinthMat = createBaselPlinthMaterial(THREE, 2861);
    const ivoryMain = materials.createArmorMaterial("#DED8C8", { seed: 2862, seamCount: 2, rivetDensity: 0.12, wear: 0.22 });
    const ivoryLight = materials.createArmorMaterial("#EDE9DD", { seed: 2863, seamCount: 1, rivetDensity: 0.08, wear: 0.16 });
    const granite = materials.createArmorMaterial("#7D8182", { seed: 2864, seamCount: 2, rivetDensity: 0.10, wear: 0.30 });
    const slate = materials.createArmorMaterial("#4D565E", { seed: 2865, seamCount: 1, rivetDensity: 0.10, wear: 0.28 });
    const stainless = materials.createMetalMaterial("#C8D2D8", { seed: 2866, roughness: 0.26, metalness: 0.84 });
    const darkSteel = materials.createMetalMaterial("#32383E", { seed: 2867, roughness: 0.48, metalness: 0.72 });
    const brass = materials.createMetalMaterial("#B89A58", { seed: 2868, roughness: 0.30, metalness: 0.82 });
    const copperPipe = materials.createMetalMaterial("#B56D3B", { seed: 2870, roughness: 0.30, metalness: 0.84 });
    const enamelWhite = materials.createArmorMaterial("#EFECE4", { seed: 2871, seamCount: 0, rivetDensity: 0.0, wear: 0.12 });
    const enamelBlue = materials.createArmorMaterial("#2C6F9E", { seed: 2872, seamCount: 0, rivetDensity: 0.0, wear: 0.14 });
    const opticalGlass = new THREE.MeshStandardMaterial({ color: "#6B93AB", roughness: 0.14, metalness: 0.45 });
    const glassCladMat = new THREE.MeshStandardMaterial({
        color: "#A8D0E8",
        roughness: 0.08,
        metalness: 0.16,
        transparent: true,
        opacity: 0.24
    });

    const winLampMat = new THREE.MeshStandardMaterial({
        color: "#DDF0FF",
        emissive: "#6EB8EC",
        emissiveIntensity: 0.85,
        roughness: 0.2,
        metalness: 0.1
    });

    // GT09 Cherenkovite blue (#0E94F5 / #1CA8FF) catalytic trays — NEVER green!
    const trayMats = [];
    const emissiveMats = [winLampMat];
    const baseEmissiveIntensities = [0.85];
    for (let i = 0; i < 5; i++) {
        const tm = new THREE.MeshStandardMaterial({
            color: "#38B6FF",
            emissive: "#0E94F5",
            emissiveIntensity: 1.45,
            roughness: 0.18,
            metalness: 0.12
        });
        trayMats.push(tm);
        emissiveMats.push(tm);
        baseEmissiveIntensities.push(1.45);
    }

    // --- 1. Clean Gotthard-Granite & Concrete 3x3 Plinth ---
    const pad = new THREE.Mesh(new THREE.BoxGeometry(widthTiles * 0.96, 0.08, heightTiles * 0.96), plinthMat);
    pad.position.set(0, 0.04, 0);
    pad.receiveShadow = true;
    zScaleGroup.add(pad);

    const body = new THREE.Group();
    zScaleGroup.add(body);

    // --- 2. West Flank: Modernist Slate-Ivory Process Hall Block ---
    const hbX = -0.78;
    const hbZ = -0.02;
    const hbW = 1.12;
    const hbH = 1.06;
    const hbD = 2.18;

    const hbBase = new THREE.Mesh(new THREE.BoxGeometry(hbW + 0.08, 0.12, hbD + 0.08), granite);
    hbBase.position.set(hbX, 0.14, hbZ);
    body.add(hbBase);

    const hbWall = new THREE.Mesh(new THREE.BoxGeometry(hbW, hbH, hbD), ivoryMain);
    hbWall.position.set(hbX, 0.20 + hbH * 0.5, hbZ);
    body.add(hbWall);

    // Horizontal slate cornice slab (neutral, NOT team-filled!)
    const hbRoof = new THREE.Mesh(new THREE.BoxGeometry(hbW + 0.08, 0.08, hbD + 0.08), slate);
    hbRoof.position.set(hbX, 0.20 + hbH + 0.04, hbZ);
    body.add(hbRoof);

    // Hollow `markTeam` roof perimeter trim (4 thin strips, zero solid roof fill!)
    const rimY = 0.20 + hbH + 0.105;
    const rW = hbW + 0.10;
    const rD = hbD + 0.10;
    const barT = 0.070;
    const barH = 0.085;
    for (const sz of [-1, 1]) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(rW, barH, barT), ivoryLight);
        b.position.set(hbX, rimY, hbZ + sz * (rD * 0.5 - barT * 0.5));
        markTeam(b);
        body.add(b);
    }
    for (const sx of [-1, 1]) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(barT, barH, rD - barT * 2), ivoryLight);
        b.position.set(hbX + sx * (rW * 0.5 - barT * 0.5), rimY, hbZ);
        markTeam(b);
        body.add(b);
    }

    // Flush optical blue-grey ribbon windows on South & East elevations
    for (const wy of [0.54, 0.94]) {
        // South end ribbon window
        const sFrame = new THREE.Mesh(new THREE.BoxGeometry(hbW - 0.18, 0.18, 0.04), darkSteel);
        sFrame.position.set(hbX, wy, hbZ + hbD * 0.5 + 0.01);
        body.add(sFrame);
        const sGlass = new THREE.Mesh(new THREE.BoxGeometry(hbW - 0.24, 0.13, 0.05), winLampMat);
        sGlass.position.set(hbX, wy, hbZ + hbD * 0.5 + 0.014);
        body.add(sGlass);

        // East courtyard ribbon window
        const eFrame = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.18, hbD - 0.28), darkSteel);
        eFrame.position.set(hbX + hbW * 0.5 + 0.01, wy, hbZ);
        body.add(eFrame);
        const eGlass = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.13, hbD - 0.34), opticalGlass);
        eGlass.position.set(hbX + hbW * 0.5 + 0.014, wy, hbZ);
        body.add(eGlass);
    }
    // Roof stainless exhaust louvers & clean air intake housing
    const intake = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.22, 0.94), ivoryLight);
    intake.position.set(hbX, rimY + 0.09, hbZ - 0.34);
    body.add(intake);
    for (const lz of [-0.60, -0.34, -0.08]) {
        const louver = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.05, 0.12), stainless);
        louver.position.set(hbX, rimY + 0.12, hbZ + lz);
        body.add(louver);
    }
    const ventBox = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.22, 12), stainless);
    ventBox.position.set(hbX + 0.04, rimY + 0.09, hbZ + 0.56);
    body.add(ventBox);

    // --- 3. NE Yard: Two Glass-Clad Catalytic Fractionation Columns ---
    function addGlassColumn(cx, cz, r, h, trayOffset) {
        const g = new THREE.Group();
        g.position.set(cx, 0.08, cz);
        body.add(g);

        const base = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.08, r + 0.11, 0.16, 14), granite);
        base.position.y = 0.08;
        g.add(base);
        const collar = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.02, r + 0.04, 0.14, 14), stainless);
        collar.position.y = 0.23;
        g.add(collar);

        // Internal glowing GT09 blue bubble-cap trays (NEVER green!)
        const bodyH = h - 0.44;
        for (let i = 0; i < 5; i++) {
            const ty = 0.36 + (i / 4) * (bodyH - 0.18);
            const matIdx = (i + trayOffset) % trayMats.length;
            const tray = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.72, r * 0.72, 0.11, 14), trayMats[matIdx]);
            tray.position.y = ty;
            g.add(tray);
        }
        // Central catalyst stainless spindle
        const spindle = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, bodyH, 8), stainless);
        spindle.position.y = 0.30 + bodyH * 0.5;
        g.add(spindle);

        // Translucent armoured borosilicate glass outer shell
        const glass = new THREE.Mesh(new THREE.CylinderGeometry(r, r, bodyH, 16), glassCladMat);
        glass.position.y = 0.30 + bodyH * 0.5;
        g.add(glass);

        // Stainless & brass precision cage rings + 4 vertical tie-rods
        for (let i = 0; i < 5; i++) {
            const ry = 0.30 + (i / 4) * bodyH;
            const ring = new THREE.Mesh(new THREE.TorusGeometry(r + 0.015, 0.018, 6, 16), i % 2 === 0 ? stainless : brass);
            ring.rotation.x = Math.PI * 0.5;
            ring.position.y = ry;
            g.add(ring);
        }
        for (let i = 0; i < 4; i++) {
            const ang = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
            const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, bodyH + 0.06, 6), stainless);
            rod.position.set(Math.cos(ang) * (r + 0.025), 0.30 + bodyH * 0.5, Math.sin(ang) * (r + 0.025));
            g.add(rod);
        }

        // Tier-3 bare copper domed pressure cap & instrument stem
        const cap = new THREE.Mesh(
            new THREE.SphereGeometry(r + 0.01, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
            copperPipe
        );
        cap.scale.set(1, 0.7, 1);
        cap.position.y = 0.30 + bodyH;
        g.add(cap);
        const topValve = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.14, 8), brass);
        topValve.position.y = 0.30 + bodyH + r * 0.78;
        g.add(topValve);
    }

    // Two staggered heights safely inside headroom 2.6 -> border-alpha-cells=0
    addGlassColumn(0.36, -0.72, 0.23, 1.88, 0);
    addGlassColumn(0.98, -0.58, 0.19, 1.54, 2);

    // Copper vapour crossover pipe connecting the two glass columns
    const crossBridge = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.66, 8), copperPipe);
    crossBridge.rotation.z = Math.PI * 0.5;
    crossBridge.position.set(0.67, 1.38, -0.65);
    body.add(crossBridge);

    // --- 4. SE Yard: Two Horizontal Porcelain-Enamel Reagent Tanks ---
    function addReagentTank(tz, r, len) {
        const tx = 0.64;
        const g = new THREE.Group();
        g.position.set(tx, 0.08, tz);
        body.add(g);

        for (const sx of [-0.28, 0.28]) {
            const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.26, r * 1.45), granite);
            saddle.position.set(sx, 0.13, 0);
            g.add(saddle);
        }

        const drum = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 18), enamelWhite);
        drum.rotation.z = Math.PI * 0.5;
        drum.position.y = 0.24 + r;
        g.add(drum);

        // Rounded porcelain-enamel end caps
        for (const sx of [-1, 1]) {
            const end = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), enamelBlue);
            end.scale.set(0.45, 1.0, 1.0);
            end.position.set(sx * len * 0.5, 0.24 + r, 0);
            g.add(end);
        }

        // Hollow `markTeam` collar band around tank waist (geometric band, zero text)
        const teamBand = new THREE.Mesh(
            new THREE.CylinderGeometry(r + 0.012, r + 0.012, 0.14, 18, 1, true),
            enamelWhite
        );
        teamBand.rotation.z = Math.PI * 0.5;
        teamBand.position.y = 0.24 + r;
        markTeam(teamBand);
        g.add(teamBand);

        // Brass strap rings & top pressure valve
        for (const sx of [-0.28, 0.28]) {
            const strap = new THREE.Mesh(new THREE.TorusGeometry(r + 0.01, 0.014, 5, 18), brass);
            strap.rotation.y = Math.PI * 0.5;
            strap.position.set(sx, 0.24 + r, 0);
            g.add(strap);
        }
        const valve = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.12, 8), brass);
        valve.position.set(0, 0.24 + r * 2 + 0.04, 0);
        g.add(valve);

        // Small GT09 blue sight-glass indicator dot on front end
        const sight = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.04, 10), trayMats[0]);
        sight.rotation.z = Math.PI * 0.5;
        sight.position.set(len * 0.5 + 0.10, 0.24 + r, 0);
        g.add(sight);
    }

    addReagentTank(0.38, 0.23, 0.88);
    addReagentTank(0.92, 0.21, 0.82);

    // --- 5. Neat Parallel Colour-Coded Overhead Pipe Bridge ---
    const rackZ = -0.10;
    const rackY = 0.84;
    for (const rx of [-0.04, 0.44, 0.90]) {
        const legL = new THREE.Mesh(new THREE.BoxGeometry(0.04, rackY - 0.06, 0.04), stainless);
        legL.position.set(rx, 0.08 + (rackY - 0.06) * 0.5, rackZ - 0.18);
        body.add(legL);
        const legR = new THREE.Mesh(new THREE.BoxGeometry(0.04, rackY - 0.06, 0.04), stainless);
        legR.position.set(rx, 0.08 + (rackY - 0.06) * 0.5, rackZ + 0.18);
        body.add(legR);
        const xBeam = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 0.44), darkSteel);
        xBeam.position.set(rx, rackY, rackZ);
        body.add(xBeam);
    }
    const pipeDefs = [
        [-0.13, 0.032, copperPipe],
        [-0.04, 0.032, stainless],
        [0.05, 0.028, brass],
        [0.13, 0.032, enamelBlue]
    ];
    for (const [dz, pr, pmat] of pipeDefs) {
        const run = new THREE.Mesh(new THREE.CylinderGeometry(pr, pr, 1.38, 8), pmat);
        run.rotation.z = Math.PI * 0.5;
        run.position.set(0.42, rackY + 0.05, rackZ + dz);
        body.add(run);
    }
    // Vertical drop feeds down to glass columns and horizontal enamel tanks
    for (const [dx, dz, pmat, targetY] of [
        [0.36, -0.44, copperPipe, 0.56],
        [0.90, -0.34, stainless, 0.56],
        [0.44, 0.18, enamelBlue, 0.58],
        [0.82, 0.18, brass, 0.58]
    ]) {
        const drop = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, rackY - targetY + 0.18, 8), pmat);
        drop.position.set(dx, (rackY + targetY) * 0.5, dz);
        body.add(drop);
    }

    // --- Scaffold, Damage Scorches, Rubble ---
    const scaffold = makeIsoScaffold(THREE, materials, widthTiles, heightTiles, 1.92);
    zScaleGroup.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [hbX + 0.10, rimY + 0.04, hbZ + 0.16, 0.28, false],
        [0.64, 0.80, 0.38, 0.22, false],
        [hbX - 0.12, rimY + 0.04, hbZ - 0.42, 0.28, true],
        [0.64, 0.76, 0.92, 0.24, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = makeIsoRubble(THREE, materials, 2880);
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
                            for (let i = 0; i < trayMats.length; i++) {
                                trayMats[i].emissiveIntensity = 1.05 + Math.sin(phase + i * 0.8) * 0.28;
                            }
                            winLampMat.emissiveIntensity = 0.82;
                        } else if (mode === "active") {
                            // Travelling vertical GT09 blue catalytic pulse ascending trays
                            const head = (f / Math.max(1, total)) * trayMats.length;
                            for (let i = 0; i < trayMats.length; i++) {
                                const d = Math.abs(i - head);
                                const wrapD = Math.min(d, trayMats.length - d);
                                trayMats[i].emissiveIntensity = wrapD < 1.1 ? 3.2 - wrapD * 1.1 : 0.75;
                            }
                            winLampMat.emissiveIntensity = 1.35 + (f % 2) * 0.35;
                        } else {
                            const mult = mode === "unpowered" ? 0.0 : 0.16;
                            for (const tm of trayMats) tm.emissiveIntensity = mult;
                            winLampMat.emissiveIntensity = mult;
                        }
                    }
                },
                anim,
                frameIdx,
                totalFrames
            );
            if (anim === "build") {
                const t = totalFrames > 1 ? frameIdx / (totalFrames - 1) : 1;
                if (t < 0.86) {
                    for (const tm of trayMats) tm.emissiveIntensity = 0.0;
                    winLampMat.emissiveIntensity = 0.0;
                }
            }
        }
    };
}
