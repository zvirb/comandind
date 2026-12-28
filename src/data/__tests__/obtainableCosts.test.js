import { readFileSync } from "fs";
import { join } from "path";

const read = (name) => JSON.parse(readFileSync(join(process.cwd(), "public/assets/data", name), "utf8"));

// Nothing in a match makes these yet, and a match starts with none of them.
// The job that adds a source (EC17: Petrochemical Plant and helium separator)
// takes them off this list and gives them back their place in the costs.
const NO_SOURCE_YET = ["plastics", "helium"];

describe("everything a player can order can be paid for", () => {
    const rules = read("rules.json");
    const costs = [
        ...Object.entries(read("units.json")),
        ...Object.entries(read("buildings.json")),
        ...Object.entries(rules.upgrades),
        ...Object.entries(rules.techTiers || {}).map(([tier, spec]) => [`techTiers.${tier}`, spec])
    ].filter(([, def]) => def?.costs);

    test.each(costs)("%s", (id, { costs: cost }) => {
        const blocked = NO_SOURCE_YET.filter((type) => (cost[type] ?? 0) > (rules.startingResources[type] ?? 0));
        expect(blocked).toEqual([]);
    });
});
