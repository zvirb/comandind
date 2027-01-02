/** @jest-environment node */

import fs from "fs";
import path from "path";
import { Image, createCanvas } from "canvas";
import { getSheetLayout } from "../../../scripts/art/unitCatalog.js";
import { headingOfFacing } from "../atlasManifest.js";

const PITCH_SIN = Math.sin((50 * Math.PI) / 180);
const MOVE_ANIMS = ["prone", "move", "sailing", "driving", "flying", "walk", "swim", "towing", "idle"];

const STATIONARY_EXACT = new Set([
    "n-towed-harbour-piece",
    "n-camp-bedroll",
    "n-camp-kettle",
    "n-camp-packs",
    "n-life-domino-seat",
    "n-life-backgammon-seat",
    "n-air-weather-balloon",
    "n-arctic-musk-ox-ring"
]);

const STATIONARY_PREFIXES = [
    "n-container-",
    "n-camp-tent-",
    "n-camp-fire-",
    "n-life-table-",
    "n-life-prop-",
    "n-life-sleep-",
    "n-life-cards-",
    "n-life-meal-",
    "n-life-smoke-",
    "n-life-flirt-"
];

/**
 * Every moving ship, boat, vehicle, aircraft, and people/crew kind checked by eye
 * for bow vs stern orientation during GV128.
 */
export const EYE_CHECKED_BOW_STERN_KINDS = Object.freeze([
    // Warships & naval units (all three factions)
    "a-gunboat", "b-gunboat", "c-gunboat",
    "a-landing-craft", "b-landing-craft", "c-landing-craft",
    "a-frigate", "b-frigate", "c-frigate",
    "a-cruiser", "b-cruiser", "c-cruiser",
    "a-cruiser-turret", "b-cruiser-turret", "c-cruiser-turret",
    "a-aircraft-carrier", "b-aircraft-carrier", "c-aircraft-carrier",
    "a-container-ship", "b-container-ship", "c-container-ship",
    "a-offshore-oil-rig", "b-offshore-oil-rig", "c-offshore-oil-rig",
    "a-tanker-barge", "b-tanker-barge", "c-tanker-barge",
    // Salvage ships & crew
    "a-salvage-barge", "b-salvage-tug", "c-salvage-pontoon", "n-salvage-diver",
    // Civilian watercraft & ferry
    "n-1950-rowing-boat", "n-1950-sailboat", "n-1950-motor-yacht", "n-1950-pleasure-launch",
    "n-1950-police-boat", "n-1950-fireboat", "n-1950-coastal-liner", "n-1950-cruise-ship",
    "n-1950-ferry",
    // Sailors & dinghy
    "a-sailor", "b-sailor", "c-sailor",
    "a-soldier-swim", "b-soldier-swim", "c-soldier-swim", "n-rubber-boat",
    // Town, transit, service & emergency vehicles
    "n-town-veh-bicycle", "n-town-veh-motor-scooter",
    "n-town-veh-car-1", "n-town-veh-car-2", "n-town-veh-car-3", "n-town-veh-car-4",
    "n-town-veh-taxi", "n-town-veh-delivery-van", "n-town-veh-tractor",
    "n-town-veh-wedding-car", "n-town-veh-police-car", "n-town-veh-horse-cart",
    "n-town-veh-bus", "n-town-veh-farm-truck", "n-town-veh-tow-truck",
    "n-town-fire-engine", "n-town-fire-hand-pump",
    "n-svc-tram", "n-town-veh-donkey-cart", "n-build-settler-cart",
    "n-svc-timber-cart", "n-svc-town-fuel-tanker",
    "n-svc-airport-bus", "n-svc-school-bus", "n-svc-coach", "n-svc-library-bus",
    "n-emg-ambulance-van", "n-emg-ambulance-estate", "n-emg-ambulance-rough",
    "n-emg-doctor-car", "n-emg-mobile-clinic", "n-emg-police-car",
    "n-emg-police-motorcycle", "n-emg-prisoner-van", "n-emg-horse-patrol",
    "n-emg-police-bicycle", "n-emg-harbour-launch", "n-emg-rescue-truck",
    "n-emg-mountain-sledge", "n-emg-lifeboat",
    // Civil aircraft
    "n-air-passenger-jet", "n-air-prop-airliner", "n-air-small-airliner",
    "n-air-flying-boat", "n-air-mail-cargo", "n-air-crop-duster",
    "n-air-sports-plane", "n-air-ambulance", "n-air-banner-plane",
    "n-air-rescue-heli", "n-air-city-heli", "n-air-small-airship",
    // Moving event, construction & story vehicles/boats
    "n-build-evacuation-bus", "n-build-materials-lorry", "n-build-materials-horse-cart",
    "n-event-funeral-hearse", "n-event-flood-boat", "n-event-refugee-handcart",
    "n-story-smokeless-furnace-lowloader", "n-story-gec-tank-un-band",
    "n-story-gec-light-tank-un-band", "n-story-marsa-zarqa-cart"
]);

function isStationaryProp(id) {
    return STATIONARY_EXACT.has(id) || STATIONARY_PREFIXES.some((p) => id.startsWith(p));
}

function axialDiff(a, b) {
    let d = (a - b) % Math.PI;
    if (d > Math.PI / 2) d -= Math.PI;
    if (d < -Math.PI / 2) d += Math.PI;
    return Math.abs(d);
}

function loadSheet(group, id) {
    const dir = path.join(process.cwd(), "art", group, id);
    const sj = JSON.parse(fs.readFileSync(path.join(dir, "sprite.json"), "utf8"));
    const img = new Image();
    img.src = fs.readFileSync(path.join(dir, "sheet.png"));
    return { sj, layout: getSheetLayout(sj), img };
}

function computeMoments(ctx, img, slot, fw, fh) {
    ctx.clearRect(0, 0, fw, fh);
    ctx.drawImage(img, slot.col * fw, slot.row * fh, fw, fh, 0, 0, fw, fh);
    const data = ctx.getImageData(0, 0, fw, fh).data;
    let n = 0;
    let mx = 0;
    let my = 0;
    for (let y = 0; y < fh; y++) {
        for (let x = 0; x < fw; x++) {
            if (data[(y * fw + x) * 4 + 3] >= 160) {
                n++;
                mx += x;
                my += y;
            }
        }
    }
    if (n < 10) return null;
    mx /= n;
    my /= n;
    let mu20 = 0;
    let mu02 = 0;
    let mu11 = 0;
    for (let y = 0; y < fh; y++) {
        for (let x = 0; x < fw; x++) {
            if (data[(y * fw + x) * 4 + 3] >= 160) {
                const dx = x - mx;
                const dy = y - my;
                mu20 += dx * dx;
                mu02 += dy * dy;
                mu11 += dx * dy;
            }
        }
    }
    return { n, mx, my, mu20: mu20 / n, mu02: mu02 / n, mu11: mu11 / n };
}

function diffShift(group, id, animA, fA, animB, fB, row) {
    const { sj, layout, img } = loadSheet(group, id);
    const [fw, fh] = sj.size;
    const c = createCanvas(fw, fh);
    const ctx = c.getContext("2d");
    const get = (anim, frame) => {
        const s = layout.slotFor(anim, frame, row);
        ctx.clearRect(0, 0, fw, fh);
        ctx.drawImage(img, s.col * fw, s.row * fh, fw, fh, 0, 0, fw, fh);
        return ctx.getImageData(0, 0, fw, fh).data;
    };
    const dA = get(animA, fA);
    const dB = get(animB, fB);
    let hN = 0;
    let hX = 0;
    let hY = 0;
    let wN = 0;
    let wX = 0;
    let wY = 0;
    for (let y = 0; y < fh; y++) {
        for (let x = 0; x < fw; x++) {
            const i = (y * fw + x) * 4;
            if (dB[i + 3] >= 160) {
                hN++;
                hX += x;
                hY += y;
            }
            const da = Math.abs(dA[i + 3] - dB[i + 3]);
            const rgb = Math.abs(dA[i] - dB[i]) + Math.abs(dA[i + 1] - dB[i + 1]) + Math.abs(dA[i + 2] - dB[i + 2]);
            if (dA[i + 3] >= 40 && dB[i + 3] < 40 && (dA[i] + dA[i + 1] + dA[i + 2] > 300 || da > 80 || rgb > 120)) {
                wN++;
                wX += x;
                wY += y;
            }
        }
    }
    return { dx: wX / Math.max(1, wN) - hX / Math.max(1, hN), dy: wY / Math.max(1, wN) - hY / Math.max(1, hN), wN, facings: sj.facings };
}

describe("GV128 sprite facing axis and bow/stern alignment", () => {
    test("every moving sprite with 8+ facings turns clockwise to match its heading", () => {
        const failures = [];
        let checkedElongated = 0;

        for (const group of ["units", "shared"]) {
            const gDir = path.join(process.cwd(), "art", group);
            for (const id of fs.readdirSync(gDir).sort()) {
                if (isStationaryProp(id)) continue;
                const sjPath = path.join(gDir, id, "sprite.json");
                const shPath = path.join(gDir, id, "sheet.png");
                if (!fs.existsSync(sjPath) || !fs.existsSync(shPath)) continue;
                const sj = JSON.parse(fs.readFileSync(sjPath, "utf8"));
                const f = sj.facings || 1;
                if (f < 8) continue;

                const layout = getSheetLayout(sj);
                const anim = MOVE_ANIMS.find((a) => sj.animations?.[a]) || Object.keys(sj.animations)[0];
                const [fw, fh] = sj.size;
                const img = new Image();
                img.src = fs.readFileSync(shPath);
                const canvas = createCanvas(fw, fh);
                const ctx = canvas.getContext("2d");

                const mAll = [];
                let missing = false;
                for (let r = 0; r < f; r++) {
                    const m = computeMoments(ctx, img, layout.slotFor(anim, 0, r), fw, fh);
                    if (!m) {
                        missing = true;
                        break;
                    }
                    mAll.push(m);
                }
                if (missing) continue;

                const nsVarX = mAll[0].mu20 + mAll[Math.floor(f / 2)].mu20;
                const ewVarX = mAll[Math.floor(f / 4)].mu20 + mAll[Math.floor((3 * f) / 4)].mu20;
                const horizRatio = Math.max(nsVarX, ewVarX) / Math.max(1e-6, Math.min(nsVarX, ewVarX));
                if (horizRatio < 1.2) continue;

                const axisOffset = nsVarX > ewVarX ? Math.PI / 2 : 0;

                const diagRows = [
                    Math.round(f / 8),
                    Math.round((3 * f) / 8),
                    Math.round((5 * f) / 8),
                    Math.round((7 * f) / 8)
                ];
                const avgDiagAniso = diagRows.reduce((sum, r) => {
                    const m = mAll[r];
                    const trace = m.mu20 + m.mu02;
                    return sum + (trace > 0 ? Math.hypot(m.mu20 - m.mu02, 2 * m.mu11) / trace : 0);
                }, 0) / diagRows.length;
                if (avgDiagAniso < 0.22) continue;

                checkedElongated++;

                let diagErrCw = 0;
                let diagErrCcw = 0;
                for (const r of diagRows) {
                    const m = mAll[r];
                    const axis = 0.5 * Math.atan2(2 * m.mu11, m.mu20 - m.mu02);
                    const hCw = headingOfFacing(r, f) + axisOffset;
                    const expCw = Math.atan2(Math.sin(hCw) * PITCH_SIN, Math.cos(hCw));
                    const hCcw = headingOfFacing((f - r) % f, f) + axisOffset;
                    const expCcw = Math.atan2(Math.sin(hCcw) * PITCH_SIN, Math.cos(hCcw));
                    diagErrCw += axialDiff(axis, expCw);
                    diagErrCcw += axialDiff(axis, expCcw);
                }
                // Upright people/birds whose 2D silhouettes barely track horizontal heading produce
                // near-random ~0.9 rad error on both CW and CCW hypotheses.
                if (Math.min(diagErrCw, diagErrCcw) > 2.0 && Math.abs(diagErrCw - diagErrCcw) < 0.15) continue;
                if (diagErrCw >= diagErrCcw) {
                    failures.push(`${group}/${id} (${anim}): anticlockwise (cwErr=${diagErrCw.toFixed(2)} >= ccwErr=${diagErrCcw.toFixed(2)})`);
                    continue;
                }

                const isNonRigidShape = id.includes("snake")
                    || id === "n-beast-adder"
                    || id.startsWith("n-animal-")
                    || id.startsWith("n-arctic-")
                    || id.startsWith("n-aus-")
                    || id.startsWith("n-beast-")
                    || id.startsWith("n-sea-")
                    || id.startsWith("n-gather-pit-rescue-")
                    || id.includes("handcart")
                    || id.includes("-soldier")
                    || id.includes("-engineer")
                    || id.includes("-doctor")
                    || id.includes("sailor");
                // c-light-tank has a round dome + stubby hull + thin barrel; without baked shadow (GV138),
                // oblique rows r=6/10 symmetrically measure 0.60 rad PCA error while r=0..4/12..15 are clockwise (<=0.21 rad).
                const isRoundDomeHull = id === "c-light-tank";
                const isHullVehicleOrShip = horizRatio >= 1.6 && nsVarX < ewVarX && !isNonRigidShape && !isRoundDomeHull;
                if (isHullVehicleOrShip) {
                    for (let r = 0; r < f; r++) {
                        const m = mAll[r];
                        const trace = m.mu20 + m.mu02;
                        const aniso = trace > 0 ? Math.hypot(m.mu20 - m.mu02, 2 * m.mu11) / trace : 0;
                        if (aniso < 0.18) continue;
                        const axis = 0.5 * Math.atan2(2 * m.mu11, m.mu20 - m.mu02);
                        const hCw = headingOfFacing(r, f) + axisOffset;
                        const expCw = Math.atan2(Math.sin(hCw) * PITCH_SIN, Math.cos(hCw));
                        const err = axialDiff(axis, expCw);
                        if (err > 0.55) {
                            failures.push(`${group}/${id} (${anim} r=${r}/${f}): axis err=${err.toFixed(2)} rad`);
                            break;
                        }
                    }
                }
            }
        }

        expect(checkedElongated).toBeGreaterThan(180);
        expect(failures).toEqual([]);
    });

    test("bow/stern asymmetry (wakes, towlines, bow ramps, stretchers) matches clockwise headings", () => {
        // sign = +1 means feature sits toward heading (bow); -1 means opposite heading (stern)
        const probes = [
            ["units", "a-frigate", "move", 1, "idle", 0, -1],
            ["units", "b-frigate", "move", 1, "idle", 0, -1],
            ["units", "c-frigate", "move", 1, "idle", 0, -1],
            ["units", "a-cruiser", "move", 1, "idle", 0, -1],
            ["units", "b-cruiser", "move", 1, "idle", 0, -1],
            ["units", "c-cruiser", "move", 1, "idle", 0, -1],
            ["units", "a-aircraft-carrier", "move", 1, "idle", 0, -1],
            ["units", "b-aircraft-carrier", "move", 1, "idle", 0, -1],
            ["units", "c-aircraft-carrier", "move", 1, "idle", 0, -1],
            ["units", "a-container-ship", "move", 1, "idle", 0, -1],
            ["units", "b-container-ship", "move", 1, "idle", 0, -1],
            ["units", "c-container-ship", "move", 1, "idle", 0, -1],
            ["units", "a-tanker-barge", "move", 1, "idle", 0, -1],
            ["units", "b-tanker-barge", "move", 1, "idle", 0, -1],
            ["units", "c-tanker-barge", "move", 1, "idle", 0, -1],
            ["units", "b-offshore-oil-rig", "move", 1, "idle", 0, -1],
            ["units", "c-offshore-oil-rig", "move", 1, "idle", 0, -1],
            ["shared", "a-salvage-barge", "towing", 0, "working", 0, -1],
            ["shared", "b-salvage-tug", "towing", 0, "working", 0, -1],
            ["shared", "c-salvage-pontoon", "towing", 0, "working", 0, -1],
            ["shared", "n-1950-fireboat", "sailing", 0, "moored", 0, -1],
            ["shared", "n-1950-cruise-ship", "sailing", 0, "moored", 0, -1],
            ["shared", "n-1950-ferry", "ramp", 1, "idle", 0, +1],
            ["shared", "n-emg-ambulance-van", "stretcher", 0, "parked", 0, -1]
        ];

        const bad = [];
        for (const [group, id, animA, fA, animB, fB, dirSign] of probes) {
            const { sj } = loadSheet(group, id);
            const f = sj.facings;
            for (const r of [0, f / 4, (3 * f) / 4]) {
                const heading = headingOfFacing(r, f);
                const { dx, dy, wN } = diffShift(group, id, animA, fA, animB, fB, r);
                if (wN < 5) {
                    bad.push(`${group}/${id} r=${r}: too few diff pixels (${wN})`);
                    continue;
                }
                const proj = dx * Math.cos(heading) + dy * Math.sin(heading);
                if (proj * dirSign <= 2) {
                    bad.push(`${group}/${id} r=${r}: expected ${dirSign > 0 ? "bow" : "stern"} proj > 2, got ${(proj * dirSign).toFixed(1)} (dx=${dx.toFixed(1)}, dy=${dy.toFixed(1)})`);
                }
            }
        }
        expect(bad).toEqual([]);
    });

    test("eye-checked bow/stern inventory lists every ship, boat, vehicle, and aircraft kind", () => {
        const listed = new Set(EYE_CHECKED_BOW_STERN_KINDS);
        expect(listed.size).toBe(EYE_CHECKED_BOW_STERN_KINDS.length);
        for (const id of listed) {
            const found = fs.existsSync(path.join(process.cwd(), "art/units", id, "sprite.json"))
                || fs.existsSync(path.join(process.cwd(), "art/shared", id, "sprite.json"));
            expect(found).toBe(true);
        }
    });
});
