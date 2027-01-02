/** Gate tests for M94: the torn ground of a seam. */
import { cracksFrom } from "../crystalClusters.js";
import { renderSeamGround } from "../seamGround.js";

const T = 48;
const tiles = new Set(["3,4", "4,4", "5,3", "6,3", "7,4", "8,4", "8,5"]);
const isCrystal = (x, y) => tiles.has(`${x},${y}`);
const seams = [...tiles].flatMap((key) => {
    const [x, y] = key.split(",").map(Number);
    return cracksFrom(x, y, isCrystal, 7).map((points) => ({ points, isRich: false }));
});
const paint = (x0, y0, width, height, options) => renderSeamGround({ rect: { x0, y0, width, height }, tileSize: T, seams, ...options });
const at = ({ pixels, width }, x, y) => [...pixels.slice((y * width + x) * 4, (y * width + x) * 4 + 4)];

test("two parts of the map painted one by one fit like one picture", () => {
    const whole = paint(0, 0, 12, 8);
    const right = paint(6, 0, 6, 8);
    let worst = 0;
    for (let y = 0; y < 8 * T; y++) {
        for (let x = 6 * T; x < 12 * T; x++) {
            const a = at(whole, x, y);
            const b = at(right, x - 6 * T, y);
            for (let i = 0; i < 4; i++) worst = Math.max(worst, Math.abs(a[i] - b[i]));
        }
    }
    expect(worst).toBeLessThanOrEqual(3);
});

test("the ground is broken along the seam only, and nothing is painted where there is none", () => {
    const whole = paint(0, 0, 12, 8);
    expect(at(whole, 2, 2)[3]).toBe(0);
    expect(at(whole, 11 * T + 40, 7 * T + 40)[3]).toBe(0);
    expect(renderSeamGround({ rect: { x0: 40, y0: 40, width: 4, height: 4 }, tileSize: T, seams })).toBeNull();
    let painted = 0;
    for (let i = 3; i < whole.pixels.length; i += 4) painted += whole.pixels[i] > 0;
    expect(painted / (whole.pixels.length / 4)).toBeLessThan(0.6);
});

test("the glow sits deep in the crack: most of a crack is dark, and the lit part is small", () => {
    const { pixels } = paint(0, 0, 12, 8);
    let dark = 0;
    let lit = 0;
    for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i + 3] < 200) continue;
        if (pixels[i + 2] > 120 && pixels[i + 2] > pixels[i] * 1.5) lit++;
        else if (pixels[i] < 45) dark++;
    }
    expect(lit).toBeGreaterThan(50);
    expect(dark).toBeGreaterThan(lit * 1.5);
});

test("each climate has an earth of its own", () => {
    const looks = ["temperate", "desert", "winter", "wetland"].map((biome) => String(at(paint(0, 0, 12, 8, { biome }), 5 * T, 4 * T - 30)));
    expect(new Set(looks).size).toBe(4);
});
