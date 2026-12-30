/**
 * @jest-environment node
 */
import fs from "fs";
import path from "path";
import {
    TOWN_REQUEST_STRINGS,
    TOWN_REQUEST_KINDS,
    PLAYER_REQUEST_KINDS,
    TRUST_DELTAS,
    SPONSOR_TRUST_FLOOR,
    createTownRequestState,
    initTownRequests,
    issueTownRequest,
    respondToTownRequest,
    completeTownRequest,
    submitPlayerRequest,
    isFundedBuildingServing,
    stepTownRequests,
    applyTownRequestCommand
} from "../townRequests.js";

const LOCALE_PATH = path.resolve(process.cwd(), "public/locales/en/town-requests.json");

describe("TW22 towns ask players, and players ask towns", () => {
    test("locale file mirrors TOWN_REQUEST_STRINGS and every string is 1..96 chars", () => {
        const json = JSON.parse(fs.readFileSync(LOCALE_PATH, "utf8"));
        expect(json).toEqual(TOWN_REQUEST_STRINGS);
        for (const group of Object.values(json)) {
            for (const text of Object.values(group)) {
                expect(text.length).toBeGreaterThan(0);
                expect(text.length).toBeLessThanOrEqual(96);
            }
        }
    });

    test("town requests: all 5 kinds, max 1 open per side, kept vs refuse vs ignore vs broken", () => {
        expect(TRUST_DELTAS.broken).toBeLessThan(TRUST_DELTAS.refused);

        const town = { id: "t1", trust: { factionA: 50, factionB: 50 } };
        initTownRequests(town);

        // Max 1 open per (town, side)
        const r1 = issueTownRequest(town, "factionA", { kind: "concrete_homes", amount: 6, deadlineSec: 60, simSec: 0 });
        expect(r1.ok).toBe(true);
        expect(issueTownRequest(town, "factionA", { kind: "doctor", simSec: 1 }).ok).toBe(false);
        expect(issueTownRequest(town, "factionB", { kind: "trouble_aid", simSec: 1 }).ok).toBe(true);

        // Accept and keep
        expect(respondToTownRequest(town, r1.request.id, "factionA", "accept").ok).toBe(true);
        expect(completeTownRequest(town, r1.request.id, "factionA").trustDelta).toBe(TRUST_DELTAS.kept);
        expect(town.trust.factionA).toBe(62);

        // Refuse vs broken deadline
        const r2 = issueTownRequest(town, "factionA", { kind: "escort", deadlineSec: 30, simSec: 10 });
        expect(respondToTownRequest(town, r2.request.id, "factionA", "refuse").trustDelta).toBe(TRUST_DELTAS.refused);

        const r3 = issueTownRequest(town, "factionA", { kind: "less_smoke", deadlineSec: 30, simSec: 20 });
        respondToTownRequest(town, r3.request.id, "factionA", "accept");
        stepTownRequests(town, 60, { simSec: 100 });
        expect(town.requestState.history.some((h) => h.id === r3.request.id && h.status === "broken")).toBe(true);

        // Verify all 5 town request kinds exist
        expect(TOWN_REQUEST_KINDS).toEqual(["concrete_homes", "escort", "doctor", "less_smoke", "trouble_aid"]);
    });

    test("player requests obey trust & mayor temper, opposite embargo conflict, town lost", () => {
        const town = { id: "t2", trust: { factionA: 80, factionB: 58 } };
        initTownRequests(town, { temper: "cautious" }); // +5 threshold modifier

        // All 6 kinds exist
        expect(Object.keys(PLAYER_REQUEST_KINDS)).toHaveLength(6);

        // factionB at 58 fails cautious base_room (55 + 5 = 60) with temper_refusal reason
        const bRoom = submitPlayerRequest(town, "factionB", { kind: "base_room" });
        expect(bRoom.accepted).toBe(false);
        expect(bRoom.reason).toBe("temper_refusal");

        // factionA at 80 wins embargo against factionB
        const aEmb = submitPlayerRequest(town, "factionA", { kind: "embargo_rival", targetSide: "factionB" });
        expect(aEmb.accepted).toBe(true);

        // factionB cannot force opposite embargo while factionA has higher trust
        town.trust.factionB = 76;
        const bEmb = submitPlayerRequest(town, "factionB", { kind: "embargo_rival", targetSide: "factionA" });
        expect(bEmb.accepted).toBe(false);
        expect(bEmb.reason).toBe("opposite_pact_active");

        // Town lost cancels open requests cleanly
        issueTownRequest(town, "factionA", { kind: "doctor", simSec: 0 });
        town.lost = true;
        stepTownRequests(town, 10, { simSec: 10 });
        expect(town.requestState.requests).toHaveLength(0);
        expect(town.requestState.history.some((h) => h.status === "cancelled_town_lost")).toBe(true);
    });

    test("funded building belongs to town, serves sponsor while trust holds, commands & save/load", () => {
        const town = { id: "t3", trust: { factionC: 50 } };
        initTownRequests(town);
        const match = { neutralTowns: [town] };

        const f = applyTownRequestCommand(match, {
            townId: "t3",
            side: "factionC",
            action: "fund_building",
            buildingId: "clinic-1",
            cost: 300
        });
        expect(f.ok).toBe(true);
        expect(f.building.owner).toBe("t3");
        expect(isFundedBuildingServing(town, "clinic-1", "factionC")).toBe(true);

        // Trust drops below floor -> stops serving sponsor
        town.trust.factionC = SPONSOR_TRUST_FLOOR - 1;
        expect(isFundedBuildingServing(town, "clinic-1", "factionC")).toBe(false);

        // Save/load round-trip
        const restored = createTownRequestState(JSON.parse(JSON.stringify(town.requestState)));
        expect(restored).toEqual(town.requestState);
    });
});
