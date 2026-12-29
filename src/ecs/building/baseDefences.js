/**
 * Base defence targeting, power dependency, and ambush-stealth rules (`B07`).
 *
 * - UNCC Pillbox, Twin Gun Battery, and 40 mm Flak Pit, NALF Dug-in Gun and
 *   Quad Gun Pit, and GEC Autocannon Pillbox are manually manned 1950s
 *   defences and never need crystal/base power.
 * - GEC Oerlikon Radar Flak Post and Heavy Hypergolic Casemate are stronger
 *   and rely on base power for radar prediction.
 * - NALF Dug-in Gun (and any defence flagged `effects.stealthUntilFiring`)
 *   stays hidden until it fires or is detected (`U14`).
 *
 * Pure deterministic module: zero PIXI, DOM, wall-clock timers, or Math.random().
 * Zero circular imports (must not import `PowerGrid.js`, `PowerNetwork.js`,
 * `EntityFactory.js`, or `StealthSystem.js`).
 */

/** Manually manned 1950s base defences that keep firing without base power. */
export const UNPOWERED_BASE_DEFENCE_IDS = Object.freeze(new Set([
    "pillbox",
    "twin-gun-battery",
    "flak-pit",
    "dug-in-gun",
    "quad-gun-pit",
    "autocannon-pillbox"
]));

/** GEC radar-predicted base defences that are stronger and require base power. */
export const RADAR_PREDICTED_DEFENCE_IDS = Object.freeze(new Set([
    "oerlikon-flak-post",
    "hypergolic-casemate"
]));

/** Base defences concealed until firing or spotted by an enemy detector (`U14`). */
export const HIDDEN_UNTIL_FIRING_DEFENCE_IDS = Object.freeze(new Set([
    "dug-in-gun"
]));

/** Effective base-power draw (MW) for a building; 0 for unpowered defences. */
export function effectiveBuildingPowerRequired(buildingDef, buildingId = buildingDef?.id, fallbackPowerRequired = 0) {
    if (UNPOWERED_BASE_DEFENCE_IDS.has(buildingId)) return 0;
    const raw = buildingDef?.powerRequired ?? fallbackPowerRequired;
    return Math.max(0, Number(raw) || 0);
}

/** True iff a defensive building relies on base power and goes offline when unpowered. */
export function doesDefenceRequireBasePower(buildingDef, buildingId = buildingDef?.id) {
    if (!buildingDef && !buildingId) return false;
    if (UNPOWERED_BASE_DEFENCE_IDS.has(buildingId)) return false;
    if (RADAR_PREDICTED_DEFENCE_IDS.has(buildingId)) {
        return (Number(buildingDef?.powerRequired ?? 20) || 20) > 0;
    }
    if (buildingDef?.disableOnLowPower === false) return false;
    const req = Number(buildingDef?.powerRequired) || 0;
    if (req <= 0) return false;
    return Boolean(buildingDef?.weapon || buildingDef?.category === "defence");
}

/** True iff a base defence stays hidden until firing or detected (`U14`). */
export function isHiddenAmbushDefence(buildingDef, buildingId = buildingDef?.id) {
    return Boolean(
        HIDDEN_UNTIL_FIRING_DEFENCE_IDS.has(buildingId)
        || buildingDef?.effects?.stealthUntilFiring === true
        || buildingDef?.abilities?.hiddenBuilding === true
    );
}

/**
 * Derive CombatComponent targeting & turret settings for an armed building
 * strictly from its weapon and building definitions.
 */
export function resolveDefenceTargeting(buildingInfo) {
    const weaponInfo = buildingInfo?.weaponInfo
        ?? (typeof buildingInfo?.weapon === "object" && buildingInfo.weapon ? buildingInfo.weapon : null);
    const targets = Array.isArray(weaponInfo?.targets) ? weaponInfo.targets : ["ground"];
    const hasTurret = buildingInfo?.id === "turret"
        || buildingInfo?.role === "turret"
        || (Array.isArray(buildingInfo?.capabilities) && buildingInfo.capabilities.includes("turret"))
        || buildingInfo?.hasTurret !== false;
    return {
        canAttackGround: targets.includes("ground"),
        canAttackAir: targets.includes("air"),
        hasTurret,
        turretTraverseRate: buildingInfo?.turretTraverseRate ?? 200,
        fireArcDeg: buildingInfo?.fireArcDeg ?? 360
    };
}
