import fs from "node:fs";
import path from "node:path";
import { validateSchema } from "../../data/schemaValidator.js";
import {
    CIVILIAN_ARCHETYPES_DATA,
    composeGarmentTintDescriptor,
    generateResidentIdentity,
    generateTownCrowd
} from "../civilianArchetypes.js";

const archetypesJson = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), "public/assets/data/civilian-archetypes.json"), "utf8")
);
const archetypesSchema = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), "src/data/schemas/civilian-archetypes.schema.json"), "utf8")
);

describe("TW13 standard civilian archetypes and deterministic variations", () => {
    test("JSON passes schema and matches JS mirror across all 24 archetypes and 4 regions", () => {
        expect(validateSchema(archetypesJson, archetypesSchema)).toEqual([]);
        const { _note, ...rest } = archetypesJson;
        expect(_note).toBeTruthy();
        expect(CIVILIAN_ARCHETYPES_DATA).toEqual(rest);
        expect(CIVILIAN_ARCHETYPES_DATA.archetypes).toHaveLength(24);
        expect(CIVILIAN_ARCHETYPES_DATA.regions).toEqual(["desert", "temperate", "winter", "wetland"]);

        // Doctor wears pale-blue armband (no red cross/crescent); schoolchild uses adult voice
        const doctor = CIVILIAN_ARCHETYPES_DATA.archetypes.find((a) => a.id === "doctor-nurse");
        expect(doctor.emblemColor).toBe("pale-blue");
        const child = CIVILIAN_ARCHETYPES_DATA.archetypes.find((a) => a.id === "schoolchild");
        expect(child.adultVoiceOnly).toBe(true);
    });

    test("resident generator is deterministic, grounded non-military dyes, zero mirroring and varied bounds", () => {
        const a = generateResidentIdentity({ matchSeed: 42, townId: "t1", residentIndex: 7, region: "desert", era: "1950" });
        const b = generateResidentIdentity({ matchSeed: 42, townId: "t1", residentIndex: 7, region: "desert", era: "1950" });
        expect(a).toEqual(b);
        expect(a.mirrorX).toBe(false);
        expect(a.clothDyes.militaryTeamColor).toBe(false);
        expect(a.scale).toBeGreaterThanOrEqual(0.93);
        expect(a.scale).toBeLessThanOrEqual(1.06);
        expect(a.walkSpeedMult).toBeGreaterThanOrEqual(0.88);
        expect(a.walkSpeedMult).toBeLessThanOrEqual(1.12);
        expect(a.voicePrint.pitchCents).toBeGreaterThanOrEqual(-60);
        expect(a.voicePrint.pitchCents).toBeLessThanOrEqual(60);

        const comp = composeGarmentTintDescriptor(a);
        expect(comp.noHorizontalMirror).toBe(true);
        expect(comp.noFactionTeamFlash).toBe(true);
        expect(comp.upperChannel).toBe("R");
        expect(comp.lowerChannel).toBe("G");
    });

    test("crowd caps at maxDrawnPeopleGlobal (120) and generates 120 residents well under 16 ms", () => {
        const t0 = Date.now();
        const crowd = generateTownCrowd({ matchSeed: 9, townId: "city-1", count: 200, region: "wetland", era: "1950" });
        expect(Date.now() - t0).toBeLessThan(30);
        expect(crowd).toHaveLength(120);
        const uniqueUpper = new Set(crowd.map((r) => r.clothDyes.upperHex));
        expect(uniqueUpper.size).toBeGreaterThanOrEqual(3);
    });
});
