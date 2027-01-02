import { pressPlant } from "../crushedPlants.js";

const plant = (animation, x = 5.5, y = 7.5) => ({ animation, pick: 0, x, y, scale: 1, tint: 0xffffff });
const under = (more = {}) => ({ flat: true, hard: false, bare: false, direction: 0, ...more });
const press = (animation, pressed, x, y) => pressPlant(plant(animation, x, y), pressed, 5, 7);

describe("M25: how crushed plants are drawn", () => {
    test("a flower lies darker, the way the vehicle went, among a few petals", () => {
        const flat = press("poppies", under());
        expect(Math.abs(flat.rotation - Math.PI / 2)).toBeLessThan(0.3);
        expect(flat.tint).toBeLessThan(0xffffff);
        expect(flat.petals.length).toBeGreaterThanOrEqual(4);
        expect(press("poppies", under())).toEqual(flat);
        expect(press("tuft", under()).petals).toEqual([]);
    });

    test("untouched ground, and plants beside the wheels, stay as they are", () => {
        expect(press("poppies", null)).toEqual(plant("poppies"));
        expect(press("poppies", under(), 5.5, 8).rotation).toBeUndefined();
        expect(press("poppies", under(), 6, 7.5).rotation).toBeDefined(); // ahead of it, not beside it
    });

    test("stones and wood are never touched, also not on a trail", () => {
        for (const kind of ["stones", "pebbles", "log", "stump", "twigs", "drift"]) {
            expect(press(kind, under({ hard: true, bare: true }))).toEqual(plant(kind));
        }
    });

    test("bushes break only under something heavy", () => {
        expect(press("bush", under()).rotation).toBeUndefined();
        expect(press("bush", under({ hard: true })).rotation).toBeDefined();
    });

    test("nothing small grows on a bare trail", () => {
        expect(press("daisies", under({ bare: true }))).toBeNull();
        expect(press("tuft", under({ flat: false, bare: true }))).toBeNull();
    });
});
