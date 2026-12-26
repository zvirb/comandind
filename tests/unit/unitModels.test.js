/**
 * Unit tests for the DS13 low-poly 3D-to-sprite engine, unit catalog,
 * and registered art folders.
 */
import fs from "fs";
import path from "path";
import {
    LIFT,
    SUN_DIR,
    boxFaces,
    computeLight,
    computeTeamShade,
    deathPose,
    faceNormal,
    projectPoint,
    rotateZ
} from "../../scripts/art/render3d.js";
import {
    CAMEO_SPEC,
    FACINGS,
    UNIT_ROLES,
    UNIT_SPECS,
    getSheetLayout,
    spriteJsonForCameo,
    spriteJsonForUnit
} from "../../scripts/art/unitCatalog.js";

const ROOT = path.resolve(__dirname, "../..");

describe("render3d pure math (DS13 / Q09 / Q52)", () => {
    test("SUN_DIR is a unit vector pointing from upper-left above", () => {
        const len = Math.hypot(SUN_DIR[0], SUN_DIR[1], SUN_DIR[2]);
        expect(len).toBeCloseTo(1, 5);
        expect(SUN_DIR[0]).toBeLessThan(0); // left
        expect(SUN_DIR[1]).toBeGreaterThan(0); // north
        expect(SUN_DIR[2]).toBeGreaterThan(0); // elevated
    });

    test("rotateZ moves North (+Y) clockwise to East (+X) at PI/2", () => {
        const [x, y, z] = rotateZ([0, 10, 3], Math.PI / 2);
        expect(x).toBeCloseTo(10, 4);
        expect(y).toBeCloseTo(0, 4);
        expect(z).toBeCloseTo(3, 4);
    });

    test("projectPoint applies 45° oblique lift", () => {
        const [sx, sy] = projectPoint([5, 10, 10], 2, 32, 40);
        expect(sx).toBeCloseTo(42, 4);
        expect(sy).toBeCloseTo(40 - 40 * LIFT, 4);
    });

    test("upper-left face is brighter than lower-right face", () => {
        const lit = computeLight(SUN_DIR, "#808080");
        const opp = computeLight([-SUN_DIR[0], -SUN_DIR[1], -SUN_DIR[2]], "#808080");
        expect(lit[0]).toBeGreaterThan(opp[0] + 40);
        expect(computeTeamShade(SUN_DIR)).toBeGreaterThan(computeTeamShade([1, -1, 0]));
    });

    test("boxFaces returns 6 valid outward faces and normal helper works", () => {
        const faces = boxFaces(0, 0, 0, 10, 10, 10, "#6f755d", { teamTop: true });
        expect(faces).toHaveLength(6);
        expect(faces.filter((f) => f.team)).toHaveLength(1);
        const topNormal = faceNormal(faces[0].verts);
        expect(topNormal[2]).toBeGreaterThan(0.9);
    });

    test("deathPose progresses smoothly from flash to charred collapse", () => {
        const start = deathPose(0, 4);
        const end = deathPose(3, 4);
        expect(start.showFlash).toBe(true);
        expect(end.showFlash).toBe(false);
        expect(end.charAmount).toBeGreaterThan(start.charAmount);
        expect(end.tilt).toBeGreaterThan(start.tilt);
    });
});

describe("unitCatalog (DS13 / Q49 / Q52)", () => {
    test("defines all 16 unit roles with 16 facings and team masks", () => {
        expect(UNIT_ROLES).toHaveLength(16);
        for (const role of UNIT_ROLES) {
            const spec = UNIT_SPECS[role];
            expect(spec).toBeDefined();
            const cfg = spriteJsonForUnit(role);
            expect(cfg.facings).toBe(FACINGS);
            expect(cfg.team).toBe(true);
            expect(cfg.animations.idle).toBeDefined();
            expect(cfg.animations.move).toBeDefined();
            expect(cfg.animations.fire).toBeDefined();
            expect(cfg.animations.death).toBeDefined();
        }
        expect(spriteJsonForUnit("rifle").animations.prone).toBeDefined();
        expect(spriteJsonForUnit("builder").animations.deploy.frames).toBe(4);
        expect(spriteJsonForUnit("harvester").animations.harvest.frames).toBe(3);
    });

    test("getSheetLayout maps every (animation, frame, facing) deterministically", () => {
        const cfg = spriteJsonForUnit("main-tank");
        const layout = getSheetLayout(cfg);
        expect(layout.rows).toBe(16);
        expect(layout.cols).toBe(8);
        const slot = layout.slotFor("idle", 0, 4);
        expect(slot).toEqual({ col: layout.columns.findIndex((c) => c.animation === "idle" && c.frame === 0), row: 4 });
        expect(layout.slotFor("missing", 0, 0)).toBeNull();
    });

    test("cameo config matches DS10 144×108 spec", () => {
        const cameo = spriteJsonForCameo();
        expect(cameo.size).toEqual([144, 108]);
        expect(CAMEO_SPEC.team).toBe(true);
    });
});

describe("All 3 factions registered art (GA/GB/GC-U01..U16)", () => {
    test.each(["a", "b", "c"])("all 16 faction '%s' unit sprites and cameos exist with 16 facings and no placeholder flag", (prefix) => {
        for (const role of UNIT_ROLES) {
            const unitDir = path.join(ROOT, "art/units", `${prefix}-${role}`);
            const cameoDir = path.join(ROOT, "art/cameos", `cameo-${prefix}-${role}`);
            expect(fs.existsSync(path.join(unitDir, "draw.js"))).toBe(true);
            const hasCameo = fs.existsSync(path.join(cameoDir, "draw.js")) ||
                (fs.existsSync(path.join(cameoDir, "idle/0-0.png")) &&
                    fs.existsSync(path.join(cameoDir, "idle/0-0.team.png")));
            expect(hasCameo).toBe(true);
            const uCfg = JSON.parse(fs.readFileSync(path.join(unitDir, "sprite.json"), "utf8"));
            const cCfg = JSON.parse(fs.readFileSync(path.join(cameoDir, "sprite.json"), "utf8"));
            expect(uCfg.facings).toBe(16);
            expect(uCfg.team).toBe(true);
            expect(uCfg.placeholder).toBeUndefined();
            expect(cCfg.size).toEqual([144, 108]);
            expect(cCfg.team).toBe(true);
        }
    });

    test("art/units contains exactly 48 unit models and zero placeholder sprites", () => {
        const dirs = fs.readdirSync(path.join(ROOT, "art/units"), { withFileTypes: true })
            .filter((d) => d.isDirectory())
            .map((d) => d.name);
        expect(dirs).toHaveLength(48);
        for (const name of dirs) {
            const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, "art/units", name, "sprite.json"), "utf8"));
            expect(cfg.placeholder).toBeUndefined();
        }
    });
});
