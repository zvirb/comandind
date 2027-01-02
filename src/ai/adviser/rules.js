/**
 * Advice without a model (LL05): what a good player would see first in the same facts. Each step is
 * `{ do: "make" | "research" | "dig" | "place" | "look" | "tip", id?, place?, say, with }`; the texts stand in adviser.json.
 */

const MOST_STEPS = 3;
/** With fewer fighters than this a side can't stop a raid; it grows with time. */
const fightersWanted = (minutes) => Math.min(20, 3 + minutes * 1.5);

export function ruleAdvice(facts) {
    const steps = [];
    const open = new Map(facts.options.filter(({ unlocked }) => unlocked).map((item) => [item.id, item]));
    const has = (id) => Boolean(id && (facts.buildings[id] > 0 || facts.queued.includes(id)));
    const add = (step) => {
        if (steps.length < MOST_STEPS && !steps.some((other) => other.do === step.do && other.id === step.id && other.say === step.say)) steps.push({ with: {}, ...step });
    };
    /** One more of a building that is open and not on its way. */
    const make = (id, say, more = {}) => {
        if (id && open.has(id) && !facts.queued.includes(id)) add({ do: "make", id, say, with: { name: open.get(id).name, ...more } });
    };
    const { power, refinery, barracks, factory, radar, turret } = facts.roles;

    if (!facts.hasYard) return [{ do: "tip", say: "unpack", with: {} }];
    if (facts.ready.length > 0) add({ do: "place", say: "place", with: { name: facts.ready[0] } });
    if (!has(power)) make(power, "firstPower");
    else if (facts.power.used > facts.power.made * 0.9) make(power, "lowPower", { used: facts.power.used, made: facts.power.made });

    for (const { resource, help, title } of facts.shortages) {
        const pit = facts.pits[resource];
        if (resource === "power" || (pit && facts.minesOnWay > 0)) continue; // above, or on its way
        if (pit) {
            add(digStep(facts, resource, "dig"));
            if (!facts.idleMine) make(facts.mineUnit, "mineFor", { resource });
        } else add({ do: "tip", say: "shortage", with: { title, help } });
    }
    if (!has(refinery)) make(refinery, "firstRefinery");
    if (!has(barracks)) make(barracks, "firstBarracks");
    if (!has(factory)) make(factory, "firstFactory");
    if (facts.enemiesInSight > facts.fighters) make(turret, "outnumbered", { count: facts.enemiesInSight, own: facts.fighters });
    if (facts.fighters < fightersWanted(facts.minutes)) {
        const [fighter] = [...open.values()].filter(({ category, id, fights }) => category === "unit" && fights && id !== facts.mineUnit).sort((a, b) => worth(b, facts) - worth(a, facts));
        if (fighter) make(fighter.id, "fewFighters", { own: facts.fighters });
    }
    if (facts.next?.canStart && !facts.research && affordable(facts.next.costs, facts.stocks)) add({ do: "research", id: String(facts.next.tier), say: "research", with: { tier: facts.next.tier } });
    if (!has(radar)) make(radar, "radar");
    if (!has(turret)) make(turret, "firstTurret");
    for (const resource of facts.minesOnWay > 0 ? [] : Object.keys(facts.pits)) if (!steps.some(({ id }) => id === resource)) add(digStep(facts, resource, "freePit"));
    if (facts.knownEnemies === 0 && facts.fighters > 0) add({ do: "tip", say: "scout" });
    if (steps.length === 0) add({ do: "tip", say: "attack" });
    return steps;
}

/** To the nearest free pit: with a mobile mine that waits, or else just a look at it. */
export function digStep({ pits, idleMine }, resource, say) {
    const { tiles, direction, x, y } = pits[resource];
    return { do: idleMine ? "dig" : "look", id: resource, place: { x, y }, ...(say && { say }), with: { resource, tiles, direction } };
}

const affordable = (costs, stocks) => Object.entries(costs).every(([id, amount]) => (stocks[id] ?? 0) >= amount);
const price = ({ costs }) => Object.values(costs).reduce((sum, amount) => sum + amount, 0);
/** The strongest that the side can pay now; what it can't pay comes last, the cheapest first. */
const worth = (item, facts) => (affordable(item.costs, facts.stocks) ? price(item) : -price(item));
