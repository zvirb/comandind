/** UI101: the technology tree in a window, with links between its parts and back to the match. */

import fs from "node:fs";
import { resolveWeapons } from "../../data/dataValidation.js";
import { normalizeDefinitions } from "../../data/gameData.js";
import { forgetPlaces } from "../kit/keepPlace.js";
import { TechTreeScreen } from "../TechTreeScreen.js";

const read = (name) => JSON.parse(fs.readFileSync(`public/assets/data/${name}.json`, "utf8"));
const rules = read("rules");
const buildingDefs = resolveWeapons(normalizeDefinitions(read("buildings")), new Map());
const unitDefs = resolveWeapons(normalizeDefinitions(read("units")), new Map());

let screen;
let base;
let calls;
const standing = (...types) => types.map((buildingType, id) => ({
    id, active: true, getComponent: (type) => ((type.name ?? type) === "BuildingComponent" ? { buildingType, faction: "factionA" } : null), hasComponent: () => false
}));
const have = (...types) => {
    base.entities = base.world.entities = standing(...types);
};
const open = (startId = null) => {
    screen = new TechTreeScreen({
        base, playerId: "factionA", startId,
        onShow: (node) => calls.push(["show", node.itemId]), onGoTo: (id) => calls.push(["go", id]), onClose: () => calls.push(["close"])
    });
};
const find = (selector) => document.querySelector(`#tech-tree ${selector}`);
const tile = (id) => find(`[data-tech="${id}"]`);
const heading = () => find(".tech-tree__details h3")?.textContent;
const steps = () => [...document.querySelectorAll(".tech-tree__steps li")].map((li) => `${li.querySelector(".tech-tree__link > span:last-child").textContent}${li.className ? " ✓" : ""}`);

beforeEach(() => {
    calls = [];
    base = {
        world: {}, buildingDefs, unitDefs, rules, match: {}, researched: [1], research: null,
        factionOf: () => "factionA", hasMapSea: () => true, researchedTiersOf: () => base.researched, researchOf: () => base.research
    };
    have("command-post", "coal-power-station", "ore-works");
});
afterEach(() => {
    if (screen?.isOpen()) screen.close();
    forgetPlaces();
});

test("picking a thing shows the way to it, and every step is a link", () => {
    open();
    expect(heading()).toBeUndefined();
    tile("radar-station").click();
    expect(heading()).toBe("Radar Station");
    expect(steps()).toEqual(["Sector Command Post ✓", "Coal Power Station ✓", "Cherenkovite Works ✓", "Tank Works", "Tier 2 research"]);
    expect(tile("tank-works").querySelector(".tech-tree__step").textContent).toBe("1");
    expect(tile("tier:2").querySelector(".tech-tree__step").textContent).toBe("2");
    find(".tech-tree__steps [data-link=tank-works]").click();
    expect(heading()).toBe("Tank Works");
    expect(tile("tank-works").getAttribute("aria-pressed")).toBe("true");
    find(".tech-tree__details > .ui-button").click(); // back
    expect(heading()).toBe("Radar Station");
});

test("leads back to the build menu and to the building on the map", () => {
    open("tank-works");
    expect(heading()).toBe("Tank Works");
    find("#tech-tree-show").click();
    expect(calls).toEqual([["close"], ["show", "tank-works"]]);
    calls = [];
    open("ore-works");
    [...document.querySelectorAll(".tech-tree__actions button")].find((node) => node.textContent === "Go to Cherenkovite Works").click();
    expect(calls).toEqual([["close"], ["go", "ore-works"]]);
});

test("what can't be made yet has no button into the build menu", () => {
    open("radar-station");
    expect(find("#tech-tree-show")).toBeNull();
});

test("follows the match while it is open, and keeps the focus", () => {
    open();
    tile("tank-works").focus();
    have("command-post", "coal-power-station", "ore-works", "tank-works");
    for (let i = 0; i < 20; i++) screen.update();
    expect(tile("tank-works").className).toContain("is-have");
    expect(document.activeElement).toBe(tile("tank-works"));
    expect(tile("tier:2").textContent).toContain("Research it at your headquarters");
});

test("one group alone, and a link out of it shows everything again", () => {
    open();
    find("[data-group=air]").click();
    expect(tile("tank-works")).toBeNull();
    document.querySelector(".tech-tree__cell .tech-tree__tile").click();
    find(".tech-tree__steps [data-link=tank-works]").click();
    expect(tile("tank-works")).not.toBeNull();
});

test("opens where the player was, and closes with Esc and a click outside", () => {
    open();
    tile("radar-station").click();
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(screen.isOpen()).toBe(false);
    open();
    expect(heading()).toBe("Radar Station");
    document.querySelector("#tech-tree").click();
    expect(screen.isOpen()).toBe(false);
});
