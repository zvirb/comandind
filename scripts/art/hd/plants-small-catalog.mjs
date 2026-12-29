/**
 * GV57 — Deterministic catalog of 39 1950s shrubs, tall grass, reeds,
 * flowers, crops, vines and loose plant effects under `art/shared/n-plant-<slug>/`
 * for M25 & M45 (`docs/gameplay/small-things.md`).
 *
 * Strictly realistic, zero team colour (`team: false`), no `sheet.team.png`.
 */

const SHRUB_ANIMS = {
    whole: { frames: 6, fps: 6, loop: true },
    shake: { frames: 6, fps: 10, loop: true },
    bent: { frames: 1, fps: 1, loop: true },
    bare: { frames: 1, fps: 1, loop: true },
    stump: { frames: 1, fps: 1, loop: true },
    burnt: { frames: 1, fps: 1, loop: true }
};

const GRASS_ANIMS = {
    standing: { frames: 6, fps: 6, loop: true },
    parted: { frames: 6, fps: 8, loop: true },
    flat: { frames: 1, fps: 1, loop: true },
    cut: { frames: 1, fps: 1, loop: true }
};

const CROP_ANIMS = {
    standing: { frames: 6, fps: 6, loop: true },
    flat: { frames: 1, fps: 1, loop: true },
    burnt: { frames: 1, fps: 1, loop: true }
};

const FX_ANIMS = {
    burst: { frames: 8, fps: 12, loop: false }
};

const SHRUB_BASE = { size: [64, 64], anchor: [0.5, 0.68], facings: 1, ppm: 9.6, animations: SHRUB_ANIMS };
const GRASS_BASE = { size: [64, 64], anchor: [0.5, 0.70], facings: 1, ppm: 8.8, animations: GRASS_ANIMS };
const CROP_BASE = { size: [64, 64], anchor: [0.5, 0.68], facings: 1, ppm: 9.8, animations: CROP_ANIMS };
const FX_BASE = { size: [48, 48], anchor: [0.5, 0.56], facings: 1, ppm: 10.5, animations: FX_ANIMS };

const RAW_SPECS = [
    // Green / temperate shrubs (6)
    { id: "n-plant-shrub-hazel", category: "shrub", climate: "green", kind: "shrub", species: "hazel", seed: 5701, ...SHRUB_BASE },
    { id: "n-plant-shrub-hawthorn", category: "shrub", climate: "green", kind: "shrub", species: "hawthorn", seed: 5702, ...SHRUB_BASE },
    { id: "n-plant-shrub-privet", category: "shrub", climate: "green", kind: "shrub", species: "privet", seed: 5703, ...SHRUB_BASE },
    { id: "n-plant-shrub-bramble", category: "shrub", climate: "green", kind: "shrub", species: "bramble", seed: 5704, ...SHRUB_BASE },
    { id: "n-plant-shrub-boxwood", category: "shrub", climate: "green", kind: "shrub", species: "boxwood", seed: 5705, ...SHRUB_BASE },
    { id: "n-plant-shrub-elder", category: "shrub", climate: "green", kind: "shrub", species: "elder", seed: 5706, ...SHRUB_BASE },

    // Desert shrubs (6)
    { id: "n-plant-shrub-tamarisk", category: "shrub", climate: "desert", kind: "shrub", species: "tamarisk", seed: 5711, ...SHRUB_BASE },
    { id: "n-plant-shrub-sage", category: "shrub", climate: "desert", kind: "shrub", species: "sage", seed: 5712, ...SHRUB_BASE },
    { id: "n-plant-shrub-acacia-scrub", category: "shrub", climate: "desert", kind: "shrub", species: "acacia", seed: 5713, ...SHRUB_BASE },
    { id: "n-plant-shrub-oleander", category: "shrub", climate: "desert", kind: "shrub", species: "oleander", seed: 5714, ...SHRUB_BASE },
    { id: "n-plant-shrub-saltbush", category: "shrub", climate: "desert", kind: "shrub", species: "saltbush", seed: 5715, ...SHRUB_BASE },
    { id: "n-plant-shrub-prickly-pear", category: "shrub", climate: "desert", kind: "shrub", species: "cactus", seed: 5716, ...SHRUB_BASE },

    // Winter shrubs (6)
    { id: "n-plant-shrub-pine-dwarf", category: "shrub", climate: "winter", kind: "shrub", species: "pine", seed: 5721, ...SHRUB_BASE },
    { id: "n-plant-shrub-holly", category: "shrub", climate: "winter", kind: "shrub", species: "holly", seed: 5722, ...SHRUB_BASE },
    { id: "n-plant-shrub-juniper", category: "shrub", climate: "winter", kind: "shrub", species: "juniper", seed: 5723, ...SHRUB_BASE },
    { id: "n-plant-shrub-birch-scrub", category: "shrub", climate: "winter", kind: "shrub", species: "birch", seed: 5724, ...SHRUB_BASE },
    { id: "n-plant-shrub-spruce-low", category: "shrub", climate: "winter", kind: "shrub", species: "spruce", seed: 5725, ...SHRUB_BASE },
    { id: "n-plant-shrub-willow-snow", category: "shrub", climate: "winter", kind: "shrub", species: "willow", seed: 5726, ...SHRUB_BASE },

    // Tall grass, reeds, bamboo & flowers (10)
    { id: "n-plant-tall-grass-green", category: "grass", climate: "green", kind: "grass", species: "tall", seed: 5731, ...GRASS_BASE },
    { id: "n-plant-tall-grass-desert", category: "grass", climate: "desert", kind: "grass", species: "dry", seed: 5732, ...GRASS_BASE },
    { id: "n-plant-tall-grass-winter", category: "grass", climate: "winter", kind: "grass", species: "frost", seed: 5733, ...GRASS_BASE },
    { id: "n-plant-reeds-green", category: "reeds", climate: "green", kind: "reeds", species: "marsh", seed: 5734, ...GRASS_BASE },
    { id: "n-plant-reeds-desert", category: "reeds", climate: "desert", kind: "reeds", species: "papyrus", seed: 5735, ...GRASS_BASE },
    { id: "n-plant-bamboo-green", category: "reeds", climate: "green", kind: "bamboo", species: "bamboo", seed: 5736, ...GRASS_BASE },
    { id: "n-plant-flowers-meadow", category: "flowers", climate: "green", kind: "flowers", species: "meadow", seed: 5741, ...GRASS_BASE },
    { id: "n-plant-flowers-poppies", category: "flowers", climate: "green", kind: "flowers", species: "poppies", seed: 5742, ...GRASS_BASE },
    { id: "n-plant-flowers-desert", category: "flowers", climate: "desert", kind: "flowers", species: "desert", seed: 5743, ...GRASS_BASE },
    { id: "n-plant-flowers-alpine", category: "flowers", climate: "winter", kind: "flowers", species: "alpine", seed: 5744, ...GRASS_BASE },

    // Crops & vines (6)
    { id: "n-plant-crop-wheat", category: "crop", climate: "green", kind: "crop", species: "wheat", seed: 5751, ...CROP_BASE },
    { id: "n-plant-crop-barley", category: "crop", climate: "desert", kind: "crop", species: "barley", seed: 5752, ...CROP_BASE },
    { id: "n-plant-crop-cabbage", category: "crop", climate: "green", kind: "crop", species: "cabbage", seed: 5753, ...CROP_BASE },
    { id: "n-plant-crop-root-veg", category: "crop", climate: "winter", kind: "crop", species: "root", seed: 5754, ...CROP_BASE },
    { id: "n-plant-crop-vines-green", category: "crop", climate: "green", kind: "vines", species: "green", seed: 5755, ...CROP_BASE },
    { id: "n-plant-crop-vines-desert", category: "crop", climate: "desert", kind: "vines", species: "desert", seed: 5756, ...CROP_BASE },

    // Loose effects (5)
    { id: "n-plant-fx-leaves", category: "fx", climate: "green", kind: "fx", species: "leaves", seed: 5761, ...FX_BASE },
    { id: "n-plant-fx-petals", category: "fx", climate: "green", kind: "fx", species: "petals", seed: 5762, ...FX_BASE },
    { id: "n-plant-fx-twigs", category: "fx", climate: "desert", kind: "fx", species: "twigs", seed: 5763, ...FX_BASE },
    { id: "n-plant-fx-snow", category: "fx", climate: "winter", kind: "fx", species: "snow", seed: 5764, ...FX_BASE },
    { id: "n-plant-fx-spray", category: "fx", climate: "green", kind: "fx", species: "spray", seed: 5765, ...FX_BASE }
];

export const PLANTS_SMALL_SPECS = Object.freeze(
    RAW_SPECS.map((s) => Object.freeze({
        ...s,
        team: false,
        size: Object.freeze([...s.size]),
        anchor: Object.freeze([...s.anchor]),
        animations: Object.freeze(
            Object.fromEntries(Object.entries(s.animations).map(([k, v]) => [k, Object.freeze({ ...v })]))
        )
    }))
);

export function spriteJsonForSmallPlant(spec) {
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
