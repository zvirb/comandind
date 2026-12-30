/**
 * Shared 1950s parametric 3D HD PBR naval-yard & pier modular part builders (B20/NV12/GV50).
 *
 * Parts:
 *  - `slipway-piece` (2x2, 4-facing, open-water launch ways — NO solid water plane!)
 *  - `dry-dock`      (3x3, 4-facing, coastal graving basin, caisson gate & sparks)
 *  - `harbour-crane` (2x2, 1-facing, slewing dockside crane / shearlegs / portal jib)
 *  - `torpedo-store` (2x2, 1-facing, bermed torpedo & shell magazine)
 *  - `pier-berth`    (2x3, 4-facing, open-water caisson/trestle/quay deck — NO water plane!)
 */
import {
    Z_DEPTH_SCALE,
    createHazardStripeMaterial,
    createDamageScorchGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

function factionStyle(faction) {
    if (faction === "factionB") {
        return {
            key: "b",
            seed: 4800,
            stone: "#7D6242",
            stoneDark: "#4B3B28",
            accent: "#D98A36",
            steel: "#4E4539",
            dark: "#2C2620",
            deck: "#8A6A42",
            beacon: "#FF9F36"
        };
    }
    if (faction === "factionC") {
        return {
            key: "c",
            seed: 4900,
            stone: "#D8D3C4",
            stoneDark: "#707880",
            accent: "#C87643",
            steel: "#4E5860",
            dark: "#2E353C",
            deck: "#B8B4A6",
            beacon: "#6EF2AA"
        };
    }
    return {
        key: "a",
        seed: 4700,
        stone: "#84867E",
        stoneDark: "#4E5250",
        accent: "#6FB1E4",
        steel: "#56604A",
        dark: "#282D2B",
        deck: "#63665E",
        beacon: "#FFA824"
    };
}

function makeIsoScaffold(THREE, materials, w, d, h, seed) {
    const g = new THREE.Group();
    const mat = materials.createMetalMaterial("#C89B2E", { seed, roughness: 0.48, metalness: 0.56 });
    const hw = w * 0.45;
    const hd = d * 0.45;
    for (const sx of [-hw, hw]) {
        for (const sz of [-hd, hd]) {
            const p = new THREE.Mesh(new THREE.BoxGeometry(0.08, h, 0.08), mat);
            p.position.set(sx, h * 0.5, sz);
            g.add(p);
        }
    }
    for (const hy of [0.28, h - 0.10]) {
        for (const sz of [-hd, hd]) {
            const b = new THREE.Mesh(new THREE.BoxGeometry(hw * 2, 0.06, 0.06), mat);
            b.position.set(0, hy, sz);
            g.add(b);
        }
        for (const sx of [-hw, hw]) {
            const b = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, hd * 2), mat);
            b.position.set(sx, hy, 0);
            g.add(b);
        }
    }
    return g;
}

function makeIsoRubble(THREE, materials, w, d, seed, color) {
    const g = new THREE.Group();
    const matA = materials.createArmorMaterial(color, { seed, seamCount: 1, rivetDensity: 0, wear: 0.65 });
    const matB = materials.createMetalMaterial("#2E3336", { seed: seed + 1, roughness: 0.72, metalness: 0.4 });
    const chunks = [
        [-w * 0.25, 0.14, -d * 0.22, 0.68, 0.24, 0.62, 0.2, matA],
        [w * 0.24, 0.12, 0.18, 0.62, 0.20, 0.52, -0.3, matB],
        [0, 0.10, d * 0.24, 0.74, 0.16, 0.44, 0.12, matA]
    ];
    for (const [x, y, z, sx, sy, sz, ry, mat] of chunks) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
        m.position.set(x, y, z);
        m.rotation.y = ry;
        g.add(m);
    }
    return g;
}

export function buildNavalPortPart(THREE, materials, { kind, faction = "factionA" }) {
    const style = factionStyle(faction);
    const { markTeam } = materials;

    const stone = materials.createArmorMaterial(style.stone, { seed: style.seed + 1, seamCount: 3, rivetDensity: 0.12 });
    const stoneDark = materials.createArmorMaterial(style.stoneDark, { seed: style.seed + 2, seamCount: 2, rivetDensity: 0.1 });
    const accent = materials.createArmorMaterial(style.accent, { seed: style.seed + 3, seamCount: 1, rivetDensity: 0.16 });
    const steel = materials.createMetalMaterial(style.steel, { seed: style.seed + 4, roughness: 0.48, metalness: 0.66 });
    const dark = materials.createMetalMaterial(style.dark, { seed: style.seed + 5, roughness: 0.56, metalness: 0.68 });
    const deck = materials.createArmorMaterial(style.deck, { seed: style.seed + 6, seamCount: 3, rivetDensity: 0.2 });
    const hazardMat = createHazardStripeMaterial(THREE, "#D9A832", "#22262A");
    const earthBerm = materials.createArmorMaterial("#6D654E", { seed: style.seed + 7, seamCount: 1, rivetDensity: 0, wear: 0.7 });
    const beacon = materials.createEmissiveMaterial(style.beacon, 1.45);
    const sparkCore = materials.createEmissiveMaterial("#FFF4C2", 3.2);

    const emissiveMats = [beacon, sparkCore];
    const baseEmissiveIntensities = [1.45, 3.2];

    const is4Facing = kind === "slipway-piece" || kind === "dry-dock" || kind === "pier-berth";
    const widthTiles = kind === "dry-dock" ? 3 : 2;
    const heightTiles = kind === "dry-dock" || kind === "pier-berth" ? 3 : 2;
    const scaffoldH = kind === "harbour-crane" ? 1.95 : kind === "dry-dock" ? 1.25 : 0.95;

    const root = new THREE.Group();
    const zScaleGroup = new THREE.Group();
    zScaleGroup.scale.set(1, 1, Z_DEPTH_SCALE);
    root.add(zScaleGroup);

    const facingPivot = new THREE.Group();
    zScaleGroup.add(facingPivot);

    const body = new THREE.Group();
    facingPivot.add(body);

    let animate = () => {};

    if (kind === "slipway-piece") {
        // Open-water flanking piers + submerged keel rails (NO opaque water plane!)
        for (const sx of [-0.74, 0.74]) {
            const pier = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.20, 1.94), stone);
            pier.position.set(sx, 0.10, 0);
            body.add(pier);
            const curb = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.06, 1.92), accent);
            curb.position.set(sx > 0 ? sx - 0.16 : sx + 0.16, 0.23, 0);
            markTeam(curb);
            body.add(curb);
        }
        // Submerged launch rails & timber keel cradles
        for (const rx of [-0.30, 0.30]) {
            const rail = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.05, 1.98), dark);
            rail.position.set(rx, 0.04, 0);
            body.add(rail);
        }
        for (const cz of [-0.62, 0, 0.62]) {
            const tie = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.05, 0.12), stoneDark);
            tie.position.set(0, 0.05, cz);
            body.add(tie);
        }
        // Seaward navigation beacon
        for (const bx of [-0.74, 0.74]) {
            const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.058, 7, 6), beacon);
            lamp.position.set(bx, 0.30, 0.84);
            body.add(lamp);
        }
    } else if (kind === "dry-dock") {
        // Land row (Z in [-1.5, -0.5]): concrete pump house headwall
        const headWall = new THREE.Mesh(new THREE.BoxGeometry(2.88, 0.32, 0.96), stone);
        headWall.position.set(0, 0.16, -1.00);
        body.add(headWall);
        const pumpHouse = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.54, 0.68), steel);
        pumpHouse.position.set(-0.62, 0.58, -1.02);
        body.add(pumpHouse);
        const roofStripe = new THREE.Mesh(new THREE.BoxGeometry(1.20, 0.08, 0.24), accent);
        roofStripe.position.set(-0.62, 0.88, -1.02);
        markTeam(roofStripe);
        body.add(roofStripe);

        // Flooding graving basin flanking walls (open water inside!)
        for (const sx of [-1.20, 1.20]) {
            const wall = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.34, 1.98), stone);
            wall.position.set(sx, 0.17, 0.46);
            body.add(wall);
            const hz = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 1.96), hazardMat);
            hz.position.set(sx > 0 ? sx - 0.18 : sx + 0.18, 0.35, 0.46);
            body.add(hz);
        }
        // Keel blocks across dry-dock floor
        for (const bz of [-0.18, 0.38, 0.92]) {
            const block = new THREE.Mesh(new THREE.BoxGeometry(1.60, 0.06, 0.18), stoneDark);
            block.position.set(0, 0.03, bz);
            body.add(block);
        }
        // Steel caisson flood gate across seaward end
        const gate = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.30, 0.16), dark);
        gate.position.set(0, 0.18, 1.38);
        body.add(gate);
        const sparks = new THREE.Group();
        sparks.position.set(0.24, 0.32, 0.36);
        body.add(sparks);
        const sMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), sparkCore);
        sparks.add(sMesh);
        for (const bx of [-1.20, 1.20]) {
            const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.065, 7, 6), beacon);
            lamp.position.set(bx, 0.46, 1.32);
            body.add(lamp);
        }
        animate = (mode, f) => {
            sparks.visible = mode === "active" && f % 2 === 1;
            beacon.emissiveIntensity = mode === "active" ? (f % 2 === 0 ? 2.4 : 0.9) : 1.2;
        };
    } else if (kind === "harbour-crane") {
        // Land plinth (2x2) + tall slewing hammerhead/portal crane
        const pad = new THREE.Mesh(new THREE.BoxGeometry(1.90, 0.16, 1.90), stone);
        pad.position.set(0, 0.08, 0);
        zScaleGroup.add(pad);
        const ped = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.24, 0.84), stoneDark);
        ped.position.set(0, 0.28, 0);
        body.add(ped);
        const pivot = new THREE.Group();
        pivot.position.set(0, 0.40, 0);
        body.add(pivot);
        for (const [lx, lz] of [[-0.24, -0.24], [0.24, -0.24], [-0.24, 0.24], [0.24, 0.24]]) {
            const leg = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.48, 0.09), dark);
            leg.position.set(lx, 0.74, lz);
            pivot.add(leg);
        }
        const boom = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.22, 1.88), steel);
        boom.position.set(0, 1.56, 0.20);
        pivot.add(boom);
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 1.20), accent);
        stripe.position.set(0, 1.68, 0.34);
        markTeam(stripe);
        pivot.add(stripe);
        const cw = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.34, 0.46), dark);
        cw.position.set(0, 1.56, -0.68);
        pivot.add(cw);
        const tipLamp = new THREE.Mesh(new THREE.SphereGeometry(0.068, 7, 6), beacon);
        tipLamp.position.set(0, 1.76, 1.10);
        pivot.add(tipLamp);
        const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.72, 6), dark);
        cable.position.set(0, 1.08, 0.88);
        pivot.add(cable);
        const hook = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.22), hazardMat);
        hook.position.set(0, 0.68, 0.88);
        pivot.add(hook);
        animate = (mode, f, total) => {
            const ph = (f / Math.max(1, total)) * Math.PI * 2;
            pivot.rotation.y = mode === "active" ? -0.3 + Math.sin(ph) * 0.65 : -0.25 + Math.sin(ph) * 0.12;
        };
    } else if (kind === "torpedo-store") {
        // Bermed naval torpedo & shell magazine (2x2)
        const pad = new THREE.Mesh(new THREE.BoxGeometry(1.90, 0.08, 1.90), stone);
        pad.position.set(0, 0.04, 0);
        zScaleGroup.add(pad);
        for (const [bx, bz, bw, bd] of [[-0.78, 0, 0.26, 1.58], [0.78, 0, 0.26, 1.58], [0, -0.76, 1.54, 0.26]]) {
            const berm = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.54, bd), earthBerm);
            berm.position.set(bx, 0.30, bz);
            body.add(berm);
        }
        // Two green/grey torpedoes on greased timber racks
        for (const tx of [-0.26, 0.26]) {
            const torp = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.02, 10), steel);
            torp.rotation.x = Math.PI * 0.5;
            torp.position.set(tx, 0.24, -0.06);
            body.add(torp);
            const band = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.118, 0.14, 10), accent);
            band.rotation.x = Math.PI * 0.5;
            band.position.set(tx, 0.24, 0.32);
            markTeam(band);
            body.add(band);
        }
        const warn = new THREE.Mesh(new THREE.SphereGeometry(0.06, 7, 6), beacon);
        warn.position.set(0.68, 0.64, -0.76);
        body.add(warn);
    } else if (kind === "pier-berth") {
        // Open-water pier deck extension (2x3) supported on 2 sunken caissons (NO solid water plane!)
        for (const cz of [-0.88, 0.88]) {
            const caisson = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.28, 0.68), stone);
            caisson.position.set(0, 0.14, cz);
            body.add(caisson);
            for (const sx of [-0.72, 0.72]) {
                const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 0.16, 8), dark);
                bollard.position.set(sx, 0.44, cz);
                body.add(bollard);
            }
        }
        const slab = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.08, 2.96), deck);
        slab.position.set(0, 0.32, 0);
        body.add(slab);
        for (const sx of [-0.62, 0.62]) {
            const curb = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.12, 2.94), accent);
            curb.position.set(sx, 0.40, 0);
            markTeam(curb);
            body.add(curb);
        }
        const tipHz = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.05, 0.14), hazardMat);
        tipHz.position.set(0, 0.38, 1.38);
        body.add(tipHz);
        for (const bx of [-0.68, 0.68]) {
            const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.062, 7, 6), beacon);
            lamp.position.set(bx, 0.56, 1.32);
            body.add(lamp);
        }
    }

    const scaffold = makeIsoScaffold(THREE, materials, widthTiles, heightTiles, scaffoldH, style.seed + 50);
    (is4Facing ? facingPivot : zScaleGroup).add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [0, scaffoldH * 0.35, 0, 0.32, false],
        [0.34, 0.22, 0.32, 0.28, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = makeIsoRubble(THREE, materials, widthTiles, heightTiles, style.seed + 70, style.stone);
    (is4Facing ? facingPivot : zScaleGroup).add(rubble);

    return {
        root,
        applyPose(anim, frameIdx, totalFrames, facing = 0) {
            if (is4Facing) facingPivot.rotation.y = (facing || 0) * (Math.PI / 2);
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
