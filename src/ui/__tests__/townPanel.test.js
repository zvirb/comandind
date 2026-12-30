/**
 * @jest-environment jsdom
 *
 * UI39 tests: Town panel (mayor, needs, build plan, requests, multi-town
 * markers, AlertFeed line, DS28 move/close/hide/pin, colour-blind safety,
 * and never pauses the match).
 */

import { TownPanel } from "../TownPanel.js";
import {
    buildTownPanelViewModel,
    buildTownRequestAlert,
    getTownRequestMarkers
} from "../townPanelModel.js";

function sampleTown(overrides = {}) {
    return {
        id: "t-ashford",
        name: "Ashford",
        size: "small-town",
        x: 42,
        y: 64,
        population: 58,
        food: 65,
        foodCapacity: 100,
        lit: true,
        power: 12,
        trust: { factionA: 42, factionB: 75 },
        mayorName: "Elena Novak",
        builderState: {
            currentBuild: "water-tower",
            nextBuild: "clinic",
            nextReason: "No clinic within reach"
        },
        requestState: {
            temper: "cautious",
            requests: [
                {
                    id: "req-1",
                    side: "factionA",
                    kind: "concrete_homes",
                    cause: "Six families have no roof after the storm",
                    amount: 20,
                    deadlineSec: 180,
                    status: "open"
                }
            ],
            pacts: []
        },
        ...overrides
    };
}

describe("UI39 TownPanel view-model and DOM", () => {
    beforeEach(() => {
        document.body.innerHTML = "";
    });

    test("covers supplied, hungry, dark, no-request, and lost states with colour-blind-safe symbols", () => {
        const vmOk = buildTownPanelViewModel(sampleTown(), { viewerSide: "factionA" });
        expect(vmOk.mayor.name).toBe("Elena Novak");
        expect(vmOk.mayor.temper).toBe("cautious");
        expect(vmOk.mayor.temperSymbol).toBe("◇");
        expect(vmOk.mayor.temperLabel).toBe("Cautious");
        expect(vmOk.mayor.portraitSvg).toContain("<svg");
        expect(vmOk.metrics.people.statusSymbol).toBe("✓");
        expect(vmOk.metrics.food.statusSymbol).toBe("✓");
        expect(vmOk.metrics.light.statusSymbol).toBe("✓");
        expect(vmOk.buildPlan).toEqual({
            current: "water-tower",
            next: "clinic",
            reason: "No clinic within reach"
        });
        expect(vmOk.openRequest.kind).toBe("concrete_homes");

        const vmBad = buildTownPanelViewModel(
            sampleTown({
                food: 0,
                lit: false,
                power: 0,
                population: 0,
                trust: { factionA: 10 },
                builderState: {},
                requestState: { temper: "proud", requests: [], pacts: [] }
            }),
            { viewerSide: "factionA" }
        );
        expect(vmBad.metrics.food.statusSymbol).toBe("×");
        expect(vmBad.metrics.light.statusSymbol).toBe("×");
        expect(vmBad.metrics.people.statusSymbol).toBe("×");
        expect(vmBad.metrics.trust.statusSymbol).toBe("×");
        expect(vmBad.openRequest).toBeNull();
        expect(vmBad.buildPlan.reason).toMatch(/food/i);
    });

    test("low-trust player requests are greyed out with explicit reason and ignore clicks", () => {
        const town = sampleTown({ trust: { factionA: 42 } }); // cautious adds +5 threshold
        const asked = [];
        const panel = new TownPanel({
            viewerSide: "factionA",
            onPlayerRequest: (_t, kind) => asked.push(kind)
        });
        panel.open(town, [town]);

        const buttons = Array.from(panel.root.querySelectorAll(".town-panel__ask-item button"));
        // clinic_access base 35 + 5 cautious = 40 <= 42 (enabled)
        const clinicBtn = buttons.find((b) => b.textContent.includes("Clinic access"));
        expect(clinicBtn.getAttribute("aria-disabled")).toBeNull();
        clinicBtn.click();
        expect(asked).toEqual(["clinic_access"]);

        // embargo_rival base 70 + 5 cautious = 75 > 42 (disabled with reason)
        const embargoBtn = buttons.find((b) => b.textContent.includes("Stop trading"));
        expect(embargoBtn.getAttribute("aria-disabled")).toBe("true");
        expect(embargoBtn.getAttribute("data-disabled-reason")).toMatch(/need 75, have 42/i);
        embargoBtn.click();
        expect(asked).toEqual(["clinic_access"]); // ignored
    });

    test("answers town requests via Accept and Refuse callbacks", () => {
        const town = sampleTown();
        const answers = [];
        const panel = new TownPanel({
            viewerSide: "factionA",
            onAccept: (t, r) => answers.push(["accept", t.id, r.id]),
            onRefuse: (t, r) => answers.push(["refuse", t.id, r.id])
        });
        panel.open(town, [town]);

        const acceptBtn = Array.from(panel.root.querySelectorAll("button")).find((b) => b.textContent === "Accept");
        const refuseBtn = Array.from(panel.root.querySelectorAll("button")).find((b) => b.textContent === "Refuse");
        acceptBtn.click();
        refuseBtn.click();
        expect(answers).toEqual([
            ["accept", "t-ashford", "req-1"],
            ["refuse", "t-ashford", "req-1"]
        ]);
    });

    test("multiple towns asking surface map alert signs, AlertFeed line, and switcher", () => {
        const t1 = sampleTown();
        const t2 = sampleTown({
            id: "t-millbrook",
            name: "Millbrook",
            x: 90,
            y: 22,
            mayorName: "Tariq Haddad",
            requestState: {
                temper: "warm",
                requests: [
                    { id: "req-2", side: "factionA", kind: "doctor", cause: "Fever near the docks", status: "open" }
                ],
                pacts: []
            }
        });
        const markers = getTownRequestMarkers([t1, t2], "factionA");
        expect(markers).toHaveLength(2);
        expect(markers[0].symbol).toBe("!");
        expect(markers[1].townId).toBe("t-millbrook");

        const alert = buildTownRequestAlert(t1, t1.requestState.requests[0]);
        expect(alert.title).toContain("Ashford");
        expect(alert.detail).toBe("Concrete for six homes");
        expect(alert.x).toBe(42);
        expect(alert.y).toBe(64);

        const panel = new TownPanel({ viewerSide: "factionA" });
        panel.open(t1, [t1, t2]);
        const switchBtns = panel.root.querySelectorAll(".town-panel__asking-btn");
        expect(switchBtns).toHaveLength(2);
        switchBtns[1].click();
        expect(panel.currentTown.id).toBe("t-millbrook");
        expect(panel.root.querySelector(".town-panel__title").textContent).toBe("Millbrook");
    });

    test("supports move, hide, show, pin, close, and never pauses the match", () => {
        const panel = new TownPanel({ viewerSide: "factionA" });
        expect(panel.pausesMatch).toBe(false);
        panel.open(sampleTown());
        expect(panel.root.hidden).toBe(false);

        panel.moveTo(220, 140);
        expect(panel.root.style.left).toBe("220px");
        expect(panel.root.style.top).toBe("140px");

        panel.setPinned(true);
        expect(panel.root.getAttribute("data-pinned")).toBe("true");

        panel.hide();
        expect(panel.root.hidden).toBe(true);
        panel.show();
        expect(panel.root.hidden).toBe(false);

        panel.close();
        expect(panel.root.hidden).toBe(true);
        expect(panel.visible).toBe(false);
    });
});
