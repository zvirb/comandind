import { borrowedLandIds, civilianBuildingClimates, civilianMatchArtIds, climateOf, climatesOf, hasSea, matchArtIds, matchClimate, matchFactions, needsSea, suitsClimate, suitsShared } from "../matchArt.js";
import { matchSpriteIds } from "../gameData.js";
import { TERRAIN } from "../../map/TileMap.js";

import { animalSpriteId, wildSpeciesForBiome } from "../../game/livestock.js";

test.each([
    ["wetland", "buffalo"], ["jungle", "buffalo"], ["temperate", "deer"],
    ["desert", "gazelle"], ["arctic", "reindeer"], ["winter", "reindeer"],
    ["western-australia", "kangaroo"], ["australia", "kangaroo"]
])("loads the detailed wild herd for %s", (biome, species) => {
    const climate = matchClimate({ mapData: { biome } });
    expect(wildSpeciesForBiome(biome)).toBe(species);
    expect(suitsShared(animalSpriteId(species), { climate, sea: false })).toBe(true);
});

describe("the art a match loads", () => {
    const drawings = ["a-1950-patrol-car", "a-scout", "b-scout", "c-scout", "a-1950-wire-fence", "a-naval-yard", "b-1950-gunboat"];
    const defs = [{ id: "scout" }, { id: "naval-yard" }, { id: "gunboat", movementClass: "naval" }, { id: "mine-truck" }];

    test("one drawing per definition and side, the 1950s one first, and none that no definition uses", () => {
        expect([...matchArtIds(drawings, { factions: ["factionA", "factionB"], defs, sea: false })]).toEqual(["a-1950-patrol-car", "b-scout"]);
    });

    test.each(["a", "b", "c"])("loads the articulated %s train only for its own side", (prefix) => {
        const parts = ["engine", "wagon"].map((part) => prefix + "-train-" + part);
        const combined = prefix + "-train";
        const match = { factions: ["faction" + prefix.toUpperCase()], defs: [{ id: "train" }], sea: false };
        expect(matchArtIds([...parts, combined, "n-train-engine"], match)).toEqual(new Set([combined, ...parts]));
        expect(matchArtIds(parts, match)).toEqual(new Set(parts));
        expect(matchArtIds([combined], match)).toEqual(new Set([combined]));
    });

    test("ships and docks only with a sea", () => {
        expect([...matchArtIds(drawings, { factions: ["factionA", "factionB"], defs, sea: true })])
            // The UNCC has no gunboat drawing of its own, so it takes the Front's (B31) before its own units are listed
            .toEqual(["a-1950-patrol-car", "a-naval-yard", "b-1950-gunboat", "b-scout"]);
        expect(["naval-yard", "boat-slip", "research-pier", "hq"].map((id) => needsSea(id))).toEqual([true, true, true, false]);
    });

    test("includes <id>-turret sprite alongside a drawn unit when present", () => {
        const withTurret = [...drawings, "a-1950-patrol-car-turret", "b-scout-turret", "c-scout-turret"];
        expect([...matchArtIds(withTurret, { factions: ["factionA", "factionB"], defs, sea: false })])
            .toEqual(["a-1950-patrol-car", "a-1950-patrol-car-turret", "b-scout", "b-scout-turret"]);
    });

    test("loads n-civilian and climate-matched civilian town buildings, plus mayor tree buildings for civilian players", () => {
        const civDrawings = [
            "n-civilian",
            "n-1950-village-hall",
            "n-1950-desert-house-1",
            "n-1950-chalet-snow",
            "n-1950-windmill",
            "n-1950-lighthouse",
            "n-1950-allotments"
        ];
        expect(civilianBuildingClimates("n-1950-desert-house-1")).toEqual(["desert"]);
        expect(civilianBuildingClimates("n-1950-windmill")).toBeNull();
        expect(needsSea("n-1950-lighthouse")).toBe(true);

        const tempLand = [...civilianMatchArtIds(civDrawings, { climate: "temperate", sea: false, factions: ["factionA", "factionB"] })];
        expect(tempLand).toEqual(expect.arrayContaining(["n-civilian", "n-1950-village-hall", "n-1950-windmill"]));
        expect(tempLand).not.toContain("n-1950-desert-house-1");
        expect(tempLand).not.toContain("n-1950-chalet-snow");
        expect(tempLand).not.toContain("n-1950-lighthouse");
        expect(tempLand).not.toContain("n-1950-allotments");

        const tempSeaMayor = [...civilianMatchArtIds(civDrawings, { climate: "temperate", sea: true, factions: ["factionA", "civilian"] })];
        expect(tempSeaMayor).toEqual(expect.arrayContaining(["n-1950-lighthouse", "n-1950-allotments"]));

        expect(matchSpriteIds("neutral", "n-1950-village-hall")[0]).toBe("n-1950-village-hall");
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

test("a match loads the terrain, plants, and animals of its own climate and sea presence only", () => {
    expect(["terrain-desert", "n-trees-winter", "fx-fire"].map(climateOf)).toEqual(["desert", "winter", null]);
    expect(["n-animal-deer", "n-animal-camel", "n-animal-reindeer", "n-animal-cow"].map(climateOf)).toEqual(["temperate", "desert", "winter", null]);
    expect(["n-trees-winter", "n-trees-desert", "fx-fire", "n-animal-reindeer", "n-animal-deer", "n-animal-cow"].filter((id) => suitsClimate(id, "winter")))
        .toEqual(["n-trees-winter", "fx-fire", "n-animal-reindeer", "n-animal-cow"]);
    expect(suitsClimate("n-trees-desert")).toBe(true);

    expect(climatesOf("n-arctic-musk-ox")).toEqual(["winter"]);
    expect(climatesOf("n-jungle-tapir-sa")).toEqual(["jungle"]);
    expect(climatesOf("n-aus-drop-bear")).toEqual(["australia"]);
    expect(climatesOf("n-beast-brown-bear")).toEqual(["temperate", "winter"]);
    expect(climateOf("n-beast-brown-bear")).toBe("temperate-winter");
    expect(suitsClimate("n-beast-brown-bear", "temperate")).toBe(true);
    expect(suitsClimate("n-beast-brown-bear", "winter")).toBe(true);
    expect(suitsClimate("n-beast-brown-bear", "desert")).toBe(false);
    expect(suitsClimate("n-animal-kangaroo", "desert")).toBe(true);
    expect(suitsClimate("n-animal-kangaroo", "australia")).toBe(true);
    expect(suitsClimate("n-animal-kangaroo", "winter")).toBe(false);
    expect(["n-pet-dog-shepherd", "n-bird-crow", "n-beast-eagle", "n-beast-bones"].map(climateOf)).toEqual([null, null, null, null]);

    expect(["n-sea-shark", "n-sea-killer-whale", "n-arctic-beluga", "n-arctic-narwhal", "n-arctic-musk-ox"].map((id) => needsSea(id)))
        .toEqual([true, true, true, true, false]);
    expect(suitsShared("n-sea-shark", { climate: "temperate", sea: false })).toBe(false);
    expect(suitsShared("n-sea-shark", { climate: "temperate", sea: true })).toBe(true);
    expect(suitsShared("n-arctic-beluga", { climate: "winter", sea: false })).toBe(false);
    expect(suitsShared("n-arctic-beluga", { climate: "winter", sea: true })).toBe(true);
    expect(suitsShared("n-arctic-beluga", { climate: "temperate", sea: true })).toBe(false);
    expect(suitsShared("n-arctic-musk-ox", { climate: "winter", sea: false })).toBe(true);

    expect(matchClimate({ mapData: { metadata: { climate: "arctic" } } })).toBe("winter");
    expect(matchClimate({ mapData: { biome: "desert" } })).toBe("desert");
    expect(matchClimate({ mapData: { biome: "jungle" } })).toBe("jungle");
    expect(matchClimate({ mapData: { biome: "wetland" } })).toBe("jungle");
    expect(matchClimate({ mapData: { biome: "australia" } })).toBe("australia");
    expect(matchClimate({ mapData: { biome: "western-australia" } })).toBe("australia");
    expect(matchClimate({ savedMatch: JSON.stringify({ tileMap: { biome: "winter" } }) })).toBe("winter");
    expect(matchClimate({ biome: "desert" })).toBe("desert");
    expect(matchClimate({ mapId: "first" })).toBeNull();
    expect(matchClimate()).toBe("temperate");
});

test("a climate without pits or cliffs of its own takes them from temperate land", () => {
    const ids = ["n-quarry-temperate", "n-quarry-winter", "n-cliffs-temperate", "n-rocks-temperate", "n-rocks-wetland"];
    expect(borrowedLandIds(ids, "wetland")).toEqual(["n-cliffs-temperate", "n-quarry-temperate"]);
    expect(borrowedLandIds(ids, "jungle")).toEqual(["n-cliffs-temperate", "n-quarry-temperate"]);
    expect(borrowedLandIds(["n-quarry-temperate", "n-quarry-winter"], "winter")).toEqual([]);
    expect(borrowedLandIds(ids, "temperate")).toEqual([]);
    expect(borrowedLandIds(ids, null)).toEqual([]);
});
