/**
 * GV102 — Deterministic catalog of 51 1950s idle-life, social & camp sprites
 * under `art/shared/n-life-*` and `art/shared/n-camp-*` for U65 / TW32.
 *
 * Covers every scene requested by Markus (29 Dec 2026):
 *   - Cards, dominoes & backgammon (separate seat sprites so 2–4 mix around tables)
 *   - Meals (mess tin, bread, soup, clothed table, picnic, canteen drink, wiping mouth)
 *   - Smoking (cigarette & pipe, match behind hand, glowing ember & thin wisp, no brands, adults only)
 *   - Flirting (grown-ups only, harmless: lean, adjust cap/hair, flower, laugh, look away, link arms, slow dance, turned down)
 *   - Sleeping (back, side, against lorry wheel, blankets, hammock; wake slow & start)
 *   - Camp (bedroll, tents for 3 sides + civilians in 3 climates, campfires 3 strengths + out, kettle, packs, stamping guard)
 *
 * 1950s first, 8 facings, `team: false` (0 `sheet.team.png`), >= 3 versions of each scene.
 */

const anim = (frames, fps = 5, loop = true) => Object.freeze({ frames, fps, loop });
const makeAnims = (obj) => Object.freeze(obj);

const CARD_ANIMS = makeAnims({
    deal: anim(2, 5),
    hold: anim(2, 2),
    slap: anim(2, 7, false),
    win: anim(2, 4),
    lose: anim(2, 3),
    throw: anim(2, 6, false)
});

const BOARD_SEAT_ANIMS = makeAnims({
    hold: anim(2, 2),
    slap: anim(2, 6, false),
    win: anim(2, 4),
    lose: anim(2, 3)
});

const MEAL_ANIMS = makeAnims({
    eat: anim(3, 5),
    drink: anim(2, 4),
    wipe: anim(2, 4, false)
});

const SMOKE_CIG_ANIMS = makeAnims({
    strike: anim(2, 5, false),
    draw: anim(2, 4),
    exhale: anim(2, 3),
    flick: anim(2, 6, false),
    tread: anim(2, 5, false)
});

const SMOKE_PIPE_ANIMS = makeAnims({
    strike: anim(2, 5, false),
    draw: anim(2, 4),
    exhale: anim(2, 3),
    tread: anim(2, 5, false)
});

const SLEEP_ANIMS = makeAnims({
    sleep: anim(2, 1.5),
    "wake-slow": anim(2, 3, false),
    "wake-start": anim(2, 6, false)
});

const TENT_ANIMS = makeAnims({
    pitch: anim(2, 4, false),
    stand: anim(1, 1),
    strike: anim(2, 4, false)
});

const FIRE_ANIMS = makeAnims({
    out: anim(1, 1),
    low: anim(2, 4),
    med: anim(2, 6),
    high: anim(2, 8)
});

const GUARD_ANIMS = makeAnims({
    stamp: anim(3, 6),
    stand: anim(2, 2),
    look: anim(2, 3)
});

const specs = [];
let nextSeed = 10201;

const add = (cfg) => {
    const [w, h] = cfg.size || [48, 48];
    specs.push(Object.freeze({
        size: Object.freeze([w, h]),
        anchor: Object.freeze(cfg.anchor || [0.5, 0.56]),
        facings: 8,
        team: false,
        ppm: cfg.ppm || (w === 64 ? 7.4 : 6.4),
        seed: nextSeed++,
        ...cfg
    }));
};

// --- A. Cards, Dominoes & Backgammon (9 sprites: 6 seat figures + 3 tabletop props) ---
add({ id: "n-life-cards-seat-crate", group: "cards", role: "cards-seat", seat: "crate", coat: "#5C684C", accent: "#424838", hat: "flatcap", skin: "#D4A686", animations: CARD_ANIMS });
add({ id: "n-life-cards-seat-chair", group: "cards", role: "cards-seat", seat: "chair", coat: "#4E5664", accent: "#3A3E48", hat: "fedora", skin: "#D8AE90", animations: CARD_ANIMS });
add({ id: "n-life-cards-seat-ground", group: "cards", role: "cards-seat", seat: "ground", coat: "#8E7A5C", accent: "#5A4E3C", hat: "kepi", skin: "#C08E68", animations: CARD_ANIMS });
add({ id: "n-life-cards-soldier-seat", group: "cards", role: "cards-seat", seat: "helmet", coat: "#4E5840", accent: "#3F4834", hat: "helmet", skin: "#D6A888", animations: CARD_ANIMS });
add({ id: "n-life-domino-seat", group: "cards", role: "domino-seat", seat: "chair", coat: "#685844", accent: "#463C30", hat: "flatcap", skin: "#D0A080", animations: BOARD_SEAT_ANIMS });
add({ id: "n-life-backgammon-seat", group: "cards", role: "backgammon-seat", seat: "chair", coat: "#C8B898", accent: "#6A5640", hat: "kufiya", skin: "#BC8C66", animations: BOARD_SEAT_ANIMS });

add({ id: "n-life-table-cards", group: "cards", role: "prop-table", prop: "cards", size: [48, 48], ppm: 8.6, anchor: [0.5, 0.56], animations: makeAnims({ idle: anim(1, 1), play: anim(2, 4) }) });
add({ id: "n-life-table-dominoes", group: "cards", role: "prop-table", prop: "dominoes", size: [48, 48], ppm: 8.6, anchor: [0.5, 0.56], animations: makeAnims({ idle: anim(1, 1), play: anim(2, 4) }) });
add({ id: "n-life-table-backgammon", group: "cards", role: "prop-table", prop: "backgammon", size: [48, 48], ppm: 8.6, anchor: [0.5, 0.56], animations: makeAnims({ idle: anim(1, 1), play: anim(2, 4) }) });

// --- B. Meals (9 sprites: 6 diners + 3 meal props) ---
add({ id: "n-life-meal-messtin", group: "meals", role: "meal", prop: "messtin", coat: "#4E5840", accent: "#3D4632", hat: "helmet", skin: "#D4A686", animations: MEAL_ANIMS });
add({ id: "n-life-meal-bread", group: "meals", role: "meal", prop: "bread", coat: "#5C5446", accent: "#3E3830", hat: "flatcap", skin: "#D6A888", animations: MEAL_ANIMS });
add({ id: "n-life-meal-soup", group: "meals", role: "meal", prop: "soup", coat: "#4B5D6B", accent: "#38424C", hat: "alpine-hat", skin: "#D8AE90", animations: MEAL_ANIMS });
add({ id: "n-life-meal-table-seat", group: "meals", role: "meal", prop: "plate", coat: "#6C4C48", accent: "#423434", hat: "none", skin: "#D8B094", animations: MEAL_ANIMS });
add({ id: "n-life-meal-picnic-seat", group: "meals", role: "meal", prop: "picnic", coat: "#6B7B58", accent: "#4A543C", hat: "sunhat", skin: "#D4A88A", animations: MEAL_ANIMS });
add({ id: "n-life-meal-soldier-drink", group: "meals", role: "meal", prop: "canteen", coat: "#A8966E", accent: "#746648", hat: "helmet", skin: "#BE8E68", animations: MEAL_ANIMS });

add({ id: "n-life-prop-table-cloth", group: "meals", role: "prop-meal", prop: "table-cloth", size: [48, 48], ppm: 8.4, anchor: [0.5, 0.56], animations: makeAnims({ idle: anim(1, 1), served: anim(2, 3) }) });
add({ id: "n-life-prop-picnic-blanket", group: "meals", role: "prop-meal", prop: "picnic-blanket", size: [64, 64], ppm: 8.8, anchor: [0.5, 0.54], animations: makeAnims({ idle: anim(1, 1), served: anim(2, 3) }) });
add({ id: "n-life-prop-field-soup-kettle", group: "meals", role: "prop-meal", prop: "soup-kettle", size: [48, 48], ppm: 8.4, anchor: [0.5, 0.56], animations: makeAnims({ idle: anim(1, 1), served: anim(2, 4) }) });

// --- C. Smoking (6 sprites: adults only, no brands, glowing ember + thin wisp) ---
add({ id: "n-life-smoke-cig-temperate", group: "smoking", role: "smoke", prop: "cig", coat: "#4E5660", accent: "#3A3E46", hat: "flatcap", skin: "#D4A686", animations: SMOKE_CIG_ANIMS });
add({ id: "n-life-smoke-cig-desert", group: "smoking", role: "smoke", prop: "cig", coat: "#D2C4A4", accent: "#7A6444", hat: "kepi", skin: "#BC8C66", animations: SMOKE_CIG_ANIMS });
add({ id: "n-life-smoke-cig-soldier", group: "smoking", role: "smoke", prop: "cig", coat: "#4E5840", accent: "#3D4632", hat: "helmet", skin: "#D6A888", animations: SMOKE_CIG_ANIMS });
add({ id: "n-life-smoke-pipe-temperate", group: "smoking", role: "smoke", prop: "pipe", coat: "#685644", accent: "#42362C", hat: "fedora", skin: "#D6AA8C", animations: SMOKE_PIPE_ANIMS });
add({ id: "n-life-smoke-pipe-alpine", group: "smoking", role: "smoke", prop: "pipe", coat: "#3B4F5C", accent: "#5E4638", hat: "alpine-hat", skin: "#D8AE90", animations: SMOKE_PIPE_ANIMS });
add({ id: "n-life-smoke-light-pair", group: "smoking", role: "smoke-pair", prop: "cig", size: [64, 64], ppm: 7.4, anchor: [0.5, 0.56], coat: "#4E5840", coat2: "#5C5446", accent: "#3D4632", hat: "helmet", hat2: "flatcap", skin: "#D4A686", animations: makeAnims({ strike: anim(2, 5, false), draw: anim(2, 4), exhale: anim(2, 3) }) });

// --- D. Flirting (6 sprites: grown-ups only, harmless) ---
add({ id: "n-life-flirt-lean-cap", group: "flirting", role: "flirt", prop: "cap", coat: "#465848", accent: "#344234", hat: "peaked-cap", skin: "#D4A686", animations: makeAnims({ lean: anim(2, 2), adjust: anim(2, 4), laugh: anim(2, 5), lookaway: anim(2, 3) }) });
add({ id: "n-life-flirt-offer-flower", group: "flirting", role: "flirt", prop: "flower", coat: "#5C5446", accent: "#3E3830", hat: "fedora", skin: "#D6A888", animations: makeAnims({ offer: anim(2, 4), laugh: anim(2, 5), turneddown: anim(2, 3) }) });
add({ id: "n-life-flirt-hair-laugh", group: "flirting", role: "flirt", prop: "dress", coat: "#8E4E56", accent: "#5E3238", hat: "none", skin: "#DAB092", animations: makeAnims({ adjust: anim(2, 4), laugh: anim(2, 5), lookaway: anim(2, 3), turneddown: anim(2, 3) }) });
add({ id: "n-life-flirt-link-arms-v1", group: "flirting", role: "flirt-pair", size: [64, 64], ppm: 7.4, anchor: [0.5, 0.56], coat: "#4E5664", coat2: "#587088", hat: "fedora", hat2: "none", skin: "#D6A888", animations: makeAnims({ link: anim(2, 4), dance: anim(3, 4), laugh: anim(2, 5) }) });
add({ id: "n-life-flirt-link-arms-v2", group: "flirting", role: "flirt-pair", size: [64, 64], ppm: 7.4, anchor: [0.5, 0.56], coat: "#4E5840", coat2: "#9A6258", hat: "peaked-cap", hat2: "none", skin: "#D8AE90", animations: makeAnims({ link: anim(2, 4), dance: anim(3, 4), laugh: anim(2, 5) }) });
add({ id: "n-life-flirt-link-arms-v3", group: "flirting", role: "flirt-pair", size: [64, 64], ppm: 7.4, anchor: [0.5, 0.56], coat: "#D2C4A4", coat2: "#6A8270", hat: "kufiya", hat2: "scarf", skin: "#BC8C66", animations: makeAnims({ link: anim(2, 4), dance: anim(3, 4), laugh: anim(2, 5) }) });

// --- E. Sleeping (6 sprites) ---
add({ id: "n-life-sleep-back", group: "sleeping", role: "sleep", pose: "back", size: [64, 64], ppm: 7.4, anchor: [0.5, 0.52], coat: "#4E5840", accent: "#3E4632", skin: "#D4A686", animations: SLEEP_ANIMS });
add({ id: "n-life-sleep-side", group: "sleeping", role: "sleep", pose: "side", size: [64, 64], ppm: 7.4, anchor: [0.5, 0.52], coat: "#685844", accent: "#463C30", skin: "#D6A888", animations: SLEEP_ANIMS });
add({ id: "n-life-sleep-wheel", group: "sleeping", role: "sleep", pose: "wheel", size: [64, 64], ppm: 7.2, anchor: [0.5, 0.54], coat: "#A8966E", accent: "#36383B", skin: "#C08E68", animations: SLEEP_ANIMS });
add({ id: "n-life-sleep-blanket-v1", group: "sleeping", role: "sleep", pose: "blanket", size: [64, 64], ppm: 7.6, anchor: [0.5, 0.52], coat: "#525C44", accent: "#7E7864", skin: "#D4A686", animations: SLEEP_ANIMS });
add({ id: "n-life-sleep-blanket-v2", group: "sleeping", role: "sleep", pose: "blanket", size: [64, 64], ppm: 7.6, anchor: [0.5, 0.52], coat: "#9A5644", accent: "#C8AA78", skin: "#D8AE90", animations: SLEEP_ANIMS });
add({ id: "n-life-sleep-hammock", group: "sleeping", role: "sleep", pose: "hammock", size: [64, 64], ppm: 6.8, anchor: [0.5, 0.54], coat: "#D4C8A8", accent: "#5E4632", skin: "#D2A284", animations: SLEEP_ANIMS });

// --- F. Camp (15 sprites: 6 tents + 3 fires + bedroll + kettle + packs + 3 stamping guards) ---
add({ id: "n-camp-tent-uncc", group: "camp", role: "tent", style: "aframe", size: [64, 64], ppm: 7.8, anchor: [0.5, 0.56], coat: "#4E5B42", accent: "#3A4430", animations: TENT_ANIMS });
add({ id: "n-camp-tent-nalf", group: "camp", role: "tent", style: "ridge", size: [64, 64], ppm: 7.8, anchor: [0.5, 0.56], coat: "#B8A072", accent: "#887450", animations: TENT_ANIMS });
add({ id: "n-camp-tent-gec", group: "camp", role: "tent", style: "pyramid", size: [64, 64], ppm: 7.6, anchor: [0.5, 0.56], coat: "#4A5662", accent: "#343E46", animations: TENT_ANIMS });
add({ id: "n-camp-tent-civ-temperate", group: "camp", role: "tent", style: "aframe", size: [64, 64], ppm: 7.8, anchor: [0.5, 0.56], coat: "#6C8462", accent: "#DFD6BE", animations: TENT_ANIMS });
add({ id: "n-camp-tent-civ-desert", group: "camp", role: "tent", style: "ridge", size: [64, 64], ppm: 7.8, anchor: [0.5, 0.56], coat: "#D8C6A2", accent: "#9C5238", animations: TENT_ANIMS });
add({ id: "n-camp-tent-civ-winter", group: "camp", role: "tent", style: "pyramid", size: [64, 64], ppm: 7.6, anchor: [0.5, 0.56], coat: "#D8DDE2", accent: "#5A6A78", animations: TENT_ANIMS });

add({ id: "n-camp-fire-v1", group: "camp", role: "fire", style: "ring", size: [48, 48], ppm: 8.6, anchor: [0.5, 0.54], animations: FIRE_ANIMS });
add({ id: "n-camp-fire-v2", group: "camp", role: "fire", style: "brick", size: [48, 48], ppm: 8.6, anchor: [0.5, 0.54], animations: FIRE_ANIMS });
add({ id: "n-camp-fire-v3", group: "camp", role: "fire", style: "tripod", size: [48, 48], ppm: 8.4, anchor: [0.5, 0.56], animations: FIRE_ANIMS });

add({ id: "n-camp-bedroll", group: "camp", role: "camp-prop", prop: "bedroll", size: [48, 48], ppm: 8.4, anchor: [0.5, 0.54], coat: "#5C6848", accent: "#8C7858", animations: makeAnims({ rolled: anim(1, 1), open: anim(1, 1) }) });
add({ id: "n-camp-kettle", group: "camp", role: "camp-prop", prop: "kettle", size: [48, 48], ppm: 8.4, anchor: [0.5, 0.56], coat: "#2E3034", accent: "#745438", animations: makeAnims({ idle: anim(1, 1), boil: anim(2, 5) }) });
add({ id: "n-camp-packs", group: "camp", role: "camp-prop", prop: "packs", size: [48, 48], ppm: 8.2, anchor: [0.5, 0.56], coat: "#6C6A4E", accent: "#4E4638", animations: makeAnims({ pile1: anim(1, 1), pile2: anim(1, 1), pile3: anim(1, 1) }) });

add({ id: "n-camp-guard-uncc", group: "camp", role: "guard", ppm: 5.8, coat: "#4A5640", accent: "#394230", hat: "helmet", skin: "#D4A686", animations: GUARD_ANIMS });
add({ id: "n-camp-guard-nalf", group: "camp", role: "guard", ppm: 5.8, coat: "#A8946C", accent: "#746646", hat: "helmet", skin: "#C08E68", animations: GUARD_ANIMS });
add({ id: "n-camp-guard-gec", group: "camp", role: "guard", ppm: 5.8, coat: "#424E5A", accent: "#2F3842", hat: "alpine-hat", skin: "#D8AE90", animations: GUARD_ANIMS });

export const IDLE_LIFE_SPECS = Object.freeze(specs);

export function spriteJsonForIdleLife(spec) {
    return {
        size: [...spec.size],
        anchor: [...spec.anchor],
        facings: spec.facings,
        team: false,
        animations: Object.fromEntries(
            Object.entries(spec.animations).map(([name, cfg]) => [name, { ...cfg }])
        )
    };
}
