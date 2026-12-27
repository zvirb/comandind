/**
 * Faction A 1950s UNCC Oil Refinery (GA-W20, sprite id `a-1950-oil-refinery`, 3x3 tiles, headroom 2.8).
 * Real-world inspiration: Abadan and Suez refineries (1947-1956).
 * Built in isotropic tile units inside `zScaleGroup` (`scale.z = Z_DEPTH_SCALE`).
 * - Exact 3x3 poured-concrete containment pad with bund curb and oily service apron.
 * - NW yard: two riveted steel distillation columns (staggered heights) with flange bands,
 *   ring steel catwalks, vertical cage ladders, and overhead vapour goosenecks.
 * - Elevated steel H-frame pipe rack tying the columns to two round bolted steel storage tanks
 *   (East yard) and a warm red-brown brick pump-house (SW apron) with industrial windows and
 *   hollow UN pale-blue (#6FB1E4) parapet perimeter trim (`markTeam`).
 * - Rear-centre tubular/tripod flare stack: steady small pilot flame in `idle`, pulsing bright
 *   multi-frame warm orange/amber flare + pump-house steam puffs in `active`, dark in `unpowered`.
 * Zero digital screens, zero modern smooth composites, zero green crystal glow.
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

function createRefineryPadMaterial(THREE, seed = 2801) {
    const size = 512;
    const rng = mulberry32(seed);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = "#7D807B";
    ctx.fillRect(0, 0, size, size);

    // Concrete expansion slabs
    ctx.strokeStyle = "rgba(32, 34, 32, 0.34)";
    ctx.lineWidth = 3;
    for (let i = 0; i <= 4; i++) {
        const p = Math.round((i / 4) * size);
        ctx.beginPath();
        ctx.moveTo(p, 0);
        ctx.lineTo(p, size);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, p);
        ctx.lineTo(size, p);
        ctx.stroke();
    }

    // Gritty oil/concrete speckle
    for (let i = 0; i < 3200; i++) {
        const x = rng() * size;
        const y = rng() * size;
        ctx.fillStyle = rng() > 0.45 ? "rgba(44,44,40,0.16)" : "rgba(210,210,202,0.10)";
        ctx.fillRect(x, y, 2, 2);
    }

    // Subtle dark oil stains in tank & pump yard
    const stains = [
        [size * 0.28, size * 0.72, 58],
        [size * 0.68, size * 0.30, 50],
        [size * 0.32, size * 0.30, 44],
        [size * 0.74, size * 0.70, 38]
    ];
    for (const [cx, cy, r] of stains) {
        const g = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
        g.addColorStop(0, "rgba(28,26,22,0.34)");
        g.addColorStop(1, "rgba(28,26,22,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
    }

    // Hazard kerb strip near SW loading bay
    ctx.fillStyle = "#C89A2C";
    ctx.fillRect(40, size - 36, 152, 16);
    ctx.fillStyle = "#222428";
    for (let sx = 40; sx < 192; sx += 24) {
        ctx.fillRect(sx, size - 36, 11, 16);
    }

    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map, roughness: 0.90, metalness: 0.06 });
}

function makeIsoScaffold(THREE, materials, w, d, h) {
    const g = new THREE.Group();
    const steel = materials.createMetalMaterial("#9FA5AA", { seed: 2809, roughness: 0.44, metalness: 0.70 });
    const hw = w * 0.44;
    const hd = d * 0.44;
    for (const sx of [-hw, hw]) {
        for (const sz of [-hd, hd]) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, h, 0.06), steel);
            post.position.set(sx, h * 0.5, sz);
            g.add(post);
        }
    }
    const barX = new THREE.BoxGeometry(hw * 2, 0.05, 0.05);
    const barZ = new THREE.BoxGeometry(0.05, 0.05, hd * 2);
    for (const hy of [0.45, 1.05, h - 0.12]) {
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
    const brick = materials.createArmorMaterial("#724234", { seed, seamCount: 1, rivetDensity: 0.0, wear: 0.6 });
    const conc = materials.createArmorMaterial("#5D605C", { seed: seed + 1, seamCount: 1, rivetDensity: 0.0, wear: 0.6 });
    const steel = materials.createMetalMaterial("#464C48", { seed: seed + 2, roughness: 0.60, metalness: 0.68 });
    const chunks = [
        [-0.62, 0.15, 0.62, 0.88, 0.22, 0.58, 0.18, brick],
        [0.64, 0.14, -0.44, 0.72, 0.18, 0.64, -0.25, steel],
        [-0.42, 0.22, -0.48, 0.34, 0.26, 0.96, 0.42, steel],
        [0.48, 0.12, 0.56, 0.62, 0.16, 0.50, -0.35, conc],
        [0.05, 0.12, 0.02, 0.52, 0.14, 0.42, 0.14, conc]
    ];
    for (const [x, y, z, sx, sy, sz, ry, mat] of chunks) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
        m.position.set(x, y, z);
        m.rotation.set(0.06, ry, 0.05);
        g.add(m);
    }
    const fallenCol = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 1.38, 10), steel);
    fallenCol.rotation.z = Math.PI * 0.5;
    fallenCol.rotation.y = 0.48;
    fallenCol.position.set(-0.22, 0.22, -0.28);
    g.add(fallenCol);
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

    // Materials (1947-1956 Abadan/Suez industrial palette)
    const padMat = createRefineryPadMaterial(THREE, 2801);
    const concrete = materials.createArmorMaterial("#7A7D76", { seed: 2802, seamCount: 2, rivetDensity: 0.08, wear: 0.40 });
    const brickMain = materials.createArmorMaterial("#8C4B38", { seed: 2803, seamCount: 3, rivetDensity: 0.0, wear: 0.36 });
    const brickDark = materials.createArmorMaterial("#633426", { seed: 2804, seamCount: 2, rivetDensity: 0.0, wear: 0.42 });
    const steelLight = materials.createArmorMaterial("#929A9E", { seed: 2805, seamCount: 3, rivetDensity: 0.65, wear: 0.38 });
    const oliveTank = materials.createArmorMaterial("#626952", { seed: 2806, seamCount: 3, rivetDensity: 0.58, wear: 0.44 });
    const darkSteel = materials.createMetalMaterial("#2E3438", { seed: 2807, roughness: 0.52, metalness: 0.72 });
    const pipeGrey = materials.createMetalMaterial("#6F777B", { seed: 2808, roughness: 0.40, metalness: 0.76 });
    const slateRoof = materials.createArmorMaterial("#454B4F", { seed: 2810, seamCount: 2, rivetDensity: 0.14, wear: 0.42 });
    const unBlue = materials.createArmorMaterial("#6FB1E4", { seed: 2811, seamCount: 1, rivetDensity: 0.05, wear: 0.16 });
    const rustAccent = materials.createMetalMaterial("#744732", { seed: 2812, roughness: 0.76, metalness: 0.42 });

    const winGlowMat = new THREE.MeshStandardMaterial({
        color: "#FFECC0",
        emissive: "#FFB84A",
        emissiveIntensity: 1.15,
        roughness: 0.25,
        metalness: 0.10
    });
    const flareOuterMat = new THREE.MeshStandardMaterial({
        color: "#FF8424",
        emissive: "#FF5A08",
        emissiveIntensity: 2.2,
        roughness: 0.4,
        metalness: 0.0,
        transparent: true,
        opacity: 0.90
    });
    const flareCoreMat = new THREE.MeshStandardMaterial({
        color: "#FFE89A",
        emissive: "#FFCC38",
        emissiveIntensity: 2.8,
        roughness: 0.2,
        metalness: 0.0
    });
    const steamMat = new THREE.MeshStandardMaterial({
        color: "#E4E6E2",
        roughness: 0.95,
        metalness: 0.0,
        transparent: true,
        opacity: 0.52
    });

    // Plain array matching applyStandardBuildingState contract
    const emissiveMats = [winGlowMat, flareOuterMat, flareCoreMat];
    const baseEmissiveIntensities = [1.15, 2.2, 2.8];

    // Helper for angled struts/pipes using quaternion.setFromUnitVectors (no lookAt inside zScaleGroup)
    function addStrut(parent, a, b, r, mat, segs = 6) {
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        const dz = b[2] - a[2];
        const len = Math.hypot(dx, dy, dz);
        const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, segs), mat);
        m.position.set((a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, (a[2] + b[2]) * 0.5);
        m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx, dy, dz).normalize());
        parent.add(m);
        return m;
    }

    // --- 1. Exact 3x3 Concrete Containment Pad & Low Bund Curb ---
    const padW = widthTiles * 0.96;
    const padD = heightTiles * 0.96;
    const pad = new THREE.Mesh(new THREE.BoxGeometry(padW, 0.08, padD), padMat);
    pad.position.set(0, 0.04, 0);
    pad.receiveShadow = true;
    zScaleGroup.add(pad);

    const body = new THREE.Group();
    zScaleGroup.add(body);

    // Low concrete containment bund around the East tank farm
    const bundThick = 0.09;
    const bundH = 0.14;
    const bundEast = new THREE.Mesh(new THREE.BoxGeometry(bundThick, bundH, 2.38), concrete);
    bundEast.position.set(1.36, 0.12, 0.06);
    body.add(bundEast);
    const bundNorth = new THREE.Mesh(new THREE.BoxGeometry(1.16, bundH, bundThick), concrete);
    bundNorth.position.set(0.82, 0.12, -1.12);
    body.add(bundNorth);
    const bundSouth = new THREE.Mesh(new THREE.BoxGeometry(1.16, bundH, bundThick), concrete);
    bundSouth.position.set(0.82, 0.12, 1.24);
    body.add(bundSouth);

    // --- 2. Two Tall Riveted Steel Distillation Columns (NW Yard) ---
    function addDistillationColumn(cx, cz, radius, height, hasTeamBand) {
        const g = new THREE.Group();
        g.position.set(cx, 0.08, cz);
        body.add(g);

        // Octagonal concrete foundation plinth + steel skirt
        const plinth = new THREE.Mesh(new THREE.CylinderGeometry(radius + 0.12, radius + 0.16, 0.16, 12), concrete);
        plinth.position.y = 0.08;
        g.add(plinth);
        const skirt = new THREE.Mesh(new THREE.CylinderGeometry(radius + 0.03, radius + 0.07, 0.22, 14), darkSteel);
        skirt.position.y = 0.27;
        g.add(skirt);

        // Riveted cylindrical vessel shell
        const shellH = height - 0.36;
        const shell = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, shellH, 16), steelLight);
        shell.position.y = 0.36 + shellH * 0.5;
        g.add(shell);

        // Domed top head
        const dome = new THREE.Mesh(
            new THREE.SphereGeometry(radius, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
            steelLight
        );
        dome.scale.set(1, 0.65, 1);
        dome.position.y = 0.36 + shellH;
        g.add(dome);

        // Riveted horizontal flange rings
        const ringCount = Math.floor(shellH / 0.38);
        for (let i = 1; i <= ringCount; i++) {
            const ry = 0.36 + i * 0.38;
            const flange = new THREE.Mesh(new THREE.TorusGeometry(radius + 0.025, 0.022, 6, 16), darkSteel);
            flange.rotation.x = Math.PI * 0.5;
            flange.position.y = ry;
            g.add(flange);
        }

        // Open-ended UN blue collar band on taller column (no solid cap!)
        if (hasTeamBand) {
            const band = new THREE.Mesh(
                new THREE.CylinderGeometry(radius + 0.022, radius + 0.022, 0.14, 16, 1, true),
                unBlue
            );
            band.position.y = height - 0.28;
            markTeam(band);
            g.add(band);
        }

        // Ring steel catwalks + handrails at mid & upper levels
        for (const catFrac of [0.46, 0.80]) {
            const cy = 0.36 + shellH * catFrac;
            const walk = new THREE.Mesh(new THREE.TorusGeometry(radius + 0.12, 0.032, 6, 16), darkSteel);
            walk.rotation.x = Math.PI * 0.5;
            walk.scale.set(1, 1, 0.55);
            walk.position.y = cy;
            g.add(walk);
            const rail = new THREE.Mesh(new THREE.TorusGeometry(radius + 0.145, 0.012, 4, 16), pipeGrey);
            rail.rotation.x = Math.PI * 0.5;
            rail.position.y = cy + 0.13;
            g.add(rail);
        }

        // Vertical steel ladder & safety cage bands on front-left flank
        const ladX = -radius - 0.09;
        for (const lz of [-0.045, 0.045]) {
            const stile = new THREE.Mesh(new THREE.BoxGeometry(0.022, height - 0.30, 0.022), darkSteel);
            stile.position.set(ladX, 0.18 + (height - 0.30) * 0.5, lz);
            g.add(stile);
        }
        for (let hy = 0.42; hy < height - 0.22; hy += 0.28) {
            const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.010, 4, 8, Math.PI), darkSteel);
            hoop.rotation.x = Math.PI * 0.5;
            hoop.rotation.z = Math.PI * 0.5;
            hoop.position.set(ladX - 0.02, hy, 0);
            g.add(hoop);
        }

        // Overhead vapour gooseneck descending on East side toward pipe rack
        const topY = height + radius * 0.60;
        const neckUp = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.24, 8), pipeGrey);
        neckUp.position.set(0, topY + 0.06, 0);
        g.add(neckUp);
        const neckH = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, radius + 0.26, 8), pipeGrey);
        neckH.rotation.z = Math.PI * 0.5;
        neckH.position.set((radius + 0.26) * 0.5, topY + 0.16, 0);
        g.add(neckH);
        const neckDown = new THREE.Mesh(new THREE.CylinderGeometry(0.040, 0.040, height - 0.45, 8), pipeGrey);
        neckDown.position.set(radius + 0.26, 0.58 + (height - 0.45) * 0.5, 0);
        g.add(neckDown);
    }

    // Two staggered riveted distillation columns (max gooseneck ~2.30, well inside headroom 2.8)
    addDistillationColumn(-0.88, -0.58, 0.24, 1.92, true);
    addDistillationColumn(-0.24, -0.66, 0.20, 1.56, false);

    // Horizontal heat-exchanger / condenser drum beside columns
    const condDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.72, 12), rustAccent);
    condDrum.rotation.z = Math.PI * 0.5;
    condDrum.position.set(-0.62, 0.40, -0.06);
    body.add(condDrum);
    for (const sx of [-0.84, -0.40]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.30, 0.22), concrete);
        leg.position.set(sx, 0.20, -0.06);
        body.add(leg);
    }

    // --- 3. Elevated Steel H-Frame Pipe Rack ---
    const rackZ = -0.06;
    const rackY = 0.62;
    for (const rx of [-0.14, 0.28, 0.68]) {
        for (const dz of [-0.16, 0.16]) {
            const col = new THREE.Mesh(new THREE.BoxGeometry(0.05, rackY - 0.06, 0.05), darkSteel);
            col.position.set(rx, 0.08 + (rackY - 0.06) * 0.5, rackZ + dz);
            body.add(col);
        }
        const beam = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.42), darkSteel);
        beam.position.set(rx, rackY, rackZ);
        body.add(beam);
    }
    const pipeOffsets = [
        [-0.12, 0.036, pipeGrey],
        [-0.04, 0.030, oliveTank],
        [0.05, 0.036, steelLight],
        [0.13, 0.028, rustAccent]
    ];
    for (const [dz, pr, pmat] of pipeOffsets) {
        const run = new THREE.Mesh(new THREE.CylinderGeometry(pr, pr, 1.56, 8), pmat);
        run.rotation.z = Math.PI * 0.5;
        run.position.set(0.18, rackY + 0.06, rackZ + dz);
        body.add(run);
    }
    // Feeder drops down to pump-house & south storage tank
    addStrut(body, [-0.10, rackY + 0.06, rackZ + 0.10], [-0.42, 0.50, 0.34], 0.034, pipeGrey, 8);
    addStrut(body, [0.56, rackY + 0.06, rackZ + 0.10], [0.76, 0.34, 0.24], 0.034, steelLight, 8);
    addStrut(body, [0.68, rackY + 0.06, rackZ - 0.08], [0.76, 0.42, -0.32], 0.034, oliveTank, 8);

    // --- 4. Two Round Bolted Steel Storage Tanks (East Yard) ---
    function addStorageTank(tx, tz, r, h, mat) {
        const g = new THREE.Group();
        g.position.set(tx, 0.08, tz);
        body.add(g);

        const padRing = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.04, r + 0.06, 0.06, 18), concrete);
        padRing.position.y = 0.03;
        g.add(padRing);

        const wall = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 20), mat);
        wall.position.y = 0.06 + h * 0.5;
        g.add(wall);

        // Shallow bolted conical roof (NOT team-filled!)
        const roof = new THREE.Mesh(new THREE.ConeGeometry(r + 0.015, 0.14, 20), steelLight);
        roof.position.y = 0.06 + h + 0.07;
        g.add(roof);

        // Roof pressure vent stack
        const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.12, 8), darkSteel);
        vent.position.set(0, 0.06 + h + 0.14, 0);
        g.add(vent);

        // Crisp hollow upper team-colour band (open-ended cylinder!)
        const band = new THREE.Mesh(
            new THREE.CylinderGeometry(r + 0.012, r + 0.012, 0.10, 20, 1, true),
            unBlue
        );
        band.position.y = 0.06 + h - 0.10;
        markTeam(band);
        g.add(band);

        // Bolted horizontal seam bands
        const seam = new THREE.Mesh(new THREE.TorusGeometry(r + 0.008, 0.012, 4, 20), darkSteel);
        seam.rotation.x = Math.PI * 0.5;
        seam.position.y = 0.06 + h * 0.45;
        g.add(seam);

        // Short side access ladder
        const lStile = new THREE.Mesh(new THREE.BoxGeometry(0.025, h + 0.06, 0.08), darkSteel);
        lStile.position.set(r + 0.04, 0.06 + h * 0.5, 0);
        g.add(lStile);
    }

    addStorageTank(0.76, -0.58, 0.44, 0.64, oliveTank);
    addStorageTank(0.80, 0.62, 0.40, 0.54, steelLight);

    // --- 5. Warm Red-Brown Brick Pump-House (SW Apron) ---
    const phX = -0.58;
    const phZ = 0.72;
    const phW = 1.24;
    const phH = 0.68;
    const phD = 0.82;

    const phBase = new THREE.Mesh(new THREE.BoxGeometry(phW + 0.06, 0.10, phD + 0.06), concrete);
    phBase.position.set(phX, 0.13, phZ);
    body.add(phBase);

    const phWall = new THREE.Mesh(new THREE.BoxGeometry(phW, phH, phD), brickMain);
    phWall.position.set(phX, 0.18 + phH * 0.5, phZ);
    body.add(phWall);

    // Pilaster piers at corners
    for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
            const pier = new THREE.Mesh(new THREE.BoxGeometry(0.10, phH + 0.04, 0.10), brickDark);
            pier.position.set(phX + sx * (phW * 0.5 - 0.03), 0.20 + phH * 0.5, phZ + sz * (phD * 0.5 - 0.03));
            body.add(pier);
        }
    }

    // Flat tar-slate roof slab (neutral, NOT team-filled!)
    const phRoof = new THREE.Mesh(new THREE.BoxGeometry(phW + 0.06, 0.08, phD + 0.06), slateRoof);
    phRoof.position.set(phX, 0.18 + phH + 0.04, phZ);
    body.add(phRoof);

    // Hollow UN pale-blue parapet perimeter trim (4 thin bars, NO solid roof fill)
    const rimY = 0.18 + phH + 0.10;
    const rimW = phW + 0.08;
    const rimD = phD + 0.08;
    const barThick = 0.065;
    const rimH = 0.085;
    for (const sz of [-1, 1]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(rimW, rimH, barThick), unBlue);
        bar.position.set(phX, rimY, phZ + sz * (rimD * 0.5 - barThick * 0.5));
        markTeam(bar);
        body.add(bar);
    }
    for (const sx of [-1, 1]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(barThick, rimH, rimD - barThick * 2), unBlue);
        bar.position.set(phX + sx * (rimW * 0.5 - barThick * 0.5), rimY, phZ);
        markTeam(bar);
        body.add(bar);
    }

    // Steel service bay door + industrial multi-pane windows (south & east walls)
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.44, 0.04), darkSteel);
    door.position.set(phX - 0.30, 0.40, phZ + phD * 0.5 + 0.01);
    body.add(door);

    for (const wx of [0.06, 0.34]) {
        const frame = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.24, 0.05), darkSteel);
        frame.position.set(phX + wx, 0.56, phZ + phD * 0.5 + 0.01);
        body.add(frame);
        const pane = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.18, 0.06), winGlowMat);
        pane.position.set(phX + wx, 0.56, phZ + phD * 0.5 + 0.012);
        body.add(pane);
    }
    // East wall industrial window
    const eFrame = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.24, 0.34), darkSteel);
    eFrame.position.set(phX + phW * 0.5 + 0.01, 0.56, phZ);
    body.add(eFrame);
    const ePane = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.18, 0.28), winGlowMat);
    ePane.position.set(phX + phW * 0.5 + 0.012, 0.56, phZ);
    body.add(ePane);

    // Roof vent cowls + steam exhaust stack with animated puff cluster
    for (const vx of [-0.28, 0.14]) {
        const cowl = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.18, 8), darkSteel);
        cowl.position.set(phX + vx, rimY + 0.10, phZ - 0.14);
        body.add(cowl);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.07, 8), pipeGrey);
        cap.position.set(phX + vx, rimY + 0.22, phZ - 0.14);
        body.add(cap);
    }
    const steamPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.36, 8), darkSteel);
    steamPipe.position.set(phX + 0.42, rimY + 0.16, phZ - 0.16);
    body.add(steamPipe);

    const steamPuffs = [];
    for (let i = 0; i < 3; i++) {
        const p = new THREE.Mesh(new THREE.SphereGeometry(0.07 + i * 0.025, 7, 6), steamMat);
        p.position.set(phX + 0.42, rimY + 0.38 + i * 0.14, phZ - 0.16);
        p.visible = false;
        body.add(p);
        steamPuffs.push(p);
    }

    // --- 6. Tall Tubular/Tripod Steel Flare Stack (Rear Centre) ---
    const fx = 0.12;
    const fz = -0.96;
    const flareH = 2.02; // flame reaches ~2.42, safely inside headroom 2.8 -> border-alpha-cells=0
    const flareBase = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.12, 10), concrete);
    flareBase.position.set(fx, 0.14, fz);
    body.add(flareBase);

    const flareTube = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.068, flareH - 0.12, 10), darkSteel);
    flareTube.position.set(fx, 0.18 + (flareH - 0.12) * 0.5, fz);
    body.add(flareTube);

    // 3 diagonal steel tripod bracing struts (quaternion.setFromUnitVectors)
    for (let i = 0; i < 3; i++) {
        const ang = (i / 3) * Math.PI * 2 + 0.4;
        addStrut(
            body,
            [fx + Math.cos(ang) * 0.24, 0.10, fz + Math.sin(ang) * 0.24],
            [fx + Math.cos(ang) * 0.055, 1.05, fz + Math.sin(ang) * 0.055],
            0.018,
            pipeGrey,
            6
        );
    }
    const flareTip = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.052, 0.16, 10), rustAccent);
    flareTip.position.set(fx, flareH + 0.04, fz);
    body.add(flareTip);

    // Multi-layer orange/amber flare flame
    const flameGroup = new THREE.Group();
    flameGroup.position.set(fx, flareH + 0.12, fz);
    body.add(flameGroup);
    const fOuter = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.42, 8), flareOuterMat);
    fOuter.position.y = 0.19;
    flameGroup.add(fOuter);
    const fCore = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.24, 7), flareCoreMat);
    fCore.position.y = 0.12;
    flameGroup.add(fCore);

    // --- Scaffold, Damage Scorches, Rubble ---
    const scaffold = makeIsoScaffold(THREE, materials, widthTiles, heightTiles, 2.04);
    zScaleGroup.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [phX - 0.14, rimY + 0.04, phZ + 0.04, 0.26, false],
        [0.68, 0.80, -0.50, 0.22, false],
        [0.72, 0.69, 0.56, 0.24, true],
        [-0.58, 0.14, 0.08, 0.28, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = makeIsoRubble(THREE, materials, 2820);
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
                            flameGroup.visible = true;
                            flameGroup.scale.set(0.45, 0.46 + Math.sin(phase) * 0.06, 0.45);
                            flameGroup.rotation.z = Math.sin(phase) * 0.06;
                            for (const p of steamPuffs) p.visible = false;
                        } else if (mode === "active") {
                            flameGroup.visible = true;
                            const sy = 0.88 + Math.abs(Math.sin(phase * 1.5)) * 0.34;
                            const sx = 0.88 + Math.cos(phase * 2.0) * 0.14;
                            flameGroup.scale.set(sx, sy, sx);
                            flameGroup.rotation.z = Math.sin(phase * 2.0) * 0.16;
                            flareOuterMat.emissiveIntensity = 2.4 + (f % 2) * 0.9;
                            flareCoreMat.emissiveIntensity = 3.0 + (f % 2) * 0.8;
                            for (let i = 0; i < steamPuffs.length; i++) {
                                const p = steamPuffs[i];
                                const t = ((f / Math.max(1, total)) + i / steamPuffs.length) % 1;
                                p.visible = true;
                                p.position.set(
                                    phX + 0.42 + t * 0.18,
                                    rimY + 0.36 + t * 0.46,
                                    phZ - 0.16
                                );
                                p.scale.setScalar(0.65 + t * 0.85);
                            }
                        } else if (mode === "critical") {
                            flameGroup.visible = false;
                            for (const p of steamPuffs) p.visible = false;
                        } else {
                            // unpowered
                            flameGroup.visible = false;
                            winGlowMat.emissiveIntensity = 0.0;
                            for (const p of steamPuffs) p.visible = false;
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
                    flameGroup.visible = false;
                    for (const p of steamPuffs) p.visible = false;
                }
            }
        }
    };
}
