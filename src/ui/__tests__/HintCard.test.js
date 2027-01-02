import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { HintCard, HINT_OPEN_MS, placeHintCard } from "../HintCard.js";
import { AlertFeed } from "../AlertFeed.js";
import { acrossWaterHintFacts, acrossWaterHintsFor, createAcrossWaterHintTracker, homeLand } from "../../game/acrossTheWaterMode.js";
import { TERRAIN, TileMap } from "../../map/TileMap.js";

const memory = () => {
    const values = new Map();
    return { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
};
const HINTS = acrossWaterHintsFor("islands", { island: { x: 1, y: 1, holds: ["crystals"] } });
const make = (options = {}) => {
    const tracker = createAcrossWaterHintTracker({ hints: HINTS, storage: memory() });
    return { tracker, card: new HintCard({ hints: HINTS, tracker, ...options }) };
};
const find = (selector) => document.querySelector(selector);
const press = (label) => [...document.querySelectorAll("#hint-card button")].find((b) => b.textContent.includes(label) || b.getAttribute("aria-label") === label).click();

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
    jest.useRealTimers();
    document.body.replaceChildren();
});

describe("the hint card (UI91)", () => {
    test.each([["computer", 1280, 720], ["tablet", 1024, 768], ["phone", 390, 844], ["phone on its side", 844, 390]])("covers neither panels nor the place it speaks of on a %s", (_, vw, vh) => {
        const size = { width: 300, height: 150 };
        const blocked = [{ x: 0, y: vh - 110, width: vw * 0.3, height: 110 }, { x: vw - 130, y: 44, width: 130, height: 130 }];
        for (const place of [{ x: 200, y: vh - 200 }, { x: vw - 100, y: vh - 80 }, { x: vw / 2, y: vh / 2 }, null]) {
            const at = placeHintCard(size, { vw, vh }, blocked, place);
            expect(at.x).toBeGreaterThanOrEqual(0);
            expect(at.x + size.width).toBeLessThanOrEqual(vw);
            expect(at.y + size.height).toBeLessThanOrEqual(vh);
            if (place) expect(place.x > at.x && place.x < at.x + size.width && place.y > at.y && place.y < at.y + size.height).toBe(false);
        }
    });

    test("stays where it is until something else needs the room", () => {
        const size = { width: 300, height: 150 };
        const view = { vw: 1280, vh: 720 };
        const first = placeHintCard(size, view, []);
        expect(placeHintCard(size, view, [{ x: 900, y: 60, width: 200, height: 200 }], null, first)).toEqual(first);
        expect(placeHintCard(size, view, [{ ...first, width: 320, height: 200 }], null, first)).not.toEqual(first);
    });

    test("names the thing, shows it, and goes on to the next hint", () => {
        const onShowPlace = jest.fn();
        const { card, tracker } = make({ onShowPlace, getPlace: () => ({ x: 10, y: 10 }) });
        card.showNext();
        expect(find("#hint-card").textContent).toContain("Island in the middle");
        press("Show the island");
        expect(onShowPlace).toHaveBeenCalledWith(HINTS[0]);
        press("Next hint");
        expect(find("#hint-card").textContent).toContain("First landing");
        expect(tracker.getState().seen).toEqual(["middle-islands"]);
    });

    test("goes after 20 seconds, but not while the pointer rests on it", () => {
        const { card } = make();
        card.showNext();
        find("#hint-card").dispatchEvent(new Event("pointerenter"));
        jest.advanceTimersByTime(HINT_OPEN_MS * 2);
        expect(card.isOpen()).toBe(true);
        find("#hint-card").dispatchEvent(new Event("pointerleave"));
        jest.advanceTimersByTime(HINT_OPEN_MS);
        expect(card.isOpen()).toBe(false);
    });

    test("goes when its step is done, and the next one comes", () => {
        const { card, tracker } = make();
        card.showNext();
        card.stepDone("middle-islands");
        expect(card.hint.id).toBe("first-landing");
        card.finish();
        card.stepDone("middle-islands"); // told again with every look at the match
        expect(card.isOpen()).toBe(false);
        expect(tracker.getNextHint().id).toBe("sea-supply");
    });

    test("can be found again in the list of alerts, also when hints are switched off", () => {
        const { card, tracker } = make();
        const feed = new AlertFeed();
        feed.setHintButton(() => card.reopen());
        card.showNext();
        find("#hint-card [role=switch], #hint-card input[type=checkbox]").click();
        expect(tracker.isDisabled()).toBe(true);
        card.finish();
        card.showNext();
        expect(card.isOpen()).toBe(false);
        feed.render([{ id: 1, kind: "base", title: "Base under attack", severity: "critical", count: 1 }]);
        find(".alert-feed__hints").click();
        expect(card.hint.id).toBe("middle-islands");
        feed.destroy();
    });

    test("speaks only of what lies across the water, and of the nearest", () => {
        const map = new TileMap({ width: 20, height: 8, tileSize: 48, defaultTerrain: TERRAIN.GROUND });
        for (let y = 0; y < 8; y++) map.setTerrain(6, y, TERRAIN.WATER);
        const start = { x: 1, y: 1 };
        const home = homeLand(map, start);
        expect([home[1 * 20 + 5], home[1 * 20 + 7]]).toEqual([1, 0]);
        const mapData = {
            terrain: Array.from({ length: 8 }, () => new Array(20).fill(0)),
            middleIslands: [{ x: 8, y: 3, radius: 1 }, { x: 12, y: 3, radius: 1 }, { x: 17, y: 3, radius: 1 }],
            resources: [[{ x: 2, y: 2 }, { x: 12, y: 3 }]],
            dieselSeeps: [{ x: 3, y: 3 }, { x: 17, y: 3 }]
        };
        const facts = acrossWaterHintFacts(mapData, start, home);
        expect(facts).toEqual({ island: { x: 12, y: 3, holds: ["crystals"] }, bridge: null, narrows: null });
        expect(acrossWaterHintsFor("great-river", facts)).toEqual([]);
        expect(acrossWaterHintsFor("two-shores", facts, { hasCraft: false }).map(({ id }) => id)).toEqual(["strait-islands"]);
    });
});

test("no box over the map has colours or a typeface written into it (UI91)", () => {
    const root = path.join(process.cwd(), "src");
    const files = ["ui", "scenes", "net", "christmas"].flatMap((folder) => readdirSync(path.join(root, folder), { recursive: true })
        .map((name) => path.join(root, folder, String(name))))
        .filter((name) => name.endsWith(".js") && !name.includes("__tests__"));
    const found = [];
    for (const file of files) {
        const code = readFileSync(file, "utf8");
        // All that is set as a style of its own: up to the end of the statement, or of the attribute
        for (const [written] of code.matchAll(/\.style\.cssText\s*=[^;]*?(?:\[[\s\S]*?\]\.join\([^)]*\)|`[\s\S]*?`|"[^"\n]*")|\.style\.(?:background|color|border\w*|fontFamily|font)\s*=\s*["'`][^"'`\n]*["'`]|\bstyle:\s*"[^"\n]*"/g)) {
            const own = written.replace(/var\([^)]*\)/g, "");
            if (/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|font-family\s*:\s*[a-z"'\\]/i.test(own)) found.push(`${path.relative(root, file)}: ${written.slice(0, 80)}`);
        }
    }
    expect(found).toEqual([]);
});
