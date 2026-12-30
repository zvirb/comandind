export {
    TIERS,
    ownedBuildings,
    tierSpec,
    tierBuildings,
    hasResearchedTier,
    currentTier,
    missingBuildings,
    missingResearchTier,
    nextTierResearch,
    buildOptions,
    unlockedResources,
    lockedCostErrors,
    lockedTierResearchErrors
} from "./techTree.js";
export {
    activeProducers,
    ProductionQueue
} from "./ProductionQueue.js";
export { findUnitExit } from "./unitExit.js";
export {
    DEFAULT_BUILD_RADIUS_TILES,
    PLACEMENT_REASONS,
    evaluateTileBuildability,
    footprintDistanceTiles,
    isNearFriendlyBuilding,
    evaluateBuildingPlacement,
    extractFriendlyBuildingFootprints
} from "./placementRules.js";
export {
    UNPOWERED_BASE_DEFENCE_IDS,
    RADAR_PREDICTED_DEFENCE_IDS,
    HIDDEN_UNTIL_FIRING_DEFENCE_IDS,
    effectiveBuildingPowerRequired,
    doesDefenceRequireBasePower,
    isHiddenAmbushDefence,
    resolveDefenceTargeting
} from "./baseDefences.js";
