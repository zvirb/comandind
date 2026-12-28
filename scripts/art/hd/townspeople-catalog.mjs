/**
 * TW07 — Deterministic catalog of all 86 1950s townspeople, chores, events,
 * fire brigade, and civilian vehicle sprites under `art/shared/`.
 *
 * Strictly 1947–1956 period look, zero weapons/helmets on civilians,
 * zero team colour (`team: false`), zero real-world brands.
 * 2050 counterparts wait on QA11 per TW07 spec item 6.
 */

const PERSON_ANIMS = Object.freeze({
    walk: Object.freeze({ frames: 4, fps: 8, loop: true }),
    run: Object.freeze({ frames: 4, fps: 12, loop: true }),
    "stand-talk": Object.freeze({ frames: 2, fps: 2.4, loop: true }),
    sit: Object.freeze({ frames: 2, fps: 1.5, loop: true }),
    carry: Object.freeze({ frames: 4, fps: 7, loop: true }),
    "crouch-peek": Object.freeze({ frames: 2, fps: 2.0, loop: true }),
    "cheer-wave": Object.freeze({ frames: 4, fps: 6, loop: true }),
    "throw-hat": Object.freeze({ frames: 4, fps: 7, loop: false }),
    fall: Object.freeze({ frames: 4, fps: 8, loop: false })
});

const VEH_ANIMS = Object.freeze({
    parked: Object.freeze({ frames: 1, fps: 1, loop: true }),
    driving: Object.freeze({ frames: 4, fps: 10, loop: true }),
    crashed: Object.freeze({ frames: 1, fps: 1, loop: true }),
    burnt: Object.freeze({ frames: 1, fps: 1, loop: true })
});

const PEOPLE_SPECS = [
    // Desert (12)
    { id: "n-town-person-galabeya-man-desert", climate: "desert", age: "adult", garment: "robe", hat: "kufiya", coat: "#D8C9AE", accent: "#A99272", skin: "#BA8A65", seed: 7101 },
    { id: "n-town-person-fez-merchant-desert", climate: "desert", age: "adult", garment: "suit", hat: "fez", coat: "#6E5A48", accent: "#8C2D2D", skin: "#C2926C", seed: 7102 },
    { id: "n-town-person-cotton-worker-desert", climate: "desert", age: "adult", garment: "shirt", hat: "cap", coat: "#C8C1B2", accent: "#6B5D4A", skin: "#B5825E", seed: 7103 },
    { id: "n-town-person-scarf-woman-desert", climate: "desert", age: "adult", garment: "dress", hat: "headscarf", coat: "#3E6278", accent: "#D4C4A8", skin: "#C49570", seed: 7104 },
    { id: "n-town-person-abaya-woman-desert", climate: "desert", age: "adult", garment: "robe", hat: "headscarf", coat: "#34373D", accent: "#5E5850", skin: "#BC8C66", seed: 7105 },
    { id: "n-town-person-market-woman-desert", climate: "desert", age: "adult", garment: "dress", hat: "headscarf", coat: "#9E4D3B", accent: "#DFCBA6", skin: "#BC8964", seed: 7106 },
    { id: "n-town-person-desert-boy-desert", climate: "desert", age: "child", garment: "shirt", hat: "none", coat: "#CBB898", accent: "#5C4D3C", skin: "#C59470", seed: 7107 },
    { id: "n-town-person-desert-girl-desert", climate: "desert", age: "child", garment: "dress", hat: "headscarf", coat: "#4D8278", accent: "#DFD1B4", skin: "#C59470", seed: 7108 },
    { id: "n-town-person-elder-bearded-desert", climate: "desert", age: "elder", garment: "robe", hat: "turban", coat: "#DDD5C4", accent: "#8C7D68", skin: "#B0815C", seed: 7109 },
    { id: "n-town-person-elder-woman-desert", climate: "desert", age: "elder", garment: "robe", hat: "headscarf", coat: "#4B4440", accent: "#9E8D78", skin: "#B88A65", seed: 7110 },
    { id: "n-town-person-imam-robe-desert", climate: "desert", age: "adult", garment: "robe", hat: "turban", coat: "#2D3B44", accent: "#E4DCC8", skin: "#BC8C68", seed: 7111 },
    { id: "n-town-person-coptic-priest-desert", climate: "desert", age: "adult", garment: "robe", hat: "cleric-cap", coat: "#25262B", accent: "#56585E", skin: "#C49572", seed: 7112 },

    // Temperate (12)
    { id: "n-town-person-flatcap-man-temperate", climate: "temperate", age: "adult", garment: "coat", hat: "flatcap", coat: "#6F685B", accent: "#45423E", skin: "#D6A888", seed: 7201 },
    { id: "n-town-person-suit-clerk-temperate", climate: "temperate", age: "adult", garment: "suit", hat: "fedora", coat: "#48505A", accent: "#8A8D92", skin: "#D8AC8E", seed: 7202 },
    { id: "n-town-person-overalls-worker-temperate", climate: "temperate", age: "adult", garment: "overalls", hat: "cap", coat: "#415A72", accent: "#8E8473", skin: "#D0A080", seed: 7203 },
    { id: "n-town-person-coat-woman-temperate", climate: "temperate", age: "adult", garment: "dress", hat: "cloche", coat: "#7C4648", accent: "#C8BBA4", skin: "#DAB092", seed: 7204 },
    { id: "n-town-person-dress-woman-temperate", climate: "temperate", age: "adult", garment: "dress", hat: "sunhat", coat: "#4C7564", accent: "#DDD4BE", skin: "#D8AE90", seed: 7205 },
    { id: "n-town-person-apron-housewife-temperate", climate: "temperate", age: "adult", garment: "apron", hat: "headscarf", coat: "#6A7C8E", accent: "#ECE6D8", skin: "#DAB092", seed: 7206 },
    { id: "n-town-person-school-boy-temperate", climate: "temperate", age: "child", garment: "shirt", hat: "cap", coat: "#4E5F72", accent: "#7E7262", skin: "#DAB092", seed: 7207 },
    { id: "n-town-person-school-girl-temperate", climate: "temperate", age: "child", garment: "dress", hat: "none", coat: "#725568", accent: "#E4DDD0", skin: "#DAB092", seed: 7208 },
    { id: "n-town-person-elder-man-cane-temperate", climate: "temperate", age: "elder", garment: "coat", hat: "fedora", coat: "#565148", accent: "#3B3732", skin: "#CCA082", seed: 7209 },
    { id: "n-town-person-elder-woman-shawl-temperate", climate: "temperate", age: "elder", garment: "dress", hat: "headscarf", coat: "#5C5B66", accent: "#A89E8E", skin: "#CEA488", seed: 7210 },
    { id: "n-town-person-parish-priest-temperate", climate: "temperate", age: "adult", garment: "robe", hat: "none", coat: "#24262B", accent: "#ECECEC", skin: "#D4A688", seed: 7211 },
    { id: "n-town-person-rabbi-hat-temperate", climate: "temperate", age: "adult", garment: "coat", hat: "fedora", coat: "#23252A", accent: "#E6E4DC", skin: "#D2A486", seed: 7212 },

    // Alpine (12)
    { id: "n-town-person-loden-man-alpine", climate: "alpine", age: "adult", garment: "coat", hat: "alpine-hat", coat: "#485948", accent: "#6B543D", skin: "#D6A88A", seed: 7301 },
    { id: "n-town-person-suspenders-farmer-alpine", climate: "alpine", age: "adult", garment: "overalls", hat: "alpine-hat", coat: "#5E5042", accent: "#D8D2C4", skin: "#D2A284", seed: 7302 },
    { id: "n-town-person-railway-worker-alpine", climate: "alpine", age: "adult", garment: "coat", hat: "cap", coat: "#32445A", accent: "#B83A32", skin: "#D6A888", seed: 7303 },
    { id: "n-town-person-dirndl-woman-alpine", climate: "alpine", age: "adult", garment: "apron", hat: "none", coat: "#6C3B40", accent: "#E8E0CE", skin: "#DAB092", seed: 7304 },
    { id: "n-town-person-wool-cardigan-woman-alpine", climate: "alpine", age: "adult", garment: "dress", hat: "headscarf", coat: "#7C6A52", accent: "#4E463C", skin: "#D8AE90", seed: 7305 },
    { id: "n-town-person-dairy-woman-alpine", climate: "alpine", age: "adult", garment: "apron", hat: "headscarf", coat: "#4E6874", accent: "#ECE8DC", skin: "#D6AA8C", seed: 7306 },
    { id: "n-town-person-alpine-boy-alpine", climate: "alpine", age: "child", garment: "overalls", hat: "alpine-hat", coat: "#5D5244", accent: "#D4CCBC", skin: "#DAB092", seed: 7307 },
    { id: "n-town-person-alpine-girl-alpine", climate: "alpine", age: "child", garment: "apron", hat: "none", coat: "#4B6E5C", accent: "#EAE2D4", skin: "#DAB092", seed: 7308 },
    { id: "n-town-person-alpine-elder-man-alpine", climate: "alpine", age: "elder", garment: "coat", hat: "alpine-hat", coat: "#4E584A", accent: "#6B5640", skin: "#CEA284", seed: 7309 },
    { id: "n-town-person-alpine-elder-woman-alpine", climate: "alpine", age: "elder", garment: "dress", hat: "headscarf", coat: "#4E4742", accent: "#9E9282", skin: "#CEA488", seed: 7310 },
    { id: "n-town-person-mountain-pastor-alpine", climate: "alpine", age: "adult", garment: "robe", hat: "fedora", coat: "#2A2C30", accent: "#ECECEC", skin: "#D4A688", seed: 7311 },
    { id: "n-town-person-nun-habit-alpine", climate: "alpine", age: "adult", garment: "robe", hat: "habit", coat: "#26282E", accent: "#EDEBE6", skin: "#D8AE90", seed: 7312 },

    // Winter (12)
    { id: "n-town-person-greatcoat-man-winter", climate: "winter", age: "adult", garment: "coat", hat: "ushanka", coat: "#434A52", accent: "#6E655A", skin: "#D8AE92", seed: 7401 },
    { id: "n-town-person-ushanka-worker-winter", climate: "winter", age: "adult", garment: "coat", hat: "ushanka", coat: "#5C544B", accent: "#3B3732", skin: "#D2A68A", seed: 7402 },
    { id: "n-town-person-scarf-clerk-winter", climate: "winter", age: "adult", garment: "coat", hat: "fedora", coat: "#3E4A56", accent: "#8C3C3A", skin: "#D8AE92", seed: 7403 },
    { id: "n-town-person-fur-collar-woman-winter", climate: "winter", age: "adult", garment: "coat", hat: "cloche", coat: "#5B3E44", accent: "#A89680", skin: "#DCBAA0", seed: 7404 },
    { id: "n-town-person-babushka-woman-winter", climate: "winter", age: "adult", garment: "coat", hat: "headscarf", coat: "#546056", accent: "#9C463B", skin: "#D8B094", seed: 7405 },
    { id: "n-town-person-wool-coat-woman-winter", climate: "winter", age: "adult", garment: "coat", hat: "headscarf", coat: "#46586C", accent: "#C8C0B2", skin: "#DCBAA0", seed: 7406 },
    { id: "n-town-person-winter-boy-winter", climate: "winter", age: "child", garment: "coat", hat: "ushanka", coat: "#4B6274", accent: "#9C463B", skin: "#DCBAA0", seed: 7407 },
    { id: "n-town-person-winter-girl-winter", climate: "winter", age: "child", garment: "coat", hat: "headscarf", coat: "#884A4E", accent: "#E0D6C4", skin: "#DCBAA0", seed: 7408 },
    { id: "n-town-person-winter-elder-man-winter", climate: "winter", age: "elder", garment: "coat", hat: "ushanka", coat: "#42464A", accent: "#888078", skin: "#CFA48A", seed: 7409 },
    { id: "n-town-person-winter-elder-woman-winter", climate: "winter", age: "elder", garment: "coat", hat: "headscarf", coat: "#48484E", accent: "#8C8278", skin: "#D2A88E", seed: 7410 },
    { id: "n-town-person-winter-cleric-winter", climate: "winter", age: "adult", garment: "robe", hat: "cleric-cap", coat: "#24262A", accent: "#B8B8BE", skin: "#D6AA8E", seed: 7411 },
    { id: "n-town-person-winter-sister-winter", climate: "winter", age: "adult", garment: "robe", hat: "habit", coat: "#292C34", accent: "#EDEBE6", skin: "#D8AE92", seed: 7412 }
];

const CHORE_KINDS = [
    "mower", "washing", "wash-car", "sweep", "paint-fence",
    "shovel-snow", "umbrella", "market-seller", "baker", "postman", "milk-cart"
];

const EVENT_KINDS = [
    "wedding-bride", "wedding-groom", "wedding-guest", "petals",
    "dancers", "band", "funeral-group", "children-ball"
];

const VEHICLE_SPECS = [
    { kind: "bicycle", size: 48, body: "#4A5860" },
    { kind: "motor-scooter", size: 48, body: "#6E8E88" },
    { kind: "car-1", size: 64, body: "#4E6A7C" },
    { kind: "car-2", size: 64, body: "#7A4842" },
    { kind: "car-3", size: 64, body: "#5C6E58" },
    { kind: "car-4", size: 64, body: "#B8A98E" },
    { kind: "taxi", size: 64, body: "#D4A838" },
    { kind: "delivery-van", size: 64, body: "#6D7A84" },
    { kind: "tractor", size: 64, body: "#9E4438" },
    { kind: "wedding-car", size: 64, body: "#E6E1D4" },
    { kind: "police-car", size: 64, body: "#2D3642" },
    { kind: "horse-cart", size: 64, body: "#846444" },
    { kind: "bus", size: 96, body: "#9C463B" },
    { kind: "farm-truck", size: 96, body: "#5D6B52" },
    { kind: "tow-truck", size: 96, body: "#C28B34" }
];

export const TOWNSPEOPLE_SPECS = Object.freeze([
    // 48 climate townspeople
    ...PEOPLE_SPECS.map((p) => Object.freeze({
        ...p,
        category: "people",
        size: Object.freeze([48, 48]),
        anchor: Object.freeze([0.5, 0.72]),
        facings: 8,
        team: false,
        animations: PERSON_ANIMS
    })),
    // 11 chores & work
    ...CHORE_KINDS.map((kind, i) => Object.freeze({
        id: `n-town-chore-${kind}`,
        category: "chores",
        kind,
        size: Object.freeze([64, 64]),
        anchor: Object.freeze([0.5, 0.70]),
        facings: 4,
        team: false,
        seed: 7501 + i,
        animations: Object.freeze({ work: Object.freeze({ frames: 4, fps: 7, loop: true }) })
    })),
    // 9 events (8 single-anim + drunk w/ 4 anims)
    ...EVENT_KINDS.map((kind, i) => Object.freeze({
        id: `n-town-event-${kind}`,
        category: "events",
        kind,
        size: Object.freeze([64, 64]),
        anchor: Object.freeze([0.5, 0.70]),
        facings: 4,
        team: false,
        seed: 7601 + i,
        animations: Object.freeze({ event: Object.freeze({ frames: 4, fps: 7, loop: true }) })
    })),
    Object.freeze({
        id: "n-town-event-drunk",
        category: "events",
        kind: "drunk",
        size: Object.freeze([64, 64]),
        anchor: Object.freeze([0.5, 0.70]),
        facings: 4,
        team: false,
        seed: 7699,
        animations: Object.freeze({
            stagger: Object.freeze({ frames: 4, fps: 6, loop: true }),
            sing: Object.freeze({ frames: 4, fps: 6, loop: true }),
            sit: Object.freeze({ frames: 2, fps: 2, loop: true }),
            "hug-lamp": Object.freeze({ frames: 4, fps: 5, loop: true })
        })
    }),
    // 3 fire brigade
    Object.freeze({
        id: "n-town-fire-engine",
        category: "fire",
        kind: "fire-engine",
        size: Object.freeze([96, 96]),
        anchor: Object.freeze([0.5, 0.62]),
        facings: 8,
        team: false,
        seed: 7701,
        animations: Object.freeze({
            parked: Object.freeze({ frames: 1, fps: 1, loop: true }),
            driving: Object.freeze({ frames: 4, fps: 10, loop: true }),
            "ladder-up": Object.freeze({ frames: 4, fps: 6, loop: true }),
            crashed: Object.freeze({ frames: 1, fps: 1, loop: true }),
            burnt: Object.freeze({ frames: 1, fps: 1, loop: true })
        })
    }),
    Object.freeze({
        id: "n-town-fire-hand-pump",
        category: "fire",
        kind: "fire-hand-pump",
        size: Object.freeze([64, 64]),
        anchor: Object.freeze([0.5, 0.66]),
        facings: 8,
        team: false,
        seed: 7702,
        animations: Object.freeze({
            parked: Object.freeze({ frames: 1, fps: 1, loop: true }),
            pumping: Object.freeze({ frames: 4, fps: 8, loop: true }),
            crashed: Object.freeze({ frames: 1, fps: 1, loop: true }),
            burnt: Object.freeze({ frames: 1, fps: 1, loop: true })
        })
    }),
    Object.freeze({
        id: "n-town-fireman",
        category: "fire",
        kind: "fireman",
        size: Object.freeze([48, 48]),
        anchor: Object.freeze([0.5, 0.72]),
        facings: 8,
        team: false,
        seed: 7703,
        animations: Object.freeze({
            "run-hose": Object.freeze({ frames: 4, fps: 10, loop: true }),
            spray: Object.freeze({ frames: 4, fps: 8, loop: true }),
            "chop-door": Object.freeze({ frames: 4, fps: 8, loop: true }),
            "roll-hose": Object.freeze({ frames: 4, fps: 6, loop: true })
        })
    }),
    // 15 civilian vehicles
    ...VEHICLE_SPECS.map((v, i) => Object.freeze({
        id: `n-town-veh-${v.kind}`,
        category: "vehicles",
        kind: v.kind,
        body: v.body,
        size: Object.freeze([v.size, v.size]),
        anchor: Object.freeze([0.5, v.size === 48 ? 0.68 : 0.62]),
        facings: 8,
        team: false,
        seed: 7801 + i,
        animations: VEH_ANIMS
    }))
]);

export const TOWNSPEOPLE_BY_ID = Object.freeze(
    Object.fromEntries(TOWNSPEOPLE_SPECS.map((s) => [s.id, s]))
);

export function spriteJsonForTownAsset(spec) {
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
