/**
 * @jest-environment node
 */

import {
    OVERHEAR_RULES,
    inspectSpeaker,
    selectOverheardConversation
} from "../townOverhear.js";

describe("VO03 townOverhear", () => {
    const speakers = [
        { id: "sp-1", name: "Hanna", trade: "baker", x: 1, y: 0, partnerId: "sp-2", seed: 0 },
        { id: "sp-2", name: "Tomas", trade: "smith", x: 3, y: 0, seed: 1 }
    ];

    test("respects close zoom threshold, talk setting, and picks at most one conversation", () => {
        // Too zoomed out -> silent.
        expect(selectOverheardConversation({ zoom: 0.9, cameraX: 0, cameraY: 0, speakers })).toBeNull();
        // Setting 'off' -> silent.
        expect(selectOverheardConversation({ zoom: OVERHEAR_RULES.minZoom, talkSetting: "off", speakers })).toBeNull();
        // Setting 'seldom' respects longer cooldown.
        expect(selectOverheardConversation({ zoom: 1.6, talkSetting: "seldom", elapsedSinceLastSec: 10, speakers })).toBeNull();

        const conv = selectOverheardConversation({ zoom: 1.6, cameraX: 0, cameraY: 0, speakers, topNeed: "food" });
        expect(conv).not.toBeNull();
        expect(conv.speakerId).toBe("sp-1"); // nearest, one at a time
        expect(conv.caption.length).toBeGreaterThan(0);
    });

    test("falls silent near distrusted soldiers and calls out warmly to liked ones", () => {
        const soldiers = [{ id: "s1", x: 2, y: 0 }];
        const cold = selectOverheardConversation({ zoom: 1.6, speakers, soldiers, townTrust: 10 });
        expect(cold.silenced).toBe(true);
        expect(cold.caption).toBe("...");

        const warm = selectOverheardConversation({ zoom: 1.6, speakers, soldiers, townTrust: 80 });
        expect(warm.callout).toBe(true);
        expect(warm.volume).toBe(1.0);
    });

    test("event lines, click hint matching true town cause, Liaison Officer boost, and 60 FPS budget", () => {
        const wedding = selectOverheardConversation({ zoom: 1.6, speakers, townEvent: "wedding" });
        expect(wedding.caption).toMatch(/church|bride/i);

        const clicked = inspectSpeaker(speakers[0], { topNeed: "light" });
        expect(clicked).toMatchObject({ name: "Hanna", trade: "baker", trueCause: "light" });
        expect(clicked.onMindHint).toMatch(/lamp|power/i);

        // Liaison officer widens overhear range.
        const farSpeaker = [{ id: "far", name: "Farah", trade: "tailor", x: 11, y: 0 }];
        expect(selectOverheardConversation({ zoom: 1.6, cameraX: 0, cameraY: 0, speakers: farSpeaker, hasLiaisonOfficer: false })).toBeNull();
        expect(selectOverheardConversation({ zoom: 1.6, cameraX: 0, cameraY: 0, speakers: farSpeaker, hasLiaisonOfficer: true })).not.toBeNull();

        // Fast viewport check well under 60 FPS frame budget (16.6 ms).
        const crowd = Array.from({ length: 200 }, (_, i) => ({ id: `c-${i}`, x: i % 20, y: Math.trunc(i / 20) }));
        const t0 = performance.now();
        for (let f = 0; f < 60; f++) {
            selectOverheardConversation({ zoom: 1.6, cameraX: 10, cameraY: 5, speakers: crowd });
        }
        expect((performance.now() - t0) / 60).toBeLessThan(1.0);
    });
});
