/**
 * UI05 tests: alert throttling, spatial coalescing, priority suppression,
 * optional AU05 voice fallback, and clickable AlertFeed DOM.
 */

import { AlertFeed } from "../AlertFeed.js";
import { ALERT_KINDS, AlertManager, playAlertAudio } from "../alertModel.js";

describe("AlertManager throttling & coalescing (UI05)", () => {
    test("coalesces 50 rapid hits on the same base into 1 alert with 1 sound", () => {
        let now = 0;
        const mgr = new AlertManager({ now: () => now });
        let sounds = 0;
        let firstId = null;

        for (let i = 0; i < 50; i++) {
            now = i * 200; // 10 seconds total (< 15 s cooldown)
            const res = mgr.push({ kind: "base-under-attack", x: 500 + (i % 4) * 10, y: 500 });
            if (i === 0) {
                expect(res.emitted).toBe(true);
                expect(res.ping).toBe(true);
                firstId = res.alert.id;
            } else {
                expect(res.emitted).toBe(false);
                expect(res.coalesced).toBe(true);
                expect(res.playSound).toBe(false);
                expect(res.alert.id).toBe(firstId);
            }
            if (res.playSound) sounds += 1;
        }

        expect(sounds).toBe(1);
        const visible = mgr.getVisible();
        expect(visible).toHaveLength(1);
        expect(visible[0].count).toBe(1); // hits are not counted (UI95)

        // Separate sector (> 480 px) fires a new alert immediately
        const far = mgr.push({ kind: "base-under-attack", x: 2000, y: 2000, now: 5000 });
        expect(far.emitted).toBe(true);
        expect(far.alert.id).not.toBe(firstId);

        // After cooldown expires, same location fires again
        const later = mgr.push({ kind: "base-under-attack", x: 500, y: 500, now: 30000 });
        expect(later.emitted).toBe(true);
    });

    test("harvester loss emits critical P0 alert and unit loss coalesces rapid casualties", () => {
        let now = 1000;
        const mgr = new AlertManager({ now: () => now });

        const harv = mgr.push({ kind: "harvester-lost", detail: "Ore Truck", x: 320, y: 480 });
        expect(harv.emitted).toBe(true);
        expect(harv.alert.priority).toBe(0);
        expect(harv.alert.severity).toBe("critical");
        expect(harv.ping).toBe(true);
        expect(harv.playSound).toBe(true);

        const u1 = mgr.push({ kind: "unit-lost", detail: "Scout", x: 800, y: 800, now: 1200 });
        const u2 = mgr.push({ kind: "unit-lost", detail: "Tank", x: 820, y: 810, now: 1500 });
        expect(u1.emitted).toBe(true);
        expect(u2.coalesced).toBe(true);
        expect(u2.alert.count).toBe(2);
    });

    test("suppresses P2 info sounds while under attack but keeps the toast visible", () => {
        let now = 0;
        const mgr = new AlertManager({ now: () => now });

        mgr.push({ kind: "base-under-attack", x: 100, y: 100, now: 1000 });
        const ready = mgr.push({ kind: "building-complete", title: "Barracks ready", now: 2000 });
        expect(ready.emitted).toBe(true);
        expect(ready.playSound).toBe(false);

        const afterQuiet = mgr.push({ kind: "unit-ready", detail: "Rifleman", now: 12000 });
        expect(afterQuiet.emitted).toBe(true);
        expect(afterQuiet.playSound).toBe(true);
    });

    test("caps visible alerts to 4, evicting lowest-priority oldest alerts first", () => {
        const mgr = new AlertManager({ now: () => 0, maxVisible: 4 });
        mgr.push({ kind: "base-under-attack", x: 100, y: 100, now: 100 });
        mgr.push({ kind: "building-complete", title: "A", now: 200 });
        mgr.push({ kind: "unit-ready", title: "B", now: 300 });
        mgr.push({ kind: "upgrade-complete", title: "C", now: 400 });
        mgr.push({ kind: "harvester-lost", x: 2000, y: 2000, now: 500 });

        const visible = mgr.getVisible(500);
        expect(visible).toHaveLength(4);
        expect(visible.some((a) => a.kind === "base-under-attack")).toBe(true);
        expect(visible.some((a) => a.kind === "harvester-lost")).toBe(true);
        expect(ALERT_KINDS).toContain("low-power");
    });

    test("playAlertAudio uses optional AU05 voice when present and falls back to tone", () => {
        const toneAudio = { play: jest.fn(() => true), alarm: jest.fn(() => true), hasSound: () => false };
        playAlertAudio(toneAudio, {
            playSound: true,
            soundId: "ui-alarm",
            voiceId: "announcer-harvester-lost",
            alert: { priority: 0 }
        });
        expect(toneAudio.alarm).toHaveBeenCalledWith("ui-alarm");
        expect(toneAudio.play).not.toHaveBeenCalled();

        const voiceAudio = { play: jest.fn(() => true), alarm: jest.fn(() => true), hasSound: (id) => id === "announcer-harvester-lost" };
        playAlertAudio(voiceAudio, {
            playSound: true,
            soundId: "ui-alarm",
            voiceId: "announcer-harvester-lost",
            alert: { priority: 0 }
        });
        expect(voiceAudio.play).toHaveBeenCalledWith("announcer-harvester-lost");
        expect(voiceAudio.alarm).not.toHaveBeenCalled();
    });
});

describe("Alerts count units and places, not hits (UI95)", () => {
    const hit = (mgr, unitId, x, now, kind = "harvester-under-attack") => mgr.push({ kind, unitId, x, y: 500, now });

    test("100 hits on one truck give one alert without a number, and one sound", () => {
        const mgr = new AlertManager({ now: () => 0 });
        let sounds = 0;
        // 100 hits over 100 seconds, while the truck flees across the map
        for (let i = 0; i < 100; i++) if (hit(mgr, 7, 500 + i * 100, i * 1000).playSound) sounds += 1;
        const visible = mgr.getVisible(99_000);
        expect(visible).toHaveLength(1);
        expect(visible[0]).toMatchObject({ count: 1, title: "Harvester under attack", x: 10_400, isSmall: true });
        expect(sounds).toBe(1);
        expect(mgr.getVisible(99_000 + 9000)).toHaveLength(0);
    });

    test("three trucks in two places give two alerts, the one with two says so, and presses go round the places", () => {
        const mgr = new AlertManager({ now: () => 0 });
        for (let i = 0; i < 20; i++) {
            hit(mgr, 1, 500, i * 100);
            hit(mgr, 2, 560, i * 100);
            hit(mgr, 3, 5000, i * 100);
        }
        const visible = mgr.getVisible(2000);
        expect(visible.map(({ title, count }) => [title, count])).toEqual([["Harvester under attack", 1], ["2 harvesters under attack", 2]]);
        const [far, near] = visible;
        expect(mgr.nextPlace(near.id, 2000).x).toBe(560);
        expect(mgr.nextPlace(near.id, 2000).x).toBe(far.x);
        expect(mgr.nextPlace(near.id, 2000).x).toBe(560);
    });

    test("an alert shrinks after 4 seconds, a loss later, and one more unit opens it again", () => {
        const mgr = new AlertManager({ now: () => 0 });
        hit(mgr, 1, 500, 0);
        hit(mgr, 1, 500, 3900);
        mgr.push({ kind: "building-lost", x: 9000, y: 500, now: 0 });
        const small = (now) => Object.fromEntries(mgr.getVisible(now).map((a) => [a.kind, a.isSmall]));
        expect(small(3999)).toEqual({ "harvester-under-attack": false, "building-lost": false });
        expect(small(4000)).toEqual({ "harvester-under-attack": true, "building-lost": false });
        hit(mgr, 2, 520, 5000);
        expect(small(5000)["harvester-under-attack"]).toBe(false);
    });

    test("closing one closes all of its kind, and the same fight stays quiet until it is over", () => {
        const mgr = new AlertManager({ now: () => 0 });
        hit(mgr, 1, 500, 0);
        hit(mgr, 2, 5000, 0);
        hit(mgr, 9, 500, 0, "base-under-attack");
        const first = mgr.getVisible(0).find(({ kind }) => kind === "harvester-under-attack");
        expect(mgr.dismiss(first.id)).toBe(true);
        expect(mgr.getVisible(0).map(({ kind }) => kind)).toEqual(["base-under-attack"]);
        for (let now = 1000; now <= 40_000; now += 1000) expect(hit(mgr, 1, 500, now).playSound).toBe(false);
        expect(mgr.getVisible(40_000)).toHaveLength(0);
        expect(hit(mgr, 1, 500, 60_000).emitted).toBe(true);
    });

    test("a shortage that was closed stays closed until it is over", () => {
        const mgr = new AlertManager({ now: () => 0 });
        const low = () => mgr.upsertShortage({ key: "diesel", title: "Low diesel", now: 0 });
        mgr.dismiss(low().id);
        low();
        expect(mgr.getVisible(0)).toHaveLength(0);
        mgr.removeByKey("diesel");
        low();
        expect(mgr.getVisible(0)).toHaveLength(1);
    });
});

describe("a shortage that the top bar marks shows its box once (UI95)", () => {
    const setup = () => {
        let now = 0;
        const mgr = new AlertManager({ now: () => now });
        const short = (resource = "diesel") => mgr.upsertShortage({ key: `base:${resource}`, resource, hasMark: true, title: `Low on ${resource}` });
        return { mgr, short, at: (ms) => { now = ms; }, titles: () => mgr.getVisible().map((a) => a.title) };
    };

    test("the box goes after a while, the mark stays, and a press brings the box back", () => {
        const { mgr, short, at, titles } = setup();
        for (let t = 0; t <= 20000; t += 1000) { at(t); short(); }
        expect(titles()).toEqual([]);
        expect([...mgr.shortResources()]).toEqual(["diesel"]);
        expect(mgr.showShortage("diesel")).toBe(true);
        expect(titles()).toEqual(["Low on diesel"]);
        expect(mgr.showShortage("steel")).toBe(false);
        at(40000);
        short();
        expect(titles()).toEqual([]);
        mgr.removeByKey("base:diesel");
        expect([...mgr.shortResources()]).toEqual([]);
    });

    test("one that is over for a moment only doesn't come up again, a new one later does", () => {
        const { mgr, short, at, titles } = setup();
        short();
        mgr.removeByKey("base:diesel");
        at(60000);
        short();
        expect(titles()).toEqual([]);
        mgr.removeByKey("base:diesel");
        at(600000);
        short();
        expect(titles()).toEqual(["Low on diesel"]);
    });

    test("five at once: no box comes back step after step", () => {
        const { short, at, titles } = setup();
        const all = ["food", "steel", "copper", "diesel", "concrete"];
        all.forEach(short);
        const first = titles();
        expect(first).toHaveLength(4);
        for (let t = 1; t < 5; t++) { at(t * 1000); all.forEach(short); }
        expect(titles()).toEqual(first);
    });

    test("a closed one comes back with a press too", () => {
        const { mgr, short, titles } = setup();
        mgr.dismiss(short().id);
        expect(titles()).toEqual([]);
        mgr.showShortage("diesel");
        expect(titles()).toEqual(["Low on diesel"]);
    });
});

describe("AlertFeed DOM (UI05)", () => {
    afterEach(() => document.body.replaceChildren());

    test("the alerts start below a top bar that reaches over them", () => {
        const feed = new AlertFeed({});
        feed.keepBelow({ x: 52, y: 4, width: 760, height: 46 });
        expect(feed.root.style.getPropertyValue("--alert-feed-bar")).toBe("54px");
        feed.keepBelow({ x: 400, y: 4, width: 760, height: 46 });
        expect(feed.root.style.getPropertyValue("--alert-feed-bar")).toBe("44px");
    });

    test("renders clickable alert toasts with count badge, jump callback, and dismiss button", () => {
        const onJump = jest.fn();
        const onDismiss = jest.fn();
        const feed = new AlertFeed({ onJump, onDismiss });

        feed.render([
            { id: 7, kind: "harvester-lost", title: "Harvester lost!", detail: "Ore Truck", severity: "critical", x: 320, y: 480, count: 3 }
        ]);

        expect(document.querySelector(".alert-toast__title").textContent).toBe("Harvester lost!");
        expect(document.querySelector(".alert-toast__count").textContent).toBe("×3");

        document.querySelector(".alert-toast__main").click();
        expect(onJump).toHaveBeenCalledWith({ x: 320, y: 480 }, expect.objectContaining({ id: 7 }));

        document.querySelector(".alert-toast__close").click();
        expect(onDismiss).toHaveBeenCalledWith(7);

        feed.destroy();
        expect(document.getElementById("alert-feed")).toBeNull();
    });
});
