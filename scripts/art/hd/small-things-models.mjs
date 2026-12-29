/**
 * GV56 — Procedural Three.js 1950s PBR builders for small street & garden
 * props (`art/shared/n-small-<slug>/`).
 *
 * Strictly 1947–1956 realistic materials (wood, wattle, galvanized steel, wire
 * mesh, cast iron, brick, fieldstone, mudbrick, canvas, burlap, ceramic).
 * Zero team colour (`team: false`), zero real brands/logos/royal ciphers,
 * zero red-cross / red-crescent emblems.
 *
 * Straight 1-tile fence and wall segments span symmetrically along X from
 * `-HALF_SPAN` to `+HALF_SPAN` (`±1.45` world units) so adjacent tiles kiss
 * flush and a `flat` crushed panel fits between two standing `whole` ones.
 */
import { SMALL_THINGS_SPAN } from "./small-things-catalog.mjs";

const HALF = SMALL_THINGS_SPAN / 2; // 1.45

function m(THREE, color, roughness = 0.86, metalness = 0.06, emissive = 0x000000, emissiveIntensity = 0) {
    return new THREE.MeshStandardMaterial({ color, roughness, metalness, emissive, emissiveIntensity });
}

function box(THREE, p, w, h, d, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    p.add(mesh);
    return mesh;
}

function cyl(THREE, p, rt, rb, h, segs, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, segs), mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    p.add(mesh);
    return mesh;
}

function sph(THREE, p, r, mat, x = 0, y = 0, z = 0, sy = 1) {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), mat);
    mesh.scale.set(1, sy, 1);
    mesh.position.set(x, y, z);
    p.add(mesh);
    return mesh;
}

function snowCap(THREE, p, w, d, x, y, z, mat) {
    box(THREE, p, w, 0.09, d, mat, x, y, z);
}

function paletteFor(THREE, climate) {
    const isDesert = climate === "desert";
    const isWinter = climate === "winter";
    return {
        isDesert,
        isWinter,
        wood: m(THREE, isDesert ? "#9B805A" : isWinter ? "#6B5848" : "#7A5838", 0.90),
        darkWood: m(THREE, isDesert ? "#6E583E" : isWinter ? "#4A3D34" : "#4E3826", 0.92),
        picket: m(THREE, isDesert ? "#C7B28E" : isWinter ? "#8C857A" : "#B8A582", 0.88),
        wattle: m(THREE, isDesert ? "#B59C68" : isWinter ? "#6E5D46" : "#876C42", 0.94),
        stone: m(THREE, isDesert ? "#B8A482" : isWinter ? "#7C8288" : "#7A7770", 0.94),
        stoneDark: m(THREE, isDesert ? "#8F7C5E" : isWinter ? "#5A6066" : "#5B5852", 0.94),
        brick: m(THREE, isDesert ? "#B07A58" : isWinter ? "#7A453B" : "#8E4B3E", 0.90),
        mortar: m(THREE, isDesert ? "#C8B89A" : "#9E9A90", 0.94),
        mud: m(THREE, "#C2A174", 0.96),
        iron: m(THREE, isWinter ? "#3E444C" : "#383C42", 0.54, 0.65),
        galv: m(THREE, "#8B939A", 0.45, 0.72),
        wire: m(THREE, "#6D7378", 0.50, 0.68),
        brass: m(THREE, "#C49E3C", 0.32, 0.78),
        canvas: m(THREE, isDesert ? "#D8C6A2" : isWinter ? "#8E928C" : "#8A9278", 0.92),
        cream: m(THREE, "#E6DFCB", 0.88),
        red: m(THREE, isDesert ? "#A84A36" : "#9C342E", 0.82),
        blue: m(THREE, "#3E6282", 0.82),
        green: m(THREE, "#4D6D44", 0.84),
        ochre: m(THREE, "#C79634", 0.82),
        snow: m(THREE, "#EDF2F5", 0.90),
        water: m(THREE, "#4A8FB8", 0.22, 0.14),
        spray: m(THREE, "#B2E4FC", 0.25, 0.05),
        glassLit: m(THREE, "#FFE2A4", 0.25, 0.1, 0xffc864, 1.35),
        glassDark: m(THREE, "#4A5258", 0.28, 0.25),
        burlap: m(THREE, "#A8936C", 0.95),
        soil: m(THREE, isDesert ? "#B99A6E" : isWinter ? "#6E6A64" : "#5D4F3C", 0.96)
    };
}

function buildFenceSegment(THREE, parent, style, variant, pal, span, offsetX = 0, offsetZ = 0, rotY = 0) {
    const g = new THREE.Group();
    g.position.set(offsetX, 0, offsetZ);
    g.rotation.y = rotY;
    const h = style === "wire" ? 1.15 : style === "wattle" ? 1.05 : variant === "rail" ? 0.95 : 1.02;

    if (style === "wood") {
        // End posts flush at ±span/2 so neighboring tiles kiss cleanly
        for (const sx of [-span / 2 + 0.08, span / 2 - 0.08]) {
            box(THREE, g, 0.16, h + 0.1, 0.16, pal.darkWood, sx, (h + 0.1) / 2, 0);
        }
        if (variant === "rail") {
            box(THREE, g, span, 0.10, 0.08, pal.wood, 0, 0.36, 0);
            box(THREE, g, span, 0.10, 0.08, pal.wood, 0, 0.78, 0);
            box(THREE, g, 0.14, h + 0.06, 0.14, pal.darkWood, 0, (h + 0.06) / 2, 0);
        } else if (variant === "board") {
            box(THREE, g, span - 0.04, h - 0.06, 0.08, pal.wood, 0, (h - 0.06) / 2 + 0.03, 0);
            for (let i = -3; i <= 3; i++) {
                box(THREE, g, 0.04, h - 0.04, 0.11, pal.darkWood, i * (span / 8), h / 2, 0);
            }
        } else {
            box(THREE, g, span, 0.08, 0.08, pal.darkWood, 0, 0.32, -0.02);
            box(THREE, g, span, 0.08, 0.08, pal.darkWood, 0, 0.72, -0.02);
            const n = 9;
            for (let i = 0; i < n; i++) {
                const px = -span / 2 + 0.22 + (i * (span - 0.44)) / (n - 1);
                box(THREE, g, 0.13, h - 0.04, 0.05, pal.picket, px, h / 2, 0.03);
            }
        }
        if (pal.isWinter) snowCap(THREE, g, span, 0.20, 0, h + 0.05, 0, pal.snow);
    } else if (style === "wire") {
        for (const sx of [-span / 2 + 0.07, 0, span / 2 - 0.07]) {
            cyl(THREE, g, 0.05, 0.06, h + 0.08, 6, variant === "farm" ? pal.darkWood : pal.iron, sx, (h + 0.08) / 2, 0);
        }
        // Horizontal wire strands & diamond ribs
        const strands = variant === "farm" ? 4 : 5;
        for (let i = 0; i < strands; i++) {
            const wy = 0.22 + (i * (h - 0.24)) / (strands - 1);
            box(THREE, g, span, 0.035, 0.035, pal.wire, 0, wy, 0);
        }
        const diagCount = variant === "farm" ? 4 : 8;
        for (let i = 0; i < diagCount; i++) {
            const dx = -span / 2 + (i + 0.5) * (span / diagCount);
            box(THREE, g, 0.03, h * 0.9, 0.03, pal.wire, dx, h * 0.5, 0, 0, 0, i % 2 === 0 ? 0.52 : -0.52);
        }
        if (pal.isWinter) snowCap(THREE, g, span * 0.9, 0.10, 0, h + 0.02, 0, pal.snow);
    } else {
        // Wattle woven panel
        for (const sx of [-span / 2 + 0.08, -span / 6, span / 6, span / 2 - 0.08]) {
            cyl(THREE, g, 0.055, 0.065, h + 0.08, 6, pal.darkWood, sx, (h + 0.08) / 2, 0);
        }
        const rows = 6;
        for (let r = 0; r < rows; r++) {
            const ry = 0.14 + r * ((h - 0.18) / (rows - 1));
            box(THREE, g, span - 0.04, 0.11, 0.08, r % 2 === 0 ? pal.wattle : pal.wood, 0, ry, r % 2 === 0 ? 0.02 : -0.02);
        }
        if (pal.isWinter) snowCap(THREE, g, span, 0.18, 0, h + 0.05, 0, pal.snow);
    }
    parent.add(g);
    return g;
}

function buildWallSegment(THREE, parent, style, pal, span, offsetX = 0, offsetZ = 0, rotY = 0) {
    const g = new THREE.Group();
    g.position.set(offsetX, 0, offsetZ);
    g.rotation.y = rotY;
    const h = style === "mud" ? 0.98 : style === "brick" ? 0.95 : 0.88;
    const th = style === "mud" ? 0.44 : 0.36;

    if (style === "stone") {
        // Dry stone interlocking courses
        box(THREE, g, span, h - 0.10, th, pal.stone, 0, (h - 0.10) / 2, 0);
        for (let i = -3; i <= 3; i++) {
            box(THREE, g, span / 7.2, 0.24, th + 0.05, i % 2 === 0 ? pal.stoneDark : pal.stone, i * (span / 7.2), 0.22, 0);
            box(THREE, g, span / 6.8, 0.22, th + 0.06, i % 2 === 0 ? pal.stone : pal.stoneDark, i * (span / 7.2) + 0.04, 0.56, 0);
        }
        box(THREE, g, span + 0.02, 0.14, th + 0.08, pal.stoneDark, 0, h - 0.07, 0);
    } else if (style === "brick") {
        box(THREE, g, span, h - 0.08, th, pal.brick, 0, (h - 0.08) / 2, 0);
        for (const px of [-span / 2 + 0.18, span / 2 - 0.18]) {
            box(THREE, g, 0.40, h + 0.08, th + 0.10, pal.brick, px, (h + 0.08) / 2, 0);
            box(THREE, g, 0.48, 0.10, th + 0.16, pal.mortar, px, h + 0.10, 0);
        }
        box(THREE, g, span, 0.09, th + 0.08, pal.mortar, 0, h - 0.04, 0);
    } else {
        // Mudbrick adobe wall with rounded crest
        box(THREE, g, span, h - 0.14, th, pal.mud, 0, (h - 0.14) / 2, 0);
        cyl(THREE, g, th * 0.52, th * 0.52, span, 8, pal.mud, 0, h - 0.14, 0, 0, 0, Math.PI / 2);
        for (const px of [-span / 2 + 0.22, span / 2 - 0.22]) {
            box(THREE, g, 0.42, h + 0.04, th + 0.06, pal.mud, px, (h + 0.04) / 2, 0);
        }
    }
    if (pal.isWinter) snowCap(THREE, g, span, th + 0.10, 0, h + 0.06, 0, pal.snow);
    parent.add(g);
    return g;
}

function buildRubbleLine(THREE, parent, matA, matB, span, snow = null) {
    for (let i = 0; i < 9; i++) {
        const x = -span / 2 + 0.22 + (i * (span - 0.44)) / 8;
        const z = ((i * 37) % 11 - 5) * 0.06;
        const s = 0.20 + ((i * 19) % 5) * 0.05;
        box(THREE, parent, s * 1.4, s * 0.55, s, i % 2 === 0 ? matA : matB, x, s * 0.25, z, 0.1, i * 0.7, 0.08);
    }
    if (snow) snowCap(THREE, parent, span * 0.65, 0.34, 0, 0.12, 0, snow);
}

function addSprayJet(THREE, parent, pal, frame, total, baseY = 0.9, height = 1.65) {
    const phase = (frame / Math.max(1, total)) * Math.PI * 2;
    const h = height * (0.86 + 0.18 * Math.sin(phase));
    cyl(THREE, parent, 0.16, 0.09, h, 8, pal.water, 0, baseY + h * 0.5, 0);
    for (let i = 0; i < 6; i++) {
        const a = phase + (i / 6) * Math.PI * 2;
        const spread = 0.26 + 0.12 * Math.sin(phase + i);
        sph(THREE, parent, 0.13, pal.spray, Math.cos(a) * spread, baseY + h - 0.15 + 0.12 * Math.cos(phase + i), Math.sin(a) * spread, 1.1);
        sph(THREE, parent, 0.09, pal.water, Math.cos(a) * spread * 1.9, baseY + 0.35 + ((i + frame) % 3) * 0.28, Math.sin(a) * spread * 1.9);
    }
    cyl(THREE, parent, 0.85, 0.90, 0.04, 12, pal.water, 0, 0.02, 0);
}

export function buildSmallThingAsset(THREE, materials, spec) {
    const root = new THREE.Group();
    const stateGroup = new THREE.Group();
    root.add(stateGroup);

    function rebuild(anim, frame, totalFrames) {
        while (stateGroup.children.length > 0) stateGroup.remove(stateGroup.children[0]);
        const pal = paletteFor(THREE, spec.climate);
        const k = spec.kind;
        const v = spec.variant;

        // 1–3. Straight fences (wood / wire / wattle)
        if (k === "fence-wood" || k === "fence-wire" || k === "fence-wattle") {
            const style = k.slice("fence-".length);
            const g = new THREE.Group();
            buildFenceSegment(THREE, g, style, v, pal, SMALL_THINGS_SPAN);
            if (anim === "bent") {
                g.rotation.x = 0.58;
                g.position.z = 0.18;
            } else if (anim === "flat") {
                g.rotation.x = Math.PI / 2 - 0.08;
                g.position.y = 0.07;
                g.position.z = 0.12;
                // Add a few snapped splinters
                for (let i = -1; i <= 1; i++) {
                    box(THREE, stateGroup, 0.45, 0.06, 0.10, pal.darkWood, i * 0.72, 0.04, -0.35 + i * 0.1, 0, i * 0.5, 0);
                }
            }
            stateGroup.add(g);
            return;
        }

        // Fence gates (with `open` state)
        if (k === "fence-wood-gate" || k === "fence-wire-gate" || k === "fence-wattle-gate") {
            const style = k.replace("fence-", "").replace("-gate", "");
            const hingeLeft = -HALF + 0.34;
            const hingeRight = HALF - 0.34;
            // Fixed stub posts
            for (const sx of [-HALF + 0.16, HALF - 0.16]) {
                box(THREE, stateGroup, 0.30, 1.24, 0.24, pal.darkWood, sx, 0.62, 0);
            }
            const leafSpan = SMALL_THINGS_SPAN - 0.68;
            const leaf = new THREE.Group();
            leaf.position.set(hingeLeft, 0, 0);
            buildFenceSegment(THREE, leaf, style, v, pal, leafSpan, leafSpan / 2, 0);
            if (anim === "open") {
                leaf.rotation.y = -1.25;
            } else if (anim === "bent") {
                leaf.rotation.y = -0.35;
                leaf.rotation.x = 0.52;
            } else if (anim === "flat") {
                leaf.rotation.x = Math.PI / 2 - 0.08;
                leaf.position.y = 0.08;
                leaf.rotation.z = 0.14;
            }
            stateGroup.add(leaf);
            if (anim === "whole" || anim === "open") {
                // Small iron latch bar on right post
                box(THREE, stateGroup, 0.18, 0.08, 0.12, pal.iron, hingeRight, 0.72, 0.14);
            }
            return;
        }

        // Fence corners (L-join +X and +Z)
        if (k === "fence-wood-corner" || k === "fence-wire-corner" || k === "fence-wattle-corner") {
            const style = k.replace("fence-", "").replace("-corner", "");
            const arm = new THREE.Group();
            buildFenceSegment(THREE, arm, style, v, pal, HALF, HALF / 2, 0, 0);
            buildFenceSegment(THREE, arm, style, v, pal, HALF, 0, HALF / 2, -Math.PI / 2);
            box(THREE, arm, 0.22, 1.22, 0.22, pal.darkWood, 0, 0.61, 0);
            if (anim === "bent") {
                arm.rotation.x = 0.42;
                arm.rotation.z = -0.25;
            } else if (anim === "flat") {
                arm.rotation.x = Math.PI / 2 - 0.08;
                arm.position.y = 0.08;
            }
            stateGroup.add(arm);
            return;
        }

        // 4. Low 1-tile walls + corners
        if (k === "wall-stone" || k === "wall-brick" || k === "wall-mud") {
            const style = k.slice("wall-".length);
            const wallMat = style === "brick" ? pal.brick : style === "mud" ? pal.mud : pal.stone;
            const trimMat = style === "brick" ? pal.mortar : style === "mud" ? pal.stoneDark : pal.stoneDark;
            if (anim === "whole") {
                buildWallSegment(THREE, stateGroup, style, pal, SMALL_THINGS_SPAN);
            } else if (anim === "bent") {
                buildWallSegment(THREE, stateGroup, style, pal, SMALL_THINGS_SPAN * 0.34, -HALF + SMALL_THINGS_SPAN * 0.17);
                buildWallSegment(THREE, stateGroup, style, pal, SMALL_THINGS_SPAN * 0.34, HALF - SMALL_THINGS_SPAN * 0.17);
                buildRubbleLine(THREE, stateGroup, wallMat, trimMat, SMALL_THINGS_SPAN * 0.52, pal.isWinter ? pal.snow : null);
            } else {
                buildRubbleLine(THREE, stateGroup, wallMat, trimMat, SMALL_THINGS_SPAN, pal.isWinter ? pal.snow : null);
                // Stub stones at ends to hint at join
                for (const sx of [-HALF + 0.16, HALF - 0.16]) {
                    box(THREE, stateGroup, 0.28, 0.34, 0.36, wallMat, sx, 0.17, 0);
                }
            }
            return;
        }
        if (k === "wall-stone-corner" || k === "wall-brick-corner" || k === "wall-mud-corner") {
            const style = k.replace("wall-", "").replace("-corner", "");
            const wallMat = style === "brick" ? pal.brick : style === "mud" ? pal.mud : pal.stone;
            if (anim === "whole") {
                buildWallSegment(THREE, stateGroup, style, pal, HALF, HALF / 2, 0, 0);
                buildWallSegment(THREE, stateGroup, style, pal, HALF, 0, HALF / 2, -Math.PI / 2);
                box(THREE, stateGroup, 0.44, 1.04, 0.44, wallMat, 0, 0.52, 0);
                if (pal.isWinter) snowCap(THREE, stateGroup, 0.48, 0.48, 0, 1.07, 0, pal.snow);
            } else if (anim === "bent") {
                buildWallSegment(THREE, stateGroup, style, pal, HALF * 0.65, HALF * 0.62, 0, 0);
                buildRubbleLine(THREE, stateGroup, wallMat, pal.stoneDark, HALF * 0.9, pal.isWinter ? pal.snow : null);
            } else {
                buildRubbleLine(THREE, stateGroup, wallMat, pal.stoneDark, SMALL_THINGS_SPAN * 0.85, pal.isWinter ? pal.snow : null);
            }
            return;
        }

        // 5. Lamp posts, signposts & telegraph poles
        if (k === "lamppost") {
            const g = new THREE.Group();
            const poleMat = v === "concrete" ? pal.stone : pal.iron;
            cyl(THREE, g, 0.18, 0.24, 0.55, 8, poleMat, 0, 0.275, 0);
            cyl(THREE, g, 0.08, 0.12, 3.3, 8, poleMat, 0, 2.2, 0);
            // Swan-neck bracket + shade + bulb
            box(THREE, g, 0.62, 0.08, 0.08, poleMat, 0.28, 3.82, 0);
            cyl(THREE, g, 0.28, 0.12, 0.22, 8, poleMat, 0.56, 3.68, 0);
            sph(THREE, g, 0.13, anim === "whole" ? pal.glassLit : pal.glassDark, 0.56, 3.55, 0);
            if (pal.isWinter) snowCap(THREE, g, 0.48, 0.48, 0.56, 3.83, 0, pal.snow);
            if (anim === "bent") {
                g.rotation.z = -0.46;
            } else if (anim === "flat") {
                g.position.set(-1.35, 0.16, 0);
                g.rotation.z = -Math.PI / 2 + 0.06;
            }
            stateGroup.add(g);
            return;
        }
        if (k === "signpost") {
            const g = new THREE.Group();
            cyl(THREE, g, 0.09, 0.12, 2.9, 8, v === "road" ? pal.iron : pal.darkWood, 0, 1.45, 0);
            box(THREE, g, 1.35, 0.24, 0.08, pal.cream, 0.52, 2.55, 0);
            box(THREE, g, 1.05, 0.22, 0.08, pal.cream, -0.38, 2.22, 0.06, 0, 0.55, 0);
            box(THREE, g, 0.85, 0.06, 0.10, pal.blue, 0.48, 2.55, 0.02);
            if (pal.isWinter) snowCap(THREE, g, 1.30, 0.14, 0.52, 2.70, 0, pal.snow);
            if (anim === "bent") g.rotation.z = -0.42;
            else if (anim === "flat") { g.position.set(-1.1, 0.14, 0); g.rotation.z = -Math.PI / 2 + 0.05; }
            stateGroup.add(g);
            return;
        }
        if (k === "telegraph-pole") {
            const g = new THREE.Group();
            cyl(THREE, g, 0.11, 0.16, 4.1, 8, pal.darkWood, 0, 2.05, 0);
            box(THREE, g, 1.9, 0.12, 0.12, pal.wood, 0, 3.65, 0);
            for (const ix of [-0.78, -0.26, 0.26, 0.78]) {
                cyl(THREE, g, 0.055, 0.065, 0.18, 6, pal.cream, ix, 3.78, 0);
            }
            if (pal.isWinter) snowCap(THREE, g, 1.9, 0.18, 0, 3.74, 0, pal.snow);
            if (anim === "bent") {
                g.rotation.z = -0.38;
            } else if (anim === "flat") {
                g.position.set(-1.8, 0.16, -0.15);
                g.rotation.z = -Math.PI / 2 + 0.05;
                // Downed telegraph wires coiled on ground
                for (let i = 0; i < 3; i++) {
                    box(THREE, stateGroup, 2.4, 0.03, 0.03, pal.iron, 0.4, 0.04, 0.35 + i * 0.28, 0, 0.22 * i - 0.2, 0);
                }
            }
            stateGroup.add(g);
            return;
        }

        // 6. Stalls & carts
        if (k === "stall") {
            const g = new THREE.Group();
            for (const sx of [-1.05, 1.05]) {
                for (const sz of [-0.58, 0.58]) {
                    box(THREE, g, 0.10, sz > 0 ? 1.55 : 1.85, 0.10, pal.darkWood, sx, sz > 0 ? 0.77 : 0.92, sz);
                }
            }
            box(THREE, g, 2.2, 0.62, 0.95, pal.wood, 0, 0.31, 0.06);
            box(THREE, g, 2.35, 0.08, 1.15, pal.cream, 0, 0.66, 0.06);
            // Striped awning
            const c2 = v === "spice" ? pal.ochre : v === "cloth" ? pal.blue : pal.red;
            for (let i = 0; i < 6; i++) {
                box(THREE, g, 0.42, 0.08, 1.55, i % 2 === 0 ? c2 : pal.cream, -1.05 + i * 0.42, 1.72, 0, 0.18, 0, 0);
            }
            if (anim === "whole") {
                for (let i = 0; i < 3; i++) {
                    box(THREE, g, 0.44, 0.16, 0.50, pal.darkWood, -0.64 + i * 0.64, 0.78, 0.08);
                    sph(THREE, g, 0.13, i === 0 ? pal.red : i === 1 ? pal.ochre : pal.green, -0.64 + i * 0.64, 0.92, 0.08);
                }
            }
            if (pal.isWinter) snowCap(THREE, g, 2.45, 1.45, 0, 1.80, 0, pal.snow);
            if (anim === "bent") { g.rotation.x = 0.45; g.rotation.z = -0.18; g.position.z = 0.15; }
            else if (anim === "flat") {
                g.scale.set(1.05, 0.18, 1.05);
                g.position.y = 0.06;
                // Spilled goods rolling around
                sph(THREE, stateGroup, 0.12, pal.red, 1.1, 0.12, 0.55);
                sph(THREE, stateGroup, 0.12, pal.ochre, -0.9, 0.12, 0.72);
            }
            stateGroup.add(g);
            return;
        }
        if (k === "cart") {
            const g = new THREE.Group();
            box(THREE, g, 1.65, 0.42, 1.05, pal.wood, 0, 0.62, 0);
            for (const sz of [-0.58, 0.58]) {
                cyl(THREE, g, 0.36, 0.36, 0.10, 10, pal.darkWood, 0, 0.38, sz, Math.PI / 2, 0, 0);
                cyl(THREE, g, 0.09, 0.09, 0.14, 6, pal.iron, 0, 0.38, sz, Math.PI / 2, 0, 0);
            }
            // Pull shafts
            for (const sz of [-0.34, 0.34]) {
                box(THREE, g, 1.05, 0.08, 0.08, pal.darkWood, 1.25, 0.48, sz, 0, 0, -0.08);
            }
            if (v === "sacks") {
                sph(THREE, g, 0.34, pal.burlap, -0.35, 0.92, 0, 0.7);
                sph(THREE, g, 0.30, pal.burlap, 0.30, 0.90, 0.1, 0.7);
            } else if (v === "firewood") {
                for (let i = 0; i < 4; i++) cyl(THREE, g, 0.10, 0.10, 0.95, 6, pal.darkWood, -0.35 + i * 0.22, 0.90, 0, Math.PI / 2, 0, 0);
            } else {
                box(THREE, g, 0.55, 0.34, 0.62, pal.darkWood, -0.35, 0.95, 0);
                box(THREE, g, 0.48, 0.28, 0.55, pal.picket, 0.32, 0.92, 0);
            }
            if (pal.isWinter) snowCap(THREE, g, 1.55, 0.95, 0, 1.06, 0, pal.snow);
            if (anim === "bent") { g.rotation.x = 0.55; g.position.z = 0.12; }
            else if (anim === "flat") { g.scale.set(1.08, 0.20, 1.08); g.position.y = 0.08; }
            stateGroup.add(g);
            return;
        }

        // 7. Tables & chairs + Benches
        if (k === "table-chairs") {
            const g = new THREE.Group();
            const topMat = v === "tea" ? pal.brass : pal.cream;
            cyl(THREE, g, 0.62, 0.62, 0.08, 12, topMat, 0, 0.72, 0);
            cyl(THREE, g, 0.07, 0.09, 0.70, 6, pal.iron, 0, 0.35, 0);
            cyl(THREE, g, 0.28, 0.32, 0.06, 8, pal.iron, 0, 0.03, 0);
            for (const sx of [-0.92, 0.92]) {
                box(THREE, g, 0.38, 0.06, 0.38, pal.wood, sx, 0.44, 0);
                box(THREE, g, 0.06, 0.44, 0.38, pal.iron, sx + (sx > 0 ? 0.18 : -0.18), 0.66, 0);
                box(THREE, g, 0.36, 0.42, 0.36, pal.iron, sx, 0.21, 0);
            }
            if (pal.isWinter) snowCap(THREE, g, 1.10, 1.10, 0, 0.79, 0, pal.snow);
            if (anim === "bent") { g.rotation.x = 0.58; g.rotation.z = 0.22; }
            else if (anim === "flat") { g.scale.set(1.12, 0.20, 1.12); g.position.y = 0.06; }
            stateGroup.add(g);
            return;
        }
        if (k === "bench") {
            const g = new THREE.Group();
            const seatMat = v === "stone" ? pal.stone : pal.wood;
            box(THREE, g, 1.95, 0.10, 0.48, seatMat, 0, 0.46, 0);
            if (v !== "stone") {
                box(THREE, g, 1.95, 0.38, 0.09, seatMat, 0, 0.78, -0.22, -0.18, 0, 0);
            }
            for (const sx of [-0.76, 0.76]) {
                box(THREE, g, 0.14, 0.44, 0.46, v === "stone" ? pal.stoneDark : pal.iron, sx, 0.22, 0);
            }
            if (pal.isWinter) snowCap(THREE, g, 1.92, 0.46, 0, 0.54, 0.02, pal.snow);
            if (anim === "bent") { g.rotation.x = 0.62; g.rotation.z = -0.16; }
            else if (anim === "flat") { g.rotation.x = Math.PI / 2 - 0.08; g.position.y = 0.10; }
            stateGroup.add(g);
            return;
        }

        // 8. Bins, letter boxes, crates & barrels
        if (k === "bin") {
            const g = new THREE.Group();
            const body = v === "wire" ? pal.wire : pal.galv;
            cyl(THREE, g, 0.30, 0.24, 0.78, 10, body, 0, 0.39, 0);
            cyl(THREE, g, 0.33, 0.33, 0.08, 10, v === "wire" ? pal.iron : pal.galv, 0, 0.80, 0);
            if (pal.isWinter) snowCap(THREE, g, 0.56, 0.56, 0, 0.87, 0, pal.snow);
            if (anim === "bent") { g.rotation.z = -0.52; g.position.y = 0.06; }
            else if (anim === "flat") { g.rotation.z = -Math.PI / 2; g.scale.set(0.55, 1.0, 1.15); g.position.y = 0.16; }
            stateGroup.add(g);
            return;
        }
        if (k === "letterbox") {
            const g = new THREE.Group();
            if (v === "post") {
                cyl(THREE, g, 0.06, 0.07, 0.92, 6, pal.iron, 0, 0.46, 0);
                box(THREE, g, 0.38, 0.48, 0.30, pal.red, 0, 1.05, 0);
                box(THREE, g, 0.22, 0.06, 0.05, pal.iron, 0, 1.14, 0.15);
            } else {
                cyl(THREE, g, 0.24, 0.26, 1.24, 12, pal.red, 0, 0.62, 0);
                cyl(THREE, g, 0.28, 0.26, 0.12, 12, pal.red, 0, 1.26, 0);
                box(THREE, g, 0.24, 0.06, 0.06, pal.iron, 0, 1.04, 0.23);
            }
            if (pal.isWinter) snowCap(THREE, g, 0.46, 0.46, 0, 1.35, 0, pal.snow);
            if (anim === "bent") g.rotation.z = -0.45;
            else if (anim === "flat") { g.rotation.z = -Math.PI / 2; g.position.y = 0.22; }
            stateGroup.add(g);
            return;
        }
        if (k === "crate") {
            const g = new THREE.Group();
            const matA = v === "slatted" ? pal.picket : pal.wood;
            box(THREE, g, 0.86, 0.72, 0.86, matA, 0, 0.36, 0);
            box(THREE, g, 0.90, 0.10, 0.90, pal.darkWood, 0, 0.68, 0);
            box(THREE, g, 0.90, 0.10, 0.90, pal.darkWood, 0, 0.08, 0);
            if (pal.isWinter) snowCap(THREE, g, 0.84, 0.84, 0, 0.76, 0, pal.snow);
            if (anim === "bent") { g.rotation.x = 0.32; g.rotation.z = -0.28; g.position.y = 0.12; }
            else if (anim === "flat") { g.scale.set(1.22, 0.16, 1.18); g.position.y = 0.05; }
            stateGroup.add(g);
            return;
        }
        if (k === "barrel") {
            const g = new THREE.Group();
            const body = v === "steel" ? pal.blue : pal.wood;
            const hoop = v === "steel" ? pal.iron : pal.darkWood;
            cyl(THREE, g, 0.30, 0.30, 0.92, 10, body, 0, 0.46, 0);
            for (const hy of [0.16, 0.46, 0.76]) cyl(THREE, g, 0.325, 0.325, 0.06, 10, hoop, 0, hy, 0);
            if (pal.isWinter) snowCap(THREE, g, 0.56, 0.56, 0, 0.95, 0, pal.snow);
            if (anim === "bent") { g.rotation.z = -0.68; g.position.y = 0.10; }
            else if (anim === "flat") { g.rotation.z = -Math.PI / 2; g.scale.set(0.50, 1.0, 1.18); g.position.y = 0.16; }
            stateGroup.add(g);
            return;
        }

        // 9. Hydrants & water troughs
        if (k === "hydrant") {
            const g = new THREE.Group();
            const body = v === "brass" ? pal.brass : pal.red;
            cyl(THREE, g, 0.20, 0.24, 0.88, 10, body, 0, 0.44, 0);
            cyl(THREE, g, 0.24, 0.20, 0.16, 10, body, 0, 0.90, 0);
            cyl(THREE, g, 0.08, 0.08, 0.62, 8, pal.iron, 0, 0.60, 0, 0, 0, Math.PI / 2);
            if (pal.isWinter) snowCap(THREE, g, 0.42, 0.42, 0, 1.01, 0, pal.snow);
            if (anim === "bent") g.rotation.z = -0.45;
            else if (anim === "spray") {
                g.rotation.z = -0.58;
                addSprayJet(THREE, stateGroup, pal, frame, totalFrames, 0.42, 1.95);
            } else if (anim === "flat") {
                g.rotation.z = -Math.PI / 2 + 0.06;
                g.position.y = 0.16;
                cyl(THREE, stateGroup, 0.72, 0.76, 0.04, 10, pal.water, 0.1, 0.02, 0.1);
            }
            stateGroup.add(g);
            return;
        }
        if (k === "trough") {
            const g = new THREE.Group();
            const body = v === "galvanized" ? pal.galv : v === "clay" ? pal.mud : pal.stone;
            box(THREE, g, 1.85, 0.56, 0.82, body, 0, 0.28, 0);
            box(THREE, g, 1.62, 0.12, 0.60, pal.water, 0, 0.52, 0);
            if (pal.isWinter) snowCap(THREE, g, 1.86, 0.18, 0, 0.59, -0.34, pal.snow);
            if (anim === "bent") { g.rotation.x = 0.42; g.position.z = 0.12; }
            else if (anim === "spray") {
                g.rotation.x = 0.30;
                addSprayJet(THREE, stateGroup, pal, frame, totalFrames, 0.38, 1.5);
            } else if (anim === "flat") {
                g.scale.set(1.06, 0.26, 1.15);
                g.position.y = 0.08;
                cyl(THREE, stateGroup, 0.95, 1.0, 0.04, 12, pal.water, 0, 0.02, 0.1);
            }
            stateGroup.add(g);
            return;
        }

        // 10. Washing lines, tents, sheds & bicycles
        if (k === "washing-line") {
            const g = new THREE.Group();
            const sway = anim === "whole" ? Math.sin((frame / Math.max(1, totalFrames)) * Math.PI * 2) * 0.12 : 0;
            for (const sx of [-1.15, 1.15]) {
                cyl(THREE, g, 0.06, 0.07, 1.95, 6, pal.darkWood, sx, 0.97, 0);
                box(THREE, g, 0.10, 0.08, 0.65, pal.darkWood, sx, 1.85, 0);
            }
            box(THREE, g, 2.30, 0.03, 0.03, pal.iron, 0, 1.82, 0);
            const colors = v === "bright" ? [pal.ochre, pal.red, pal.blue, pal.cream] : v === "wool" ? [pal.stoneDark, pal.red, pal.blue, pal.cream] : [pal.cream, pal.blue, pal.cream, pal.green];
            for (let i = 0; i < 4; i++) {
                box(THREE, g, 0.42, 0.62, 0.06, colors[i], -0.78 + i * 0.52, 1.48, sway * (i % 2 === 0 ? 1 : -1), sway, 0, 0);
            }
            if (pal.isWinter) snowCap(THREE, g, 2.30, 0.12, 0, 1.89, 0, pal.snow);
            if (anim === "bent") g.rotation.z = -0.36;
            else if (anim === "flat") { g.rotation.x = Math.PI / 2 - 0.08; g.position.y = 0.07; }
            stateGroup.add(g);
            return;
        }
        if (k === "tent") {
            const g = new THREE.Group();
            const tMat = v === "stripe" ? pal.cream : pal.canvas;
            const halfL = 1.05;
            const halfW = 0.88;
            const hPeak = 1.18;
            const geom = new THREE.BufferGeometry();
            const verts = new Float32Array([
                // Left slope (+Z)
                -halfL, 0, halfW,   halfL, 0, halfW,   halfL, hPeak, 0,
                -halfL, 0, halfW,   halfL, hPeak, 0,   -halfL, hPeak, 0,
                // Right slope (-Z)
                halfL, 0, -halfW,   -halfL, 0, -halfW, -halfL, hPeak, 0,
                halfL, 0, -halfW,   -halfL, hPeak, 0,  halfL, hPeak, 0,
                // Front gable (+X)
                halfL, 0, halfW,    halfL, 0, -halfW,  halfL, hPeak, 0,
                // Back gable (-X)
                -halfL, 0, -halfW,  -halfL, 0, halfW,  -halfL, hPeak, 0
            ]);
            geom.setAttribute("position", new THREE.BufferAttribute(verts, 3));
            geom.computeVertexNormals();
            g.add(new THREE.Mesh(geom, tMat));
            // Ridge pole & dark entrance flap
            cyl(THREE, g, 0.04, 0.04, halfL * 2 + 0.14, 6, pal.darkWood, 0, hPeak + 0.02, 0, 0, 0, Math.PI / 2);
            box(THREE, g, 0.05, 0.72, 0.34, pal.darkWood, halfL + 0.01, 0.36, 0);
            if (v === "stripe") {
                // Red horizontal awning stripe along both slopes
                box(THREE, g, halfL * 2 + 0.02, 0.16, 0.06, pal.red, 0, 0.56, halfW * 0.52, -0.62, 0, 0);
                box(THREE, g, halfL * 2 + 0.02, 0.16, 0.06, pal.red, 0, 0.56, -halfW * 0.52, 0.62, 0, 0);
            }
            if (pal.isWinter) snowCap(THREE, g, halfL * 2, 0.58, 0, hPeak + 0.01, 0, pal.snow);
            if (anim === "bent") { g.scale.set(1.04, 0.62, 1.08); g.rotation.z = -0.18; }
            else if (anim === "flat") { g.scale.set(1.18, 0.12, 1.22); g.position.y = 0.05; }
            stateGroup.add(g);
            return;
        }
        if (k === "shed") {
            const g = new THREE.Group();
            const wall = v === "iron" ? pal.galv : pal.wood;
            const roof = v === "iron" ? pal.iron : pal.darkWood;
            box(THREE, g, 2.1, 1.68, 1.75, wall, 0, 0.84, 0);
            box(THREE, g, 2.32, 0.12, 1.98, roof, 0, 1.78, 0, 0.12, 0, 0);
            box(THREE, g, 0.66, 1.28, 0.08, pal.darkWood, 0, 0.64, 0.88);
            box(THREE, g, 0.42, 0.38, 0.08, pal.glassDark, 0.66, 1.05, 0.88);
            if (pal.isWinter) snowCap(THREE, g, 2.32, 1.96, 0, 1.88, 0, pal.snow);
            if (anim === "bent") { g.rotation.z = -0.22; g.rotation.x = 0.16; }
            else if (anim === "flat") {
                g.scale.set(1.16, 0.14, 1.16);
                g.position.y = 0.08;
                box(THREE, stateGroup, 1.2, 0.08, 0.55, roof, 0.45, 0.22, -0.35, 0.25, 0.3, -0.2);
            }
            stateGroup.add(g);
            return;
        }
        if (k === "bicycle") {
            const g = new THREE.Group();
            const frameMat = v === "carrier" ? pal.blue : pal.green;
            for (const wx of [-0.52, 0.52]) {
                cyl(THREE, g, 0.30, 0.30, 0.07, 12, pal.iron, wx, 0.30, 0, Math.PI / 2, 0, 0);
                cyl(THREE, g, 0.20, 0.20, 0.09, 10, pal.soil, wx, 0.30, 0, Math.PI / 2, 0, 0);
            }
            box(THREE, g, 0.72, 0.07, 0.07, frameMat, 0, 0.56, 0);
            box(THREE, g, 0.07, 0.52, 0.07, frameMat, 0.32, 0.58, 0, 0, 0, 0.22);
            box(THREE, g, 0.08, 0.08, 0.48, pal.iron, 0.38, 0.86, 0);
            box(THREE, g, 0.24, 0.08, 0.16, pal.darkWood, -0.18, 0.74, 0);
            if (v === "carrier") box(THREE, g, 0.38, 0.24, 0.42, pal.wood, 0.48, 0.68, 0);
            if (pal.isWinter) snowCap(THREE, g, 0.36, 0.16, -0.18, 0.80, 0, pal.snow);
            if (anim === "bent") { g.rotation.x = 0.75; g.position.y = 0.08; }
            else if (anim === "flat") { g.rotation.x = Math.PI / 2; g.scale.set(1.06, 1.0, 0.55); g.position.y = 0.06; }
            stateGroup.add(g);
            return;
        }

        // 11. Loose flying debris (8-frame tumble)
        if (k === "debris") {
            const t = frame / Math.max(1, totalFrames);
            const angle = t * Math.PI * 2;
            const matMap = {
                wood: [pal.wood, pal.darkWood, pal.picket],
                masonry: [pal.stone, pal.brick, pal.mortar],
                goods: [pal.red, pal.ochre, pal.burlap],
                metal: [pal.iron, pal.galv, pal.wire]
            };
            const mats = matMap[v] || matMap.wood;
            for (let i = 0; i < 4; i++) {
                const a = angle + (i * Math.PI) / 2;
                const r = 0.38 + (i % 2) * 0.28;
                const y = 0.35 + 0.55 * Math.abs(Math.sin(angle + i * 1.1));
                const s = 0.18 + (i % 3) * 0.08;
                box(THREE, stateGroup, v === "wood" ? s * 2.1 : s * 1.3, s * 0.6, s, mats[i % mats.length], Math.cos(a) * r, y, Math.sin(a) * r, a * 1.2, a, a * 0.7);
            }
        }
    }

    rebuild("whole", 0, 1);
    return { root, applyPose: rebuild };
}
