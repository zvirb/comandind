/**
 * @jest-environment node
 */
import fs from "fs";
import path from "path";

const UNITS_PATH = path.resolve(process.cwd(), "public/assets/data/units.json");

describe("Aircraft carrier faction stats (SB-U35)", () => {
    test("aircraft-carrier defines valid tier-4 naval stats for UNCC and NALF Merchant Carrier", () => {
        const units = JSON.parse(fs.readFileSync(UNITS_PATH, "utf8"));
        const carrier = units["aircraft-carrier"];
        expect(carrier).toBeDefined();
        expect(carrier.movementClass).toBe("naval");
        expect(carrier.armour).toBe("naval");
        expect(carrier.tier).toBe(4);
        expect(carrier.prerequisites).toContain("naval-yard");
        expect(carrier.abilities?.floatingAirfield).toBe(true);
        expect(carrier.size).toEqual({ length: 10, width: 3 });

        const nalf = carrier.factionOverrides?.factionB;
        expect(nalf).toBeDefined();
        expect(nalf.name).toBe("NALF Merchant Carrier");
        expect(nalf.spriteId).toBe("b-aircraft-carrier");
        expect(nalf.health).toBeGreaterThanOrEqual(1300);
        expect(nalf.health).toBeLessThanOrEqual(1700);
        expect(nalf.cost).toBeGreaterThanOrEqual(2600);
        expect(nalf.cost).toBeLessThanOrEqual(3200);
        expect(nalf.abilities?.floatingAirfield).toBe(true);
        expect(nalf.abilities?.aircraftCapacity).toBeGreaterThanOrEqual(4);
        expect(nalf.abilities?.aircraftCapacity).toBeLessThanOrEqual(6);
    });
});
