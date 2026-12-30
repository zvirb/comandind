export {
    BIOMES,
    DEFAULT_TILE_SIZE,
    MOVEMENT_CLASSES,
    GROW_DIRECTIONS,
    TERRAIN,
    TERRAIN_BY_ID,
    TERRAIN_COST,
    TERRAIN_NAME,
    TILE_FLAGS,
    TileMap,
    WATER_DEPTH,
    computeWaterDepth,
    waterDepthAt
} from "./TileMap.js";

export { MapShift } from "./MapShift.js";
export { LARGEST_VEHICLE_WIDTH, growMap } from "./growMap.js";
export {
    GROUND_BLOCK_SIZE,
    GROUND_BLOCK_TILES,
    GROUND_CHANNELS,
    GROUND_CHANNEL_INDEX,
    GroundState,
    canChannelMarkTerrain
} from "./GroundState.js";
export {
    WIND_DIRECTIONS,
    WIND_EPOCH_MINUTES,
    WIND_NOTICE_MINUTES,
    WIND_STRENGTHS,
    WIND_STRENGTH_INFO,
    epochWind,
    getWind,
    windAngleDiffDeg,
    windFlagPoints,
    windSmokeLean,
    windTreeSkewX
} from "./wind.js";
export {
    seedSalt,
    borderHash2D,
    borderNoise2D,
    sampleSoftBorder,
    buildSoftLandCornerGrid,
    groundMacroFieldAt,
    groundTileTintAt,
    sampleBorderNeighbor,
    collectSoftBorderStamps
} from "./groundBorder.js";
export {
    SHELL_STAGES,
    BURN_STAGES,
    SHELL_CRATER_SMALL_MIN,
    SHELL_CRATER_LARGE_MIN,
    BURN_GREY_ASH_MIN,
    BURN_BLACK_CHAR_MIN,
    DEFAULT_BATTLE_GROUND_RULES,
    getShellStage,
    getBurnStage,
    classifyWeaponBlast,
    getWetnessBurnMultiplier,
    getSurfaceBurnProfile,
    applyExplosionGroundMark,
    applyFireGroundMark,
    isCraterWaterFilled,
    stepShelledAndBurntGround
} from "./shelledAndBurntGround.js";
export {
    CRYSTAL_GROUND_STAGES,
    CRYSTAL_FAINT_VEINS_MIN,
    CRYSTAL_DEEP_VEINS_MIN,
    CRYSTAL_MAX_REACH_TILES,
    DEFAULT_CRYSTAL_GROUND_RULES,
    getCrystalGroundStage,
    computeCrystalNodeHalo,
    computeCrystalTargetAtDistance,
    collectWorldCrystalSources,
    buildCrystalEquilibriumTargets,
    seedInitialCrystalGround,
    applyCrystalSpreadWarning,
    applySplinterPatchGroundMark,
    applyCrystalGasGroundMark,
    applyCrystalResidueGroundMark,
    stepCrystalGround
} from "./crystalGround.js";
export {
    PIECE_BLOCK_TILES,
    PIECE_BLOCK_SHIFT,
    MAX_PIECES_PER_BLOCK,
    TRAIL_WORN_MIN,
    HARD_RUT_WORN_FLOOR,
    CROSSING_FLAGS,
    DEFAULT_TRACKS_AND_TRAILS_RULES,
    TrackStore,
    ensureTrackStore,
    classifyGroundMover,
    resolveTrackSurface,
    addGroundVisualPiece,
    recordTileCrossing,
    stepUnitMovementTracks,
    getTileTrackInfo,
    stepTracksAndTrails,
    GroundSightMemory
} from "./tracksAndTrails.js";
