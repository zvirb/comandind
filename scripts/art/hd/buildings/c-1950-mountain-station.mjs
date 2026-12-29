/**
 * Faction C 1950s GEC Mountain Water Power Station (GC-W24, sprite id `c-1950-mountain-station`, 3x3 tiles, headroom 2.2).
 * Real-world inspiration: Swiss high-head penstock hydroelectric stations (Mauvoisin, 1951-1957).
 * Distinct silhouette vs UNCC 5x3 concrete weir dam (`a-1950-river-station`) and NALF 2x2 stone mill (`b-1950-stream-turbine`):
 * - Rear alpine Gotthard-granite stepped cliff embankment carrying twin steep riveted dark-steel
 *   penstock pressure pipes descending diagonally through bolted stainless flange collars and
 *   concrete saddle anchor blocks into rear turbine inlet valve manifolds.
 * - Center trim slate-ivory concrete turbine hall crowned with a thin arched slate barrel-vault
 *   roof, standing-seam ribs, long ribbon windows of optical blue-grey glass (`#6B93AB`) with warm
 *   interior lighting, brass pressure gauge panel, stainless steel door, and targeted hollow
 *   `markTeam` trim strips (fascia + perimeter curb — never a whole roof slab).
 * - Front dressed Gotthard-granite tailrace channel exiting south from twin recessed archways
 *   with translucent alpine water and animated foam streaks (still/recessed in `unpowered`).
 * - East side compact enamel switchgear frame with glazed porcelain bushings.
 * - STRICTLY NO bare copper (reserved for Tiers 3-4), NO Cherenkovite cyan glow, NO Tesla coils.
 */
import {
    Z_DEPTH_SCALE,
    createGroundPlate,
    createScaffoldGroup,
    createDamageScorchGroup,
    createRubbleGroup,
    applyStandardBuildingState
} from "/hd/building-parts.mjs";

function addPenstockPipe(THREE, parent, a, b, radius, bodyMat, ringMat, anchorMat) {
    const va = new THREE.Vector3(a[0], a[1], a[2]);
    const vb = new THREE.Vector3(b[0], b[1], b[2]);
    const diff = vb.clone().sub(va);
    const len = diff.length();
    const dir = diff.clone().normalize();
    const mid = va.clone().add(vb).multiplyScalar(0.5);

    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 14), bodyMat);
    pipe.position.copy(mid);
    pipe.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    parent.add(pipe);

    // Bolted stainless expansion flange rings along the penstock barrel
    for (const t of [0.18, 0.42, 0.66, 0.88]) {
        const rp = va.clone().lerp(vb, t);
        const collar = new THREE.Mesh(new THREE.CylinderGeometry(radius + 0.036, radius + 0.036, 0.06, 14), ringMat);
        collar.position.copy(rp);
        collar.quaternion.copy(pipe.quaternion);
        parent.add(collar);
    }

    // Heavy Gotthard-granite saddle anchor block gripping the mid-pipe
    const ap = va.clone().lerp(vb, 0.54);
    const block = new THREE.Mesh(new THREE.BoxGeometry(radius * 3.0, ap.y, 0.34), anchorMat);
    block.position.set(ap.x, ap.y * 0.5 + 0.04, ap.z);
    parent.add(block);
}

export function buildBuilding(THREE, materials, { widthTiles = 3, heightTiles = 3, palette }) {
    const pal = palette || materials.PALETTES.voltaic;
    const { markTeam } = materials;

    const ivory = materials.createArmorMaterial(pal.armorPrimary || "#DED8C8", { seed: 2401, seamCount: 2, rivetDensity: 0.10, wear: 0.22 });
    const ivoryHi = materials.createArmorMaterial("#EDE9DD", { seed: 2402, seamCount: 1, rivetDensity: 0.06, wear: 0.16 });
    const granite = materials.createArmorMaterial("#7D8182", { seed: 2403, seamCount: 2, rivetDensity: 0.08, wear: 0.36 });
    const graniteDark = materials.createArmorMaterial("#5D6164", { seed: 2404, seamCount: 2, rivetDensity: 0.10, wear: 0.44 });
    const slate = materials.createArmorMaterial("#4D565E", { seed: 2405, seamCount: 3, rivetDensity: 0.18, wear: 0.28 });
    const stainless = materials.createMetalMaterial("#C8D2D8", { seed: 2406, roughness: 0.28, metalness: 0.80 });
    const darkSteel = materials.createMetalMaterial(pal.darkSteel || "#32383E", { seed: 2407, roughness: 0.48, metalness: 0.72 });
    const brass = materials.createMetalMaterial("#B89A58", { seed: 2408, roughness: 0.32, metalness: 0.80 });
    const porcelain = new THREE.MeshStandardMaterial({ color: "#ECEAE2", roughness: 0.26, metalness: 0.06 });
    const opticalGlass = new THREE.MeshStandardMaterial({ color: "#6B93AB", roughness: 0.16, metalness: 0.42 });
    const dialFace = new THREE.MeshStandardMaterial({ color: "#F2EFE4", roughness: 0.50, metalness: 0.05 });
    const waterMat = new THREE.MeshStandardMaterial({ color: "#3D738C", roughness: 0.22, metalness: 0.16 });
    const foamMat = new THREE.MeshStandardMaterial({ color: "#E6F4FA", roughness: 0.32, metalness: 0.02, transparent: true, opacity: 0.78 });

    const windowWarm = materials.createEmissiveMaterial("#FFE8AD", 1.30);
    const beaconAmber = materials.createEmissiveMaterial("#F5B841", 1.55);
    const emissiveMats = [windowWarm, beaconAmber];
    const baseEmissiveIntensities = [1.30, 1.55];

    const root = new THREE.Group();

    const plate = createGroundPlate(THREE, materials, widthTiles, heightTiles, {
        slabColor: "#858985",
        curbColor: "#3D4347",
        seed: 2400
    });
    plate.scale.set(0.93, 1.0, 0.93);
    root.add(plate);

    const body = new THREE.Group();
    root.add(body);

    const fullD = heightTiles * Z_DEPTH_SCALE;

    // --- 1. Hollow 4-Strip Perimeter `markTeam` Curb Border ---
    const rimW = 2.66;
    const rimD = 3.74;
    for (const side of [-1, 1]) {
        const curbNS = new THREE.Mesh(new THREE.BoxGeometry(rimW + 0.06, 0.045, 0.065), ivoryHi);
        curbNS.position.set(0, 0.135, side * (rimD * 0.5));
        markTeam(curbNS);
        body.add(curbNS);

        const curbEW = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.045, rimD - 0.06), ivoryHi);
        curbEW.position.set(side * (rimW * 0.5), 0.135, 0);
        markTeam(curbEW);
        body.add(curbEW);
    }

    // --- 2. Rear Gotthard-Granite Stepped Slope & Twin Steel Pressure Penstocks ---
    const cliffBase = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.62, 1.32), graniteDark);
    cliffBase.position.set(-0.04, 0.36, -1.16);
    body.add(cliffBase);

    const cliffMid = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.68, 0.92), granite);
    cliffMid.position.set(-0.10, 0.88, -1.36);
    body.add(cliffMid);

    const cliffCrest = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.54, 0.58), graniteDark);
    cliffCrest.position.set(-0.14, 1.42, -1.52);
    body.add(cliffCrest);

    // Concrete intake header block at top of mountain slope
    const header = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.36, 0.36), ivory);
    header.position.set(-0.22, 1.72, -1.62);
    body.add(header);
    const headerCap = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.07, 0.42), slate);
    headerCap.position.set(-0.22, 1.92, -1.62);
    body.add(headerCap);

    // Twin inclined dark-steel riveted penstock pressure pipes descending slope into hall
    for (const px of [-0.54, 0.10]) {
        addPenstockPipe(
            THREE,
            body,
            [px, 1.72, -1.54],
            [px, 0.50, -0.34],
            0.165,
            darkSteel,
            stainless,
            granite
        );
        // Valve housing manifold at foot of each penstock entering turbine hall
        const valve = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.34, 0.32), slate);
        valve.position.set(px, 0.46, -0.34);
        body.add(valve);
        const handwheel = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.016, 6, 12), brass);
        handwheel.position.set(px, 0.66, -0.34);
        body.add(handwheel);
    }

    // --- 3. Center Trim Slate-Ivory Turbine Hall with Arched Vault Roof & Long Windows ---
    const hallX = -0.22;
    const hallZ = 0.24;
    const hallW = 1.92;
    const hallH = 0.78;
    const hallD = 1.24;

    // Granite lower dado plinth
    const hallPlinth = new THREE.Mesh(new THREE.BoxGeometry(hallW + 0.06, 0.26, hallD + 0.06), granite);
    hallPlinth.position.set(hallX, 0.22, hallZ);
    body.add(hallPlinth);

    // Slate-ivory main wall block
    const hallBody = new THREE.Mesh(new THREE.BoxGeometry(hallW, hallH, hallD), ivory);
    hallBody.position.set(hallX, 0.70, hallZ);
    body.add(hallBody);

    // Thin arched concrete & slate barrel-vault roof spanning east-west
    const vault = new THREE.Mesh(
        new THREE.CylinderGeometry(0.68, 0.68, hallW + 0.12, 20, 1, false, 0, Math.PI),
        slate
    );
    vault.rotation.z = Math.PI / 2;
    vault.scale.set(0.58, 1.0, 1.0);
    vault.position.set(hallX, 1.08, hallZ);
    body.add(vault);

    // Standing-seam stainless roof ribs arcing across the barrel vault
    for (let i = -2; i <= 2; i++) {
        const rib = new THREE.Mesh(
            new THREE.CylinderGeometry(0.695, 0.695, 0.036, 18, 1, true, 0, Math.PI),
            stainless
        );
        rib.rotation.z = Math.PI / 2;
        rib.scale.set(0.585, 1.0, 1.0);
        rib.position.set(hallX + i * 0.42, 1.08, hallZ);
        body.add(rib);
    }

    // Hollow `markTeam` cornice eave strips flanking the arched roof (NOT whole roof)
    for (const side of [-1, 1]) {
        const eave = new THREE.Mesh(new THREE.BoxGeometry(hallW + 0.14, 0.065, 0.06), ivoryHi);
        eave.position.set(hallX, 1.07, hallZ + side * (hallD * 0.5 + 0.04));
        markTeam(eave);
        body.add(eave);
    }

    // Long continuous modernist front ribbon window (#6B93AB glass + warm glow behind mullions)
    const winBacking = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.34, 0.045), windowWarm);
    winBacking.position.set(hallX - 0.12, 0.78, hallZ + hallD * 0.5 + 0.015);
    body.add(winBacking);

    const winGlass = new THREE.Mesh(
        new THREE.BoxGeometry(1.52, 0.34, 0.052),
        new THREE.MeshStandardMaterial({
            color: opticalGlass.color,
            roughness: 0.16,
            metalness: 0.40,
            transparent: true,
            opacity: 0.48
        })
    );
    winGlass.position.set(hallX - 0.12, 0.78, hallZ + hallD * 0.5 + 0.024);
    body.add(winGlass);

    for (let m = 0; m < 6; m++) {
        const mx = hallX - 0.86 + m * 0.30;
        const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.38, 0.065), darkSteel);
        mullion.position.set(mx, 0.78, hallZ + hallD * 0.5 + 0.022);
        body.add(mullion);
    }

    // Stainless entrance door & analog brass pressure-dial board on east-front wall
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.42, 0.05), stainless);
    door.position.set(hallX + 0.74, 0.46, hallZ + hallD * 0.5 + 0.02);
    body.add(door);

    const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.03, 12), dialFace);
    dial.rotation.x = Math.PI / 2;
    dial.position.set(hallX + 0.74, 0.84, hallZ + hallD * 0.5 + 0.025);
    body.add(dial);

    // Subtle amber operation lamp beside roofline
    const roofLamp = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.046, 0.09, 8), beaconAmber);
    roofLamp.position.set(hallX + 0.84, 1.15, hallZ + 0.52);
    body.add(roofLamp);

    // --- 4. East Flank: Trim Swiss Outdoor Switchgear Cabinet & Porcelain Bushings ---
    const swX = 1.00;
    const swZ = 0.24;
    const swCabinet = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.54, 0.88), ivoryHi);
    swCabinet.position.set(swX, 0.38, swZ);
    body.add(swCabinet);
    const swCap = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 0.94), slate);
    swCap.position.set(swX, 0.68, swZ);
    body.add(swCap);
    for (const bz of [-0.26, 0.0, 0.26]) {
        const bush = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.038, 0.24, 8), porcelain);
        bush.position.set(swX, 0.82, swZ + bz);
        body.add(bush);
    }

    // --- 5. Front Dressed Gotthard-Granite Tailrace Channel with Flowing Water ---
    const chX = -0.22;
    const chW = 1.38;
    const chD = 0.96;
    const chZ = 1.34;

    const waterBed = new THREE.Mesh(new THREE.BoxGeometry(chW - 0.16, 0.06, chD), waterMat);
    waterBed.position.set(chX, 0.125, chZ);
    body.add(waterBed);

    // Twin granite side coping walls flanking the tailrace channel
    for (const side of [-1, 1]) {
        const curb = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, chD + 0.06), granite);
        curb.position.set(chX + side * (chW * 0.5), 0.19, chZ);
        body.add(curb);
    }
    // Center concrete pier splitting the twin turbine discharge arches
    const midPier = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, 0.64), graniteDark);
    midPier.position.set(chX, 0.18, chZ - 0.18);
    body.add(midPier);

    // Recessed dark archway openings in south dado plinth
    for (const ax of [-0.36, 0.36]) {
        const arch = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 0.08), darkSteel);
        arch.position.set(chX + ax, 0.22, hallZ + hallD * 0.5 + 0.02);
        body.add(arch);
    }

    // Animated white-water foam ribbons emerging from the twin discharge arches
    const foamRibbons = [];
    for (const ax of [-0.36, 0.36]) {
        const g = new THREE.Group();
        g.position.set(chX + ax, 0.165, chZ - 0.22);
        body.add(g);
        const boil = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.024, 0.16), foamMat);
        g.add(boil);
        for (const [ox, oz, len] of [[-0.08, 0.22, 0.32], [0.08, 0.34, 0.38]]) {
            const s = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.018, len), foamMat);
            s.position.set(ox, 0.0, oz);
            g.add(s);
        }
        foamRibbons.push(g);
    }

    // --- 6. Standard Build Scaffold, Damage Scorch & Destroyed Rubble ---
    const scaffold = createScaffoldGroup(THREE, materials, widthTiles * 0.90, heightTiles * 0.90, 2.05, 2415);
    root.add(scaffold);

    const { lightScorch, heavyScorch } = createDamageScorchGroup(THREE, [
        [-0.30, 1.18, 0.18, 0.48, false],
        [0.12, 0.88, -0.82, 0.56, true]
    ]);
    body.add(lightScorch);
    body.add(heavyScorch);

    const rubble = createRubbleGroup(THREE, materials, widthTiles, heightTiles, 2416);
    rubble.scale.set(0.86, 0.82, Math.min(0.86, (fullD - 0.12) / fullD));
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
                    animateMotion(mode, f, total) {
                        if (mode === "unpowered") {
                            for (const r of foamRibbons) r.visible = false;
                            windowWarm.emissiveIntensity = 0.0;
                            beaconAmber.emissiveIntensity = 0.0;
                        } else if (mode === "active") {
                            for (let i = 0; i < foamRibbons.length; i++) {
                                foamRibbons[i].visible = true;
                                foamRibbons[i].position.z = (chZ - 0.24) + ((f + i) % 3) * 0.08;
                                foamRibbons[i].scale.y = 1.25;
                            }
                            windowWarm.emissiveIntensity = 1.65;
                            beaconAmber.emissiveIntensity = f % 2 === 0 ? 2.4 : 0.95;
                        } else if (mode === "idle") {
                            for (let i = 0; i < foamRibbons.length; i++) {
                                foamRibbons[i].visible = true;
                                foamRibbons[i].position.z = (chZ - 0.24) + ((f + i) % 2) * 0.05;
                                foamRibbons[i].scale.y = 0.90;
                            }
                            windowWarm.emissiveIntensity = 1.30;
                            beaconAmber.emissiveIntensity = 1.55;
                        } else {
                            const show = mode !== "build" || (total > 0 && f / total >= 0.86);
                            for (const r of foamRibbons) r.visible = show;
                        }
                    }
                },
                anim,
                frameIdx,
                totalFrames
            );
        }
    };
}
