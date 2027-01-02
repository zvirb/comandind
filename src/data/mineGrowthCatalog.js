/**
 * GV66 — Single source of truth catalog for mines that grow (EC46 / EC47):
 * benches in steel/copper/stone colours, longer ramps, edge clearing,
 * 4 waste-heap sizes, ramp cracks & slides, rising pit water (4 levels),
 * 1950s mine works for all 3 factions at levels 2, 3 and 4 (plus broken
 * pump/tower states), and the 18 named-but-not-drawn 2050 versions.
 *
 * Mobile mine sprites remain untouched.
 */

export const MINE_GROWTH_FRAME_PX = 144;
export const MINE_GROWTH_WORLD_SPAN = 3.0; // 3 x 48 px tiles
export const MINE_GROWTH_CLIMATES = Object.freeze(["temperate", "desert", "winter"]);

export const MINE_GROWTH_FACTIONS = Object.freeze([
    Object.freeze({ prefix: "a", id: "factionA", era1950: "UNCC", era2050: "NCZM", label: "UN Containment Command" }),
    Object.freeze({ prefix: "b", id: "factionB", era1950: "NALF", era2050: "ERF", label: "Non-Aligned Liberation Front" }),
    Object.freeze({ prefix: "c", id: "factionC", era1950: "GEC", era2050: "GOS", label: "Geneva Energetics Commission" })
]);

export const MINE_GROWTH_PIT_ANIMS = Object.freeze([
    // New ring of benches in steel, copper and stone colours (all 4 sides)
    ...["steel", "copper", "stone"].flatMap((ore) =>
        ["south", "north", "east", "west"].map((side) => Object.freeze({
            name: `bench-ring-${ore}-${side}`,
            kind: "bench-ring",
            ore,
            side,
            frames: 2,
            fps: 1,
            loop: false,
            label: `${ore} bench ring (${side})`
        }))
    ),
    // Longer multi-step haul ramp (all 4 directions)
    ...["south", "north", "east", "west"].map((side) => Object.freeze({
        name: `long-ramp-${side}`,
        kind: "long-ramp",
        side,
        frames: 2,
        fps: 1,
        loop: false,
        label: `Long haul ramp (${side})`
    })),
    // Edge being cleared before the next pushback ring (all 4 directions)
    ...["south", "north", "east", "west"].map((side) => Object.freeze({
        name: `edge-clearing-${side}`,
        kind: "edge-clearing",
        side,
        frames: 2,
        fps: 1,
        loop: false,
        label: `Edge clearing (${side})`
    })),
    // Waste heaps in four sizes
    ...[1, 2, 3, 4].map((size) => Object.freeze({
        name: `waste-heap-${size}`,
        kind: "waste-heap",
        size,
        frames: 2,
        fps: 1,
        loop: false,
        label: `Waste heap (size ${size})`
    })),
    // Subsidence cracks and rockslide on a haul ramp
    Object.freeze({ name: "ramp-cracks-1", kind: "ramp-cracks", stage: 1, frames: 2, fps: 1, loop: false, label: "Ramp cracks (early)" }),
    Object.freeze({ name: "ramp-cracks-2", kind: "ramp-cracks", stage: 2, frames: 2, fps: 1, loop: false, label: "Ramp cracks (severe)" }),
    Object.freeze({ name: "ramp-slide-1", kind: "ramp-slide", stage: 1, frames: 2, fps: 1, loop: false, label: "Ramp slide (partial)" }),
    Object.freeze({ name: "ramp-slide-2", kind: "ramp-slide", stage: 2, frames: 2, fps: 1, loop: false, label: "Ramp slide (blocked)" })
]);

export const MINE_GROWTH_WATER_ANIMS = Object.freeze([
    Object.freeze({ name: "water-level-1", kind: "water", level: 1, frames: 4, fps: 3, loop: true, label: "Pit water 1 (sump pools)" }),
    Object.freeze({ name: "water-level-2", kind: "water", level: 2, frames: 4, fps: 3, loop: true, label: "Pit water 2 (half floor)" }),
    Object.freeze({ name: "water-level-3", kind: "water", level: 3, frames: 4, fps: 3, loop: true, label: "Pit water 3 (deep flood)" }),
    Object.freeze({ name: "water-level-4", kind: "water", level: 4, frames: 4, fps: 3, loop: true, label: "Pit water 4 (high brim)" })
]);

export const MINE_GROWTH_WORKS_ANIMS = Object.freeze([
    Object.freeze({ name: "shovel-2", kind: "shovel-2", level: 2, frames: 4, fps: 4, loop: true, label: "Second power shovel (Lv 2)" }),
    Object.freeze({ name: "drill-rig", kind: "drill-rig", level: 2, frames: 4, fps: 4, loop: true, label: "Blasthole drill rig (Lv 2)" }),
    Object.freeze({ name: "crusher-conveyor", kind: "crusher-conveyor", level: 3, frames: 4, fps: 4, loop: true, label: "Rim crusher & conveyor (Lv 3)" }),
    Object.freeze({ name: "pump-raft", kind: "pump-raft", level: 3, frames: 4, fps: 3, loop: true, label: "Pump raft with hoses (Lv 3)" }),
    Object.freeze({ name: "pump-raft-broken", kind: "pump-raft-broken", level: 3, frames: 2, fps: 2, loop: true, label: "Pump raft broken" }),
    Object.freeze({ name: "winding-tower", kind: "winding-tower", level: 4, frames: 6, fps: 6, loop: true, label: "Winding tower, turning wheel (Lv 4)" }),
    Object.freeze({ name: "winding-tower-broken", kind: "winding-tower-broken", level: 4, frames: 2, fps: 2, loop: true, label: "Winding tower broken" }),
    Object.freeze({ name: "quarry-face-2", kind: "quarry-face-2", level: 4, frames: 4, fps: 3, loop: true, label: "Second quarry face (Lv 4 stone)" })
]);

export const MINE_GROWTH_SPRITE_IDS = Object.freeze([
    ...MINE_GROWTH_CLIMATES.map((c) => `n-mine-growth-pit-${c}`),
    "n-mine-growth-water",
    ...MINE_GROWTH_FACTIONS.map((f) => `n-mine-growth-works-${f.prefix}`)
]);

/**
 * 2050 versions of the level 2-4 mine works — intentionally NAMED but NOT DRAWN
 * in GV66 (1950s machines ship first; existing mobile mine stays unchanged).
 * Strictly follows canon: NCZM / ERF / GOS, no wheeled-to-walker conversions,
 * Cherenkovite blue accents where applicable.
 */
export const MINE_GROWTH_2050_PLANNED = Object.freeze([
    // NCZM (factionA 2050)
    Object.freeze({ id: "a-2050-mine-shovel-2", faction: "a", faction2050: "NCZM", level: 2, kind: "shovel-2", name: "Heavy Tracked Rope Excavator Mk IV", replaces1950Id: "n-mine-growth-works-a:shovel-2", drawn: false, era: "2050" }),
    Object.freeze({ id: "a-2050-mine-drill-rig", faction: "a", faction2050: "NCZM", level: 2, kind: "drill-rig", name: "Automated Rotary Bore Rig", replaces1950Id: "n-mine-growth-works-a:drill-rig", drawn: false, era: "2050" }),
    Object.freeze({ id: "a-2050-mine-rim-crusher", faction: "a", faction2050: "NCZM", level: 3, kind: "crusher-conveyor", name: "Shielded Gyratory Crusher & Enclosed Belt", replaces1950Id: "n-mine-growth-works-a:crusher-conveyor", drawn: false, era: "2050" }),
    Object.freeze({ id: "a-2050-mine-pump-raft", faction: "a", faction2050: "NCZM", level: 3, kind: "pump-raft", name: "Catamaran Dewatering Barge", replaces1950Id: "n-mine-growth-works-a:pump-raft", drawn: false, era: "2050" }),
    Object.freeze({ id: "a-2050-mine-winding-tower", faction: "a", faction2050: "NCZM", level: 4, kind: "winding-tower", name: "Reinforced Concrete Friction-Winder Tower", replaces1950Id: "n-mine-growth-works-a:winding-tower", drawn: false, era: "2050" }),
    Object.freeze({ id: "a-2050-mine-quarry-face", faction: "a", faction2050: "NCZM", level: 4, kind: "quarry-face-2", name: "Track-Mounted Quarry Bench gantry", replaces1950Id: "n-mine-growth-works-a:quarry-face-2", drawn: false, era: "2050" }),
    // ERF (factionB 2050)
    Object.freeze({ id: "b-2050-mine-shovel-2", faction: "b", faction2050: "ERF", level: 2, kind: "shovel-2", name: "Dual-Boom Salvage Shovel", replaces1950Id: "n-mine-growth-works-b:shovel-2", drawn: false, era: "2050" }),
    Object.freeze({ id: "b-2050-mine-drill-rig", faction: "b", faction2050: "ERF", level: 2, kind: "drill-rig", name: "Modular Skid Core Drill", replaces1950Id: "n-mine-growth-works-b:drill-rig", drawn: false, era: "2050" }),
    Object.freeze({ id: "b-2050-mine-rim-crusher", faction: "b", faction2050: "ERF", level: 3, kind: "crusher-conveyor", name: "Field Impact Crusher & Trestle Conveyor", replaces1950Id: "n-mine-growth-works-b:crusher-conveyor", drawn: false, era: "2050" }),
    Object.freeze({ id: "b-2050-mine-pump-raft", faction: "b", faction2050: "ERF", level: 3, kind: "pump-raft", name: "Pontoon Diesel Sump Pump Raft", replaces1950Id: "n-mine-growth-works-b:pump-raft", drawn: false, era: "2050" }),
    Object.freeze({ id: "b-2050-mine-winding-tower", faction: "b", faction2050: "ERF", level: 4, kind: "winding-tower", name: "Lattice Steel Salvage Headframe", replaces1950Id: "n-mine-growth-works-b:winding-tower", drawn: false, era: "2050" }),
    Object.freeze({ id: "b-2050-mine-quarry-face", faction: "b", faction2050: "ERF", level: 4, kind: "quarry-face-2", name: "Mobile Cable-Crane Quarry Bank", replaces1950Id: "n-mine-growth-works-b:quarry-face-2", drawn: false, era: "2050" }),
    // GOS (factionC 2050)
    Object.freeze({ id: "c-2050-mine-shovel-2", faction: "c", faction2050: "GOS", level: 2, kind: "shovel-2", name: "Uncrewed Tracked Hydraulic Excavator", replaces1950Id: "n-mine-growth-works-c:shovel-2", drawn: false, era: "2050" }),
    Object.freeze({ id: "c-2050-mine-drill-rig", faction: "c", faction2050: "GOS", level: 2, kind: "drill-rig", name: "Thermal-Assisted Core Bore Rig", replaces1950Id: "n-mine-growth-works-c:drill-rig", drawn: false, era: "2050" }),
    Object.freeze({ id: "c-2050-mine-rim-crusher", faction: "c", faction2050: "GOS", level: 3, kind: "crusher-conveyor", name: "Cleanroom Sealed Jaw Crusher & Tube Belt", replaces1950Id: "n-mine-growth-works-c:crusher-conveyor", drawn: false, era: "2050" }),
    Object.freeze({ id: "c-2050-mine-pump-raft", faction: "c", faction2050: "GOS", level: 3, kind: "pump-raft", name: "Sealed Electric Submersible Pump Pontoon", replaces1950Id: "n-mine-growth-works-c:pump-raft", drawn: false, era: "2050" }),
    Object.freeze({ id: "c-2050-mine-winding-tower", faction: "c", faction2050: "GOS", level: 4, kind: "winding-tower", name: "Enclosed Alpine Shaft-Hoist Tower", replaces1950Id: "n-mine-growth-works-c:winding-tower", drawn: false, era: "2050" }),
    Object.freeze({ id: "c-2050-mine-quarry-face", faction: "c", faction2050: "GOS", level: 4, kind: "quarry-face-2", name: "Rail-Guided Diamond Wire-Saw Bank", replaces1950Id: "n-mine-growth-works-c:quarry-face-2", drawn: false, era: "2050" })
]);

export const MINE_GROWTH_MOBILE_MINE_UNCHANGED = Object.freeze([
    "a-mobile-mine",
    "b-mobile-mine",
    "c-mobile-mine"
]);

export function spriteJsonForMineGrowth(kind) {
    const list = kind === "pit"
        ? MINE_GROWTH_PIT_ANIMS
        : kind === "water"
            ? MINE_GROWTH_WATER_ANIMS
            : MINE_GROWTH_WORKS_ANIMS;
    const animations = {};
    for (const entry of list) {
        animations[entry.name] = {
            frames: entry.frames,
            fps: entry.fps,
            loop: entry.loop
        };
    }
    return {
        size: [MINE_GROWTH_FRAME_PX, MINE_GROWTH_FRAME_PX],
        anchor: [0.5, 0.5],
        facings: 1,
        team: false,
        animations
    };
}
