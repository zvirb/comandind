/**
 * GV22 — Deterministic catalog of 39 posters, leaflets, banners, painted slogans,
 * enamel shop signs, and lit rooftop advertisement under `art/shared/<id>/` for TW11.
 *
 * All wording is read from `public/locales/en/propaganda-signs.json` at render time.
 * Zero team colour (`team: false`) on every sprite.
 */

const SIDES = [
    { prefix: "a", key: "uncc" },
    { prefix: "b", key: "nalf" },
    { prefix: "c", key: "gec" }
];

const entries = [];
let seed = 2201;

// 24 posters: 8 per side, each with whole / torn / pasted-over animations
for (const side of SIDES) {
    for (let i = 1; i <= 8; i++) {
        const num = String(i).padStart(2, "0");
        entries.push(Object.freeze({
            id: `${side.prefix}-prop-poster-${num}`,
            kind: "poster",
            side: side.key,
            index: i - 1,
            size: Object.freeze([48, 64]),
            anchor: Object.freeze([0.5, 0.85]),
            facings: 1,
            team: false,
            seed: seed++,
            animations: Object.freeze({
                "pasted-over": Object.freeze({ frames: 1, fps: 1, loop: true }),
                torn: Object.freeze({ frames: 1, fps: 1, loop: true }),
                whole: Object.freeze({ frames: 1, fps: 1, loop: true })
            })
        }));
    }
}

// 6 leaflets: falling (4 frames) and lying (1 frame) per side
for (const side of SIDES) {
    entries.push(Object.freeze({
        id: `${side.prefix}-prop-leaflets-falling`,
        kind: "leaflets-falling",
        side: side.key,
        size: Object.freeze([48, 48]),
        anchor: Object.freeze([0.5, 0.5]),
        facings: 1,
        team: false,
        seed: seed++,
        animations: Object.freeze({
            idle: Object.freeze({ frames: 4, fps: 6, loop: true })
        })
    }));
    entries.push(Object.freeze({
        id: `${side.prefix}-prop-leaflets-lying`,
        kind: "leaflets-lying",
        side: side.key,
        size: Object.freeze([48, 48]),
        anchor: Object.freeze([0.5, 0.5]),
        facings: 1,
        team: false,
        seed: seed++,
        animations: Object.freeze({
            idle: Object.freeze({ frames: 1, fps: 1, loop: true })
        })
    }));
}

// 3 street banners (2-frame gentle wind flutter)
for (const side of SIDES) {
    entries.push(Object.freeze({
        id: `${side.prefix}-prop-banner`,
        kind: "banner",
        side: side.key,
        size: Object.freeze([96, 48]),
        anchor: Object.freeze([0.5, 0.85]),
        facings: 1,
        team: false,
        seed: seed++,
        animations: Object.freeze({
            idle: Object.freeze({ frames: 2, fps: 3, loop: true })
        })
    }));
}

// 3 painted slogans (transparent wall overlay)
for (const side of SIDES) {
    entries.push(Object.freeze({
        id: `${side.prefix}-prop-slogan`,
        kind: "slogan",
        side: side.key,
        size: Object.freeze([80, 40]),
        anchor: Object.freeze([0.5, 0.5]),
        facings: 1,
        team: false,
        seed: seed++,
        animations: Object.freeze({
            idle: Object.freeze({ frames: 1, fps: 1, loop: true })
        })
    }));
}

// 3 Geneva commercial signs: 2 enamel shop signs + 1 lit roof advertisement
entries.push(Object.freeze({
    id: "c-prop-enamel-sign-1",
    kind: "enamel-sign",
    side: "gec",
    index: 0,
    size: Object.freeze([64, 48]),
    anchor: Object.freeze([0.5, 0.85]),
    facings: 1,
    team: false,
    seed: seed++,
    animations: Object.freeze({
        idle: Object.freeze({ frames: 1, fps: 1, loop: true })
    })
}));
entries.push(Object.freeze({
    id: "c-prop-enamel-sign-2",
    kind: "enamel-sign",
    side: "gec",
    index: 1,
    size: Object.freeze([64, 48]),
    anchor: Object.freeze([0.5, 0.85]),
    facings: 1,
    team: false,
    seed: seed++,
    animations: Object.freeze({
        idle: Object.freeze({ frames: 1, fps: 1, loop: true })
    })
}));
entries.push(Object.freeze({
    id: "c-prop-roof-ad-lit",
    kind: "roof-ad-lit",
    side: "gec",
    size: Object.freeze([96, 64]),
    anchor: Object.freeze([0.5, 0.9]),
    facings: 1,
    team: false,
    seed: seed++,
    animations: Object.freeze({
        idle: Object.freeze({ frames: 2, fps: 2, loop: true })
    })
}));

export const PROPAGANDA_SIGN_SPECS = Object.freeze(entries);

export function spriteJsonForPropagandaSign(spec) {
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
