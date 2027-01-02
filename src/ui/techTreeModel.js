/**
 * The technology tree of a side (UI101): every building, unit and ability it can
 * have in this match, what each one needs first, where it is made, and what it
 * opens. Everything comes from the game data and from the rules that the build
 * menu itself asks (ecs/building/techTree.js), so the two can't disagree.
 *
 * `buildTechTree` is what never changes during a match, `techTreeStates` what the
 * side has reached. Plain logic, no DOM.
 */

import { producerCapabilityForUnit, resolveForFaction, rosterForFaction } from "../data/gameData.js";
import { findUnitForFaction, hasBuildingCapability } from "../data/capabilities.js";
import { needsSea } from "../data/matchArt.js";
import { BuildingComponent, UnitComponent } from "../ecs/Component.js";
import { buildTimeMs } from "../ecs/building/BaseBuildingSystem.js";
import { isPartDefinition } from "../ecs/building/BuildingParts.js";
import { SUPERWEAPON_META, isSuperweaponBuildingDef } from "../ecs/combat/SuperweaponSystem.js";
import { ATTACK_KITS } from "../ecs/economy/VehicleConversionSystem.js";
import { TIERS, hasResearchedTier, missingBuildings, missingResearchTier, ownedBuildings, tierBuildings, tierSpec } from "../ecs/building/techTree.js";
import { FARM_TIERS } from "../game/resources.js";
import { tierTimeOf } from "../game/setEnd.js";
import { upgradesFor } from "../game/upgrades.js";
import { isDefence } from "./cardKinds.js";

export const TREE_GROUPS = Object.freeze([
    { id: "buildings", label: "Buildings" },
    { id: "defences", label: "Defences" },
    { id: "infantry", label: "Infantry" },
    { id: "vehicles", label: "Vehicles" },
    { id: "air", label: "Aircraft" },
    { id: "ships", label: "Ships" },
    { id: "abilities", label: "Abilities" }
].map(Object.freeze));

const GROUP_OF_MAKER = Object.freeze({
    "build-infantry": "infantry", "build-vehicles": "vehicles", "build-air": "air", "build-naval": "ships"
});

/** "UNCC Tank Works" -> "Tank Works". The whole tree is one side's, so its name says nothing there. */
export const nameWithoutSide = (name) => String(name ?? "").replace(/^(UNCC|NALF|GEC)\s+/, "");

export const tierNodeId = (tier) => `tier:${tier}`;
const abilityId = (id) => `ability:${id}`;

/**
 * What a side can ever have on this map.
 *
 * @param {object} options
 * @param {string} options.faction
 * @param {Map<string, object>} options.buildingDefs
 * @param {Map<string, object>} options.unitDefs
 * @param {object} options.rules
 * @param {boolean} [options.sea] - whether the map has a sea for ships
 * @param {boolean} [options.superweapons]
 * @param {number} [options.tierTime] - factor on the time of the research
 * @returns {{ faction: string, nodes: Map<string, object>, techTiers: object, resolve: (role: string) => string|null }}
 */
export function buildTechTree({ faction, buildingDefs, unitDefs, rules, sea = true, superweapons = true, tierTime = 1 }) {
    const { techTiers } = rules;
    const nodes = new Map();
    const building = (id) => resolveForFaction(id, "buildings", faction, buildingDefs);
    const fits = (def) => sea || !needsSea(def.id, def);
    const roster = rosterForFaction(buildingDefs, faction, "buildings").filter(fits)
        .filter((def) => superweapons || !isSuperweaponBuildingDef(def, def.id, buildingDefs, faction));
    const yards = roster.filter(({ id }) => hasBuildingCapability(id, "headquarters", buildingDefs)).map(({ id }) => id);
    const add = (node) => nodes.set(node.id, {
        itemId: null, def: null, text: "", costs: {}, seconds: 0, rule: { tier: 1, prerequisites: [] }, makers: [], partOf: [], ...node
    });

    for (const def of roster) {
        const isYard = yards.includes(def.id);
        if (!isYard && def.buildMenu === false) continue;
        const builder = isYard ? findUnitForFaction(unitDefs, faction, "builder") : null;
        add({
            id: def.id, itemId: def.id, kind: "building", def, name: nameWithoutSide(def.name), text: def.description ?? "",
            group: isDefence(def, buildingDefs) ? "defences" : "buildings",
            costs: isYard ? {} : def.costs ?? {}, seconds: isYard ? 0 : buildTimeMs(def) / 1000,
            rule: isYard ? { tier: 1, prerequisites: [] } : def,
            isYard, makers: isYard ? [builder?.id].filter(Boolean) : yards,
            partOf: isPartDefinition(def) ? def.partOf.map(building).filter(Boolean) : []
        });
    }
    for (const def of rosterForFaction(unitDefs, faction, "units")) {
        if (def.buildMenu === false || !fits(def)) continue;
        const capability = producerCapabilityForUnit(def);
        add({
            id: def.id, itemId: def.id, kind: "unit", def, name: nameWithoutSide(def.name), text: def.description ?? "",
            group: GROUP_OF_MAKER[capability], costs: def.costs ?? {}, seconds: buildTimeMs(def) / 1000, rule: def,
            makers: roster.filter(({ id, buildMenu }) => buildMenu !== false && hasBuildingCapability(id, capability, buildingDefs)).map(({ id }) => id)
        });
    }
    for (const node of abilitiesOf({ faction, roster, unitDefs, buildingDefs, rules, sea, yards, building })) add({ kind: "ability", group: "abilities", ...node });
    for (const tier of TIERS.slice(1)) {
        const { buildings, seconds, costs } = tierSpec(techTiers, tier);
        add({
            id: tierNodeId(tier), kind: "tier", group: null, tier, researches: tier, name: `Tier ${tier} research`, costs, seconds: Math.round(seconds * tierTime),
            text: `Opens everything in the Tier ${tier} column that you have the buildings for.`,
            rule: { tier: tier - 1, prerequisites: buildings }, makers: yards
        });
    }

    for (const node of nodes.values()) {
        node.needs = [...new Set((node.rule.prerequisites ?? []).map(building).filter((id) => id && id !== node.id))];
    }
    // The tier to research before it can be had, also because of what it needs
    const tiers = new Map();
    const tierOf = (id) => {
        if (tiers.has(id)) return tiers.get(id);
        const node = nodes.get(id);
        tiers.set(id, node?.rule.tier ?? 1); // a circle in the data must not hang the game
        const tier = Math.max(node?.rule.tier ?? 1, ...(node?.needs ?? []).map(tierOf));
        tiers.set(id, tier);
        return tier;
    };
    // How many buildings stand one after the other before it: the headquarters first, then what it opens
    const depths = new Map();
    const depthOf = (id) => {
        if (depths.has(id)) return depths.get(id);
        depths.set(id, 0);
        const node = nodes.get(id);
        depths.set(id, node?.isYard ? 0 : 1 + Math.max(0, ...(node?.needs ?? []).map(depthOf)));
        return depths.get(id);
    };
    for (const node of nodes.values()) {
        if (node.kind !== "tier") node.tier = tierOf(node.id);
        node.depth = depthOf(node.id);
    }
    for (const node of nodes.values()) {
        const all = [...nodes.values()].filter(({ id }) => id !== node.id);
        node.makes = node.isYard ? [] : all.filter(({ kind, makers }) => kind !== "building" && makers.includes(node.id)).map(({ id }) => id);
        node.opens = (node.kind === "tier"
            ? all.filter(({ kind, tier }) => kind !== "tier" && tier === node.tier)
            : all.filter(({ needs }) => needs.includes(node.id))
        ).map(({ id }) => id).filter((id) => !node.makes.includes(id));
    }
    return { faction, nodes, techTiers, resolve: building };
}

/** What a side can do once it has something, besides building and training. */
function abilitiesOf({ faction, roster, unitDefs, buildingDefs, rules, sea, yards, building }) {
    const withCapability = (capability) => roster.filter(({ id, buildMenu }) => buildMenu !== false && hasBuildingCapability(id, capability, buildingDefs)).map(({ id }) => id);
    const list = upgradesFor(rules, faction).map((upgrade) => ({
        id: abilityId(upgrade.id), itemId: upgrade.id, upgrade: upgrade.id, pictureId: building(upgrade.prerequisites?.[0] ?? "rail-station"), name: upgrade.name, text: upgrade.text,
        costs: upgrade.costs, seconds: upgrade.buildTime, rule: upgrade, makers: yards
    }));
    for (const [kind, line] of Object.entries(rules.lines ?? {})) {
        if (line.ground === "water" && !sea) continue;
        const ends = [...new Set(line.ends.map(building).filter(Boolean))];
        list.push({
            id: abilityId(kind), pictureId: kind, name: line.name, makers: ends,
            text: `Joins two places over up to ${line.maxTiles} tiles. Lay it with the button on the card of one of its ends.`,
            rule: { tier: 1, prerequisites: buildingDefs.get(line.post)?.prerequisites ?? [] } // as BaseBuildingSystem.missingForLine asks
        });
    }
    const radars = withCapability("radar");
    if (radars.length > 0) {
        list.push({
            id: abilityId("radar-map"), pictureId: radars[0], name: "Radar and big map", makers: radars, rule: { tier: 1, prerequisites: ["radar"] },
            text: "Shows the map in the corner, and the whole battlefield when you open it."
        });
    }
    if (rules.supply?.airDrop) {
        list.push({
            id: abilityId("air-drop"), pictureId: building("airfield"), name: "Air drop of fuel", costs: rules.supply.airDrop.cost,
            makers: [...new Set([...yards, ...withCapability("build-air")])], rule: { tier: 1, prerequisites: ["hq"] },
            text: "A plane drops a crate of fuel where you want it. An airfield makes the wait shorter."
        });
    }
    const farm = building("farm");
    for (const level of farm ? [2, 3] : []) {
        list.push({
            id: abilityId(`farm-${level}`), pictureId: farm, name: `Farm level ${level}: ${FARM_TIERS[level].name}`, costs: FARM_TIERS[level].upgradeCost ?? {},
            makers: [farm], rule: { tier: 1, prerequisites: ["farm"] },
            text: `More food from one farm. Improve it on the card of the farm${level > 2 ? ", after level 2" : ""}.`
        });
    }
    const mine = findUnitForFaction(unitDefs, faction, "mobile-mine");
    (rules.mining?.levels ?? []).forEach((level, index) => {
        if (index === 0 || !mine) return;
        list.push({
            id: abilityId(`mine-${index + 1}`), pictureId: mine.id, name: `Mine level ${index + 1}: ${level.name}`, costs: level.costs, seconds: level.seconds,
            makers: [mine.id], rule: { tier: level.tier ?? index + 1, prerequisites: [] }, onlyResearch: true, // as BaseBuildingSystem.digDeeper asks
            text: `A mine digs ${level.output} times as much as at first. Order it on the card of an unpacked mine.`
        });
    });
    const kits = Object.values(ATTACK_KITS).filter(({ chassis }) => unitDefs.get(chassis)?.factions?.includes(faction));
    if (kits.length > 0) {
        list.push({
            id: abilityId("attack-kits"), pictureId: kits[0].chassis, name: "Attack kits for cars and vans", makers: withCapability("build-vehicles"),
            rule: { tier: 1, prerequisites: ["factory"] },
            text: `Turns an ordinary vehicle into a weapon, near this building: ${kits.map(({ name }) => name).join(", ")}.`
        });
    }
    for (const weapon of Object.values(SUPERWEAPON_META)) {
        if (weapon.faction !== faction || !roster.some(({ id }) => id === weapon.buildingId)) continue;
        list.push({
            id: abilityId(weapon.id), pictureId: weapon.buildingId, name: `${weapon.name} strike`, makers: [weapon.buildingId],
            rule: { tier: 1, prerequisites: [weapon.buildingId] },
            text: "The strongest blow of your side. It charges by itself; then choose the target."
        });
    }
    return list;
}

/** What the side has reached, read from the running match. */
export function readTechFacts(base, side) {
    const faction = base.factionOf(side);
    const counts = new Map();
    for (const entity of base.world.entities) {
        if (!entity.active) continue;
        const building = entity.getComponent(BuildingComponent);
        const owner = building ?? entity.getComponent(UnitComponent);
        if (!owner || (owner.playerId ?? owner.faction) !== side || building?.constructing || building?.selling) continue;
        const id = building?.buildingType ?? owner.unitType;
        counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    return {
        faction,
        owned: ownedBuildings(base.entities, side, base.buildingDefs),
        counts,
        researched: [...base.researchedTiersOf(side)],
        research: base.researchOf(side),
        upgrades: [...(base.match.upgrades?.[side] ?? [])]
    };
}

/** The tree of the side in this match. */
export function techTreeOfMatch(base, side) {
    return buildTechTree({
        faction: base.factionOf(side), buildingDefs: base.buildingDefs, unitDefs: base.unitDefs, rules: base.rules,
        sea: base.hasMapSea(), superweapons: base.match?.superweapons !== false, tierTime: tierTimeOf(base.match)
    });
}

const has = (facts, id) => facts.owned.has(id) || facts.counts.has(id);

/**
 * How far the side is with every node.
 * - `have`: the building stands, or the research is done
 * - `open`: it can be made or used now
 * - `locked`: `missing` lists the buildings, `missingTier` the research that come first
 *
 * @returns {Map<string, { state: "have"|"open"|"locked", missing: string[], missingTier: number|null, count: number, working: boolean }>}
 */
export function techTreeStates(tree, facts) {
    const states = new Map();
    for (const node of tree.nodes.values()) {
        const count = facts.counts.get(node.itemId) ?? 0;
        const tierDone = node.kind === "tier" && hasResearchedTier(facts.researched, node.tier);
        const missing = tierDone || node.onlyResearch ? []
            : [...new Set(missingBuildings({ prerequisites: [], ...node.rule }, tree.techTiers, facts.owned).map(tree.resolve).filter(Boolean))];
        if (node.kind !== "building" && node.makers.length > 0 && !node.makers.some((id) => has(facts, id)) && !missing.includes(node.makers[0])) {
            missing.push(node.makers[0]);
        }
        const missingTier = missingResearchTier(node.rule, facts.researched);
        const isHad = tierDone || (node.kind === "building" && count > 0) || Boolean(node.upgrade && facts.upgrades.includes(node.upgrade));
        states.set(node.id, {
            state: isHad ? "have" : missing.length === 0 && missingTier === null ? "open" : "locked",
            missing, missingTier, count,
            working: node.kind === "tier" && facts.research?.tier === node.tier
        });
    }
    return states;
}

/**
 * Everything that comes before a node, first things first, and the node itself
 * last. Each step is a link: `{ id, done }`.
 */
export function stepsTo(tree, states, targetId) {
    const steps = [];
    const seen = new Set();
    const visit = (id) => {
        const node = tree.nodes.get(id);
        if (!node || seen.has(id)) return;
        seen.add(id);
        // Research tier 3 asks for tier 2 first; a building of tier 3 for the research of tier 3
        for (const tier of TIERS.slice(1)) if (tier <= (node.rule.tier ?? 1)) visit(tierNodeId(tier));
        for (const need of node.needs) visit(need);
        if (node.kind !== "building") {
            if (!node.makers.some((maker) => seen.has(maker))) visit(node.makers[0]);
        }
        const { state, count } = states.get(id);
        steps.push({ id, done: state === "have" || (node.kind === "unit" && count > 0) });
    };
    visit(targetId);
    return steps;
}

/** The buildings of the research of a tier, for the head of its column. */
export const tierNeeds = (tree, tier) => tierBuildings(tree.techTiers, tier).map(tree.resolve).filter(Boolean);
