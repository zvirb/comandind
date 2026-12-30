/**
 * @jest-environment jsdom
 */
import fs from "fs";
import path from "path";
import { cameo, cameoState } from "../kit/cameo.js";
import {
    SHORTAGE_STRINGS,
    WARNING_EDGE_HEX,
    PANEL_BG_HEX,
    contrastRatio,
    summarizeMissingIcons,
    formatShortageTooltip,
    countStoppedByTab,
    getWorldShortageMarker,
    createShortageTracker
} from "../kit/shortageHighlight.js";

const LOCALE_PATH = path.resolve(process.cwd(), "public/locales/en/shortage-highlight.json");

describe("UI56 shortage build highlight", () => {
    test("locale file matches SHORTAGE_STRINGS and warning edge contrast >= 3:1", () => {
        const json = JSON.parse(fs.readFileSync(LOCALE_PATH, "utf8"));
        expect(json).toEqual(SHORTAGE_STRINGS);
        expect(contrastRatio(WARNING_EDGE_HEX, PANEL_BG_HEX)).toBeGreaterThanOrEqual(3);
    });

    test("handles 1, 3, and 5 missing materials, power stop, on-hold, queued, and not-affordable", () => {
        const m1 = [{ id: "steel", have: 1, need: 4, missing: 3 }];
        const m3 = [
            { id: "steel", have: 1, need: 4, missing: 3 },
            { id: "concrete", have: 0, need: 2, missing: 2 },
            { id: "copper", have: 0, need: 1, missing: 1 }
        ];
        const m5 = [
            ...m3,
            { id: "diesel", have: 0, need: 3, missing: 3 },
            { id: "food", have: 0, need: 2, missing: 2 }
        ];

        expect(summarizeMissingIcons(m1).overflow).toBe(0);
        expect(summarizeMissingIcons(m3).overflow).toBe(0);
        expect(summarizeMissingIcons(m5).icons).toHaveLength(3);
        expect(summarizeMissingIcons(m5).moreText).toBe("+2");

        // Started & stopped by 1 material -> stopped-shortage with big icon & 1 / 4
        const t1 = cameo({
            name: "Main Tank",
            cost: { steel: 4 },
            progress: 0.4,
            stoppedByShortage: true,
            missingMaterials: m1,
            inbound: { steel: { amount: 12, etaSec: 40 } }
        });
        expect(t1.classList.contains("is-stopped-shortage")).toBe(true);
        expect(t1.querySelectorAll(".ui-cameo__shortage-icon")).toHaveLength(1);
        expect(t1.querySelector(".ui-cameo__shortage-ratio").textContent).toBe("1 / 4");
        expect(t1.title).toContain("Steel: 3 missing, 12 on the way, 40 s");

        // 5 missing materials -> 3 icons + "+2"
        const t5 = cameo({
            name: "Heavy Plant",
            cost: { steel: 4 },
            progress: 0.25,
            stoppedByShortage: true,
            missingMaterials: m5
        });
        expect(t5.querySelectorAll(".ui-cameo__shortage-icon")).toHaveLength(3);
        expect(t5.querySelector(".ui-cameo__shortage-more").textContent).toBe("+2");

        // Stopped by power -> bolt + label
        const tp = cameo({
            name: "Radar",
            cost: { steel: 4 },
            progress: 0.5,
            stoppedByPower: true
        });
        expect(tp.classList.contains("is-stopped-power")).toBe(true);
        expect(tp.querySelector(".ui-cameo__shortage-overlay").textContent).toContain("Stopped: no power");

        // On hold -> stays quiet, NOT stopped-shortage
        expect(cameoState({ progress: 0.5, held: true, stoppedByShortage: true })).toBe("held");
        // Queued / in line -> plain
        expect(cameoState({ progress: null, queue: 2, credits: 1000, cost: 100 })).toBe("available");
        // Not affordable (not begun) -> poor only, NO strong stopped highlight!
        const tPoor = cameo({
            name: "Artillery",
            cost: { steel: 8 },
            stock: { steel: 1 },
            progress: null,
            missingMaterials: m1
        });
        expect(tPoor.classList.contains("is-poor")).toBe(true);
        expect(tPoor.classList.contains("is-stopped-shortage")).toBe(false);
        expect(tPoor.querySelector(".ui-cameo__shortage-overlay")).toBeNull();
    });

    test("tab badges, world marker zoom/radar hiding, tooltip, reduced motion, no-flicker & SR once", () => {
        expect(countStoppedByTab([
            { tab: "vehicles", stoppedByShortage: true },
            { tab: "vehicles", stoppedByPower: true },
            { tab: "buildings", stoppedByShortage: false }
        ])).toEqual({ vehicles: 2 });

        const b = { missingMaterials: [{ id: "steel", have: 1, need: 4, missing: 3 }], inbound: { steel: { amount: 12, etaSec: 40 } } };
        expect(getWorldShortageMarker(b, { zoom: 1, isRadar: false }).iconIds).toEqual(["steel"]);
        expect(getWorldShortageMarker(b, { zoom: 0.3, isRadar: false })).toBeNull();
        expect(getWorldShortageMarker(b, { zoom: 1, isRadar: true })).toBeNull();

        expect(formatShortageTooltip(b.missingMaterials, b.inbound)).toBe("Steel: 3 missing, 12 on the way, 40 s");

        const tRm = cameo({ name: "APC", cost: { steel: 4 }, progress: 0.3, stoppedByShortage: true, missingMaterials: b.missingMaterials, reducedMotion: true, recovered: true });
        expect(tRm.classList.contains("is-reduced-motion")).toBe(true);
        expect(tRm.classList.contains("is-recovered")).toBe(true);

        const tracker = createShortageTracker({ debounceMs: 2000 });
        const r0 = tracker.update("tank-1", { stopped: true, buildName: "Main Tank", detail: "Steel: 3 missing" }, 1000);
        expect(r0.active).toBe(true);
        expect(r0.announceText).toContain("Main Tank stopped: Steel: 3 missing");

        // Second frame while stopped -> never repeats SR announcement
        const r1 = tracker.update("tank-1", { stopped: true, buildName: "Main Tank", detail: "Steel: 3 missing" }, 1200);
        expect(r1.announceText).toBeNull();

        // Brief recovery within 2s -> stays active (no flicker!)
        const r2 = tracker.update("tank-1", { stopped: false }, 2500);
        expect(r2.active).toBe(true);
        expect(r2.recovered).toBe(false);

        // Cleared past 2s -> exits stopped state with single recovery flash
        const r3 = tracker.update("tank-1", { stopped: false }, 3500);
        expect(r3.active).toBe(false);
        expect(r3.recovered).toBe(true);
    });
});
