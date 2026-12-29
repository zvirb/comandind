import {
    BUILD_TABS, CURSORS, EXPLOSIONS, FACTION_SKINS, FONT_FILES, ICONS, PIXI_COLORS, RESOURCE_COLORS,
    SHARED_COLORS, SIGNAL_COLORS, STATUS_COLORS, TEAM_COLORS, UI_SCALES, WEAPON_EFFECTS, applyTheme, buildingFrame, buildingMotion, contrast,
    cornerTile, cursorCss, damageState, duration, formatClock, formatCount, formatQueue, healthToken, hudLayout,
    installTheme, pixiTextStyle, themeCss, toPixi
} from "../index.js";
import fs from "fs";
import path from "path";
import units from "../../../public/assets/data/units.json";
import buildings from "../../../public/assets/data/buildings.json";

const skins = Object.entries(FACTION_SKINS);

describe("colours", () => {
    test("every faction skin fills the same slots", () => {
        const slots = Object.keys(FACTION_SKINS.factionA);
        for (const [, skin] of skins) expect(Object.keys(skin)).toEqual(slots);
    });

    test.each(skins)("%s text meets the DS22 contrast floors", (_, skin) => {
        for (const surface of ["hud-surface", "hud-surface-elevated", "hud-surface-sunken", "hud-tab-active-bg"]) {
            expect(contrast(skin["hud-ink-primary"], skin[surface])).toBeGreaterThanOrEqual(7);
            expect(contrast(skin["hud-ink-secondary"], skin[surface])).toBeGreaterThanOrEqual(4.5);
        }
        expect(contrast(SHARED_COLORS["color-void"], skin["hud-accent"])).toBeGreaterThanOrEqual(4.5);
        expect(contrast(skin["hud-accent"], skin["hud-surface"])).toBeGreaterThanOrEqual(3);
    });

    test.each(skins)("%s status colours stand out on the panels", (_, skin) => {
        for (const css of Object.entries(STATUS_COLORS).filter(([name]) => name !== "status-hp-track").map(([, c]) => c)) {
            expect(contrast(css, skin["hud-surface"])).toBeGreaterThanOrEqual(3);
        }
    });

    test("eight different teams, each with its own shape", () => {
        expect(TEAM_COLORS).toHaveLength(8);
        expect(new Set(TEAM_COLORS.map((t) => t.base)).size).toBe(8);
        expect(new Set(TEAM_COLORS.map((t) => t.shape)).size).toBe(8);
    });

    test("toPixi reads hex and rgba and rejects anything else", () => {
        expect(toPixi("#2ECC71")).toEqual({ color: 0x2ecc71, alpha: 1 });
        expect(toPixi("rgba(46, 204, 113, 0.38)")).toEqual({ color: 0x2ecc71, alpha: 0.38 });
        expect(() => toPixi("green")).toThrow("Not a theme colour");
        expect(PIXI_COLORS["signal-move"].color).toBe(toPixi(SIGNAL_COLORS["signal-move"]).color);
    });
});

describe("numbers", () => {
    test("counts", () => {
        expect(formatCount(4250)).toBe("4,250");
        expect(formatCount(12800, { compact: true })).toBe("12.8k");
        expect(formatCount(1250000, { compact: true })).toBe("1.2M");
        expect(formatCount(-0.4)).toBe("0");
        expect(formatCount(NaN)).toBe("0");
    });

    test("clock and queue", () => {
        expect([formatClock(522), formatClock(3725), formatClock(-1)]).toEqual(["08:42", "1:02:05", "00:00"]);
        expect([0, 1, 3, 100].map(formatQueue)).toEqual(["", "", "×3", "×99+"]);
    });
});

describe("HUD layout", () => {
    const sizes = [[1280, 720], [1920, 1080], [2560, 1080], [3440, 1440]];
    const cases = sizes.flatMap(([w, h]) => UI_SCALES.map((s) => [w, h, s]));

    // The fullest build tab must fit without scrolling (DS22: nothing clipped at 1280x720 and 125%).
    const inTab = (list, ...classes) => Object.values(list).filter((u) => classes.includes(u.class) && u.buildMenu !== false && u.movementClass !== "naval").length;
    const fullestTab = Math.max(
        inTab(units, "vehicle"),
        Object.keys(buildings).filter((id) => id !== "_note" && buildings[id].buildMenu !== false && !["turret", "aa-site", "wall", "superweapon"].includes(id)).length
    );

    test.each(cases)("%i x %i at %f fits on screen without overlaps", (width, height, scale) => {
        const l = hudLayout(width, height, scale);
        const inside = (r, o) => r.x >= o.x && r.y >= o.y && r.x + r.width <= o.x + o.width && r.y + r.height <= o.y + o.height;
        const apart = (a, b) => a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y;
        const stack = [l.minimap, l.tools, l.tabs, l.grid];
        for (const r of stack) expect(inside(r, l.sidebar)).toBe(true);
        stack.slice(1).forEach((r, i) => expect(apart(stack[i], r)).toBe(true));
        for (const r of [l.selection, l.alerts, l.banner]) expect(inside(r, l.world)).toBe(true);
        expect(apart(l.selection, l.alerts)).toBe(true);
        expect(apart(l.banner, l.alerts)).toBe(true);
        expect(apart(l.world, l.sidebar)).toBe(true);
        expect(l.cameo.rows * l.cameo.columns).toBeGreaterThanOrEqual(fullestTab);
        expect(l.tabs.width / BUILD_TABS.length).toBeGreaterThanOrEqual(28);
    });
});

describe("motion", () => {
    test("reduced motion makes every interface change instant", () => {
        expect(duration("base")).toBe(180);
        expect(duration("base", true)).toBe(0);
        expect(() => duration("bogus")).toThrow("Unknown duration");
    });

    test("bigger buildings rise slower, selling is quicker, game speed scales both", () => {
        expect(buildingMotion(1, 1).raise).toBeLessThan(buildingMotion(2, 3).raise);
        const hq = buildingMotion(3, 3);
        expect(hq.sell).toBeLessThan(hq.raise);
        expect(buildingMotion(3, 3, 1.5).raise).toBe(Math.round(hq.raise / 1.5));
    });
});

describe("art numbers", () => {
    test("the anchor is the middle of the footprint", () => {
        expect(buildingFrame(3, 3)).toEqual({ size: [160, 256], anchor: [0.5, 0.6875] });
        for (const b of Object.values(buildings).filter((x) => x.width)) {
            const { size, anchor } = buildingFrame(b.width, b.height);
            expect(size[1] * (1 - anchor[1])).toBeCloseTo((b.height * 48) / 2 + 8, 0);
        }
    });

    test("damage and health steps share their limits", () => {
        expect([1, 0.61, 0.6, 0.25, 0].map(damageState)).toEqual(["intact", "intact", "damaged", "critical", "destroyed"]);
        expect([0.61, 0.6, 0.25].map(healthToken)).toEqual(["status-hp-high", "status-hp-mid", "status-hp-low"]);
    });

    test("corner tiles give 16 different indexes", () => {
        const all = Array.from({ length: 16 }, (_, i) => cornerTile(i & 1, i & 2, i & 4, i & 8));
        expect(all).toEqual(Array.from({ length: 16 }, (_, i) => i));
    });

    test("explosions grow in size and time, and clear in about two seconds", () => {
        const list = Object.values(EXPLOSIONS);
        list.slice(1).forEach((e, i) => {
            expect(e.radius).toBeGreaterThan(list[i].radius);
            expect(e.clear).toBeGreaterThan(list[i].clear);
        });
        for (const e of list) expect(e.clear).toBeLessThanOrEqual(2200);
        for (const { impact } of Object.values(WEAPON_EFFECTS)) {
            expect([...Object.keys(EXPLOSIONS), "spark", "burst", "arc"]).toContain(impact);
        }
    });
});

describe("page output", () => {
    test("the stylesheet holds every faction, and its fonts are in the repo", () => {
        const css = themeCss();
        for (const [id] of skins) expect(css).toContain(`[data-faction="${id}"]`);
        expect(css).toContain("--hud-accent: #E89D24;");
        expect(css).not.toMatch(/undefined|NaN/);
        for (const [, , file] of FONT_FILES) {
            expect(fs.existsSync(path.resolve("public/assets/fonts", file))).toBe(true);
        }
    });

    test("the theme installs once and switches skin, scale and motion", () => {
        installTheme(document);
        installTheme(document);
        expect(document.querySelectorAll("#theme-tokens")).toHaveLength(1);
        const root = document.createElement("div");
        applyTheme({ faction: "factionC", scale: 1.25, reducedMotion: true }, root);
        expect([root.dataset.faction, root.style.fontSize, root.dataset.motion]).toEqual(["factionC", "20px", "reduced"]);
        expect(() => applyTheme({ faction: "factionZ" }, root)).toThrow("Unknown faction skin");
        expect(() => applyTheme({ scale: 3 }, root)).toThrow("UI scale");
    });

    test("cursors are valid SVG with a hotspot and a browser fallback", () => {
        for (const [id, spec] of Object.entries(CURSORS)) {
            expect(cursorCss(id)).toMatch(/^url\("data:image\/svg\+xml,[^"]+"\) \d+ \d+, [a-z-]+$/);
            spec.hotspot.forEach((v) => expect(v >= 0 && v < 32).toBe(true));
        }
        expect(() => cursorCss("bogus")).toThrow("Unknown cursor");
    });

    test("icons use currentColor only and include all DS27 resource icons", () => {
        for (const svg of Object.values(ICONS)) expect(svg).not.toMatch(/#[0-9a-f]{3,6}/i);
        const expectedRes = [
            "food", "concrete", "steel", "diesel", "copper", "crystal",
            "plastics", "helium", "dirty-energy", "clean-energy", "smog"
        ];
        for (const id of expectedRes) {
            expect(ICONS[`res-${id}`]).toContain("viewBox=\"0 0 24 24\"");
            expect(RESOURCE_COLORS[id]).toMatch(/^#[0-9a-fA-F]{6}$/);
        }
        expect(RESOURCE_COLORS.plastics).toBe("#C084FC");
        expect(RESOURCE_COLORS.helium).toBe("#67E8F9");
    });

    test("canvas text carries a halo over terrain", () => {
        expect(pixiTextStyle("font-micro")).toMatchObject({ fontSize: 11, stroke: { width: 2 } });
        expect(pixiTextStyle("font-micro", { halo: false })).not.toHaveProperty("stroke");
    });
});
