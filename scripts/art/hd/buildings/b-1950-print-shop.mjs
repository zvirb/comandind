/**
 * Faction B 1950s NALF Hidden Print Shop (GB-W24, sprite id `b-1950-print-shop`, 2x2 tiles).
 * Real-world inspiration: underground resistance printing presses of the 1940s and 1950s
 * disguised as a courtyard laundry.
 * Built in true isotropic tile units inside `zScaleGroup` (`scale.z = Z_DEPTH_SCALE`).
 * Layout (distinct vs UNCC corrugated Quonset hut civil affairs office):
 * - Sandy desert courtyard pad on `zScaleGroup` (visible in `build f0` & `destroyed`).
 * - Low rough mud-brick & timber lean-to workshop on the east flank under a patched
 *   perforated camo net overhang, with a wide open doorway revealing a warmly lit
 *   cast-iron hand printing press (lever & flywheel animate in `active`).
 * - West & south courtyard strung with timber laundry poles and sagging hemp clotheslines
 *   hung with white bedsheets and wet printed posters (targeted crimson `markTeam` header
 *   bars; sway gently in `idle`/`active`).
 * - Paste bucket, ink drum, wooden stool, and bundled leaflet stacks near the door.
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

function createSandPadMaterial(THREE, seed = 1841) {
    const size = 256;
    const rng = mulberry32(seed);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#9D845D";
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 36; i++) {
        ctx.fillStyle = rng() > 0.5 ? "rgba(184,158,116,0.22)" : "rgba(104,84,54,0.22)";
        ctx.beginPath();
        ctx.ellipse(rng() * size, rng() * size, 16 + rng() * 34, 10 + rng() * 22, rng() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
    }
    for (let i = 0; i < 1600; i++) {
        const d = (rng() - 0.5) * 44;
        const r = Math.max(0, Math.min(255, Math.round(157 + d)));
        const g = Math.max(0, Math.min(255, Math.round(132 + d)));
        const b = Math.max(0, Math.min(255, Math.round(93 + d)));
        ctx.fillStyle = `rgba(${r},${g},${b},0.34)`;
        ctx.fillRect(rng() * size, rng() * size, 2, 2);
    }
    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map, roughness: 0.96, metalness: 0.02 });
}

function createCamoNetMaterial(THREE, seed = 1842) {
    const size = 128;
    const rng = mulberry32(seed);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, size, size);
    const colors = ["#9C8A62", "#7E724C", "#665E40", "#B29E72"];
    for (let y = 0; y < size; y += 8) {
        for (let x = 0; x < size; x += 8) {
            if (rng() > 0.34) {
                ctx.fillStyle = colors[Math.floor(rng() * colors.length)];
                ctx.fillRect(x, y, 7, 7);
            }
        }
    }
    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({
        map,
        alphaTest: 0.45,
        side: THREE.DoubleSide,
        roughness: 0.94,
        metalness: 0.02
    });
}

function makeIsoScaffold(THREE, materials, w, d, h) {
    const g = new THREE.Group();
    const timber = materials.createArmorMaterial("#8F6E42", { seed: 1848, seamCount: 2, rivetDensity: 0.0 });
    const hw = w * 0.44;
    const hd = d * 0.44;
    for (const sx of [-hw, hw]) {
        for (const sz of [-hd, hd]) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.058, h, 0.058), timber);
            post.position.set(sx, h / 2, sz);
            g.add(post);
        }
    }
    const barZ = new THREE.BoxGeometry(0.045, 0.045, hd * 2);
    const barX = new THREE.BoxGeometry(hw * 2, 0.045, 0.045);
    for (const hy of [0.26, h - 0.08]) {
        for (const sx of [-hw, hw]) {
            const b = new THREE.Mesh(barZ, timber);
            b.position.set(sx, hy, 0);
            g.add(b);
        }
        for (const sz of [-hd, hd]) {
            const b = new THREE.Mesh(barX, timber);
            b.position.set(0, hy, sz);
            g.add(b);
        }
    }
    return g;
}

function makeIsoRubble(THREE, materials, seed) {
    const g = new THREE.Group();
    const mud = materials.createArmorMaterial("#6E583D", { seed, seamCount: 1, rivetDensity: 0.0 });
    const iron = materials.createMetalMaterial("#2E2C29", { seed: seed + 1, roughness: 0.72, metalness: 0.48 });
    const sheet = new THREE.MeshStandardMaterial({ color: "#C8C1B2", roughness: 0.94, metalness: 0.0 });
    const chunks = [
        [0.34, 0.13, -0.26, 0.72, 0.20, 0.64, -0.18, mud],
        [0.18, 0.11, -0.02, 0.34, 0.16, 0.32, 0.30, iron],
        [-0.36, 0.09, 0.18, 0.48, 0.05, 0.34, 0.24, sheet],
        [-0.24, 0.09, -0.34, 0.44, 0.10, 0.28, -0.28, mud]
    ];
    for (const [x, y, z, sx, sy, sz, ry, mat] of chunks) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
        m.position.set(x, y, z);
        m.rotation.y = ry;
        g.add(m);
    }
    const stain = new THREE.Mesh(
        new THREE.CylinderGeometry(0.46, 0.54, 0.03, 10),
        new THREE.MeshStandardMaterial({ color: "#1A1816", roughness: 1.0, metalness: 0 })
    );
    stain.position.set(0.06, 0.09, -0.04);
    g.add(stain);
    return g;
}

export function buildBuilding(THREE, materials, { widthTiles = 2, heightTiles = 2, palette }) {
    const pal = palette || materials.PALETTES.nod;
    const { markTeam } = materials;

    const sandMat = createSandPadMaterial(THREE, 1841);
    const camoMat = createCamoNetMaterial(THREE, 1842);
    const mudBrick = materials.createArmorMaterial("#A88D63", { seed: 1843, seamCount: 3, rivetDensity: 0.0 });
    const mudDark = materials.createArmorMaterial("#7D6644", { seed: 1844, seamCount: 2, rivetDensity: 0.0 });
    const tinRoof = materials.createMetalMaterial("#7A6854", { seed: 1845, roughness: 0.72, metalness: 0.38 });
    const timber = materials.createArmorMaterial("#6E4F32", { seed: 1846, seamCount: 2, rivetDensity: 0.05 });
    const castIron = materials.createMetalMaterial("#2B2C2E", { seed: 1847, roughness: 0.56, metalness: 0.70 });
    const ropeMat = materials.createArmorMaterial("#C0A777", { seed: 1849, seamCount: 0, rivetDensity: 0.0 });
    const linenWhite = new THREE.MeshStandardMaterial({ color: "#ECE6D8", roughness: 0.94, metalness: 0.0, side: THREE.DoubleSide });
    const posterCream = new THREE.MeshStandardMaterial({ color: "#F2E2B8", roughness: 0.90, metalness: 0.0, side: THREE.DoubleSide });
    const crimson = materials.createArmorMaterial(pal.crimsonPrimary || "#B83B2A", { seed: 1850, seamCount: 1, rivetDensity: 0.05 });
    const bucketTin = materials.createMetalMaterial("#929699", { seed: 1851, roughness: 0.48, metalness: 0.60 });

    const lampGlow = materials.createEmissiveMaterial("#FFB84C", 1.45);
    const doorWarm = materials.createEmissiveMaterial("#F5C470", 1.15);
    const emissiveMats = [lampGlow, doorWarm];
    const baseEmissiveIntensities = [1.45, 1.15];

    const root = new THREE.Group();
    const zScaleGroup = new THREE.Group();
    zScaleGroup.scale.set(1, 1, Z_DEPTH_SCALE);
    root.add(zScaleGroup);

    // Sandy courtyard pad on zScaleGroup (visible in build f0 & destroyed)
    const pad = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.08, 1.86), sandMat);
    pad.position.set(0, 0.04, 0);
    zScaleGroup.add(pad);

    const body = new THREE.Group();
    zScaleGroup.add(body);

    // --- East-Flank Mud-Brick & Timber Lean-To Workshop ---
    const shX = 0.34;
    const shZ = -0.26;
    const shW = 0.88;
    const shD = 1.06;

    // Back wall, east wall, and low south wall (west & front-south left wide open to reveal hand press!)
    const wallE = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.56, shD), mudBrick);
    wallE.position.set(shX + shW * 0.5 - 0.07, 0.36, shZ);
    body.add(wallE);
    const wallN = new THREE.Mesh(new THREE.BoxGeometry(shW, 0.64, 0.14), mudBrick);
    wallN.position.set(shX, 0.40, shZ - shD * 0.5 + 0.07);
    body.add(wallN);
    const wallSStub = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.48, 0.12), mudDark);
    wallSStub.position.set(shX + shW * 0.5 - 0.22, 0.32, shZ + shD * 0.5 - 0.06);
    body.add(wallSStub);
    // Corner support timber post at SW open doorway corner
    const doorPost = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.60, 0.08), timber);
    doorPost.position.set(shX - shW * 0.5 + 0.04, 0.38, shZ + shD * 0.5 - 0.04);
    body.add(doorPost);

    // Dark recessed interior floor + warm oil-lamp glow patch
    const floorMat = new THREE.Mesh(new THREE.BoxGeometry(shW - 0.10, 0.03, shD - 0.10), mudDark);
    floorMat.position.set(shX, 0.095, shZ);
    body.add(floorMat);
    const backGlow = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.22, 0.04), doorWarm);
    backGlow.position.set(shX - 0.06, 0.36, shZ - shD * 0.5 + 0.16);
    body.add(backGlow);

    // Visible Cast-Iron Hand Printing Press Inside Open Doorway!
    const pressGroup = new THREE.Group();
    pressGroup.position.set(shX - 0.06, 0.11, shZ + 0.08);
    body.add(pressGroup);
    const pressBed = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.44), castIron);
    pressBed.position.set(0, 0.09, 0);
    pressGroup.add(pressBed);
    const paperStack = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, 0.30), posterCream);
    paperStack.position.set(0, 0.21, 0);
    pressGroup.add(paperStack);
    const pressArch = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.28, 0.08), castIron);
    pressArch.position.set(0, 0.32, -0.10);
    pressGroup.add(pressArch);
    // Animated iron flywheel & hand pull lever
    const flywheel = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.025, 6, 12), castIron);
    flywheel.rotation.y = Math.PI * 0.5;
    flywheel.position.set(-0.24, 0.26, 0.02);
    pressGroup.add(flywheel);
    const leverPivot = new THREE.Group();
    leverPivot.position.set(0.0, 0.40, 0.08);
    pressGroup.add(leverPivot);
    const leverBar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.34, 6), castIron);
    leverBar.position.set(0, 0.16, 0);
    leverBar.rotation.x = 0.45;
    leverPivot.add(leverBar);

    // Oil lamp hanging over the open press doorway
    const lamp = new THREE.Mesh(new THREE.OctahedronGeometry(0.048, 0), lampGlow);
    lamp.position.set(shX - 0.32, 0.54, shZ + 0.36);
    body.add(lamp);

    // Slanted mono-pitch lean-to corrugated roof sloping down to the east
    const roofGrp = new THREE.Group();
    roofGrp.position.set(shX, 0.72, shZ);
    roofGrp.rotation.z = -0.18;
    body.add(roofGrp);
    const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(shW + 0.18, 0.055, shD + 0.18), tinRoof);
    roofGrp.add(roofSlab);
    // Targeted crimson fascia strip along the high west eave edge (never whole roof!)
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.085, shD + 0.18), crimson);
    fascia.position.set(-(shW * 0.5 + 0.08), 0.01, 0);
    markTeam(fascia);
    roofGrp.add(fascia);

    // Patched perforated desert camo netting draped over the open doorway side (leaves rusted roof & fascia legible)
    const netMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.78), camoMat);
    netMesh.position.set(shX - 0.24, 0.84, shZ + 0.14);
    netMesh.rotation.x = -Math.PI * 0.5 + 0.10;
    netMesh.rotation.z = 0.06;
    body.add(netMesh);
    for (const [px, pz] of [[-0.36, 0.32], [-0.42, -0.58]]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.78, 6), timber);
        pole.position.set(px, 0.47, pz);
        pole.rotation.z = 0.06;
        body.add(pole);
    }

    // --- Disguised Laundry Yard: Timber Poles + White Sheets & Wet Printed Posters ---
    const lines = [
        { a: [-0.74, -0.66], b: [-0.36, 0.32], y: 0.74 },
        { a: [-0.72, 0.44], b: [0.58, 0.62], y: 0.68 }
    ];
    for (const [px, pz] of [[-0.74, -0.66], [-0.72, 0.44], [0.58, 0.62]]) {
        const lp = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.032, 0.86, 6), timber);
        lp.position.set(px, 0.50, pz);
        lp.rotation.z = px < 0 ? -0.04 : 0.05;
        body.add(lp);
    }

    const swayingItems = [];
    for (let li = 0; li < lines.length; li++) {
        const { a, b, y } = lines[li];
        const dx = b[0] - a[0];
        const dz = b[1] - a[1];
        const len = Math.hypot(dx, dz);
        const angle = Math.atan2(dx, dz);
        const ropeGeo = new THREE.CylinderGeometry(0.011, 0.011, len, 5);
        ropeGeo.rotateX(Math.PI * 0.5);
        const lineRope = new THREE.Mesh(ropeGeo, ropeMat);
        lineRope.position.set((a[0] + b[0]) * 0.5, y, (a[1] + b[1]) * 0.5);
        lineRope.rotation.y = angle;
        body.add(lineRope);

        const count = li === 0 ? 4 : 5;
        for (let k = 0; k < count; k++) {
            const t = (k + 0.5) / count;
            const hx = a[0] + dx * t;
            const hz = a[1] + dz * t;
            const isPoster = (k + li) % 2 === 1;
            const pw = isPoster ? 0.16 : 0.22;
            const ph = isPoster ? 0.22 : 0.30;

            const hanger = new THREE.Group();
            hanger.position.set(hx, y, hz);
            hanger.rotation.y = angle;
            body.add(hanger);

            const sheet = new THREE.Mesh(
                new THREE.BoxGeometry(0.018, ph, pw),
                isPoster ? posterCream : linenWhite
            );
            sheet.position.set(0, -ph * 0.5, 0);
            hanger.add(sheet);

            if (isPoster) {
                // Bold crimson team-marked poster header bar (targeted team mark!)
                const hdr = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.06, pw - 0.02), crimson);
                hdr.position.set(0, -0.05, 0);
                markTeam(hdr);
                hanger.add(hdr);
            }
            swayingItems.push(hanger);
        }
    }

    // Paste bucket, wooden stool & bundled leaflet stacks in the courtyard
    const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.06, 0.14, 9), bucketTin);
    bucket.position.set(-0.22, 0.15, 0.18);
    body.add(bucket);
    for (const [bx, bz, bh, ry] of [
        [0.06, 0.42, 0.12, 0.12],
        [0.24, 0.44, 0.09, -0.22],
        [-0.50, 0.66, 0.10, 0.18]
    ]) {
        const bundle = new THREE.Mesh(new THREE.BoxGeometry(0.18, bh, 0.14), posterCream);
        bundle.position.set(bx, 0.08 + bh * 0.5, bz);
        bundle.rotation.y = ry;
        body.add(bundle);
    }

    const scaffold = makeIsoScaffold(THREE, materials, widthTiles, heightTiles, 1.08);
    zScaleGroup.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [shX + 0.12, 0.76, shZ + 0.06, 0.22, false],
        [-0.18, 0.12, 0.26, 0.24, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = makeIsoRubble(THREE, materials, 1859);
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
                            for (let i = 0; i < swayingItems.length; i++) {
                                swayingItems[i].rotation.z = Math.sin(phase + i * 0.9) * 0.08;
                            }
                            leverPivot.rotation.x = 0.0;
                            lampGlow.emissiveIntensity = 1.3 + Math.sin(phase) * 0.18;
                        } else if (mode === "active") {
                            for (let i = 0; i < swayingItems.length; i++) {
                                swayingItems[i].rotation.z = Math.sin(phase * 2 + i * 0.8) * 0.16;
                            }
                            leverPivot.rotation.x = Math.sin(phase) * 0.48;
                            flywheel.rotation.x = phase;
                            lampGlow.emissiveIntensity = f % 2 === 0 ? 2.4 : 1.05;
                            doorWarm.emissiveIntensity = 1.45 + Math.sin(phase) * 0.35;
                        } else {
                            for (const h of swayingItems) h.rotation.z = 0;
                            leverPivot.rotation.x = 0;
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
