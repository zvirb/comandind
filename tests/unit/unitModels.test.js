/** @jest-environment node */
/**
 * Unit tests for the Three.js HD PBR unit catalog, synchronous sheet slicer,
 * and all 48 registered unit sprites + 48 DS10 cameos + 48 HD model files.
 */
import fs from "fs";
import path from "path";
import { createCanvas } from "canvas";
import {
    CAMEO_SPEC,
    FACINGS,
    UNIT_ROLES,
    UNIT_SPECS,
    getSheetLayout,
    spriteJsonForCameo,
    spriteJsonForUnit
} from "../../scripts/art/unitCatalog.js";
import { createSheetDrawer } from "../../scripts/art/sliceSheet.js";

const ROOT = path.resolve(__dirname, "../..");

describe("unitCatalog & getSheetLayout (DS13 / Q49 / Q52)", () => {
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
        expect(slot).toEqual({
            col: layout.columns.findIndex((c) => c.animation === "idle" && c.frame === 0),
            row: 4
        });
        expect(layout.slotFor("missing", 0, 0)).toBeNull();
    });

    test("cameo config matches DS10 144x108 spec", () => {
        const cameo = spriteJsonForCameo();
        expect(cameo.size).toEqual([144, 108]);
        expect(CAMEO_SPEC.team).toBe(true);
    });
});

describe("sliceSheet synchronous HD sprite slicer", () => {
    test("draws non-empty base and team frames from pre-rendered sheets", () => {
        const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, "art/units/a-main-tank/sprite.json"), "utf8"));
        const draw = createSheetDrawer(path.join(ROOT, "art/units/a-main-tank"), cfg);
        const [w, h] = cfg.size;

        for (const layer of ["base", "team"]) {
            const canvas = createCanvas(w, h);
            const ctx = canvas.getContext("2d");
            draw(ctx, { layer, animation: "idle", facing: 4, frame: 0, width: w, height: h });
            const pixels = ctx.getImageData(0, 0, w, h).data;
            let opaque = 0;
            for (let i = 3; i < pixels.length; i += 4) {
                if (pixels[i] > 10) opaque++;
            }
            expect(opaque).toBeGreaterThan(20);
        }
    });
});

describe("All 3 factions HD PBR art (48 units + 48 cameos + 48 models)", () => {
    test.each(["a", "b", "c"])(
        "all 16 faction '%s' unit sheets, cameos, and Three.js models exist with 16 facings",
        (prefix) => {
            for (const role of UNIT_ROLES) {
                const id = `${prefix}-${role}`;
                const unitDir = path.join(ROOT, "art/units", id);
                const cameoDir = path.join(ROOT, "art/cameos", `cameo-${id}`);
                const modelFile = path.join(ROOT, "scripts/art/hd/models", `${id}.mjs`);

                expect(fs.existsSync(modelFile)).toBe(true);
                expect(fs.existsSync(path.join(unitDir, "draw.js"))).toBe(true);
                expect(fs.existsSync(path.join(unitDir, "sheet.png"))).toBe(true);
                expect(fs.existsSync(path.join(unitDir, "sheet.team.png"))).toBe(true);
                expect(fs.existsSync(path.join(cameoDir, "idle/0-0.png"))).toBe(true);
                expect(fs.existsSync(path.join(cameoDir, "idle/0-0.team.png"))).toBe(true);

                const uCfg = JSON.parse(fs.readFileSync(path.join(unitDir, "sprite.json"), "utf8"));
                const cCfg = JSON.parse(fs.readFileSync(path.join(cameoDir, "sprite.json"), "utf8"));
                expect(uCfg.facings).toBe(16);
                expect(uCfg.team).toBe(true);
                expect(uCfg.placeholder).toBeUndefined();
                expect(cCfg.size).toEqual([144, 108]);
                expect(cCfg.team).toBe(true);
            }
        }
    );

    test("art/buildings keeps the 60 buildings of the 2050 set", () => {
        // Markus, 26 Dec 2026: "dont remove any units or buildings already built"
        const shared = ["hq", "power", "power-adv", "refinery", "barracks", "factory", "radar", "repair", "tech", "turret", "aa-site", "wall",
            "airfield", "superweapon", "silo", "farm", "petrochem", "naval-yard", "pier"];
        const first = [...["a", "b", "c"].flatMap((prefix) => shared.map((role) => `${prefix}-${role}`)), "a-concrete-wall", "b-obelisk", "c-spore-tower"];
        expect(first).toHaveLength(60);
        expect(fs.readdirSync(path.join(ROOT, "art/buildings"))).toEqual(expect.arrayContaining(first));
    });

    test("art/units keeps the 48 units of the 2050 set, and only finished art", () => {
        const dirs = fs.readdirSync(path.join(ROOT, "art/units"), { withFileTypes: true })
            .filter((d) => d.isDirectory())
            .map((d) => d.name);
        // 1950s units (`a-1950-patrol-car`) and roles that came later may be added; these 48 may never go (Markus, 27 Dec 2026).
        const first = ["a", "b", "c"].flatMap((prefix) => UNIT_ROLES.map((role) => `${prefix}-${role}`));
        expect(first).toHaveLength(48);
        expect(dirs).toEqual(expect.arrayContaining(first));
        for (const name of dirs) {
            const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, "art/units", name, "sprite.json"), "utf8"));
            expect(cfg.placeholder).toBeUndefined();
        }
    });
});
