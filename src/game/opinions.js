/**
 * VO01 — Opinions: one read-only source of mood and topics for radio, townspeople and soldiers.
 *
 * Lives outside the match's deterministic simulation state so muted players stay
 * completely in sync with unmuted players. Computed lazily only when requested.
 * Pure ESM (zero bare `.json` imports, zero DOM/PIXI deps).
 */

export const NO_REPEAT_WINDOW = 20;

export const OPINION_TOPICS = Object.freeze([
    "food",
    "light",
    "prices",
    "side",
    "soldiers",
    "shelling",
    "rescue",
    "dirt",
    "weather",
    "new-weapon",
    "battle",
    "prisoners",
    "work",
    "home",
    "animals",
    "football"
]);

export const ROLE_TOPIC_WEIGHTS = Object.freeze({
    baker: { food: 2.0, prices: 1.8, light: 1.2 },
    farmer: { weather: 2.0, animals: 1.8, food: 1.4 },
    recruit: { home: 2.0, battle: 1.6, work: 1.6, football: 1.3 },
    doctor: { dirt: 2.0, shelling: 1.8, rescue: 1.5 },
    citizen: {}
});

const SAMPLE_LINES = Object.freeze([
    { id: "food-bad-1", topic: "food", mood: "bad", channel: "street", text: "Three hours in the queue. For this!" },
    { id: "food-bad-2", topic: "food", mood: "very-bad", channel: "radio", text: "Bread is scarce today and tempers are short." },
    { id: "food-good-1", topic: "food", mood: "good", channel: "street", text: "Fresh loaves at the baker's before noon." },
    { id: "light-bad-1", topic: "light", mood: "bad", channel: "street", text: "Candles again tonight until the wire is mended." },
    { id: "light-good-1", topic: "light", mood: "good", channel: "radio", text: "The lights on the harbour are back." },
    { id: "prices-bad-1", topic: "prices", mood: "bad", channel: "street", text: "Flour costs twice what it did last week." },
    { id: "prices-good-1", topic: "prices", mood: "good", channel: "street", text: "Fair prices at the market today." },
    { id: "side-bad-1", topic: "side", mood: "bad", channel: "street", text: "They built a wall right through my cousin's garden." },
    { id: "side-good-1", topic: "side", mood: "good", channel: "soldier", text: "They wave at us now. Last month they threw cabbages." },
    { id: "soldiers-good-1", topic: "soldiers", mood: "good", channel: "street", text: "The lads on the corner kept quiet all night." },
    { id: "soldiers-bad-1", topic: "soldiers", mood: "bad", channel: "street", text: "Heavy boots down our lane at three in the morning." },
    { id: "shelling-bad-1", topic: "shelling", mood: "very-bad", channel: "street", text: "I count the seconds after the whistle. You do too." },
    { id: "shelling-good-1", topic: "shelling", mood: "good", channel: "radio", text: "A quiet night with no sirens heard." },
    { id: "rescue-good-1", topic: "rescue", mood: "very-good", channel: "street", text: "That tall one carried my mother out." },
    { id: "rescue-good-2", topic: "rescue", mood: "good", channel: "radio", text: "The square is still singing after the rescue." },
    { id: "dirt-bad-1", topic: "dirt", mood: "bad", channel: "radio", text: "Doctors ask you to keep windows shut." },
    { id: "dirt-good-1", topic: "dirt", mood: "good", channel: "street", text: "Clean air after the rain washed the roofs." },
    { id: "weather-bad-1", topic: "weather", mood: "bad", channel: "soldier", text: "Mud. Of course there's mud." },
    { id: "weather-good-1", topic: "weather", mood: "good", channel: "street", text: "Fine breeze off the valley this morning." },
    { id: "new-weapon-bad-1", topic: "new-weapon", mood: "bad", channel: "radio", text: "Rumours of heavier guns heard along the ridge.", requiresVisibleEvent: true },
    { id: "battle-bad-1", topic: "battle", mood: "bad", channel: "radio", text: "Heavy fighting was heard in the north." },
    { id: "battle-good-1", topic: "battle", mood: "good", channel: "soldier", text: "Held the line and everyone came back." },
    { id: "prisoners-neutral-1", topic: "prisoners", mood: "neutral", channel: "radio", text: "They are fed and may write home." },
    { id: "work-bad-1", topic: "work", mood: "bad", channel: "soldier", text: "No sleep and double shifts on the spades." },
    { id: "work-good-1", topic: "work", mood: "good", channel: "street", text: "Good pay at the depot this week." },
    { id: "home-good-1", topic: "home", mood: "good", channel: "soldier", text: "It's plum season at home." },
    { id: "home-bad-1", topic: "home", mood: "bad", channel: "street", text: "Half the street misses their roof." },
    { id: "animals-good-1", topic: "animals", mood: "good", channel: "street", text: "The village chickens scattered clean past the lorry." },
    { id: "football-good-1", topic: "football", mood: "good", channel: "street", text: "Two crates in the lane and a crowd till dusk." }
]);

export function scoreToMood(score) {
    if (score <= -55) return "very-bad";
    if (score <= -20) return "bad";
    if (score >= 55) return "very-good";
    if (score >= 20) return "good";
    return "neutral";
}

function clamp(v, lo = -100, hi = 100) {
    const n = Math.max(lo, Math.min(hi, Math.round(v)));
    return n === 0 ? 0 : n;
}

/**
 * Create an opinion state living strictly outside the match simulation state.
 */
export function createOpinionsState(options = {}) {
    return {
        version: 1,
        muted: Boolean(options.muted),
        recentLineIds: [],
        lastComputedAtSec: 0,
        topicScoresBySubject: {},
        customLines: Array.isArray(options.customLines) ? [...options.customLines] : []
    };
}

/**
 * Compute topic scores lazily from what the game already knows, with time decay
 * and role sensitivity (baker -> flour/prices, farmer -> weather/animals, recruit -> sleep/home).
 */
export function computeSubjectOpinions(snapshot = {}, { role = "citizen", elapsedSinceEventSec = 0 } = {}) {
    const decay = Math.exp(-Math.max(0, Number(elapsedSinceEventSec) || 0) / 1800);
    const weights = ROLE_TOPIC_WEIGHTS[role] || ROLE_TOPIC_WEIGHTS.citizen;
    const w = (topic) => weights[topic] || 1;

    const raw = {
        food: ((Number(snapshot.foodSupply) || 0) - 50) * 1.4,
        light: snapshot.powerOn === false ? -65 : 40,
        prices: -((Number(snapshot.priceIndex) || 100) - 100) * 1.2,
        side: (Number(snapshot.trust) || 0) * 1.6,
        soldiers: (Number(snapshot.soldierConduct) || 0) * 1.4,
        shelling: -(Number(snapshot.recentShells) || 0) * 18 + (snapshot.quietMinutes ? Math.min(40, snapshot.quietMinutes * 2) : 0),
        rescue: (Number(snapshot.recentRescues) || 0) * 30,
        dirt: -(Number(snapshot.pollution) || 0) * 1.2 + 25,
        weather: snapshot.weather === "storm" || snapshot.weather === "rain" ? -30 : snapshot.weather === "sunny" ? 30 : 0,
        "new-weapon": snapshot.newWeaponSeenByListener ? -25 : 0,
        battle: (Number(snapshot.battleResult) || 0) * 35,
        prisoners: (Number(snapshot.prisonersTreatedWell) ? 15 : -10),
        work: (Number(snapshot.moraleEM05) || 0) * 1.5,
        home: (Number(snapshot.homesIntactRatio ?? 1) - 0.5) * 100,
        animals: Number(snapshot.animalsSafe ?? 1) > 0 ? 30 : -20,
        football: snapshot.quietMinutes >= 15 ? 35 : 0
    };

    const result = {};
    for (const topic of OPINION_TOPICS) {
        const score = clamp(raw[topic] * w(topic) * decay);
        result[topic] = { score, mood: scoreToMood(score) };
    }
    return result;
}

/**
 * Request a spoken/caption line for a speaker (radio, street, soldier).
 * - Never reveals secrets or unspotted enemy information.
 * - Never repeats a line used within the last 20 lines.
 * - Safe to call when muted: does not mutate match simulation state.
 */
export function requestOpinionLine(opinionsState, request = {}) {
    if (opinionsState.muted) {
        return null;
    }
    const subjectId = request.subjectId || "town-1";
    const snapshot = request.snapshot || {};

    // Never leak hidden enemy army facts
    if (request.topic === "new-weapon" && !snapshot.newWeaponSeenByListener) {
        return null;
    }
    if (snapshot.isSecretForListener) {
        return null;
    }

    const opinions = computeSubjectOpinions(snapshot, {
        role: request.role || "citizen",
        elapsedSinceEventSec: request.elapsedSinceEventSec || 0
    });
    opinionsState.topicScoresBySubject[subjectId] = opinions;
    opinionsState.lastComputedAtSec = Number(request.nowSec) || opinionsState.lastComputedAtSec;

    // Lines that the caller has already checked against the match (townTalk.js): only the repeat rule is left
    const checked = request.lines ?? null;
    const allLines = checked ?? [...SAMPLE_LINES, ...opinionsState.customLines];
    const recent = new Set(opinionsState.recentLineIds.slice(-NO_REPEAT_WINDOW));
    const desiredTopic = request.topic || null;
    const desiredChannel = request.channel || null;

    const eligible = allLines.filter((line) => {
        if (recent.has(line.id)) return false;
        if (checked) return true;
        if (desiredTopic && line.topic !== desiredTopic) return false;
        if (desiredChannel && line.channel !== desiredChannel) return false;
        if (line.requiresVisibleEvent && !snapshot.newWeaponSeenByListener) return false;
        const tMood = opinions[line.topic]?.mood || "neutral";
        if (line.mood === tMood) return true;
        // Soft mood adjacency match when exact line pool is small
        if (desiredTopic && line.topic === desiredTopic) {
            const neg = (m) => m === "bad" || m === "very-bad";
            const pos = (m) => m === "good" || m === "very-good";
            return (neg(line.mood) && neg(tMood)) || (pos(line.mood) && pos(tMood));
        }
        return false;
    });

    if (eligible.length === 0) return null;

    const picked = eligible[0];
    opinionsState.recentLineIds.push(picked.id);
    if (opinionsState.recentLineIds.length > NO_REPEAT_WINDOW * 2) {
        opinionsState.recentLineIds = opinionsState.recentLineIds.slice(-NO_REPEAT_WINDOW * 2);
    }
    return {
        lineId: picked.id,
        subjectId,
        topic: picked.topic,
        mood: opinions[picked.topic].mood,
        score: opinions[picked.topic].score,
        channel: picked.channel,
        text: picked.text
    };
}

/**
 * Migrate old saves that predate VO01 cleanly.
 */
export function migrateOpinionsState(saved) {
    if (!saved || typeof saved !== "object") {
        return createOpinionsState();
    }
    return {
        version: 1,
        muted: Boolean(saved.muted),
        recentLineIds: Array.isArray(saved.recentLineIds) ? [...saved.recentLineIds] : [],
        lastComputedAtSec: Number(saved.lastComputedAtSec) || 0,
        topicScoresBySubject: saved.topicScoresBySubject && typeof saved.topicScoresBySubject === "object"
            ? { ...saved.topicScoresBySubject }
            : {},
        customLines: Array.isArray(saved.customLines) ? [...saved.customLines] : []
    };
}

export function serializeOpinionsState(state) {
    return JSON.stringify(migrateOpinionsState(state));
}

export function deserializeOpinionsState(raw) {
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    return migrateOpinionsState(parsed);
}
