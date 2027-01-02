/** @jest-environment node */
import { describePatch, patchAtTile, richnessWord, seamsForSelection } from "../SeepOverlay.js";
import { createStripMineSite } from "../../map/stripMines.js";
import { Entity, MobileMineComponent, UnitComponent, World } from "../../ecs/index.js";

describe("pointing at a buried patch (M54)", () => {
    const site = createStripMineSite({ id: "copper-p0", x: 10, y: 10, width: 16, height: 14, resourceType: "copper", pocketCount: 2 });

    function selectedMine(world) {
        const e = world.createEntity();
        e.addComponent(new UnitComponent("mobile-mine", "factionA", 0));
        e.addComponent(new MobileMineComponent());
        world.refreshEntity(e);
        return e;
    }

    test("a selected mine lights every free patch with its tiles, material, richness and a colour-free name", () => {
        Entity.nextId = 1;
        const world = new World();
        const mine = selectedMine(world);
        const markers = seamsForSelection({ selected: new Set([mine]), stripMines: [site], entities: world.entities, world });
        expect(markers.length).toBe(2);
        for (const m of markers) {
            expect(m.tiles.length).toBeGreaterThan(0);
            expect(["rich", "average", "poor"]).toContain(m.richness);
            expect(m.label).toMatch(/COPPER/); // named in words, not only by colour
        }
        const tile = markers[0].tiles[0];
        expect(patchAtTile(markers, tile.x, tile.y)).toBe(markers[0]);
        expect(patchAtTile(markers, 0, 0)).toBeNull();
        expect(describePatch(markers[0])).toBe(`Copper · ${markers[0].richness} · free`);
        expect(describePatch(null)).toBe("");
    });

    test("nothing is lit without a packed mine selected, and a taken patch is left out", () => {
        Entity.nextId = 1;
        const world = new World();
        expect(seamsForSelection({ selected: new Set(), stripMines: [site], entities: world.entities, world })).toEqual([]);
        const mine = selectedMine(world);
        const digger = world.createEntity();
        digger.addComponent(new UnitComponent("mobile-mine", "factionB", 0));
        const dug = site.seamTiles[0];
        digger.addComponent(new MobileMineComponent({ unpacked: true, stripMineId: site.id, pocketId: dug.pocketId }));
        world.refreshEntity(digger);
        const markers = seamsForSelection({ selected: new Set([mine]), stripMines: [site], entities: world.entities, world });
        expect(markers.map((m) => m.pocketId)).not.toContain(dug.pocketId);
    });

    test("richness in words", () => {
        expect(richnessWord(200)).toBe("rich");
        expect(richnessWord(90)).toBe("average");
        expect(richnessWord(40)).toBe("poor");
        expect(richnessWord(0)).toBe("unknown");
    });
});
