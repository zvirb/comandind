/**
 * Overhear what townspeople say (VO03).
 *
 * Pure deterministic module (zero DOM, PIXI, Math.random, or bare JSON imports).
 * Selects at most one nearby townsperson conversation at close zoom, lowers or
 * silences chatter near distrusted soldiers, calls out warmly to liked ones,
 * plays event-specific lines (`wedding`, `market`, `funeral`, `alarm`), links
 * speaker clicks to the town's TRUE top need, and respects the `talk` setting
 * (`often` | `seldom` | `off`).
 */

export const OVERHEAR_RULES = Object.freeze({
    minZoom: 1.4,
    baseRadiusTiles: 8,
    liaisonRadiusBonusTiles: 5, // TW11 Liaison Officer hears more conversations
    soldierNearRadiusTiles: 5,
    likedTrustThreshold: 60,
    distrustedTrustThreshold: 25,
    settings: Object.freeze(["often", "seldom", "off"]),
    settingIntervalSec: Object.freeze({ often: 6, seldom: 18, off: Infinity })
});

export const EVENT_LINES = Object.freeze({
    wedding: Object.freeze(["Bells at the church — let them have a quiet day!", "Save a ribbon for the bride."]),
    market: Object.freeze(["Fresh loaves at the corner stall!", "Mind the baskets, trucks coming through."]),
    funeral: Object.freeze(["Hats off until the procession passes.", "Rest easy, neighbour."]),
    alarm: Object.freeze(["Down to the cellars, quickly!", "Shut the shutters and stay inside!"])
});

const CAUSE_HINTS = Object.freeze({
    food: "The bakery shelves are bare — a food truck would help.",
    light: "No lamps after dusk — get the power back on.",
    water: "The well queue is stretching down the lane.",
    safety: "Nobody feels safe with raids this close.",
    medicine: "The clinic is out of bandages and medicine.",
    jobs: "Too many hands idle at the square this morning."
});

function distSq(ax, ay, bx, by) {
    const dx = (bx || 0) - (ax || 0);
    const dy = (by || 0) - (ay || 0);
    return dx * dx + dy * dy;
}

/** Pick at most one overheard conversation near the center of the camera view. */
export function selectOverheardConversation({
    zoom = 1.0,
    cameraX = 0,
    cameraY = 0,
    talkSetting = "often",
    elapsedSinceLastSec = 999,
    speakers = [],
    soldiers = [],
    townTrust = 50,
    townEvent = null,
    topNeed = "food",
    hasLiaisonOfficer = false
} = {}) {
    const setting = OVERHEAR_RULES.settings.includes(talkSetting) ? talkSetting : "often";
    if (setting === "off") return null;
    if (zoom < OVERHEAR_RULES.minZoom) return null;

    const minInterval = hasLiaisonOfficer
        ? OVERHEAR_RULES.settingIntervalSec[setting] * 0.6
        : OVERHEAR_RULES.settingIntervalSec[setting];
    if (elapsedSinceLastSec < minInterval) return null;

    const radius = OVERHEAR_RULES.baseRadiusTiles + (hasLiaisonOfficer ? OVERHEAR_RULES.liaisonRadiusBonusTiles : 0);
    const radiusSq = radius * radius;

    let nearest = null;
    let bestDSq = Infinity;
    for (let i = 0; i < speakers.length; i++) {
        const sp = speakers[i];
        if (!sp) continue;
        const d2 = distSq(cameraX, cameraY, sp.x, sp.y);
        if (d2 <= radiusSq && d2 < bestDSq) {
            bestDSq = d2;
            nearest = sp;
        }
    }
    if (!nearest) return null;

    // Check nearby soldiers of liked vs distrusted sides.
    const nearRadiusSq = OVERHEAR_RULES.soldierNearRadiusTiles * OVERHEAR_RULES.soldierNearRadiusTiles;
    const soldierNear = soldiers.find((s) => s && distSq(nearest.x, nearest.y, s.x, s.y) <= nearRadiusSq) || null;
    const trustVal = Number(townTrust) || 0;

    if (soldierNear && trustVal < OVERHEAR_RULES.distrustedTrustThreshold) {
        return {
            speakerId: nearest.id,
            name: nearest.name || "Townsperson",
            trade: nearest.trade || "resident",
            kind: "silenced",
            volume: 0.15,
            silenced: true,
            callout: false,
            caption: "...",
            screenX: nearest.x - cameraX,
            screenY: nearest.y - cameraY,
            trueCause: topNeed
        };
    }

    if (soldierNear && trustVal >= OVERHEAR_RULES.likedTrustThreshold) {
        return {
            speakerId: nearest.id,
            name: nearest.name || "Townsperson",
            trade: nearest.trade || "resident",
            kind: "callout",
            volume: 1.0,
            silenced: false,
            callout: true,
            caption: "Glad you're here — come share a cup of tea!",
            screenX: nearest.x - cameraX,
            screenY: nearest.y - cameraY,
            trueCause: topNeed
        };
    }

    const eventPool = townEvent && EVENT_LINES[townEvent] ? EVENT_LINES[townEvent] : null;
    const caption = eventPool
        ? eventPool[Math.abs(Math.trunc(Number(nearest.seed) || 0)) % eventPool.length]
        : (CAUSE_HINTS[topNeed] || CAUSE_HINTS.food);

    return {
        speakerId: nearest.id,
        name: nearest.name || "Townsperson",
        trade: nearest.trade || "resident",
        kind: nearest.partnerId ? "pair" : (eventPool ? townEvent : "solo"),
        volume: 0.65,
        silenced: false,
        callout: false,
        caption,
        screenX: nearest.x - cameraX,
        screenY: nearest.y - cameraY,
        trueCause: topNeed
    };
}

/** Clicking a talking townsperson reveals their name, trade, and true hint. */
export function inspectSpeaker(speaker, { topNeed = "food" } = {}) {
    if (!speaker) return null;
    return {
        speakerId: speaker.id,
        name: speaker.name || "Townsperson",
        trade: speaker.trade || "resident",
        trueCause: topNeed,
        onMindHint: CAUSE_HINTS[topNeed] || CAUSE_HINTS.food
    };
}
