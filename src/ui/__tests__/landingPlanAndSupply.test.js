/** @jest-environment jsdom */
import { COMMAND_TYPES } from "../../core/CommandSystem.js";
import { UNDER_FIRE_POLICIES } from "../../ecs/transport/WaveLandingSystem.js";
import { CRAFT_STATES, createSeaRoute } from "../../ecs/economy/SeaRouteSystem.js";
import {
    beachHighlightStyle,
    buildLandingCommandPayload,
    createLandingPlanState,
    moveUnitToWave,
    renderLandingPlanCard,
    setLandingBombardSeconds,
    setLandingUnderFirePolicy
} from "../landingPlanCard.js";
import {
    SeaSupplyAlertTracker,
    buildOverseasSupplyReadout,
    describeSeaRouteOverlay
} from "../seaSupplyHud.js";

describe("UI67 Landing plan and supplies at a glance", () => {
    test("manual wave edits, shelling slider and under-fire policy reach the WAVE_LANDING payload", () => {
        let state = createLandingPlanState({
            beach: { x: 1200, y: 480 },
            backupBeach: { x: 1200, y: 960 },
            homeShore: { x: 480, y: 480 },
            unitIds: [1, 2, 3],
            craftIds: [10],
            escortIds: [20]
        });
        state = moveUnitToWave(state, 2, 1);
        state = setLandingBombardSeconds(state, 45);
        state = setLandingUnderFirePolicy(state, UNDER_FIRE_POLICIES.SECOND_BEACH);

        const cmd = buildLandingCommandPayload(state);
        expect(cmd.type).toBe(COMMAND_TYPES.WAVE_LANDING);
        expect(cmd.payload.bombardSeconds).toBe(45);
        expect(cmd.payload.underFirePolicy).toBe(UNDER_FIRE_POLICIES.SECOND_BEACH);
        expect(cmd.payload.waves[0].unitIds).toEqual([1, 3]);
        expect(cmd.payload.waves[1].unitIds).toEqual([2]);

        // DOM card renders accessible controls and emits command on launch.
        let launched = null;
        const card = renderLandingPlanCard(state, { onConfirm: (c) => { launched = c; } });
        expect(card.getAttribute("role")).toBe("dialog");
        const buttons = [...card.querySelectorAll("button")];
        buttons.find((b) => b.textContent === "Launch landing").click();
        expect(launched.type).toBe(COMMAND_TYPES.WAVE_LANDING);
        expect(launched.payload.waves[1].unitIds).toEqual([2]);
    });

    test("minutesRemaining agrees with consumption and fires exactly one alert per shortage episode", () => {
        const tracker = new SeaSupplyAlertTracker();
        const rHealthy = buildOverseasSupplyReadout({
            dumpId: 5,
            name: "North Beach",
            x: 1000,
            y: 500,
            stocks: { diesel: 20 },
            usePerMinute: { diesel: 5 },
            nextCraft: { craftId: 10, etaSeconds: 45, cargo: { diesel: 24 } }
        });
        expect(rHealthy.minutesRemaining).toBe(4);
        expect(rHealthy.lowSupply).toBe(false);
        expect(tracker.check(rHealthy)).toBeNull();

        const rLow = buildOverseasSupplyReadout({
            dumpId: 5,
            name: "North Beach",
            x: 1000,
            y: 500,
            stocks: { diesel: 10 },
            usePerMinute: { diesel: 5 }
        });
        expect(rLow.minutesRemaining).toBe(2);
        expect(rLow.lowSupply).toBe(true);
        const firstAlert = tracker.check(rLow);
        expect(firstAlert).toMatchObject({ ruleId: "low-supply", jumpTo: { x: 1000, y: 500 }, dumpId: 5 });
        // Same shortage episode does NOT spam a second alert.
        expect(tracker.check(rLow)).toBeNull();

        // Resupply above 3 minutes resets episode; dipping low again warns once more.
        expect(tracker.check(rHealthy)).toBeNull();
        expect(tracker.check(rLow)).not.toBeNull();
    });

    test("sea-route overlay uses dotted line, craft marks, and non-colour-only broken indicators", () => {
        const route = createSeaRoute({
            fromId: 1,
            toId: 2,
            fromPos: { x: 100, y: 100 },
            toPos: { x: 900, y: 100 },
            craftIds: [10]
        });
        route.craftState[10].state = CRAFT_STATES.SAILING_TO;
        route.craftState[10].cargoTotal = 24;

        const intact = describeSeaRouteOverlay(route, new Map([[10, { x: 400, y: 100 }]]));
        expect(intact.lineStyle).toBe("dotted");
        expect(intact.broken).toBe(false);
        expect(intact.craftMarks).toHaveLength(1);
        expect(intact.craftMarks[0]).toMatchObject({ x: 400, y: 100, loaded: true, shape: "diamond" });

        route.waitingUnderFire = true;
        route.dangerZones.push({ x: 750, y: 100, radiusPx: 200 });
        const cut = describeSeaRouteOverlay(route);
        expect(cut.broken).toBe(true);
        expect(cut.lineStyle).toBe("broken-dotted");
        expect(cut.symbol).toBe("✕");
        expect(cut.reason).toBe("Beach under fire");
        expect(cut.cutPosition).toEqual({ x: 750, y: 100 });
    });

    test("explored beaches highlight by kind and width without relying on colour alone", () => {
        expect(beachHighlightStyle({ kind: "wide", widthTiles: 5, x: 100, y: 200 }, false)).toEqual({ visible: false });
        const wide = beachHighlightStyle({ kind: "wide", widthTiles: 5, x: 100, y: 200 }, true);
        const narrow = beachHighlightStyle({ kind: "narrow", widthTiles: 2, x: 200, y: 200 }, true);
        const hidden = beachHighlightStyle({ kind: "hidden", widthTiles: 1, x: 300, y: 200 }, true);
        expect(wide.borderStyle).toBe("solid");
        expect(narrow.borderStyle).toBe("dashed");
        expect(hidden.borderStyle).toBe("dotted");
        expect(new Set([wide.symbol, narrow.symbol, hidden.symbol]).size).toBe(3);
    });
});
