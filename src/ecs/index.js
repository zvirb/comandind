/**
 * ECS (Entity-Component-System) Module
 * Export all ECS classes for easy importing
 */

// Core ECS classes
export { Entity } from "./Entity.js";
export { World } from "./World.js";
export { EntityFactory } from "./EntityFactory.js";
export { ObjectPool, ComponentPoolRegistry } from "./ObjectPool.js";

// Base classes
export { Component } from "./Component.js";
export { System } from "./System.js";

// Components
export {
    TransformComponent,
    VelocityComponent,
    SpriteComponent,
    HealthComponent,
    UnitComponent,
    BuildingComponent,
    MovementComponent,
    CombatComponent,
    AIComponent,
    SelectableComponent,
    CommandComponent
} from "./Component.js";

// Systems
export {
    MovementSystem,
    RenderingSystem,
    UnitMovementSystem,
    CombatSystem,
    AISystem
} from "./System.js";

export { SelectionSystem } from "./SelectionSystem.js";
export {
    DRAG_THRESHOLD_PX,
    DEFAULT_DOUBLE_CLICK_MS,
    DEFAULT_DOUBLE_CLICK_RADIUS_PX,
    getEntityFaction,
    getEntityTypeKey,
    isBuildingEntity,
    isOwnSelectable,
    getSelectionShapeSpec,
    getHealthBarColor,
    entityContainsPoint,
    hitTestPoint,
    computeDragBox,
    hitTestBox,
    selectSameTypeInViewport
} from "./selectionMath.js";
export { HarvesterAISystem } from "./HarvesterAISystem.js";
export {
    KEEP_CLEAR_IDLE_MS,
    YIELD_RETURN_MS,
    NON_HAULER_REROUTE_MS,
    BLOCKED_NOTICE_MS,
    VehicleClearanceSystem
} from "./VehicleClearanceSystem.js";
export {
    isDedicatedDockBuilding,
    dockRectTilesOfBuilding,
    overlappingRefineryDock,
    isNarrowGatewayTile,
    collectKeepClearZones,
    zoneAtWorldPoint,
    unitBelongsInZone,
    isForbiddenParkingSpot,
    findClearParkingSpot,
    describeKeepClearZone,
    isGroundVehicle
} from "./keepClearZones.js";
export {
    RESOURCE_STAGE_COUNT,
    CRYSTAL_VARIANTS,
    computeResourceStage,
    BlossomTreeComponent,
    ResourceFieldSystem,
    MAX_DOCK_VEHICLE_LENGTH_TILES,
    DOCK_BAY_LENGTH_TILES,
    DOCK_BAY_WIDTH_TILES,
    QUEUE_SLOT_SPACING_TILES,
    DEFAULT_UNLOAD_ANIMATION_MS,
    UNLOAD_PHASES,
    DEFAULT_REFINERY_RESOURCES,
    computeUnloadPhase,
    computeDockGeometry,
    RefineryDockQueue,
    MOBILE_MINE_UNIT_ID,
    SOLID_SEAM_RESOURCES,
    DEFAULT_MOBILE_MINE_CAPACITY,
    DEFAULT_MOBILE_MINE_DIG_RATE,
    DEFAULT_MOBILE_MINE_DIG_INTERVAL_MS,
    MOBILE_MINE_REASONS,
    MobileMineComponent,
    isMobileMineEntity,
    isSeamPocketOccupied,
    canUnpackMobileMine,
    unpackMobileMine,
    MobileMineSystem,
    METAL_TRUCK_UNIT_ID,
    METAL_TRUCK_SOLID_RESOURCES,
    OIL_TANKER_RESOURCES,
    DEFAULT_METAL_TRUCK_CAPACITY,
    DEFAULT_METAL_TRUCK_LOAD_RATE,
    DEFAULT_METAL_TRUCK_LOAD_INTERVAL_MS,
    DEFAULT_METAL_TRUCK_UNLOAD_MS,
    DEFAULT_PICKUP_RADIUS,
    DEFAULT_DROPOFF_RADIUS,
    MetalTruckComponent,
    getLandExtractorInfo,
    canTruckLoadFromExtractor,
    transferFromExtractorToTruck,
    MetalTruckSystem,
    FOOD_HARVESTER_UNIT_ID,
    MIN_HERD_BREEDING_ANIMALS,
    DEFAULT_FOOD_HARVESTER_CAPACITY,
    DEFAULT_FOOD_HARVESTER_REAP_MS,
    DEFAULT_FOOD_HARVESTER_COLLECT_MS,
    DEFAULT_FOOD_HARVESTER_UNLOAD_MS,
    DEFAULT_FOOD_PICKUP_RADIUS,
    FoodHarvesterComponent,
    herdKeyOfAnimal,
    selectCollectableFromHerd,
    FoodHarvesterSystem,
    DEFAULT_POLLUTION_CYCLE_MS,
    PollutionSystem
} from "./economy/index.js";
export {
    WORK_DECISION_STEPS,
    WORK_WAIT_REASONS,
    WORK_CLICK_ACTIONS,
    DEFAULT_WORK_VEHICLE_RULES,
    getWorkVehicleRules,
    decideWorkVehicleStep,
    isAutoWorkEnabled,
    setWorkVehicleParked,
    clearWorkVehiclePark,
    setKindAutoWork,
    isWorkVehicle,
    resolveWorkClickAction
} from "./economy/workVehicleRules.js";
export {
    DEFAULT_CONVOY_RAIDING_RULES,
    extractDestroyableLoads,
    resolveCrateDropShare,
    HaulageCrateSystem
} from "./economy/HaulageCrateSystem.js";
export {
    AIR_STATES,
    FLIGHT_MODES,
    AIRCRAFT_SPECS,
    resolveAircraftSpec,
    getRunwayLength,
    HelipadComponent,
    AircraftComponent,
    canWeaponHitAircraft,
    AirUnitSystem,
    resolveCarrierDeckSpec,
    CarrierDeckComponent,
    getCarrierDeckSummary,
    CarrierSystem,
    FallingAircraftComponent,
    FallingAircraftSystem
} from "./air/index.js";
export {
    REFUEL_COMMAND,
    LOW_FUEL,
    RESTART_FUEL,
    FuelComponent,
    SupplySourceComponent,
    hasPower
} from "./supply/fuel.js";
export { AIR_DROP_REASONS, SupplySystem, takeBaseFuel } from "./supply/SupplySystem.js";
export {
    MCV_UNIT_IDS,
    YARD_BUILDING_ID,
    MCV_DEPLOY_FOOTPRINT,
    DEPLOY_REASONS,
    isMcvEntity,
    isConstructionYardEntity,
    canDeployMcv,
    deployMcvToYard,
    packUpYardToMcv,
    McvDeploySystem
} from "./deploy/index.js";
export {
    ProjectileSystem,
    DEFAULT_POOL_MAX_SIZE,
    BALLISTIC_HIT_RADIUS,
    HOMING_HIT_RADIUS,
    BALLISTIC_ARC_FACTOR,
    MAX_BALLISTIC_PEAK_HEIGHT,
    createProjectileRecord,
    resetProjectileRecord
} from "./combat/ProjectileSystem.js";
export {
    BUILDING_DAMAGE_STATES,
    DEFAULT_RUBBLE_DURATION_MS,
    DAMAGED_THRESHOLD,
    CRITICAL_THRESHOLD,
    getBuildingDamageState,
    getBuildingExplosionSize,
    RubbleComponent,
    BuildingDamageSystem
} from "./combat/BuildingDamageSystem.js";
export {
    FLAMMABILITY,
    DEFAULT_FIRE_RULES,
    BuildingFireComponent,
    BuildingFireSystem,
    flammabilityOf,
    igniteEntity,
    extinguishEntity,
    extinguishInRadius,
    igniteFromGroundFire,
    isSeparatedByRoad
} from "./combat/BuildingFireSystem.js";
export {
    MAX_PIER_BERTHS,
    PIER_MOOR_RADIUS_TILES,
    PIER_BOARD_SPEED_MULTIPLIER,
    BEACH_BOARD_SECONDS,
    PIER_BOARD_SECONDS,
    isPierBuilding,
    canBuildOrRepairShips,
    PierDockComponent,
    getPierBerthSpots,
    PierSystem
} from "./building/pier.js";
export {
    DEFAULT_WRECK_DURATION_MS,
    DEFAULT_MAX_WRECKS,
    WRECK_CLASSES,
    WreckComponent,
    classifyUnitDeath,
    UnitDeathSystem
} from "./combat/UnitDeathSystem.js";
export { splashShare, splashHits } from "./combat/splash.js";
export {
    SUPERWEAPON_KINDS,
    SUPERWEAPON_META,
    DEFAULT_SUPERWEAPON_RULES,
    superweaponKindForFaction,
    isSuperweaponBuildingDef,
    isSuperweaponBuilding,
    resolveSuperweaponKind,
    getSuperweaponRadiusTiles,
    predictGasDrift,
    computeSplinterDartAssignments,
    SuperweaponSystem
} from "./combat/SuperweaponSystem.js";
export {
    DEFAULT_VETERANCY_RULES,
    VeterancySystem,
    awardEntityMilliXp,
    canUnitGainVeterancy,
    computeCombatAwardMilliXp,
    computeRankForMilliXp,
    entityVeterancyValue,
    formatRankGlyphs,
    getEntityVeterancyRank,
    getRankModifiers,
    getUnitCombatModifiers,
    rankThresholdMilliXp,
    resolveVeterancyRules,
    setEntityVeterancyRank,
    veterancyTierLabel
} from "./combat/veterancy.js";
export {
    STANCES,
    DEFAULT_STANCE,
    STANCE_LIST,
    normalizeStance,
    isValidStance,
    stanceOf,
    recordIncomingFire,
    isProvokedBy,
    canAutoTargetInStance,
    canChaseInStance,
    stanceAlertRadiusPx,
    stanceChaseLimitPx
} from "./combat/stances.js";
export {
    UNIT_PRODUCER_CAPABILITIES,
    isUnitProducerBuilding,
    selectedRallyProducers,
    isPointOnBuilding,
    resolveRallyDestination,
    applyRallyOrderToSpawnedUnit
} from "./building/rallyPoints.js";
export {
    OUT_OF_REACH_ALLY_TILES,
    GUARD_CLOSE_IN_TILES,
    HOLD_SIGN_DURATION_MS,
    hasHoldSign,
    hasReachableFiringPosition,
    clearOutOfReachReaction,
    notifyOutOfReachHit,
    stepOutOfReachReaction,
    stepUnarmedOutOfReachReactions
} from "./combat/outOfReachReaction.js";
export { GuardFatigueComponent, GuardFatigueSystem } from "./GuardFatigueSystem.js";
export {
    EmotionComponent,
    EmotionSystem,
    DEFAULT_EMOTION_RULES,
    validateEmotionData,
    assertValidEmotionData,
    clampEmotion,
    steadyNervePercent,
    restingPrideForRank,
    createInitialEmotionState,
    computePanicLine,
    scaleFearGain,
    applyEmotionEvents,
    stepEmotionState,
    getCombatEmotionModifiers,
    applyCombatModifierPermille,
    doesUnitFeel,
    canUnitPanic,
    exportUnitLoyaltyState,
    restoreUnitLoyaltyState,
    isUnitPanicking,
    isUnitFleeingInPanic,
    isOrderDeferredInPanic,
    buildSavedUnitOrder,
    snapshotCurrentOrder,
    formatUnitPanicStatus,
    choosePanicDestination
} from "./emotion/index.js";
export {
    NAVAL_REPAIR_RADIUS_TILES,
    DEFAULT_NAVAL_REPAIR_SECONDS,
    NavalRepairQueue,
    findWaterExitSpot
} from "./building/navalYard.js";
export {
    DEFAULT_LOAD_RADIUS_TILES,
    DEFAULT_UNLOAD_RADIUS_TILES,
    TransportComponent,
    UnitTransportSystem,
    canCarryUnit,
    boardPassenger,
    unloadPassengers,
    killPassengers
} from "./transport/UnitTransportSystem.js";
export {
    UNDER_FIRE_POLICIES,
    WAVE_PHASES,
    WAVE_MODES,
    DEFAULT_BOMBARD_SECONDS,
    MIN_BOMBARD_SECONDS,
    MAX_BOMBARD_SECONDS,
    TURN_BACK_LOSS_RATIO,
    clampBombardSeconds,
    proposeLandingWaves,
    isStormActive,
    computeFormationOffsets,
    avoidWreckPosition,
    beachKey,
    createWaveLandingOperation,
    cancelWaveLandingOperation,
    serializeWaveLandings,
    restoreWaveLandings,
    WaveLandingSystem
} from "./transport/WaveLandingSystem.js";
export {
    DEFAULT_SINK_SECONDS,
    ShipTurretComponent,
    SinkingShipComponent,
    isNavalEntity,
    canShipEngageTarget,
    aimShipTurrets,
    NavalCombatSystem
} from "./combat/navalCombat.js";
export {
    SINK_STYLES,
    WRECK_STATES,
    SINK_DURATION_BY_ROLE,
    SHIP_HULL_DIMENSIONS,
    resolveShipRole,
    isCapitalShip,
    navalClassFor,
    sinkDurationForShip,
    shipHullDimensionsFor,
    pickSinkingStyle,
    wreckStateFor,
    computeShipWreckTiles,
    ShipWreckComponent,
    SeaDebrisComponent,
    rebuildTileMapShipWrecks,
    ShipWreckSystem
} from "./combat/shipWrecks.js";
export {
    OFFSHORE_RIG_UNIT_ID,
    TANKER_BARGE_UNIT_ID,
    OFFSHORE_HAUL_RESOURCES,
    OffshoreRigComponent,
    TankerBargeComponent,
    canUnpackOffshoreRig,
    unpackOffshoreRig,
    triggerOffshoreOilSlick,
    OffshoreOilSystem
} from "./economy/OffshoreOilSystem.js";
export {
    SUPPLY_DUMP_BUILDING_ID,
    DEFAULT_SUPPLY_DUMP_RULES,
    DUMP_SETUP_REASONS,
    resolveSupplyDumpRules,
    SupplyDumpComponent,
    canDeploySupplyDump,
    deploySupplyDump,
    canBuildFieldWorkFromDump,
    computeDumpBurnDamage,
    captureSupplyDump,
    scuttleSupplyDump,
    withdrawFromSupplyDump,
    estimateDumpDieselMinutes,
    SupplyDumpSystem
} from "./economy/SupplyDumpSystem.js";
export {
    UNLOAD_KINDS,
    CRAFT_STATES,
    DEFAULT_SEA_ROUTE_RULES,
    resolveSeaRouteRules,
    unloadDurationForKind,
    createSeaRoute,
    selectMixedSeaCargo,
    computeRouteInTransit,
    computeSafeSeaWaypoint,
    estimateSeaRouteThroughput,
    serializeSeaRoutes,
    restoreSeaRoutes,
    serializeFloatingCrates,
    restoreFloatingCrates,
    SeaRouteSystem
} from "./economy/SeaRouteSystem.js";
export {
    STEALTH_KINDS,
    DEFAULT_STEALTH_RULES,
    MIRAGE_IDS,
    INFILTRATOR_IDS,
    CROUCH_IDS,
    CIVILIAN_DISGUISE_IDS,
    DETECTOR_RADII_TILES,
    getStealthKind,
    StealthSystem
} from "./StealthSystem.js";
