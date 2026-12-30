/**
 * Shared 1950s parametric 3D HD PBR airfield modular part builders (B20/GV48).
 *
 * Parts:
 *  - `runway-piece`    (3x3, flat drivable E-W runway extension, chasing edge lamps)
 *  - `airfield-hangar` (4x3, arched/netted/thin-shell aircraft hangar + interior glow)
 *  - `open-stand`      (2x2, concrete/netted-earth/alloy dispersal stand)
 *  - `bomb-store`      (2x2, earth-bermed/sandbagged/curbed fuel & bomb magazine)
 *  - `control-tower`   (1x1, brick/timber/ivory auxiliary flying-control tower)
 *  - `helipad`         (2x2, UNCC concrete / GEC raised alloy rotor pad, windsock)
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

function factionStyle(faction) {
    if (faction === "factionB") {
        return {
            key: "b",
            seed: 4100,
            slab: "#9E8762",
            slabEdge: "#776343",
            wall: "#786646",
            wallDark: "#53452E",
            accent: "#D98A36",
            metal: "#4B4438",
            lamp: "#FF9F38",
            stripe: "#E6DEC8",
            roof: "#6E5F42"
        };
    }
    if (faction === "factionC") {
        return {
            key: "c",
            seed: 4200,
            slab: "#697178",
            slabEdge: "#4A5158",
            wall: "#DED8C8",
            wallDark: "#9FA4A8",
            accent: "#C87643",
            metal: "#3E4750",
            lamp: "#7CE8B4",
            stripe: "#ECEAE2",
            roof: "#D4CEC0"
        };
    }
    return {
        key: "a",
        seed: 4000,
        slab: "#88867D",
        slabEdge: "#6A6860",
        wall: "#5D6649",
        wallDark: "#3F4633",
        accent: "#6FB1E4",
        metal: "#2E3338",
        lamp: "#FFB347",
        stripe: "#EAE7DC",
        roof: "#596248"
    };
}

function createRunwayTileMaterial(THREE, style) {
    const size = 512;
    const rng = seededRng(style.seed + 11);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = style.slabEdge;
    ctx.fillRect(0, 0, size, size);

    const padY = Math.round(size * 0.14);
    const stripH = size - padY * 2;
    ctx.fillStyle = style.slab;
    ctx.fillRect(0, padY, size, stripH);

    if (style.key === "a") {
        // Poured concrete expansion joints
        ctx.strokeStyle = "rgba(42,40,36,0.34)";
        ctx.lineWidth = 3;
        for (let i = 0; i <= 4; i++) {
            const p = Math.round((size / 4) * i);
            ctx.beginPath();
            ctx.moveTo(p, 0);
            ctx.lineTo(p, size);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(0, p);
            ctx.lineTo(size, p);
            ctx.stroke();
        }
    } else if (style.key === "c") {
        // Bolted alloy Marston mat perforations
        ctx.strokeStyle = "rgba(35,42,50,0.45)";
        ctx.lineWidth = 2;
        for (let x = 0; x < size; x += 32) {
            ctx.beginPath();
            ctx.moveTo(x, padY);
            ctx.lineTo(x, padY + stripH);
            ctx.stroke();
        }
        ctx.fillStyle = "rgba(25,30,36,0.38)";
        for (let y = padY + 12; y < padY + stripH - 8; y += 24) {
            for (let x = 10; x < size; x += 32) {
                ctx.fillRect(x, y, 12, 6);
            }
        }
    } else {
        // Rolled desert earth grit & tyre tracks
        for (let i = 0; i < 2600; i++) {
            ctx.fillStyle = rng() > 0.5 ? "rgba(222,202,162,0.18)" : "rgba(62,48,30,0.22)";
            ctx.fillRect(rng() * size, rng() * size, 3, 3);
        }
        ctx.fillStyle = "rgba(66,52,34,0.26)";
        ctx.fillRect(0, size * 0.38, size, 12);
        ctx.fillRect(0, size * 0.60, size, 12);
    }

    // Crisp runway edge stripes & centreline dashes (run edge-to-edge for seamless joins)
    ctx.fillStyle = style.stripe;
    if (style.key !== "b") {
        ctx.fillRect(0, padY + 12, size, 9);
        ctx.fillRect(0, padY + stripH - 21, size, 9);
    }
    const cy = size * 0.5;
    for (let x = 18; x < size - 18; x += 84) {
        ctx.fillRect(x, cy - 8, 48, 16);
    }

    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map, roughness: style.key === "c" ? 0.68 : 0.94, metalness: style.key === "c" ? 0.36 : 0.04 });
}

function createHelipadMaterial(THREE, style) {
    const size = 256;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = style.key === "c" ? "#545C64" : "#80827B";
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = style.key === "c" ? "#E8E6DC" : "#E6B832";
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size * 0.36, 0, Math.PI * 2);
    ctx.stroke();

    // Bold painted H inside ring
    ctx.fillStyle = style.key === "c" ? "#ECEAE2" : "#F0C946";
    ctx.fillRect(size * 0.34, size * 0.28, 18, size * 0.44);
    ctx.fillRect(size * 0.66 - 18, size * 0.28, 18, size * 0.44);
    ctx.fillRect(size * 0.34, size * 0.46, size * 0.32, 20);

    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map, roughness: 0.86, metalness: style.key === "c" ? 0.25 : 0.05 });
}

function makeScaffold(THREE, materials, w, d, h, seed) {
    const g = new THREE.Group();
    const mat = materials.createMetalMaterial("#C89B2E", { seed, roughness: 0.5, metalness: 0.52 });
    const hw = w * 0.44;
    const hd = d * 0.43;
    for (const sx of [-hw, hw]) {
        for (const sz of [-hd, hd]) {
            const p = new THREE.Mesh(new THREE.BoxGeometry(0.06, h, 0.06), mat);
            p.position.set(sx, h * 0.5, sz);
            g.add(p);
        }
    }
    for (const hy of [0.22, h - 0.08]) {
        for (const sz of [-hd, hd]) {
            const b = new THREE.Mesh(new THREE.BoxGeometry(hw * 2, 0.045, 0.045), mat);
            b.position.set(0, hy, sz);
            g.add(b);
        }
        for (const sx of [-hw, hw]) {
            const b = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, hd * 2), mat);
            b.position.set(sx, hy, 0);
            g.add(b);
        }
    }
    return g;
}

function makeRubble(THREE, materials, w, d, seed, color = "#6C6A64") {
    const g = new THREE.Group();
    const matA = materials.createArmorMaterial(color, { seed, seamCount: 1, rivetDensity: 0, wear: 0.65 });
    const matB = materials.createMetalMaterial("#34383C", { seed: seed + 1, roughness: 0.72, metalness: 0.4 });
    const rng = seededRng(seed + 7);
    for (let i = 0; i < 6; i++) {
        const sx = 0.25 + rng() * (w * 0.26);
        const sy = 0.08 + rng() * 0.16;
        const sz = 0.22 + rng() * (d * 0.24);
        const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), i % 2 === 0 ? matA : matB);
        m.position.set((rng() - 0.5) * w * 0.55, sy * 0.5, (rng() - 0.5) * d * 0.55);
        m.rotation.set(0.04, (rng() - 0.5) * 0.9, 0.05);
        g.add(m);
    }
    return g;
}

export function buildAirfieldPart(THREE, materials, { kind, faction = "factionA" }) {
    const style = factionStyle(faction);
    const { markTeam } = materials;

    const wallMat = materials.createArmorMaterial(style.wall, { seed: style.seed + 1, seamCount: 2, rivetDensity: 0.28, wear: 0.38 });
    const wallDark = materials.createArmorMaterial(style.wallDark, { seed: style.seed + 2, seamCount: 2, rivetDensity: 0.2, wear: 0.46 });
    const accentMat = materials.createArmorMaterial(style.accent, { seed: style.seed + 3, seamCount: 1, rivetDensity: 0.12, wear: 0.22 });
    const metalMat = materials.createMetalMaterial(style.metal, { seed: style.seed + 4, roughness: 0.48, metalness: 0.68 });
    const concreteMat = materials.createArmorMaterial(style.slab, { seed: style.seed + 5, seamCount: 2, rivetDensity: 0.06, wear: 0.38 });
    const roofMat = materials.createArmorMaterial(style.roof, { seed: style.seed + 6, seamCount: 2, rivetDensity: 0.22, wear: 0.40 });
    const glassMat = new THREE.MeshStandardMaterial({ color: "#3E5F72", roughness: 0.2, metalness: 0.48 });
    const darkMat = new THREE.MeshStandardMaterial({ color: "#1A1D1B", roughness: 0.95 });
    const earthBerm = materials.createArmorMaterial("#6D654E", { seed: style.seed + 9, seamCount: 1, rivetDensity: 0, wear: 0.72 });
    const fuelYellow = materials.createArmorMaterial("#CFA12C", { seed: style.seed + 10, seamCount: 1, rivetDensity: 0.1, wear: 0.35 });
    const sockOrange = new THREE.MeshStandardMaterial({ color: "#E05B2B", roughness: 0.78 });
    const sockWhite = new THREE.MeshStandardMaterial({ color: "#F2EFE6", roughness: 0.8 });

    const lampMats = [];
    const emissiveMats = [];
    const baseEmissiveIntensities = new Map();
    const addLampMat = (hex, intensity = 1.2) => {
        const m = new THREE.MeshStandardMaterial({
            color: "#FFE8B8",
            emissive: hex,
            emissiveIntensity: intensity,
            roughness: 0.2
        });
        lampMats.push(m);
        emissiveMats.push(m);
        baseEmissiveIntensities.set(m, intensity);
        return m;
    };

    let widthTiles = 3;
    let heightTiles = 3;
    let scaffoldH = 0.8;
    let animate = () => {};

    const root = new THREE.Group();
    const zScaleGroup = new THREE.Group();
    zScaleGroup.scale.set(1, 1, Z_DEPTH_SCALE);
    root.add(zScaleGroup);

    const body = new THREE.Group();
    zScaleGroup.add(body);

    if (kind === "runway-piece") {
        widthTiles = 3;
        heightTiles = 3;
        scaffoldH = 0.55;
        const padMat = createRunwayTileMaterial(THREE, style);
        const slab = new THREE.Mesh(new THREE.BoxGeometry(2.99, 0.06, 2.94), padMat);
        slab.position.set(0, 0.03, 0);
        zScaleGroup.add(slab);

        for (const lx of [-1.02, 0, 1.02]) {
            for (const lz of [-1.18, 1.18]) {
                const lm = addLampMat(style.lamp, 1.25);
                if (style.key === "b") {
                    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.085, 0.14, 8), wallDark);
                    drum.position.set(lx, 0.11, lz);
                    body.add(drum);
                } else {
                    const box = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.06, 0.11), metalMat);
                    box.position.set(lx, 0.08, lz);
                    body.add(box);
                }
                const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.048, 7, 6), lm);
                bulb.position.set(lx, style.key === "b" ? 0.20 : 0.14, lz);
                body.add(bulb);
            }
        }
        animate = (mode, f) => {
            for (let i = 0; i < lampMats.length; i++) {
                const col = Math.floor(i / 2);
                lampMats[i].emissiveIntensity = mode === "active"
                    ? (col === (f % 3) ? 2.6 : 0.7)
                    : mode === "idle" ? 1.15 : 0.15;
            }
        };
    } else if (kind === "airfield-hangar") {
        widthTiles = 4;
        heightTiles = 3;
        scaffoldH = 1.45;
        const pad = new THREE.Mesh(new THREE.BoxGeometry(3.88, 0.08, 2.86), concreteMat);
        pad.position.set(0, 0.04, 0);
        zScaleGroup.add(pad);

        const hanW = 3.24;
        const hanD = 2.08;
        const hanR = 0.92;
        for (const sx of [-hanW * 0.5 + 0.12, hanW * 0.5 - 0.12]) {
            const stem = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.56, hanD), style.key === "b" ? wallDark : concreteMat);
            stem.position.set(sx, 0.36, -0.14);
            body.add(stem);
        }
        const archGeo = new THREE.CylinderGeometry(hanR, hanR, hanW, 18, 1, true, 0, Math.PI);
        archGeo.rotateZ(Math.PI * 0.5);
        const roof = new THREE.Mesh(archGeo, roofMat);
        roof.position.set(0, 0.56, -0.14);
        roof.scale.set(1, 0.88, hanD / (hanR * 2));
        body.add(roof);

        for (const rx of [-1.52, -0.5, 0.5, 1.52]) {
            const isEnd = Math.abs(rx) > 1.4;
            const rib = new THREE.Mesh(new THREE.TorusGeometry(hanR + 0.02, isEnd ? 0.065 : 0.038, 6, 18, Math.PI), isEnd ? accentMat : wallDark);
            rib.rotation.y = Math.PI * 0.5;
            rib.position.set(rx, 0.56, -0.14);
            rib.scale.set(hanD / (hanR * 2), 0.88, 1);
            if (isEnd) markTeam(rib);
            body.add(rib);
        }
        const interior = new THREE.Mesh(new THREE.BoxGeometry(hanW - 0.44, 0.84, 0.10), darkMat);
        interior.position.set(0, 0.48, 0.72);
        body.add(interior);
        const bayLamp = addLampMat("#FFD074", 1.55);
        const glow = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.12, 0.06), bayLamp);
        glow.position.set(0, 0.86, 0.76);
        body.add(glow);
        for (const sx of [-1.18, 1.18]) {
            const door = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.82, 0.08), wallMat);
            door.position.set(sx, 0.48, 0.88);
            body.add(door);
        }
        animate = (mode, f) => {
            bayLamp.emissiveIntensity = mode === "active" ? (f % 2 === 0 ? 2.2 : 1.4) : mode === "idle" ? 1.3 : 0.15;
        };
    } else if (kind === "open-stand") {
        widthTiles = 2;
        heightTiles = 2;
        scaffoldH = 0.65;
        const pad = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.07, 1.92), concreteMat);
        pad.position.set(0, 0.035, 0);
        zScaleGroup.add(pad);
        // Painted dispersal T-line
        const barA = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.02, 0.08), fuelYellow);
        barA.position.set(0, 0.08, -0.18);
        body.add(barA);
        const barB = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.02, 1.18), fuelYellow);
        barB.position.set(0, 0.08, 0.12);
        body.add(barB);
        if (style.key === "b") {
            // Timber posts + perforated camo canopy strip
            for (const [px, pz] of [[-0.82, -0.82], [0.82, -0.82], [-0.82, 0.82], [0.82, 0.82]]) {
                const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.72, 6), wallDark);
                post.position.set(px, 0.40, pz);
                body.add(post);
            }
            const net = new THREE.Mesh(new THREE.BoxGeometry(1.70, 0.04, 1.70), new THREE.MeshStandardMaterial({ color: "#8C7B53", roughness: 0.96, transparent: true, opacity: 0.72 }));
            net.position.set(0, 0.76, 0);
            body.add(net);
        }
        // Wheel chocks & small tie-down bollard
        for (const cx of [-0.62, 0.62]) {
            const box = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.18), accentMat);
            box.position.set(cx, 0.14, -0.74);
            markTeam(box);
            body.add(box);
        }
        const lm = addLampMat(style.lamp, 1.1);
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.055, 7, 6), lm);
        lamp.position.set(-0.78, 0.18, 0.76);
        body.add(lamp);
    } else if (kind === "bomb-store") {
        widthTiles = 2;
        heightTiles = 2;
        scaffoldH = 0.95;
        const pad = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.07, 1.92), concreteMat);
        pad.position.set(0, 0.035, 0);
        zScaleGroup.add(pad);
        // Earth blast berms flanking west, east & north sides
        for (const [bx, bz, bw, bd] of [[-0.78, 0, 0.28, 1.62], [0.78, 0, 0.28, 1.62], [0, -0.76, 1.56, 0.28]]) {
            const berm = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.56, bd), earthBerm);
            berm.position.set(bx, 0.32, bz);
            body.add(berm);
        }
        // Cradled yellow avgas tank + munition bunker door
        const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.96, 12), fuelYellow);
        tank.rotation.z = Math.PI * 0.5;
        tank.position.set(0, 0.34, -0.22);
        body.add(tank);
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.10, 0.52), accentMat);
        stripe.position.set(0, 0.54, -0.22);
        markTeam(stripe);
        body.add(stripe);
        // Stacked bomb/ammo crates
        for (const [cx, cz] of [[-0.28, 0.36], [0.24, 0.36]]) {
            const crate = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 0.30), wallDark);
            crate.position.set(cx, 0.18, cz);
            body.add(crate);
        }
        const warnLamp = addLampMat("#FF5A30", 1.35);
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 7, 6), warnLamp);
        bulb.position.set(0.68, 0.66, -0.76);
        body.add(bulb);
        animate = (mode, f) => {
            warnLamp.emissiveIntensity = mode === "active" ? (f % 2 === 0 ? 2.4 : 0.7) : 1.1;
        };
    } else if (kind === "control-tower") {
        widthTiles = 1;
        heightTiles = 1;
        scaffoldH = 1.9;
        const pad = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.08, 0.92), concreteMat);
        pad.position.set(0, 0.04, 0);
        zScaleGroup.add(pad);
        const base = new THREE.Mesh(new THREE.BoxGeometry(0.58, 1.05, 0.58), style.key === "b" ? wallDark : wallMat);
        base.position.set(0, 0.58, 0);
        body.add(base);
        const gallery = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.08, 0.74), concreteMat);
        gallery.position.set(0, 1.14, 0);
        body.add(gallery);
        const cab = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.32, 0.62), glassMat);
        cab.position.set(0, 1.34, 0);
        body.add(cab);
        const roof = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.08, 0.76), accentMat);
        roof.position.set(0, 1.54, 0);
        markTeam(roof);
        body.add(roof);
        const spin = new THREE.Group();
        spin.position.set(0, 1.66, 0);
        body.add(spin);
        const bGreen = addLampMat("#48E87C", 1.8);
        const bAmber = addLampMat("#FFA824", 1.8);
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.06), metalMat);
        spin.add(bar);
        const g1 = new THREE.Mesh(new THREE.SphereGeometry(0.048, 7, 6), bGreen);
        g1.position.set(-0.12, 0, 0);
        spin.add(g1);
        const g2 = new THREE.Mesh(new THREE.SphereGeometry(0.048, 7, 6), bAmber);
        g2.position.set(0.12, 0, 0);
        spin.add(g2);
        animate = (mode, f, total) => {
            spin.rotation.y = (f / Math.max(1, total)) * Math.PI * 2;
            void mode;
        };
    } else if (kind === "helipad") {
        widthTiles = 2;
        heightTiles = 2;
        scaffoldH = 0.85;
        const padMat = createHelipadMaterial(THREE, style);
        const deck = new THREE.Mesh(new THREE.BoxGeometry(1.90, style.key === "c" ? 0.16 : 0.08, 1.90), padMat);
        deck.position.set(0, style.key === "c" ? 0.08 : 0.04, 0);
        zScaleGroup.add(deck);

        // Corner edge lamps + small fuel manifold
        for (const [lx, lz] of [[-0.82, -0.82], [0.82, -0.82], [-0.82, 0.82], [0.82, 0.82]]) {
            const lm = addLampMat(style.key === "c" ? "#5DF29A" : "#FFC44A", 1.3);
            const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.052, 7, 6), lm);
            bulb.position.set(lx, style.key === "c" ? 0.20 : 0.12, lz);
            body.add(bulb);
        }
        const hoseBox = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.20), accentMat);
        hoseBox.position.set(-0.62, style.key === "c" ? 0.28 : 0.20, -0.76);
        markTeam(hoseBox);
        body.add(hoseBox);
        // Striped windsock
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.026, 0.86, 6), metalMat);
        pole.position.set(0.76, 0.50, -0.76);
        body.add(pole);
        const sock = new THREE.Group();
        sock.position.set(0.76, 0.90, -0.76);
        body.add(sock);
        for (let i = 0; i < 3; i++) {
            const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.055 - i * 0.01, 0.062 - i * 0.01, 0.11, 7), i % 2 === 0 ? sockOrange : sockWhite);
            seg.rotation.z = Math.PI * 0.5;
            seg.position.set(-0.08 - i * 0.11, 0, 0);
            sock.add(seg);
        }
        animate = (mode, f, total) => {
            sock.rotation.y = 0.25 + Math.sin((f / Math.max(1, total)) * Math.PI * 2) * 0.22;
            void mode;
        };
    }

    const scaffold = makeScaffold(THREE, materials, widthTiles, heightTiles, scaffoldH, style.seed + 50);
    zScaleGroup.add(scaffold);

    const minSpan = Math.min(widthTiles, heightTiles);
    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [0, scaffoldH * 0.35, 0, Math.min(0.34, minSpan * 0.22), false],
        [minSpan * 0.16, 0.16, minSpan * 0.14, Math.min(0.28, minSpan * 0.18), true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = makeRubble(THREE, materials, widthTiles, heightTiles, style.seed + 70, style.slab);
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
                    animateMotion: animate
                },
                anim,
                frameIdx,
                totalFrames
            );
        }
    };
}
