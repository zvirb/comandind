/**
 * TW07 — Procedural 1950s townspeople, chore, event, and fireman Three.js rigs.
 * Built directly on `/hd/infantry-rig.mjs` at `ppm = 8.8` so every person matches
 * `n-civilian` and `a-1950-rifle` in scale, lighting, and silhouette.
 * Zero military helmets, zero weapons, zero team colour (`team: false`).
 */
import {
    createInfantryRig,
    resetRigPose,
    applyBreath,
    applyWalkPose,
    applyDiePose
} from "/hd/infantry-rig.mjs";

function makeMat(THREE, color, roughness = 0.88, metalness = 0.04) {
    return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function addHat(THREE, headMount, hat, coat, accent) {
    headMount.clear();
    const darkMat = makeMat(THREE, "#2B2825", 0.9);
    const hatMat = makeMat(THREE, accent || "#4E463C", 0.88);
    const clothMat = makeMat(THREE, coat || "#C8BEA8", 0.9);

    if (hat === "none") {
        const hair = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.24, 0.66), makeMat(THREE, "#3E2E22", 0.92));
        hair.position.set(0, 0.08, 0.04);
        headMount.add(hair);
    } else if (hat === "flatcap" || hat === "cap") {
        const crown = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.16, 0.70), hatMat);
        crown.position.set(0, 0.08, 0.02);
        const brim = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.05, 0.24), hatMat);
        brim.position.set(0, 0.01, -0.34);
        brim.rotation.x = 0.08;
        headMount.add(crown, brim);
    } else if (hat === "fedora" || hat === "alpine-hat" || hat === "sunhat") {
        const r = hat === "sunhat" ? 0.62 : 0.50;
        const brim = new THREE.Mesh(new THREE.CylinderGeometry(r, r + 0.04, 0.05, 12), hatMat);
        brim.position.set(0, 0.02, 0);
        const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.34, 0.28, 10), hatMat);
        crown.position.set(0, 0.17, 0);
        headMount.add(brim, crown);
        if (hat === "alpine-hat") {
            const feather = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.28, 0.08), makeMat(THREE, "#E6E1D4", 0.8));
            feather.position.set(0.28, 0.26, -0.05);
            feather.rotation.z = -0.35;
            headMount.add(feather);
        }
    } else if (hat === "fez") {
        const fez = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.32, 0.32, 10), makeMat(THREE, "#8C2626", 0.85));
        fez.position.set(0, 0.18, 0);
        const tassel = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.24, 0.05), darkMat);
        tassel.position.set(0.28, 0.14, 0);
        headMount.add(fez, tassel);
    } else if (hat === "kufiya" || hat === "headscarf" || hat === "habit") {
        const drape = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.66, 0.72), hat === "habit" ? darkMat : hat === "kufiya" ? clothMat : hatMat);
        drape.position.set(0, -0.10, 0.08);
        headMount.add(drape);
        if (hat === "kufiya") {
            const agal = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.04, 6, 12), darkMat);
            agal.rotation.x = Math.PI / 2;
            agal.position.set(0, 0.20, 0);
            headMount.add(agal);
        } else if (hat === "habit") {
            const wimple = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.22, 0.42), makeMat(THREE, "#EDEBE6", 0.85));
            wimple.position.set(0, -0.26, -0.14);
            headMount.add(wimple);
        }
    } else if (hat === "turban") {
        const turb = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.36, 0.26, 12), hatMat);
        turb.position.set(0, 0.14, 0);
        headMount.add(turb);
    } else if (hat === "ushanka") {
        const top = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.34, 0.68), makeMat(THREE, "#4B433B", 0.94));
        top.position.set(0, 0.14, 0);
        const flapL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.32, 0.32), makeMat(THREE, "#5A5046", 0.94));
        flapL.position.set(-0.36, -0.02, 0.04);
        const flapR = flapL.clone();
        flapR.position.x = 0.36;
        headMount.add(top, flapL, flapR);
    } else if (hat === "cloche") {
        const dome = new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62), hatMat);
        dome.position.set(0, 0.06, 0);
        headMount.add(dome);
    } else if (hat === "cleric-cap") {
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.33, 0.34, 10), darkMat);
        cyl.position.set(0, 0.18, 0);
        headMount.add(cyl);
    } else if (hat === "fire-helmet") {
        const dome = new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.58), makeMat(THREE, "#2B2D32", 0.45, 0.4));
        dome.position.set(0, 0.08, 0);
        const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.06, 12), makeMat(THREE, "#23252A", 0.48, 0.35));
        brim.position.set(0, 0.04, 0.06);
        const badge = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.06), makeMat(THREE, "#C8A43C", 0.35, 0.72));
        badge.position.set(0, 0.18, -0.34);
        headMount.add(dome, brim, badge);
    }
}

function stripMilitaryGear(rig) {
    rig.root.traverse((obj) => {
        if (obj.isMesh && obj.userData?.team) {
            obj.visible = false;
            delete obj.userData.team;
        }
        if (obj.isMesh && obj.geometry?.parameters?.width === 0.44 && obj.position.z < -0.2) {
            obj.visible = false;
        }
    });
    if (rig.backpackMount) rig.backpackMount.clear();
}

function makeBaseCivilian(THREE, materials, { coat = "#6F685B", accent = "#45423E", skin = "#D6A888", hat = "flatcap", garment = "coat", age = "adult", seed = 7101 }) {
    const rig = createInfantryRig(THREE, materials, {
        uniformColor: coat,
        vestColor: garment === "apron" || garment === "overalls" ? accent : coat,
        helmetColor: accent,
        bootsColor: "#3A332C",
        skinColor: skin,
        accentColor: accent,
        bulkScale: age === "child" ? 0.74 : age === "elder" ? 0.90 : 0.94,
        seed
    });
    stripMilitaryGear(rig);
    addHat(THREE, rig.helmetMount, hat, coat, accent);

    // Garment silhouette tweaks (robe/dress skirt, apron bib)
    if (garment === "robe" || garment === "dress" || garment === "apron") {
        const skirt = new THREE.Mesh(
            new THREE.CylinderGeometry(0.46, 0.62, garment === "robe" ? 1.18 : 0.88, 10),
            makeMat(THREE, coat, 0.9)
        );
        skirt.position.set(0, garment === "robe" ? -0.46 : -0.34, 0);
        rig.hips.add(skirt);
    }
    if (garment === "apron") {
        const bib = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.78, 0.08), makeMat(THREE, accent || "#ECE8DC", 0.88));
        bib.position.set(0, -0.05, -0.34);
        rig.hips.add(bib);
    }

    const scale = age === "child" ? 0.74 : age === "elder" ? 0.92 : 1.0;
    rig.root.scale.setScalar(scale);

    // Removable floating hat clone for `throw-hat` animation
    const flyingHat = new THREE.Group();
    addHat(THREE, flyingHat, hat === "none" ? "flatcap" : hat, coat, accent);
    flyingHat.visible = false;
    rig.root.add(flyingHat);

    return { rig, flyingHat, age, hat };
}

function applyPersonAnim(entry, anim, frameIdx, totalFrames) {
    const { rig, flyingHat, age } = entry;
    resetRigPose(rig);
    flyingHat.visible = false;
    const phase = (frameIdx / Math.max(1, totalFrames)) * Math.PI * 2;
    const s = Math.sin(phase);
    const c = Math.cos(phase);
    const hunch = age === "elder" ? 0.16 : 0;

    if (anim === "walk") {
        applyWalkPose(rig, frameIdx, totalFrames);
        rig.torso.rotation.x = 0.06 + hunch;
    } else if (anim === "run") {
        rig.hips.position.y = 1.24 + Math.abs(c) * 0.16;
        rig.torso.rotation.x = 0.32 + hunch;
        rig.headGroup.rotation.x = -0.18;
        rig.leftLeg.hip.rotation.x = s * 0.88;
        rig.leftLeg.knee.rotation.x = Math.max(0, -s * 0.72) + 0.25;
        rig.rightLeg.hip.rotation.x = -s * 0.88;
        rig.rightLeg.knee.rotation.x = Math.max(0, s * 0.72) + 0.25;
        rig.leftArm.shoulder.rotation.x = -s * 0.90;
        rig.leftArm.elbow.rotation.x = -1.05;
        rig.rightArm.shoulder.rotation.x = s * 0.90;
        rig.rightArm.elbow.rotation.x = -1.05;
    } else if (anim === "stand-talk") {
        applyBreath(rig, frameIdx / Math.max(1, totalFrames));
        rig.torso.rotation.x = hunch;
        rig.headGroup.rotation.y = s * 0.22;
        rig.rightArm.shoulder.rotation.x = -0.85 - Math.abs(s) * 0.35;
        rig.rightArm.elbow.rotation.x = -0.95;
        rig.leftArm.shoulder.rotation.x = -0.35;
    } else if (anim === "sit") {
        rig.hips.position.y = 0.86;
        rig.torso.rotation.x = 0.08 + hunch;
        rig.leftLeg.hip.rotation.x = -1.35;
        rig.leftLeg.knee.rotation.x = 1.35;
        rig.rightLeg.hip.rotation.x = -1.35;
        rig.rightLeg.knee.rotation.x = 1.35;
        rig.leftArm.shoulder.rotation.x = -0.45;
        rig.rightArm.shoulder.rotation.x = -0.45;
    } else if (anim === "carry") {
        applyWalkPose(rig, frameIdx, totalFrames);
        rig.torso.rotation.x = 0.14 + hunch;
        rig.leftArm.shoulder.rotation.x = -1.05;
        rig.leftArm.elbow.rotation.x = -0.65;
        rig.rightArm.shoulder.rotation.x = -1.05;
        rig.rightArm.elbow.rotation.x = -0.65;
    } else if (anim === "crouch-peek") {
        rig.hips.position.y = 0.88;
        rig.torso.rotation.x = 0.48;
        rig.headGroup.rotation.y = (frameIdx % 2 === 0 ? -0.42 : 0.42);
        rig.leftLeg.hip.rotation.x = -0.95;
        rig.leftLeg.knee.rotation.x = 1.25;
        rig.rightLeg.hip.rotation.x = -0.75;
        rig.rightLeg.knee.rotation.x = 1.15;
    } else if (anim === "cheer-wave") {
        rig.hips.position.y = 1.30 + Math.abs(s) * 0.12;
        rig.leftArm.shoulder.rotation.z = -2.5 + s * 0.28;
        rig.rightArm.shoulder.rotation.z = 2.5 - s * 0.28;
    } else if (anim === "throw-hat") {
        const t = frameIdx / Math.max(1, totalFrames - 1);
        rig.rightArm.shoulder.rotation.z = 2.6;
        rig.leftArm.shoulder.rotation.z = -0.4;
        flyingHat.visible = t > 0.15;
        flyingHat.position.set(0.22 * t, 2.52 + Math.sin(t * Math.PI) * 0.62, -0.28 * t);
        flyingHat.rotation.z = t * Math.PI * 1.5;
    } else if (anim === "fall") {
        applyDiePose(rig, frameIdx, totalFrames);
        const t = Math.min(1, frameIdx / Math.max(1, totalFrames - 1));
        rig.hips.position.z = 0.14 * t;
        rig.hips.rotation.x = -1.30 * t;
        rig.leftLeg.hip.rotation.x = 0.65 * t;
        rig.leftLeg.knee.rotation.x = -1.05 * t;
        rig.rightLeg.hip.rotation.x = 0.50 * t;
        rig.rightLeg.knee.rotation.x = -0.90 * t;
    }
}

export function buildTownPerson(THREE, materials, spec) {
    if (spec.category === "people") {
        const entry = makeBaseCivilian(THREE, materials, spec);
        return {
            root: entry.rig.root,
            applyPose: (anim, frameIdx = 0, totalFrames = 4) => applyPersonAnim(entry, anim, frameIdx, totalFrames)
        };
    }

    if (spec.category === "fire" && spec.kind === "fireman") {
        const entry = makeBaseCivilian(THREE, materials, {
            coat: "#2B3038", accent: "#C8A43C", skin: "#D6A888", hat: "fire-helmet", garment: "coat", age: "adult", seed: spec.seed
        });
        const hoseMat = makeMat(THREE, "#C8C0AE", 0.85);
        const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.85, 8), makeMat(THREE, "#B89438", 0.35, 0.72));
        nozzle.rotation.x = Math.PI / 2;
        nozzle.position.set(0, -0.1, -0.6);
        entry.rig.rightArm.elbow.add(nozzle);
        const axe = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.95, 0.24), makeMat(THREE, "#7C5634", 0.85));
        axe.position.set(0, -0.25, -0.35);
        entry.rig.leftArm.elbow.add(axe);
        const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.16, 12), hoseMat);
        roll.rotation.z = Math.PI / 2;
        roll.position.set(0.32, 0.1, -0.45);
        entry.rig.hips.add(roll);

        return {
            root: entry.rig.root,
            applyPose: (anim, frameIdx = 0, totalFrames = 4) => {
                resetRigPose(entry.rig);
                nozzle.visible = anim === "spray" || anim === "run-hose";
                axe.visible = anim === "chop-door";
                roll.visible = anim === "roll-hose";
                const phase = (frameIdx / Math.max(1, totalFrames)) * Math.PI * 2;
                const s = Math.sin(phase);
                if (anim === "run-hose") {
                    applyWalkPose(entry.rig, frameIdx, totalFrames);
                    entry.rig.torso.rotation.x = 0.25;
                    entry.rig.rightArm.shoulder.rotation.x = -1.0;
                } else if (anim === "spray") {
                    entry.rig.hips.position.y = 1.18;
                    entry.rig.torso.rotation.x = 0.12;
                    entry.rig.rightArm.shoulder.rotation.x = -1.45 + s * 0.12;
                    entry.rig.leftArm.shoulder.rotation.x = -1.35 + s * 0.12;
                } else if (anim === "chop-door") {
                    entry.rig.leftArm.shoulder.rotation.x = -1.8 + Math.abs(s) * 1.45;
                    entry.rig.torso.rotation.x = 0.18 + Math.abs(s) * 0.22;
                } else if (anim === "roll-hose") {
                    entry.rig.hips.position.y = 0.96;
                    entry.rig.torso.rotation.x = 0.55;
                    roll.rotation.x = phase;
                }
            }
        };
    }

    // Chores & Events (group scene vignettes, 64x64)
    const root = new THREE.Group();
    const k = spec.kind;
    if (k === "washing" || k === "paint-fence" || k === "market-seller" || k === "milk-cart" || k === "wash-car" || k === "mower" || k === "shovel-snow" || k === "sweep" || k === "umbrella" || k === "baker" || k === "postman") {
        const entry = makeBaseCivilian(THREE, materials, {
            coat: k === "baker" ? "#ECE8DC" : k === "postman" ? "#354962" : k === "market-seller" ? "#8E5242" : "#5D6C5A",
            accent: k === "baker" ? "#E8E2D4" : k === "postman" ? "#263344" : "#C8B89A",
            hat: k === "baker" ? "cleric-cap" : k === "postman" ? "flatcap" : "flatcap",
            garment: k === "washing" || k === "market-seller" ? "apron" : "coat",
            seed: spec.seed
        });
        entry.rig.root.position.set(-0.45, 0, 0.2);
        root.add(entry.rig.root);

        const prop = new THREE.Group();
        root.add(prop);
        if (k === "mower") {
            const deck = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.28, 0.56), makeMat(THREE, "#7C3B34", 0.6, 0.4));
            deck.position.set(0.18, 0.24, -0.55);
            const handle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.35, 0.08), makeMat(THREE, "#8A6A46", 0.85));
            handle.position.set(0.05, 0.90, -0.18);
            handle.rotation.x = 0.55;
            prop.add(deck, handle);
        } else if (k === "washing") {
            for (const px of [-1.1, 1.1]) {
                const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.9, 6), makeMat(THREE, "#6B5038", 0.9));
                post.position.set(px, 0.95, -0.55);
                prop.add(post);
            }
            for (const cx of [-0.55, 0, 0.55]) {
                const cloth = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.58, 0.05), makeMat(THREE, cx === 0 ? "#8EB0C2" : "#ECE6D8", 0.92));
                cloth.position.set(cx, 1.50, -0.55);
                prop.add(cloth);
            }
        } else if (k === "wash-car") {
            const car = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.68, 2.25), makeMat(THREE, "#5A7686", 0.45, 0.3));
            car.position.set(0.55, 0.42, -0.2);
            const cab = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.48, 1.12), makeMat(THREE, "#C8D6DE", 0.25, 0.4));
            cab.position.set(0.55, 0.95, -0.15);
            prop.add(car, cab);
        } else if (k === "sweep" || k === "shovel-snow") {
            const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.85, 6), makeMat(THREE, "#8A6A46", 0.85));
            pole.position.set(0.18, 0.85, -0.35);
            pole.rotation.x = 0.48;
            const head = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.14, k === "shovel-snow" ? 0.34 : 0.18), makeMat(THREE, k === "shovel-snow" ? "#7C868E" : "#B08D52", 0.82));
            head.position.set(0.18, 0.14, -0.82);
            prop.add(pole, head);
        } else if (k === "paint-fence") {
            const fence = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.05, 0.12), makeMat(THREE, "#9E8462", 0.92));
            fence.position.set(0.1, 0.56, -0.65);
            const white = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.98, 0.14), makeMat(THREE, "#E8E4D8", 0.88));
            white.position.set(-0.4, 0.56, -0.65);
            prop.add(fence, white);
        } else if (k === "umbrella") {
            const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.4, 6), makeMat(THREE, "#323438", 0.6));
            pole.position.set(-0.45, 2.25, 0.2);
            const dome = new THREE.Mesh(new THREE.ConeGeometry(0.96, 0.42, 10), makeMat(THREE, "#2B323A", 0.72));
            dome.position.set(-0.45, 2.86, 0.2);
            prop.add(pole, dome);
        } else if (k === "market-seller") {
            const stall = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.78, 0.85), makeMat(THREE, "#8B6240", 0.9));
            stall.position.set(0.28, 0.40, -0.35);
            const awning = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.08, 1.05), makeMat(THREE, "#A84438", 0.88));
            awning.position.set(0.28, 2.05, -0.30);
            awning.rotation.x = 0.2;
            prop.add(stall, awning);
        } else if (k === "baker") {
            const tray = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.12, 0.62), makeMat(THREE, "#9E7850", 0.86));
            tray.position.set(-0.45, 1.55, -0.42);
            const loaf = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), makeMat(THREE, "#C28C4A", 0.9));
            loaf.scale.set(1.2, 0.65, 0.8);
            loaf.position.set(-0.45, 1.66, -0.42);
            prop.add(tray, loaf);
        } else if (k === "postman") {
            const bag = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.56, 0.46), makeMat(THREE, "#6B4228", 0.86));
            bag.position.set(0.08, 1.15, 0.18);
            prop.add(bag);
        } else if (k === "milk-cart") {
            const cart = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.65, 1.45), makeMat(THREE, "#D8D2C4", 0.82));
            cart.position.set(0.52, 0.48, -0.15);
            for (const cz of [-0.45, 0.15]) {
                const churn = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.48, 8), makeMat(THREE, "#B8BEC4", 0.32, 0.72));
                churn.position.set(0.52, 1.04, cz);
                prop.add(churn);
            }
            prop.add(cart);
        }

        return {
            root,
            applyPose: (_anim, frameIdx = 0, totalFrames = 4) => {
                const phase = (frameIdx / Math.max(1, totalFrames)) * Math.PI * 2;
                applyPersonAnim(entry, k === "umbrella" || k === "mower" || k === "milk-cart" || k === "postman" ? "walk" : "stand-talk", frameIdx, totalFrames);
                if (k === "mower" || k === "milk-cart") prop.position.z = Math.sin(phase) * 0.12;
                if (k === "sweep" || k === "shovel-snow") prop.rotation.z = Math.sin(phase) * 0.18;
            }
        };
    }

    // Events (`wedding-*`, `petals`, `dancers`, `band`, `drunk`, `funeral-group`, `children-ball`)
    if (k === "drunk") {
        const entry = makeBaseCivilian(THREE, materials, {
            coat: "#5C5148", accent: "#8C3D34", skin: "#D6A286", hat: "fedora", garment: "coat", age: "adult", seed: spec.seed
        });
        root.add(entry.rig.root);
        const lamp = new THREE.Group();
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.35, 6), makeMat(THREE, "#32363B", 0.55, 0.6));
        post.position.set(0.45, 1.18, -0.32);
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), new THREE.MeshStandardMaterial({ color: "#FFE8A8", emissive: "#FFB84D", emissiveIntensity: 2.0 }));
        bulb.position.set(0.45, 2.42, -0.32);
        lamp.add(post, bulb);
        root.add(lamp);

        return {
            root,
            applyPose: (anim, frameIdx = 0, totalFrames = 4) => {
                const phase = (frameIdx / Math.max(1, totalFrames)) * Math.PI * 2;
                const s = Math.sin(phase);
                lamp.visible = anim === "hug-lamp";
                if (anim === "stagger") {
                    applyPersonAnim(entry, "walk", frameIdx, totalFrames);
                    entry.rig.torso.rotation.z = s * 0.34;
                    entry.rig.root.position.x = s * 0.24;
                } else if (anim === "sing") {
                    applyPersonAnim(entry, "cheer-wave", frameIdx, totalFrames);
                    entry.rig.headGroup.rotation.x = -0.38;
                } else if (anim === "sit") {
                    applyPersonAnim(entry, "sit", frameIdx, totalFrames);
                    entry.rig.hips.position.y = 0.56;
                } else if (anim === "hug-lamp") {
                    resetRigPose(entry.rig);
                    entry.rig.root.position.set(0, 0, 0);
                    entry.rig.torso.rotation.z = 0.22 + s * 0.08;
                    entry.rig.rightArm.shoulder.rotation.x = -1.25;
                    entry.rig.leftArm.shoulder.rotation.x = -1.25;
                }
            }
        };
    }

    const groupMembers = [];
    if (k === "wedding-bride") {
        groupMembers.push(makeBaseCivilian(THREE, materials, { coat: "#F4F0E8", accent: "#E2DCD0", hat: "headscarf", garment: "dress", seed: spec.seed }));
    } else if (k === "wedding-groom") {
        groupMembers.push(makeBaseCivilian(THREE, materials, { coat: "#242830", accent: "#ECEAE2", hat: "fedora", garment: "suit", seed: spec.seed }));
    } else if (k === "wedding-guest") {
        groupMembers.push(makeBaseCivilian(THREE, materials, { coat: "#5D7A8C", accent: "#D8D0BE", hat: "cloche", garment: "dress", seed: spec.seed }));
    } else if (k === "petals") {
        for (let i = 0; i < 8; i++) {
            const p = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.18), makeMat(THREE, i % 2 === 0 ? "#F2D4DC" : "#F6EFE4", 0.7));
            const a = (i / 8) * Math.PI * 2;
            p.position.set(Math.cos(a) * 0.9, 0.8 + (i % 3) * 0.6, Math.sin(a) * 0.6);
            root.add(p);
            groupMembers.push({ petal: p, a, idx: i });
        }
    } else if (k === "dancers") {
        const p1 = makeBaseCivilian(THREE, materials, { coat: "#8C3D42", accent: "#E8DDD0", hat: "none", garment: "dress", seed: spec.seed });
        const p2 = makeBaseCivilian(THREE, materials, { coat: "#3E4A5C", accent: "#B8B0A0", hat: "flatcap", garment: "suit", seed: spec.seed + 1 });
        p1.rig.root.position.x = -0.58;
        p2.rig.root.position.x = 0.58;
        groupMembers.push(p1, p2);
    } else if (k === "band") {
        const colors = ["#2E425C", "#7C3030", "#384E3C"];
        for (let i = 0; i < 3; i++) {
            const m = makeBaseCivilian(THREE, materials, { coat: colors[i], accent: "#C8A848", hat: "cap", garment: "suit", seed: spec.seed + i });
            m.rig.root.position.set((i - 1) * 0.88, 0, i === 1 ? -0.35 : 0.25);
            const horn = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.55, 8), makeMat(THREE, "#C8A43C", 0.3, 0.8));
            horn.rotation.x = Math.PI / 2;
            horn.position.set(0, -0.05, -0.45);
            m.rig.rightArm.elbow.add(horn);
            groupMembers.push(m);
        }
    } else if (k === "funeral-group") {
        for (let i = 0; i < 3; i++) {
            const m = makeBaseCivilian(THREE, materials, { coat: "#24252A", accent: "#424448", hat: i === 1 ? "headscarf" : "fedora", garment: i === 1 ? "dress" : "coat", seed: spec.seed + i });
            m.rig.root.position.set((i - 1) * 0.86, 0, 0);
            groupMembers.push(m);
        }
    } else if (k === "children-ball") {
        const c1 = makeBaseCivilian(THREE, materials, { coat: "#4B6E8C", accent: "#E0D6C4", hat: "cap", garment: "shirt", age: "child", seed: spec.seed });
        const c2 = makeBaseCivilian(THREE, materials, { coat: "#9E5248", accent: "#EAE2D4", hat: "none", garment: "dress", age: "child", seed: spec.seed + 1 });
        c1.rig.root.position.x = -0.68;
        c2.rig.root.position.x = 0.68;
        const ball = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), makeMat(THREE, "#B8523A", 0.72));
        ball.position.set(0, 0.32, 0);
        root.add(ball);
        groupMembers.push(c1, c2, { ball });
    }

    for (const gm of groupMembers) {
        if (gm.rig) root.add(gm.rig.root);
    }

    return {
        root,
        applyPose: (_anim, frameIdx = 0, totalFrames = 4) => {
            const phase = (frameIdx / Math.max(1, totalFrames)) * Math.PI * 2;
            for (let i = 0; i < groupMembers.length; i++) {
                const gm = groupMembers[i];
                if (gm.petal) {
                    gm.petal.position.y = 1.9 - ((frameIdx + gm.idx) % totalFrames) * 0.42;
                    gm.petal.rotation.x = phase;
                } else if (gm.ball) {
                    gm.ball.position.x = Math.sin(phase) * 0.35;
                    gm.ball.position.y = 0.24 + Math.abs(Math.cos(phase)) * 0.45;
                } else {
                    const anim = k === "dancers" || k === "band" ? "cheer-wave"
                        : k === "children-ball" ? "run"
                        : k === "funeral-group" ? "walk"
                        : "stand-talk";
                    applyPersonAnim(gm, anim, (frameIdx + i) % totalFrames, totalFrames);
                }
            }
        }
    };
}
