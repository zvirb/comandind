/**
 * GV131 — 3D HD PBR models for the 5 solid GV73 flood sheets:
 *   - n-flood-debris (driftwood, barrel, hay-bale, shed-roof, empty-boat)
 *   - n-flood-drain (seep, spout, culvert)
 *   - n-flood-roof-wavers (soldier-wave, townspeople-wave, family-lantern)
 *   - n-flood-building (standing-water, wet-line, mud-after, example-submerged, example-mud)
 *   - n-flood-dike (intact, seep, break, pour)
 */
import {
    createBuilder,
    buildPerson,
    posePerson,
    addLantern,
    phaseOf,
    tOf
} from "./gv131Helpers.mjs";

function buildDebris(THREE, b, anim, frame, frames) {
    const p = phaseOf(frame, frames);
    const t = tOf(frame, frames);
    const bob = Math.sin(p) * 0.08;
    const yaw = Math.sin(p) * 0.22;

    // Soft floating ripple rings on water plane y = 0
    for (let i = 0; i < 2; i++) {
        const rp = (t + i * 0.5) % 1;
        b.foamRing(0, 0.02, 0.05, 1.05 + rp * 0.55, 0.65 + rp * 0.35, Math.sin(rp * Math.PI) * 0.58, "#ece3d0");
    }

    const grp = new THREE.Group();
    grp.position.set(0, bob, 0);
    b.root.add(grp);

    if (anim === "driftwood") {
        grp.rotation.set(0, -0.2 + yaw, Math.sin(p) * 0.04);
        const bark = b.solid("#5b412a", 0.92);
        const cut = b.solid("#b3936a", 0.88);
        const main = b.cyl(0.24, 0.28, 2.75, 9, bark, 0, 0.08, 0, grp);
        main.rotation.z = Math.PI / 2;
        const e1 = b.cyl(0.22, 0.22, 0.04, 9, cut, -1.38, 0.08, 0, grp);
        e1.rotation.z = Math.PI / 2;
        const e2 = b.cyl(0.19, 0.19, 0.04, 9, cut, 1.38, 0.08, 0, grp);
        e2.rotation.z = Math.PI / 2;
        // Stub fork branch
        b.limb(b.V(0.25, 0.12, -0.05), b.V(0.75, 0.52, -0.45), 0.12, 0.07, bark, 7, grp);
        b.limb(b.V(-0.55, 0.14, 0.08), b.V(-0.92, 0.38, 0.34), 0.09, 0.05, bark, 6, grp);
    } else if (anim === "barrel") {
        grp.rotation.set(0.06, 0.3 + Math.sin(p) * 0.35, Math.sin(p * 2) * 0.06);
        const rust = b.smooth("#884a2d", 0.72, 0.35);
        const hoop = b.smooth("#3d291d", 0.68, 0.45);
        const band = b.smooth("#d2a63b", 0.58, 0.22);
        const body = b.cyl(0.56, 0.56, 1.72, 14, rust, 0, 0.12, 0, grp);
        body.rotation.z = Math.PI / 2;
        for (const x of [-0.55, 0, 0.55]) {
            const r = b.cyl(0.59, 0.59, 0.10, 14, hoop, x, 0.12, 0, grp);
            r.rotation.z = Math.PI / 2;
        }
        const stripe = b.cyl(0.57, 0.57, 0.38, 14, band, 0.24, 0.12, 0, grp);
        stripe.rotation.z = Math.PI / 2;
        stripe.rotation.x = t * Math.PI * 2;
        // Bung cap
        const cap = b.cyl(0.08, 0.08, 0.06, 8, b.smooth("#b0b5b8", 0.4, 0.65), -0.87, 0.28, 0.12, grp);
        cap.rotation.z = Math.PI / 2;
    } else if (anim === "hay-bale") {
        grp.rotation.set(0, yaw * 1.1, Math.sin(p) * 0.03);
        const wetStraw = b.solid("#694f28", 0.94);
        const dryStraw = b.solid("#c6a456", 0.92);
        const twine = b.solid("#3d2b18", 0.9);
        b.box(1.96, 0.44, 1.18, wetStraw, 0, 0.05, 0, grp);
        b.box(1.94, 0.48, 1.16, dryStraw, 0, 0.42, 0, grp);
        // Subtle straw texture ridges
        for (let i = -3; i <= 3; i++) {
            b.box(0.10, 0.04, 1.14, b.solid(i % 2 === 0 ? "#d9ba6c" : "#a9873d", 0.94), i * 0.26, 0.67, 0, grp);
        }
        for (const tx of [-0.52, 0.52]) {
            b.box(0.08, 0.94, 1.22, twine, tx, 0.26, 0, grp);
        }
    } else if (anim === "shed-roof") {
        grp.rotation.set(0.08, -0.18 + yaw * 0.85, -0.05);
        const tinA = b.smooth("#7f7c76", 0.64, 0.44);
        const tinB = b.smooth("#5c5650", 0.72, 0.36);
        const rust = b.solid("#7f4c2f", 0.86, 0.16);
        const wood = b.solid("#5e4328", 0.9);
        // Two pitched corrugated roof planes
        const lSlab = b.box(2.70, 0.10, 1.12, tinA, 0, 0.30, 0.46, grp);
        lSlab.rotation.x = 0.46;
        const rSlab = b.box(2.70, 0.10, 1.12, tinB, 0, 0.30, -0.46, grp);
        rSlab.rotation.x = -0.46;
        for (let i = -5; i <= 5; i++) {
            const rib = b.box(0.08, 0.06, 1.10, i % 3 === 0 ? rust : tinB, i * 0.22, 0.07, 0, lSlab);
            void rib;
        }
        b.box(2.92, 0.14, 0.16, wood, 0, 0.58, 0, grp);
    } else {
        // Empty 1950s wooden rowing boat listing with loose oar
        grp.rotation.set(0.06, 0.12 + yaw * 0.85, 0.07 + Math.sin(p) * 0.04);
        const hull = b.solid("#6f4e30", 0.88);
        const inner = b.solid("#3f2c1c", 0.92);
        const bench = b.solid("#9c784f", 0.86);
        const water = b.trans("#5c4327", 0.76, 0.28);

        const shape = new THREE.Shape();
        shape.moveTo(-1.52, 0);
        shape.quadraticCurveTo(-0.75, -0.78, 0.85, -0.68);
        shape.lineTo(1.56, 0);
        shape.quadraticCurveTo(0.85, 0.68, -0.75, 0.78);
        shape.closePath();
        const outerGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.54, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.04, bevelSegments: 1 });
        outerGeo.rotateX(-Math.PI / 2);
        outerGeo.translate(0, -0.14, 0);
        b.add(outerGeo, hull, grp);

        const inShape = new THREE.Shape();
        inShape.moveTo(-1.26, 0);
        inShape.quadraticCurveTo(-0.62, -0.56, 0.70, -0.50);
        inShape.lineTo(1.26, 0);
        inShape.quadraticCurveTo(0.70, 0.50, -0.62, 0.56);
        inShape.closePath();
        const inGeo = new THREE.ExtrudeGeometry(inShape, { depth: 0.18, bevelEnabled: false });
        inGeo.rotateX(-Math.PI / 2);
        inGeo.translate(0, 0.26, 0);
        b.add(inGeo, inner, grp);

        // Murky pooled water inside hull
        const pool = b.disc(0, 0.45, 0, 0.82, 0.36, "#5c4327", 0.82, grp);
        void pool;
        b.box(0.28, 0.08, 1.06, bench, -0.55, 0.44, 0, grp);
        b.box(0.28, 0.08, 1.02, bench, 0.42, 0.44, 0, grp);
        // Loose oar across gunwale
        const oar = b.limb(b.V(-1.05, 0.52, -0.35), b.V(1.15, 0.48, 0.48), 0.045, 0.04, b.solid("#c29a6c", 0.82), 6, grp);
        void oar;
        const blade = b.box(0.56, 0.04, 0.22, b.solid("#a88052", 0.84), 1.10, 0.47, 0.46, grp);
        blade.rotation.y = -0.36;
    }
}

function buildDrain(THREE, b, anim, frame, frames) {
    const p = phaseOf(frame, frames);
    const t = tOf(frame, frames);
    const iron = b.smooth("#3c4044", 0.58, 0.62);
    const waterMat = b.trans("#6d5030", 0.86, 0.24);
    const foamMat = b.trans("#eee5d2", 0.82, 0.65);

    if (anim === "culvert") {
        // Concrete roadside culvert headwall gushing brown water
        const conc = b.solid("#838077", 0.92);
        b.box(0.75, 1.65, 2.25, conc, -0.52, 0.82, 0);
        b.box(0.90, 0.16, 2.38, b.solid("#9a978e", 0.9), -0.52, 1.68, 0);
        // Wing walls
        b.box(0.65, 1.10, 0.24, conc, 0.02, 0.55, -0.96, b.root).rotation.y = -0.22;
        b.box(0.65, 1.10, 0.24, conc, 0.02, 0.55, 0.96, b.root).rotation.y = 0.22;
        // Dark culvert bore pipe
        const bore = b.cyl(0.46, 0.46, 0.42, 12, b.solid("#1e1b18", 0.96), -0.14, 0.54, 0);
        bore.rotation.z = Math.PI / 2;
        const rim = b.add(new THREE.TorusGeometry(0.48, 0.08, 7, 14), conc);
        rim.position.set(-0.10, 0.54, 0);
        rim.rotation.y = Math.PI / 2;
        // Brown splash pool on ground
        b.disc(0.68, 0.02, 0, 0.98, 0.72, "#634729", 0.72);
        // Gushing water arc
        const pulse = Math.sin(p) * 0.12;
        for (let i = 0; i < 4; i++) {
            const fp = (t + i * 0.25) % 1;
            const gush = b.add(new THREE.SphereGeometry(0.28 + fp * 0.18, 8, 6), i % 2 === 0 ? waterMat : foamMat);
            gush.position.set(-0.02 + fp * 1.18, 0.50 + pulse * (1 - fp) - fp * fp * 0.44, Math.sin(p + i) * 0.08);
            gush.scale.set(1.45, 0.72, 0.9);
            gush.userData.noShadow = true;
        }
        b.foamRing(0.86, 0.04, 0, 0.62 + Math.sin(p) * 0.12, 0.42, 0.72);
    } else {
        const isSpout = anim === "spout";
        // Puddle around grate
        b.disc(0, 0.02, 0, isSpout ? 1.15 : 0.88, isSpout ? 0.92 : 0.70, "#5e4326", isSpout ? 0.72 : 0.52);
        // Cast-iron street grate rim & bars
        b.cyl(0.68, 0.72, 0.10, 14, iron, 0, 0.05, 0);
        b.cyl(0.56, 0.56, 0.12, 14, b.solid("#1b1d1f", 0.96), 0, 0.05, 0);
        for (let i = -3; i <= 3; i++) {
            b.box(0.08, 0.13, 1.02, iron, i * 0.15, 0.06, 0);
        }
        if (isSpout) {
            const colH = 1.55 + Math.sin(p) * 0.25;
            const col = b.add(new THREE.CylinderGeometry(0.36, 0.28, colH, 10), waterMat);
            col.position.set(0, colH * 0.5 + 0.08, 0);
            col.userData.noShadow = true;
            // Frothy bursting crown
            for (let i = 0; i < 6; i++) {
                const a = (i / 6) * Math.PI * 2 + p;
                const fp = (t + i / 6) % 1;
                const drop = b.add(new THREE.SphereGeometry(0.14 + (1 - fp) * 0.10, 6, 6), foamMat);
                drop.position.set(Math.cos(a) * (0.22 + fp * 0.65), colH * (1 - fp * 0.78) + Math.sin(fp * Math.PI) * 0.35, Math.sin(a) * (0.22 + fp * 0.55));
                drop.userData.noShadow = true;
            }
            b.foamRing(0, 0.04, 0, 0.68 + t * 0.42, 0.52 + t * 0.30, Math.sin(t * Math.PI) * 0.78);
        } else {
            // Gentle bubbling seep
            for (let i = 0; i < 2; i++) {
                const rp = (t + i * 0.5) % 1;
                b.foamRing(0, 0.04, 0, 0.28 + rp * 0.56, 0.22 + rp * 0.44, (1 - rp) * 0.75);
            }
            const bub = b.add(new THREE.SphereGeometry(0.32, 8, 6), b.trans("#8b6a44", 0.85, 0.25));
            bub.position.set(0, 0.12 + Math.sin(p) * 0.06, 0);
            bub.scale.set(1.2, 0.5, 1.0);
            bub.userData.noShadow = true;
        }
    }
}

function buildRoofWavers(THREE, materials, b, anim, frame, frames) {
    const p = phaseOf(frame, frames);
    const t = tOf(frame, frames);

    // Floodwater base lapping around eaves
    b.disc(0, 0.02, 0, 2.28, 1.72, "#5a3f24", 0.72);
    b.foamRing(0, 0.04, 0, 2.02 + Math.sin(p) * 0.10, 1.52 + Math.cos(p) * 0.08, 0.66);

    if (anim === "family-lantern") {
        // Flat Mediterranean limewashed parapet roof
        const wall = b.solid("#c1b59e", 0.92);
        const wet = b.solid("#695239", 0.86);
        const deck = b.solid("#d4cab4", 0.9);
        b.box(3.8, 0.95, 2.8, wall, 0, 0.48, 0);
        b.box(3.84, 0.34, 2.84, wet, 0, 0.17, 0);
        b.box(3.6, 0.14, 2.6, deck, 0, 0.98, 0);
        // Parapet rim
        b.box(3.86, 0.28, 0.22, wall, 0, 1.12, 1.32);
        b.box(3.86, 0.28, 0.22, wall, 0, 1.12, -1.32);
        b.box(0.22, 0.28, 2.45, wall, -1.82, 1.12, 0);
        b.box(0.22, 0.28, 2.45, wall, 1.82, 1.12, 0);

        const p1 = buildPerson(THREE, materials, { coat: "#5a6a7c", hatColor: "#dfd6c2", hat: "headscarf", skirt: true, scale: 0.96, seed: 801 });
        p1.root.position.set(-0.85, 1.05, 0.12);
        p1.root.rotation.y = Math.PI;
        posePerson(p1, "wave-lantern", p, { frame, frames });
        addLantern(THREE, b, p1.leftHandMount, 0, -0.18, 0);
        b.root.add(p1.root);

        const p2 = buildPerson(THREE, materials, { coat: "#7f4d3d", hatColor: "#3c342d", hat: "fedora", scale: 0.98, seed: 802 });
        p2.root.position.set(0.85, 1.05, 0.06);
        p2.root.rotation.y = Math.PI;
        posePerson(p2, "wave-right", p + 0.9, { frame, frames });
        const cloth = b.box(0.85, 0.45, 0.06, b.solid("#f4efe2", 0.9), 0.45, -0.22, 0, p2.rightArm.handMount);
        cloth.rotation.z = Math.sin(p) * 0.2;
        b.root.add(p2.root);
    } else if (anim === "townspeople-wave") {
        // Pitched terracotta village roof ridge emerging from brown floodwater
        const tileA = b.solid("#944e35", 0.88);
        const tileB = b.solid("#743b28", 0.9);
        const g = new THREE.Group();
        const lS = b.box(3.9, 0.18, 2.15, tileA, 0, 0.72, 0.72, g);
        lS.rotation.x = 0.62;
        const rS = b.box(3.9, 0.18, 2.15, tileB, 0, 0.72, -0.72, g);
        rS.rotation.x = -0.62;
        // Tile course ridges
        for (let k = -2; k <= 2; k++) {
            b.box(3.88, 0.07, 0.14, tileB, 0, 0.12, k * 0.38, lS);
        }
        // Ridge beam & chimney
        b.box(4.0, 0.22, 0.26, b.solid("#aa5c40", 0.88), 0, 1.32, 0, g);
        b.box(0.68, 1.35, 0.68, b.solid("#7d6b5d", 0.92), 1.35, 1.38, -0.32, g);
        b.box(0.78, 0.16, 0.78, b.solid("#5a4d44", 0.92), 1.35, 2.08, -0.32, g);
        b.root.add(g);

        const c1 = buildPerson(THREE, materials, { coat: "#685545", hatColor: "#3c322a", hat: "flatcap", scale: 0.94, seed: 803 });
        c1.root.position.set(-0.78, 1.28, 0.18);
        c1.root.rotation.y = Math.PI;
        posePerson(c1, "wave-right", p, { frame, frames });
        const sheet = b.box(1.0, 0.56, 0.06, b.solid("#f5f0e3", 0.92), 0.52, -0.25, 0, c1.rightArm.handMount);
        sheet.rotation.z = Math.sin(p) * 0.22;
        b.root.add(c1.root);

        const c2 = buildPerson(THREE, materials, { coat: "#526977", hatColor: "#c8b79b", hat: "cloche", skirt: true, scale: 0.92, seed: 804 });
        c2.root.position.set(0.55, 1.28, 0.18);
        c2.root.rotation.y = Math.PI;
        posePerson(c2, "wave-right", p + 1.1, { frame, frames });
        b.root.add(c2.root);
    } else {
        // Grey slate roof with 1950s soldier waving bright signal cloth
        const slateA = b.solid("#5e666e", 0.84);
        const slateB = b.solid("#434950", 0.86);
        const lS = b.box(3.8, 0.18, 2.1, slateA, 0, 0.72, 0.72);
        lS.rotation.x = 0.62;
        const rS = b.box(3.8, 0.18, 2.1, slateB, 0, 0.72, -0.72);
        rS.rotation.x = -0.62;
        for (let k = -2; k <= 2; k++) {
            b.box(3.78, 0.06, 0.12, slateB, 0, 0.12, k * 0.36, lS);
        }
        b.box(3.9, 0.20, 0.24, b.solid("#79828a", 0.82), 0, 1.32, 0);

        const sol = buildPerson(THREE, materials, { coat: "#5e6b47", vest: "#4d593a", hatColor: "#4a5838", hat: "soldier", scale: 1.02, seed: 805 });
        sol.root.position.set(-0.08, 1.30, 0.08);
        sol.root.rotation.y = Math.PI;
        posePerson(sol, "wave-right", p, { frame, frames });
        const cloth = b.box(1.05, 0.50, 0.06, b.solid("#e6c352", 0.86), 0.55, -0.22, 0, sol.rightArm.handMount);
        cloth.rotation.z = Math.sin(p) * 0.24;
        b.root.add(sol.root);
    }
    void t;
}

function buildExampleHouse3D(b, { wetLine = true, mud = false, dryMud = false, submerged = false, p = 0 }) {
    if (mud) {
        b.disc(0, 0.02, 0.1, 2.45, 1.85, dryMud ? "#7c6548" : "#4b3620", 0.84);
        b.disc(0.15, 0.03, 0.2, 1.75, 1.25, dryMud ? "#937a58" : "#3a2918", 0.72);
        if (dryMud) {
            const cr = b.solid("#3c2b1a", 0.95);
            for (const [cx, cz, ry] of [[-1.3, 0.9, 0.3], [1.2, 0.8, -0.4], [0.1, 1.35, 0.15], [-0.9, -0.9, -0.2]]) {
                const line = b.box(0.85, 0.04, 0.07, cr, cx, 0.05, cz);
                line.rotation.y = ry;
            }
        }
    }
    const wall = b.solid("#cec4b1", 0.90);
    const wet = b.solid("#4c3721", 0.86);
    const trim = b.solid("#3b3025", 0.88);
    const win = b.smooth("#313a42", 0.35, 0.35);
    const pane = b.glow("#d9b465", 0.55, 0.95);
    const roofA = b.solid("#5f5a52", 0.88);
    const roofB = b.solid("#46423c", 0.9);

    b.box(2.72, 1.65, 2.08, wall, 0, 0.82, 0);
    if (wetLine) {
        b.box(2.76, 0.68, 2.12, wet, 0, 0.34, 0);
        b.box(2.78, 0.07, 2.14, b.solid("#2f2113", 0.95), 0, 0.70, 0);
    }
    // Door + windows
    b.box(0.56, 0.86, 0.08, trim, 0, 0.43, 1.05);
    for (const wx of [-0.78, 0.78]) {
        b.box(0.52, 0.52, 0.08, win, wx, 1.12, 1.05);
        b.box(0.20, 0.36, 0.09, pane, wx - 0.10, 1.12, 1.055);
    }
    // Pitched slate roof
    const lS = b.box(3.04, 0.14, 1.62, roofA, 0, 1.98, 0.56);
    lS.rotation.x = 0.58;
    const rS = b.box(3.04, 0.14, 1.62, roofB, 0, 1.98, -0.56);
    rS.rotation.x = -0.58;
    b.box(3.08, 0.16, 0.22, b.solid("#706a61", 0.88), 0, 2.42, 0);
    b.box(0.46, 0.72, 0.46, b.solid("#7b5444", 0.92), 0.92, 2.44, -0.35);

    if (submerged) {
        b.disc(0, 0.02, 0.1, 2.55, 1.92, "#624628", 0.62);
        b.box(2.90, 0.42, 2.26, b.trans("#684b2c", 0.64, 0.22), 0, 0.21, 0).userData.noShadow = true;
        b.foamRing(0, 0.05, 0.05, 2.12 + Math.sin(p) * 0.12, 1.56 + Math.cos(p) * 0.08, 0.76);
        b.foamRing(0, 0.06, 0.05, 2.38 + Math.cos(p) * 0.14, 1.75 + Math.sin(p) * 0.10, 0.50);
    }
}

function buildFloodBuilding(THREE, b, anim, frame, frames) {
    const p = phaseOf(frame, frames);
    if (anim === "standing-water") {
        // Reusable translucent standing-water skirt
        b.disc(0, 0.02, 0, 2.40, 1.76, "#5e4326", 0.56);
        b.foamRing(0, 0.04, 0, 2.08 + Math.sin(p) * 0.10, 1.48 + Math.cos(p) * 0.08, 0.72);
        b.foamRing(0, 0.05, 0, 2.32 + Math.cos(p) * 0.10, 1.66 + Math.sin(p) * 0.08, 0.48);
    } else if (anim === "wet-line") {
        // Reusable high-water stain band (frame 0 low, frame 1 high)
        const h = frame === 0 ? 0.68 : 1.24;
        b.box(3.1, h, 0.26, b.trans("#47321c", 0.74, 0.9), 0, h * 0.5, 0).userData.noShadow = true;
        b.box(3.12, 0.10, 0.28, b.solid("#2c1d0f", 0.95), 0, h, 0);
    } else if (anim === "mud-after") {
        const dry = frame === 1;
        b.disc(0, 0.02, 0, 2.38, 1.68, dry ? "#80684b" : "#4b3620", 0.84);
        b.disc(0.15, 0.03, 0.1, 1.62, 1.12, dry ? "#9b815e" : "#3a2918", 0.68);
        if (dry) {
            const cr = b.solid("#3d2c1b", 0.96);
            for (const [cx, cz, ry, w] of [[-0.6, 0.2, 0.45, 1.2], [0.5, -0.3, -0.5, 1.1], [0.1, 0.65, 0.12, 1.3], [-1.0, -0.45, 1.0, 0.9], [1.1, 0.35, 0.85, 0.8]]) {
                const m = b.box(w, 0.04, 0.07, cr, cx, 0.05, cz);
                m.rotation.y = ry;
            }
        } else {
            b.disc(-0.4, 0.04, -0.1, 0.55, 0.32, "#877660", 0.36);
        }
    } else if (anim === "example-mud") {
        buildExampleHouse3D(b, { wetLine: true, mud: true, dryMud: frame === 1, submerged: false, p });
    } else {
        buildExampleHouse3D(b, { wetLine: true, mud: false, submerged: true, p });
    }
}

function buildDike(THREE, b, anim, frame, frames) {
    const p = phaseOf(frame, frames);
    const t = tOf(frame, frames);
    const isBreak = anim === "break";
    const isPour = anim === "pour";
    const isSeep = anim === "seep";
    const prog = isBreak ? (frames > 1 ? frame / (frames - 1) : 1) : 0;

    // Upstream high brown water backed up on the left (-X)
    const waterMat = b.trans("#5d4327", 0.82, 0.24);
    const foamMat = b.trans("#eee5d2", 0.78, 0.65);
    const up = b.box(2.25, 0.58, 3.25, waterMat, -1.22, 0.29, 0);
    up.userData.noShadow = true;
    for (let i = 0; i < 3; i++) {
        const w = b.box(1.15, 0.04, 0.14, foamMat, -1.25 + Math.sin(p + i) * 0.16, 0.60, -0.95 + i * 0.95);
        w.userData.noShadow = true;
    }

    const earthMat = b.solid("#7a6445", 0.95);
    const concreteMat = b.solid("#8c8b83", 0.92);
    const bagLight = b.solid("#b6a37e", 0.94);
    const bagWet = b.solid("#7f6c4e", 0.92);
    const stakeMat = b.solid("#4e3a26", 0.92);

    const drawBerm = (z0, z1) => {
        const len = z1 - z0;
        if (len <= 0.15) return;
        const cz = (z0 + z1) * 0.5;
        // Sloped trapezoidal 3D earthen/concrete embankment profile
        const prof = new THREE.Shape();
        prof.moveTo(-0.78, 0);
        prof.lineTo(-0.36, 0.98);
        prof.lineTo(0.36, 0.98);
        prof.lineTo(0.84, 0);
        prof.closePath();
        const geo = new THREE.ExtrudeGeometry(prof, { depth: len, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.03, bevelSegments: 1 });
        geo.translate(0, 0, -len * 0.5);
        const berm = b.add(geo, earthMat);
        berm.position.set(0, 0, cz);
        // Concrete inner core cap on crest
        b.box(0.72, 0.14, len * 0.98, concreteMat, 0, 1.00, cz);
        // Stacked burlap sandbag courses on top
        const count = Math.max(1, Math.round(len / 0.48));
        for (let i = 0; i < count; i++) {
            const bz = z0 + 0.24 + (i / Math.max(1, count)) * (len - 0.12);
            const mat = (isSeep && i % 2 === 0) ? bagWet : bagLight;
            const bag = b.box(0.46, 0.20, 0.34, mat, -0.10 + (i % 2) * 0.18, 1.15, bz);
            bag.rotation.y = (i % 2 === 0 ? 0.08 : -0.06);
        }
        // Timber reinforcement stakes along dry downstream face (+X)
        const sCount = Math.max(1, Math.round(len / 0.72));
        for (let i = 0; i < sCount; i++) {
            const sz = z0 + 0.32 + (i / Math.max(1, sCount)) * (len - 0.24);
            b.cyl(0.065, 0.075, 1.05, 6, stakeMat, 0.56, 0.50, sz).rotation.z = -0.22;
        }
    };

    const gapHalf = isPour ? 0.78 : isBreak ? Math.max(0, (prog - 0.25) / 0.75) * 0.78 : 0;
    if (gapHalf < 0.06) {
        drawBerm(-1.72, 1.72);
    } else {
        drawBerm(-1.72, -gapHalf);
        drawBerm(gapHalf, 1.72);
    }

    if (isSeep) {
        for (const rz of [-0.55, 0.55]) {
            b.disc(0.95, 0.02, rz, 0.55, 0.34, "#4b3620", 0.76);
            b.box(0.75, 0.05, 0.14, waterMat, 0.85, 0.05, rz).userData.noShadow = true;
            b.foamRing(1.22, 0.04, rz, 0.22 + t * 0.14, 0.16 + t * 0.10, (1 - t) * 0.65);
        }
    } else if (isBreak) {
        // Dark breach fracture crack on frame 0 widening into full breach
        if (prog < 0.45) {
            b.box(1.15, 1.02, 0.22 + prog * 0.45, b.solid("#2c2218", 0.96), 0.12, 0.56, 0);
        }
        // Tumbling burlap sandbags pushed downstream
        const eff = 0.20 + prog * 0.80;
        for (let i = 0; i < 4; i++) {
            const bx = 0.25 + eff * (0.65 + i * 0.34);
            const bz = (i % 2 === 0 ? -1 : 1) * (0.18 + i * 0.16) * (0.4 + eff * 0.6);
            const bag = b.box(0.46, 0.22, 0.32, bagWet, bx, Math.max(0.14, 0.68 - eff * 0.54), bz);
            bag.rotation.set(eff * 0.9, eff * (i % 2 ? 1.2 : -1.1), eff * 0.6);
        }
        const plume = b.add(new THREE.SphereGeometry(0.45 + eff * 0.58, 10, 8), waterMat);
        plume.position.set(0.35 + eff * 0.72, 0.24, 0);
        plume.scale.set(1.5, 0.45, 0.85);
        plume.userData.noShadow = true;
    } else if (isPour) {
        // Foaming spillway torrent roaring through the breach
        const tor = b.box(2.15, 0.48, 1.55, waterMat, 0.98, 0.24, 0);
        tor.userData.noShadow = true;
        b.disc(1.58, 0.02, 0, 1.25, 1.15, "#5e4326", 0.65);
        for (let i = 0; i < 5; i++) {
            const fp = (t + i * 0.2) % 1;
            const fx = 0.05 + fp * 1.95;
            const fz = ((i - 2) / 2) * (0.35 + fp * 0.55);
            const streak = b.box(0.55, 0.08, 0.16, foamMat, fx, 0.50 - fp * 0.38, fz);
            streak.userData.noShadow = true;
        }
        for (let i = 0; i < 4; i++) {
            const sp = b.add(new THREE.SphereGeometry(0.24, 7, 6), foamMat);
            sp.position.set(0.18 + Math.cos(p + i) * 0.10, 0.44, -0.52 + i * 0.34);
            sp.scale.set(1.1, 0.58, 0.95);
            sp.userData.noShadow = true;
        }
    }
}

export function buildGv131FloodModel(THREE, materials, spriteId, animName, frame, frames) {
    const b = createBuilder(THREE, 7300 + frame * 17);
    if (spriteId === "n-flood-debris") buildDebris(THREE, b, animName, frame, frames);
    else if (spriteId === "n-flood-drain") buildDrain(THREE, b, animName, frame, frames);
    else if (spriteId === "n-flood-roof-wavers") buildRoofWavers(THREE, materials, b, animName, frame, frames);
    else if (spriteId === "n-flood-building") buildFloodBuilding(THREE, b, animName, frame, frames);
    else if (spriteId === "n-flood-dike") buildDike(THREE, b, animName, frame, frames);
    return b.finalize();
}
