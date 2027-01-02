/**
 * GV131 — 3D HD PBR models for the 17 solid GV28 pollution & cleanup sheets:
 *   People: masked-walker, coughing-adult, hand-on-wall, family-suitcases, inspector
 *   Town (overhead 3/4 oblique): washing-line, shutters, waiting-room (queue outside door!)
 *   Cleanup & Nature: filter-unit, tall-chimney, measuring-post, trees-decline (RA02-style!),
 *                     stone-figure, parked-vehicle-rust (1950s pontoon sedan)
 *   Water & Coast: dead-fish (zero blood!), floating-barrier, beach-cleanup
 */
import {
    createBuilder,
    build1950Sedan,
    buildPerson,
    posePerson,
    addSuitcase,
    makeRng,
    phaseOf,
    tOf
} from "./gv131Helpers.mjs";

function buildMaskedWalker(THREE, materials, b, anim, frame, frames) {
    const p = phaseOf(frame, frames);
    const polluted = anim !== "clean";
    const person = buildPerson(THREE, materials, {
        coat: polluted ? "#58564b" : "#4e6a7c",
        hatColor: polluted ? "#45423a" : "#3c4b56",
        hat: "fedora",
        mask: polluted,
        scale: 1.0,
        seed: 2801
    });
    person.root.rotation.y = Math.PI * 0.72;
    posePerson(person, polluted ? "walk-stoop" : "walk", p, { frame, frames });
    b.root.add(person.root);
    if (polluted) {
        b.smokePuff(0.45, 2.25, 0.2, 0.55, "#80754a", 0.20);
    }
}

function buildCoughingAdult(THREE, materials, b, anim, frame, frames) {
    const p = phaseOf(frame, frames);
    const t = tOf(frame, frames);
    const polluted = anim !== "clean";
    const person = buildPerson(THREE, materials, {
        coat: polluted ? "#635e4e" : "#5e7b59",
        hatColor: polluted ? "#4a463b" : "#4b5d47",
        hat: "flatcap",
        handkerchief: polluted,
        scale: 1.0,
        seed: 2802
    });
    person.root.rotation.y = Math.PI * 0.80;
    posePerson(person, polluted ? "cough" : "stand", p, { frame, frames });
    b.root.add(person.root);
    if (polluted) {
        for (let i = 0; i < 2; i++) {
            const sp = (t + i * 0.5) % 1;
            b.smokePuff(0.55 + sp * 0.75, 2.25 + sp * 0.25, 0.35 + sp * 0.4, 0.20 + sp * 0.26, "#b8b4a4", (1 - sp) * 0.42);
        }
    }
}

function buildHandOnWall(THREE, materials, b, anim, frame, frames) {
    const p = phaseOf(frame, frames);
    const polluted = anim !== "clean";
    const brickMat = b.solid(polluted ? "#6c5b4e" : "#b38462", 0.92);
    const copeMat = b.solid(polluted ? "#7a746a" : "#cbc4b6", 0.9);
    // 3D brick wall bay on right (+X)
    b.box(0.88, 3.05, 1.95, brickMat, 1.02, 1.52, -0.08);
    b.box(1.02, 0.18, 2.08, copeMat, 1.02, 3.10, -0.08);
    if (polluted) {
        b.box(0.90, 1.45, 0.36, b.trans("#2e281f", 0.42, 0.95), 1.02, 2.1, 0.25).userData.noShadow = true;
    } else {
        b.clump(b.V(0.68, 2.55, 0.42), 0.38, { colors: ["#4d8a46", "#6da65d", "#3d7038"], leaves: 28, size: 0.20, flat: 0.9 });
    }
    const woman = buildPerson(THREE, materials, {
        coat: polluted ? "#5d5748" : "#56708b",
        hatColor: polluted ? "#454035" : "#405266",
        hat: "cloche",
        skirt: true,
        mask: polluted,
        scale: 0.98,
        seed: 2803
    });
    woman.root.position.set(-0.34, 0, 0.05);
    woman.root.rotation.y = -Math.PI * 0.46;
    posePerson(woman, polluted ? "wall-brace" : "stand", p, { frame, frames });
    b.root.add(woman.root);
}

/** Converted to overhead 3/4 oblique: washing line strung between two timber posts. */
function buildWashingLine(THREE, b, anim, frame, frames) {
    const p = phaseOf(frame, frames);
    const polluted = anim !== "clean";
    const postMat = b.solid(polluted ? "#534a40" : "#7e5e40", 0.92);
    const ropeMat = b.solid(polluted ? "#3a362e" : "#cfc4ae", 0.9);
    const sway = Math.sin(p) * (polluted ? 0.14 : 0.26);

    // Subtle ground turf/earth patch anchoring posts
    b.disc(0, 0.01, 0, 1.95, 0.72, polluted ? "#585245" : "#60704c", 0.32);

    // Two 3D timber T-posts
    for (const px of [-1.62, 1.62]) {
        b.box(0.16, 2.05, 0.16, postMat, px, 1.02, 0);
        b.box(0.14, 0.12, 0.72, postMat, px, 1.98, 0);
    }
    // Sagging rope segments
    const segs = 6;
    for (let i = 0; i < segs; i++) {
        const u0 = i / segs, u1 = (i + 1) / segs;
        const x0 = -1.62 + u0 * 3.24, x1 = -1.62 + u1 * 3.24;
        const y0 = 1.96 - Math.sin(u0 * Math.PI) * 0.28;
        const y1 = 1.96 - Math.sin(u1 * Math.PI) * 0.28;
        b.limb(b.V(x0, y0, 0), b.V(x1, y1, 0), 0.032, 0.032, ropeMat, 5);
    }
    // Hanging 3D garments (sheet, shirt, dress, towel)
    const items = polluted
        ? [
            { x: -1.04, w: 0.72, h: 1.18, c: "#888378" },
            { x: -0.22, w: 0.58, h: 0.86, c: "#7a7162" },
            { x: 0.48,  w: 0.56, h: 1.04, c: "#6f6a62" },
            { x: 1.10,  w: 0.46, h: 0.76, c: "#7b7463" }
        ]
        : [
            { x: -1.04, w: 0.72, h: 1.18, c: "#f4f2ec" },
            { x: -0.22, w: 0.58, h: 0.86, c: "#7fb9df" },
            { x: 0.48,  w: 0.56, h: 1.04, c: "#e6a49a" },
            { x: 1.10,  w: 0.46, h: 0.76, c: "#f0e0a0" }
        ];
    items.forEach((it, idx) => {
        const u = (it.x + 1.62) / 3.24;
        const topY = 1.96 - Math.sin(u * Math.PI) * 0.28;
        const cloth = new THREE.Group();
        cloth.position.set(it.x, topY, 0);
        cloth.rotation.x = sway * (0.65 + idx * 0.14);
        b.box(it.w, it.h, 0.06, b.solid(it.c, 0.94), 0, -it.h * 0.5, 0, cloth);
        // Pegs
        for (const sx of [-it.w * 0.34, it.w * 0.34]) {
            b.box(0.06, 0.14, 0.10, b.solid("#b58d56", 0.88), sx, 0.02, 0, cloth);
        }
        b.root.add(cloth);
    });
    if (polluted) b.smokePuff(0.2, 1.35, 0.3, 0.65, "#786c48", 0.16);
}

/** Converted to overhead 3/4 oblique: shutters mounted on a real 3D house wall bay. */
function buildShutters(THREE, b, anim, frame, frames) {
    const p = phaseOf(frame, frames);
    const polluted = anim !== "clean";
    const wallMat = b.solid(polluted ? "#7c7568" : "#d4cbb8", 0.92);
    const trimMat = b.solid(polluted ? "#615c53" : "#e6e0d2", 0.9);
    const roofMat = b.solid(polluted ? "#4b4740" : "#8b4b34", 0.88);
    const shutterMat = b.solid(polluted ? "#4d4c44" : "#3b7b6e", 0.84);

    // 3D house wall corner/bay with depth and sloped eaves
    b.box(3.15, 2.75, 1.15, wallMat, 0, 1.38, -0.35);
    const eave = b.box(3.45, 0.22, 1.65, roofMat, 0, 2.86, -0.18);
    eave.rotation.x = 0.28;
    // Stone lintel & sill
    b.box(1.92, 0.22, 0.24, trimMat, 0, 2.28, 0.26);
    b.box(2.04, 0.22, 0.30, trimMat, 0, 0.72, 0.29);

    if (polluted) {
        // Soot drip streaks
        for (const sx of [-0.92, -0.35, 0.42, 0.95]) {
            b.box(0.18, 0.55, 0.04, b.trans("#2e2920", 0.45, 0.95), sx, 0.42, 0.24).userData.noShadow = true;
        }
        // Closed bolted louvered shutters
        for (const sx of [-0.42, 0.42]) {
            b.box(0.82, 1.42, 0.14, shutterMat, sx, 1.50, 0.28);
            for (let k = 0; k < 5; k++) {
                b.box(0.68, 0.08, 0.06, b.solid("#2f2e28", 0.9), sx, 0.98 + k * 0.26, 0.35);
            }
        }
        // Iron crossbar latch
        b.box(1.52, 0.14, 0.10, b.smooth("#2a2724", 0.5, 0.6), 0, 1.46, 0.38);
        // Wilted window box
        b.box(1.42, 0.28, 0.30, b.solid("#54473a", 0.92), 0, 0.86, 0.40);
        b.box(0.95, 0.12, 0.18, b.solid("#6f6444", 0.95), -0.05, 1.02, 0.40);
    } else {
        // Warm sunlit glass pane + cream curtains
        b.box(1.62, 1.38, 0.08, b.smooth("#78b4d6", 0.18, 0.42), 0, 1.50, 0.22);
        for (const sx of [-0.56, 0.56]) {
            b.box(0.36, 1.32, 0.06, b.solid("#faf6ea", 0.9), sx, 1.50, 0.27);
        }
        // White mullions
        b.box(0.10, 1.40, 0.10, b.solid("#f5f2ea", 0.86), 0, 1.50, 0.28);
        b.box(1.62, 0.10, 0.10, b.solid("#f5f2ea", 0.86), 0, 1.50, 0.28);
        // Swung-open teal shutters angled outward
        for (const side of [-1, 1]) {
            const leaf = b.box(0.76, 1.42, 0.12, shutterMat, side * 1.16, 1.50, 0.36);
            leaf.rotation.y = side * -0.24;
        }
        // Blooming flower box
        b.box(1.48, 0.28, 0.32, b.solid("#8f5d3c", 0.9), 0, 0.86, 0.42);
        const cols = ["#e85b52", "#f4d058", "#f7f3e8", "#e85b52"];
        for (let i = 0; i < 4; i++) {
            const fx = -0.52 + i * 0.35 + Math.sin(p + i) * 0.02;
            b.add(new THREE.IcosahedronGeometry(0.16, 0), b.solid("#4a8c43", 0.9)).position.set(fx, 1.06, 0.44);
            b.add(new THREE.SphereGeometry(0.09, 6, 6), b.solid(cols[i], 0.82)).position.set(fx, 1.18, 0.46);
        }
    }
}

/**
 * Converted from interior flat cutaway to authentic overhead 3/4 oblique:
 * a queue of calm adults outside a 1950s clinic door (NO red cross, NO children, NO blood!).
 */
function buildWaitingRoom(THREE, materials, b, anim, frame, frames) {
    const p = phaseOf(frame, frames);
    const polluted = anim !== "clean";

    // Paved sidewalk/stoop in front of clinic entrance
    b.box(5.9, 0.12, 2.85, b.solid(polluted ? "#807a6c" : "#bebaa8", 0.94), 0, 0.06, 0.25);
    // Low brick clinic entrance facade along back (-Z)
    b.box(5.6, 2.45, 0.80, b.solid(polluted ? "#948874" : "#d8d1c4", 0.92), 0, 1.22, -0.95);
    b.box(5.8, 0.24, 0.98, b.solid(polluted ? "#5e574e" : "#6f7d76", 0.88), 0, 2.56, -0.95);
    // Clinic doorway on left-center + timber awning canopy + warm entry lamp
    b.box(1.12, 1.72, 0.16, b.solid(polluted ? "#5c4f43" : "#4b7b6e", 0.86), -1.75, 0.94, -0.52);
    b.box(1.52, 0.16, 0.76, b.solid(polluted ? "#6c6152" : "#5e8f80", 0.86), -1.75, 1.90, -0.22);
    b.add(new THREE.SphereGeometry(0.14, 8, 6), b.glow("#fde68a", 1.8)).position.set(-1.12, 1.66, -0.45);
    // Plain green/amber health notice board (STRICTLY NO red cross!)
    b.box(1.30, 0.82, 0.10, b.solid("#ece8dc", 0.88), 1.38, 1.44, -0.52);
    b.box(1.08, 0.18, 0.12, b.solid(polluted ? "#c46e34" : "#2f8a58", 0.82), 1.38, 1.66, -0.52);

    // Waiting queue of adults outside the door
    if (polluted) {
        b.smokePuff(-1.8, 2.25, -0.2, 0.55, "#c4a84e", 0.22);
        const queue = [
            { x: -1.85, z: 0.45, coat: "#5c594f", hat: "fedora",  mask: true,  hkf: false, skirt: false },
            { x: -0.78, z: 0.58, coat: "#6a5f52", hat: "cloche",  mask: false, hkf: true,  skirt: true  },
            { x:  0.30, z: 0.48, coat: "#4f5658", hat: "flatcap", mask: true,  hkf: false, skirt: false },
            { x:  1.38, z: 0.62, coat: "#665e4f", hat: "cloche",  mask: true,  hkf: false, skirt: true  },
            { x:  2.42, z: 0.48, coat: "#545249", hat: "fedora",  mask: false, hkf: true,  skirt: false }
        ];
        queue.forEach((q, i) => {
            const per = buildPerson(THREE, materials, {
                coat: q.coat, hatColor: "#423e36", hat: q.hat, skirt: q.skirt, mask: q.mask, handkerchief: q.hkf, scale: 0.88, seed: 2810 + i
            });
            per.root.position.set(q.x, 0.12, q.z);
            per.root.rotation.y = Math.PI * (0.28 + (i % 2) * 0.12);
            posePerson(per, q.hkf ? "cough" : "stand-hunched", p + i * 0.9, { frame, frames });
            b.root.add(per.root);
        });
    } else {
        // Potted fern beside door
        b.cyl(0.28, 0.22, 0.42, 8, b.solid("#9e5d3d", 0.9), -0.65, 0.32, -0.35);
        b.clump(b.V(-0.65, 0.72, -0.35), 0.34, { colors: ["#3e8b4b", "#5da862", "#2f6e39"], leaves: 24, size: 0.20, flat: 0.9 });
        // Only 2 calm adults waiting in fresh open air
        const a1 = buildPerson(THREE, materials, { coat: "#56768a", hatColor: "#415a6a", hat: "cloche", skirt: true, scale: 0.88, seed: 2820 });
        a1.root.position.set(-1.75, 0.12, 0.48);
        a1.root.rotation.y = Math.PI * 0.22;
        posePerson(a1, "stand", p, { frame, frames });
        b.root.add(a1.root);

        const a2 = buildPerson(THREE, materials, { coat: "#637b59", hatColor: "#4c5e44", hat: "fedora", scale: 0.88, seed: 2821 });
        a2.root.position.set(0.85, 0.12, 0.52);
        a2.root.rotation.y = Math.PI * 0.65;
        posePerson(a2, "stand", p + 1.4, { frame, frames });
        b.root.add(a2.root);
    }
}

function buildFamilySuitcases(THREE, materials, b, anim, frame, frames) {
    const p = phaseOf(frame, frames);
    const polluted = anim !== "clean";
    const father = buildPerson(THREE, materials, {
        coat: polluted ? "#5a584e" : "#4d697a", hatColor: polluted ? "#44423a" : "#3a4b56", hat: "fedora", mask: polluted, scale: 0.96, seed: 2830
    });
    father.root.position.set(-1.25, 0, 0);
    father.root.rotation.y = Math.PI * 0.78;
    posePerson(father, "walk", p, { frame, frames });
    addSuitcase(THREE, b, father.root, polluted ? "#5e4836" : "#805434", -0.82, 0.48, 0.1);
    b.root.add(father.root);

    const child = buildPerson(THREE, materials, {
        coat: polluted ? "#6d6a5c" : "#6e9864", hatColor: polluted ? "#525045" : "#56754d", hat: "flatcap", mask: polluted, scale: 0.68, seed: 2831
    });
    child.root.position.set(0, 0, 0.22);
    child.root.rotation.y = Math.PI * 0.82;
    posePerson(child, "walk", p + 0.6, { frame, frames });
    b.box(0.45, 0.48, 0.18, b.solid("#8c633d", 0.88), 0.35, 1.55, 0.36, child.root);
    b.root.add(child.root);

    const mother = buildPerson(THREE, materials, {
        coat: polluted ? "#665e52" : "#a86658", hatColor: polluted ? "#4d473e" : "#804c41", hat: "cloche", skirt: true, mask: polluted, scale: 0.92, seed: 2832
    });
    mother.root.position.set(1.22, 0, -0.05);
    mother.root.rotation.y = Math.PI * 0.74;
    posePerson(mother, "walk", p + Math.PI, { frame, frames });
    addSuitcase(THREE, b, mother.root, polluted ? "#4e4d45" : "#4e6a7c", 0.82, 0.46, 0.1);
    b.root.add(mother.root);
}

function buildFilterUnit(THREE, b, anim, frame, frames) {
    const p = phaseOf(frame, frames);
    const t = tOf(frame, frames);
    const polluted = anim !== "clean";
    const pad = b.solid(polluted ? "#5c5951" : "#9ba09b", 0.94);
    const steel = b.smooth(polluted ? "#57524a" : "#6b808a", 0.62, 0.42);
    const louver = b.solid(polluted ? "#2b2824" : "#eae8de", 0.9);
    // Concrete pad
    b.box(3.15, 0.34, 2.15, pad, 0, 0.17, 0);
    // Main casing + hood
    b.box(2.25, 2.05, 1.55, steel, 0, 1.36, 0);
    b.box(1.85, 0.36, 1.28, b.smooth(polluted ? "#49453e" : "#7d959e", 0.56, 0.45), 0, 2.54, 0);
    // Side inlet/outlet pipes
    for (const sx of [-1.42, 1.42]) {
        const pipe = b.cyl(0.28, 0.28, 0.72, 10, b.smooth(polluted ? "#4b4740" : "#788890", 0.52, 0.55), sx, 1.25, 0);
        pipe.rotation.z = Math.PI / 2;
    }
    // Pleated filter louvers on front
    for (let i = 0; i < 4; i++) {
        b.box(1.18, 0.22, 0.12, louver, -0.34, 0.72 + i * 0.40, 0.79);
    }
    // Pressure dial + beacon lamp
    const dial = b.cyl(0.28, 0.28, 0.12, 12, b.smooth("#f4f2ec", 0.4, 0.1), 0.66, 1.55, 0.79);
    dial.rotation.x = Math.PI / 2;
    const beaconCol = polluted ? (Math.sin(p) > 0 ? "#e67e22" : "#b83b2e") : "#2ecc71";
    b.cyl(0.14, 0.14, 0.18, 8, b.glow(beaconCol, 1.5), 0.66, 0.92, 0.79);
    // Exhaust puffs
    const puffCol = polluted ? "#3a342a" : "#e6f0f8";
    const count = polluted ? 3 : 2;
    for (let i = 0; i < count; i++) {
        const sp = (t + i / count) % 1;
        b.smokePuff(0.1 + sp * 0.55, 2.82 + sp * 0.72, 0, 0.24 + sp * 0.30, puffCol, (1 - sp) * (polluted ? 0.46 : 0.32));
    }
}

function buildTallChimney(THREE, b, anim, frame, frames) {
    const p = phaseOf(frame, frames);
    const t = tOf(frame, frames);
    const polluted = anim !== "clean";
    // Base plinth
    b.box(1.58, 0.95, 1.58, b.solid(polluted ? "#58534b" : "#9b9890", 0.94), -0.35, 0.48, 0);
    // Tapered brick shaft
    b.cyl(0.42, 0.66, 3.65, 14, b.solid(polluted ? "#6a5143" : "#b28666", 0.90), -0.35, 2.72, 0);
    // Red-white aviation warning bands
    for (let i = 0; i < 3; i++) {
        const y = 2.65 + i * 0.42;
        const r = 0.52 - i * 0.032;
        const hex = polluted
            ? (i % 2 === 0 ? "#85453a" : "#8f8a7d")
            : (i % 2 === 0 ? "#c9483b" : "#f2efe6");
        b.cyl(r - 0.015, r, 0.34, 14, b.solid(hex, 0.84), -0.35, y, 0);
    }
    if (polluted) {
        b.cyl(0.50, 0.44, 0.34, 14, b.solid("#2f2c27", 0.95), -0.35, 4.62, 0);
        for (let i = 0; i < 6; i++) {
            const sp = (t + i / 6) % 1;
            b.smokePuff(
                -0.35 + sp * 1.95 + Math.sin(p + i) * 0.14,
                4.92 + Math.pow(sp, 0.8) * 1.25,
                Math.cos(p + i) * 0.15,
                0.32 + sp * 0.68,
                i % 2 === 0 ? "#3f3624" : "#5e5030",
                (1 - sp * 0.52) * 0.52
            );
        }
    } else {
        b.cyl(0.56, 0.56, 0.48, 14, b.smooth("#93a8b3", 0.35, 0.72), -0.35, 4.64, 0);
        b.cyl(0.58, 0.58, 0.12, 14, b.solid("#22a055", 0.5), -0.35, 4.64, 0);
        for (let i = 0; i < 4; i++) {
            const sp = (t + i / 4) % 1;
            b.smokePuff(-0.35 + sp * 1.15, 5.0 + sp * 0.95, 0, 0.22 + sp * 0.38, "#eaf4fa", (1 - sp) * 0.40);
        }
    }
}

function buildMeasuringPost(THREE, b, anim, frame, frames) {
    const p = phaseOf(frame, frames);
    const polluted = anim !== "clean";
    // Cast-iron plinth & pole
    b.box(0.95, 0.36, 0.95, b.solid(polluted ? "#534f47" : "#8f948f", 0.9), 0, 0.18, 0);
    b.cyl(0.14, 0.16, 1.85, 8, b.smooth(polluted ? "#45423b" : "#5d6e76", 0.6, 0.48), 0, 1.28, 0);
    // Louvered Stevenson screen box
    b.box(1.42, 1.05, 1.05, b.solid(polluted ? "#7c7565" : "#eae8de", 0.9), 0, 2.52, 0);
    for (let i = 0; i < 3; i++) {
        b.box(1.22, 0.08, 0.08, b.solid(polluted ? "#4b453a" : "#adb3b0", 0.88), 0, 2.26 + i * 0.26, 0.54);
    }
    // Sloped cap roof
    const cap = b.cyl(0.12, 1.12, 0.45, 4, b.solid(polluted ? "#585349" : "#7d8f98", 0.84), 0, 3.25, 0);
    cap.rotation.y = Math.PI / 4;
    // Dial face on pole
    const dial = b.cyl(0.24, 0.24, 0.10, 12, b.smooth("#f4f2ec", 0.4, 0.1), 0, 1.52, 0.18);
    dial.rotation.x = Math.PI / 2;
    // Mast & beacon light
    b.cyl(0.06, 0.06, 0.58, 6, b.smooth("#4c5458", 0.5, 0.6), 0, 3.65, 0);
    const beaconCol = polluted ? "#e85c36" : "#2ecc71";
    const glowInt = polluted ? 1.4 + 0.5 * Math.sin(p) : 1.5;
    b.add(new THREE.SphereGeometry(0.22, 10, 8), b.glow(beaconCol, glowInt)).position.set(0, 4.02, 0);
}

function buildInspector(THREE, materials, b, anim, frame, frames) {
    const p = phaseOf(frame, frames);
    const polluted = anim !== "clean";
    const per = buildPerson(THREE, materials, {
        coat: polluted ? "#5a6058" : "#5b6d7a",
        hatColor: "#3c464e",
        hat: "fedora",
        mask: polluted,
        scale: 1.0,
        seed: 2840
    });
    per.root.rotation.y = Math.PI * 0.82;
    posePerson(per, "inspect", p, { frame, frames });
    addSuitcase(THREE, b, b.root, polluted ? "#5d4532" : "#6f4e34", -1.15, 0.34, 0.12);
    // Clipboard in right hand
    const clip = b.box(0.55, 0.68, 0.06, b.solid("#f4f2ec", 0.86), 0.12, -0.35, -0.18, per.rightArm.handMount);
    b.box(0.32, 0.16, 0.08, b.solid(polluted ? "#d94b3d" : "#22a055", 0.7), 0.12, -0.22, -0.20, per.rightArm.handMount);
    void clip;
    b.root.add(per.root);
}

/** RA02-style multi-layered 3D deciduous twin trees (clean -> step1 -> step2 -> step3). */
function buildTreesDecline(THREE, b, anim, frame) {
    const stage = anim === "clean" ? 0 : anim === "step1" ? 1 : anim === "step2" ? 2 : 3;
    const sway = (frame % 2 === 0 ? -1 : 1) * 0.05;
    const barkHex = stage === 3 ? "#433c35" : stage === 2 ? "#54473a" : "#5f4934";
    const bark = b.solid(barkHex, 0.94);

    const drawTree = (tx, tz, h, lean, seed) => {
        const rr = makeRng(seed);
        const top = b.V(tx + lean + sway, h, tz);
        b.limb(b.V(tx, 0, tz), top, 0.24, 0.11, bark, 7);
        const branchDirs = [
            b.V(-0.78, 0.72, 0.25),
            b.V(0.75, 0.68, -0.20),
            b.V(-0.30, 0.82, -0.65),
            b.V(0.38, 0.78, 0.62),
            b.V(0.05, 1.05, 0.04)
        ];
        const palettes = [
            ["#3f6d31", "#51823c", "#649648", "#355e29"], // clean
            ["#8e6f30", "#a68036", "#7a5e28", "#b38d3e"], // step1: browning
            ["#6e562e", "#876a37", "#5c4726"],            // step2: thin dry
            null                                          // step3: bare dead
        ];
        const cols = palettes[stage];
        for (let i = 0; i < branchDirs.length; i++) {
            const end = top.clone().addScaledVector(branchDirs[i], 0.92 + rr.range(-0.1, 0.15));
            b.limb(top.clone().add(b.V(0, -0.25, 0)), end, 0.09, 0.032, bark, 5);
            if (stage >= 2) {
                const twig = end.clone().add(b.V(rr.range(-0.38, 0.38), rr.range(0.18, 0.45), rr.range(-0.38, 0.38)));
                b.limb(end, twig, 0.032, 0.015, bark, 4);
            }
            if (cols) {
                const r = stage === 0 ? 0.62 : stage === 1 ? 0.56 : 0.32;
                const leaves = stage === 0 ? 64 : stage === 1 ? 48 : 22;
                b.clump(end, r, { colors: cols, leaves, size: stage === 2 ? 0.22 : 0.28, flat: 0.82 });
            }
        }
    };

    drawTree(-0.78, 0.12, 1.75, -0.10, 2850);
    drawTree(0.76, -0.12, 2.02, 0.12, 2851);

    // Fallen leaf/twig litter rises as canopy thins
    if (stage >= 1) {
        const cnt = stage === 1 ? 10 : stage === 2 ? 20 : 28;
        const rr = makeRng(2860 + stage);
        const litCols = stage === 3 ? ["#4a3e32", "#3e3328"] : ["#8e6b30", "#6e5228", "#a8823c"];
        for (let i = 0; i < cnt; i++) {
            const a = rr.range(0, Math.PI * 2);
            const r = rr.range(0.2, 1.55);
            b.leaf(
                b.V(Math.cos(a) * r, 0.03, Math.sin(a) * r * 0.72),
                b.V(Math.cos(a + 1), 0.1, Math.sin(a + 1)).normalize(),
                b.V(0, 1, 0),
                stage === 3 ? 0.24 : 0.16,
                stage === 3 ? 0.06 : 0.12,
                rr.pick(litCols)
            );
        }
    }
}

function buildStoneFigure(THREE, b, anim, frame) {
    const polluted = anim !== "clean";
    const baseHex = polluted ? "#7c786c" : "#d3cec4";
    const mat = b.solid(baseHex, polluted ? 0.94 : 0.84);
    const darkMat = b.solid(polluted ? "#45423b" : "#9c978d", 0.92);
    // Stepped stone plinth
    b.box(1.75, 0.42, 1.75, mat, 0, 0.21, 0);
    b.box(1.22, 0.92, 1.22, mat, 0, 0.88, 0);
    // Plaque
    b.box(0.68, 0.36, 0.08, darkMat, 0, 0.92, 0.62);
    // Classical draped figure
    b.cyl(0.32, 0.46, 1.65, 10, mat, 0, 2.16, 0);
    b.add(new THREE.IcosahedronGeometry(0.34, 1), mat).position.set(0, 3.24, 0);
    // Draped shoulder mantle
    b.box(0.92, 0.38, 0.56, mat, 0, 2.66, 0);
    if (polluted) {
        for (const [x, y, z] of [[-0.2, 2.6, 0.34], [0.18, 2.1, 0.38], [0, 3.18, 0.28], [-0.3, 0.9, 0.62]]) {
            b.box(0.16, 0.34, 0.08, b.trans("#2d2a22", 0.52, 0.95), x, y, z).userData.noShadow = true;
        }
    }
    void frame;
}

function buildParkedVehicleRust(THREE, b, anim) {
    const polluted = anim !== "clean";
    const car = build1950Sedan(THREE, b, {
        bodyHex: polluted ? "#6c6054" : "#4e788a",
        roofHex: polluted ? "#78695a" : "#6ea0b5",
        rusty: polluted,
        seed: 2870
    });
    car.rotation.y = 0.24;
    b.root.add(car);
}

function buildDeadFish(THREE, b, anim, frame, frames) {
    const p = phaseOf(frame, frames);
    const polluted = anim !== "clean";
    // Water surface slab
    b.box(4.1, 0.14, 2.95, b.smooth(polluted ? "#4d5946" : "#347f9e", 0.25, 0.12), 0, -0.04, 0);
    const drawFish = (x, z, rotY, dead) => {
        const g = new THREE.Group();
        g.position.set(x, 0.08, z);
        g.rotation.y = rotY;
        const body = b.add(new THREE.SphereGeometry(0.32, 10, 8), b.smooth(dead ? "#d8dbd5" : "#78b7cf", dead ? 0.52 : 0.25, 0.35), g);
        body.scale.set(1.65, 0.48, 0.72);
        const tail = b.add(new THREE.ConeGeometry(0.24, 0.36, 4), b.smooth(dead ? "#8e938d" : "#4d7f96", 0.5, 0.2), g);
        tail.rotation.z = -Math.PI / 2;
        tail.position.set(-0.62, 0, 0);
        b.root.add(g);
    };
    if (polluted) {
        // Stained sandy shore corner
        b.disc(-1.22, 0.04, -0.82, 0.96, 0.62, "#6e6552", 0.95);
        // Pale silver bellies upturned — STRICTLY ZERO blood
        drawFish(-0.55, -0.25, 0.35 + Math.sin(p) * 0.06, true);
        drawFish(0.75, 0.35, -0.28 + Math.cos(p) * 0.06, true);
        drawFish(-0.15, 0.85, 0.12 + Math.sin(p + 1) * 0.05, true);
    } else {
        const dx = Math.sin(p) * 0.22;
        drawFish(-0.82 + dx, -0.55, 0.05, false);
        drawFish(0.68 - dx * 0.8, 0.08, -0.06, false);
        drawFish(-0.35 + dx * 0.6, 0.72, 0.04, false);
        b.foamRing(-0.2 + dx, 0.05, -0.55, 0.75, 0.32, 0.42);
    }
}

function buildFloatingBarrier(THREE, b, anim, frame, frames) {
    const p = phaseOf(frame, frames);
    const polluted = anim !== "clean";
    b.box(5.6, 0.12, 2.4, b.smooth(polluted ? "#2d4551" : "#327a96", 0.24, 0.12), 0, -0.04, 0);
    if (polluted) {
        // Trapped dark oil/scum collected upstream (-Z)
        b.disc(0, 0.05, -0.42, 2.35, 0.78, "#473c22", 0.76);
        b.disc(0, 0.06, -0.25, 1.85, 0.42, "#1c2226", 0.86);
    }
    const numSegs = 8;
    const floatMat = b.smooth(polluted ? "#c26d2e" : "#e27f2e", 0.56, 0.12);
    const strapMat = b.solid("#2c2a26", 0.9);
    for (let i = 0; i < numSegs; i++) {
        const u = i / (numSegs - 1);
        const fx = -2.35 + u * 4.70;
        const bow = Math.sin(u * Math.PI) * (polluted ? 0.55 : 0.16);
        const fz = -0.1 + bow + Math.sin(p + i * 0.65) * 0.06;
        const fl = b.cyl(0.18, 0.18, 0.54, 10, floatMat, fx, 0.14, fz);
        fl.rotation.z = Math.PI / 2;
        b.box(0.08, 0.38, 0.38, strapMat, fx, 0.14, fz);
    }
    for (const bx of [-2.60, 2.60]) {
        b.add(new THREE.SphereGeometry(0.18, 8, 8), b.smooth("#484e54", 0.5, 0.5)).position.set(bx, 0.14, -0.08);
    }
}

function buildBeachCleanup(THREE, materials, b, anim, frame, frames) {
    const p = phaseOf(frame, frames);
    const polluted = anim !== "clean";
    // Water strip back (-Z) & sandy beach front (+Z)
    b.box(6.5, 0.10, 1.45, b.smooth(polluted ? "#36505a" : "#3589aa", 0.24, 0.12), 0, -0.02, -1.52);
    b.box(6.5, 0.12, 2.75, b.solid(polluted ? "#948262" : "#d5c096", 0.95), 0, 0.0, 0.56);
    b.box(6.3, 0.04, 0.22, b.trans("#e8f4fa", polluted ? 0.52 : 0.78, 0.6), 0, 0.06, -0.82).userData.noShadow = true;

    // Steel recovery drums
    const drumMat = b.smooth(polluted ? "#6b5e4e" : "#3a8e62", 0.62, 0.44);
    for (const dx of [2.15, 2.85]) {
        b.cyl(0.30, 0.30, 0.88, 12, drumMat, dx, 0.50, 0.75);
    }
    if (polluted) {
        b.disc(-1.2, 0.07, 0.72, 0.72, 0.42, "#24221d", 0.82);
        b.disc(0.65, 0.07, 0.18, 0.65, 0.38, "#24221d", 0.78);
        b.box(0.55, 0.45, 0.48, b.solid("#7a684f", 0.94), 0.12, 0.28, 0.62);
    }
    const v1 = buildPerson(THREE, materials, {
        coat: polluted ? "#5c6872" : "#5b7d8f", hatColor: "#424a50", hat: "flatcap", mask: polluted, scale: 0.90, seed: 2880
    });
    v1.root.position.set(-1.55, 0.06, 0.62);
    v1.root.rotation.y = Math.PI * 0.65;
    posePerson(v1, polluted ? "rake" : "stand", p, { frame, frames });
    if (polluted) {
        b.limb(b.V(0.1, -0.1, -0.1), b.V(0.5, -1.6, -1.1), 0.05, 0.05, b.solid("#6b5034", 0.9), 5, v1.rightArm.handMount);
    }
    b.root.add(v1.root);

    const v2 = buildPerson(THREE, materials, {
        coat: polluted ? "#6b6452" : "#c47d64", hatColor: polluted ? "#4e483c" : "#965b46", hat: "cloche", skirt: true, mask: polluted, scale: 0.88, seed: 2881
    });
    v2.root.position.set(0.65, 0.06, 0.72);
    v2.root.rotation.y = Math.PI * 0.88;
    posePerson(v2, polluted ? "crouch-work" : "stand", p + 1.0, { frame, frames });
    b.root.add(v2.root);
}

export function buildGv131PollutionModel(THREE, materials, spriteId, animName, frame, frames) {
    const b = createBuilder(THREE, 2800 + frame * 13);
    switch (spriteId) {
        case "n-poll-masked-walker":       buildMaskedWalker(THREE, materials, b, animName, frame, frames); break;
        case "n-poll-coughing-adult":      buildCoughingAdult(THREE, materials, b, animName, frame, frames); break;
        case "n-poll-hand-on-wall":        buildHandOnWall(THREE, materials, b, animName, frame, frames); break;
        case "n-poll-washing-line":        buildWashingLine(THREE, b, animName, frame, frames); break;
        case "n-poll-shutters":            buildShutters(THREE, b, animName, frame, frames); break;
        case "n-poll-waiting-room":        buildWaitingRoom(THREE, materials, b, animName, frame, frames); break;
        case "n-poll-family-suitcases":    buildFamilySuitcases(THREE, materials, b, animName, frame, frames); break;
        case "n-poll-filter-unit":         buildFilterUnit(THREE, b, animName, frame, frames); break;
        case "n-poll-tall-chimney":        buildTallChimney(THREE, b, animName, frame, frames); break;
        case "n-poll-measuring-post":      buildMeasuringPost(THREE, b, animName, frame, frames); break;
        case "n-poll-inspector":           buildInspector(THREE, materials, b, animName, frame, frames); break;
        case "n-poll-trees-decline":       buildTreesDecline(THREE, b, animName, frame); break;
        case "n-poll-stone-figure":        buildStoneFigure(THREE, b, animName, frame); break;
        case "n-poll-parked-vehicle-rust": buildParkedVehicleRust(THREE, b, animName); break;
        case "n-poll-dead-fish":           buildDeadFish(THREE, b, animName, frame, frames); break;
        case "n-poll-floating-barrier":    buildFloatingBarrier(THREE, b, animName, frame, frames); break;
        case "n-poll-beach-cleanup":       buildBeachCleanup(THREE, materials, b, animName, frame, frames); break;
        default: throw new Error(`Unknown GV131 poll sprite: ${spriteId}`);
    }
    return b.finalize();
}
