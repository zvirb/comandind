/**
 * Faction C 1950s GEC Gun Chalet (GC-W27, sprite id `c-1950-disguised-gun-house`, 2x2 tiles, headroom 1.8).
 * Real-world inspiration: Swiss fortress guns disguised behind painted chalet and barn fronts (*Tarnbunker*).
 * Built inside `zScaleGroup` (`scale.z = Z_DEPTH_SCALE`) in true isotropic tile units (`|x|,|z|<=0.92`, apex<=1.74).
 * - Tier-2 GEC palette strictly enforced: alpine plaster (`#DED8C8`/`#EDE9DD`), Gotthard granite (`#7D8182`),
 *   slate roof (`#4D565E`), dark steel (`#32383E`), stainless (`#C8D2D8`), alpine glass (`#6B93AB`),
 *   warm dark timber (`#5D422E`). ZERO bare copper and ZERO cyan glow.
 * - No hazard bollards or industrial concrete slab so it convincingly passes for a mountain house.
 * - Front (`+Z`) casemate shutters carry painted-on trompe-l'oeil window panes & geranium flower boxes:
 *   closed flush in `idle`/`unpowered`/`damaged`/`critical`; swing UP and outward in `active`,
 *   revealing the thick concrete casemate embrasure and dark-steel 75 mm fortress gun firing on f2/f4
 *   (guarded during `build` when `t < 0.86`).
 * - Targeted GEC `markTeam` trim ONLY on gable bargeboard / eaves fascia strips (never the slate roof slab).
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

function createSlateRoofMaterial(THREE, seed = 2701) {
    const size = 256;
    const rng = seededRng(seed);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#4D565E";
    ctx.fillRect(0, 0, size, size);
    const rows = 16;
    const rh = size / rows;
    for (let r = 0; r < rows; r++) {
        const y = r * rh;
        const offset = (r % 2) * 16;
        for (let x = -16; x < size + 16; x += 32) {
            const shade = Math.round((rng() - 0.5) * 18);
            ctx.fillStyle = `rgb(${77 + shade},${86 + shade},${94 + shade})`;
            ctx.fillRect(x + offset + 1, y + 1, 30, rh - 2);
            ctx.fillStyle = "rgba(26,30,34,0.38)";
            ctx.fillRect(x + offset, y + rh - 2, 32, 2);
        }
    }
    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    return new THREE.MeshStandardMaterial({ map, roughness: 0.78, metalness: 0.14 });
}

function createTrompeWindowMaterial(THREE) {
    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext("2d");
    // Painted plaster backing matching lower chalet walls
    ctx.fillStyle = "#E4DFD1";
    ctx.fillRect(0, 0, 128, 128);
    // Painted wooden shutter outer edges
    ctx.fillStyle = "#4A614A";
    ctx.fillRect(10, 18, 22, 68);
    ctx.fillRect(96, 18, 22, 68);
    // Painted alpine window frame + mullion cross
    ctx.fillStyle = "#EDE9DD";
    ctx.fillRect(34, 18, 60, 68);
    ctx.fillStyle = "#6B93AB";
    ctx.fillRect(40, 24, 48, 56);
    ctx.fillStyle = "#EDE9DD";
    ctx.fillRect(62, 24, 4, 56);
    ctx.fillRect(40, 50, 48, 4);
    // Painted wooden flower box & geranium blossoms along the sill
    ctx.fillStyle = "#5D422E";
    ctx.fillRect(28, 86, 72, 22);
    ctx.fillStyle = "#3F6638";
    ctx.fillRect(30, 82, 68, 9);
    const blossoms = ["#C43D37", "#EFEBE2", "#C43D37", "#D9A434", "#C43D37"];
    blossoms.forEach((col, idx) => {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(38 + idx * 13, 84 + (idx % 2) * 3, 5.5, 0, Math.PI * 2);
        ctx.fill();
    });
    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map, roughness: 0.88, metalness: 0.02 });
}

function createCobblePlinthMaterial(THREE, seed = 2702) {
    const size = 256;
    const rng = seededRng(seed);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#7D8182";
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 650; i++) {
        const v = Math.round(112 + (rng() - 0.5) * 44);
        ctx.fillStyle = `rgb(${v},${v + 2},${v + 1})`;
        ctx.fillRect(rng() * size, rng() * size, 6 + rng() * 6, 4 + rng() * 5);
    }
    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map, roughness: 0.90, metalness: 0.06 });
}

function makeChaletScaffold(THREE, materials, h = 1.62) {
    const g = new THREE.Group();
    const steel = materials.createMetalMaterial("#C8D2D8", { seed: 2708, roughness: 0.52, metalness: 0.55 });
    const hw = 0.82;
    const hd = 0.82;
    for (const sx of [-hw, hw]) {
        for (const sz of [-hd, hd]) {
            const p = new THREE.Mesh(new THREE.BoxGeometry(0.055, h, 0.055), steel);
            p.position.set(sx, h * 0.5, sz);
            g.add(p);
        }
    }
    for (const hy of [0.48, 1.05, h - 0.06]) {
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

export function buildBuilding(THREE, materials, { palette }) {
    const pal = palette || materials.PALETTES.scrin;
    const { markTeam } = materials;

    const cobbleMat = createCobblePlinthMaterial(THREE, 2702);
    const granite = materials.createArmorMaterial("#7D8182", { seed: 2703, seamCount: 2, rivetDensity: 0.0, wear: 0.42 });
    const concrete = materials.createArmorMaterial("#6C7174", { seed: 2704, seamCount: 2, rivetDensity: 0.0, wear: 0.48 });
    const plaster = materials.createArmorMaterial("#DED8C8", { seed: 2705, seamCount: 1, rivetDensity: 0.0, wear: 0.25 });
    const plasterLit = materials.createArmorMaterial("#EDE9DD", { seed: 2706, seamCount: 1, rivetDensity: 0.0, wear: 0.22 });
    const timber = materials.createArmorMaterial("#5D422E", { seed: 2707, seamCount: 3, rivetDensity: 0.0, wear: 0.36 });
    const timberDark = materials.createArmorMaterial("#3F2C1E", { seed: 2709, seamCount: 2, rivetDensity: 0.0, wear: 0.38 });
    const slateRoof = createSlateRoofMaterial(THREE, 2701);
    const trompeMat = createTrompeWindowMaterial(THREE);
    const glassMat = new THREE.MeshStandardMaterial({ color: "#6B93AB", roughness: 0.28, metalness: 0.32 });
    const steelDark = materials.createMetalMaterial("#32383E", { seed: 2710, roughness: 0.44, metalness: 0.72 });
    const stainless = materials.createMetalMaterial("#C8D2D8", { seed: 2711, roughness: 0.36, metalness: 0.68 });
    const shrubMat = materials.createArmorMaterial("#4A6342", { seed: 2712, seamCount: 1, rivetDensity: 0.0, wear: 0.50 });
    const teamColor = materials.createArmorMaterial(pal.teamPrimary || pal.goldPrimary || "#2E7D8C", { seed: 2713, seamCount: 1, rivetDensity: 0.04 });
    const flowerRed = new THREE.MeshStandardMaterial({ color: "#C43D37", roughness: 0.85, metalness: 0.0 });
    const flowerWht = new THREE.MeshStandardMaterial({ color: "#EFEBE2", roughness: 0.85, metalness: 0.0 });

    const flashCore = materials.createEmissiveMaterial("#FFF0AE", 3.6);
    const flashOuter = materials.createEmissiveMaterial("#FF7018", 2.9);
    const emissiveMats = [flashCore, flashOuter];
    const baseEmissiveIntensities = [3.6, 2.9];

    const root = new THREE.Group();
    const zScaleGroup = new THREE.Group();
    zScaleGroup.scale.set(1, 1, Z_DEPTH_SCALE);
    root.add(zScaleGroup);

    // Granite cobblestone terrace plinth (visible under build & destroyed, no hazard bollards)
    const terrace = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.08, 1.76), cobbleMat);
    terrace.position.set(0, 0.04, 0);
    terrace.receiveShadow = true;
    zScaleGroup.add(terrace);

    const body = new THREE.Group();
    zScaleGroup.add(body);

    // --- 1. Gotthard Granite Plinth & Plaster Lower Chalet Walls ---
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.16, 1.24), granite);
    plinth.position.set(0, 0.16, -0.04);
    body.add(plinth);

    // Side & back alpine plaster walls (open front embrasure chamber hidden behind shutters)
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(1.30, 0.56, 0.24), plaster);
    backWall.position.set(0, 0.52, -0.49);
    body.add(backWall);

    for (const sx of [-0.52, 0.52]) {
        const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.56, 0.94), plaster);
        sideWall.position.set(sx, 0.52, -0.02);
        body.add(sideWall);
    }

    // Thick recessed concrete fortress casemate cheek walls inside front opening
    const casemateBack = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.50, 0.62), concrete);
    casemateBack.position.set(0, 0.49, -0.08);
    body.add(casemateBack);

    const embrasureVoid = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.34, 0.16), steelDark);
    embrasureVoid.position.set(0, 0.47, 0.22);
    body.add(embrasureVoid);

    // Painted front plaster pilasters framing the disguised gun opening
    for (const sx of [-0.52, 0.52]) {
        const frontPillar = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.56, 0.16), plasterLit);
        frontPillar.position.set(sx, 0.52, 0.46);
        body.add(frontPillar);
        // Granite corner quoins
        for (const qy of [0.32, 0.52, 0.72]) {
            const quoin = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.10, 0.12), granite);
            quoin.position.set(sx > 0 ? 0.62 : -0.62, qy, 0.50);
            body.add(quoin);
        }
    }

    // Painted-on trompe-l'oeil windows & flower boxes on the east/west side plaster walls
    for (const sx of [-0.66, 0.66]) {
        const sideWin = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.32, 0.34), trompeMat);
        sideWin.position.set(sx, 0.54, -0.02);
        body.add(sideWin);
    }

    // --- 2. Recessed 75 mm Swiss Fortress Gun & Muzzle Flash ---
    const barrelGroup = new THREE.Group();
    barrelGroup.position.set(0, 0.47, 0.24);
    body.add(barrelGroup);

    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 0.12), steelDark);
    shield.position.set(0, 0, 0.04);
    barrelGroup.add(shield);

    const gunBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.048, 0.72, 10), steelDark);
    gunBarrel.rotation.x = Math.PI / 2;
    gunBarrel.position.set(0, 0, 0.36);
    barrelGroup.add(gunBarrel);

    const muzzleRing = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.07, 10), stainless);
    muzzleRing.rotation.x = Math.PI / 2;
    muzzleRing.position.set(0, 0, 0.70);
    barrelGroup.add(muzzleRing);

    const muzzleFlash = new THREE.Group();
    muzzleFlash.position.set(0, 0, 0.77);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.115, 0.24, 6), flashOuter);
    cone.rotation.x = Math.PI / 2;
    cone.position.set(0, 0, 0.10);
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.078, 7, 5), flashCore);
    muzzleFlash.add(cone, core);
    muzzleFlash.visible = false;
    barrelGroup.add(muzzleFlash);

    // --- 3. Hinged Wooden Front Disguise Shutter (Swings UP in active!) ---
    const shutterPivot = new THREE.Group();
    shutterPivot.position.set(0, 0.78, 0.56);
    body.add(shutterPivot);

    const shutterPanel = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.50, 0.06), timberDark);
    shutterPanel.position.set(0, -0.25, -0.02);
    shutterPivot.add(shutterPanel);

    const shutterOuter = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.50, 0.02), plasterLit);
    shutterOuter.position.set(0, -0.25, 0.015);
    shutterPivot.add(shutterOuter);

    // Twin painted-on trompe-l'oeil windows & geranium flower boxes on the hinged shutter face
    for (const wx of [-0.21, 0.21]) {
        const wPlate = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.024), trompeMat);
        wPlate.position.set(wx, -0.24, 0.022);
        shutterPivot.add(wPlate);
    }

    // Physical wooden flower box ledge bolted to shutter bottom
    const fBox = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.075, 0.09), timber);
    fBox.position.set(0, -0.44, 0.05);
    shutterPivot.add(fBox);
    for (let i = 0; i < 6; i++) {
        const fl = new THREE.Mesh(new THREE.DodecahedronGeometry(0.032, 0), i % 2 === 0 ? flowerRed : flowerWht);
        fl.position.set(-0.28 + i * 0.112, -0.39, 0.06);
        shutterPivot.add(fl);
    }

    // --- 4. Dark-Timber Upper Chalet Floor, Balcony & Pitched Slate Roof ---
    const upperFloor = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.36, 1.24), timber);
    upperFloor.position.set(0, 0.98, -0.04);
    body.add(upperFloor);

    // Alpine gable upper casement windows (`#6B93AB` optical blue-grey glass)
    for (const wx of [-0.36, 0.36]) {
        const frame = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.22, 0.04), plasterLit);
        frame.position.set(wx, 1.02, 0.58);
        body.add(frame);
        const pane = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.16, 0.05), glassMat);
        pane.position.set(wx, 1.02, 0.585);
        body.add(pane);
    }

    // Small timber front balcony railing above the shutter hinge
    const balDeck = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.05, 0.18), timberDark);
    balDeck.position.set(0, 0.83, 0.63);
    body.add(balDeck);
    const balRail = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.11, 0.04), timber);
    balRail.position.set(0, 0.91, 0.70);
    body.add(balRail);

    // Pitched slate chalet gable roof (ridge along Z so front facade forms classic triangular gable!)
    const slopeGeo = new THREE.BoxGeometry(0.98, 0.08, 1.54);
    const slopeL = new THREE.Mesh(slopeGeo, slateRoof);
    slopeL.position.set(-0.42, 1.32, -0.02);
    slopeL.rotation.z = 0.44;
    body.add(slopeL);

    const slopeR = new THREE.Mesh(slopeGeo, slateRoof);
    slopeR.position.set(0.42, 1.32, -0.02);
    slopeR.rotation.z = -0.44;
    body.add(slopeR);

    // Timber gable triangles front & back
    const gableShape = new THREE.Shape();
    gableShape.moveTo(-0.68, 0);
    gableShape.lineTo(0.68, 0);
    gableShape.lineTo(0, 0.36);
    gableShape.closePath();
    const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 1.24, bevelEnabled: false });
    const gable = new THREE.Mesh(gableGeo, timberDark);
    gable.position.set(0, 1.15, -0.66);
    body.add(gable);

    // Ridge beam & Gotthard granite chimney (apex <= 1.72)
    const ridgeCap = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 1.58), steelDark);
    ridgeCap.position.set(0, 1.53, -0.02);
    body.add(ridgeCap);

    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.36, 0.20), granite);
    chimney.position.set(-0.34, 1.52, -0.34);
    body.add(chimney);
    const chimCap = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.045, 0.24), slateRoof);
    chimCap.position.set(-0.34, 1.71, -0.34);
    body.add(chimCap);

    // Targeted GEC `markTeam` trim ONLY: gable bargeboards & side eaves fascia strips (never the roof slab!)
    for (const sz of [0.75, -0.78]) {
        const bargeL = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.075, 0.045), teamColor);
        bargeL.position.set(-0.42, 1.32, sz);
        bargeL.rotation.z = 0.44;
        markTeam(bargeL);
        body.add(bargeL);

        const bargeR = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.075, 0.045), teamColor);
        bargeR.position.set(0.42, 1.32, sz);
        bargeR.rotation.z = -0.44;
        markTeam(bargeR);
        body.add(bargeR);
    }
    for (const sx of [-0.84, 0.84]) {
        const fascia = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.07, 1.52), teamColor);
        fascia.position.set(sx, 1.11, -0.02);
        markTeam(fascia);
        body.add(fascia);
    }

    // Small alpine garden shrubs along the granite terrace flanks
    for (const [bx, bz, br] of [[-0.74, 0.56, 0.11], [0.74, 0.54, 0.10], [-0.74, -0.58, 0.12]]) {
        const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(br, 0), shrubMat);
        bush.scale.set(1.0, 0.78, 1.0);
        bush.position.set(bx, 0.14, bz);
        body.add(bush);
    }

    // Scaffold, damage scorch & destroyed concrete/timber rubble
    const scaffold = makeChaletScaffold(THREE, materials, 1.62);
    zScaleGroup.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [-0.24, 1.36, 0.12, 0.28, false],
        [0.18, 1.24, -0.18, 0.34, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = new THREE.Group();
    const charMat = new THREE.MeshStandardMaterial({ color: "#2A2C2E", roughness: 0.96, metalness: 0.06 });
    const chunks = [
        [-0.24, 0.20, -0.14, 0.72, 0.26, 0.62, 0.18, concrete],
        [0.28, 0.16, 0.18, 0.64, 0.18, 0.54, -0.26, slateRoof],
        [-0.12, 0.14, 0.36, 0.56, 0.14, 0.28, 0.34, timberDark],
        [0.22, 0.28, -0.28, 0.36, 0.24, 0.36, -0.14, granite],
        [0.0, 0.11, 0.04, 0.90, 0.08, 0.80, 0.06, charMat]
    ];
    for (const [x, y, z, sx, sy, sz, ry, mat] of chunks) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
        m.position.set(x, y, z);
        m.rotation.y = ry;
        rubble.add(m);
    }
    const bentGun = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.042, 0.56, 8), steelDark);
    bentGun.position.set(-0.08, 0.22, 0.42);
    bentGun.rotation.set(Math.PI / 2 - 0.12, 0.0, -0.45);
    rubble.add(bentGun);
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
                        if (activeOk) {
                            // Front disguise shutter swings UP (-X rotation elevates local -Y toward +Z)
                            shutterPivot.rotation.x = -1.74;
                            shutterPivot.position.y = 0.80;
                            const fire = f === 2 || f === 4;
                            barrelGroup.position.z = fire ? 0.24 : 0.34;
                            muzzleFlash.visible = fire;
                        } else {
                            shutterPivot.rotation.x = 0.0;
                            shutterPivot.position.y = 0.78;
                            barrelGroup.position.z = -0.18;
                            muzzleFlash.visible = false;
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
