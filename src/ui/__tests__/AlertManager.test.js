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
        expect(visible[0].count).toBe(50);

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

describe("AlertFeed DOM (UI05)", () => {
    afterEach(() => document.body.replaceChildren());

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
