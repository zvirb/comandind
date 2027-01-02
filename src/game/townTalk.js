/**
 * What people in a town say, from what is really so in this match (VO12). Rules: docs/gameplay/what-people-say.md.
 *
 * Every line names the fact that it needs, so nobody says what isn't true here. Nothing in this file changes the match:
 * the player hears it or not, and the match stays the same. Pure logic, no PIXI or DOM.
 */
import { conditionOf } from "../map/smallThings.js";
import { createOpinionsState, requestOpinionLine } from "./opinions.js";
import { needsMedicine } from "./winByTheCure.js";

/** Shares of a full store: below the first a town is short of food, from the second on it has plenty. */
const FOOD = Object.freeze({ short: 0.3, plenty: 0.6 });
/** From this much trust on, either way, people speak about a side. */
const SIDE_TRUST = 15;
const NIGHT = Object.freeze({ from: 20, to: 6 });

const line = (id, topic, needs, text) => Object.freeze({ id, topic, needs, text, channel: "street" });

/** `{side}` is who the listener plays. */
export const STREET_LINES = Object.freeze([
    line("st-empty-1", "food", "isOutOfFood", "There is nothing left in the store. Nothing."),
    line("st-empty-2", "food", "isOutOfFood", "I told the children we eat tomorrow."),
    line("st-empty-3", "food", "isOutOfFood", "The baker has locked the door. What would he sell?"),
    line("st-short-1", "food", "isShortOfFood", "Three hours in the queue. For this!"),
    line("st-short-2", "food", "isShortOfFood", "Soup again, and thinner than yesterday."),
    line("st-short-3", "food", "isShortOfFood", "You can see the floor of the store already."),
    line("st-plenty-1", "food", "hasPlentyOfFood", "Fresh loaves at the baker's before noon."),
    line("st-plenty-2", "food", "hasPlentyOfFood", "Second helpings! When did we last have those?"),
    line("st-plenty-3", "food", "hasPlentyOfFood", "The store is full. I went to look twice."),
    line("st-dark-1", "light", "isDark", "Candles again until the wire is mended."),
    line("st-dark-2", "light", "isDark", "I press the switch every evening. You never know."),
    line("st-lit-1", "light", "isLitAtNight", "Look at that, every window lit."),
    line("st-lit-2", "light", "isLitAtNight", "I read until midnight. Just because I could."),
    line("st-like-1", "side", "trustsSide", "{side}? They have been decent to us."),
    line("st-like-2", "side", "trustsSide", "My mother waves at {side} now. My mother!"),
    line("st-dislike-1", "side", "distrustsSide", "{side}? I cross the street."),
    line("st-dislike-2", "side", "distrustsSide", "Don't talk to me about {side}."),
    line("st-danger-1", "shelling", "isUnderFire", "Get inside. Now."),
    line("st-danger-2", "shelling", "isUnderFire", "I count the seconds after the whistle. You do too."),
    line("st-broken-1", "home", "hasBrokenThings", "Look at this mess. Who drives like that?"),
    line("st-broken-2", "home", "hasBrokenThings", "Right through it. They didn't even slow down."),
    line("st-water-1", "dirt", "lacksWater", "No tap in the house. I carry every drop."),
    line("st-water-2", "dirt", "lacksWater", "Two buckets, four flights of stairs. Every morning."),
    line("st-rain-1", "weather", "isRaining", "My knee said rain. My knee is never wrong."),
    line("st-snow-1", "weather", "isSnowing", "Snow on the step again. I only just swept."),
    line("st-sand-1", "weather", "isSandy", "Sand in the bread, sand in the bed."),
    line("st-sun-1", "weather", "isSunny", "A day like this, and I have to work."),
    line("st-cure-1", "rescue", "waitsForMedicine", "They say there is a medicine. When does it come here?")
]);

/** How townspeople call the sides. */
export const SIDE_NAMES = Object.freeze({ factionA: "the UN", factionB: "the Front", factionC: "Geneva" });

/** What a town needs most, by what the player sees when they ask. The first that holds counts. */
const NEEDS = Object.freeze([
    ["isUnderFire", "safety", "needs the shooting to stop."],
    ["isOutOfFood", "food", "needs food: the store is empty. Goods trucks can bring some."],
    ["isShortOfFood", "food", "needs food: {food} of {foodCapacity} left. Goods trucks can bring some."],
    ["isDark", "light", "needs light. A power line near the town brings it."],
    ["waitsForMedicine", "medicine", "needs your medicine. Goods trucks can bring it."],
    ["lacksWork", "jobs", "needs work for its people."],
    ["lacksHomes", "homes", "needs homes: some families have no roof."],
    ["lacksWater", "water", "needs water in its houses. So far they fetch it."]
]);

/**
 * What is so in this town now, as the people there know it, and as `opinions.js` reads it. Whatever has no fact in the
 * match is left out.
 */
export function townFacts(match, town, { side, hour = 12, weather = "sunny" } = {}) {
    const food = Math.max(0, town.food ?? 0);
    const share = food / Math.max(1, town.foodCapacity ?? 1);
    const trust = town.trust?.[side] ?? 0;
    const missing = town.moodState?.streetMoods?.["main-street"]?.missingNeeds ?? [];
    const isUnderFire = town.reactionState?.mode === "danger";
    const isNight = hour >= NIGHT.from || hour < NIGHT.to;
    const things = match.smallThings;
    return {
        food: Math.floor(food), foodCapacity: Math.round(town.foodCapacity ?? 0),
        isOutOfFood: food < 1,
        isShortOfFood: food >= 1 && share < FOOD.short,
        hasPlentyOfFood: share >= FOOD.plenty,
        isDark: town.lit === false,
        isLitAtNight: town.lit !== false && town.lightsOn !== false && isNight,
        trustsSide: trust >= SIDE_TRUST,
        distrustsSide: trust <= -SIDE_TRUST,
        isUnderFire,
        hasBrokenThings: Boolean(things) && Object.keys(things.changed).some(
            (place) => things.places[place]?.[4] === town.id && conditionOf(things, place) === "flat"
        ),
        lacksWater: missing.includes("water"),
        lacksWork: missing.includes("work"),
        lacksHomes: missing.includes("roof"),
        waitsForMedicine: needsMedicine(match, side, town.id),
        isRaining: weather === "rain", isSnowing: weather === "snow", isSandy: weather === "storm", isSunny: weather === "sunny" && !isNight
    };
}

/** The one thing that this town needs most: `{need, text}`. */
export function townNeed(facts) {
    const found = NEEDS.find(([fact]) => facts[fact]);
    if (!found) return { need: null, text: "needs nothing right now." };
    return { need: found[1], text: found[2].replace("{food}", facts.food).replace("{foodCapacity}", facts.foodCapacity) };
}

/** Strongest first: danger, then hunger and dark, then everything else in turn. */
const urgencyOf = ({ needs }) => (needs === "isUnderFire" ? 3 : ["isOutOfFood", "isShortOfFood", "isDark"].includes(needs) ? 2 : 1);

/** After this many times without anything new to say, people start over. */
const SILENCES = 10;

/** Remembers what was said, so that nobody repeats it soon. It belongs to the listener and isn't part of the match. */
export class StreetTalk {
    constructor() {
        this.opinions = createOpinionsState();
        this.turn = 0;
        this.silences = 0;
    }

    /** The next thing that somebody in this town says, or null when all that is true was said lately. */
    next(town, facts, options) {
        const said = this.pick(town, facts, options);
        this.silences = said ? 0 : this.silences + 1;
        if (this.silences >= SILENCES) {
            this.silences = 0;
            this.opinions.recentLineIds = [];
        }
        return said;
    }

    pick(town, facts, { sideName = "those soldiers" } = {}) {
        const lines = STREET_LINES.filter(({ needs }) => facts[needs]);
        if (facts.isUnderFire) return this.say(town, lines.filter(({ needs }) => needs === "isUnderFire"), sideName);
        // Every second line may be about anything, so that a hungry town talks about more than bread
        this.turn += 1;
        const urgent = lines.filter((entry) => urgencyOf(entry) === 2);
        const others = lines.filter((entry) => urgencyOf(entry) === 1);
        const [first, second] = this.turn % 2 === 1 ? [urgent, others] : [others, urgent];
        return this.say(town, first, sideName) ?? this.say(town, second, sideName);
    }

    say(town, lines, sideName) {
        const said = requestOpinionLine(this.opinions, { subjectId: town.id, lines });
        if (!said) return null;
        const text = said.text.replace("{side}", sideName);
        return { lineId: said.lineId, topic: said.topic, text: text[0].toUpperCase() + text.slice(1) };
    }
}
