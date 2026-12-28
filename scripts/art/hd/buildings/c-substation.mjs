/**
 * Faction C GEC Switchgear Yard (GC-B22, sprite id `c-substation`, 2x2 tiles, headroom 1.8).
 * 1950s look: Neat rows of oil-cooled steel circuit breakers and ceramic bushings on a curbed concrete pad.
 * - Exact 2x2 pale curbed alpine concrete pad surrounded by clean dark-slate steel
 *   posts and taut wire perimeter rails with a front entry opening.
 * - Two neat parallel rows of 3 (6 total) oil-cooled brushed-steel & slate-ivory
 *   circuit-breaker tanks on raised concrete curbs, each topped with twin V-angled
 *   ribbed white glazed-ceramic bushings and neat tubular steel busbars.
 * - Sleek tapered Swiss steel portal gantry (`y = 1.06`) with white ceramic suspension
 *   insulators hanging at `y = 0.80` (>= 27 px up, well above the 14 px minimum).
 * - White-enamel instrument cabinet with team-marked trim panel, analog dial face,
 *   and vivid status lamps: clearly lit in `idle`/`active`, completely OFF
 *   (`emissiveIntensity = 0`, dark glass) in `unpowered` per GC-B22 Do item 6.
 * - No bare copper (Tier 1), no Tesla coils, no arcs.
 */
import {
    Z_DEPTH_SCALE,
    createGroundPlate,
    createScaffoldGroup,
    createDamageScorchGroup,
    createRubbleGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

function createDialPanelMaterial(THREE) {
    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 64;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#E4E6E1";
    ctx.fillRect(0, 0, 128, 64);
    ctx.strokeStyle = "#48515A";
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 124, 60);
    // Two crisp analog 1950s round voltmeter dials
    for (const cx of [38, 90]) {
        ctx.fillStyle = "#F7F8F4";
        ctx.beginPath();
        ctx.arc(cx, 32, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#2E353C";
        ctx.lineWidth = 3;
        ctx.stroke();
        // Scale arc
        ctx.strokeStyle = "#626C75";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, 34, 13, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
        // Needle
        ctx.strokeStyle = "#C83C2E";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(cx, 38);
        ctx.lineTo(cx + (cx < 64 ? 7 : -6), 21);
        ctx.stroke();
    }
    const map = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map, roughness: 0.45, metalness: 0.12 });
}

export function buildBuilding(THREE, materials, { widthTiles = 2, heightTiles = 2, palette }) {
    const pal = palette || materials.PALETTES.voltaic;
    const { markTeam } = materials;

    const concrete = materials.createArmorMaterial("#CACDC6", { seed: 2241, seamCount: 2, rivetDensity: 0.06, wear: 0.18 });
    const tankSteel = materials.createMetalMaterial("#9FAAB3", { seed: 2242, roughness: 0.36, metalness: 0.72 });
    const ivoryEnamel = materials.createArmorMaterial("#E0E2DB", { seed: 2243, seamCount: 1, rivetDensity: 0.10, wear: 0.14 });
    const steelMain = materials.createMetalMaterial("#B6C0C8", { seed: 2244, roughness: 0.32, metalness: 0.76 });
    const steelSlate = materials.createMetalMaterial("#4B555F", { seed: 2245, roughness: 0.48, metalness: 0.72 });
    const porcelain = materials.createArmorMaterial("#F2F4F6", { seed: 2246, seamCount: 0, rivetDensity: 0, wear: 0.08 });
    const teamEnamel = materials.createArmorMaterial(pal.accent || "#D4A024", { seed: 2247, seamCount: 1, rivetDensity: 0.08, wear: 0.14 });
    const dialMat = createDialPanelMaterial(THREE);

    // Live vs unpowered glass indicator lamps (explicitly darkened when unpowered!)
    const amberLampMat = new THREE.MeshStandardMaterial({
        color: "#FFB838",
        emissive: new THREE.Color("#FF9E1B"),
        emissiveIntensity: 1.9,
        roughness: 0.22,
        metalness: 0.08
    });
    const greenLampMat = new THREE.MeshStandardMaterial({
        color: "#52E86E",
        emissive: new THREE.Color("#29C94B"),
        emissiveIntensity: 1.9,
        roughness: 0.22,
        metalness: 0.08
    });

    const UP = new THREE.Vector3(0, 1, 0);
    function makeStrut(parent, a, b, radius, mat, segs = 7) {
        const va = new THREE.Vector3(a[0], a[1], a[2]);
        const vb = new THREE.Vector3(b[0], b[1], b[2]);
        const dir = vb.clone().sub(va);
        const len = dir.length();
        if (len < 1e-4) return null;
        const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, segs), mat);
        m.position.copy(va.add(vb).multiplyScalar(0.5));
        m.quaternion.setFromUnitVectors(UP, dir.normalize());
        parent.add(m);
        return m;
    }

    const root = new THREE.Group();
    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#8C908B",
        curbColor: "#42484E",
        seed: 2240
    });
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullW = widthTiles;
    const fullD = heightTiles * Z_DEPTH_SCALE;
    const fx = fullW * 0.5 - 0.14;
    const fz = fullD * 0.5 - 0.16;

    // --- Clean Dark-Slate Steel Posts & Taut Perimeter Rails ---
    const fencePosts = [
        [-fx, -fz], [0, -fz], [fx, -fz],
        [-fx, 0], [fx, 0],
        [-fx, fz], [-0.30, fz], [0.30, fz], [fx, fz]
    ];
    for (const [px, pz] of fencePosts) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.34, 0.036), steelSlate);
        post.position.set(px, 0.27, pz);
        body.add(post);
    }
    const fenceSpans = [
        [[-fx, -fz], [fx, -fz]],
        [[-fx, -fz], [-fx, fz]],
        [[fx, -fz], [fx, fz]],
        [[-fx, fz], [-0.30, fz]],
        [[0.30, fz], [fx, fz]]
    ];
    for (const [[x0, z0], [x1, z1]] of fenceSpans) {
        for (const ry of [0.22, 0.32, 0.42]) {
            makeStrut(body, [x0, ry, z0], [x1, ry, z1], 0.008, steelMain, 5);
        }
    }

    // --- Two Neat Parallel Rows of Oil-Cooled Steel Circuit Breakers (3 per row = 6) ---
    const rowZs = [-0.36, 0.22];
    const colXs = [-0.46, 0.0, 0.46];
    const busTipsRear = [];

    for (let r = 0; r < rowZs.length; r++) {
        const rz = rowZs[r];
        // Continuous chamfered concrete breaker curb
        const curb = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.08, 0.36), concrete);
        curb.position.set(0, 0.14, rz);
        body.add(curb);

        for (let c = 0; c < colXs.length; c++) {
            const cx = colXs[c];
            // Cylindrical steel oil-cooled circuit-breaker tank
            const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.32, 12), tankSteel);
            tank.position.set(cx, 0.34, rz);
            body.add(tank);
            // Ivory enamel flange ring & dome lid
            const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.142, 0.142, 0.036, 12), ivoryEnamel);
            flange.position.set(cx, 0.49, rz);
            body.add(flange);
            const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.135, 0.055, 12), steelSlate);
            cap.position.set(cx, 0.52, rz);
            body.add(cap);

            // Twin V-angled ribbed white glazed-ceramic HV bushings per breaker tank
            for (const sx of [-1, 1]) {
                const topX = cx + sx * 0.095;
                const topY = 0.77;
                makeStrut(body, [cx + sx * 0.04, 0.53, rz], [topX, topY, rz], 0.022, porcelain, 8);
                for (const t of [0.28, 0.52, 0.76]) {
                    const rx = cx + sx * (0.04 + 0.055 * t);
                    const ry = 0.53 + (topY - 0.53) * t;
                    const shed = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.040, 0.020, 9), porcelain);
                    shed.position.set(rx, ry, rz);
                    shed.rotation.z = -sx * 0.22;
                    body.add(shed);
                }
                const tip = new THREE.Mesh(new THREE.SphereGeometry(0.020, 7, 6), steelMain);
                tip.position.set(topX, topY, rz);
                body.add(tip);
            }
            if (r === 0) busTipsRear.push([cx, 0.77, rz]);
        }

        // Rigid neat tubular steel overhead busbar connecting each row
        makeStrut(body, [-0.56, 0.77, rz], [0.56, 0.77, rz], 0.013, steelMain, 6);
    }
    // Cross-tie busbars linking rear row to front row
    for (const cx of colXs) {
        makeStrut(body, [cx, 0.77, rowZs[0]], [cx, 0.77, rowZs[1]], 0.011, steelSlate, 6);
    }

    // --- Sleek Tapered Swiss Steel Portal Gantry (beam at y = 1.06) ---
    const gxHalf = 0.72;
    const gz = -0.82;
    const beamY = 1.06;
    for (const sx of [-1, 1]) {
        makeStrut(body, [sx * gxHalf, 0.12, gz - 0.10], [sx * gxHalf, beamY + 0.08, gz], 0.024, steelMain, 6);
        makeStrut(body, [sx * gxHalf, 0.12, gz + 0.10], [sx * gxHalf, beamY + 0.08, gz], 0.024, steelMain, 6);
        makeStrut(body, [sx * gxHalf, 0.44, gz - 0.068], [sx * gxHalf, 0.44, gz + 0.068], 0.014, steelSlate, 6);
        makeStrut(body, [sx * gxHalf, 0.76, gz - 0.036], [sx * gxHalf, 0.76, gz + 0.036], 0.014, steelSlate, 6);
        // Masthead live status beacon (bright amber when live, OFF when unpowered)
        const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.050, 9, 7), amberLampMat);
        beacon.position.set(sx * gxHalf, beamY + 0.16, gz);
        body.add(beacon);
    }

    const gBeam = new THREE.Mesh(new THREE.BoxGeometry(gxHalf * 2 + 0.24, 0.068, 0.088), steelMain);
    gBeam.position.set(0, beamY, gz);
    body.add(gBeam);
    const gRail = new THREE.Mesh(new THREE.BoxGeometry(gxHalf * 2 + 0.14, 0.032, 0.048), steelSlate);
    gRail.position.set(0, beamY - 0.095, gz);
    body.add(gRail);

    // Enamel team-marked identification plate centered on gantry cross-beam
    const gPlate = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.14, 0.046), teamEnamel);
    gPlate.position.set(0, beamY + 0.085, gz + 0.05);
    markTeam(gPlate);
    body.add(gPlate);

    // Three white ceramic suspension insulator strings hanging to y = 0.80 (>= 27 px up)
    for (let i = 0; i < colXs.length; i++) {
        const ix = colXs[i];
        makeStrut(body, [ix, beamY - 0.035, gz], [ix, 0.80, gz], 0.011, steelSlate, 6);
        for (const dy of [0.96, 0.91, 0.86]) {
            const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.043, 0.021, 10), porcelain);
            disc.position.set(ix, dy, gz);
            body.add(disc);
        }
        // Thin clean jumper cable to rear breaker busbar
        makeStrut(body, [ix, 0.80, gz], busTipsRear[i], 0.010, steelSlate, 6);
    }

    // --- White-Enamel Relay & Instrument Cabinet (with Analog Dials, Team Trim & Live Lamps) ---
    const cabX = -0.38;
    const cabZ = 0.80;
    const cab = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.42, 0.28), ivoryEnamel);
    cab.position.set(cabX, 0.33, cabZ);
    body.add(cab);
    const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.046, 0.34), steelSlate);
    cabRoof.position.set(cabX, 0.55, cabZ);
    body.add(cabRoof);

    // Analog dial panel above team trim strip
    const dialFace = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.028), dialMat);
    dialFace.position.set(cabX, 0.42, cabZ + 0.142);
    body.add(dialFace);

    const cabTeam = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.11, 0.030), teamEnamel);
    cabTeam.position.set(cabX, 0.25, cabZ + 0.145);
    markTeam(cabTeam);
    body.add(cabTeam);

    // Clean stainless cable duct to front breaker row
    const duct = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 0.46), tankSteel);
    duct.position.set(cabX, 0.135, 0.52);
    body.add(duct);

    // Three prominent caged status lamps on cabinet roof (vivid in idle, OFF in unpowered)
    const lampL = new THREE.Mesh(new THREE.SphereGeometry(0.055, 9, 7), greenLampMat);
    lampL.position.set(cabX - 0.14, 0.63, cabZ);
    body.add(lampL);
    const lampM = new THREE.Mesh(new THREE.SphereGeometry(0.055, 9, 7), amberLampMat);
    lampM.position.set(cabX, 0.63, cabZ);
    body.add(lampM);
    const lampR = new THREE.Mesh(new THREE.SphereGeometry(0.055, 9, 7), greenLampMat);
    lampR.position.set(cabX + 0.14, 0.63, cabZ);
    body.add(lampR);

    // Small spare insulated ceramic spool rack on east front corner
    const rack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.07, 0.24), concrete);
    rack.position.set(0.56, 0.14, 0.78);
    body.add(rack);
    for (const sx of [-0.08, 0.08]) {
        const spool = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.16, 10), porcelain);
        spool.position.set(0.56 + sx, 0.25, 0.78);
        body.add(spool);
    }

    // Standard DS14 building states
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles, heightTiles, 1.35, 2250);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [0.34, 0.15, 0.0, 0.22, false],
        [-0.46, 0.56, rowZs[0], 0.16, false],
        [0.05, 0.15, -0.36, 0.26, true],
        [0.46, 0.56, rowZs[1], 0.18, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 2251);
    root.add(rubble);

    const emissiveMats = [amberLampMat, greenLampMat];
    const baseEmissiveIntensities = [1.9, 1.9];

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
                        if (mode === "active") {
                            const pulse = f % 2 === 0;
                            amberLampMat.emissiveIntensity = pulse ? 2.5 : 1.3;
                            greenLampMat.emissiveIntensity = pulse ? 1.5 : 2.5;
                        }
                    }
                },
                anim,
                frameIdx,
                totalFrames
            );

            // Enforce crisp GC-B22 live vs unpowered look (all lamps completely OFF when unpowered!)
            const isOff = anim === "unpowered" || anim === "destroyed" || (anim === "build" && frameIdx < totalFrames - 1);
            if (isOff) {
                amberLampMat.emissiveIntensity = 0;
                amberLampMat.color.set("#1F2326");
                greenLampMat.emissiveIntensity = 0;
                greenLampMat.color.set("#1B2120");
            } else {
                amberLampMat.color.set("#FFC84A");
                greenLampMat.color.set("#52EB72");
                if (anim === "critical") {
                    amberLampMat.emissiveIntensity = 0.65;
                    greenLampMat.emissiveIntensity = 0.25;
                } else if (anim === "damaged") {
                    amberLampMat.emissiveIntensity = 1.4;
                    greenLampMat.emissiveIntensity = 1.2;
                } else if (anim === "idle" || (anim === "build" && frameIdx === totalFrames - 1)) {
                    amberLampMat.emissiveIntensity = 2.0;
                    greenLampMat.emissiveIntensity = 2.0;
                }
            }
        }
    };
}
