/**
 * GV87 — Catalog of 16 shipping container sprites (8 cargo types x 2 eras: 1950 & 2050)
 * under `art/shared/<id>/`, built for NV16 (container ship), NV17 (container quay), and
 * EC57 (goods trucks).
 *
 * Each sprite renders 16 facings (so `truck` supports all 16 vehicle headings while
 * `deck`, `hanging`, `floating`, `burst`, and `burning` align cleanly at facings 0/4/8/12)
 * at 80x80 (`density: 1`, 2x supersampled during WebGL capture).
 *
 * Visual direction (no real company names or signs):
 *   - 1950s set: plain silver and weathered red-brown steel with visible rivets and timber floors.
 *   - 2050s set: modern deeply corrugated ISO boxes in crisp industrial marine colours.
 *   - Shielded crystal box uses strictly cool blue Cherenkovite glow.
 */

const BASE_ANIMS = Object.freeze({
    truck: Object.freeze({ frames: 1, fps: 1, loop: true }),
    deck: Object.freeze({ frames: 1, fps: 1, loop: true }),
    hanging: Object.freeze({ frames: 1, fps: 1, loop: true }),
    floating: Object.freeze({ frames: 3, fps: 4, loop: true }),
    burst: Object.freeze({ frames: 1, fps: 1, loop: true })
});

const TANK_ANIMS = Object.freeze({
    ...BASE_ANIMS,
    burning: Object.freeze({ frames: 3, fps: 8, loop: true })
});

export const CONTAINER_SPECS = Object.freeze([
    // ---- 1950s set (plain silver & red-brown, rivets, wooden floors) ----
    {
        id: "n-container-closed",
        kind: "closed",
        era: "1950",
        label: "Closed Ribbed Steel Box (1950)",
        bodyColor: "#7E3F30",
        trimColor: "#542920",
        frameColor: "#464B52",
        accentColor: "#9A9E98",
        floorColor: "#8A6B46",
        animations: BASE_ANIMS
    },
    {
        id: "n-container-steel",
        kind: "steel",
        era: "1950",
        label: "Open Top — Steel Beams (1950)",
        bodyColor: "#8B939A",
        trimColor: "#636A70",
        frameColor: "#464B52",
        accentColor: "#596068",
        floorColor: "#7F613E",
        animations: BASE_ANIMS
    },
    {
        id: "n-container-ore",
        kind: "ore",
        era: "1950",
        label: "Open Top — Ore (1950)",
        bodyColor: "#7A4032",
        trimColor: "#512920",
        frameColor: "#3E4248",
        accentColor: "#8E5236",
        floorColor: "#6F5334",
        animations: BASE_ANIMS
    },
    {
        id: "n-container-stone",
        kind: "stone",
        era: "1950",
        label: "Open Top — Stone (1950)",
        bodyColor: "#94999D",
        trimColor: "#686E73",
        frameColor: "#464B52",
        accentColor: "#A9A59B",
        floorColor: "#7C603E",
        animations: BASE_ANIMS
    },
    {
        id: "n-container-tank",
        kind: "tank",
        era: "1950",
        label: "Round Tank in Frame (1950)",
        bodyColor: "#A8AEB2",
        trimColor: "#7B8288",
        frameColor: "#733A2D",
        accentColor: "#3A3D42",
        floorColor: "#745938",
        animations: TANK_ANIMS
    },
    {
        id: "n-container-cooled",
        kind: "cooled",
        era: "1950",
        label: "White Cooled Box (1950)",
        bodyColor: "#D8D6CE",
        trimColor: "#A7A59D",
        frameColor: "#5C6268",
        accentColor: "#7592A8",
        floorColor: "#8B6E4A",
        animations: BASE_ANIMS
    },
    {
        id: "n-container-livestock",
        kind: "livestock",
        era: "1950",
        label: "Slatted Animal Box (1950)",
        bodyColor: "#8D6843",
        trimColor: "#66482B",
        frameColor: "#6D3A2D",
        accentColor: "#C8A85A",
        floorColor: "#705130",
        animations: BASE_ANIMS
    },
    {
        id: "n-container-shielded",
        kind: "shielded",
        era: "1950",
        label: "Shielded Crystal Box (1950)",
        bodyColor: "#5D646B",
        trimColor: "#3C4248",
        frameColor: "#2C3036",
        accentColor: "#38B6FF",
        floorColor: "#4B5056",
        animations: BASE_ANIMS
    },

    // ---- 2050s set (modern deeply corrugated ISO marine boxes) ----
    {
        id: "n-container-2050-closed",
        kind: "closed",
        era: "2050",
        label: "ISO Closed Container (2050)",
        bodyColor: "#2F5878",
        trimColor: "#213E56",
        frameColor: "#1E2832",
        accentColor: "#C8CFD6",
        floorColor: "#646B72",
        animations: BASE_ANIMS
    },
    {
        id: "n-container-2050-steel",
        kind: "steel",
        era: "2050",
        label: "ISO Open Top — Steel (2050)",
        bodyColor: "#436B64",
        trimColor: "#2D4A45",
        frameColor: "#222A2E",
        accentColor: "#B2BCC4",
        floorColor: "#596066",
        animations: BASE_ANIMS
    },
    {
        id: "n-container-2050-ore",
        kind: "ore",
        era: "2050",
        label: "ISO Bulk Open Top — Ore (2050)",
        bodyColor: "#8E4332",
        trimColor: "#632D21",
        frameColor: "#2B2D30",
        accentColor: "#B86B43",
        floorColor: "#4E5054",
        animations: BASE_ANIMS
    },
    {
        id: "n-container-2050-stone",
        kind: "stone",
        era: "2050",
        label: "ISO Bulk Open Top — Stone (2050)",
        bodyColor: "#586674",
        trimColor: "#3B4550",
        frameColor: "#252B31",
        accentColor: "#C2BDB0",
        floorColor: "#52585E",
        animations: BASE_ANIMS
    },
    {
        id: "n-container-2050-tank",
        kind: "tank",
        era: "2050",
        label: "ISO Tank Container (2050)",
        bodyColor: "#CBD2D8",
        trimColor: "#8E98A2",
        frameColor: "#C7922E",
        accentColor: "#252B31",
        floorColor: "#464C52",
        animations: TANK_ANIMS
    },
    {
        id: "n-container-2050-cooled",
        kind: "cooled",
        era: "2050",
        label: "ISO Reefer Box (2050)",
        bodyColor: "#EAECEF",
        trimColor: "#B8C1C9",
        frameColor: "#3D4B58",
        accentColor: "#2D7DB0",
        floorColor: "#7C868F",
        animations: BASE_ANIMS
    },
    {
        id: "n-container-2050-livestock",
        kind: "livestock",
        era: "2050",
        label: "ISO Ventilated Livestock Box (2050)",
        bodyColor: "#9BA3AA",
        trimColor: "#6A7279",
        frameColor: "#314E43",
        accentColor: "#D6BA6A",
        floorColor: "#666C70",
        animations: BASE_ANIMS
    },
    {
        id: "n-container-2050-shielded",
        kind: "shielded",
        era: "2050",
        label: "ISO Shielded Crystal Cask (2050)",
        bodyColor: "#2F3842",
        trimColor: "#1F262E",
        frameColor: "#181C22",
        accentColor: "#4CC8FF",
        floorColor: "#232930",
        animations: BASE_ANIMS
    }
]);

export const CONTAINER_SIZE = Object.freeze([80, 80]);
export const CONTAINER_ANCHOR = Object.freeze([0.5, 0.62]);
export const CONTAINER_PPM = 14.5;

export function spriteJsonForContainer(spec) {
    return {
        size: [...CONTAINER_SIZE],
        anchor: [...CONTAINER_ANCHOR],
        facings: 16,
        team: false,
        animations: Object.fromEntries(
            Object.entries(spec.animations).map(([name, cfg]) => [name, { ...cfg }])
        )
    };
}
