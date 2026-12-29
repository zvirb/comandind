export {
    CAMPAIGN_CARRYOVER_VERSION,
    DEFAULT_CARRYOVER_RULES,
    resolveCarryOverRules,
    computeCarriedStockpile,
    encodeExploredMask,
    decodeExploredMask,
    serializeExploredVisibility,
    restoreExploredVisibility,
    captureCampaignCarryOver,
    serializeCampaignCarryOver,
    deserializeCampaignCarryOver,
    applyCampaignCarryOver
} from "./carryOver.js";
