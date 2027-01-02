/**
 * GV131 — 3D HD PBR models for the 19 solid GV27 (`n-wl-*`) sheets:
 *   pipe-fire, squad-dog, pigeon-basket, saplings, hedge, bucket-chain,
 *   signpost, sign-turner, surrender, pow-camp, dam, dam-wave, dam-debris,
 *   well, oasis, breakdown, repair-crew, trophy, memorial.
 */
import {
    createBuilder,
    buildPerson,
    posePerson,
    addLantern,
    makeRng,
    phaseOf,
    tOf
} from "./gv131Helpers.mjs";

function buildPipeFire(THREE, b, anim, frame, frames) {
    const p = phaseOf(frame, frames);
    const t = tOf(frame, frames);
    const isBurnout = anim === "burnout";
    const dir = anim === "jet-left" ? -1 : 1;
    const pipeX = isBurnout ? 0 : dir > 0 ? -0.92 : 0.92;
    const pipeLen = isBurnout ? 1.55 : 1.75;

    // Ground scorch patch
    b.disc(isBurnout ? 0.25 : dir * 0.45, 0.02, 0, isBurnout ? 1.25 : 1.45, 0.68, "#221e1a", isBurnout ? 0.56 : 0.44);
    // Timber pipe cradles
    for (const dx of [-0.45, 0.45]) {
        b.box(0.28, 0.52, 0.78, b.solid("#6c5134", 0.92), pipeX + dx, 0.26, 0);
    }
    // Steel pipeline cylinder + flange collar + caution band
    const steel = b.smooth(isBurnout ? "#494d4f" : "#626e76", 0.52, 0.64);
    const pipe = b.cyl(0.34, 0.34, pipeLen, 14, steel, pipeX, 0.62, 0);
    pipe.rotation.z = Math.PI / 2;
    const fl = b.cyl(0.46, 0.46, 0.22, 14, b.smooth("#88949c", 0.44, 0.70), pipeX - dir * 0.30, 0.62, 0);
    fl.rotation.z = Math.PI / 2;
    const band = b.cyl(0.36, 0.36, 0.22, 14, b.solid(isBurnout ? "#5e5332" : "#d4a73d", 0.6), pipeX - dir * 0.55, 0.62, 0);
    band.rotation.z = Math.PI / 2;
    // Ruptured dark bore mouth
    const mouthX = pipeX + dir * (pipeLen * 0.5);
    const bore = b.cyl(0.28, 0.28, 0.08, 12, b.solid("#18191b", 0.96), mouthX, 0.62, 0);
    bore.rotation.z = Math.PI / 2;

    if (isBurnout) {
        for (let i = 0; i < 4; i++) {
            const sp = (t + i * 0.25) % 1;
            b.smokePuff(mouthX + sp * 0.45, 0.85 + sp * 1.65, Math.sin(p + i) * 0.12, 0.22 + sp * 0.36, "#464442", (1 - sp) * 0.42);
        }
        b.add(new THREE.SphereGeometry(0.16, 8, 6), b.glow("#ea580c", 1.5)).position.set(mouthX, 0.62, 0);
    } else {
        // Horizontal diesel flame jet + secondary upward lick + rising soot
        const jetLen = 1.65 + Math.sin(p * 2) * 0.24;
        b.flame(mouthX, 0.62, 0, jetLen, 0.46, b.V(dir, 0.12, 0));
        b.flame(mouthX + dir * 0.72, 0.72, 0, 0.95 + Math.cos(p * 2) * 0.16, 0.28, b.V(dir * 0.2, 1, 0));
        for (let i = 0; i < 5; i++) {
            const sp = (t + i * 0.2) % 1;
            b.smokePuff(
                mouthX + dir * (0.6 + sp * 1.15) + Math.sin(p + i) * 0.12,
                1.05 + sp * 1.85,
                0,
                0.28 + sp * 0.44,
                "#2c2824",
                (1 - sp) * 0.54
            );
        }
    }
}

function buildSquadDog(THREE, b, anim, frame, frames) {
    const p = phaseOf(frame, frames);
    const coat = b.solid("#9c7b52", 0.9);
    const saddle = b.solid("#3a3026", 0.92);
    const harness = b.solid("#4d573a", 0.86);
    const brass = b.smooth("#d9b44a", 0.32, 0.82);

    const grp = new THREE.Group();
    grp.rotation.y = -0.35; // facing front-right oblique
    b.root.add(grp);

    const bodyTilt = anim === "sniff" ? 0.20 : anim === "bark" ? -0.18 : 0.0;
    const body = b.box(1.32, 0.56, 0.56, coat, 0, 0.92, 0, grp);
    body.rotation.z = bodyTilt;
    b.box(0.82, 0.22, 0.60, saddle, -0.12, 1.12, 0, grp).rotation.z = bodyTilt;
    // Harness strap + brass ring
    b.box(0.14, 0.62, 0.62, harness, 0.24, 0.94, 0, grp);
    b.cyl(0.08, 0.08, 0.10, 8, brass, 0.24, 1.24, 0.26, grp);

    // 4 legs
    const step = anim === "sniff" ? Math.sin(p) * 0.18 : 0;
    b.box(0.18, 0.72, 0.18, coat, -0.46 + step, 0.36, -0.18, grp);
    b.box(0.18, 0.72, 0.18, coat, -0.46 - step, 0.36, 0.18, grp);
    b.box(0.18, 0.72, 0.18, coat, 0.44 - step, 0.36, -0.18, grp);
    if (anim === "point") {
        // Raised pointing forepaw
        const paw = b.box(0.18, 0.58, 0.18, coat, 0.72, 0.62, 0.18, grp);
        paw.rotation.z = -0.82;
    } else {
        b.box(0.18, 0.72, 0.18, coat, 0.44 + step, 0.36, 0.18, grp);
    }

    // Neck + head + pointed ears + snout
    const headPos = anim === "sniff"
        ? b.V(0.92, 0.48 + Math.sin(p) * 0.10, Math.cos(p) * 0.12)
        : anim === "point"
            ? b.V(0.96, 1.22, 0)
            : b.V(0.76, 1.48 + Math.abs(Math.sin(p)) * 0.08, 0);
    b.limb(b.V(0.50, 1.05, 0), headPos, 0.24, 0.20, coat, 7, grp);
    const head = new THREE.Group();
    head.position.copy(headPos);
    head.rotation.z = anim === "sniff" ? -0.45 : anim === "bark" ? 0.32 : 0;
    b.box(0.42, 0.36, 0.38, coat, 0, 0, 0, head);
    b.box(0.36, 0.18, 0.22, coat, 0.34, -0.05, 0, head);
    b.box(0.10, 0.10, 0.12, b.solid("#181614", 0.5), 0.52, -0.02, 0, head);
    for (const sz of [-0.12, 0.12]) {
        const ear = b.add(new THREE.ConeGeometry(0.10, 0.26, 4), saddle, head);
        ear.position.set(-0.08, 0.26, sz);
    }
    grp.add(head);

    // Bushy tail
    const tail = b.limb(b.V(-0.60, 1.02, 0), b.V(-1.12, anim === "bark" ? 1.42 : 0.92 + Math.sin(p) * 0.12, 0), 0.12, 0.06, saddle, 6, grp);
    void tail;
}

function buildPigeonBasket(THREE, b, anim, frame, frames) {
    const p = phaseOf(frame, frames);
    const t = tOf(frame, frames);
    const wicker = b.solid("#b99156", 0.92);
    const strap = b.solid("#5b3b22", 0.88);
    // Woven wicker transport basket
    b.box(1.42, 0.78, 0.98, wicker, 0, 0.39, 0);
    for (const sx of [-0.46, 0.46]) {
        b.box(0.12, 0.82, 1.02, strap, sx, 0.40, 0);
    }
    b.box(0.22, 0.18, 0.08, b.smooth("#d4b157", 0.35, 0.75), 0, 0.56, 0.51);
    // Slatted vent bars
    for (let i = -2; i <= 2; i++) {
        b.box(0.10, 0.36, 0.06, b.solid("#3d2c1a", 0.92), i * 0.24, 0.42, 0.50);
    }
    // Hinged lid
    const lid = new THREE.Group();
    lid.position.set(0, 0.78, -0.49);
    lid.rotation.x = anim === "idle" ? 0 : -1.05;
    b.box(1.46, 0.14, 1.02, b.solid("#cca468", 0.92), 0, 0.07, 0.49, lid);
    b.root.add(lid);

    // Homing pigeon
    const pg = new THREE.Group();
    let px = 0, py = 1.15 + Math.sin(p) * 0.06, pz = 0, spread = 0;
    if (anim === "launch") {
        px = -0.15 + t * 0.75;
        py = 0.98 + Math.pow(t, 0.75) * 1.25;
        pz = 0.1 + t * 0.2;
        spread = 0.75 + Math.abs(Math.sin(p * 2)) * 0.45;
    } else if (anim === "return") {
        px = 0.65 - t * 0.65;
        py = 2.15 - t * 1.0;
        spread = (1 - t * 0.55) * (0.65 + Math.abs(Math.sin(p * 2)) * 0.35);
    }
    pg.position.set(px, py, pz);
    const body = b.add(new THREE.SphereGeometry(0.28, 10, 8), b.smooth("#7d8b97", 0.72), pg);
    body.scale.set(1.45, 0.92, 0.92);
    b.add(new THREE.SphereGeometry(0.16, 8, 6), b.smooth("#5c7674", 0.62), pg).position.set(0.32, 0.18, 0);
    b.add(new THREE.ConeGeometry(0.06, 0.18, 5), b.solid("#d4a35c", 0.7), pg).rotation.z = -Math.PI / 2;
    pg.children[pg.children.length - 1].position.set(0.50, 0.16, 0);
    // Tiny crimson-lacquer leg message capsule
    b.cyl(0.05, 0.05, 0.12, 6, b.solid("#c9302c", 0.6), 0.06, -0.26, 0.08, pg);
    if (spread > 0.1) {
        const wy = Math.sin(p * 3) * 0.38;
        for (const sz of [-1, 1]) {
            const wing = b.box(0.36, 0.06, 0.78 * spread, b.smooth("#8d9aa6", 0.78), -0.05, 0.12 + wy * 0.5, sz * 0.42 * spread, pg);
            wing.rotation.x = sz * (-0.3 + wy);
        }
    }
    b.root.add(pg);
}

/** RA02-style multi-layered 3D saplings planted in a dug earth trench. */
function buildSaplings(THREE, b, anim, frame) {
    const m = /^stage-([1-4])$/.exec(String(anim));
    const stage = m ? Number(m[1]) : 1;
    const sway = (frame % 2 === 0 ? -1 : 1) * 0.05;
    const bark = b.solid("#5b442e", 0.92);
    const stake = b.solid("#7d6140", 0.9);
    const leafCols = ["#466b32", "#58803d", "#6d964b", "#3a5a29"];

    // Dug earth trench strip
    b.disc(0, 0.02, 0, 1.95, 0.62, "#59442d", 0.86);

    const xs = [-1.25, 0, 1.25];
    xs.forEach((tx, idx) => {
        const h = [0.68, 1.25, 1.88, 2.48][stage - 1] + (idx === 1 ? 0.18 : -0.08);
        const r = [0.22, 0.42, 0.64, 0.84][stage - 1];
        if (stage <= 3) {
            b.cyl(0.05, 0.06, Math.min(1.15, h * 0.9), 5, stake, tx - 0.24, Math.min(1.15, h * 0.9) * 0.5, 0.05);
        }
        b.limb(b.V(tx, 0, 0), b.V(tx + sway, h * 0.82, 0), 0.06 + stage * 0.025, 0.04 + stage * 0.015, bark, 6);
        if (stage === 1) {
            b.leaf(b.V(tx, h * 0.78, 0), b.V(-0.8, 0.45, 0.2).normalize(), b.V(0, 1, 0), 0.30, 0.18, leafCols[2]);
            b.leaf(b.V(tx, h * 0.78, 0), b.V(0.8, 0.42, -0.2).normalize(), b.V(0, 1, 0), 0.28, 0.16, leafCols[1]);
        } else {
            b.clump(b.V(tx + sway, h * 0.88, 0), r, {
                colors: leafCols, leaves: stage === 2 ? 36 : stage === 3 ? 58 : 78, size: 0.24, flat: 0.86
            });
            if (stage >= 3) {
                b.clump(b.V(tx + sway - r * 0.38, h * 0.72, 0.18), r * 0.68, {
                    colors: leafCols, leaves: 32, size: 0.22, flat: 0.84
                });
            }
        }
    });
}

/** RA02-style multi-layered 3D leaf-card hedgerow (zero lollipop blobs!). */
function buildHedge(THREE, b, anim, frame) {
    const m = /^stage-([1-4])$/.exec(String(anim));
    const stage = m ? Number(m[1]) : 1;
    const sway = (frame % 2 === 0 ? -1 : 1) * 0.03;
    const leafCols = ["#3f642f", "#4f7a38", "#639045", "#325124"];

    b.disc(0, 0.02, 0, 1.98, 0.56, "#55422d", 0.86);

    if (stage === 1) {
        for (let i = 0; i < 6; i++) {
            const x = -1.45 + i * 0.58;
            b.limb(b.V(x, 0, 0), b.V(x + sway, 0.58 + (i % 2) * 0.12, 0), 0.045, 0.025, b.solid("#62472e", 0.92), 5);
            b.leaf(b.V(x, 0.45, 0), b.V(0.7, 0.5, 0.2).normalize(), b.V(0, 1, 0), 0.28, 0.16, leafCols[2]);
            b.leaf(b.V(x, 0.42, 0), b.V(-0.7, 0.4, -0.2).normalize(), b.V(0, 1, 0), 0.26, 0.15, leafCols[1]);
        }
    } else {
        const hh = [0, 0.78, 1.18, 1.50][stage - 1];
        const count = stage === 2 ? 5 : 7;
        for (let i = 0; i < count; i++) {
            const x = -1.45 + (i / (count - 1)) * 2.90 + sway;
            b.clump(b.V(x, hh * 0.58, (i % 2 === 0 ? 0.06 : -0.06)), 0.42 + stage * 0.07, {
                colors: leafCols, leaves: stage === 2 ? 28 : 44, size: 0.23, flat: 0.88
            });
        }
        if (stage === 4) {
            // Flat-trimmed top military hedgerow core inside leaf cards
            b.box(3.25, 1.05, 0.72, b.solid("#3d612c", 0.96), 0, 0.62, 0);
        }
    }
}

function buildBucketChain(THREE, materials, b, frame, frames) {
    const p = phaseOf(frame, frames);
    b.disc(0, 0.02, 0, 3.85, 0.85, "#4886b2", 0.28);
    const coats = ["#6d7554", "#786e56", "#667157"];
    const xs = [-2.9, 0, 2.9];
    xs.forEach((sx, i) => {
        const sol = buildPerson(THREE, materials, { coat: coats[i], hatColor: "#505640", hat: "soldier", scale: 0.96, seed: 2701 + i });
        sol.root.position.set(sx, 0, 0);
        sol.root.rotation.y = Math.PI * 0.88;
        posePerson(sol, "pass-bucket", p + i * 1.1, { frame, frames });
        b.root.add(sol.root);
    });
    // Two galvanized steel water buckets swinging between soldiers
    for (let i = 0; i < 2; i++) {
        const bx = (i === 0 ? -1.45 : 1.45) + Math.sin(p + i * Math.PI) * 0.88;
        const by = 1.18 + Math.abs(Math.sin(p)) * 0.20;
        b.cyl(0.32, 0.24, 0.56, 10, b.smooth("#99a6b2", 0.38, 0.68), bx, by, 0.42);
        b.cyl(0.28, 0.28, 0.08, 10, b.smooth("#5aa5e8", 0.16, 0.25), bx, by + 0.27, 0.42);
    }
}

function addSignpost3D(THREE, b, x = 0, z = 0, dir = 1, tilt = 0, bladeAngle = 0) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.z = tilt;
    b.box(0.68, 0.28, 0.68, b.solid("#83827b", 0.92), 0, 0.14, 0, g);
    b.box(0.20, 2.85, 0.20, b.solid("#765b3d", 0.9), 0, 1.56, 0, g);
    const makeBlade = (y, d, col, len) => {
        const bg = new THREE.Group();
        bg.position.set(0, y, 0);
        bg.rotation.y = bladeAngle;
        const blade = b.box(len, 0.34, 0.09, b.solid(col, 0.72), d * (len * 0.42), 0, 0, bg);
        const tip = b.add(new THREE.ConeGeometry(0.24, 0.36, 4), b.solid(col, 0.72), bg);
        tip.rotation.z = d > 0 ? -Math.PI / 2 : Math.PI / 2;
        tip.rotation.y = Math.PI / 4;
        tip.position.set(d * (len * 0.92 + 0.12), 0, 0);
        // Dark stencil bar
        b.box(len * 0.62, 0.10, 0.11, b.solid("#24272c", 0.8), d * (len * 0.40), 0, 0, bg);
        void blade;
        g.add(bg);
    };
    makeBlade(2.58, dir, "#e9e3d0", 1.15);
    makeBlade(1.92, -dir * (tilt ? -1 : 1), "#d7b24b", 0.92);
    b.root.add(g);
}

function buildSignpost(THREE, b, anim) {
    if (anim === "west") addSignpost3D(THREE, b, 0, 0, -1, 0, 0);
    else if (anim === "bent") addSignpost3D(THREE, b, -0.18, 0, 1, -0.22, 0);
    else addSignpost3D(THREE, b, 0, 0, 1, 0, 0);
}

function buildSignTurner(THREE, materials, b, frame, frames) {
    const p = phaseOf(frame, frames);
    addSignpost3D(THREE, b, 0.45, 0, 1, 0, p * 0.5);
    const sol = buildPerson(THREE, materials, { coat: "#6f7051", hatColor: "#585b40", hat: "cap", scale: 0.96, seed: 2710 });
    sol.root.position.set(-0.78, 0, 0.18);
    sol.root.rotation.y = -Math.PI * 0.48;
    posePerson(sol, "wrench", p, { frame, frames });
    b.root.add(sol.root);
}

function buildSurrender(THREE, materials, b, anim, frame, frames) {
    const p = phaseOf(frame, frames);
    const mode = anim === "walk" ? "surrender-walk" : "surrender-idle";
    const s1 = buildPerson(THREE, materials, { coat: "#6c725d", hatColor: "#585f4b", hat: "soldier", scale: 0.98, seed: 2720 });
    s1.root.position.set(-1.15, 0, 0);
    s1.root.rotation.y = Math.PI * 0.85;
    posePerson(s1, mode, p, { frame, frames });
    b.root.add(s1.root);

    const s2 = buildPerson(THREE, materials, { coat: "#7a735e", hatColor: "#615a48", hat: "cap", scale: 0.98, seed: 2721 });
    s2.root.position.set(1.15, 0, 0.12);
    s2.root.rotation.y = Math.PI * 0.80;
    posePerson(s2, mode, p + Math.PI, { frame, frames });
    const cloth = b.box(0.85, 0.50, 0.06, b.solid("#f5f2ea", 0.92), 0.35, -0.32, 0, s2.rightArm.handMount);
    cloth.rotation.z = Math.sin(p) * 0.2;
    b.root.add(s2.root);
}

function buildPowCamp(THREE, b, anim, frame, frames) {
    const p = phaseOf(frame, frames);
    const isOpen = anim === "open";
    // Packed-earth compound floor
    b.box(4.85, 0.08, 3.85, b.solid("#837052", 0.96), 0, 0.04, 0);
    b.box(4.45, 0.09, 3.45, b.solid("#705e45", 0.96), 0, 0.045, 0);

    // Timber corner & mid posts
    const postMat = b.solid("#6b5236", 0.92);
    const wireMat = b.smooth("#8d969e", 0.52, 0.65);
    const posts = [
        [-2.35, -1.85], [-0.8, -1.85], [0.8, -1.85], [2.35, -1.85],
        [-2.35, 0], [2.35, 0],
        [-2.35, 1.85], [-0.82, 1.85], [0.82, 1.85], [2.35, 1.85]
    ];
    for (const [px, pz] of posts) {
        b.box(0.18, 1.05, 0.18, postMat, px, 0.52, pz);
    }
    const span = (x1, z1, x2, z2) => {
        for (const y of [0.36, 0.66, 0.94]) {
            b.limb(b.V(x1, y, z1), b.V(x2, y, z2), 0.025, 0.025, wireMat, 5);
        }
    };
    span(-2.35, -1.85, 2.35, -1.85);
    span(-2.35, -1.85, -2.35, 1.85);
    span(2.35, -1.85, 2.35, 1.85);
    span(-2.35, 1.85, -0.82, 1.85);
    span(0.82, 1.85, 2.35, 1.85);

    // Hinged timber gate (closed or swung wide open!)
    const gate = new THREE.Group();
    gate.position.set(-0.82, 0, 1.85);
    gate.rotation.y = isOpen ? 0.98 : 0;
    b.box(1.64, 0.16, 0.12, b.solid("#8a6d48", 0.9), 0.82, 0.72, 0, gate);
    b.box(1.64, 0.16, 0.12, b.solid("#785e3d", 0.9), 0.82, 0.36, 0, gate);
    b.root.add(gate);

    // Humane canvas ridge tent (left-center)
    const canvas = b.solid("#c1b598", 0.94);
    b.box(1.92, 0.78, 1.48, canvas, -0.88, 0.45, -0.22);
    const lS = b.box(2.08, 0.14, 1.15, b.solid("#cfc3a5", 0.94), -0.88, 1.06, 0.16);
    lS.rotation.x = 0.62;
    const rS = b.box(2.08, 0.14, 1.15, b.solid("#a09579", 0.94), -0.88, 1.06, -0.60);
    rS.rotation.x = -0.62;
    b.box(0.56, 0.68, 0.10, b.solid("#2c2822", 0.96), -0.88, 0.40, 0.52);

    // Bench, olive jerrycans, blue water barrel, warm camp lantern
    b.box(1.25, 0.14, 0.42, b.solid("#8e6f49", 0.9), 1.05, 0.42, 0.18);
    for (const sx of [0.58, 1.52]) b.box(0.12, 0.38, 0.36, b.solid("#5a442c", 0.9), sx, 0.22, 0.18);
    b.box(0.36, 0.52, 0.28, b.solid("#5a6e58", 0.75), 0.95, 0.32, -0.65);
    b.cyl(0.30, 0.30, 0.68, 10, b.smooth("#4b7ca3", 0.55, 0.22), 1.62, 0.38, -0.68);
    addLantern(THREE, b, b.root, 0.08, 0.08, 0.52, frame % 2 === 0 ? "#fde047" : "#facc15");
    void p;
}

/** Solid 3D concrete gravity/arched hydro dam (NOT a fence!) between rocky valley banks. */
function buildDam(THREE, b, anim, frame, frames) {
    const p = phaseOf(frame, frames);
    const t = tOf(frame, frames);
    const conc = b.solid("#949892", 0.90);
    const concDark = b.solid("#686d69", 0.92);
    const rock = b.solid("#625e52", 0.94);
    const resWater = b.smooth("#245a7a", 0.22, 0.15);
    const foamMat = b.trans("#eef8ff", 0.85, 0.55);

    // Reservoir water behind dam (-Z)
    b.box(4.6, 0.85, 1.45, resWater, 0, 0.42, -0.88);
    // Downstream spillway pool (+Z)
    b.box(4.2, 0.14, 1.25, b.smooth("#214a66", 0.24, 0.12), 0, 0.05, 1.05);

    // Steep rocky canyon banks left & right
    for (const sx of [-2.42, 2.42]) {
        const bank = b.lump(1.18, 0.20, rock, 0.92, 1);
        bank.position.set(sx, 0.72, -0.05);
        bank.scale.set(0.75, 1.05, 1.45);
    }

    const drawSpan = (x0, x1) => {
        const w = x1 - x0;
        const cx = (x0 + x1) * 0.5;
        // Sloped solid concrete gravity wall profile
        const prof = new THREE.Shape();
        prof.moveTo(-0.32, 0);
        prof.lineTo(-0.28, 1.42);
        prof.lineTo(0.24, 1.42);
        prof.lineTo(0.58, 0);
        prof.closePath();
        const geo = new THREE.ExtrudeGeometry(prof, { depth: w, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.02, bevelSegments: 1 });
        geo.rotateY(Math.PI / 2);
        geo.translate(-w * 0.5, 0, 0);
        const wall = b.add(geo, conc);
        wall.position.set(cx, 0, 0);
        // Crest parapet roadway deck
        b.box(w + 0.02, 0.22, 0.68, b.solid("#afb4ae", 0.88), cx, 1.48, -0.02);
    };

    if (anim === "broken") {
        drawSpan(-2.12, -0.74);
        drawSpan(0.74, 2.12);
        // Jagged broken rubble shoulders
        for (const sx of [-0.74, 0.74]) {
            const chunk = b.lump(0.32, 0.28, concDark, 0.9, 0);
            chunk.position.set(sx, 0.52, 0.12);
        }
        // Roaring foaming breach torrent pouring through gap
        const tor = b.box(1.52, 1.28, 0.95, b.smooth("#38bdf8", 0.22, 0.08), 0, 0.64, 0.24);
        tor.rotation.x = 0.42;
        for (let i = 0; i < 6; i++) {
            const fp = (t + i / 6) % 1;
            const streak = b.box(0.22, 0.45, 0.18, foamMat, -0.55 + i * 0.22, 1.25 - fp * 1.15, 0.05 + fp * 1.25);
            streak.userData.noShadow = true;
        }
        for (let i = 0; i < 5; i++) {
            b.smokePuff(-0.8 + i * 0.4, 0.28 + Math.sin(p + i) * 0.1, 1.18, 0.34, "#e8f6ff", 0.72);
        }
    } else {
        drawSpan(-2.12, 2.12);
        // Heavy angled concrete buttress piers across downstream face
        for (const px of [-1.45, -0.52, 0.52, 1.45]) {
            const pier = b.box(0.32, 1.38, 0.62, concDark, px, 0.68, 0.42);
            pier.rotation.x = -0.22;
        }
        // Gentle spillway sheen
        b.box(0.45, 1.22, 0.08, b.trans("#9bd8f5", 0.55, 0.15), -0.05, 0.62, 0.50).userData.noShadow = true;
        b.foamRing(0, 0.14, 0.98, 1.05 + Math.sin(p) * 0.10, 0.35, 0.62);

        if (anim === "cracked") {
            // Dark structural cracks + high-pressure water jets
            const crackMat = b.solid("#1f2428", 0.95);
            b.box(0.10, 1.22, 0.14, crackMat, -0.18, 0.74, 0.46).rotation.z = 0.24;
            b.box(0.08, 0.85, 0.14, crackMat, 0.22, 0.62, 0.46).rotation.z = -0.18;
            for (const [lx, ly] of [[-0.22, 0.98], [-0.08, 0.56], [0.22, 0.76]]) {
                const jet = b.box(0.14, 0.14, 0.92, foamMat, lx, ly - 0.16, 0.78);
                jet.rotation.x = 0.48;
                jet.userData.noShadow = true;
            }
            b.smokePuff(0, 0.28, 1.05, 0.36, "#e0f2fe", 0.62);
        }
    }
}

function buildDamWave(THREE, b, frame, frames) {
    const p = phaseOf(frame, frames);
    const wave = b.add(new THREE.CylinderGeometry(0.62, 0.78, 4.45, 14), b.smooth("#23688d", 0.28, 0.12));
    wave.rotation.z = Math.PI / 2;
    wave.position.set(0, 0.48 + Math.sin(p) * 0.08, -0.05);
    wave.scale.set(1, 1.15, 1);
    const foamMat = b.solid("#eef8ff", 0.85, 0.02, false);
    const coreFoam = b.solid("#d6eefc", 0.88, 0.02, false);
    // Rich continuous organic white foam crest riding cleanly on top of the surge
    for (let i = 0; i < 18; i++) {
        const u = i / 17;
        const x = -2.02 + u * 4.04;
        const puff = b.add(new THREE.IcosahedronGeometry(0.32 + (i % 3) * 0.08, 1), i % 2 === 0 ? foamMat : coreFoam);
        puff.position.set(x, 0.96 + Math.sin(p * 2 + i * 0.85) * 0.12, 0.22 + Math.cos(p + i) * 0.10);
        puff.scale.set(1.38, 0.76, 1.02);
        puff.userData.noShadow = true;
    }
    b.box(4.5, 0.16, 1.75, b.trans("#38a8d8", 0.56, 0.22), 0, 0.10, -0.62).userData.noShadow = true;
}

function buildDamDebris(THREE, b, frame, frames) {
    const p = phaseOf(frame, frames);
    b.foamRing(-0.55, 0.02, 0.15, 1.05, 0.42, 0.56);
    b.foamRing(1.02, 0.02, -0.1, 0.62, 0.42, 0.52);
    // Log
    const log = b.cyl(0.20, 0.22, 1.95, 9, b.solid("#6e4f33", 0.9), -0.52, 0.12 + Math.sin(p) * 0.06, 0.22);
    log.rotation.z = Math.PI / 2;
    log.rotation.y = 0.24 + Math.sin(p) * 0.06;
    // Plank
    const plank = b.box(1.38, 0.10, 0.34, b.solid("#a8865b", 0.88), 0.12, 0.10 + Math.cos(p + 1) * 0.05, -0.45);
    plank.rotation.y = -0.42;
    // Oil drum
    const drum = b.cyl(0.32, 0.32, 0.92, 12, b.smooth("#3f6987", 0.52, 0.45), 1.05, 0.16 + Math.sin(p + 2) * 0.07, 0.06);
    drum.rotation.z = Math.PI / 2;
    drum.rotation.y = -0.18;
}

function buildWell(THREE, b, anim, frame, frames) {
    const p = phaseOf(frame, frames);
    if (anim === "hand-pump") {
        // Paved circular brick apron
        b.cyl(1.42, 1.48, 0.14, 16, b.solid("#9b8c74", 0.94), 0, 0.07, 0);
        // Galvanized trough
        b.box(1.22, 0.48, 0.72, b.smooth("#75838e", 0.45, 0.62), 0.58, 0.36, 0.10);
        b.box(1.06, 0.12, 0.58, b.smooth("#38bdf8", 0.15, 0.2), 0.58, 0.56, 0.10);
        // Cast-iron pump column & spout
        const iron = b.smooth("#4a5956", 0.52, 0.62);
        b.cyl(0.24, 0.32, 1.78, 10, iron, -0.48, 1.02, 0);
        b.box(0.68, 0.20, 0.22, iron, -0.05, 1.38, 0);
        // Animated lever handle
        const h = new THREE.Group();
        h.position.set(-0.62, 1.62, 0);
        h.rotation.z = -0.32 + Math.sin(p) * 0.42;
        b.box(0.95, 0.14, 0.12, iron, -0.44, 0, 0, h);
        b.root.add(h);
        // Water arc
        b.limb(b.V(0.26, 1.32, 0), b.V(0.45, 0.58, 0.06), 0.07, 0.09, b.trans("#7dd3fc", 0.85, 0.15), 6);
    } else {
        // Stone circular windlass well with pitched timber roof
        const stone = b.solid("#94928a", 0.92);
        b.cyl(1.18, 1.24, 0.95, 16, stone, 0, 0.48, 0);
        b.cyl(0.88, 0.88, 0.98, 14, b.smooth("#286a8f", 0.22, 0.15), 0, 0.46, 0);
        // Timber uprights & windlass bar
        const wood = b.solid("#6e5233", 0.9);
        for (const sx of [-1.02, 1.02]) {
            b.box(0.22, 1.65, 0.22, wood, sx, 1.56, 0);
        }
        const bar = b.cyl(0.09, 0.09, 2.08, 8, wood, 0, 1.62, 0);
        bar.rotation.z = Math.PI / 2;
        const bucketY = 1.12 + Math.sin(p) * 0.24;
        b.cyl(0.03, 0.03, Math.max(0.1, 1.62 - bucketY), 5, b.solid("#cbb58a", 0.9), 0, (1.62 + bucketY) * 0.5, 0);
        b.cyl(0.24, 0.20, 0.34, 8, b.solid("#87633f", 0.88), 0, bucketY, 0);
        // Pitched tiled timber roof
        const lS = b.box(2.75, 0.16, 1.52, b.solid("#7b5434", 0.88), 0, 2.66, 0.52);
        lS.rotation.x = 0.62;
        const rS = b.box(2.75, 0.16, 1.52, b.solid("#5e3f27", 0.9), 0, 2.66, -0.52);
        rS.rotation.x = -0.62;
        b.box(2.82, 0.18, 0.22, b.solid("#8f6542", 0.88), 0, 3.12, 0);
    }
}

/** Desert oasis with clear turquoise spring pool and RA02-style curved 3D date palms. */
function buildOasis(THREE, b, frame, frames) {
    const p = phaseOf(frame, frames);
    // Damp sand apron & turquoise pool
    b.disc(0, 0.01, 0, 2.38, 1.48, "#c2a26c", 0.88);
    b.disc(0, 0.03, 0, 1.85, 1.05, "#1d7a98", 0.95);
    b.disc(-0.2, 0.04, -0.05, 1.15, 0.65, "#38bdf8", 0.65);
    b.foamRing(-0.2 + Math.sin(p) * 0.12, 0.05, 0, 0.95, 0.45, 0.42, "#e0f2fe");

    const buildPalm = (bx, bz, topX, topY, scale, seed) => {
        const sway = Math.sin(p + seed) * 0.10;
        const trunkMat = b.solid("#7d5d3b", 0.94);
        const frondCols = ["#4e7535", "#658e43", "#7ba44e", "#3d5e28"];
        const segs = 5;
        let prev = b.V(bx, 0, bz);
        for (let i = 1; i <= segs; i++) {
            const u = i / segs;
            const cur = b.V(
                bx + (topX - bx) * u + sway * u * u,
                topY * u,
                bz + Math.sin(u * Math.PI) * 0.15
            );
            b.limb(prev, cur, (0.18 - u * 0.06) * scale, (0.15 - u * 0.06) * scale, trunkMat, 7);
            prev = cur;
        }
        // Drooping 3D palm frond leaf clusters
        for (let i = 0; i < 8; i++) {
            const a = (i / 8) * Math.PI * 2 + seed * 0.5;
            const dir = b.V(Math.cos(a), 0.25, Math.sin(a)).normalize();
            const len = (1.15 + (i % 2) * 0.25) * scale;
            const mid = prev.clone().add(b.V(dir.x * len * 0.5, 0.22 * scale, dir.z * len * 0.5));
            const tip = prev.clone().add(b.V(dir.x * len, -0.32 * scale, dir.z * len));
            b.leaf(prev, mid.clone().sub(prev).normalize(), b.V(0, 1, 0), len * 0.55, 0.34 * scale, frondCols[i % frondCols.length]);
            b.leaf(mid, tip.clone().sub(mid).normalize(), b.V(0, 1, 0), len * 0.55, 0.26 * scale, frondCols[(i + 1) % frondCols.length]);
        }
    };
    buildPalm(-1.45, -0.15, -1.78, 1.95, 0.92, 0.0);
    buildPalm(1.42, -0.25, 1.68, 2.25, 1.05, 1.5);
    buildPalm(0.88, -0.68, 0.78, 1.55, 0.78, 2.8);
}

function buildBreakdown(THREE, b, anim, frame, frames) {
    const p = phaseOf(frame, frames);
    const t = tOf(frame, frames);
    if (anim === "flat-tyre") {
        // Deflated squashed military tyre resting on rim
        const rubber = b.smooth("#202428", 0.92, 0.05);
        const rim = b.smooth("#626c56", 0.56, 0.45);
        const tyre = b.add(new THREE.TorusGeometry(0.68, 0.28, 10, 18), rubber);
        tyre.position.set(0, 0.62, 0);
        tyre.scale.set(1.08, 0.80, 1.0);
        const hub = b.cyl(0.46, 0.46, 0.36, 12, rim, 0, 0.62, 0);
        hub.rotation.x = Math.PI / 2;
        b.smokePuff(0.75 + (frame % 2) * 0.22, 0.24, 0.15, 0.24, "#ded6c6", frame % 2 === 0 ? 0.38 : 0.2);
    } else if (anim === "thrown-track") {
        // Unspooled steel caterpillar track belt + loose road wheel
        const metal = b.solid("#32363a", 0.76, 0.52);
        const plate = b.solid("#7d858c", 0.62, 0.58);
        for (let i = 0; i <= 10; i++) {
            const u = i / 10;
            const tx = -1.55 + u * 3.10;
            const tz = Math.sin(u * Math.PI * 2) * 0.36;
            b.box(0.24, 0.14, 0.68, i % 2 === 0 ? metal : plate, tx, 0.08, tz);
        }
        const wheel = b.cyl(0.56, 0.56, 0.32, 14, b.smooth("#5b6450", 0.6, 0.4), -0.45, 0.56, -0.48);
        wheel.rotation.x = Math.PI / 2;
        b.cyl(0.22, 0.22, 0.36, 10, b.smooth("#3d4437", 0.65, 0.4), -0.45, 0.56, -0.48).rotation.x = Math.PI / 2;
        b.smokePuff(-0.95 + (frame % 2) * 0.22, 0.28 + (frame % 2) * 0.12, 0.25, 0.26, "#bcae96", frame % 2 === 0 ? 0.36 : 0.20);
    } else {
        // Radiator grille + soft rising white steam plume
        b.box(1.55, 0.72, 0.92, b.smooth("#4d5549", 0.6, 0.38), 0, 0.36, 0);
        for (let i = -2; i <= 2; i++) {
            b.box(0.10, 0.52, 0.08, b.solid("#202428", 0.8), i * 0.24, 0.38, 0.47);
        }
        for (let i = 0; i < 6; i++) {
            const sp = (t + i / 6) % 1;
            b.smokePuff(Math.sin(p + i * 1.4) * (0.14 + sp * 0.45), 0.78 + sp * 1.85, 0, 0.28 + sp * 0.48, "#f0f5f8", (1 - sp) * 0.62);
        }
    }
}

function buildRepairCrew(THREE, materials, b, frame, frames) {
    const p = phaseOf(frame, frames);
    // Open red field toolbox
    b.box(1.05, 0.55, 0.62, b.smooth("#8f3b2e", 0.52, 0.44), 0, 0.28, 0.15);
    b.box(0.45, 0.10, 0.10, b.smooth("#cbd5df", 0.35, 0.75), 0, 0.62, 0.15);

    const m1 = buildPerson(THREE, materials, { coat: "#7a7156", hatColor: "#3b4249", hat: "cap", scale: 0.96, seed: 2740 });
    m1.root.position.set(-1.35, 0, 0);
    m1.root.rotation.y = -Math.PI * 0.55;
    posePerson(m1, "wrench", p, { frame, frames });
    b.box(0.14, 0.92, 0.10, b.smooth("#b0b8c0", 0.35, 0.82), 0, -0.45, -0.18, m1.rightArm.handMount);
    b.root.add(m1.root);

    const m2 = buildPerson(THREE, materials, { coat: "#6c725d", hatColor: "#3b4249", hat: "cap", scale: 0.96, seed: 2741 });
    m2.root.position.set(1.35, 0, 0.12);
    m2.root.rotation.y = Math.PI * 0.55;
    posePerson(m2, "crouch-work", p + 1.0, { frame, frames });
    b.root.add(m2.root);
    if (Math.sin(p) > 0.5) {
        b.add(new THREE.OctahedronGeometry(0.18, 0), b.glow("#fef08a", 2.2)).position.set(-0.22, 1.05, 0.25);
    }
}

function buildTrophy(THREE, b, anim, frame, frames) {
    const p = phaseOf(frame, frames);
    if (anim === "plaque") {
        b.box(1.55, 0.62, 0.92, b.solid("#6e4f33", 0.88), 0, 0.31, 0);
        // Brass shield angled slightly upward so it catches the 50° oblique sun
        const shieldGrp = new THREE.Group();
        shieldGrp.position.set(0, 0.64, 0.08);
        shieldGrp.rotation.x = -0.34;
        const s = new THREE.Shape();
        s.moveTo(-0.58, 1.48);
        s.lineTo(0.58, 1.48);
        s.lineTo(0.58, 0.60);
        s.quadraticCurveTo(0, -0.02, -0.58, 0.60);
        s.closePath();
        const geo = new THREE.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.04, bevelSegments: 2 });
        geo.translate(0, 0, -0.08);
        b.add(geo, b.smooth("#e5b44c", 0.24, 0.84), shieldGrp);
        b.add(new THREE.SphereGeometry(0.20, 8, 6), b.smooth("#fff2b2", 0.22, 0.88), shieldGrp).position.set(0, 0.92, 0.14);
        if (frame % 2 === 1) {
            b.add(new THREE.OctahedronGeometry(0.22, 0), b.glow("#fffbe0", 2.2), shieldGrp).position.set(0.32, 1.24, 0.20);
        }
        b.root.add(shieldGrp);
    } else {
        b.box(0.88, 0.46, 0.88, b.solid("#8c8b84", 0.92), -0.45, 0.23, 0);
        b.cyl(0.08, 0.10, 3.25, 10, b.smooth("#7a848c", 0.4, 0.72), -0.45, 2.08, 0);
        b.add(new THREE.SphereGeometry(0.16, 10, 8), b.smooth("#e5b94c", 0.28, 0.86)).position.set(-0.45, 3.78, 0);
        const pen = new THREE.Group();
        pen.position.set(-0.38, 3.12, 0);
        pen.rotation.y = Math.sin(p) * 0.22;
        const flag = new THREE.Shape();
        flag.moveTo(0, 0.52);
        flag.lineTo(1.75, 0);
        flag.lineTo(0, -0.52);
        flag.closePath();
        const fg = new THREE.ExtrudeGeometry(flag, { depth: 0.06, bevelEnabled: false });
        b.add(fg, b.solid("#2e6d91", 0.86), pen);
        b.root.add(pen);
    }
}

function buildMemorial(THREE, b, frame, frames) {
    const p = phaseOf(frame, frames);
    // Mossy stone plinth
    b.disc(0, 0.02, 0, 1.15, 0.92, "#52663d", 0.95);
    b.box(1.58, 0.48, 1.58, b.solid("#8a8981", 0.92), 0, 0.24, 0);
    // Tapered limestone pillar
    b.cyl(0.32, 0.56, 2.48, 4, b.solid("#c5c3ba", 0.88), 0, 1.72, 0).rotation.y = Math.PI / 4;
    const cap = b.add(new THREE.ConeGeometry(0.34, 0.48, 4), b.solid("#d5d3ca", 0.86));
    cap.rotation.y = Math.PI / 4;
    cap.position.set(0, 3.20, 0);
    // Bronze plaque
    b.box(0.56, 0.72, 0.08, b.smooth("#6d5b3f", 0.45, 0.65), 0, 1.88, 0.34);
    // Olive laurel wreath + white ribbon (NO red cross, NO blood!)
    const wreath = b.add(new THREE.TorusGeometry(0.32, 0.09, 8, 16), b.solid("#3e5d2d", 0.92));
    wreath.position.set(0, 0.85, 0.56);
    b.box(0.10, 0.34, 0.08, b.solid("#f4f2ea", 0.9), -0.10, 0.54, 0.58).rotation.z = -0.25;
    b.box(0.10, 0.34, 0.08, b.solid("#f4f2ea", 0.9), 0.10, 0.54, 0.58).rotation.z = 0.25;
    // Tiny warm remembrance lantern
    addLantern(THREE, b, b.root, 0.78, 0.04, 0.42, frame % 2 === 0 ? "#fde047" : "#facc15");
    void p;
}

export function buildGv131WlModel(THREE, materials, spriteId, animName, frame, frames) {
    const b = createBuilder(THREE, 2700 + frame * 19);
    switch (spriteId) {
        case "n-wl-pipe-fire":     buildPipeFire(THREE, b, animName, frame, frames); break;
        case "n-wl-squad-dog":     buildSquadDog(THREE, b, animName, frame, frames); break;
        case "n-wl-pigeon-basket": buildPigeonBasket(THREE, b, animName, frame, frames); break;
        case "n-wl-saplings":      buildSaplings(THREE, b, animName, frame); break;
        case "n-wl-hedge":         buildHedge(THREE, b, animName, frame); break;
        case "n-wl-bucket-chain":  buildBucketChain(THREE, materials, b, frame, frames); break;
        case "n-wl-signpost":      buildSignpost(THREE, b, animName); break;
        case "n-wl-sign-turner":   buildSignTurner(THREE, materials, b, frame, frames); break;
        case "n-wl-surrender":     buildSurrender(THREE, materials, b, animName, frame, frames); break;
        case "n-wl-pow-camp":      buildPowCamp(THREE, b, animName, frame, frames); break;
        case "n-wl-dam":           buildDam(THREE, b, animName, frame, frames); break;
        case "n-wl-dam-wave":      buildDamWave(THREE, b, frame, frames); break;
        case "n-wl-dam-debris":    buildDamDebris(THREE, b, frame, frames); break;
        case "n-wl-well":          buildWell(THREE, b, animName, frame, frames); break;
        case "n-wl-oasis":         buildOasis(THREE, b, frame, frames); break;
        case "n-wl-breakdown":     buildBreakdown(THREE, b, animName, frame, frames); break;
        case "n-wl-repair-crew":   buildRepairCrew(THREE, materials, b, frame, frames); break;
        case "n-wl-trophy":        buildTrophy(THREE, b, animName, frame, frames); break;
        case "n-wl-memorial":      buildMemorial(THREE, b, frame, frames); break;
        default: throw new Error(`Unknown GV131 WL sprite: ${spriteId}`);
    }
    return b.finalize();
}
