/**
 * GV107 — 3D HD PBR models for beach supply dumps (3 factions, 5 fill levels +
 * setup/burning/burnt/ruined), towed harbour floating pier parts (16-facing
 * straight roadway, beach ramp, crane head), beach markers, and floating cargo.
 */

function stdMat(THREE, color, { roughness = 0.68, metalness = 0.24, emissive = 0x000000, emissiveIntensity = 0, transparent = false, opacity = 1 } = {}) {
    return new THREE.MeshStandardMaterial({
        color, roughness, metalness, emissive, emissiveIntensity, transparent, opacity
    });
}

function addTeam(mesh) {
    mesh.userData = mesh.userData || {};
    mesh.userData.team = true;
    return mesh;
}

export function buildBeachHarbourModel(THREE, spec) {
    if (spec.kind === "supply-dump") return buildSupplyDump(THREE, spec);
    if (spec.kind === "towed-harbour-piece") return buildTowedHarbourPiece(THREE);
    if (spec.kind === "towed-harbour-ramp") return buildTowedHarbourRamp(THREE);
    if (spec.kind === "towed-harbour-head") return buildTowedHarbourHead(THREE);
    if (spec.kind === "beach-markers") return buildBeachMarkers(THREE);
    if (spec.kind === "floating-cargo") return buildFloatingCargo(THREE);
    throw new Error(`Unknown beach/harbour model kind: ${spec.kind}`);
}

function buildSupplyDump(THREE, spec) {
    const root = new THREE.Group();
    const isA = spec.variant === "uncc-dump";
    const isB = spec.variant === "nalf-dump";

    const padColor = isA ? "#8E8A74" : isB ? "#7A6A52" : "#B4B6B0";
    const tentColor = isA ? "#5A6B4A" : isB ? "#A08558" : "#D6DCE0";
    const crateColor = isA ? "#6A684C" : isB ? "#8B663D" : "#6D7C86";
    const drumColor = isA ? "#3B5260" : isB ? "#7E3E26" : "#286478";
    const teamHex = isA ? 0x3b82f6 : isB ? 0xe0522c : 0x286478;

    const padMat = stdMat(THREE, padColor, { roughness: 0.90, metalness: 0.06 });
    const tentMat = stdMat(THREE, tentColor, { roughness: 0.84, metalness: 0.06 });
    const crateMat = stdMat(THREE, crateColor, { roughness: 0.78, metalness: 0.14 });
    const drumMat = stdMat(THREE, drumColor, { roughness: 0.56, metalness: 0.42 });
    const darkSteel = stdMat(THREE, "#2B3034", { roughness: 0.58, metalness: 0.62 });
    const brassMat = stdMat(THREE, "#C8A044", { roughness: 0.34, metalness: 0.78 });
    const lampMat = stdMat(THREE, "#FFE89A", { roughness: 0.25, metalness: 0, emissive: 0xffc844, emissiveIntensity: 1.8 });
    const teamMat = stdMat(THREE, teamHex, { roughness: 0.46, metalness: 0.22 });
    const sandbagMat = stdMat(THREE, "#B2A078", { roughness: 0.95, metalness: 0.02 });
    const netMat = stdMat(THREE, "#4E5C3E", { roughness: 0.92, metalness: 0.02, transparent: true, opacity: 0.72 });

    const baseGroup = new THREE.Group();
    const pad = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.16, 5.4), padMat);
    pad.position.y = 0.08;
    baseGroup.add(pad);

    // Faction-distinct perimeter edging & main shelter position
    if (isA) {
        // UNCC: neat sandbag corner posts + olive ridge tent on rear-left
        for (const [bx, bz] of [[-2.5, -2.3], [2.5, -2.3], [-2.5, 2.3], [2.5, 2.3]]) {
            const p = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.34, 0.65), sandbagMat);
            p.position.set(bx, 0.30, bz);
            baseGroup.add(p);
        }
        const tent = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.05, 1.6), tentMat);
        tent.position.set(-1.35, 0.68, -1.25);
        baseGroup.add(tent);
        const roof = new THREE.Mesh(new THREE.ConeGeometry(1.45, 0.55, 4), tentMat);
        roof.rotation.y = Math.PI / 4;
        roof.scale.set(1.08, 1, 0.85);
        roof.position.set(-1.35, 1.48, -1.25);
        baseGroup.add(roof);
        const stripe = addTeam(new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.22, 0.45), teamMat));
        stripe.position.set(-1.35, 0.85, -1.25);
        baseGroup.add(stripe);
    } else if (isB) {
        // NALF: curved sandbag berm + patched tarp shed on rear-right
        for (let i = -2; i <= 2; i++) {
            const bag = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.36, 0.44), sandbagMat);
            bag.position.set(i * 1.02, 0.32, -2.25);
            baseGroup.add(bag);
        }
        const tarp = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.92, 1.55), tentMat);
        tarp.position.set(1.25, 0.62, -1.20);
        baseGroup.add(tarp);
        const roof = new THREE.Mesh(new THREE.BoxGeometry(2.50, 0.14, 1.72), darkSteel);
        roof.position.set(1.25, 1.12, -1.20);
        roof.rotation.z = -0.14;
        baseGroup.add(roof);
        const stripe = addTeam(new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.22, 0.52), teamMat));
        stripe.position.set(1.25, 0.72, -1.20);
        baseGroup.add(stripe);
    } else {
        // GEC: crisp slate-ivory modular depot tent centered rear + low plinth border
        const trim = new THREE.Mesh(new THREE.BoxGeometry(5.9, 0.22, 5.5), darkSteel);
        trim.position.y = 0.05;
        baseGroup.add(trim);
        const tent = new THREE.Mesh(new THREE.BoxGeometry(2.55, 1.12, 1.48), tentMat);
        tent.position.set(0, 0.72, -1.42);
        baseGroup.add(tent);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.14, 1.62), darkSteel);
        cap.position.set(0, 1.34, -1.42);
        baseGroup.add(cap);
        const stripe = addTeam(new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.22, 1.52), teamMat));
        stripe.position.set(0, 0.94, -1.42);
        baseGroup.add(stripe);
    }

    // Signal lamp mast + hand jib crane
    const mastX = isA ? 1.85 : isB ? -1.85 : 2.15;
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.05, 7), darkSteel);
    mast.position.set(mastX, 1.18, -1.65);
    baseGroup.add(mast);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), lampMat);
    lamp.position.set(mastX, 2.26, -1.65);
    baseGroup.add(lamp);

    const crane = new THREE.Group();
    crane.position.set(isB ? -1.5 : 1.5, 0.16, 1.35);
    const cPost = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 1.35, 8), darkSteel);
    cPost.position.y = 0.68;
    crane.add(cPost);
    const cBoom = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 1.45), brassMat);
    cBoom.position.set(0, 1.32, -0.58);
    cBoom.rotation.x = 0.26;
    crane.add(cBoom);
    baseGroup.add(crane);
    root.add(baseGroup);

    // 4 progressive cargo tiers (`level0` empty -> `level4` packed with nets)
    const tiers = [];
    // Tier 1: few wooden crates
    const t1 = new THREE.Group();
    for (const [cx, cz] of [[-1.4, 0.8], [-0.5, 0.9]]) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.56, 0.72), crateMat);
        b.position.set(cx, 0.44, cz);
        t1.add(b);
    }
    tiers.push(t1);
    // Tier 2: oil drums cluster
    const t2 = new THREE.Group();
    for (const [dx, dz] of [[0.4, 0.6], [0.9, 0.6], [0.65, 1.15]]) {
        const d = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.66, 9), drumMat);
        d.position.set(dx, 0.49, dz);
        t2.add(d);
    }
    tiers.push(t2);
    // Tier 3: second row crates & drums
    const t3 = new THREE.Group();
    for (const [cx, cz] of [[-1.4, 1.65], [-0.5, 1.72]]) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.60, 0.70), crateMat);
        b.position.set(cx, 0.46, cz);
        t3.add(b);
    }
    const topCrate = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.52, 0.68), crateMat);
    topCrate.position.set(-0.95, 0.98, 0.85);
    t3.add(topCrate);
    tiers.push(t3);
    // Tier 4: full dump with stacked boxes + camouflage net
    const t4 = new THREE.Group();
    for (const [cx, cz] of [[0.55, 0.8], [1.45, -0.2]]) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.62, 0.78), crateMat);
        b.position.set(cx, 0.47, cz);
        t4.add(b);
    }
    const net = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.14, 1.65), netMat);
    net.position.set(-0.95, 1.30, 1.15);
    t4.add(net);
    tiers.push(t4);
    for (const t of tiers) root.add(t);

    // Fire/smoke (`burning`), charred husk (`burnt`), rubble (`ruined`)
    const fireFx = new THREE.Group();
    const flameMat = stdMat(THREE, "#FF9A2E", { roughness: 0.25, metalness: 0, emissive: 0xff5a00, emissiveIntensity: 2.2 });
    const smokeMat = stdMat(THREE, "#2B2928", { roughness: 0.96, metalness: 0, transparent: true, opacity: 0.76 });
    const f1 = new THREE.Mesh(new THREE.ConeGeometry(0.65, 1.35, 8), flameMat);
    f1.position.set(-0.4, 1.05, 0.4); fireFx.add(f1);
    const f2 = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.95, 7), flameMat);
    f2.position.set(0.6, 0.85, -0.2); fireFx.add(f2);
    for (let i = 0; i < 3; i++) {
        const s = new THREE.Mesh(new THREE.SphereGeometry(0.46 + i * 0.18, 8, 6), smokeMat);
        s.position.set(i * 0.22 - 0.18, 1.55 + i * 0.42, 0.15 * i);
        fireFx.add(s);
    }
    fireFx.visible = false;
    root.add(fireFx);

    const burntGroup = new THREE.Group();
    const charMat = stdMat(THREE, "#242220", { roughness: 0.96, metalness: 0.04 });
    const bp = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.16, 4.8), charMat);
    bp.position.y = 0.08; burntGroup.add(bp);
    for (const [rx, rz, h] of [[-1.1, -0.9, 0.55], [0.8, 0.4, 0.38], [-0.4, 1.1, 0.32]]) {
        const c = new THREE.Mesh(new THREE.BoxGeometry(1.1, h, 0.9), charMat);
        c.position.set(rx, h / 2 + 0.14, rz);
        c.rotation.y = rx * 0.4;
        burntGroup.add(c);
    }
    burntGroup.visible = false;
    root.add(burntGroup);

    const ruinedGroup = new THREE.Group();
    const rubMat = stdMat(THREE, "#565048", { roughness: 0.95, metalness: 0.06 });
    for (const [rx, rz, sx, sy, sz] of [[-1.6, -1.0, 1.2, 0.40, 0.9], [0.2, 0.5, 1.5, 0.34, 1.1], [1.4, -0.6, 1.0, 0.28, 0.8]]) {
        const r = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), rubMat);
        r.position.set(rx, sy / 2 + 0.06, rz);
        r.rotation.set(0.14, rx * 0.3, -0.10);
        ruinedGroup.add(r);
    }
    ruinedGroup.visible = false;
    root.add(ruinedGroup);

    function applyPose(animation, frame) {
        baseGroup.visible = true;
        baseGroup.scale.set(1, 1, 1);
        fireFx.visible = false;
        burntGroup.visible = false;
        ruinedGroup.visible = false;
        tiers.forEach((t) => { t.visible = false; });

        if (animation === "setup") {
            baseGroup.scale.y = frame === 0 ? 0.42 : 0.78;
            if (frame >= 1) tiers[0].visible = true;
        } else if (animation.startsWith("level")) {
            const lvl = Math.min(4, Math.max(0, Number(animation.slice(5)) || 0));
            for (let i = 0; i < lvl; i++) tiers[i].visible = true;
        } else if (animation === "burning") {
            tiers[0].visible = true; tiers[1].visible = true;
            fireFx.visible = true;
            fireFx.scale.setScalar(frame === 0 ? 0.92 : 1.08);
        } else if (animation === "burnt") {
            baseGroup.visible = false; burntGroup.visible = true;
        } else if (animation === "ruined") {
            baseGroup.visible = false; ruinedGroup.visible = true;
        }
    }

    return { root, applyPose };
}

/** 16-facing towed harbour floating concrete & steel roadway piece. */
function buildTowedHarbourPiece(THREE) {
    const root = new THREE.Group();
    const deck = new THREE.Group();
    const concMat = stdMat(THREE, "#8A8E8C", { roughness: 0.84, metalness: 0.14 });
    const steelMat = stdMat(THREE, "#444C52", { roughness: 0.58, metalness: 0.58 });
    const plankMat = stdMat(THREE, "#765C3E", { roughness: 0.90, metalness: 0.04 });
    const foamMat = stdMat(THREE, "#E6F4FF", { roughness: 0.35, metalness: 0, transparent: true, opacity: 0.72 });

    // Twin concrete floats underneath
    for (const side of [-0.72, 0.72]) {
        const flt = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.48, 3.35), concMat);
        flt.position.set(side, 0.24, 0);
        deck.add(flt);
    }
    // Steel truss & plank roadway bridging floats
    const road = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.16, 3.55), plankMat);
    road.position.set(0, 0.56, 0);
    deck.add(road);
    for (const side of [-0.95, 0.95]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.34, 3.55), steelMat);
        rail.position.set(side, 0.76, 0);
        deck.add(rail);
    }
    // Coupling lugs at both ends
    for (const ez of [-1.82, 1.82]) {
        const lug = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.18, 0.18), steelMat);
        lug.position.set(0, 0.52, ez);
        deck.add(lug);
    }
    const crack = new THREE.Mesh(new THREE.BoxGeometry(1.80, 0.06, 0.22), stdMat(THREE, "#1E2022", { roughness: 0.96 }));
    crack.position.set(0, 0.66, 0.25); crack.rotation.y = 0.32; crack.visible = false;
    deck.add(crack);
    root.add(deck);

    const wake = new THREE.Group();
    for (const side of [-0.95, 0.95]) {
        const wf = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 1.8), foamMat);
        wf.position.set(side, 0.06, 1.45);
        wake.add(wf);
    }
    wake.visible = false;
    root.add(wake);

    function applyPose(animation, frame) {
        deck.position.set(0, 0, 0); deck.rotation.set(0, 0, 0);
        crack.visible = false; wake.visible = false;
        if (animation === "idle") {
            deck.rotation.z = frame === 0 ? 0.03 : -0.03;
            deck.position.y = frame === 0 ? 0.02 : -0.02;
        } else if (animation === "tow") {
            wake.visible = true;
            wake.scale.z = frame === 0 ? 0.9 : 1.15;
            deck.rotation.x = -0.03;
        } else if (animation === "cracked") {
            crack.visible = true;
            deck.rotation.z = 0.10;
        } else if (animation === "sunk") {
            deck.position.y = -0.44;
            deck.rotation.z = 0.18;
        }
    }
    return { root, applyPose };
}

/** 4-facing towed harbour beach ramp to the sand. */
function buildTowedHarbourRamp(THREE) {
    const root = new THREE.Group();
    const deck = new THREE.Group();
    const steelMat = stdMat(THREE, "#4A5258", { roughness: 0.60, metalness: 0.56 });
    const plankMat = stdMat(THREE, "#7C6040", { roughness: 0.90, metalness: 0.04 });
    const concMat = stdMat(THREE, "#8A8E8C", { roughness: 0.84, metalness: 0.14 });

    const floatEnd = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.44, 1.25), concMat);
    floatEnd.position.set(0, 0.22, 1.05);
    deck.add(floatEnd);
    const slope = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.16, 3.15), plankMat);
    slope.position.set(0, 0.34, -0.35);
    slope.rotation.x = 0.20;
    deck.add(slope);
    for (const side of [-1.0, 1.0]) {
        const curb = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.26, 3.15), steelMat);
        curb.position.set(side, 0.48, -0.35);
        curb.rotation.x = 0.20;
        deck.add(curb);
    }
    root.add(deck);

    function applyPose(animation) {
        deck.position.set(0, 0, 0); deck.rotation.set(0, 0, 0);
        if (animation === "cracked") deck.rotation.z = 0.11;
        else if (animation === "sunk") { deck.position.y = -0.34; deck.rotation.z = 0.16; }
    }
    return { root, applyPose };
}

/** 4-facing towed harbour pier head with small cargo crane and bollards. */
function buildTowedHarbourHead(THREE) {
    const root = new THREE.Group();
    const deck = new THREE.Group();
    const concMat = stdMat(THREE, "#82888A", { roughness: 0.82, metalness: 0.16 });
    const steelMat = stdMat(THREE, "#3F474E", { roughness: 0.56, metalness: 0.62 });
    const brassMat = stdMat(THREE, "#C8A044", { roughness: 0.36, metalness: 0.78 });

    const pontoon = new THREE.Mesh(new THREE.BoxGeometry(3.45, 0.62, 2.85), concMat);
    pontoon.position.y = 0.31;
    deck.add(pontoon);
    for (const [bx, bz] of [[-1.4, -1.1], [1.4, -1.1], [-1.4, 1.1], [1.4, 1.1]]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.45, 8), steelMat);
        leg.position.set(bx, 0.68, bz);
        deck.add(leg);
    }
    const crane = new THREE.Group();
    crane.position.set(0, 0.62, -0.2);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.66, 0.84), steelMat);
    cab.position.y = 0.34; crane.add(cab);
    const boom = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 2.15), brassMat);
    boom.position.set(0, 0.86, 0.92); boom.rotation.x = -0.52; crane.add(boom);
    deck.add(crane);
    root.add(deck);

    function applyPose(animation, frame) {
        deck.position.set(0, 0, 0); deck.rotation.set(0, 0, 0);
        crane.rotation.y = frame === 0 ? -0.24 : 0.24;
        if (animation === "cracked") deck.rotation.z = 0.10;
        else if (animation === "sunk") { deck.position.y = -0.45; deck.rotation.z = 0.16; }
    }
    return { root, applyPose };
}

/** Beach landing flags (wide/narrow/hidden), tape lane, and beached empty craft prop. */
function buildBeachMarkers(THREE) {
    const root = new THREE.Group();
    const poleMat = stdMat(THREE, "#484038", { roughness: 0.78 });
    const flagWide = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.62, 0.08), stdMat(THREE, "#3BA85C", { roughness: 0.65 }));
    const flagNarrow = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.05, 3), stdMat(THREE, "#E0A42A", { roughness: 0.65 }));
    const flagHidden = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.45, 0.08), stdMat(THREE, "#3E6B94", { roughness: 0.65 }));
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.0, 7), poleMat);
    pole.position.y = 1.0;

    const flagGrp = new THREE.Group();
    flagGrp.add(pole);
    flagWide.position.set(0.55, 1.62, 0); flagGrp.add(flagWide);
    flagNarrow.position.set(0.35, 1.55, 0); flagNarrow.rotation.z = -Math.PI / 2; flagGrp.add(flagNarrow);
    flagHidden.position.set(0.42, 1.52, 0); flagGrp.add(flagHidden);
    root.add(flagGrp);

    const tapeGrp = new THREE.Group();
    const tapeMat = stdMat(THREE, "#F0ECE0", { roughness: 0.72 });
    for (const sx of [-0.75, 0.75]) {
        const line = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 2.4), tapeMat);
        line.position.set(sx, 0.06, 0); tapeGrp.add(line);
        for (const pz of [-1.0, 1.0]) {
            const peg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.55, 6), poleMat);
            peg.position.set(sx, 0.28, pz); tapeGrp.add(peg);
        }
    }
    root.add(tapeGrp);

    const beachedGrp = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.42, 2.55), stdMat(THREE, "#6B7478", { roughness: 0.76, metalness: 0.34 }));
    hull.position.set(0, 0.22, 0); hull.rotation.y = 0.20; beachedGrp.add(hull);
    const ramp = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.08, 0.85), stdMat(THREE, "#3E4246", { roughness: 0.8 }));
    ramp.position.set(-0.22, 0.08, -1.42); ramp.rotation.y = 0.20; beachedGrp.add(ramp);
    root.add(beachedGrp);

    function applyPose(animation) {
        flagGrp.visible = animation === "wide" || animation === "narrow" || animation === "hidden";
        flagWide.visible = animation === "wide";
        flagNarrow.visible = animation === "narrow";
        flagHidden.visible = animation === "hidden";
        tapeGrp.visible = animation === "tape";
        beachedGrp.visible = animation === "beached";
    }
    return { root, applyPose };
}

/** Floating wooden crates and steel oil drums bobbing in water. */
function buildFloatingCargo(THREE) {
    const root = new THREE.Group();
    const crateGrp = new THREE.Group();
    const wood = stdMat(THREE, "#9A7448", { roughness: 0.86 });
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.82, 1.02), wood);
    box.position.y = 0.32; crateGrp.add(box);
    const foamMat = stdMat(THREE, "#E6F4FF", { roughness: 0.35, transparent: true, opacity: 0.72 });
    const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.08, 6, 14), foamMat);
    ring1.rotation.x = Math.PI / 2; ring1.position.y = 0.06; crateGrp.add(ring1);
    root.add(crateGrp);

    const drumGrp = new THREE.Group();
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 1.18, 12), stdMat(THREE, "#B24C28", { roughness: 0.56, metalness: 0.44 }));
    drum.rotation.z = Math.PI / 2; drum.position.y = 0.28; drumGrp.add(drum);
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.08, 6, 14), foamMat);
    ring2.rotation.x = Math.PI / 2; ring2.position.y = 0.06; drumGrp.add(ring2);
    root.add(drumGrp);

    function applyPose(animation, frame) {
        crateGrp.visible = animation === "crate";
        drumGrp.visible = animation === "drum";
        const bob = frame === 0 ? 0.05 : -0.05;
        crateGrp.position.y = bob; crateGrp.rotation.z = frame === 0 ? 0.06 : -0.06;
        drumGrp.position.y = bob; drumGrp.rotation.x = frame === 0 ? 0.08 : -0.08;
    }
    return { root, applyPose };
}
