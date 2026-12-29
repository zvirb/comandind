/**
 * 1947-1956 Container Quay HD PBR 3D models (GA-B25, GB-B25, GC-B25).
 *
 * `a-container-quay` ("UNCC Army Port"): 8x5 tile wide concrete quay
 * (3 land rows, 2 water rows for the 12x3 container ship), rail spur along
 * the apron, painted truck lanes, EMPTY marked container stack bays for GV87
 * boxes, timber/rubber fenders on concrete pilings, two grey turning harbour
 * portal cranes on rails (`idle`/`active` animated cranes), searchlight masts
 * with glowing lamps at night, team-colour stripes & crane cabs, `build`
 * scaffolding stages, `damaged` scorch/smoke, and `ruined` rubble.
 */

function stdMat(THREE, color, { roughness = 0.68, metalness = 0.28, emissive = 0x000000, emissiveIntensity = 0, transparent = false, opacity = 1 } = {}) {
    return new THREE.MeshStandardMaterial({
        color, roughness, metalness, emissive, emissiveIntensity, transparent, opacity
    });
}

function addTeam(mesh) {
    mesh.userData = mesh.userData || {};
    mesh.userData.team = true;
    return mesh;
}

/** Wide concrete quay apron texture with rails, painted truck lanes & EMPTY container stack bays. */
function makeQuaySurfaceTex(THREE, baseHex) {
    const c = document.createElement("canvas");
    c.width = 512; c.height = 256;
    const ctx = c.getContext("2d");
    ctx.fillStyle = baseHex; ctx.fillRect(0, 0, 512, 256);

    // Subtle concrete expansion joints
    ctx.strokeStyle = "rgba(38, 40, 36, 0.26)"; ctx.lineWidth = 1.5;
    for (let x = 0; x < 512; x += 32) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 256); ctx.stroke(); }
    for (let y = 0; y < 256; y += 32) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(512, y); ctx.stroke(); }

    // Rear painted truck lanes (top band, landward)
    ctx.fillStyle = "rgba(56, 58, 56, 0.55)";
    ctx.fillRect(0, 12, 512, 48);
    ctx.strokeStyle = "rgba(232, 212, 118, 0.85)"; ctx.lineWidth = 3;
    ctx.setLineDash([18, 14]);
    ctx.beginPath(); ctx.moveTo(0, 36); ctx.lineTo(512, 36); ctx.stroke();
    ctx.setLineDash([]);

    // Empty marked container stack bays (middle band — left empty for GV87 boxes!)
    for (let b = 0; b < 6; b++) {
        const bx = 24 + b * 78;
        ctx.strokeStyle = "rgba(236, 232, 216, 0.84)"; ctx.lineWidth = 3;
        ctx.strokeRect(bx, 74, 64, 92);
        ctx.strokeStyle = "rgba(236, 232, 216, 0.28)"; ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(bx + 4, 78); ctx.lineTo(bx + 60, 162);
        ctx.moveTo(bx + 60, 78); ctx.lineTo(bx + 4, 162);
        ctx.stroke();
        // Corner pad markers
        ctx.fillStyle = "rgba(220, 178, 72, 0.90)";
        ctx.fillRect(bx - 1, 73, 6, 6);
        ctx.fillRect(bx + 59, 73, 6, 6);
        ctx.fillRect(bx - 1, 161, 6, 6);
        ctx.fillRect(bx + 59, 161, 6, 6);
    }

    // Crane rail tracks & railway spur running along quay apron (waterfront edge)
    ctx.fillStyle = "#2E3236";
    for (const ry of [192, 206, 224, 240]) {
        ctx.fillRect(0, ry, 512, 4);
    }
    // Yellow safety edge stripe along quay coping
    ctx.fillStyle = "rgba(228, 192, 72, 0.88)";
    ctx.fillRect(0, 248, 512, 6);

    return new THREE.CanvasTexture(c);
}

/** Build a 1950s portal harbour crane on rails. */
function buildPortalCrane(THREE, { craneColor = "#6D7680", darkSteel, teamMat, brassMat }) {
    const group = new THREE.Group();
    const steelMat = stdMat(THREE, craneColor, { roughness: 0.56, metalness: 0.46 });

    // 4 portal gantry legs straddling the rail spur
    for (const lx of [-0.52, 0.52]) {
        for (const lz of [-0.46, 0.46]) {
            const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.35, 0.16), steelMat);
            leg.position.set(lx, 0.68, lz);
            group.add(leg);
            const bogie = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.36), darkSteel);
            bogie.position.set(lx, 0.09, lz);
            group.add(bogie);
        }
    }
    const platform = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.20, 1.16), steelMat);
    platform.position.y = 1.42;
    group.add(platform);

    // Turning cab + jib pivot
    const slewing = new THREE.Group();
    slewing.position.y = 1.54;
    const cab = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.82, 1.08), steelMat);
    cab.position.set(0, 0.44, -0.06);
    slewing.add(cab);
    const cabStripe = addTeam(new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.22, 0.68), teamMat));
    cabStripe.position.set(0, 0.48, -0.06);
    slewing.add(cabStripe);
    const counter = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.46, 0.44), darkSteel);
    counter.position.set(0, 0.30, -0.72);
    slewing.add(counter);

    const jibPivot = new THREE.Group();
    jibPivot.position.set(0, 0.72, 0.36);
    const boom = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 3.15), steelMat);
    boom.position.set(0, 0.86, 1.24);
    boom.rotation.x = -0.62;
    jibPivot.add(boom);
    const stay = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.35, 6), darkSteel);
    stay.position.set(0, 1.25, 0.78);
    stay.rotation.x = 0.86;
    jibPivot.add(stay);
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.65, 6), darkSteel);
    cable.position.set(0, 0.82, 2.48);
    jibPivot.add(cable);
    const hook = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.22), brassMat);
    hook.position.set(0, -0.02, 2.48);
    jibPivot.add(hook);

    slewing.add(jibPivot);
    group.add(slewing);
    return { group, slewing, jibPivot, cable, hook };
}

export function buildContainerQuay(THREE, spec) {
    if (spec.variant === "nalf-breakers-wharf") return buildNalfBreakersWharf(THREE, spec);
    const root = new THREE.Group();
    const quayLen = 11.4; // 8 tiles compressed smoothly into cell framing
    const landDepth = 4.2; // 3 rows on land
    const waterDepth = 2.6; // 2 rows water berth apron

    const deckTex = makeQuaySurfaceTex(THREE, spec.deckColor || "#8A8D88");
    const deckMat = new THREE.MeshStandardMaterial({ map: deckTex, roughness: 0.78, metalness: 0.14 });
    const wallMat = stdMat(THREE, spec.wallColor || "#636764", { roughness: 0.84, metalness: 0.12 });
    const darkSteel = stdMat(THREE, "#2A3036", { roughness: 0.56, metalness: 0.62 });
    const brassMat = stdMat(THREE, "#C29B48", { roughness: 0.36, metalness: 0.76 });
    const timberMat = stdMat(THREE, "#6E5238", { roughness: 0.90, metalness: 0.04 });
    const teamMat = stdMat(THREE, 0x3b82f6, { roughness: 0.46, metalness: 0.24 });
    const lampMat = stdMat(THREE, "#FFE8A8", { roughness: 0.25, metalness: 0.0, emissive: 0xffd066, emissiveIntensity: 1.6 });
    const glassMat = stdMat(THREE, "#1C2E3C", { roughness: 0.22, metalness: 0.70 });
    const waterBerthMat = stdMat(THREE, "#2B5672", { roughness: 0.28, metalness: 0.22, transparent: true, opacity: 0.48 });

    // ---- 1. Solid concrete quay block (land rows: z from -3.4 to +0.8) ----
    const landGroup = new THREE.Group();
    const quayWall = new THREE.Mesh(new THREE.BoxGeometry(quayLen, 0.84, landDepth), wallMat);
    quayWall.position.set(0, 0.42, -1.30);
    landGroup.add(quayWall);

    const quayTop = new THREE.Mesh(new THREE.BoxGeometry(quayLen + 0.04, 0.08, landDepth + 0.04), deckMat);
    quayTop.position.set(0, 0.86, -1.30);
    landGroup.add(quayTop);

    // Subtle translucent berth strip showing the 2 water rows (+Z front edge)
    const berthWater = new THREE.Mesh(new THREE.BoxGeometry(quayLen, 0.04, waterDepth), waterBerthMat);
    berthWater.position.set(0, 0.02, 2.08);
    landGroup.add(berthWater);

    // Concrete pilings & timber rubbing fenders along quay face
    for (let i = -5; i <= 5; i++) {
        const fx = i * 1.02;
        const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.96, 8), timberMat);
        pile.position.set(fx, 0.44, 0.84);
        landGroup.add(pile);
        if (i % 2 === 0) {
            const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.26, 8), darkSteel);
            bollard.position.set(fx, 1.02, 0.62);
            landGroup.add(bollard);
        }
    }

    // Small port office / gatehouse shack at landward rear edge
    const office = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.92, 1.05), stdMat(THREE, "#C8CCD0", { roughness: 0.62, metalness: 0.18 }));
    office.position.set(-4.35, 1.36, -2.75);
    landGroup.add(office);
    const officeRoof = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.12, 1.18), darkSteel);
    officeRoof.position.set(-4.35, 1.88, -2.75);
    landGroup.add(officeRoof);
    const officeWin = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.26, 0.08), glassMat);
    officeWin.position.set(-4.35, 1.44, -2.20);
    landGroup.add(officeWin);
    const officeBand = addTeam(new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.20, 1.08), teamMat));
    officeBand.position.set(-4.35, 1.16, -2.75);
    landGroup.add(officeBand);

    // Searchlight / floodlight masts for night lighting
    for (const mx of [-4.8, 0.0, 4.8]) {
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 2.75, 8), darkSteel);
        mast.position.set(mx, 2.24, -2.95);
        landGroup.add(mast);
        const lampHead = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.24), lampMat);
        lampHead.position.set(mx, 3.64, -2.86);
        landGroup.add(lampHead);
    }

    // ---- 2. Two animated turning harbour portal cranes on rails ----
    const craneW = buildPortalCrane(THREE, { craneColor: spec.craneColor, darkSteel, teamMat, brassMat });
    craneW.group.position.set(-2.35, 0.90, 0.22);
    landGroup.add(craneW.group);

    const craneE = buildPortalCrane(THREE, { craneColor: spec.craneColor, darkSteel, teamMat, brassMat });
    craneE.group.position.set(2.35, 0.90, 0.22);
    landGroup.add(craneE.group);

    root.add(landGroup);

    // ---- 3. Build scaffolding overlay (`build` state) ----
    const buildGroup = new THREE.Group();
    for (let i = -3; i <= 3; i++) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.10, 1.75, 0.10), timberMat);
        post.position.set(i * 1.4, 0.88, -0.8);
        buildGroup.add(post);
    }
    const bar = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.10, 0.10), timberMat);
    bar.position.set(0, 1.48, -0.8);
    buildGroup.add(bar);
    buildGroup.visible = false;
    root.add(buildGroup);

    // ---- 4. Damage scorch & smoke (`damaged` state) ----
    const dmgGroup = new THREE.Group();
    const scorch = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.25, 0.08, 12), stdMat(THREE, "#1E1D1B", { roughness: 0.96, metalness: 0.04 }));
    scorch.position.set(0.65, 0.92, -1.25);
    dmgGroup.add(scorch);
    for (let i = 0; i < 3; i++) {
        const p = new THREE.Mesh(
            new THREE.SphereGeometry(0.36 + i * 0.16, 8, 6),
            stdMat(THREE, "#2B2C2E", { roughness: 0.95, metalness: 0, transparent: true, opacity: 0.72 - i * 0.14 })
        );
        p.position.set(0.65 + i * 0.12, 1.42 + i * 0.48, -1.25 + i * 0.12);
        dmgGroup.add(p);
    }
    dmgGroup.visible = false;
    root.add(dmgGroup);

    // ---- 5. Rubble pile (`ruined` state) ----
    const rubbleGroup = new THREE.Group();
    const rubbleMat = stdMat(THREE, "#56534E", { roughness: 0.94, metalness: 0.06 });
    const slabBase = new THREE.Mesh(new THREE.BoxGeometry(quayLen * 0.92, 0.28, landDepth * 0.88), stdMat(THREE, "#3E3C39", { roughness: 0.96, metalness: 0.04 }));
    slabBase.position.set(0, 0.14, -1.30);
    rubbleGroup.add(slabBase);
    for (const [rx, rz, sx, sy, sz] of [
        [-3.4, -1.6, 1.4, 0.55, 1.1], [-1.2, -0.8, 1.6, 0.48, 0.9], [1.4, -1.8, 1.8, 0.62, 1.2],
        [3.2, -0.6, 1.2, 0.42, 0.9], [-2.2, 0.1, 1.8, 0.24, 0.45], [2.4, 0.0, 1.6, 0.22, 0.42]
    ]) {
        const chunk = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), rubbleMat);
        chunk.position.set(rx, sy / 2 + 0.18, rz);
        chunk.rotation.set(0.12, rx * 0.3, -0.08);
        rubbleGroup.add(chunk);
    }
    rubbleGroup.visible = false;
    root.add(rubbleGroup);

    function applyPose(animation, frame, totalFrames = 2) {
        const phase = totalFrames > 1 ? frame / (totalFrames - 1) : 0;
        const alt = frame % 2 === 0 ? 1 : -1;
        landGroup.visible = true;
        landGroup.scale.set(1, 1, 1);
        buildGroup.visible = false;
        dmgGroup.visible = false;
        rubbleGroup.visible = false;
        craneW.group.visible = true;
        craneE.group.visible = true;
        craneW.group.position.set(-2.35, 0.90, 0.22);
        craneE.group.position.set(2.35, 0.90, 0.22);
        craneW.slewing.rotation.y = 0.22;
        craneE.slewing.rotation.y = -0.25;
        craneW.jibPivot.rotation.x = 0;
        craneE.jibPivot.rotation.x = 0;

        if (animation === "build") {
            buildGroup.visible = true;
            craneW.group.visible = frame >= 2;
            craneE.group.visible = frame >= 2;
            landGroup.scale.y = 0.35 + phase * 0.65;
        } else if (animation === "idle") {
            craneW.slewing.rotation.y = alt * 0.14;
            craneE.slewing.rotation.y = -alt * 0.14;
        } else if (animation === "active") {
            craneW.group.position.x = -2.8 + phase * 1.1;
            craneW.slewing.rotation.y = -0.35 + phase * 1.45;
            craneW.jibPivot.rotation.x = -0.10 + phase * 0.18;
            craneE.group.position.x = 2.8 - phase * 1.1;
            craneE.slewing.rotation.y = 0.35 - phase * 1.45;
            craneE.jibPivot.rotation.x = 0.08 - phase * 0.18;
        } else if (animation === "damaged") {
            dmgGroup.visible = true;
            dmgGroup.scale.setScalar(0.95 + alt * 0.06);
            craneW.slewing.rotation.y = 0.62;
            craneE.jibPivot.rotation.x = 0.28;
        } else if (animation === "ruined") {
            landGroup.visible = false;
            rubbleGroup.visible = true;
        }
    }

    return { root, applyPose };
}

/** Weathered timber plank wharf texture over rubble fill with chalked empty stack bays. */
function makeTimberWharfTex(THREE, baseHex) {
    const c = document.createElement("canvas");
    c.width = 512; c.height = 256;
    const ctx = c.getContext("2d");
    ctx.fillStyle = baseHex; ctx.fillRect(0, 0, 512, 256);

    // Individual weathered planks running lengthwise
    for (let y = 0; y < 256; y += 10) {
        const shade = ((y * 23) % 19) - 9;
        ctx.fillStyle = shade > 0 ? `rgba(195,164,124,${shade * 0.015})` : `rgba(34,20,10,${-shade * 0.022})`;
        ctx.fillRect(0, y, 512, 9);
        ctx.strokeStyle = "rgba(28, 16, 10, 0.42)"; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(512, y); ctx.stroke();
    }
    // Dirt & gravel rubble track behind bays
    ctx.fillStyle = "rgba(74, 64, 52, 0.62)";
    ctx.fillRect(0, 10, 512, 52);

    // Chalked empty container bays
    for (let b = 0; b < 6; b++) {
        const bx = 22 + b * 78;
        ctx.strokeStyle = "rgba(232, 212, 168, 0.72)"; ctx.lineWidth = 2.6;
        ctx.setLineDash([10, 5]);
        ctx.strokeRect(bx, 74, 64, 90);
        ctx.setLineDash([]);
        ctx.fillStyle = "rgba(194, 122, 48, 0.85)";
        ctx.fillRect(bx - 1, 73, 5, 5); ctx.fillRect(bx + 59, 73, 5, 5);
        ctx.fillRect(bx - 1, 159, 5, 5); ctx.fillRect(bx + 59, 159, 5, 5);
    }

    // Rusted crane rails along wharf front
    ctx.fillStyle = "#4A2E20";
    for (const ry of [190, 206, 224, 240]) ctx.fillRect(0, ry, 512, 4);
    return new THREE.CanvasTexture(c);
}

/** Patched mismatched salvaged harbour crane (distinct primer/rust silhouette). */
function buildSalvagedCrane(THREE, { cabHex, boomHex, darkSteel, teamMat, brassMat, taller = false }) {
    const group = new THREE.Group();
    const h = taller ? 1.55 : 1.25;
    const rustMat = stdMat(THREE, "#4D372C", { roughness: 0.80, metalness: 0.44 });
    const cabMat = stdMat(THREE, cabHex, { roughness: 0.72, metalness: 0.28 });
    const boomMat = stdMat(THREE, boomHex, { roughness: 0.68, metalness: 0.36 });

    for (const lx of [-0.54, 0.54]) {
        for (const lz of [-0.46, 0.46]) {
            const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, h, 0.18), rustMat);
            leg.position.set(lx, h / 2, lz);
            group.add(leg);
        }
    }
    const plat = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.22, 1.18), rustMat);
    plat.position.y = h + 0.08;
    group.add(plat);

    const slewing = new THREE.Group();
    slewing.position.y = h + 0.20;
    const cab = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.88, 1.06), cabMat);
    cab.position.set(0, 0.44, -0.06);
    slewing.add(cab);
    const band = addTeam(new THREE.Mesh(new THREE.BoxGeometry(1.00, 0.22, 0.68), teamMat));
    band.position.set(0, 0.48, -0.06);
    slewing.add(band);
    const cwt = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.52, 0.46), darkSteel);
    cwt.position.set(0, 0.32, -0.72);
    slewing.add(cwt);

    const jibPivot = new THREE.Group();
    jibPivot.position.set(0, 0.74, 0.36);
    const boomLen = taller ? 3.35 : 2.85;
    const boom = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.20, boomLen), boomMat);
    boom.position.set(0, 0.88, boomLen * 0.40);
    boom.rotation.x = -0.60;
    jibPivot.add(boom);
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.60, 6), darkSteel);
    cable.position.set(0, 0.80, boomLen * 0.78);
    jibPivot.add(cable);
    const hook = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.22), brassMat);
    hook.position.set(0, -0.02, boomLen * 0.78);
    jibPivot.add(hook);

    slewing.add(jibPivot);
    group.add(slewing);
    return { group, slewing, jibPivot };
}

/**
 * `b-container-quay` ("NALF Breakers' Wharf"):
 * Timber-and-rubble quay with broken stone retaining wall, tyre fenders, two
 * patched mismatched salvaged cranes from a bombed port, strings of warm
 * glowing lamps on crooked wooden poles, and a corrugated salvage shed.
 */
function buildNalfBreakersWharf(THREE, spec) {
    const root = new THREE.Group();
    const quayLen = 11.2;
    const landDepth = 4.2;
    const waterDepth = 2.6;

    const deckTex = makeTimberWharfTex(THREE, spec.deckColor || "#6B553E");
    const deckMat = new THREE.MeshStandardMaterial({ map: deckTex, roughness: 0.90, metalness: 0.06 });
    const wallMat = stdMat(THREE, spec.wallColor || "#544842", { roughness: 0.92, metalness: 0.08 });
    const darkSteel = stdMat(THREE, "#342A24", { roughness: 0.78, metalness: 0.46 });
    const brassMat = stdMat(THREE, "#B88C42", { roughness: 0.44, metalness: 0.68 });
    const timberMat = stdMat(THREE, "#5A422B", { roughness: 0.94, metalness: 0.02 });
    const corrugatedMat = stdMat(THREE, "#7A6E62", { roughness: 0.78, metalness: 0.36 });
    const teamMat = stdMat(THREE, 0xe0522c, { roughness: 0.52, metalness: 0.22 });
    const warmBulb = stdMat(THREE, "#FFD888", { roughness: 0.3, metalness: 0, emissive: 0xffaa33, emissiveIntensity: 1.7 });
    const waterBerthMat = stdMat(THREE, "#2B5672", { roughness: 0.28, metalness: 0.22, transparent: true, opacity: 0.48 });

    const landGroup = new THREE.Group();
    const baseWall = new THREE.Mesh(new THREE.BoxGeometry(quayLen, 0.80, landDepth), wallMat);
    baseWall.position.set(0, 0.40, -1.30);
    landGroup.add(baseWall);

    const timberTop = new THREE.Mesh(new THREE.BoxGeometry(quayLen + 0.06, 0.10, landDepth + 0.04), deckMat);
    timberTop.position.set(0, 0.84, -1.30);
    landGroup.add(timberTop);

    // Subtle berth water rows (+Z front)
    const berthWater = new THREE.Mesh(new THREE.BoxGeometry(quayLen, 0.04, waterDepth), waterBerthMat);
    berthWater.position.set(0, 0.02, 2.08);
    landGroup.add(berthWater);

    // Timber pilings & hanging black tyre fenders along front edge
    for (let i = -5; i <= 5; i++) {
        const fx = i * 1.00;
        const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 1.04, 7), timberMat);
        pile.position.set(fx, 0.46, 0.86);
        landGroup.add(pile);
        if (i % 2 !== 0) {
            const tyre = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.07, 6, 10), darkSteel);
            tyre.position.set(fx, 0.46, 0.94);
            landGroup.add(tyre);
        }
    }

    // Corrugated salvage shed & lean-to on landward right edge (opposite side from UNCC!)
    const shed = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.96, 1.25), corrugatedMat);
    shed.position.set(4.15, 1.38, -2.62);
    landGroup.add(shed);
    const shedRoof = new THREE.Mesh(new THREE.BoxGeometry(2.30, 0.12, 1.40), darkSteel);
    shedRoof.position.set(4.15, 1.90, -2.62);
    shedRoof.rotation.x = 0.12;
    landGroup.add(shedRoof);
    const shedStripe = addTeam(new THREE.Mesh(new THREE.BoxGeometry(2.18, 0.22, 1.28), teamMat));
    shedStripe.position.set(4.15, 1.22, -2.62);
    landGroup.add(shedStripe);

    // Crooked wooden lamp poles & strings of glowing warm bulbs
    const poleXs = [-4.9, -1.6, 1.6, 4.9];
    for (const px of poleXs) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 2.55, 7), timberMat);
        pole.position.set(px, 2.12, -2.98);
        pole.rotation.z = px < 0 ? 0.04 : -0.04;
        landGroup.add(pole);
    }
    for (let i = 0; i < poleXs.length - 1; i++) {
        const x0 = poleXs[i], x1 = poleXs[i + 1];
        const wire = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 0.03, 0.03), darkSteel);
        wire.position.set((x0 + x1) / 2, 3.22, -2.98);
        landGroup.add(wire);
        for (const f of [0.25, 0.5, 0.75]) {
            const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 5), warmBulb);
            bulb.position.set(x0 + (x1 - x0) * f, 3.12, -2.98);
            landGroup.add(bulb);
        }
    }

    // Two patched mismatched salvaged harbour cranes!
    const craneW = buildSalvagedCrane(THREE, { cabHex: "#8A4A2E", boomHex: "#6B6A5E", darkSteel, teamMat, brassMat, taller: true });
    craneW.group.position.set(-2.45, 0.88, 0.22);
    landGroup.add(craneW.group);

    const craneE = buildSalvagedCrane(THREE, { cabHex: "#6D725A", boomHex: "#8F5232", darkSteel, teamMat, brassMat, taller: false });
    craneE.group.position.set(2.25, 0.88, 0.22);
    landGroup.add(craneE.group);

    root.add(landGroup);

    // Build scaffolding
    const buildGroup = new THREE.Group();
    for (let i = -3; i <= 3; i++) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.75, 0.12), timberMat);
        post.position.set(i * 1.4, 0.88, -0.8);
        buildGroup.add(post);
    }
    buildGroup.visible = false;
    root.add(buildGroup);

    // Damage scorch & smoke
    const dmgGroup = new THREE.Group();
    const scorch = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.25, 0.08, 12), stdMat(THREE, "#1E1A18", { roughness: 0.96, metalness: 0.04 }));
    scorch.position.set(-0.55, 0.92, -1.25);
    dmgGroup.add(scorch);
    for (let i = 0; i < 3; i++) {
        const p = new THREE.Mesh(
            new THREE.SphereGeometry(0.36 + i * 0.16, 8, 6),
            stdMat(THREE, "#2B2624", { roughness: 0.95, metalness: 0, transparent: true, opacity: 0.72 - i * 0.14 })
        );
        p.position.set(-0.55 + i * 0.12, 1.42 + i * 0.48, -1.25 + i * 0.12);
        dmgGroup.add(p);
    }
    dmgGroup.visible = false;
    root.add(dmgGroup);

    // Ruined rubble pile
    const rubbleGroup = new THREE.Group();
    const rMat = stdMat(THREE, "#4D443C", { roughness: 0.96, metalness: 0.04 });
    const baseR = new THREE.Mesh(new THREE.BoxGeometry(quayLen * 0.92, 0.26, landDepth * 0.88), stdMat(THREE, "#38302A", { roughness: 0.96, metalness: 0.02 }));
    baseR.position.set(0, 0.13, -1.30);
    rubbleGroup.add(baseR);
    for (const [rx, rz, sx, sy, sz] of [
        [-3.2, -1.4, 1.5, 0.52, 1.0], [-0.8, -0.7, 1.7, 0.44, 0.9], [1.6, -1.7, 1.6, 0.58, 1.1], [3.4, -0.6, 1.2, 0.40, 0.8]
    ]) {
        const chunk = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), rMat);
        chunk.position.set(rx, sy / 2 + 0.16, rz);
        chunk.rotation.set(0.14, rx * 0.35, -0.10);
        rubbleGroup.add(chunk);
    }
    rubbleGroup.visible = false;
    root.add(rubbleGroup);

    function applyPose(animation, frame, totalFrames = 2) {
        const phase = totalFrames > 1 ? frame / (totalFrames - 1) : 0;
        const alt = frame % 2 === 0 ? 1 : -1;
        landGroup.visible = true; landGroup.scale.set(1, 1, 1);
        buildGroup.visible = false; dmgGroup.visible = false; rubbleGroup.visible = false;
        craneW.group.visible = true; craneE.group.visible = true;
        craneW.group.position.set(-2.45, 0.88, 0.22); craneE.group.position.set(2.25, 0.88, 0.22);
        craneW.slewing.rotation.y = 0.26; craneE.slewing.rotation.y = -0.32;
        craneW.jibPivot.rotation.x = 0; craneE.jibPivot.rotation.x = 0;

        if (animation === "build") {
            buildGroup.visible = true;
            craneW.group.visible = frame >= 2; craneE.group.visible = frame >= 2;
            landGroup.scale.y = 0.35 + phase * 0.65;
        } else if (animation === "idle") {
            craneW.slewing.rotation.y = alt * 0.16; craneE.slewing.rotation.y = -alt * 0.16;
        } else if (animation === "active") {
            craneW.group.position.x = -2.9 + phase * 1.1;
            craneW.slewing.rotation.y = -0.32 + phase * 1.40;
            craneW.jibPivot.rotation.x = -0.10 + phase * 0.18;
            craneE.group.position.x = 2.7 - phase * 1.1;
            craneE.slewing.rotation.y = 0.32 - phase * 1.40;
            craneE.jibPivot.rotation.x = 0.08 - phase * 0.18;
        } else if (animation === "damaged") {
            dmgGroup.visible = true; dmgGroup.scale.setScalar(0.95 + alt * 0.06);
            craneW.slewing.rotation.y = 0.58; craneE.jibPivot.rotation.x = 0.26;
        } else if (animation === "ruined") {
            landGroup.visible = false; rubbleGroup.visible = true;
        }
    }

    return { root, applyPose };
}
