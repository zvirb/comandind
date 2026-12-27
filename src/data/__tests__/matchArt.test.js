import { climateOf, hasSea, matchArtIds, matchClimate, matchFactions, needsSea, suitsClimate } from "../matchArt.js";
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

    test("includes <id>-turret sprite alongside a drawn unit when present", () => {
        const withTurret = [...drawings, "a-1950-patrol-car-turret", "b-scout-turret", "c-scout-turret"];
        expect([...matchArtIds(withTurret, { factions: ["factionA", "factionB"], defs, sea: false })])
            .toEqual(["a-1950-patrol-car", "a-1950-patrol-car-turret", "b-scout", "b-scout-turret"]);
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

test("a match loads the terrain and plants of its own climate only", () => {
    expect(["terrain-desert", "n-trees-winter", "fx-fire"].map(climateOf)).toEqual(["desert", "winter", null]);
    expect(["n-animal-deer", "n-animal-camel", "n-animal-reindeer", "n-animal-cow"].map(climateOf)).toEqual(["temperate", "desert", "winter", null]);
    expect(["n-trees-winter", "n-trees-desert", "fx-fire", "n-animal-reindeer", "n-animal-deer", "n-animal-cow"].filter((id) => suitsClimate(id, "winter")))
        .toEqual(["n-trees-winter", "fx-fire", "n-animal-reindeer", "n-animal-cow"]);
    expect(suitsClimate("n-trees-desert")).toBe(true);

    expect(matchClimate({ mapData: { metadata: { climate: "arctic" } } })).toBe("winter");
    expect(matchClimate({ mapData: { biome: "desert" } })).toBe("desert");
    expect(matchClimate({ savedMatch: JSON.stringify({ tileMap: { biome: "winter" } }) })).toBe("winter");
    expect(matchClimate({ biome: "desert" })).toBe("desert");
    expect(matchClimate({ mapId: "first" })).toBeNull();
    expect(matchClimate()).toBe("temperate");
});
