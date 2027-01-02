/**
 * GV27 — Single source of truth catalog for C23 and WL01–WL20 battlefield details:
 * burning diesel pipes & oil slicks, squad dog, saplings & hedge (4 stages),
 * bucket chain, signposts & turning soldier, messenger pigeon & basket,
 * surrender & fenced holding camp, dam (whole/cracked/broken) + wave + debris,
 * wells & oasis, breakdowns (steam, flat tyre, thrown track) & repair crew,
 * tide flats, trophy, and small memorial.
 *
 * Strictly 1950s period look, Cherenkovite-canon safe, no blood, no mutants, no walking machines.
 * Pure data & helpers: zero DOM, zero PIXI, safe in Node/Jest/browsers.
 */

export const GV27_GROUPS = Object.freeze([
    Object.freeze({
        id: "fire-oil",
        label: "C23 · Burning Diesel Pipe & Oil Slick",
        summary: "Broken pipeline jets burning at both ends (20 s shutoff / foam) plus drifting and ignited water slicks.",
        sprites: Object.freeze(["n-wl-pipe-fire", "n-wl-oil-slick"])
    }),
    Object.freeze({
        id: "dog-pigeon",
        label: "WL01 / WL09 · Squad Dog & Messenger Pigeon",
        summary: "1950s military working shepherd (sniff, point, bark) and carrier pigeon with wicker transport basket.",
        sprites: Object.freeze(["n-wl-squad-dog", "n-wl-pigeon-basket"])
    }),
    Object.freeze({
        id: "plants",
        label: "WL05 · Saplings & Hedge (4 Stages)",
        summary: "Planted windbreak rows against sand, snow and gas, growing across four vehicle-passable stages.",
        sprites: Object.freeze(["n-wl-saplings", "n-wl-hedge"])
    }),
    Object.freeze({
        id: "life-signs",
        label: "WL06 / WL07 · Bucket Chain & Road Signposts",
        summary: "Soldiers passing water buckets hand-to-hand, directional road signposts, and a soldier turning a sign.",
        sprites: Object.freeze(["n-wl-bucket-chain", "n-wl-signpost", "n-wl-sign-turner"])
    }),
    Object.freeze({
        id: "surrender-camp",
        label: "WL11 · Surrender & Holding Camp",
        summary: "Disarmed soldiers with raised hands and white cloth, plus a humane fenced camp enclosure (closed and open gate).",
        sprites: Object.freeze(["n-wl-surrender", "n-wl-pow-camp"])
    }),
    Object.freeze({
        id: "dam",
        label: "WL14 · Dam, Breach Wave & Floating Debris",
        summary: "Concrete arched dam (whole, cracked, broken), foaming valley flood wave, and floating logs/planks/barrels.",
        sprites: Object.freeze(["n-wl-dam", "n-wl-dam-wave", "n-wl-dam-debris"])
    }),
    Object.freeze({
        id: "water",
        label: "WL15 · Wells & Desert Oasis",
        summary: "Stone windlass well, cast-iron hand pump, and desert spring oasis with swaying date palms.",
        sprites: Object.freeze(["n-wl-well", "n-wl-oasis"])
    }),
    Object.freeze({
        id: "maintenance",
        label: "WL16 · Breakdowns & Repair Crew",
        summary: "Radiator steam plume, deflated flat tyre, thrown tank track, and two-man field repair crew at work.",
        sprites: Object.freeze(["n-wl-breakdown", "n-wl-repair-crew"])
    }),
    Object.freeze({
        id: "coast-memory",
        label: "WL17 / WL20 · Tide Flats, Trophy & Memorial",
        summary: "Coastal tide flats (high ebb, mid wet, low dry), regiment pennant/plaque trophy, and dignified stone memorial.",
        sprites: Object.freeze(["n-wl-tide-flats", "n-wl-trophy", "n-wl-memorial"])
    })
]);

export const GV27_SPRITES = Object.freeze([
    Object.freeze({
        id: "n-wl-pipe-fire",
        ref: "C23",
        group: "fire-oil",
        label: "Burning Diesel Pipe",
        ground: "temperate",
        size: Object.freeze([64, 64]),
        anchor: Object.freeze([0.5, 0.72]),
        animations: Object.freeze({
            "jet-left": Object.freeze({ frames: 6, fps: 10, loop: true }),
            "jet-right": Object.freeze({ frames: 6, fps: 10, loop: true }),
            burnout: Object.freeze({ frames: 4, fps: 4, loop: true })
        })
    }),
    Object.freeze({
        id: "n-wl-oil-slick",
        ref: "C23",
        group: "fire-oil",
        label: "Oil Slick on Water",
        ground: "water",
        fullBleed: false,
        size: Object.freeze([64, 64]),
        anchor: Object.freeze([0.5, 0.5]),
        animations: Object.freeze({
            drift: Object.freeze({ frames: 6, fps: 4, loop: true }),
            burning: Object.freeze({ frames: 6, fps: 9, loop: true })
        })
    }),
    Object.freeze({
        id: "n-wl-squad-dog",
        ref: "WL01",
        group: "dog-pigeon",
        label: "Squad War Dog",
        ground: "temperate",
        size: Object.freeze([48, 48]),
        anchor: Object.freeze([0.5, 0.80]),
        animations: Object.freeze({
            sniff: Object.freeze({ frames: 6, fps: 7, loop: true }),
            point: Object.freeze({ frames: 4, fps: 4, loop: true }),
            bark: Object.freeze({ frames: 4, fps: 8, loop: true })
        })
    }),
    Object.freeze({
        id: "n-wl-pigeon-basket",
        ref: "WL09",
        group: "dog-pigeon",
        label: "Pigeon & Wicker Basket",
        ground: "temperate",
        size: Object.freeze([48, 48]),
        anchor: Object.freeze([0.5, 0.80]),
        animations: Object.freeze({
            idle: Object.freeze({ frames: 4, fps: 4, loop: true }),
            launch: Object.freeze({ frames: 6, fps: 9, loop: false }),
            return: Object.freeze({ frames: 6, fps: 8, loop: false })
        })
    }),
    Object.freeze({
        id: "n-wl-saplings",
        ref: "WL05",
        group: "plants",
        label: "Sapling Windbreak (4 Stages)",
        ground: "temperate",
        size: Object.freeze([64, 64]),
        anchor: Object.freeze([0.5, 0.82]),
        animations: Object.freeze({
            "stage-1": Object.freeze({ frames: 2, fps: 2, loop: true }),
            "stage-2": Object.freeze({ frames: 2, fps: 2, loop: true }),
            "stage-3": Object.freeze({ frames: 2, fps: 2, loop: true }),
            "stage-4": Object.freeze({ frames: 2, fps: 2, loop: true })
        })
    }),
    Object.freeze({
        id: "n-wl-hedge",
        ref: "WL05",
        group: "plants",
        label: "Hedge Row (4 Stages)",
        ground: "temperate",
        size: Object.freeze([64, 48]),
        anchor: Object.freeze([0.5, 0.78]),
        animations: Object.freeze({
            "stage-1": Object.freeze({ frames: 2, fps: 2, loop: true }),
            "stage-2": Object.freeze({ frames: 2, fps: 2, loop: true }),
            "stage-3": Object.freeze({ frames: 2, fps: 2, loop: true }),
            "stage-4": Object.freeze({ frames: 2, fps: 2, loop: true })
        })
    }),
    Object.freeze({
        id: "n-wl-bucket-chain",
        ref: "WL06",
        group: "life-signs",
        label: "Bucket Chain",
        ground: "temperate",
        size: Object.freeze([96, 48]),
        anchor: Object.freeze([0.5, 0.80]),
        animations: Object.freeze({
            pass: Object.freeze({ frames: 6, fps: 8, loop: true })
        })
    }),
    Object.freeze({
        id: "n-wl-signpost",
        ref: "WL07",
        group: "life-signs",
        label: "Road Signpost",
        ground: "desert",
        size: Object.freeze([48, 64]),
        anchor: Object.freeze([0.5, 0.88]),
        animations: Object.freeze({
            east: Object.freeze({ frames: 1, fps: 1, loop: true }),
            west: Object.freeze({ frames: 1, fps: 1, loop: true }),
            bent: Object.freeze({ frames: 1, fps: 1, loop: true })
        })
    }),
    Object.freeze({
        id: "n-wl-sign-turner",
        ref: "WL07",
        group: "life-signs",
        label: "Soldier Turning Sign",
        ground: "desert",
        size: Object.freeze([48, 64]),
        anchor: Object.freeze([0.5, 0.88]),
        animations: Object.freeze({
            turn: Object.freeze({ frames: 6, fps: 6, loop: true })
        })
    }),
    Object.freeze({
        id: "n-wl-surrender",
        ref: "WL11",
        group: "surrender-camp",
        label: "Soldiers Surrendering",
        ground: "temperate",
        size: Object.freeze([64, 48]),
        anchor: Object.freeze([0.5, 0.84]),
        animations: Object.freeze({
            idle: Object.freeze({ frames: 4, fps: 4, loop: true }),
            walk: Object.freeze({ frames: 6, fps: 7, loop: true })
        })
    }),
    Object.freeze({
        id: "n-wl-pow-camp",
        ref: "WL11",
        group: "surrender-camp",
        label: "Fenced Holding Camp",
        ground: "temperate",
        size: Object.freeze([96, 96]),
        anchor: Object.freeze([0.5, 0.72]),
        animations: Object.freeze({
            camp: Object.freeze({ frames: 4, fps: 3, loop: true }),
            open: Object.freeze({ frames: 2, fps: 2, loop: true })
        })
    }),
    Object.freeze({
        id: "n-wl-dam",
        ref: "WL14",
        group: "dam",
        label: "Hydro Dam (Whole / Cracked / Broken)",
        ground: "water",
        size: Object.freeze([96, 64]),
        anchor: Object.freeze([0.5, 0.70]),
        animations: Object.freeze({
            whole: Object.freeze({ frames: 4, fps: 4, loop: true }),
            cracked: Object.freeze({ frames: 4, fps: 6, loop: true }),
            broken: Object.freeze({ frames: 4, fps: 8, loop: true })
        })
    }),
    Object.freeze({
        id: "n-wl-dam-wave",
        ref: "WL14",
        group: "dam",
        label: "Breach Flood Wave",
        ground: "water",
        size: Object.freeze([96, 64]),
        anchor: Object.freeze([0.5, 0.65]),
        animations: Object.freeze({
            surge: Object.freeze({ frames: 6, fps: 9, loop: true })
        })
    }),
    Object.freeze({
        id: "n-wl-dam-debris",
        ref: "WL14",
        group: "dam",
        label: "Floating Debris",
        ground: "water",
        size: Object.freeze([64, 48]),
        anchor: Object.freeze([0.5, 0.50]),
        animations: Object.freeze({
            float: Object.freeze({ frames: 6, fps: 5, loop: true })
        })
    }),
    Object.freeze({
        id: "n-wl-well",
        ref: "WL15",
        group: "water",
        label: "Wells (Windlass & Hand Pump)",
        ground: "desert",
        size: Object.freeze([64, 64]),
        anchor: Object.freeze([0.5, 0.78]),
        animations: Object.freeze({
            "stone-windlass": Object.freeze({ frames: 4, fps: 4, loop: true }),
            "hand-pump": Object.freeze({ frames: 4, fps: 5, loop: true })
        })
    }),
    Object.freeze({
        id: "n-wl-oasis",
        ref: "WL15",
        group: "water",
        label: "Desert Oasis",
        ground: "desert",
        size: Object.freeze([96, 64]),
        anchor: Object.freeze([0.5, 0.68]),
        animations: Object.freeze({
            calm: Object.freeze({ frames: 6, fps: 3, loop: true })
        })
    }),
    Object.freeze({
        id: "n-wl-breakdown",
        ref: "WL16",
        group: "maintenance",
        label: "Breakdown Markers",
        ground: "temperate",
        size: Object.freeze([64, 48]),
        anchor: Object.freeze([0.5, 0.76]),
        animations: Object.freeze({
            steam: Object.freeze({ frames: 6, fps: 6, loop: true }),
            "flat-tyre": Object.freeze({ frames: 2, fps: 2, loop: true }),
            "thrown-track": Object.freeze({ frames: 2, fps: 2, loop: true })
        })
    }),
    Object.freeze({
        id: "n-wl-repair-crew",
        ref: "WL16",
        group: "maintenance",
        label: "Repair Crew at Work",
        ground: "temperate",
        size: Object.freeze([64, 48]),
        anchor: Object.freeze([0.5, 0.80]),
        animations: Object.freeze({
            work: Object.freeze({ frames: 6, fps: 8, loop: true })
        })
    }),
    Object.freeze({
        id: "n-wl-tide-flats",
        ref: "WL17",
        group: "coast-memory",
        label: "Tide Flats",
        ground: "water",
        size: Object.freeze([64, 48]),
        anchor: Object.freeze([0.5, 0.50]),
        animations: Object.freeze({
            "high-ebb": Object.freeze({ frames: 4, fps: 3, loop: true }),
            "mid-wet": Object.freeze({ frames: 4, fps: 3, loop: true }),
            "low-dry": Object.freeze({ frames: 4, fps: 2, loop: true })
        })
    }),
    Object.freeze({
        id: "n-wl-trophy",
        ref: "WL20",
        group: "coast-memory",
        label: "Trophy (Pennant & Plaque)",
        ground: "temperate",
        size: Object.freeze([48, 64]),
        anchor: Object.freeze([0.5, 0.88]),
        animations: Object.freeze({
            pennant: Object.freeze({ frames: 4, fps: 5, loop: true }),
            plaque: Object.freeze({ frames: 2, fps: 2, loop: true })
        })
    }),
    Object.freeze({
        id: "n-wl-memorial",
        ref: "WL20",
        group: "coast-memory",
        label: "Small Memorial",
        ground: "temperate",
        size: Object.freeze([48, 64]),
        anchor: Object.freeze([0.5, 0.88]),
        animations: Object.freeze({
            cairn: Object.freeze({ frames: 4, fps: 3, loop: true })
        })
    })
]);

export const GV27_SPRITE_IDS = Object.freeze(GV27_SPRITES.map((s) => s.id));

export function getGv27SpriteSpec(id) {
    return GV27_SPRITES.find((s) => s.id === id) || null;
}
