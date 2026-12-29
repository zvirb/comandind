/**
 * GV57 — Procedural Three.js realistic builders for shrubs, tall grass, reeds,
 * bamboo, flowers, crops, vines and loose plant FX (`art/shared/n-plant-<slug>/`).
 */

function rngFor(seed) {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 4294967296;
    };
}

function m(THREE, color, roughness = 0.90, metalness = 0.02) {
    return new THREE.MeshStandardMaterial({ color, roughness, metalness });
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

function blob(THREE, p, rx, ry, rz, mat, x = 0, y = 0, z = 0, rotY = 0) {
    const mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), mat);
    mesh.scale.set(rx, ry, rz);
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotY;
    p.add(mesh);
    return mesh;
}

const SHRUB_PALETTES = {
    hazel: ["#4E7038", "#628644", "#70944C", "#523D28"],
    hawthorn: ["#3F6332", "#52783C", "#9E3B34", "#4A3625"],
    privet: ["#365B2F", "#47703A", "#578042", "#473726"],
    bramble: ["#3E5C2E", "#5A6B38", "#482D38", "#4B3A29"],
    boxwood: ["#2F562C", "#3E6B38", "#4B7A42", "#4A3828"],
    elder: ["#4C6E36", "#648444", "#DDD6BA", "#54402A"],
    tamarisk: ["#7C8A58", "#949B66", "#B6A47A", "#68523A"],
    sage: ["#8C9678", "#9FA68A", "#7A8268", "#6B5842"],
    acacia: ["#6E7D44", "#868F50", "#A69E60", "#5D4932"],
    oleander: ["#4F6D3C", "#627E48", "#C86A78", "#5A4430"],
    saltbush: ["#7E8C6E", "#96A182", "#B0A98A", "#695843"],
    cactus: ["#567A44", "#6B8C52", "#D29B44", "#544634"],
    pine: ["#2D4B34", "#3B5E42", "#E4ECEF", "#4A3B30"],
    holly: ["#2B4E2E", "#38603A", "#A8302E", "#48392E"],
    juniper: ["#385844", "#486C52", "#E6EDF0", "#4A3D32"],
    birch: ["#6E634C", "#8A7A5E", "#EAEFF2", "#D0C6B4"],
    spruce: ["#274430", "#35563E", "#EBF1F4", "#45372D"],
    willow: ["#626B50", "#7A8266", "#E5ECF0", "#524538"]
};

export function buildSmallPlantAsset(THREE, materials, spec) {
    const root = new THREE.Group();
    const stateGroup = new THREE.Group();
    root.add(stateGroup);

    function rebuild(anim, frame, totalFrames) {
        while (stateGroup.children.length > 0) stateGroup.remove(stateGroup.children[0]);
        const rng = rngFor(spec.seed);
        const phase = (frame / Math.max(1, totalFrames)) * Math.PI * 2;
        const bark = m(THREE, "#4D3C2C", 0.94);
        const charMat = m(THREE, "#1F1C1A", 0.98);
        const emberMat = m(THREE, "#8E4420", 0.85);
        const snowMat = m(THREE, "#ECF1F4", 0.90);

        if (spec.kind === "shrub") {
            const pal = SHRUB_PALETTES[spec.species] || SHRUB_PALETTES.hazel;
            const c1 = m(THREE, pal[0], 0.90);
            const c2 = m(THREE, pal[1], 0.90);
            const accent = m(THREE, pal[2], 0.86);
            const woodMat = m(THREE, pal[3], 0.92);
            const g = new THREE.Group();

            if (anim === "stump" || anim === "burnt") {
                const useMat = anim === "burnt" ? charMat : woodMat;
                cyl(THREE, g, 0.24, 0.34, 0.42, 7, useMat, 0, 0.21, 0);
                for (let i = 0; i < 4; i++) {
                    const a = (i / 4) * Math.PI * 2 + 0.3;
                    box(THREE, g, 0.32, 0.14, 0.12, useMat, Math.cos(a) * 0.28, 0.08, Math.sin(a) * 0.28, 0, -a, 0.35);
                }
                if (anim === "burnt") {
                    box(THREE, g, 0.16, 0.08, 0.16, emberMat, 0.04, 0.42, -0.02);
                    cyl(THREE, g, 0.65, 0.72, 0.03, 10, charMat, 0, 0.015, 0);
                }
                stateGroup.add(g);
                return;
            }

            // Build wooden branching skeleton
            const stems = 3 + Math.floor(rng() * 3);
            for (let i = 0; i < stems; i++) {
                const a = (i / stems) * Math.PI * 2 + rng() * 0.4;
                const tilt = 0.28 + rng() * 0.28;
                cyl(THREE, g, 0.045, 0.085, 1.15 + rng() * 0.35, 5, woodMat,
                    Math.cos(a) * 0.20, 0.52, Math.sin(a) * 0.20,
                    Math.sin(a) * tilt, 0, -Math.cos(a) * tilt);
            }

            if (anim === "bare") {
                // Twiggy stripped skeleton only
                for (let i = 0; i < 6; i++) {
                    const a = (i / 6) * Math.PI * 2;
                    box(THREE, g, 0.52, 0.045, 0.045, woodMat, Math.cos(a) * 0.45, 0.85 + (i % 2) * 0.25, Math.sin(a) * 0.45, 0.2, -a, 0.5);
                }
                stateGroup.add(g);
                return;
            }

            if (spec.species === "cactus") {
                // Opuntia prickly pear pads
                for (let i = 0; i < 5; i++) {
                    const a = (i / 5) * Math.PI * 2;
                    blob(THREE, g, 0.34, 0.44, 0.14, i % 2 === 0 ? c1 : c2, Math.cos(a) * 0.36, 0.48 + (i % 2) * 0.28, Math.sin(a) * 0.36, a);
                    if (i < 2) blob(THREE, g, 0.10, 0.10, 0.10, accent, Math.cos(a) * 0.36, 0.92 + (i % 2) * 0.28, Math.sin(a) * 0.36);
                }
            } else {
                const count = 6 + Math.floor(rng() * 3);
                for (let i = 0; i < count; i++) {
                    const a = (i / count) * Math.PI * 2 + rng() * 0.3;
                    const dist = i === 0 ? 0 : 0.36 + rng() * 0.28;
                    const y = i === 0 ? 0.96 : 0.58 + rng() * 0.48;
                    const s = i === 0 ? 0.58 : 0.40 + rng() * 0.18;
                    blob(THREE, g, s, s * 0.78, s * 0.92, i % 2 === 0 ? c1 : c2, Math.cos(a) * dist, y, Math.sin(a) * dist, a);
                }
                // Berries / blossoms / snow tufts
                if (spec.climate === "winter" && spec.species !== "birch") {
                    for (let i = 0; i < 3; i++) {
                        const a = (i / 3) * Math.PI * 2;
                        blob(THREE, g, 0.38, 0.16, 0.34, snowMat, Math.cos(a) * 0.25, 1.12, Math.sin(a) * 0.25);
                    }
                } else if (["hawthorn", "elder", "oleander", "bramble"].includes(spec.species)) {
                    for (let i = 0; i < 4; i++) {
                        const a = (i / 4) * Math.PI * 2 + 0.5;
                        blob(THREE, g, 0.11, 0.11, 0.11, accent, Math.cos(a) * 0.62, 0.92 + (i % 2) * 0.18, Math.sin(a) * 0.62);
                    }
                }
            }

            if (anim === "whole") {
                g.rotation.z = Math.sin(phase) * 0.08;
                g.rotation.x = Math.cos(phase) * 0.04;
            } else if (anim === "shake") {
                g.rotation.z = Math.sin(phase * 2.0) * 0.22;
                g.position.x = Math.sin(phase * 3.0) * 0.12;
                // Loose shaking leaves
                for (let i = 0; i < 3; i++) {
                    const lx = ((i - 1) * 0.6) + Math.sin(phase + i) * 0.25;
                    const ly = 0.5 + ((frame + i) % 3) * 0.28;
                    box(THREE, stateGroup, 0.12, 0.04, 0.08, c2, lx, ly, 0.55, phase, i, 0.4);
                }
            } else if (anim === "bent") {
                g.rotation.z = -0.58;
                g.scale.set(1.06, 0.72, 1.0);
                g.position.x = 0.22;
            }
            stateGroup.add(g);
            return;
        }

        if (spec.kind === "grass" || spec.kind === "reeds" || spec.kind === "bamboo" || spec.kind === "flowers") {
            const bladeColor = spec.climate === "desert" ? "#B8A262" : spec.climate === "winter" ? "#9FA8A2" : spec.kind === "bamboo" ? "#567E3C" : "#567A36";
            const bladeColor2 = spec.climate === "desert" ? "#C8B676" : spec.climate === "winter" ? "#C8D0D2" : "#6E9442";
            const b1 = m(THREE, bladeColor, 0.90);
            const b2 = m(THREE, bladeColor2, 0.90);
            const headMat = spec.species === "poppies" ? m(THREE, "#C8342A", 0.80)
                : spec.species === "meadow" ? m(THREE, "#E6C846", 0.82)
                : spec.species === "desert" ? m(THREE, "#D68244", 0.82)
                : spec.species === "alpine" ? m(THREE, "#6E9CE2", 0.80)
                : m(THREE, "#6E5236", 0.92);

            const n = spec.kind === "bamboo" ? 8 : 13;
            const hBase = spec.kind === "reeds" || spec.kind === "bamboo" ? 1.85 : spec.kind === "flowers" ? 1.05 : 1.25;
            for (let i = 0; i < n; i++) {
                const bx = -0.82 + ((i + 0.5) / n) * 1.64 + (rng() - 0.5) * 0.16;
                const bz = (rng() - 0.5) * 1.1;
                const bh = hBase * (0.72 + rng() * 0.42);
                let tiltZ = 0;
                let hCur = bh;
                let posY = bh * 0.5;
                let posX = bx;

                if (anim === "standing") {
                    tiltZ = Math.sin(phase + bx * 1.6) * 0.18;
                } else if (anim === "parted") {
                    const partAmt = Math.sin((frame / Math.max(1, totalFrames)) * Math.PI); // 0 -> 1 -> 0
                    const side = bx >= 0 ? -1 : 1;
                    tiltZ = side * partAmt * 0.72;
                    posX = bx - side * partAmt * 0.22;
                } else if (anim === "flat") {
                    tiltZ = -1.38;
                    posY = 0.08;
                } else if (anim === "cut") {
                    hCur = 0.24;
                    posY = 0.12;
                }

                if (spec.kind === "bamboo") {
                    cyl(THREE, stateGroup, 0.055, 0.065, hCur, 6, i % 2 === 0 ? b1 : b2, posX, posY, bz, 0, 0, tiltZ);
                } else {
                    box(THREE, stateGroup, 0.09, hCur, 0.07, i % 2 === 0 ? b1 : b2, posX, posY, bz, 0, rng() * 0.8, tiltZ);
                }

                if (anim !== "cut" && (spec.kind === "flowers" || spec.kind === "reeds") && i % 2 === 0) {
                    const headX = posX - Math.sin(tiltZ) * hCur * 0.48;
                    const headY = anim === "flat" ? 0.12 : hCur * 0.96;
                    if (spec.kind === "reeds") {
                        cyl(THREE, stateGroup, 0.06, 0.06, 0.28, 6, headMat, headX, headY, bz, 0, 0, tiltZ);
                    } else {
                        blob(THREE, stateGroup, 0.13, 0.09, 0.13, headMat, headX, headY, bz);
                    }
                }
            }
            if (spec.climate === "winter" && anim === "standing") {
                blob(THREE, stateGroup, 0.55, 0.12, 0.42, snowMat, 0, 0.06, 0);
            }
            return;
        }

        if (spec.kind === "crop" || spec.kind === "vines") {
            const isBurnt = anim === "burnt";
            const isFlat = anim === "flat";
            const matA = isBurnt ? charMat
                : spec.species === "wheat" ? m(THREE, "#D4AE4A", 0.88)
                : spec.species === "barley" ? m(THREE, "#C2A45E", 0.90)
                : spec.species === "cabbage" ? m(THREE, "#5A8644", 0.88)
                : spec.species === "root" ? m(THREE, "#54763C", 0.90)
                : m(THREE, "#4D7234", 0.88);
            const matB = isBurnt ? emberMat
                : spec.species === "root" ? m(THREE, "#B86E34", 0.88)
                : spec.species === "desert" ? m(THREE, "#8A465C", 0.82)
                : m(THREE, "#644472", 0.82);

            // Soil furrows
            for (let r = -1; r <= 1; r++) {
                box(THREE, stateGroup, 1.95, 0.10, 0.30, isBurnt ? charMat : bark, 0, 0.05, r * 0.58);
            }

            if (spec.kind === "vines") {
                for (let r = -1; r <= 1; r += 2) {
                    const vz = r * 0.42;
                    for (const px of [-0.78, 0.78]) {
                        cyl(THREE, stateGroup, 0.04, 0.05, isFlat ? 0.25 : 1.15, 5, isBurnt ? charMat : bark, px, isFlat ? 0.12 : 0.57, vz);
                    }
                    const yLine = isFlat ? 0.14 : 0.92;
                    box(THREE, stateGroup, 1.60, isFlat ? 0.14 : 0.38, 0.20, matA, 0, yLine + Math.sin(phase) * (anim === "standing" ? 0.04 : 0), vz, 0, 0, anim === "standing" ? Math.sin(phase) * 0.05 : 0);
                    if (!isBurnt) {
                        for (let i = -1; i <= 1; i++) blob(THREE, stateGroup, 0.09, 0.11, 0.09, matB, i * 0.46, yLine - 0.12, vz + 0.12);
                    }
                }
                return;
            }

            if (spec.species === "cabbage" || spec.species === "root") {
                for (let r = -1; r <= 1; r++) {
                    for (let c = -1; c <= 1; c++) {
                        const cx = c * 0.60, cz = r * 0.56;
                        if (isFlat) {
                            blob(THREE, stateGroup, 0.24, 0.07, 0.24, matA, cx, 0.10, cz);
                        } else {
                            blob(THREE, stateGroup, 0.22, 0.18, 0.22, matA, cx, 0.22, cz);
                            if (spec.species === "root" && !isBurnt) blob(THREE, stateGroup, 0.09, 0.08, 0.09, matB, cx, 0.14, cz + 0.18);
                        }
                    }
                }
                return;
            }

            // Wheat & barley dense swaying stalks
            for (let r = -1; r <= 1; r++) {
                for (let c = -2; c <= 2; c++) {
                    const cx = c * 0.38;
                    const cz = r * 0.52;
                    const sway = anim === "standing" ? Math.sin(phase + cx * 2.0) * 0.16 : 0;
                    const tilt = isFlat ? -1.36 : sway;
                    const y = isFlat ? 0.10 : 0.62;
                    box(THREE, stateGroup, 0.14, isFlat ? 0.90 : 1.15, 0.10, matA, cx, y, cz, 0, 0, tilt);
                }
            }
            return;
        }

        // Loose small effects (8-frame burst)
        if (spec.kind === "fx") {
            const t = frame / Math.max(1, totalFrames);
            const colors = spec.species === "leaves" ? ["#4E7038", "#768E42", "#B08A38"]
                : spec.species === "petals" ? ["#E8C852", "#D44B48", "#F0E6E0"]
                : spec.species === "twigs" ? ["#644C32", "#4B3824", "#8A7652"]
                : spec.species === "snow" ? ["#F0F5F8", "#D8E6EE", "#FFFFFF"]
                : ["#92D4F4", "#C8EEFF", "#6AB4DC"];
            for (let i = 0; i < 6; i++) {
                const a = (i / 6) * Math.PI * 2 + spec.seed * 0.1;
                const dist = 0.25 + t * 1.15;
                const h = 0.45 + Math.sin(t * Math.PI) * 0.95 + (i % 2) * 0.22;
                const s = (1.0 - t * 0.35) * 0.16;
                const fm = m(THREE, colors[i % colors.length], 0.75);
                if (spec.species === "twigs") {
                    box(THREE, stateGroup, s * 2.2, s * 0.5, s * 0.5, fm, Math.cos(a) * dist, h, Math.sin(a) * dist, t * 4, a, t * 3);
                } else {
                    blob(THREE, stateGroup, s, s * 0.75, s, fm, Math.cos(a) * dist, h, Math.sin(a) * dist, a + t * 2);
                }
            }
        }
    }

    rebuild(spec.kind === "shrub" ? "whole" : spec.kind === "fx" ? "burst" : "standing", 0, 1);
    return { root, applyPose: rebuild };
}
