/**
 * GV87 — Procedural 3D HD PBR container box builders for all 8 cargo types x 2 eras
 * (1950s riveted steel/timber vs 2050s corrugated ISO intermodal) plus pose states:
 *   - `truck`    : flush seated ready for flatbed truck carriage (16 facings)
 *   - `deck`     : flush on ground/ship deck (4 cardinal facings at 0, 4, 8, 12)
 *   - `hanging`  : hoisted on 4 wire spreader cables & top lifting frame/hook
 *   - `floating` : tilted half-submerged, cleanly clipped at y=0 with foam waterline ring
 *   - `burst`    : buckled/open wall or doors with 3D spilled cargo on y=0
 *   - `burning`  : (tank only) scorched tank with pulsing flames & dark oil smoke
 *
 * Strictly no real company names or signs. Shielded crystal slit is cool electric blue.
 */

function makeSideTexture(THREE, spec, { slatted = false, cooled = false, shielded = false } = {}) {
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 128;
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = spec.bodyColor;
    ctx.fillRect(0, 0, 256, 128);

    const is1950 = spec.era === "1950";

    if (slatted) {
        // Dark interior backdrop visible between ventilation slats
        ctx.fillStyle = is1950 ? "#2A1E13" : "#22262A";
        ctx.fillRect(10, 12, 236, 104);
        const slatCount = is1950 ? 5 : 6;
        const step = 104 / slatCount;
        for (let i = 0; i < slatCount; i++) {
            const y = 12 + i * step;
            ctx.fillStyle = spec.bodyColor;
            ctx.fillRect(8, y, 240, step * 0.62);
            ctx.fillStyle = "rgba(0,0,0,0.22)";
            ctx.fillRect(8, y + step * 0.56, 240, 2);
            ctx.fillStyle = "rgba(255,255,255,0.12)";
            ctx.fillRect(8, y, 240, 1.5);
        }
    } else if (shielded) {
        // Heavy bolted radiation-shield plating with recessed horizontal ribs
        ctx.fillStyle = spec.trimColor;
        ctx.fillRect(0, 0, 256, 14);
        ctx.fillRect(0, 114, 256, 14);
        for (let x = 32; x < 256; x += 64) {
            ctx.fillStyle = "rgba(0,0,0,0.32)";
            ctx.fillRect(x, 12, 4, 104);
            ctx.fillStyle = "rgba(255,255,255,0.1)";
            ctx.fillRect(x + 4, 12, 2, 104);
        }
        // Subtle industrial chevron bar (no text/brands)
        ctx.fillStyle = is1950 ? "#C99A2E" : "#3A4E5E";
        ctx.fillRect(14, 98, 228, 7);
        // Recessed glowing blue viewing/vent slit
        ctx.fillStyle = "#10202C";
        ctx.fillRect(58, 52, 140, 18);
        const grad = ctx.createLinearGradient(0, 54, 0, 68);
        grad.addColorStop(0, "#1E74B8");
        grad.addColorStop(0.5, "#74DAFF");
        grad.addColorStop(1, "#1E74B8");
        ctx.fillStyle = grad;
        ctx.fillRect(62, 55, 132, 12);
    } else if (is1950) {
        // 1950s riveted steel sheet panels with shallow ribs & slight grime
        const panels = 6;
        const pw = 256 / panels;
        for (let i = 0; i < panels; i++) {
            const x = i * pw;
            ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.05)";
            ctx.fillRect(x, 0, pw, 128);
            // Vertical stiffener rib
            ctx.fillStyle = "rgba(0,0,0,0.22)";
            ctx.fillRect(x + pw - 5, 10, 3, 108);
            ctx.fillStyle = "rgba(255,255,255,0.14)";
            ctx.fillRect(x + pw - 2, 10, 2, 108);
            // Rivet line along rib & top/bottom sills
            ctx.fillStyle = "rgba(20,16,14,0.45)";
            for (let ry = 14; ry < 118; ry += 13) {
                ctx.beginPath();
                ctx.arc(x + 4, ry, 1.8, 0, Math.PI * 2);
                ctx.fill();
            }
        }
        // Bottom wooden/grime wear streak
        const g = ctx.createLinearGradient(0, 88, 0, 128);
        g.addColorStop(0, "rgba(0,0,0,0)");
        g.addColorStop(1, "rgba(38,24,14,0.34)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 88, 256, 40);
    } else {
        // 2050s deep uniform ISO corrugation
        const ribs = cooled ? 10 : 18;
        const rw = 256 / ribs;
        for (let i = 0; i < ribs; i++) {
            const x = i * rw;
            ctx.fillStyle = cooled ? "rgba(255,255,255,0.08)" : "rgba(255,255,255,0.12)";
            ctx.fillRect(x, 12, rw * 0.42, 104);
            ctx.fillStyle = cooled ? "rgba(0,0,0,0.08)" : "rgba(0,0,0,0.22)";
            ctx.fillRect(x + rw * 0.46, 12, rw * 0.42, 104);
        }
        // Subtle geometric accent band (no real logos or words)
        if (cooled) {
            ctx.fillStyle = spec.accentColor;
            ctx.fillRect(10, 92, 236, 9);
        } else {
            ctx.fillStyle = "rgba(255,255,255,0.12)";
            ctx.fillRect(10, 104, 236, 5);
        }
    }

    // Perimeter structural frame rails
    ctx.strokeStyle = spec.frameColor;
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, 246, 118);

    // 1950s rivet dots along top and bottom rails
    if (is1950) {
        ctx.fillStyle = "rgba(20,18,16,0.5)";
        for (let rx = 18; rx < 246; rx += 16) {
            ctx.beginPath(); ctx.arc(rx, 6, 1.6, 0, Math.PI * 2); ctx.fill();
            ctx.beginPath(); ctx.arc(rx, 122, 1.6, 0, Math.PI * 2); ctx.fill();
        }
    }

    const tex = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
}

function makeDoorTexture(THREE, spec) {
    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = spec.trimColor;
    ctx.fillRect(0, 0, 128, 128);
    // Double door center seam
    ctx.fillStyle = "#16181A";
    ctx.fillRect(62, 10, 4, 108);
    // Locking bars (2 vertical steel rods per door)
    ctx.fillStyle = spec.era === "1950" ? "#A6AAA8" : "#CFD6DC";
    for (const bx of [26, 48, 80, 102]) {
        ctx.fillRect(bx, 12, 3.5, 104);
        ctx.fillStyle = "#202428";
        ctx.fillRect(bx - 2, 58, 7.5, 12);
        ctx.fillStyle = spec.era === "1950" ? "#A6AAA8" : "#CFD6DC";
    }
    // Frame border
    ctx.strokeStyle = spec.frameColor;
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, 118, 118);

    const tex = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
}

function makeWoodFloorTexture(THREE, baseHex) {
    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 12) {
        ctx.fillStyle = y % 24 === 0 ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.09)";
        ctx.fillRect(0, y, 128, 10);
        ctx.fillStyle = "rgba(20,14,8,0.35)";
        ctx.fillRect(0, y + 10, 128, 2);
    }
    const tex = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
}

function createCornerCastings(THREE, mat, W, H, L) {
    const g = new THREE.Group();
    const geom = new THREE.BoxGeometry(0.14, 0.14, 0.14);
    for (const sx of [-1, 1]) {
        for (const sy of [0, 1]) {
            for (const sz of [-1, 1]) {
                const c = new THREE.Mesh(geom, mat);
                c.position.set(sx * (W / 2 - 0.04), sy === 0 ? 0.07 : H - 0.07, sz * (L / 2 - 0.04));
                g.add(c);
            }
        }
    }
    return g;
}

function createIbeam(THREE, mat, len) {
    const g = new THREE.Group();
    const flangeGeom = new THREE.BoxGeometry(0.16, 0.035, len);
    const webGeom = new THREE.BoxGeometry(0.04, 0.14, len);
    const top = new THREE.Mesh(flangeGeom, mat);
    top.position.y = 0.07;
    const bot = new THREE.Mesh(flangeGeom, mat);
    bot.position.y = -0.07;
    const web = new THREE.Mesh(webGeom, mat);
    g.add(top, bot, web);
    return g;
}

function createSpreaderRig(THREE, W, H, L) {
    const rig = new THREE.Group();
    const cableMat = new THREE.MeshStandardMaterial({ color: "#282C30", metalness: 0.72, roughness: 0.42 });
    const barMat = new THREE.MeshStandardMaterial({ color: "#C89B2E", metalness: 0.4, roughness: 0.5 });
    const hookMat = new THREE.MeshStandardMaterial({ color: "#363B42", metalness: 0.85, roughness: 0.35 });

    const topY = H + 1.02;
    const corners = [
        new THREE.Vector3(-W / 2 + 0.05, H, -L / 2 + 0.05),
        new THREE.Vector3(W / 2 - 0.05, H, -L / 2 + 0.05),
        new THREE.Vector3(-W / 2 + 0.05, H, L / 2 - 0.05),
        new THREE.Vector3(W / 2 - 0.05, H, L / 2 - 0.05)
    ];
    const barTargets = [
        new THREE.Vector3(-0.36, topY, -0.58),
        new THREE.Vector3(0.36, topY, -0.58),
        new THREE.Vector3(-0.36, topY, 0.58),
        new THREE.Vector3(0.36, topY, 0.58)
    ];

    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < 4; i++) {
        const a = corners[i];
        const b = barTargets[i];
        const dir = new THREE.Vector3().subVectors(b, a);
        const len = dir.length();
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, len, 6), cableMat);
        cyl.position.copy(a).addScaledVector(dir, 0.5);
        cyl.quaternion.setFromUnitVectors(up, dir.normalize());
        rig.add(cyl);
    }

    // Hollow industrial spreader crossbar frame (open center so cables & cargo read cleanly)
    const sideRailGeom = new THREE.BoxGeometry(0.10, 0.09, 1.24);
    for (const sx of [-0.36, 0.36]) {
        const sr = new THREE.Mesh(sideRailGeom, barMat);
        sr.position.set(sx, topY + 0.04, 0);
        rig.add(sr);
    }
    const endRailGeom = new THREE.BoxGeometry(0.82, 0.09, 0.10);
    for (const sz of [-0.57, 0, 0.57]) {
        const er = new THREE.Mesh(endRailGeom, barMat);
        er.position.set(0, topY + 0.04, sz);
        rig.add(er);
    }

    // Central lifting shackle & crane hook eye
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.24, 8), hookMat);
    stem.position.set(0, topY + 0.20, 0);
    rig.add(stem);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.04, 8, 14), hookMat);
    ring.position.set(0, topY + 0.40, 0);
    rig.add(ring);

    rig.visible = false;
    return rig;
}

function createFoamRing(THREE) {
    const group = new THREE.Group();
    const foamMat = new THREE.MeshBasicMaterial({ color: "#E6F4FA", transparent: true, opacity: 0.86, depthWrite: false });
    const wakeMat = new THREE.MeshBasicMaterial({ color: "#6EB3CC", transparent: true, opacity: 0.52, depthWrite: false });

    const outer = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.56, 20), wakeMat);
    outer.rotation.x = -Math.PI / 2;
    outer.scale.set(0.76, 1.18, 1);
    outer.position.y = 0.015;
    group.add(outer);

    const ring = new THREE.Mesh(new THREE.RingGeometry(0.82, 1.24, 20), foamMat);
    ring.rotation.x = -Math.PI / 2;
    ring.scale.set(0.74, 1.16, 1);
    ring.position.y = 0.03;
    group.add(ring);

    // Small foam blobs hugging waterline edges
    const blobGeom = new THREE.CircleGeometry(0.16, 8);
    for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2;
        const b = new THREE.Mesh(blobGeom, foamMat);
        b.rotation.x = -Math.PI / 2;
        b.position.set(Math.cos(ang) * 0.78, 0.035, Math.sin(ang) * 1.38);
        b.scale.set(0.8 + (i % 3) * 0.25, 0.7 + ((i + 1) % 3) * 0.2, 1);
        group.add(b);
    }

    group.userData.noClip = true;
    group.visible = false;
    return group;
}

function createBurningRig(THREE, H) {
    const group = new THREE.Group();
    const flameOuter = new THREE.MeshBasicMaterial({ color: "#FF5A14", transparent: true, opacity: 0.92 });
    const flameInner = new THREE.MeshBasicMaterial({ color: "#FFD238", transparent: true, opacity: 0.96 });
    const smokeMat = new THREE.MeshStandardMaterial({ color: "#222428", roughness: 1.0, metalness: 0.0, transparent: true, opacity: 0.76 });

    const flames = [];
    const smokePuffs = [];

    for (let i = 0; i < 5; i++) {
        const f = new THREE.Mesh(new THREE.ConeGeometry(0.24 - i * 0.025, 0.72 + (i % 2) * 0.22, 7), i % 2 === 0 ? flameOuter : flameInner);
        f.position.set((i - 2) * 0.16, H + 0.30, (i % 2 === 0 ? -1 : 1) * 0.22);
        group.add(f);
        flames.push(f);
    }

    for (let i = 0; i < 5; i++) {
        const s = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24 + i * 0.06, 1), smokeMat);
        s.position.set(0.05 * i, H + 0.62 + i * 0.21, -0.10 * i);
        group.add(s);
        smokePuffs.push(s);
    }

    group.userData.noClip = true;
    group.visible = false;
    return { group, flames, smokePuffs };
}

function buildBurstSpill(THREE, spec, W, H, L) {
    const spill = new THREE.Group();
    const kind = spec.kind;
    const is1950 = spec.era === "1950";

    if (kind === "steel") {
        const beamMat = new THREE.MeshStandardMaterial({ color: "#7D8892", metalness: 0.65, roughness: 0.36 });
        for (let i = 0; i < 4; i++) {
            const b = createIbeam(THREE, beamMat, 1.12);
            b.position.set(-0.30 + i * 0.20, 0.09, L / 2 + 0.06 + (i % 2) * 0.12);
            b.rotation.y = (i - 1.5) * 0.22;
            b.rotation.x = 0.04;
            spill.add(b);
        }
    } else if (kind === "ore") {
        const oreMat1 = new THREE.MeshStandardMaterial({ color: "#6B3826", roughness: 0.92, metalness: 0.15 });
        const oreMat2 = new THREE.MeshStandardMaterial({ color: "#8C5134", roughness: 0.88, metalness: 0.2 });
        for (let i = 0; i < 14; i++) {
            const ang = (i / 14) * Math.PI * 1.4 - Math.PI * 0.2;
            const r = 0.2 + (i % 4) * 0.2;
            const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.14 + (i % 3) * 0.05, 0), i % 2 === 0 ? oreMat1 : oreMat2);
            rock.position.set(Math.sin(ang) * r * 1.1, 0.09, L / 2 + 0.28 + Math.cos(ang) * r * 0.8);
            rock.rotation.set(i * 0.6, i * 0.9, i * 0.3);
            spill.add(rock);
        }
    } else if (kind === "stone") {
        const stoneMat = new THREE.MeshStandardMaterial({ color: "#A29F94", roughness: 0.94, metalness: 0.04 });
        const stoneDark = new THREE.MeshStandardMaterial({ color: "#78766E", roughness: 0.95, metalness: 0.05 });
        for (let i = 0; i < 10; i++) {
            const block = new THREE.Mesh(
                new THREE.BoxGeometry(0.24 + (i % 3) * 0.08, 0.16 + (i % 2) * 0.06, 0.22 + ((i + 1) % 3) * 0.06),
                i % 2 === 0 ? stoneMat : stoneDark
            );
            block.position.set(((i % 5) - 2) * 0.26, 0.09, L / 2 + 0.18 + Math.floor(i / 5) * 0.36);
            block.rotation.y = (i - 4.5) * 0.35;
            spill.add(block);
        }
    } else if (kind === "tank") {
        const oilMat = new THREE.MeshStandardMaterial({ color: "#15181C", roughness: 0.14, metalness: 0.35 });
        const puddle = new THREE.Mesh(new THREE.CircleGeometry(0.84, 18), oilMat);
        puddle.rotation.x = -Math.PI / 2;
        puddle.scale.set(1.12, 0.84, 1);
        puddle.position.set(0.16, 0.02, L / 2 + 0.04);
        spill.add(puddle);
        const drop = new THREE.Mesh(new THREE.CircleGeometry(0.38, 12), oilMat);
        drop.rotation.x = -Math.PI / 2;
        drop.position.set(-0.48, 0.02, L / 2 - 0.18);
        spill.add(drop);
    } else if (kind === "cooled") {
        const cartonMat = new THREE.MeshStandardMaterial({ color: "#EAECEE", roughness: 0.85 });
        const stripeMat = new THREE.MeshStandardMaterial({ color: "#4D89B2", roughness: 0.7 });
        for (let i = 0; i < 6; i++) {
            const box = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.26), i === 2 ? stripeMat : cartonMat);
            box.position.set(((i % 3) - 1) * 0.34, 0.11, L / 2 + 0.26 + Math.floor(i / 3) * 0.34);
            box.rotation.y = (i - 2.5) * 0.3;
            spill.add(box);
        }
    } else if (kind === "livestock") {
        const strawMat = new THREE.MeshStandardMaterial({ color: "#C8A756", roughness: 0.98 });
        const plankMat = new THREE.MeshStandardMaterial({ color: "#805E3A", roughness: 0.9 });
        for (let i = 0; i < 5; i++) {
            const bale = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.22), strawMat);
            bale.position.set(((i % 3) - 1) * 0.34, 0.09, L / 2 + 0.22 + Math.floor(i / 3) * 0.32);
            bale.rotation.y = (i - 2) * 0.45;
            spill.add(bale);
        }
        for (let i = 0; i < 3; i++) {
            const p = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.04, 1.05), plankMat);
            p.position.set((i - 1) * 0.32, 0.04, L / 2 + 0.32);
            p.rotation.y = (i - 1) * 0.4;
            spill.add(p);
        }
    } else if (kind === "shielded") {
        // Cracked casing & spilled glowing BLUE Cherenkovite crystal shards (strictly blue!)
        const crystalMat = new THREE.MeshStandardMaterial({
            color: "#6BD4FF",
            emissive: "#289CFF",
            emissiveIntensity: 1.5,
            roughness: 0.18,
            metalness: 0.1
        });
        const leadMat = new THREE.MeshStandardMaterial({ color: "#2D343B", metalness: 0.65, roughness: 0.55 });
        for (let i = 0; i < 6; i++) {
            const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.11 + (i % 2) * 0.05, 0), crystalMat);
            c.scale.set(0.7, 1.4, 0.7);
            c.position.set(((i % 3) - 1) * 0.28, 0.10, L / 2 + 0.24 + Math.floor(i / 3) * 0.26);
            c.rotation.set(0.6 + i * 0.4, i * 0.8, 0.4);
            spill.add(c);
        }
        const lid = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.14, 0.55), leadMat);
        lid.position.set(0.45, 0.10, L / 2 + 0.58);
        lid.rotation.set(0.22, 0.48, -0.18);
        spill.add(lid);
    } else {
        // Closed: spilled timber crates & steel drums
        const crateMat = new THREE.MeshStandardMaterial({ color: is1950 ? "#9C7546" : "#A68C64", roughness: 0.9 });
        const drumMat = new THREE.MeshStandardMaterial({ color: is1950 ? "#525C62" : "#3A6482", metalness: 0.55, roughness: 0.42 });
        for (let i = 0; i < 4; i++) {
            const c = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.28), crateMat);
            c.position.set((i - 1.5) * 0.28, 0.12, L / 2 + 0.24 + (i % 2) * 0.22);
            c.rotation.y = (i - 1.5) * 0.35;
            spill.add(c);
        }
        for (let i = 0; i < 2; i++) {
            const d = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.34, 10), drumMat);
            d.rotation.z = Math.PI / 2;
            d.rotation.y = 0.5 + i * 0.6;
            d.position.set((i === 0 ? -0.45 : 0.48), 0.12, L / 2 + 0.52);
            spill.add(d);
        }
    }

    // Swung-open damaged door flaps for boxed containers
    if (kind !== "tank") {
        const flapMat = new THREE.MeshStandardMaterial({ color: spec.trimColor, roughness: 0.72, metalness: 0.35 });
        const leftDoor = new THREE.Mesh(new THREE.BoxGeometry(W * 0.46, H * 0.88, 0.06), flapMat);
        leftDoor.position.set(-W * 0.46, H * 0.48, L / 2 + 0.24);
        leftDoor.rotation.y = -0.85;
        leftDoor.rotation.z = 0.12;
        const rightDoor = new THREE.Mesh(new THREE.BoxGeometry(W * 0.46, H * 0.88, 0.06), flapMat);
        rightDoor.position.set(W * 0.52, H * 0.44, L / 2 + 0.20);
        rightDoor.rotation.y = 0.92;
        rightDoor.rotation.z = -0.18;
        spill.add(leftDoor, rightDoor);
    }

    spill.visible = false;
    return spill;
}

export function buildContainerAsset(THREE, spec) {
    const W = 1.24;
    const H = 1.22;
    const L = 2.76;
    const is1950 = spec.era === "1950";

    const root = new THREE.Group();
    const body = new THREE.Group();
    root.add(body);

    const frameMat = new THREE.MeshStandardMaterial({ color: spec.frameColor, metalness: 0.58, roughness: 0.48 });
    const floorMat = new THREE.MeshStandardMaterial({ map: makeWoodFloorTexture(THREE, spec.floorColor), roughness: 0.88, metalness: is1950 ? 0.08 : 0.32 });

    const sideTex = makeSideTexture(THREE, spec, {
        slatted: spec.kind === "livestock",
        cooled: spec.kind === "cooled",
        shielded: spec.kind === "shielded"
    });
    const sideMat = new THREE.MeshStandardMaterial({
        map: sideTex,
        roughness: is1950 ? 0.78 : 0.52,
        metalness: spec.kind === "livestock" && is1950 ? 0.18 : 0.38
    });
    const doorMat = new THREE.MeshStandardMaterial({
        map: makeDoorTexture(THREE, spec),
        roughness: is1950 ? 0.76 : 0.5,
        metalness: 0.44
    });
    const roofMat = new THREE.MeshStandardMaterial({
        color: spec.bodyColor,
        roughness: is1950 ? 0.8 : 0.5,
        metalness: 0.36
    });

    if (spec.kind === "tank") {
        // Angle-iron (1950) or tubular steel (2050) outer cage frame
        const t = is1950 ? 0.09 : 0.08;
        const postGeom = new THREE.BoxGeometry(t, H, t);
        for (const sx of [-1, 1]) {
            for (const sz of [-1, 1]) {
                const post = new THREE.Mesh(postGeom, frameMat);
                post.position.set(sx * (W / 2 - t / 2), H / 2, sz * (L / 2 - t / 2));
                body.add(post);
            }
            const topRail = new THREE.Mesh(new THREE.BoxGeometry(t, t, L), frameMat);
            topRail.position.set(sx * (W / 2 - t / 2), H - t / 2, 0);
            const botRail = new THREE.Mesh(new THREE.BoxGeometry(t, t, L), frameMat);
            botRail.position.set(sx * (W / 2 - t / 2), t / 2, 0);
            body.add(topRail, botRail);
        }
        for (const sz of [-1, 1]) {
            const topCross = new THREE.Mesh(new THREE.BoxGeometry(W, t, t), frameMat);
            topCross.position.set(0, H - t / 2, sz * (L / 2 - t / 2));
            const botCross = new THREE.Mesh(new THREE.BoxGeometry(W, t, t), frameMat);
            botCross.position.set(0, t / 2, sz * (L / 2 - t / 2));
            body.add(topCross, botCross);
            // End diagonal braces
            const brace = new THREE.Mesh(new THREE.BoxGeometry(0.05, H * 1.15, 0.05), frameMat);
            brace.position.set(0, H / 2, sz * (L / 2 - t / 2));
            brace.rotation.z = 0.72;
            body.add(brace);
        }
        // Wooden skid floor (1950) / steel cradle base (2050)
        const base = new THREE.Mesh(new THREE.BoxGeometry(W - 0.12, 0.08, L - 0.12), floorMat);
        base.position.y = 0.08;
        body.add(base);

        // Cylindrical tank drum + domed end caps
        const tankMat = new THREE.MeshStandardMaterial({
            color: spec.bodyColor,
            metalness: is1950 ? 0.52 : 0.82,
            roughness: is1950 ? 0.48 : 0.24
        });
        const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.50, 0.50, L - 0.46, 18), tankMat);
        drum.rotation.x = Math.PI / 2;
        drum.position.set(0, 0.62, 0);
        body.add(drum);

        const capGeom = new THREE.SphereGeometry(0.50, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2);
        for (const sz of [-1, 1]) {
            const cap = new THREE.Mesh(capGeom, tankMat);
            cap.scale.set(1, 0.36, 1);
            cap.rotation.x = sz > 0 ? Math.PI / 2 : -Math.PI / 2;
            cap.position.set(0, 0.62, sz * (L / 2 - 0.23));
            body.add(cap);
        }
        // Reinforcing tank bands + top manway hatch
        const bandMat = new THREE.MeshStandardMaterial({ color: spec.accentColor, metalness: 0.6, roughness: 0.45 });
        for (const bz of [-0.72, 0, 0.72]) {
            const band = new THREE.Mesh(new THREE.TorusGeometry(0.515, 0.025, 6, 20), bandMat);
            band.position.set(0, 0.62, bz);
            body.add(band);
        }
        const hatch = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.20, 0.14, 12), bandMat);
        hatch.position.set(0, 1.14, 0);
        body.add(hatch);
    } else if (spec.kind === "steel" || spec.kind === "ore" || spec.kind === "stone") {
        // Open-top box with thick floor, 4 walls, corner posts & visible interior cargo
        const wt = 0.09;
        const floor = new THREE.Mesh(new THREE.BoxGeometry(W, 0.12, L), floorMat);
        floor.position.y = 0.06;
        body.add(floor);

        const sideGeom = new THREE.BoxGeometry(wt, H - 0.12, L);
        const leftWall = new THREE.Mesh(sideGeom, sideMat);
        leftWall.position.set(-W / 2 + wt / 2, H / 2 + 0.02, 0);
        const rightWall = new THREE.Mesh(sideGeom, sideMat);
        rightWall.position.set(W / 2 - wt / 2, H / 2 + 0.02, 0);
        body.add(leftWall, rightWall);

        const endGeom = new THREE.BoxGeometry(W, H - 0.12, wt);
        const backWall = new THREE.Mesh(endGeom, doorMat);
        backWall.position.set(0, H / 2 + 0.02, -L / 2 + wt / 2);
        const frontWall = new THREE.Mesh(endGeom, doorMat);
        frontWall.position.set(0, H / 2 + 0.02, L / 2 - wt / 2);
        body.add(backWall, frontWall);

        // Top tie-bars for 2050 open-top ISO frame
        for (const tz of [-0.65, 0.65]) {
            const tie = new THREE.Mesh(new THREE.BoxGeometry(W - 0.04, 0.045, 0.05), frameMat);
            tie.position.set(0, H - 0.02, tz);
            body.add(tie);
        }

        if (spec.kind === "steel") {
            const beamMat = new THREE.MeshStandardMaterial({ color: "#727C86", metalness: 0.78, roughness: 0.34 });
            for (let row = 0; row < 2; row++) {
                for (let col = 0; col < 4; col++) {
                    const b = createIbeam(THREE, beamMat, L - 0.32);
                    b.position.set(-0.34 + col * 0.225, 0.80 + row * 0.20, 0);
                    body.add(b);
                }
            }
        } else if (spec.kind === "ore") {
            const oreDark = new THREE.MeshStandardMaterial({ color: "#683524", roughness: 0.92, metalness: 0.16 });
            const oreCopper = new THREE.MeshStandardMaterial({ color: "#9C5A38", roughness: 0.85, metalness: 0.24 });
            const baseMound = new THREE.Mesh(new THREE.BoxGeometry(W - 0.22, 0.82, L - 0.22), oreDark);
            baseMound.position.y = 0.56;
            body.add(baseMound);
            for (let i = 0; i < 16; i++) {
                const rock = new THREE.Mesh(
                    new THREE.DodecahedronGeometry(0.18 + (i % 3) * 0.06, 0),
                    i % 3 === 0 ? oreCopper : oreDark
                );
                rock.position.set(((i % 4) - 1.5) * 0.24, 0.96 + (i % 3) * 0.08, (Math.floor(i / 4) - 1.5) * 0.56);
                rock.rotation.set(i * 0.5, i * 0.8, i * 0.2);
                body.add(rock);
            }
        } else {
            const stLight = new THREE.MeshStandardMaterial({ color: "#B2AEA2", roughness: 0.94, metalness: 0.03 });
            const stMid = new THREE.MeshStandardMaterial({ color: "#8B887E", roughness: 0.95, metalness: 0.04 });
            const bed = new THREE.Mesh(new THREE.BoxGeometry(W - 0.22, 0.78, L - 0.22), stMid);
            bed.position.y = 0.54;
            body.add(bed);
            for (let i = 0; i < 12; i++) {
                const blk = new THREE.Mesh(
                    new THREE.BoxGeometry(0.32 + (i % 2) * 0.08, 0.22 + (i % 3) * 0.06, 0.42 + ((i + 1) % 2) * 0.12),
                    i % 2 === 0 ? stLight : stMid
                );
                blk.position.set(((i % 3) - 1) * 0.28, 0.98 + (i % 2) * 0.10, (Math.floor(i / 3) - 1.5) * 0.58);
                blk.rotation.y = (i % 4 - 1.5) * 0.14;
                body.add(blk);
            }
        }
    } else {
        // Enclosed box (closed, cooled, livestock, shielded)
        const boxMats = [sideMat, sideMat, roofMat, floorMat, doorMat, doorMat];
        const hull = new THREE.Mesh(new THREE.BoxGeometry(W, H, L), boxMats);
        hull.position.y = H / 2;
        body.add(hull);

        if (spec.kind === "closed") {
            // Subtle raised roof ribs
            const ribMat = new THREE.MeshStandardMaterial({ color: spec.trimColor, roughness: 0.7, metalness: 0.42 });
            for (let rz = -1.05; rz <= 1.06; rz += 0.35) {
                const r = new THREE.Mesh(new THREE.BoxGeometry(W - 0.12, 0.035, 0.06), ribMat);
                r.position.set(0, H + 0.015, rz);
                body.add(r);
            }
        } else if (spec.kind === "cooled") {
            // Mounted refrigeration louver unit on front end (-Z)
            const unitMat = new THREE.MeshStandardMaterial({ color: is1950 ? "#7E8992" : "#3E4D5B", metalness: 0.55, roughness: 0.4 });
            const fanMat = new THREE.MeshStandardMaterial({ color: "#232930", metalness: 0.65, roughness: 0.38 });
            const unit = new THREE.Mesh(new THREE.BoxGeometry(W * 0.84, H * 0.72, 0.20), unitMat);
            unit.position.set(0, H * 0.56, -L / 2 - 0.09);
            body.add(unit);
            const grille = new THREE.Mesh(new THREE.BoxGeometry(W * 0.58, 0.32, 0.04), fanMat);
            grille.position.set(0, H * 0.66, -L / 2 - 0.19);
            body.add(grille);
            // Smooth white insulated roof rail
            const cap = new THREE.Mesh(new THREE.BoxGeometry(W - 0.08, 0.04, L - 0.08), roofMat);
            cap.position.y = H + 0.02;
            body.add(cap);
        } else if (spec.kind === "livestock") {
            // Subtle raised ventilation hood / twin-deck seam bar
            const railMat = new THREE.MeshStandardMaterial({ color: spec.frameColor, roughness: 0.7, metalness: 0.4 });
            const midBar = new THREE.Mesh(new THREE.BoxGeometry(W + 0.04, 0.06, L + 0.02), railMat);
            midBar.position.y = H * 0.5;
            body.add(midBar);
            const hatch = new THREE.Mesh(new THREE.BoxGeometry(W * 0.44, 0.08, L * 0.55), railMat);
            hatch.position.y = H + 0.04;
            body.add(hatch);
        } else if (spec.kind === "shielded") {
            // Heavy bolted corner bumpers + raised blue-lit dorsal vent slit (strictly blue!)
            const collarMat = new THREE.MeshStandardMaterial({ color: spec.frameColor, metalness: 0.72, roughness: 0.38 });
            const slitMat = new THREE.MeshStandardMaterial({
                color: "#72DAFF",
                emissive: "#2CA4FF",
                emissiveIntensity: 1.5,
                roughness: 0.2
            });
            for (const rz of [-0.75, 0, 0.75]) {
                const fin = new THREE.Mesh(new THREE.BoxGeometry(W + 0.08, H + 0.06, 0.14), collarMat);
                fin.position.set(0, H / 2 + 0.02, rz);
                body.add(fin);
            }
            const topSlit = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, L * 0.62), slitMat);
            topSlit.position.set(0, H + 0.055, 0);
            body.add(topSlit);
            for (const sx of [-1, 1]) {
                const sideSlit = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.12, L * 0.52), slitMat);
                sideSlit.position.set(sx * (W / 2 + 0.015), H * 0.52, 0);
                body.add(sideSlit);
            }
        }
    }

    body.add(createCornerCastings(THREE, frameMat, W, H, L));

    const spreader = createSpreaderRig(THREE, W, H, L);
    body.add(spreader);

    const foamRing = createFoamRing(THREE);
    root.add(foamRing);

    const spill = buildBurstSpill(THREE, spec, W, H, L);
    body.add(spill);

    const burning = spec.kind === "tank" ? createBurningRig(THREE, H) : null;
    if (burning) root.add(burning.group);

    // Horizontal world-space clip plane keeps y >= 0 when floating half-submerged
    const clipPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const clippableMats = [];
    body.traverse((o) => {
        if (!o.isMesh) return;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) {
            if (m && !clippableMats.includes(m)) clippableMats.push(m);
        }
    });

    function setWaterClip(enabled) {
        for (const m of clippableMats) {
            m.clippingPlanes = enabled ? [clipPlane] : [];
            m.needsUpdate = true;
        }
    }

    function applyPose(animation, frameIndex = 0, totalFrames = 1) {
        const t = totalFrames > 1 ? frameIndex / (totalFrames - 1) : 0;
        // Reset transform & overlays
        body.position.set(0, 0, 0);
        body.rotation.set(0, 0, 0);
        spreader.visible = false;
        foamRing.visible = false;
        spill.visible = false;
        if (burning) burning.group.visible = false;
        setWaterClip(false);

        if (animation === "truck") {
            // Slight chassis deck offset so box visually sits above ground plane
            body.position.y = 0.08;
        } else if (animation === "deck") {
            body.position.y = 0;
        } else if (animation === "hanging") {
            body.position.y = 0.42;
            spreader.visible = true;
        } else if (animation === "floating") {
            const wave = Math.sin(t * Math.PI * 2);
            body.position.y = -0.34 + wave * 0.05;
            body.rotation.x = 0.22 + wave * 0.04;
            body.rotation.z = 0.16 - wave * 0.03;
            foamRing.visible = true;
            foamRing.scale.setScalar(1.0 + wave * 0.05);
            setWaterClip(true);
        } else if (animation === "burst") {
            body.rotation.z = 0.08;
            body.rotation.x = 0.04;
            spill.visible = true;
        } else if (animation === "burning" && burning) {
            burning.group.visible = true;
            const pulse = Math.sin(t * Math.PI * 2);
            burning.flames.forEach((fl, i) => {
                const s = 0.85 + 0.28 * Math.sin(t * Math.PI * 2 + i * 1.1);
                fl.scale.set(1, s, 1);
                fl.position.y = H + 0.28 + (s - 1) * 0.18;
            });
            burning.smokePuffs.forEach((sm, i) => {
                sm.position.y = H + 0.58 + i * 0.19 + ((t + i * 0.18) % 1) * 0.20;
                sm.position.x = 0.05 * i + pulse * 0.04;
                sm.scale.setScalar(0.82 + i * 0.07 + pulse * 0.04);
            });
        }
    }

    function updateClipping() {
        clipPlane.set(new THREE.Vector3(0, 1, 0), 0);
    }

    return { root, applyPose, updateClipping };
}
