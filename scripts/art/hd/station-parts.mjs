/**
 * Shared 1950s parametric 3D HD PBR railway station part builders (B20/EC42/GV50).
 *
 * Parts:
 *  - `platform-piece` (3x2, seamless track bed at exact `trackZ = 0.54` + canopy & lamps)
 *  - `rail-siding`    (3x1, parallel passing spur with ballast, sleepers, rails & signal)
 *  - `rail-ramp`      (2x2, heavy vehicle loading ramp + water/coal/fuel stage)
 */
import {
    Z_DEPTH_SCALE,
    createGroundPlate,
    createHazardStripeMaterial,
    createScaffoldGroup,
    createDamageScorchGroup,
    createRubbleGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

function factionStyle(faction) {
    if (faction === "factionB") {
        return {
            key: "b",
            seed: 4500,
            slab: "#705D43",
            curb: "#3A3124",
            platform: "#7A5D3B",
            canopy: "#5E523F",
            accent: "#D98A36",
            metal: "#4A4136",
            ballast: "#63533C",
            lamp: "#FFA03A"
        };
    }
    if (faction === "factionC") {
        return {
            key: "c",
            seed: 4600,
            slab: "#7A7973",
            curb: "#3F4140",
            platform: "#CFC9BA",
            canopy: "#DCD5C3",
            accent: "#C87643",
            metal: "#3A424A",
            ballast: "#6D6D6A",
            lamp: "#FFE2A0"
        };
    }
    return {
        key: "a",
        seed: 4400,
        slab: "#5E5D57",
        curb: "#333432",
        platform: "#7D807D",
        canopy: "#596248",
        accent: "#6FB1E4",
        metal: "#282C30",
        ballast: "#63605A",
        lamp: "#FFB347"
    };
}

export function buildStationPart(THREE, materials, { kind, faction = "factionA" }) {
    const style = factionStyle(faction);
    const { markTeam } = materials;

    const concrete = materials.createArmorMaterial(style.platform, { seed: style.seed + 1, seamCount: 3, rivetDensity: 0.14 });
    const canopyMat = materials.createArmorMaterial(style.canopy, { seed: style.seed + 2, seamCount: 2, rivetDensity: 0.35 });
    const accentMat = materials.createArmorMaterial(style.accent, { seed: style.seed + 3, seamCount: 1, rivetDensity: 0.15 });
    const darkSteel = materials.createMetalMaterial(style.metal, { seed: style.seed + 4, roughness: 0.52, metalness: 0.68 });
    const railSteel = materials.createMetalMaterial("#9FA6AE", { seed: style.seed + 5, roughness: 0.34, metalness: 0.85 });
    const timber = materials.createArmorMaterial("#5E452E", { seed: style.seed + 6, seamCount: 2, rivetDensity: 0.08 });
    const ballast = materials.createArmorMaterial(style.ballast, { seed: style.seed + 7, seamCount: 1, rivetDensity: 0.04 });
    const hazardMat = createHazardStripeMaterial(THREE, "#D9A832", "#262A2E");
    const crateWood = materials.createArmorMaterial("#7D6B48", { seed: style.seed + 8, seamCount: 2, rivetDensity: 0.1 });
    const lampMat = materials.createEmissiveMaterial(style.lamp, 1.25);

    const emissiveMats = [lampMat];
    const baseEmissiveIntensities = [1.25];

    const widthTiles = kind === "rail-ramp" ? 2 : 3;
    const heightTiles = kind === "rail-siding" ? 1 : 2;
    const scaffoldH = kind === "rail-siding" ? 0.95 : 1.35;

    const root = new THREE.Group();
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: style.slab,
        curbColor: style.curb,
        seed: style.seed
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    if (kind === "platform-piece") {
        // Exact match with `a/b/c-rail-station.mjs` trackZ = 0.54
        const trackZ = 0.54;
        const ballastBed = new THREE.Mesh(new THREE.BoxGeometry(2.98, 0.06, 0.96), ballast);
        ballastBed.position.set(0, 0.06, trackZ);
        body.add(ballastBed);
        for (let x = -1.32; x <= 1.34; x += 0.24) {
            const sleeper = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.04, 0.80), timber);
            sleeper.position.set(x, 0.095, trackZ);
            body.add(sleeper);
        }
        for (const rz of [trackZ - 0.25, trackZ + 0.25]) {
            const rail = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.055, 0.06), railSteel);
            rail.position.set(0, 0.13, rz);
            body.add(rail);
        }
        // Raised loading platform along north edge (joins seamlessly on both ends)
        const platform = new THREE.Mesh(new THREE.BoxGeometry(2.98, 0.22, 1.24), concrete);
        platform.position.set(0, 0.14, -0.58);
        body.add(platform);
        const lip = new THREE.Mesh(new THREE.BoxGeometry(2.98, 0.04, 0.12), hazardMat);
        lip.position.set(0, 0.26, -0.02);
        body.add(lip);

        // Open canopy roof on slender steel/porcelain columns
        for (const px of [-1.18, 0, 1.18]) {
            const col = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.82, 8), darkSteel);
            col.position.set(px, 0.64, -0.68);
            body.add(col);
        }
        const canopy = new THREE.Mesh(new THREE.BoxGeometry(2.92, 0.08, 1.06), canopyMat);
        canopy.position.set(0, 1.06, -0.58);
        body.add(canopy);
        const fascia = new THREE.Mesh(new THREE.BoxGeometry(2.92, 0.07, 0.10), accentMat);
        fascia.position.set(0, 1.08, -0.04);
        markTeam(fascia);
        body.add(fascia);

        // Stacked cargo crates & twin platform lanterns
        for (const [cx, cz] of [[-0.65, -0.78], [0.58, -0.74]]) {
            const c = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.22, 0.28), crateWood);
            c.position.set(cx, 0.36, cz);
            body.add(c);
        }
        for (const lx of [-1.25, 1.25]) {
            const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.032, 0.56, 6), darkSteel);
            pole.position.set(lx, 0.52, -0.10);
            body.add(pole);
            const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 7, 6), lampMat);
            bulb.position.set(lx, 0.82, -0.10);
            body.add(bulb);
        }
    } else if (kind === "rail-siding") {
        // Parallel passing track (3x1) with ballast, sleepers, twin rails & semaphore mast
        const bed = new THREE.Mesh(new THREE.BoxGeometry(2.96, 0.06, 0.96), ballast);
        bed.position.set(0, 0.06, 0);
        body.add(bed);
        for (let x = -1.32; x <= 1.34; x += 0.24) {
            const sleeper = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.04, 0.78), timber);
            sleeper.position.set(x, 0.095, 0);
            body.add(sleeper);
        }
        for (const rz of [-0.24, 0.24]) {
            const rail = new THREE.Mesh(new THREE.BoxGeometry(2.98, 0.055, 0.06), railSteel);
            rail.position.set(0, 0.13, rz);
            body.add(rail);
        }
        // Semaphore signal post
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.92, 6), darkSteel);
        mast.position.set(1.16, 0.52, -0.44);
        body.add(mast);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.03), accentMat);
        arm.position.set(1.02, 0.88, -0.44);
        markTeam(arm);
        body.add(arm);
        const sig = new THREE.Mesh(new THREE.SphereGeometry(0.055, 7, 6), lampMat);
        sig.position.set(1.16, 0.98, -0.44);
        body.add(sig);
        // Switch lever box
        const sw = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.22), darkSteel);
        sw.position.set(-1.12, 0.16, -0.44);
        body.add(sw);
    } else if (kind === "rail-ramp") {
        // Heavy vehicle concrete end-ramp + elevated water/fuel tank stage
        const ramp = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.24, 1.32), concrete);
        ramp.position.set(-0.22, 0.14, 0.22);
        body.add(ramp);
        const slope = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.06, 1.24), darkSteel);
        slope.position.set(0.68, 0.16, 0.22);
        slope.rotation.z = -0.34;
        body.add(slope);
        const lip = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.04, 0.12), hazardMat);
        lip.position.set(-0.22, 0.28, 0.82);
        body.add(lip);
        // Elevated cylindrical water/fuel tank
        for (const [lx, lz] of [[-0.56, -0.78], [-0.14, -0.78], [-0.56, -0.36], [-0.14, -0.36]]) {
            const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.72, 0.06), darkSteel);
            leg.position.set(lx, 0.44, lz);
            body.add(leg);
        }
        const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.48, 12), canopyMat);
        tank.position.set(-0.35, 1.00, -0.57);
        body.add(tank);
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.10, 12), accentMat);
        band.position.set(-0.35, 1.00, -0.57);
        markTeam(band);
        body.add(band);
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.06, 7, 6), lampMat);
        lamp.position.set(0.62, 0.56, -0.54);
        body.add(lamp);
    }

    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, scaffoldH, style.seed + 50);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [0, 0.45, 0, 0.32, false],
        [0.42, 0.22, 0.32, 0.26, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const fullD = heightTiles * Z_DEPTH_SCALE;
    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, style.seed + 70);
    rubble.scale.set(0.92, 0.88, Math.min(0.88, (fullD - 0.1) / fullD));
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
                    animateMotion(mode, f) {
                        lampMat.emissiveIntensity = mode === "active" ? (f % 2 === 0 ? 2.1 : 1.1) : 1.2;
                    }
                },
                anim,
                frameIdx,
                totalFrames
            );
        }
    };
}
