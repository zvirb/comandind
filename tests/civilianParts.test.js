/**
 * Unit tests for CV01 shared civilian building parts, kits, night mask & state switcher.
 */
import {
    BLOCK_ROLES,
    CIVILIAN_ANIMS,
    CIVILIAN_KITS,
    CIVILIAN_KIT_IDS,
    CIVILIAN_STATES,
    MEDICINE_FLAG_COLOR,
    applyCivilianBuildingState,
    computeCivilianBuildingFrame,
    markNightGlow,
    spriteJsonForCivilianBuilding
} from "../scripts/art/hd/civilian-parts.mjs";
import { buildingFrame } from "../src/theme/art.js";

function makeMockNode(name = "") {
    return {
        name,
        visible: true,
        isMesh: true,
        userData: {},
        position: {
            x: 0,
            y: 0,
            z: 0,
            set(x, y, z) {
                this.x = x;
                this.y = y;
                this.z = z;
            }
        },
        rotation: { x: 0, y: 0, z: 0 },
        scale: {
            s: 1,
            setScalar(v) {
                this.s = v;
            }
        }
    };
}

function makeMockParts() {
    const puff0 = makeMockNode("puff0");
    puff0.userData.basePos = { x: 0, y: 1, z: 0 };
    const puff1 = makeMockNode("puff1");
    puff1.userData.basePos = { x: 0, y: 1, z: 0 };
    const puff2 = makeMockNode("puff2");
    puff2.userData.basePos = { x: 0, y: 1, z: 0 };

    return {
        body: makeMockNode("body"),
        rubble: makeMockNode("rubble"),
        scorch: makeMockNode("scorch"),
        cracks: makeMockNode("cracks"),
        smokePuffs: [puff0, puff1, puff2],
        shuttersOpen: [makeMockNode("so1"), makeMockNode("so2")],
        shuttersClosed: [makeMockNode("sc1"), makeMockNode("sc2")],
        shuttersBroken: [makeMockNode("sb1"), makeMockNode("sb2")],
        washingIntact: [makeMockNode("wi")],
        washingSlack: [makeMockNode("ws")],
        nightGlowMeshes: [makeMockNode("ng1"), makeMockNode("ng2")],
        lampsOn: [makeMockNode("lo")],
        lampsOff: [makeMockNode("lf")],
        emissiveMats: [{ emissiveIntensity: 1.5 }, { emissiveIntensity: 2.0 }],
        baseEmissiveIntensities: [1.5, 2.0],
        flagPivot: makeMockNode("flag")
    };
}

describe("CV01 civilian building kits, roles and state switcher", () => {
    test("defines all four kits with only white-composite in 2050", () => {
        expect(CIVILIAN_KIT_IDS).toEqual([
            "coastal-stone",
            "european-brick",
            "plain-concrete",
            "white-composite"
        ]);

        for (const id of CIVILIAN_KIT_IDS) {
            const kit = CIVILIAN_KITS[id];
            expect(kit.id).toBe(id);
            expect(kit.wallKind).toBeTruthy();
            expect(kit.roofStyle).toBeTruthy();
            expect(kit.awningStyle).toBeTruthy();
            expect(kit.ventStyle).toBeTruthy();
            expect(kit.signStyle).toBeTruthy();
            expect(kit.wallColors.length).toBeGreaterThanOrEqual(2);
            expect(kit.shutterColors.length).toBeGreaterThanOrEqual(2);
            expect(kit.awningColors.length).toBeGreaterThanOrEqual(2);
            if (id === "white-composite") {
                expect(kit.era).toBe("2050");
            } else {
                expect(kit.era).toBe("1950s");
            }
        }
    });

    test("defines exactly four animation states with animated lit frames", () => {
        expect(Object.keys(CIVILIAN_ANIMS)).toEqual(CIVILIAN_STATES);
        expect(CIVILIAN_STATES).toEqual(["lit", "dark", "damaged", "ruined"]);
        expect(CIVILIAN_ANIMS.lit.frames).toBeGreaterThanOrEqual(4);
        expect(CIVILIAN_ANIMS.lit.loop).toBe(true);
        expect(CIVILIAN_ANIMS.dark.frames).toBe(1);
        expect(CIVILIAN_ANIMS.damaged.frames).toBe(1);
        expect(CIVILIAN_ANIMS.ruined.frames).toBe(1);
    });

    test("defines four block roles with pale blue clinic marker and zero red cross/crescent", () => {
        expect(Object.keys(BLOCK_ROLES)).toEqual(["bank", "clinic", "newspaper", "hotel"]);
        expect(BLOCK_ROLES.clinic.hasMedicineMarker).toBe(true);
        expect(BLOCK_ROLES.clinic.medicineFlagColor).toBe(MEDICINE_FLAG_COLOR);
        expect(MEDICINE_FLAG_COLOR.toLowerCase()).toBe("#7cc4e8");

        const serialized = JSON.stringify({ CIVILIAN_KITS, BLOCK_ROLES, MEDICINE_FLAG_COLOR }).toLowerCase();
        expect(serialized).not.toContain("red cross");
        expect(serialized).not.toContain("red crescent");
        expect(serialized).not.toContain("#ff0000");
        expect(serialized).not.toContain("#cc0000");
    });

    test("spriteJsonForCivilianBuilding matches DS14 buildingFrame with team: false and nightMask: true", () => {
        for (const [w, h, hr] of [[1, 1, 1.5], [2, 2, 2.5], [3, 2, undefined]]) {
            const expected = buildingFrame(w, h, hr);
            expect(computeCivilianBuildingFrame(w, h, hr)).toEqual(expected);

            const sprite = spriteJsonForCivilianBuilding({ width: w, height: h, headroomTiles: hr });
            expect(sprite.size).toEqual(expected.size);
            expect(sprite.anchor).toEqual(expected.anchor);
            expect(sprite.team).toBe(false);
            expect(sprite.nightMask).toBe(true);
            expect(Object.keys(sprite.animations)).toEqual(["lit", "dark", "damaged", "ruined"]);
        }
    });

    test("markNightGlow tags meshes for GV09 without setting team mask", () => {
        const mesh = makeMockNode("window");
        markNightGlow(mesh, "#FFD280");
        expect(mesh.userData.nightGlow).toBe(true);
        expect(mesh.userData.nightGlowColor).toBe("#FFD280");
        expect(mesh.userData.team).toBeUndefined();
    });

    test("applyCivilianBuildingState switches visibility, shutters, smoke, glow and rubble accurately", () => {
        const parts = makeMockParts();

        // lit frames 0..3
        const smokePositions = [];
        for (let f = 0; f < 4; f++) {
            applyCivilianBuildingState(parts, "lit", f, 4);
            expect(parts.body.visible).toBe(true);
            expect(parts.rubble.visible).toBe(false);
            expect(parts.scorch.visible).toBe(false);
            expect(parts.cracks.visible).toBe(false);
            expect(parts.shuttersOpen.every((s) => s.visible)).toBe(true);
            expect(parts.shuttersClosed.every((s) => !s.visible)).toBe(true);
            expect(parts.shuttersBroken.every((s) => !s.visible)).toBe(true);
            expect(parts.washingIntact.every((w) => w.visible)).toBe(true);
            expect(parts.washingSlack.every((w) => !w.visible)).toBe(true);
            expect(parts.nightGlowMeshes.every((m) => m.visible)).toBe(true);
            expect(parts.lampsOn.every((m) => m.visible)).toBe(true);
            expect(parts.lampsOff.every((m) => !m.visible)).toBe(true);
            expect(parts.smokePuffs.every((p) => p.visible)).toBe(true);
            expect(parts.emissiveMats[0].emissiveIntensity).toBeGreaterThan(1.0);
            smokePositions.push(parts.smokePuffs[0].position.y);
        }
        // Smoke animates across frames
        expect(new Set(smokePositions).size).toBe(4);

        // dark
        applyCivilianBuildingState(parts, "dark", 0, 1);
        expect(parts.body.visible).toBe(true);
        expect(parts.rubble.visible).toBe(false);
        expect(parts.scorch.visible).toBe(false);
        expect(parts.cracks.visible).toBe(false);
        expect(parts.shuttersOpen.every((s) => !s.visible)).toBe(true);
        expect(parts.shuttersClosed.every((s) => s.visible)).toBe(true);
        expect(parts.shuttersBroken.every((s) => !s.visible)).toBe(true);
        expect(parts.washingIntact.every((w) => w.visible)).toBe(true);
        expect(parts.washingSlack.every((w) => !w.visible)).toBe(true);
        expect(parts.nightGlowMeshes.every((m) => !m.visible)).toBe(true);
        expect(parts.lampsOn.every((m) => !m.visible)).toBe(true);
        expect(parts.lampsOff.every((m) => m.visible)).toBe(true);
        expect(parts.smokePuffs.every((p) => !p.visible)).toBe(true);
        expect(parts.emissiveMats.every((m) => m.emissiveIntensity === 0)).toBe(true);

        // damaged
        applyCivilianBuildingState(parts, "damaged", 0, 1);
        expect(parts.body.visible).toBe(true);
        expect(parts.rubble.visible).toBe(false);
        expect(parts.scorch.visible).toBe(true);
        expect(parts.cracks.visible).toBe(true);
        expect(parts.shuttersOpen.every((s) => !s.visible)).toBe(true);
        expect(parts.shuttersClosed.every((s) => !s.visible)).toBe(true);
        expect(parts.shuttersBroken.every((s) => s.visible)).toBe(true);
        expect(parts.washingIntact.every((w) => !w.visible)).toBe(true);
        expect(parts.washingSlack.every((w) => w.visible)).toBe(true);
        expect(parts.nightGlowMeshes.every((m) => !m.visible)).toBe(true);
        expect(parts.lampsOn.every((m) => !m.visible)).toBe(true);
        expect(parts.lampsOff.every((m) => m.visible)).toBe(true);
        expect(parts.smokePuffs.every((p) => !p.visible)).toBe(true);
        expect(parts.emissiveMats.every((m) => m.emissiveIntensity === 0)).toBe(true);

        // ruined
        applyCivilianBuildingState(parts, "ruined", 0, 1);
        expect(parts.body.visible).toBe(false);
        expect(parts.rubble.visible).toBe(true);
        expect(parts.scorch.visible).toBe(true);
        expect(parts.cracks.visible).toBe(false);
        expect(parts.shuttersOpen.every((s) => !s.visible)).toBe(true);
        expect(parts.shuttersClosed.every((s) => !s.visible)).toBe(true);
        expect(parts.shuttersBroken.every((s) => !s.visible)).toBe(true);
        expect(parts.washingIntact.every((w) => !w.visible)).toBe(true);
        expect(parts.washingSlack.every((w) => !w.visible)).toBe(true);
        expect(parts.nightGlowMeshes.every((m) => !m.visible)).toBe(true);
        expect(parts.lampsOn.every((m) => !m.visible)).toBe(true);
        expect(parts.lampsOff.every((m) => !m.visible)).toBe(true);
        expect(parts.smokePuffs.every((p) => !p.visible)).toBe(true);
        expect(parts.emissiveMats.every((m) => m.emissiveIntensity === 0)).toBe(true);
    });
});
