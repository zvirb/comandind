/**
 * GV104 — Deterministic catalog of 30 1950s townspeople-who-gather sprites
 * under `art/shared/n-gather-<id>/` for TW35 / TW42 / TW44
 * (`docs/gameplay/play-as-civilians.md`).
 *
 * 10 groups × 3 regional/load variants, all 8 facings, `team: false`,
 * strictly 1947–1956 realistic clothes (nobody ragged or comic),
 * zero weapons, zero red cross/crescent.
 */

const REGIONS = [
    ["temperate", "#4B5D4A", "#6E5238", "flatcap", "#D6A888"],
    ["desert", "#D2C4A4", "#7C6444", "kufiya", "#BC8C66"],
    ["alpine", "#3B4F5C", "#5E4638", "alpine-hat", "#D8AE90"]
];

const specs = [];
let seed = 10401;

const addRegional = (role, size, ppm, animations) => {
    for (const [region, coat, accent, hat, skin] of REGIONS) {
        specs.push(Object.freeze({
            id: `n-gather-${role}-${region}`,
            group: role,
            role,
            region,
            size: Object.freeze([size, size]),
            anchor: Object.freeze([0.5, 0.56]),
            facings: 8,
            ppm,
            coat,
            accent,
            hat,
            skin,
            team: false,
            seed: seed++,
            animations: Object.freeze(
                Object.fromEntries(Object.entries(animations).map(([k, v]) => [k, Object.freeze(v)]))
            )
        }));
    }
};

addRegional("woodcutter", 48, 6.8, {
    walk: { frames: 4, fps: 8, loop: true },
    work: { frames: 4, fps: 7, loop: true },
    plant: { frames: 4, fps: 6, loop: true },
    stand: { frames: 2, fps: 2, loop: true }
});
addRegional("quarryman", 48, 6.8, {
    walk: { frames: 4, fps: 8, loop: true },
    work: { frames: 4, fps: 7, loop: true },
    barrow: { frames: 4, fps: 7, loop: true },
    stand: { frames: 2, fps: 2, loop: true }
});
addRegional("miner", 48, 7.0, {
    walk: { frames: 4, fps: 8, loop: true },
    work: { frames: 4, fps: 7, loop: true },
    sooty: { frames: 2, fps: 2, loop: true },
    wash: { frames: 4, fps: 6, loop: true }
});
addRegional("pit-rescue", 64, 7.6, {
    walk: { frames: 4, fps: 8, loop: true },
    work: { frames: 4, fps: 6, loop: true },
    stand: { frames: 2, fps: 2, loop: true }
});
addRegional("road-crew", 48, 6.8, {
    walk: { frames: 4, fps: 8, loop: true },
    work: { frames: 4, fps: 7, loop: true },
    rake: { frames: 4, fps: 7, loop: true },
    stand: { frames: 2, fps: 2, loop: true }
});
addRegional("brick-passer", 48, 7.0, {
    walk: { frames: 4, fps: 8, loop: true },
    work: { frames: 4, fps: 7, loop: true },
    chip: { frames: 4, fps: 7, loop: true },
    stand: { frames: 2, fps: 2, loop: true }
});

// Rag-and-bone handcarts (empty / half / full)
for (const [load, coat] of [["empty", "#6D5B48"], ["half", "#5E4F40"], ["full", "#4F4236"]]) {
    specs.push(Object.freeze({
        id: `n-gather-rag-handcart-${load}`,
        group: "rag-handcart",
        role: "rag-handcart",
        region: load,
        load,
        size: Object.freeze([64, 64]),
        anchor: Object.freeze([0.5, 0.70]),
        facings: 8,
        ppm: 8.6,
        coat,
        accent: "#8A6640",
        hat: "flatcap",
        skin: "#D4A686",
        team: false,
        seed: seed++,
        animations: Object.freeze({
            parked: Object.freeze({ frames: 1, fps: 1, loop: true }),
            push: Object.freeze({ frames: 4, fps: 7, loop: true }),
            work: Object.freeze({ frames: 4, fps: 6, loop: true })
        })
    }));
}

addRegional("fisher", 48, 6.8, {
    walk: { frames: 4, fps: 8, loop: true },
    cast: { frames: 4, fps: 6, loop: true },
    mend: { frames: 4, fps: 6, loop: true },
    stand: { frames: 2, fps: 2, loop: true }
});
addRegional("gardener", 48, 6.6, {
    walk: { frames: 4, fps: 8, loop: true },
    hoe: { frames: 4, fps: 7, loop: true },
    fruit: { frames: 4, fps: 6, loop: true },
    yoke: { frames: 4, fps: 7, loop: true }
});
addRegional("family", 64, 7.6, {
    walk: { frames: 4, fps: 7, loop: true },
    wait: { frames: 2, fps: 2, loop: true },
    wave: { frames: 4, fps: 6, loop: true },
    cart: { frames: 4, fps: 7, loop: true }
});

export const GATHER_PEOPLE_SPECS = Object.freeze(specs);

export function spriteJsonForGatherPerson(spec) {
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
