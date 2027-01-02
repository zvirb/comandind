/**
 * What a match can show without a drawing of its own, and which queue row draws it (B31).
 * Plain logic: `scripts/art/missing-drawings.mjs` and the tests use it.
 */
import { FACTION_IDS, matchSpriteIds, otherSideSpriteIds, rosterForFaction } from "./gameData.js";

/** Sprite ids that the queue's rows promise to draw: "Register frames under sprite id `a-substation`". */
export function rowsBySprite(tasks) {
    const rows = new Map();
    // First the rows that say they register a sprite id, then any row that names one in backticks
    for (const pattern of [/sprite ids? `([a-z0-9-]+)`/g, /`([abcn]-[a-z0-9-]+)`/g]) {
        for (const { id, prompt = "" } of tasks) {
            for (const [, sprite] of prompt.matchAll(pattern)) {
                if (!rows.has(sprite)) rows.set(sprite, id);
            }
        }
    }
    return rows;
}

/** Pieces of a railway, pipeline or undersea line: drawn as lines between their ends (lineArt.js), never as a picture of their own. */
export const LINE_PIECE_IDS = new Set(["rail", "pipe", "sea-cable", "sea-pipe"]);

/**
 * Every unit and building each side can have in a match that has no drawing of its own,
 * with what the match shows instead and the row that draws it (null when no row does).
 *
 * @param {object} options
 * @param {Map<string, object>} options.units
 * @param {Map<string, object>} options.buildings
 * @param {Set<string>} options.drawn sprite ids that have art
 * @param {Map<string, string>} options.rows sprite id -> row id
 * @returns {Array<{faction: string, kind: string, id: string, name: string, tier: number|null, shows: string, row: string|null, wanted: string}>}
 */
export function missingDrawings({ units, buildings, drawn, rows, factions = FACTION_IDS }) {
    const out = [];
    for (const faction of factions) {
        for (const [kind, defs] of [["unit", units], ["building", buildings]]) {
            for (const def of rosterForFaction(defs, faction, kind === "unit" ? "units" : "buildings")) {
                if (kind === "building" && LINE_PIECE_IDS.has(def.id)) continue;
                const own = matchSpriteIds(faction, def.id, def);
                if (own.some((id) => drawn.has(id))) continue;
                const borrowed = otherSideSpriteIds(faction, def.id).find((id) => drawn.has(id));
                const row = own.map((id) => rows.get(id)).find(Boolean) ?? null;
                out.push({
                    faction,
                    kind,
                    id: def.id,
                    name: def.name || def.id,
                    tier: Number.isFinite(def.tier) ? def.tier : null,
                    shows: borrowed ? `another side's drawing (${borrowed})` : "stand-in",
                    row,
                    wanted: own[0]
                });
            }
        }
    }
    return out.sort((a, b) => a.faction.localeCompare(b.faction) || (a.tier ?? 99) - (b.tier ?? 99)
        || a.kind.localeCompare(b.kind) || a.id.localeCompare(b.id));
}

/** The list as Markdown, for docs/art/missing-drawings.md. */
export function missingDrawingsMarkdown(list) {
    const lines = [
        "# What a match shows without its own drawing",
        "",
        "Written by `npm run art:missing` (B31); don't edit by hand. Every unit and building a side can have in a match",
        "that has no drawing of its own yet, by side and tier: what the match shows instead, and the row that draws it.",
        "A stand-in is a building site, a pole, a covered vehicle, a boat, a soldier or an aircraft in the real one's size.",
        "",
        `${list.length} missing, ${list.filter((item) => item.shows === "stand-in").length} of them on stand-ins.`,
        ""
    ];
    for (const faction of [...new Set(list.map((item) => item.faction))]) {
        lines.push(`## ${faction}`, "", "| Tier | Kind | Id | Name | Shows | Row |", "|---|---|---|---|---|---|");
        for (const item of list.filter((entry) => entry.faction === faction)) {
            lines.push(`| ${item.tier ?? "-"} | ${item.kind} | \`${item.id}\` | ${item.name} | ${item.shows} | ${item.row ?? "**none**"} |`);
        }
        lines.push("");
    }
    return `${lines.join("\n").trimEnd()}\n`;
}
