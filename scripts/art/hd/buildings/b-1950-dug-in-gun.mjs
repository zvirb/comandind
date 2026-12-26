/**
 * Faction B 1950s NALF Dug-in Gun (GB-W10, sprite id `b-1950-dug-in-gun`, 1x1 tiles).
 * Period look (1947-1956 desert ambush anti-tank pit): sunken circular/horseshoe
 * earth-and-sandbag gun pit flush with the 1x1 ground tile (no concrete bunker or
 * slab), low-profile riveted anti-tank field gun with slanted steel shield, breech
 * block, brass shell casings, ammo crate, and long thin steel barrel with slotted
 * muzzle brake peering over a low south sandbag embrasure. Overhead perforated
 * desert camouflage net and scrub brushwood twigs stretch across timber stakes;
 * in `idle` the front net drapes low concealing the ambush gun, and in `active`
 * the front net folds back as the barrel recoils sharply and fires with an amber
 * muzzle flash and puff of desert dust. In `unpowered` it stays operational-looking
 * with the small pit lantern off. In `damaged`/`critical`/`destroyed`: sagging
 * torn netting, scorched pit, bent barrel, and scattered sandbags.
 * Zero futuristic tech, screens, or green crystals.
 */
import {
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

function clampByte(v) {
    return Math.max(0, Math.min(255, Math.round(v)));
}

function createPitGroundMaterial(THREE, seed = 1010) {
    const size = 256;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    const rng = mulberry32(seed);

    ctx.fillStyle = "#9A8460";
    ctx.fillRect(0, 0, size, size);

    // Subtle windblown sand blotches
    for (let i = 0; i < 28; i++) {
        const x = rng() * size;
        const y = rng() * size;
        ctx.fillStyle = rng() > 0.45 ? "rgba(182,158,116,0.18)" : "rgba(116,92,62,0.16)";
        ctx.beginPath();
        ctx.ellipse(x, y, 16 + rng() * 38, 10 + rng() * 24, rng() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
    }

    // Excavated sunken dark earth pit centre
    const grad = ctx.createRadialGradient(size * 0.5, size * 0.46, 16, size * 0.5, size * 0.46, size * 0.36);
    grad.addColorStop(0, "rgba(60,46,32,0.86)");
    grad.addColorStop(0.58, "rgba(86,68,46,0.52)");
    grad.addColorStop(1, "rgba(154,132,96,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Fine grit & pebbles
    for (let i = 0; i < 1600; i++) {
        const x = rng() * size;
        const y = rng() * size;
        const d = (rng() - 0.5) * 44;
        ctx.fillStyle = `rgba(${clampByte(142 + d)},${clampByte(118 + d)},${clampByte(84 + d)},0.30)`;
        ctx.fillRect(x, y, 1 + rng() * 2, 1 + rng() * 2);
    }

    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map, roughness: 0.96, metalness: 0.02 });
}

function createCamoNetMaterial(THREE, seed = 1020) {
    const size = 256;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    const rng = mulberry32(seed);

    ctx.clearRect(0, 0, size, size);

    // Knotted hemp grid
    ctx.strokeStyle = "rgba(86,74,48,0.88)";
    ctx.lineWidth = 3;
    for (let i = 0; i <= size; i += 16) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, size);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(size, i);
        ctx.stroke();
    }

    // Desert burlap garnish strips
    const palette = ["#8E7F52", "#6E6841", "#A89363", "#5A5536", "#7B6D47"];
    for (let i = 0; i < 200; i++) {
        const x = rng() * size;
        const y = rng() * size;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate((rng() - 0.5) * 1.4);
        ctx.fillStyle = palette[Math.floor(rng() * palette.length)];
        const w = 12 + rng() * 24;
        const h = 7 + rng() * 14;
        ctx.fillRect(-w * 0.5, -h * 0.5, w, h);
        ctx.restore();
    }

    // Cut ragged camouflage openings so the pit & gun peek through
    ctx.globalCompositeOperation = "destination-out";
    for (let i = 0; i < 28; i++) {
        const x = 16 + rng() * (size - 32);
        const y = 16 + rng() * (size - 32);
        const r = 9 + rng() * 12;
        ctx.beginPath();
        ctx.ellipse(x, y, r, r * (0.6 + rng() * 0.5), rng() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.globalCompositeOperation = "source-over";

    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({
        map,
        alphaTest: 0.25,
        transparent: true,
        opacity: 0.94,
        roughness: 0.96,
        metalness: 0.02,
        side: THREE.DoubleSide
    });
}

function addRod(THREE, parent, from, to, radius, mat) {
    const start = new THREE.Vector3(from[0], from[1], from[2]);
    const end = new THREE.Vector3(to[0], to[1], to[2]);
    const dir = new THREE.Vector3().subVectors(end, start);
    const len = dir.length();
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 6), mat);
    mesh.position.copy(start).add(end).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    parent.add(mesh);
    return mesh;
}

function addBrushClump(THREE, parent, x, y, z, twigMat, scrubMat, seed) {
    const rng = mulberry32(seed);
    const g = new THREE.Group();
    g.position.set(x, y, z);
    for (let i = 0; i < 5; i++) {
        const ang = (i / 5) * Math.PI * 2 + rng() * 0.5;
        const len = 0.14 + rng() * 0.10;
        const tip = [Math.cos(ang) * len * 0.72, 0.05 + rng() * 0.08, Math.sin(ang) * len * 0.72];
        addRod(THREE, g, [0, 0, 0], tip, 0.008, twigMat);
        const tuft = new THREE.Mesh(new THREE.DodecahedronGeometry(0.036 + rng() * 0.016, 0), scrubMat);
        tuft.position.set(tip[0] * 0.85, tip[1], tip[2] * 0.85);
        tuft.scale.set(1.2, 0.55, 0.9);
        g.add(tuft);
    }
    parent.add(g);
}

function createNetPatch(THREE, width, depth, sag, mat, seed) {
    const geo = new THREE.PlaneGeometry(width, depth, 6, 5);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const rng = mulberry32(seed);
    for (let i = 0; i < pos.count; i++) {
        const nx = pos.getX(i) / (width * 0.5);
        const nz = pos.getZ(i) / (depth * 0.5);
        const edge = Math.max(Math.abs(nx), Math.abs(nz));
        const dip = -sag * (1 - edge * edge);
        const ripple = (rng() - 0.5) * 0.022;
        pos.setY(i, dip + ripple);
    }
    geo.computeVertexNormals();
    return new THREE.Mesh(geo, mat);
}

function createPitScaffoldGroup(THREE, timberMat, ropeMat, sandbagMat) {
    const scaffold = new THREE.Group();
    const coords = [
        [-0.38, -0.44],
        [0.38, -0.44],
        [-0.38, 0.40],
        [0.38, 0.40]
    ];
    for (const [px, pz] of coords) {
        const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.024, 0.48, 6), timberMat);
        stake.position.set(px, 0.25, pz);
        scaffold.add(stake);
    }
    addRod(THREE, scaffold, [-0.38, 0.36, -0.44], [0.38, 0.36, -0.44], 0.012, ropeMat);
    addRod(THREE, scaffold, [-0.38, 0.36, 0.40], [0.38, 0.36, 0.40], 0.012, ropeMat);
    addRod(THREE, scaffold, [-0.38, 0.36, -0.44], [-0.38, 0.36, 0.40], 0.012, ropeMat);
    addRod(THREE, scaffold, [0.38, 0.36, -0.44], [0.38, 0.36, 0.40], 0.012, ropeMat);

    // Unpacked sandbag stack during digging
    for (let i = 0; i < 3; i++) {
        const bag = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.065, 0.095), sandbagMat);
        bag.position.set(-0.14 + i * 0.03, 0.06 + i * 0.055, -0.06);
        bag.rotation.y = 0.25 * i;
        scaffold.add(bag);
    }
    return scaffold;
}

function createPitRubbleGroup(THREE, materials, seed = 1040) {
    const rubble = new THREE.Group();
    const rng = mulberry32(seed);
    const ashMat = new THREE.MeshStandardMaterial({ color: "#1B1815", roughness: 1.0, metalness: 0.0 });
    const tornNet = materials.createArmorMaterial("#62573D", { seed: seed + 1, seamCount: 1, rivetDensity: 0.0 });
    const sandbagChar = materials.createArmorMaterial("#6A5D46", { seed: seed + 2, seamCount: 1, rivetDensity: 0.0 });
    const steelChar = materials.createMetalMaterial("#2B2624", { seed: seed + 3, roughness: 0.85, metalness: 0.45 });

    // Wide blackened blast crater inside the pit
    const crater = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.03, 12), ashMat);
    crater.position.set(0, 0.055, 0.02);
    rubble.add(crater);

    // Scattered burst sandbags
    for (let i = 0; i < 9; i++) {
        const ang = (i / 9) * Math.PI * 2 + rng() * 0.3;
        const rad = 0.24 + rng() * 0.14;
        const bag = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.06, 0.09), sandbagChar);
        bag.position.set(Math.cos(ang) * rad, 0.07 + rng() * 0.04, Math.sin(ang) * rad);
        bag.rotation.set((rng() - 0.5) * 0.6, rng() * Math.PI, (rng() - 0.5) * 0.6);
        rubble.add(bag);
    }

    // Torn camo scrap slumped over crater rim
    const scrap = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.04, 0.22), tornNet);
    scrap.position.set(-0.12, 0.08, -0.14);
    scrap.rotation.set(0.15, 0.6, -0.2);
    rubble.add(scrap);

    // Bent, detached steel gun barrel lying across the rim
    const bentBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.028, 0.54, 7), steelChar);
    bentBarrel.position.set(0.06, 0.12, 0.16);
    bentBarrel.rotation.set(Math.PI * 0.46, 0.32, 0.22);
    rubble.add(bentBarrel);

    // Slumped splintered timber stakes
    for (let i = 0; i < 3; i++) {
        const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.30, 5), sandbagChar);
        stake.position.set((rng() - 0.5) * 0.48, 0.09, (rng() - 0.5) * 0.56);
        stake.rotation.set(Math.PI * 0.42, rng() * Math.PI, 0.25);
        rubble.add(stake);
    }

    rubble.visible = false;
    return rubble;
}

export function buildBuilding(THREE, materials, { palette }) {
    const pal = palette || materials.PALETTES.nod;
    const { markTeam } = materials;

    const groundMat = createPitGroundMaterial(THREE, 1010);
    const rimSoilMat = new THREE.MeshStandardMaterial({ color: "#7B684A", roughness: 0.98, metalness: 0.0 });
    const sandbagMat = materials.createArmorMaterial("#A59270", { seed: 1011, seamCount: 2, rivetDensity: 0.02, roughness: 0.94, metalness: 0.02 });
    const oliveGun = materials.createArmorMaterial("#585F3F", { seed: 1012, seamCount: 3, rivetDensity: 0.38, roughness: 0.62, metalness: 0.32 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#282B30", { seed: 1013, roughness: 0.50, metalness: 0.72 });
    const rustSteel = materials.createMetalMaterial("#684836", { seed: 1014, roughness: 0.68, metalness: 0.48 });
    const brassMat = materials.createMetalMaterial("#C89B3C", { seed: 1015, roughness: 0.34, metalness: 0.80 });
    const timberMat = materials.createArmorMaterial("#6B4E31", { seed: 1016, seamCount: 2, rivetDensity: 0.04, roughness: 0.90, metalness: 0.04 });
    const ropeMat = new THREE.MeshStandardMaterial({ color: "#9C8356", roughness: 0.96, metalness: 0.02 });
    const twigMat = new THREE.MeshStandardMaterial({ color: "#5E482E", roughness: 0.96, metalness: 0.02 });
    const scrubMat = new THREE.MeshStandardMaterial({ color: "#6F6C46", roughness: 0.95, metalness: 0.0 });
    const teamAccent = materials.createArmorMaterial(pal.accent || "#C92424", { seed: 1017, seamCount: 1, rivetDensity: 0.14 });
    const teamCloth = new THREE.MeshStandardMaterial({ color: pal.accent || "#C92424", roughness: 0.90, metalness: 0.04, side: THREE.DoubleSide });
    const camoNetMat = createCamoNetMaterial(THREE, 1020);

    // Emissive lantern (off in unpowered) & muzzle flash (only during active firing frames)
    const lanternGlow = materials.createEmissiveMaterial("#FFB84D", 1.6);
    const flashOuterMat = materials.createEmissiveMaterial("#F26E1A", 2.2);
    const flashCoreMat = materials.createEmissiveMaterial("#FFE278", 2.6);
    const emissiveMats = [lanternGlow];
    const baseEmissiveIntensities = [1.6];

    const dustMat = new THREE.MeshStandardMaterial({
        color: "#E4D5B8",
        roughness: 0.98,
        metalness: 0.0,
        transparent: true,
        opacity: 0.56
    });

    const root = new THREE.Group();

    // --- Flush Irregular Earth Mound Base (1x1 footprint, zero concrete slab) ---
    const shape = new THREE.Shape();
    const pts = [
        [-0.45, -0.34],
        [-0.36, -0.56],
        [-0.08, -0.62],
        [0.28, -0.58],
        [0.44, -0.38],
        [0.46, 0.08],
        [0.39, 0.42],
        [0.14, 0.50],
        [-0.18, 0.50],
        [-0.42, 0.36],
        [-0.46, 0.02]
    ];
    shape.moveTo(pts[0][0], -pts[0][1]);
    for (let i = 1; i < pts.length; i++) {
        shape.lineTo(pts[i][0], -pts[i][1]);
    }
    shape.closePath();

    const baseGeo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.035,
        bevelEnabled: true,
        bevelThickness: 0.015,
        bevelSize: 0.02,
        bevelSegments: 2
    });
    baseGeo.rotateX(-Math.PI / 2);
    const uvAttr = baseGeo.attributes.uv;
    const posAttr = baseGeo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
        uvAttr.setXY(i, (posAttr.getX(i) + 0.5) / 1.0, (posAttr.getZ(i) + 0.65) / 1.25);
    }
    const groundMesh = new THREE.Mesh(baseGeo, [groundMat, rimSoilMat]);
    groundMesh.position.y = 0.005;
    groundMesh.receiveShadow = true;
    root.add(groundMesh);

    const body = new THREE.Group();
    root.add(body);

    // --- Horseshoe Sandbag Parapet (low front embrasure facing south +Z) ---
    const rng = mulberry32(1018);
    // Two stacked rings sweeping around W -> N -> E
    for (let layer = 0; layer < 2; layer++) {
        const count = layer === 0 ? 11 : 9;
        const startAng = layer === 0 ? Math.PI * 0.72 : Math.PI * 0.80;
        const endAng = layer === 0 ? Math.PI * 2.28 : Math.PI * 2.20;
        for (let i = 0; i < count; i++) {
            const frac = count > 1 ? i / (count - 1) : 0.5;
            const ang = startAng + frac * (endAng - startAng);
            const rx = 0.34 + (rng() - 0.5) * 0.02;
            const rz = 0.36 + (rng() - 0.5) * 0.02;
            const bag = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.075, 0.10), sandbagMat);
            bag.position.set(
                Math.cos(ang) * rx,
                0.08 + layer * 0.068,
                Math.sin(ang) * rz - 0.02
            );
            bag.rotation.y = -ang + Math.PI * 0.5;
            bag.rotation.z = (rng() - 0.5) * 0.06;
            body.add(bag);
        }
    }
    // Low single-course front sandbag sill flanking the barrel embrasure
    for (const [bx, bz, ry] of [
        [-0.20, 0.34, 0.20],
        [0.20, 0.34, -0.20],
        [-0.08, 0.38, 0.06],
        [0.08, 0.38, -0.06]
    ]) {
        const sill = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.065, 0.09), sandbagMat);
        sill.position.set(bx, 0.075, bz);
        sill.rotation.y = ry;
        body.add(sill);
    }
    // Small team-coloured cloth identification rag tied over front-west sandbag sill
    const sillRag = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.074, 0.104), teamCloth);
    sillRag.position.set(-0.20, 0.079, 0.34);
    sillRag.rotation.y = 0.20;
    markTeam(sillRag);
    body.add(sillRag);

    // Desert scrub brushwood twigs tucked naturally around parapet corners
    addBrushClump(THREE, body, -0.34, 0.14, -0.28, twigMat, scrubMat, 1021);
    addBrushClump(THREE, body, 0.34, 0.14, -0.26, twigMat, scrubMat, 1022);
    addBrushClump(THREE, body, 0.34, 0.11, 0.24, twigMat, scrubMat, 1023);

    // --- Anti-Tank Field Gun Assembly ---
    const gunGroup = new THREE.Group();
    gunGroup.position.set(0, 0.06, 0.04);
    body.add(gunGroup);

    // Split trail steel legs planted into the sunken pit floor
    addRod(THREE, gunGroup, [-0.06, 0.06, -0.02], [-0.20, 0.01, -0.30], 0.020, oliveGun);
    addRod(THREE, gunGroup, [0.06, 0.06, -0.02], [0.20, 0.01, -0.30], 0.020, oliveGun);

    // Low tucked carriage road wheels inside the parapet
    for (const sx of [-1, 1]) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.048, 12), darkSteel);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(sx * 0.18, 0.11, 0.06);
        gunGroup.add(wheel);
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.056, 8), oliveGun);
        hub.rotation.z = Math.PI / 2;
        hub.position.set(sx * 0.18, 0.11, 0.06);
        gunGroup.add(hub);
    }

    // Slanted riveted steel gun shield with painted team-coloured wing stripes
    const shieldGroup = new THREE.Group();
    shieldGroup.position.set(0, 0.20, 0.14);
    shieldGroup.rotation.x = -0.26;
    gunGroup.add(shieldGroup);

    const shieldMain = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.25, 0.028), oliveGun);
    shieldGroup.add(shieldMain);
    const shieldSkirt = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.09, 0.024), rustSteel);
    shieldSkirt.position.set(0, -0.14, 0.01);
    shieldGroup.add(shieldSkirt);

    // Crisp team-coloured stripes along outer shield wings & top brow
    for (const sx of [-1, 1]) {
        const wingStripe = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.23, 0.034), teamAccent);
        wingStripe.position.set(sx * 0.155, 0.005, 0.0);
        markTeam(wingStripe);
        shieldGroup.add(wingStripe);
    }

    // Gun breech & elevation handwheels
    const breech = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.10, 0.18), darkSteel);
    breech.position.set(0, 0.18, -0.02);
    gunGroup.add(breech);
    const wheelL = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.007, 5, 10), brassMat);
    wheelL.rotation.y = Math.PI / 2;
    wheelL.position.set(-0.08, 0.17, -0.04);
    gunGroup.add(wheelL);

    // Recoiling barrel pivot (long thin steel AT barrel + recoil jacket + muzzle brake)
    const barrelPivot = new THREE.Group();
    barrelPivot.position.set(0, 0.185, 0.14);
    gunGroup.add(barrelPivot);

    const barrelSlide = new THREE.Group();
    barrelPivot.add(barrelSlide);

    const jacket = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.040, 0.18, 10), oliveGun);
    jacket.rotation.x = Math.PI / 2;
    jacket.position.set(0, 0, 0.06);
    barrelSlide.add(jacket);

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.027, 0.48, 10), darkSteel);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0, 0.30);
    barrelSlide.add(barrel);

    // Slotted anti-tank muzzle brake at barrel tip
    const brake = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.048, 0.072), rustSteel);
    brake.position.set(0, 0, 0.54);
    barrelSlide.add(brake);
    const bore = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.02, 8), new THREE.MeshBasicMaterial({ color: "#0B0B0D" }));
    bore.rotation.x = Math.PI / 2;
    bore.position.set(0, 0, 0.575);
    barrelSlide.add(bore);

    // Amber muzzle flash (toggled on during firing frame of `active`)
    const flashGroup = new THREE.Group();
    flashGroup.position.set(0, 0, 0.58);
    flashGroup.visible = false;
    barrelSlide.add(flashGroup);
    const fMain = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.24, 7), flashOuterMat);
    fMain.rotation.x = Math.PI / 2;
    fMain.position.set(0, 0, 0.11);
    flashGroup.add(fMain);
    const fCore = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.15, 6), flashCoreMat);
    fCore.rotation.x = Math.PI / 2;
    fCore.position.set(0, 0, 0.07);
    flashGroup.add(fCore);
    for (const sx of [-1, 1]) {
        const sideJet = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.14, 5), flashOuterMat);
        sideJet.rotation.z = sx * Math.PI * 0.5;
        sideJet.position.set(sx * -0.07, 0, -0.01);
        flashGroup.add(sideJet);
    }

    // Muzzle blast dust puff
    const dustPuff = new THREE.Mesh(new THREE.SphereGeometry(0.085, 7, 6), dustMat);
    dustPuff.position.set(0, 0.22, 0.58);
    dustPuff.visible = false;
    body.add(dustPuff);

    // --- Ammo Crate & Scattered Brass Shell Casings ---
    const ammoCrate = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.11, 0.12), oliveGun);
    ammoCrate.position.set(0.20, 0.10, -0.14);
    ammoCrate.rotation.y = -0.32;
    body.add(ammoCrate);
    const ammoStripe = new THREE.Mesh(new THREE.BoxGeometry(0.164, 0.032, 0.124), teamAccent);
    ammoStripe.position.set(0.20, 0.142, -0.14);
    ammoStripe.rotation.y = -0.32;
    markTeam(ammoStripe);
    body.add(ammoStripe);

    for (const [cx, cz, ry] of [
        [-0.08, -0.16, 0.4],
        [-0.02, -0.22, 1.1],
        [0.08, -0.20, -0.7],
        [0.02, -0.13, 0.9]
    ]) {
        const casing = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.011, 0.072, 6), brassMat);
        casing.rotation.z = Math.PI / 2;
        casing.rotation.y = ry;
        casing.position.set(cx, 0.052, cz);
        body.add(casing);
    }

    // --- Small Pit Hurricane Lantern (warm glow in idle/active, OFF in unpowered) ---
    const lX = -0.20;
    const lZ = -0.16;
    const lanternBase = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.032, 7), rustSteel);
    lanternBase.position.set(lX, 0.068, lZ);
    body.add(lanternBase);
    const lanternGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.022, 0.052, 7), lanternGlow);
    lanternGlass.position.set(lX, 0.108, lZ);
    body.add(lanternGlass);
    const lanternCap = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.030, 7), darkSteel);
    lanternCap.position.set(lX, 0.145, lZ);
    body.add(lanternCap);

    // --- Overhead Timber Stakes & Perforated Desert Camouflage Netting ---
    for (const [px, pz, ph] of [
        [-0.36, -0.34, 0.48],
        [0.36, -0.34, 0.48],
        [-0.32, 0.06, 0.44],
        [0.32, 0.06, 0.44]
    ]) {
        const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.020, ph, 6), timberMat);
        stake.position.set(px, ph * 0.5 + 0.04, pz);
        stake.rotation.z = px < 0 ? 0.08 : -0.08;
        body.add(stake);
    }
    // Crossbar supporting the animated front net flap
    addRod(THREE, body, [-0.34, 0.46, 0.06], [0.34, 0.46, 0.06], 0.016, timberMat);

    // Fixed rear camouflage net over back half of pit
    const rearNet = createNetPatch(THREE, 0.78, 0.46, 0.04, camoNetMat, 1024);
    rearNet.position.set(0, 0.49, -0.15);
    rearNet.rotation.x = 0.06;
    body.add(rearNet);

    // Animated front concealment flap (drapes low in idle, folds cleanly back in active!)
    const frontNetPivot = new THREE.Group();
    frontNetPivot.position.set(0, 0.46, 0.06);
    body.add(frontNetPivot);

    const frontNet = createNetPatch(THREE, 0.42, 0.20, 0.022, camoNetMat, 1025);
    frontNet.position.set(0, 0, 0.10);
    frontNetPivot.add(frontNet);

    // --- Period Timber Scaffold, Damage Scorches, & Cratered Pit Rubble ---
    const scaffold = createPitScaffoldGroup(THREE, timberMat, ropeMat, sandbagMat);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [-0.22, 0.14, 0.16, 0.11, false],
        [0.24, 0.14, -0.12, 0.10, false],
        [0.14, 0.12, 0.20, 0.12, true],
        [-0.24, 0.13, -0.16, 0.12, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createPitRubbleGroup(THREE, materials, 1040);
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
                        const t = f / Math.max(1, total);
                        // Reset pose defaults
                        frontNetPivot.rotation.set(0, 0, 0);
                        barrelPivot.rotation.x = 0;
                        barrelSlide.position.z = 0;
                        flashGroup.visible = false;
                        dustPuff.visible = false;

                        if (mode === "active") {
                            // Front camo flap folds neatly back up over the crossbar
                            frontNetPivot.rotation.x = -1.95;
                            if (f === 1) {
                                // Firing peak: sharp barrel recoil, amber flash, fresh blast dust
                                barrelSlide.position.z = -0.13;
                                flashGroup.visible = true;
                                dustPuff.visible = true;
                                dustPuff.position.set(0, 0.25, 0.56);
                                dustPuff.scale.set(1.15, 0.85, 1.10);
                            } else if (f === 2) {
                                barrelSlide.position.z = -0.07;
                                dustPuff.visible = true;
                                dustPuff.position.set(0.04, 0.32, 0.62);
                                dustPuff.scale.set(1.45, 0.98, 1.32);
                            } else if (f === 3) {
                                barrelSlide.position.z = -0.02;
                                dustPuff.visible = true;
                                dustPuff.position.set(0.07, 0.37, 0.64);
                                dustPuff.scale.set(1.05, 0.72, 0.95);
                            }
                            lanternGlow.emissiveIntensity = 1.65;
                        } else if (mode === "idle") {
                            // Concealed ambush: front net draped down low with subtle desert breeze
                            frontNetPivot.rotation.x = 0.24 + Math.sin(t * Math.PI * 2) * 0.04;
                            lanternGlow.emissiveIntensity = 1.45;
                        } else if (mode === "critical") {
                            // Heavy damage: crooked sagging net & slightly bent barrel
                            frontNetPivot.rotation.set(0.58, 0.12, 0.22);
                            barrelPivot.rotation.x = 0.16;
                            lanternGlow.emissiveIntensity = 0.2;
                        } else {
                            // unpowered: passive operational ambush gun, lantern completely off
                            frontNetPivot.rotation.x = 0.24;
                            lanternGlow.emissiveIntensity = 0.0;
                        }
                    }
                },
                anim,
                frameIdx,
                totalFrames
            );
            // Damaged state: slightly torn/crooked net sag
            if (anim === "damaged") {
                frontNetPivot.rotation.set(0.56, -0.08, -0.14);
            }
        }
    };
}
