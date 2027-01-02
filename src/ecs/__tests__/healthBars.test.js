import { GROUP_PX, MIN_BAR, barBox, barZoom, brighter, hiddenInGroup, roomForBars } from "../healthBars.js";
import { SIZE_CLASSES, RING_ALPHA, RING_HALO_ALPHA, barAlpha } from "../../theme/art.js";
import { COLOR_VISION_PALETTES, SIGNAL_COLORS, STATUS_COLORS, contrast, toPixi } from "../../theme/colors.js";

const hpOf = ({ barWidth, barHeight, barOffset }) => ({ width: barWidth, height: barHeight, offsetY: -barOffset });
const hex = (color) => `#${color.toString(16).padStart(6, "0")}`;
/** `over` at this strength on `under`. */
const blend = (over, under, alpha) => {
    const [a, b] = [toPixi(over).color, toPixi(under).color];
    return hex([16, 8, 0].reduce((sum, shift) => sum | Math.round(((a >> shift) & 255) * alpha + ((b >> shift) & 255) * (1 - alpha)) << shift, 0));
};

describe("bars stay readable and slim (UI90)", () => {
    test("at 100% zoom and closer no bar is larger than on the design page", () => {
        for (const size of Object.values(SIZE_CLASSES)) {
            for (const scale of [1, 1.5, 2]) {
                const { width, height } = barBox(hpOf(size), barZoom(scale));
                expect([width, height]).toEqual([size.barWidth, size.barHeight]);
            }
        }
    });

    test.each([0.9, 0.75, 0.5, 0.33, 0.25])("at a zoom of %d a bar has at least 3 by 16 px on the screen, and its lower edge stays", (scale) => {
        const zoom = barZoom(scale);
        expect(zoom).toBeLessThanOrEqual(scale);
        for (const size of Object.values(SIZE_CLASSES)) {
            const hp = hpOf(size);
            const { width, height, y, edge } = barBox(hp, zoom);
            expect(width * scale).toBeGreaterThanOrEqual(MIN_BAR.width - 1e-6);
            expect(height * scale).toBeGreaterThanOrEqual(MIN_BAR.height - 1e-6);
            expect(edge * scale).toBeGreaterThanOrEqual(1 - 1e-6);
            expect(y + height).toBeCloseTo(hp.offsetY + hp.height);
        }
    });

    // As measured in pictures of matches
    const light = { sand: "#C9AE7C", snow: "#EEF2F5", "white smoke": "#D5D5D2", "a dry field": "#9A8D6C" };
    const dark = { grass: "#586144", "black smoke": "#2B2A29", night: "#0D1320" };
    const palettes = [STATUS_COLORS, ...Object.values(COLOR_VISION_PALETTES).map(({ status }) => status)];

    test.each(Object.entries({ ...light, ...dark }))("bars and rings have a contrast of 3:1 on %s", (name, ground) => {
        const edgeOn = (strength) => blend("#0B0D10", ground, RING_HALO_ALPHA * strength);
        for (const status of palettes) {
            for (const [token, fraction] of [["status-hp-high", 1], ["status-hp-high", 0.8], ["status-hp-mid", 0.5], ["status-hp-low", 0.1]]) {
                const strength = barAlpha(fraction);
                const filling = blend(hex(brighter(toPixi(status[token]).color)), ground, strength);
                expect(contrast(filling, edgeOn(strength))).toBeGreaterThanOrEqual(3); // always framed
                expect(contrast(filling, blend(status["status-hp-track"], ground, 0.9 * strength))).toBeGreaterThanOrEqual(3);
                if (name in light) expect(contrast(edgeOn(strength), ground)).toBeGreaterThanOrEqual(3);
            }
        }
        const ring = blend(SIGNAL_COLORS["signal-select"], ground, RING_ALPHA);
        expect(contrast(ring, edgeOn(1))).toBeGreaterThanOrEqual(3);
        expect(contrast(name in light ? edgeOn(1) : ring, ground)).toBeGreaterThanOrEqual(3);
    });

    test("of soldiers who stand close only the weakest shows a bar; the other side and who stands apart keep theirs", () => {
        const squad = Array.from({ length: 6 }, (_, i) => ({ id: i + 1, side: "a", x: 100 + (i % 3) * 14, y: 100 + Math.floor(i / 3) * 14, pct: 1 - i * 0.1 }));
        const enemy = { id: 7, side: "b", x: 110, y: 105, pct: 0.9 };
        const apart = { id: 8, side: "a", x: 100 + GROUP_PX * 3, y: 100, pct: 1 };
        const hidden = hiddenInGroup([...squad, enemy, apart]);
        expect([...hidden].sort()).toEqual([1, 2, 3, 4, 5]);
        // Equal soldiers always give the same one, whatever the order
        const even = squad.map((one) => ({ ...one, pct: 0.5 }));
        expect(hiddenInGroup(even)).toEqual(hiddenInGroup([...even].reverse()));
    });

    test("bars that would lie on each other make room, others stay", () => {
        const bars = [{ id: 1, x: 100, y: 50, width: 28, height: 3 }, { id: 2, x: 110, y: 51, width: 28, height: 3 }, { id: 3, x: 200, y: 50, width: 28, height: 3 }];
        const up = roomForBars(bars);
        expect([...up.keys()]).toEqual([1]);
        expect(50 - up.get(1) + 3).toBeLessThanOrEqual(51 - 2);
    });
});
