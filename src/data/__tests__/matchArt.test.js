import { hasSea, matchArtIds, matchFactions, needsSea } from "../matchArt.js";
import { TERRAIN } from "../../map/TileMap.js";

describe("the art a match loads", () => {
    const drawings = ["a-1950-patrol-car", "a-scout", "b-scout", "c-scout", "a-1950-wire-fence", "a-naval-yard", "b-1950-gunboat"];
    const defs = [{ id: "scout" }, { id: "naval-yard" }, { id: "gunboat", movementClass: "naval" }, { id: "mine-truck" }];

    test("one drawing per definition and side, the 1950s one first, and none that no definition uses", () => {
        expect([...matchArtIds(drawings, { factions: ["factionA", "factionB"], defs, sea: false })]).toEqual(["a-1950-patrol-car", "b-scout"]);
    });

    test("ships and docks only with a sea", () => {
        expect([...matchArtIds(drawings, { factions: ["factionA", "factionB"], defs, sea: true })])
            .toEqual(["a-1950-patrol-car", "a-naval-yard", "b-scout", "b-1950-gunboat"]);
        expect(["naval-yard", "boat-slip", "research-pier", "hq"].map((id) => needsSea(id))).toEqual([true, true, true, false]);
    });
});

test("the sides come from the players, a saved match or the player's own side", () => {
    const players = [{ faction: "factionC" }, { faction: "factionB" }, { faction: "factionC" }];
    expect(matchFactions({ players, playerFaction: "factionC" })).toEqual(["factionC", "factionB"]);
    expect(matchFactions({ savedMatch: JSON.stringify({ meta: { params: { players: null, playerFaction: "factionB" } } }) })).toEqual(["factionB", "factionA"]);
    expect(matchFactions()).toEqual(["factionA", "factionB"]);
});

test("a sea is one large stretch of water, not many ponds", () => {
    const map = (isWater) => ({ width: 40, tiles: Uint8Array.from({ length: 1600 }, (_, i) => (isWater(i % 40, Math.floor(i / 40)) ? TERRAIN.WATER : TERRAIN.GROUND)) });
    expect(hasSea(map((x) => x < 2))).toBe(true); // 80 of 1600 tiles
    expect(hasSea(map((x) => x === 0 || x === 39))).toBe(false); // as much water, but in two halves on either side
    expect(hasSea(map(() => false))).toBe(false);
});
