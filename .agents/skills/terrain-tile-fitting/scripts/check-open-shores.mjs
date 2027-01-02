import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { surveyHomeShores } from "../../../../src/mapgen/shoreSurvey.js";

const [root = ".", sizeArg = "384", seeds = "5", players = "2", filter] = process.argv.slice(2);
const { createCompetitiveGenerator } = await import(pathToFileURL(resolve(root, "src/mapgen/index.js")));
const size = Number(sizeArg);
for (const kind of ["land", "coast", "local-islands", "two-shores", "islands", "great-river"]) {
    if (filter && !filter.split(",").includes(kind)) continue;
    const homes = [];
    let oil = 0;
    for (let seed = 1; seed <= Number(seeds); seed++) {
        const config = {
            width: size, height: size, seed, playerCount: Number(players), algorithm: "skirmish",
            climate: "temperate", enableAutoTiling: false, enableValidation: false,
            waterMode: kind === "local-islands" ? "islands" : kind === "coast" ? "coast" : "land",
            acrossWaterKind: ["two-shores", "islands", "great-river"].includes(kind) ? kind : null
        };
        const map = await createCompetitiveGenerator(config.playerCount, config).generateMap({ seed });
        const sample = surveyHomeShores(map);
        const naval = kind !== "land";
        oil += map.marineOilSeeps.length;
        if (sample.some(h => h.open < 0.6 * h.borders || h.badHeads || h.flatRocks ||
            (naval && (!h.seaBorders || h.seaOpen < 0.6 * h.seaBorders || h.berth * 3 < h.seaOpen || h.nearest > 40)))
            || map.marineOilSeeps.length !== (naval ? sample.length : 0)) {
            console.error("Shore check failed", kind, seed);
            process.exitCode = 1;
        }
        if (process.env.SHORE_DETAIL) console.log(kind, seed, map.startingPositions, sample.map(h => ({ ...h, sites: h.sites.length })), map.marineOilSeeps);
        homes.push(...sample.filter(h => h.borders));
    }
    const sum = key => homes.reduce((n, h) => n + h[key], 0);
    const percent = f => Number.isFinite(f) ? (100 * f).toFixed(1) + "%" : "n/a";
    console.log(kind, "oil", oil, homes.length, "homes", sum("open") + "/" + sum("borders"),
        percent(sum("open") / sum("borders")), "min", percent(Math.min(...homes.map(h => h.open / h.borders))),
        "bad heads", sum("badHeads"), "flat rocks", sum("flatRocks"), "cliffs", sum("cliffs"));
    if (kind !== "land") console.log("Main water", sum("seaOpen") + "/" + sum("seaBorders"),
        percent(sum("seaOpen") / sum("seaBorders")), "min", percent(Math.min(...homes.map(h => h.seaOpen / h.seaBorders))),
        "berth min", percent(Math.min(...homes.map(h => h.berth / h.seaOpen))),
        "furthest", Math.ceil(Math.max(...homes.map(h => h.nearest))));
}
