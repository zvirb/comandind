/**
 * BR04 — 1947-1956 Bridge HD PBR 3D models:
 *   - `br-1950-truss`: grey riveted open triangular steel truss, stone piers, timber deck
 *   - `br-1950-pontoon`: flat boats side-by-side, twin steel treadways, mooring ropes
 *   - `br-1950-lift`: twin open lattice towers, hanging concrete counterweights, glazed
 *     control house with team-coloured flag, lifting span & red/green signal lamps
 */

function stdMat(THREE, color, { roughness = 0.66, metalness = 0.36, emissive = 0x000000, emissiveIntensity = 0, transparent = false, opacity = 1 } = {}) {
    return new THREE.MeshStandardMaterial({
        color, roughness, metalness, emissive, emissiveIntensity, transparent, opacity
    });
}

function addTeam(mesh) {
    mesh.userData = mesh.userData || {};
    mesh.userData.team = true;
    return mesh;
}

export function buildBridgeModel(THREE, spec) {
    if (spec.kind === "truss") return buildTrussBridge(THREE);
    if (spec.kind === "pontoon") return buildPontoonBridge(THREE);
    if (spec.kind === "lift") return buildLiftBridge(THREE);
    throw new Error(`Unknown bridge kind: ${spec.kind}`);
}

/** 1950s riveted triangular steel truss bridge (E-W baseline along X; rotated 90 deg for N-S). */
function buildTrussBridge(THREE) {
    const root = new THREE.Group();
    const steelMat = stdMat(THREE, "#6B737B", { roughness: 0.56, metalness: 0.52 });
    const darkSteel = stdMat(THREE, "#444B52", { roughness: 0.62, metalness: 0.58 });
    const stoneMat = stdMat(THREE, "#8A8478", { roughness: 0.90, metalness: 0.06 });
    const timberMat = stdMat(THREE, "#7C6042", { roughness: 0.88, metalness: 0.04 });

    const deckGroup = new THREE.Group();
    // Timber plank roadway
    const deck = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.18, 2.0), timberMat);
    deck.position.y = 0.82;
    deckGroup.add(deck);
    // Steel side stringers
    for (const sz of [-1.02, 1.02]) {
        const str = new THREE.Mesh(new THREE.BoxGeometry(4.25, 0.24, 0.14), darkSteel);
        str.position.set(0, 0.84, sz);
        deckGroup.add(str);
    }

    // Thin open riveted triangular truss girders (front side translucent-friendly/thin so units stay visible)
    const trussGroup = new THREE.Group();
    for (const sz of [-0.98, 0.98]) {
        const topChord = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.10, 0.10), steelMat);
        topChord.position.set(0, 2.02, sz);
        trussGroup.add(topChord);
        for (let i = -2; i <= 2; i++) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.22, 0.08), steelMat);
            post.position.set(i * 1.0, 1.44, sz);
            trussGroup.add(post);
        }
        // Triangular diagonals
        for (let i = -2; i < 2; i++) {
            const diag = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.56, 0.07), steelMat);
            diag.position.set(i * 1.0 + 0.5, 1.44, sz);
            diag.rotation.z = i % 2 === 0 ? 0.68 : -0.68;
            trussGroup.add(diag);
        }
    }
    // Overhead portal tie bars
    for (const px of [-2.0, 0, 2.0]) {
        const cross = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 2.0), darkSteel);
        cross.position.set(px, 2.04, 0);
        trussGroup.add(cross);
    }
    deckGroup.add(trussGroup);
    root.add(deckGroup);

    // Stone abutment (`end`) and mid-river stone pier (`pier`)
    const abutment = new THREE.Group();
    const abutBlock = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.92, 2.48), stoneMat);
    abutBlock.position.set(-1.95, 0.44, 0);
    abutment.add(abutBlock);
    root.add(abutment);

    const pier = new THREE.Group();
    const pierBlock = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.86, 2.65), stoneMat);
    pierBlock.position.set(0, 0.40, 0);
    pier.add(pierBlock);
    const cutwater = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.52, 0.84, 6), stoneMat);
    cutwater.position.set(0, 0.40, 1.28);
    pier.add(cutwater);
    root.add(pier);

    // Damage scorch & debris
    const dmgGroup = new THREE.Group();
    const scorch = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.85, 0.06, 10), stdMat(THREE, "#1E1D1B", { roughness: 0.96 }));
    scorch.position.set(0.25, 0.94, 0.05);
    dmgGroup.add(scorch);
    dmgGroup.visible = false;
    root.add(dmgGroup);

    function applyPose(animation) {
        deckGroup.visible = true;
        deckGroup.position.set(0, 0, 0);
        deckGroup.rotation.set(0, 0, 0);
        trussGroup.visible = true;
        abutment.visible = animation === "end";
        pier.visible = animation === "pier";
        dmgGroup.visible = animation === "damaged";
        if (animation === "damaged") {
            deckGroup.rotation.z = -0.05;
        } else if (animation === "fallen") {
            deckGroup.position.y = -0.78;
            deckGroup.rotation.z = 0.28;
            deckGroup.rotation.x = 0.12;
            trussGroup.scale.y = 0.65;
        } else {
            trussGroup.scale.y = 1;
        }
    }

    return { root, applyPose };
}

/** 1950s pontoon bridge: flat boats side-by-side with twin steel tracks & mooring ropes. */
function buildPontoonBridge(THREE) {
    const root = new THREE.Group();
    const boatMat = stdMat(THREE, "#5A6264", { roughness: 0.70, metalness: 0.36 });
    const hullDark = stdMat(THREE, "#3E4346", { roughness: 0.78, metalness: 0.28 });
    const trackMat = stdMat(THREE, "#767A7C", { roughness: 0.56, metalness: 0.56 });
    const timberMat = stdMat(THREE, "#7B5F40", { roughness: 0.90, metalness: 0.04 });
    const ropeMat = stdMat(THREE, "#B59C72", { roughness: 0.94, metalness: 0.02 });

    const grp = new THREE.Group();
    const boats = [];
    for (const bx of [-1.05, 1.05]) {
        const boat = new THREE.Group();
        const hull = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.38, 2.75), boatMat);
        hull.position.set(bx, 0.22, 0);
        boat.add(hull);
        const rim = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.08, 2.82), hullDark);
        rim.position.set(bx, 0.42, 0);
        boat.add(rim);
        // Mooring ropes toward upstream/downstream anchors
        for (const sz of [-1, 1]) {
            const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.05, 5), ropeMat);
            rope.position.set(bx + 0.12, 0.28, sz * 1.72);
            rope.rotation.x = sz * 1.28;
            boat.add(rope);
        }
        grp.add(boat);
        boats.push(boat);
    }

    // Twin steel treadway tracks spanning across boats
    for (const tz of [-0.46, 0.46]) {
        const trk = new THREE.Mesh(new THREE.BoxGeometry(3.85, 0.12, 0.56), trackMat);
        trk.position.set(0, 0.52, tz);
        grp.add(trk);
    }
    // Centre timber walk slats
    const centre = new THREE.Mesh(new THREE.BoxGeometry(3.80, 0.08, 0.34), timberMat);
    centre.position.set(0, 0.50, 0);
    grp.add(centre);
    root.add(grp);

    const rampGroup = new THREE.Group();
    const rampDeck = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.14, 1.65), timberMat);
    rampDeck.position.set(-1.35, 0.42, 0);
    rampDeck.rotation.z = 0.22;
    rampGroup.add(rampDeck);
    rampGroup.visible = false;
    root.add(rampGroup);

    function applyPose(animation, frame) {
        grp.visible = true;
        grp.position.set(0, 0, 0);
        grp.rotation.set(0, 0, 0);
        rampGroup.visible = false;
        boats.forEach((b) => { b.visible = true; b.position.set(0, 0, 0); b.rotation.set(0, 0, 0); });

        if (animation === "ramp") {
            rampGroup.visible = true;
            boats[0].visible = false;
        } else if (animation === "boat") {
            grp.position.y = frame === 0 ? 0.03 : -0.03;
            grp.rotation.x = frame === 0 ? 0.025 : -0.025;
        } else if (animation === "broken") {
            boats[1].position.y = -0.34;
            boats[1].rotation.z = 0.28;
            boats[1].rotation.x = 0.18;
            grp.rotation.z = -0.08;
        }
    }

    return { root, applyPose };
}

/** 1950s vertical-lift bridge: twin lattice towers, counterweights, control house & flag, red/green lamp. */
function buildLiftBridge(THREE) {
    const root = new THREE.Group();
    const steelMat = stdMat(THREE, "#6C747C", { roughness: 0.56, metalness: 0.54 });
    const darkSteel = stdMat(THREE, "#343B42", { roughness: 0.60, metalness: 0.62 });
    const concMat = stdMat(THREE, "#9A9890", { roughness: 0.88, metalness: 0.08 });
    const timberMat = stdMat(THREE, "#765B3E", { roughness: 0.88, metalness: 0.04 });
    const glassMat = stdMat(THREE, "#1C3240", { roughness: 0.18, metalness: 0.72 });
    const teamMat = stdMat(THREE, 0x3b82f6, { roughness: 0.44, metalness: 0.26 });
    const greenLampMat = stdMat(THREE, "#44E870", { roughness: 0.2, metalness: 0, emissive: 0x18cc48, emissiveIntensity: 2.0 });
    const redLampMat = stdMat(THREE, "#FF4A3C", { roughness: 0.2, metalness: 0, emissive: 0xee2214, emissiveIntensity: 2.0 });

    const towers = [];
    const counterweights = [];
    for (const tx of [-2.45, 2.45]) {
        const t = new THREE.Group();
        // Stone pier base
        const pier = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.72, 2.45), concMat);
        pier.position.set(tx, 0.36, 0);
        t.add(pier);
        // Four slender riveted lattice tower columns
        for (const cx of [-0.38, 0.38]) {
            for (const cz of [-0.95, 0.95]) {
                const col = new THREE.Mesh(new THREE.BoxGeometry(0.11, 3.85, 0.11), steelMat);
                col.position.set(tx + cx, 2.60, cz);
                t.add(col);
            }
        }
        // Horizontal tower bracing rings
        for (const ry of [1.65, 2.75, 3.85, 4.48]) {
            const barX = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.09, 1.98), darkSteel);
            barX.position.set(tx, ry, 0);
            t.add(barX);
        }
        // Sheave pulley wheels at tower top
        const pulley = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.18, 12), darkSteel);
        pulley.rotation.x = Math.PI / 2;
        pulley.position.set(tx, 4.56, 0);
        t.add(pulley);
        root.add(t);
        towers.push(t);

        // Hanging concrete counterweight (moves OPPOSITE to lifting span!)
        const cwt = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.72, 1.48), concMat);
        cwt.position.set(tx, 3.65, 0);
        root.add(cwt);
        counterweights.push(cwt);
    }

    // Small glazed control house with side's team-coloured flag on west tower
    const house = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.68, 1.05), steelMat);
    house.position.set(-2.45, 2.38, -1.55);
    root.add(house);
    const houseWin = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.24, 0.08), glassMat);
    houseWin.position.set(-2.45, 2.48, -2.08);
    root.add(houseWin);
    const flagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.95, 6), darkSteel);
    flagPole.position.set(-2.45, 3.16, -1.55);
    root.add(flagPole);
    const flag = addTeam(new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.32, 0.06), teamMat));
    flag.position.set(-2.14, 3.44, -1.55);
    root.add(flag);

    // Signal lamp on east tower (green when closed for road, red when raising/open/lowering)
    const signalLamp = new THREE.Mesh(new THREE.SphereGeometry(0.20, 10, 8), greenLampMat);
    signalLamp.position.set(2.45, 2.95, -1.16);
    root.add(signalLamp);

    // Lifting thin steel/timber road span
    const span = new THREE.Group();
    const deck = new THREE.Mesh(new THREE.BoxGeometry(4.35, 0.16, 1.85), timberMat);
    deck.position.y = 0;
    span.add(deck);
    for (const sz of [-0.90, 0.90]) {
        const chord = new THREE.Mesh(new THREE.BoxGeometry(4.35, 0.10, 0.10), steelMat);
        chord.position.set(0, 0.92, sz);
        span.add(chord);
        for (let i = -2; i <= 2; i++) {
            const p = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.94, 0.07), steelMat);
            p.position.set(i * 0.98, 0.46, sz);
            span.add(p);
        }
    }
    span.position.y = 0.72;
    root.add(span);

    function applyPose(animation, frame, totalFrames = 1) {
        let liftFrac = 0;
        let isGreen = true;
        span.rotation.set(0, 0, 0);
        towers.forEach((t) => { t.rotation.set(0, 0, 0); });

        if (animation === "closed") {
            liftFrac = 0; isGreen = true;
        } else if (animation === "raising") {
            liftFrac = (frame + 1) / (totalFrames + 1);
            isGreen = false;
        } else if (animation === "open") {
            liftFrac = 1; isGreen = false;
        } else if (animation === "lowering") {
            liftFrac = 1 - (frame + 1) / (totalFrames + 1);
            isGreen = false;
        } else if (animation === "damaged") {
            liftFrac = 0.25; isGreen = false;
            span.rotation.z = -0.06;
        } else if (animation === "fallen") {
            liftFrac = -0.28; isGreen = false;
            span.rotation.z = 0.22;
            span.rotation.x = 0.10;
        }

        span.position.y = 0.72 + liftFrac * 2.55;
        const cwtY = 3.85 - Math.max(0, liftFrac) * 2.35;
        counterweights.forEach((c) => { c.position.y = cwtY; });
        signalLamp.material = isGreen ? greenLampMat : redLampMat;
    }

    return { root, applyPose };
}
