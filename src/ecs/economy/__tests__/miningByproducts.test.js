/**
 * @jest-environment node
 *
 * M53: some of a second material comes up with the main one, goes into the
 * mine's store as its own material, and trucks bring it in loads of its own.
 */
import { describe, expect, test } from "@jest/globals";
import { MobileMineComponent, addByproduct, byproductOfPocket } from "../MobileMineSystem.js";
import { MetalTruckComponent, extractorLoadType, extractorStoreOf, transferFromExtractorToTruck } from "../MetalTruckSystem.js";
import { createStripMineSite } from "../../../map/stripMines.js";
import { assignDistrictPockets } from "../../../map/miningDistricts.js";

const unpackedMine = (options = {}) => new MobileMineComponent({
    unpacked: true,
    resourceType: "steel",
    byproductType: "concrete",
    byproductShare: 0.1,
    storeCapacity: 60,
    ...options
});

describe("By-products of a mine (M53)", () => {
    test("a patch names its second material; iron ore brings limestone, copper brings iron ore", () => {
        const site = createStripMineSite({ id: "copper-exp-0", x: 0, y: 0, resourceType: "copper", pocketCount: 4, width: 20, height: 18 });
        assignDistrictPockets([site], "copper");
        const copper = site.seamPockets.find((p) => p.resourceType === "copper");
        const steel = site.seamPockets.find((p) => p.resourceType === "steel");
        const concrete = site.seamPockets.find((p) => p.resourceType === "concrete");
        expect(byproductOfPocket(site, copper.id)).toEqual({ material: "steel", share: 0.1 });
        expect(byproductOfPocket(site, steel.id)).toEqual({ material: "concrete", share: 0.1 });
        expect(byproductOfPocket(site, concrete.id)).toBeNull();
        // A pit made before M53 has no second material
        const old = createStripMineSite({ id: "mine-old", x: 0, y: 30, resourceType: "steel" });
        expect(byproductOfPocket(old, old.seamPockets[0].id)).toBeNull();
    });

    test("a tenth of what is dug lands on its own heap, fractions carried, never above the store", () => {
        const mine = unpackedMine();
        for (let i = 0; i < 7; i++) addByproduct(mine, 3);
        expect(mine.byproductStored).toBe(2); // 21 * 0.1 = 2.1
        expect(mine.byproductCarry).toBeCloseTo(0.1, 6);
        addByproduct(mine, 10000);
        expect(mine.byproductStored).toBe(60);
        const plain = unpackedMine({ byproductType: null, byproductShare: 0 });
        addByproduct(plain, 30);
        expect(plain.byproductStored).toBe(0);
    });

    test("trucks take the second material as a load of its own, never at the cost of the main one", () => {
        const mine = unpackedMine({ storedAmount: 40, byproductStored: 30 });
        const truck = new MetalTruckComponent({ maxCapacity: 20, loadRate: 5 });
        expect(extractorLoadType(mine, truck)).toBe("steel");

        mine.byproductStored = 60; // the heap is full
        expect(extractorLoadType(mine, truck)).toBe("concrete");
        const moved = transferFromExtractorToTruck(mine, truck, 0);
        expect(moved.transferred).toBe(5);
        expect(truck.carriedResourceType).toBe("concrete");
        expect(mine.byproductStored).toBe(55);
        expect(mine.storedAmount).toBe(40); // the main store is left alone
        // A truck with limestone on keeps taking limestone, never mixes
        expect(extractorLoadType(mine, truck)).toBe("concrete");
        transferFromExtractorToTruck(mine, truck, 1);
        expect(truck.currentLoad).toBe(10);
        expect(extractorStoreOf(mine, "concrete")).toBe(50);
        expect(extractorStoreOf(mine, "steel")).toBe(40);

        // An empty main store lets even a small heap go
        const empty = unpackedMine({ storedAmount: 0, byproductStored: 2 });
        expect(extractorLoadType(empty, new MetalTruckComponent({ maxCapacity: 20 }))).toBe("concrete");
    });

    test("the heap survives a save: every field is plain JSON", () => {
        const mine = unpackedMine({ byproductStored: 7, byproductCarry: 0.4 });
        const copy = new MobileMineComponent(JSON.parse(JSON.stringify(mine)));
        expect(copy.byproductType).toBe("concrete");
        expect(copy.byproductShare).toBe(0.1);
        expect(copy.byproductStored).toBe(7);
        expect(copy.byproductCarry).toBeCloseTo(0.4, 6);
    });
});
