import * as PIXI from "pixi.js";
import {
    Entity,
    World,
    EntityFactory,
    MovementSystem,
    RenderingSystem,
    UnitMovementSystem,
    CombatSystem,
    ProjectileSystem,
    UnitDeathSystem,
    FallingAircraftSystem,
    UnitTransportSystem,
    BuildingDamageSystem,
    NavalCombatSystem,
    ShipWreckSystem,
    AirUnitSystem,
    CarrierSystem,
    resolveWorkClickAction,
    BuildingFireSystem,
    PierSystem,
    AISystem,
    SelectionSystem,
    TransformComponent,
    UnitComponent,
    BuildingComponent,
    MovementComponent,
    EmotionComponent,
    EmotionSystem,
    GuardFatigueSystem,
    VeterancySystem,
    formatUnitPanicStatus,
    HealthComponent
} from "../ecs/index.js";
import { isInHangar, sideOf } from "../ecs/combat/targeting.js";
import { AnimalComponent, HarvesterComponent, ResourceNodeComponent } from "../ecs/ResourceComponents.js";
import { FoodHarvesterComponent } from "../ecs/economy/FoodHarvesterSystem.js";
import { MetalTruckComponent } from "../ecs/economy/MetalTruckSystem.js";
import { MobileMineComponent } from "../ecs/economy/MobileMineSystem.js";
import { WORK_CLICK_ACTIONS } from "../ecs/economy/workVehicleRules.js";
import { OffshoreOilSystem } from "../ecs/economy/OffshoreOilSystem.js";
import { ContainerQuaySystem } from "../ecs/building/containerQuay.js";
import { CrystalBatterySystem } from "../ecs/supply/crystalBattery.js";
import { applyVarietyBlockers } from "../rendering/terrainVariety.js";
import { ALERT_SEVERITIES, AlertManager, playAlertAudio } from "../ui/alertModel.js";
import { AlertFeed } from "../ui/AlertFeed.js";
import { MissionHud } from "../ui/MissionHud.js";
import { PointsBoard, pointsBoardModel, setEndMessage } from "../ui/PointsBoard.js";
import { WinWaysBoard, winWaysBoardModel, winWaysMessage } from "../ui/WinWaysBoard.js";
import { ShortageTracker, playShortageAudio } from "../game/shortageWarnings.js";
import { MatchEconomy, canTakeDeployOrder } from "../ecs/economy/MatchEconomy.js";
import { BaseStockSystem } from "../ecs/economy/BaseStockSystem.js";
import { SetEndSystem } from "../ecs/SetEndSystem.js";
import { SmallThingsSystem } from "../ecs/SmallThingsSystem.js";
import { SeaRouteSystem } from "../ecs/economy/SeaRouteSystem.js";
import { SupplyDumpSystem } from "../ecs/economy/SupplyDumpSystem.js";
import { MatchLandingSystem, hasOwnOrders, seaRouteStores, startSeaRoute } from "../ecs/transport/MatchLandingSystem.js";
import { LandingControls, landingNews } from "../ui/LandingControls.js";
import { TownTalkView } from "../ui/TownTalkView.js";
import { SIDE_NAMES } from "../game/townTalk.js";
import { WinWaysSystem } from "../ecs/WinWaysSystem.js";
import { TownRunSystem } from "../ecs/supply/TownRunSystem.js";
import { PowerSystem } from "../ecs/economy/PowerSystem.js";
import { PollutionSystem } from "../ecs/economy/PollutionSystem.js";
import { TransportSystem } from "../ecs/economy/TransportSystem.js";
import { BattleViews } from "../ui/BattleViews.js";
import { RadarContacts } from "../fog/RadarContacts.js";
import { FogCover, FogMap } from "../fog/FogCover.js";
import { ConvoySystem } from "../ecs/orders/ConvoySystem.js";
import { EscortSystem } from "../ecs/orders/EscortSystem.js";
import { GroupTaskSystem } from "../ecs/orders/GroupTaskSystem.js";
import { SCOUT_REASONS, ScoutSystem } from "../ecs/orders/ScoutSystem.js";
import { TeamSystem } from "../ecs/teams/TeamSystem.js";
import { TeamworkSystem } from "../ecs/teams/TeamworkSystem.js";
import { SmokeSystem } from "../ecs/combat/SmokeSystem.js";
import { CheckFirst } from "../ecs/teams/CheckFirst.js";
import { Leapfrog } from "../ecs/teams/Leapfrog.js";
import { Mines } from "../ecs/teams/Mines.js";
import { Retreat } from "../ecs/teams/Retreat.js";
import { ShareTargets } from "../ecs/teams/ShareTargets.js";
import { ShieldEachOther } from "../ecs/teams/ShieldEachOther.js";
import { TakeTurns } from "../ecs/teams/TakeTurns.js";
import { ThickSide } from "../ecs/teams/ThickSide.js";
import { Umbrella } from "../ecs/teams/Umbrella.js";
import { CarrierDismountSystem } from "../ecs/transport/CarrierDismountSystem.js";
import { GoneBuildings } from "../fog/GoneBuildings.js";
import { VisibilityGrid } from "../fog/VisibilityGrid.js";
import { hasWorkingRadar } from "../ecs/building/radar.js";
import { BaseBuildingSystem } from "../ecs/building/BaseBuildingSystem.js";
import { selectedRallyProducers } from "../ecs/building/rallyPoints.js";
import { RepairSystem } from "../ecs/combat/RepairSystem.js";
import { SpecialistAndHeroSystem } from "../ecs/combat/SpecialistAndHeroSystem.js";
import { MineSystem } from "../ecs/combat/MineSystem.js";
import { InfantrySuppressionSystem } from "../ecs/combat/InfantrySuppressionSystem.js";
import { BuildingProgressSystem } from "../ecs/building/BuildingProgressSystem.js";
import { PathfindingSystem } from "../ecs/PathfindingSystem.js";
import { Tutorial } from "../game/Tutorial.js";
import { MatchStatsTracker } from "../game/matchStats.js";
import { COMMAND_TYPES, CommandSystem } from "../core/CommandSystem.js";
import { packInBackground } from "../core/packInBackground.js";
import { captureFastCheckpoint, deserializeMatch, materializeCheckpoint } from "../core/SaveLoad.js";
import { createSmallThings } from "../map/smallThings.js";
import { placeSmallThings } from "../mapgen/smallThingPlaces.js";
import { createTownRecord, stepNeutralTowns } from "../game/neutralTowns.js";
import { settleTowns } from "../game/townBuildUp.js";
import { initTownResidents, stepTownspeople } from "../game/townspeople.js";
import { initTownReaction, stepTownReactions } from "../game/townReactions.js";
import { createCivilianSide, stepCivilianSide } from "../game/civilianSide.js";
import { initTownPopulation, stepAllTownPopulations } from "../game/townPopulation.js";
import { initTownWork, stepAllTownWork } from "../game/townWork.js";
import { initTownServices, stepAllTownServices } from "../game/townServices.js";
import { initTownMood, stepAllTownMoods } from "../game/townMood.js";
import { initTownInfluence, stepAllTownInfluence } from "../game/townInfluence.js";
import { initTownRequests, stepAllTownRequests } from "../game/townRequests.js";
import { stepTownEconomy } from "../game/townEconomy.js";
import { initTownIndustry, stepAllTownIndustry } from "../game/townIndustry.js";
import { initTownBuilder, isTownPlotBuildable, stepAllTownBuilders } from "../game/townBuilder.js";
import { initTownGathering, stepAllTownGathering } from "../game/townGathering.js";
import { initTownMines, stepAllTownMines } from "../game/townMine.js";
import { initTownTech, stepAllTownTech } from "../game/townTechTree.js";
import { stepEnergyConversions, stepTradeDeliveries } from "../ecs/supply/tradeDelivery.js";
import { checkTown } from "../mapgen/townRules.js";
import {
    createCivilianBuildingEntity,
    placeCivilianPlayerBuilding,
    placeRuralCivilianAssets,
    spawnCivilianPlayerStart,
    spawnSkirmishCivilianAssets
} from "./skirmishCivilians.js";
import { CIVILIAN_BUILDING_CATALOG } from "../mapgen/civilianBuildingCatalog.js";
import { MEMORY_CHECKPOINT_INTERVAL_MS } from "../core/crashRecovery.js";
import {
    applyCampaignCarryOver,
    captureCampaignCarryOver,
    deserializeCampaignCarryOver,
    restoreExploredVisibility,
    serializeExploredVisibility
} from "../campaign/carryOver.js";
import {
    normalizeCampaignDifficulty,
    resolveMissionForDifficulty,
    resolveStartingResourcesForDifficulty
} from "../campaign/campaignDifficulty.js";
import {
    SAMPLE_TEST_MISSION,
    applyMissionBaseDamage,
    buildMissionBriefing,
    loadMissionFile,
    withBuilderIfNoBase
} from "../campaign/missionFile.js";
import { MissionRuntime, spawnMissionEntities } from "../campaign/missionRuntime.js";
import { buildMissionMap } from "../campaign/missions/index.js";
import {
    getCampaignDefeatAid,
    loadCampaignMissionStart,
    loadCampaignProgress,
    recordCampaignDefeat,
    recordCampaignVictory,
    saveCampaignActiveMatch,
    saveCampaignMissionStart
} from "../campaign/campaignStore.js";
import { getSpeedPreset } from "../core/gameSpeed.js";
import { StepPacer } from "../core/StepPacer.js";
import { ChunkedTerrainRenderer } from "../rendering/ChunkedTerrainRenderer.js";
import { InfantryLookSystem } from "../rendering/InfantryLookSystem.js";
import { OrderQueueSystem } from "../ecs/orders/OrderQueueSystem.js";
import { AirLiftSystem, NO_LANDING_PLACE } from "../ecs/air/AirLiftSystem.js";
import { PadWorkSystem } from "../ecs/air/PadWorkSystem.js";
import { AircraftLookSystem } from "../rendering/AircraftLookSystem.js";
import { FallingAircraftLookSystem } from "../rendering/FallingAircraftLookSystem.js";
import { MineSignLookSystem } from "../rendering/MineSignLookSystem.js";
import { SmokeLookSystem } from "../rendering/SmokeLookSystem.js";
import { VehicleLookSystem } from "../rendering/VehicleLookSystem.js";
import { WildlifeSystem } from "../ecs/economy/WildlifeSystem.js";
import { WildlifeLook } from "../rendering/WildlifeLook.js";
import { FarmLookSystem } from "../rendering/FarmLookSystem.js";
import { RepairLookSystem } from "../rendering/RepairLookSystem.js";
import { BattleEffectsSystem } from "../rendering/BattleEffectsSystem.js";
import { SuperweaponLookSystem } from "../rendering/SuperweaponLookSystem.js";
import { SuperweaponSystem } from "../ecs/combat/SuperweaponSystem.js";
import { SlabEdgeLookSystem } from "../rendering/SlabEdgeLookSystem.js";
import { BuildingLookSystem } from "../rendering/BuildingLookSystem.js";
import { SmallThingsLookSystem } from "../rendering/SmallThingsLookSystem.js";
import { CivilianLookSystem } from "../rendering/CivilianLookSystem.js";
import { WreckLookSystem } from "../rendering/WreckLookSystem.js";
import { ShipWreckLookSystem } from "../rendering/ShipWreckLookSystem.js";
import { HaulageCrateLookSystem } from "../rendering/HaulageCrateLookSystem.js";
import { StandingLayerSystem } from "../rendering/StandingLayerSystem.js";
import { MineWorksLookSystem } from "../rendering/MineWorksLookSystem.js";
import { NightLookSystem } from "../rendering/NightLookSystem.js";
import { buildingHeightTiles } from "../rendering/lightRays.js";
import { DayNightSystem } from "../ecs/DayNightSystem.js";
import { StealthSystem } from "../ecs/StealthSystem.js";
import { GroundSystem } from "../ecs/GroundSystem.js";
import { WindSystem } from "../ecs/WindSystem.js";
import { WeatherSystem } from "../ecs/WeatherSystem.js";
import { WeatherLook } from "../rendering/WeatherLook.js";
import { TOWN_WEATHER } from "../map/weather.js";
import { TerrainTileAtlas } from "../rendering/TerrainTileAtlas.js";
import { BaseControls, powerReading } from "../ui/BaseControls.js";
import { MatchTaskController, TASKS_COPY, endlessWords } from "../ui/matchTask.js";
import { TaskBar } from "../ui/TaskBar.js";
import { PanelManager } from "../ui/PanelManager.js";
import { ResourceBar } from "../ui/ResourceBar.js";
import { installTouchHoldHints } from "../ui/touchHoldHint.js";
import { ResourceIncomeTracker, countPlayerArmy, detectActiveIncomeSources } from "../ui/resourceVisibility.js";
import { currentTier, ownedBuildings } from "../ecs/building/techTree.js";
import { Minimap } from "../ui/Minimap.js";
import { BigMapOverlay } from "../ui/BigMapOverlay.js";
import { addArrivalTracks } from "../map/tracksAndTrails.js";
import { generateCampaignGround, growMap, growMapAsync } from "../map/growMap.js";
import { shiftStripMineSite } from "../map/stripMines.js";
import { resourceDisplayName } from "../ui/kit/cameo.js";
import { compassOf, nearestFreePit, oreHint, oreWaitedFor } from "../ui/oreHint.js";
import { shiftBolideCrater, shiftDieselSeep, shiftMarineOilSeep } from "../map/mapFeatures.js";
import { mapDataToTileGrid, normalizeBiome } from "../rendering/terrainChunkMath.js";
import { getMorningMistOpacity } from "../map/wetlandRegion.js";
import { DEFAULT_TILE_SIZE, TERRAIN, TileMap } from "../map/TileMap.js";
import { applyTheme, prefersReducedMotion } from "../theme/css.js";
import { effectiveShapeCues, loadSettings, subscribeSettings } from "../ui/settingsStore.js";
import { SCENES } from "../core/SceneManager.js";
import { hasSea, matchFactions, needsSea } from "../data/matchArt.js";
import { isSpriteTest, spawnSpriteTest } from "../dev/spriteTest.js";
import { GroundDebugController, isGroundDebug, seedGroundDebugSample } from "../dev/groundDebug.js";
import { cameraScroll } from "./cameraScroll.js";
import { getActiveControls, getDeviceLayout, getDeviceProfile, setControlModePreference, subscribeDeviceProfile } from "../core/deviceProfile.js";
import { MatchWakeLock } from "../core/phoneMatchSession.js";
import { pictureSet } from "../rendering/pictureSets.js";
import {
    PhoneFrameWatchdog,
    formatPictureMemorySummary,
    measureMatchPictureMemory,
    nextSmallerPictureSet,
    readDeviceMemoryGb,
    resolveMatchPoolLimits
} from "../rendering/phoneBudget.js";
import { MatchAttention } from "./matchAttention.js";
import { SCROLL_AXES, edgeScrollVelocity, resolveEscapeAction } from "./gameInput.js";
import { CursorController, edgeScrollCursor, resolveMatchCursor } from "../ui/cursorResolver.js";
import { GroupCommands } from "./groupCommands.js";
import { Rivals } from "./rivals.js";
import { MatchShortcuts } from "./matchShortcuts.js";
import { KeyMap, readKeyboardLayout } from "../core/keyMap.js";
import { openKeyList } from "../ui/KeyList.js";
import { TechTreeScreen } from "../ui/TechTreeScreen.js";
import {
    AUTOSAVE_INTERVAL_MS,
    deleteMatchSlot,
    formatPlayTime,
    listSaveMetas,
    loadMatchSlot,
    saveAutosave,
    saveMatchSlot,
    saveNamedMatch,
    stashUnloadAutosave
} from "../core/saveStore.js";
import { storeReplay } from "../core/replayStore.js";
import { MatchPlayback, MatchRecording, replayLaunch } from "../game/matchReplay.js";
import { ReplayBar } from "../ui/ReplayBar.js";
import { InGameMenu } from "../ui/InGameMenu.js";
import { SaveLoadDialog } from "../ui/SaveLoadDialog.js";
import { SettingsScreen } from "../ui/SettingsScreen.js";
import { confirmDialog, hasOpenDialog } from "../ui/kit/dialog.js";
import { configureGroundLift } from "../map/groundLift.js";
import { FACTION_IDS, NEUTRAL_FACTION, movementClassOf, navWidthOf, startingLoadoutForFaction } from "../data/gameData.js";
import {
    addFactionResource,
    createMatchState,
    getStartingUnitSpecs,
    getFactionResources,
    setMatchPaused,
    setMatchSpeed,
    toggleMatchPause,
    takeWorldSteps,
    stepInterpolation
} from "../game/matchState.js";
import {
    attachUniqueFactionAliases,
    colorOfSide,
    migrateSavedMatchToPlayers,
    normalizeMatchPlayers,
    resolvePlayer,
    sidesOfMatch
} from "../game/players.js";
import { basesOf } from "../game/baseStocks.js";
import { collectSideAssets, evaluateMatchOutcome, getLivingAllies, isSideOut, labelOfSide, ordinalPlace } from "../game/winConditions.js";
import { PostDefeatOverlay, remainingStoresTotal } from "../ui/PostDefeatOverlay.js";
import { getFactionTradeRatio } from "../ecs/economy/trade.js";
import { DEFAULT_TRADE_RATIO, DIESEL_BURN } from "../game/resources.js";
import { AIR_DROP_REASONS, FuelComponent, SupplySystem } from "../ecs/supply/index.js";
import { MatchSounds } from "../audio/MatchSounds.js";
import { patchHint } from "../ui/orePatches.js";
import { SeepOverlay, seamsForSelection, seepsForSelection } from "../ui/SeepOverlay.js";
import { FuelRangeOverlay } from "../ui/FuelRangeOverlay.js";
import { GroupOrderOverlay } from "../ui/GroupOrderOverlay.js";
import { TownPanel } from "../ui/TownPanel.js";
import { GuardOverlay } from "../ui/GuardOverlay.js";
import { SupplyOverlay } from "../ui/SupplyOverlay.js";
import { ChristmasMode } from "../christmas/ChristmasMode.js";
import { SkirmishMatchAI } from "../ai/SkirmishMatchAI.js";
import { SpriteComponent } from "../ecs/Component.js";
import { drawLivePlaces, keepShownPlaces } from "../ecs/shownPlaces.js";
import { animalSpriteId } from "../game/livestock.js";
import { HintCard } from "../ui/HintCard.js";
import { acrossWaterHintFacts, acrossWaterHintsFor, createAcrossWaterHintTracker, findStartingLandingCraftSpot, homeLand } from "../game/acrossTheWaterMode.js";
import { button, el } from "../ui/kit/controls.js";
import { log } from "../utils/logger.js";

/** How long a message to the player stays on the screen. */
/** So much ground round the place of a hint shows once the player looks there. */
const HINT_PHOTO_TILES = 14;
const NOTICE_MS = 4000;
/** Clicks and modes that send aircraft somewhere, so that their fuel counts. */
const NO_LANDING_WORDS = "No clear ground there for the helicopter.";
const FLIGHT_ORDERS = new Set(["move", "attack", "waypoint"]);
const FLIGHT_MODES = new Set(["attack-move", "guard", "deploy"]);
const ORE_HINT_MS = 10000;

const GOAL_MARKS_MS = 200; // families walk, so their marks move

/** An arrow that hangs over the place of a goal. */
function drawGoalMark(g, { x, y, optional }, seconds) {
    const tip = y - 14 + Math.sin(seconds * 3) * 5;
    g.poly([x, tip, x - 15, tip - 20, x - 6, tip - 20, x - 6, tip - 38, x + 6, tip - 38, x + 6, tip - 20, x + 15, tip - 20])
        .fill({ color: optional ? 0xfef3c7 : 0xfbbf24, alpha: 0.95 })
        .stroke({ width: 2, color: 0x0b0d10, alpha: 0.9 });
}

/**
 * The match itself. enter() builds the ECS world, its systems and the game
 * controls; exit() tears all of it down so the next match starts clean.
 *
 * Long-lived services (application, camera, input handler, game data,
 * texture atlases, performance monitor, UI update manager) are created once
 * at boot and passed in as `services`; the scene only borrows them.
 * `services.debug` (?debug=1) turns on the performance HUD and debug keys.
 */
export class GameScene {
    constructor(manager, services) {
        this.manager = manager;
        this.services = services;
        this.world = null;
        this.match = null;
        this.entityFactory = null;
        this.pathfindingSystem = null;
        this.selectionSystem = null;
        this.suppressionSystem = null;
        this.commandSystem = null;
        this.mapData = null;
        this.mapSeed = null;
        this.mapBiome = "temperate";
        this.tileMap = null; // the ground units drive on
        this.terrainRenderer = null;
        this.minimap = null;
        this.fog = null; // the cover over ground out of sight
        this.contacts = null; // which enemies the radar map may show
        this.dayNight = null;
        this.stealthSystem = null; // deterministic day/night cycle and tile lighting (M16)
        this.weather = null; // rain, snow and sandstorms (M15)
        this.weatherLook = null;
        this.nightLook = null; // blue night tint and pooled light overlays
        this.windSystem = null; // deterministic map-wide wind (M31)
        this.groundSystem = null; // sparse persistent ground state ticker (M19)
        this.groundDebug = null; // ?debug=ground interactive brush overlay (M19)
        this.economy = null; // mines, trucks, harvesters and crystals, in matches with a map
        this.transport = null; // pipelines and trains
        this.pollutionSystem = null; // match-wide smog & corrosion (EC11)
        this.supply = null; // fuel, supply trucks and air drops, in matches with a map
        this.fuelRanges = null; // how far the selected aircraft can fly
        this.groupOrders = null; // the way of a convoy, the area of scouts and what they found
        this.rivals = null; // opponents that learned, or that an AI model leads
        this.groupCommands = null; // commands that a group carries out by itself, in words or from the list
        this.guardOverlay = null;
        this.townPanel = null;
        this.supplyOverlay = null;
        this.airDropButton = null;
        this.tradeButton = null;
        this.base = null; // buildings and power lines, in matches with a map
        this.baseControls = null;
        this.panelManager = null;
        this.cursorController = null;
        this._windowCursorCleanup = null;
        this.skirmishAI = null;
        this.unitDeathSystem = null;
        this.fallingAircraft = null;
        this.transportSystem = null;
        this.airLiftSystem = null;
        this.emotionSystem = null;
        this.christmas = null; // only while params.christmas is set
        this.playerId = FACTION_IDS[0];
        this.playerFaction = FACTION_IDS[0];
        this.localPlayer = null;
        this.winCondition = "destroy-buildings";
        this.superweaponsEnabled = true;
        this.matchPlayers = null;
        this.resourceBar = null;
        this.incomeTracker = new ResourceIncomeTracker();
        this.resourceHud = null;
        this.pauseButton = null;
        this.menuButton = null;
        this.surrenderDialog = null;
        this.inGameMenu = null;
        this.settingsOverlay = null;
        this.pauseBanner = null;
        this.notice = null;
        this.noticeTimer = null;
        this.sounds = null; // what the match sounds like, where the game has sound
        this.inputBindings = [];
        this.keyMap = new KeyMap();
        this.shortcuts = null; // what the keys do, and the places and alerts they go to
        this.keyList = null;
        this.techTree = null;
        this.contextLost = false;
        this.autoPausedForContextLoss = false;
        this.cleanupContextListeners = null;
        this._contextLossCheckpoint = null;
        this._contextLossFallbackTimer = null;
        this._contextLossRecovering = false;
        this.poolLimits = resolveMatchPoolLimits({ layout: "computer" });
        this.phoneFrameWatchdog = null;
        this.watchdogFrames = 0;
        this.watchdogElapsedSec = 0;
        this.wreckLooks = null;
        this.battleEffects = null;
        this._pictureSetSwapInFlight = false;
        this.startedAt = 0;
        this.ending = false;
        this.participatingSides = new Set();
        this.eliminatedSides = new Set();
        this.result = null;
        this.postDefeatOverlay = null;
        this.mapMarksGraphic = null;
        this._sightRoleKey = null;
        this.matchTask = null;
        this.taskBar = null;
        this.invertZoom = false;
        this.fpsCounterEl = null;
        this.fpsFrames = 0;
        this.fpsElapsedSec = 0;
        this._lastRenderNowMs = null;
        this._renderedSinceLastTick = false;
        this.stepAhead = null; // begun before it is due: { deltaTime, ms: time so far, isFinished } (P12)
        this.pacer = new StepPacer();
        this._stepWorkMs = 0; // since the last picture
        drawLivePlaces();
        this.unsubscribeSettings = null;
        this.lastColorVision = null;
        this.alertManager = null;
        this.alertFeed = null;
        this._wasLowPower = false;
        this.bigMap = null;
        this.recording = null; // of this match, for the replay (E15)
        this.playback = null; // of an earlier one that is being watched
        this.replayBar = null;
    }

    /** `params.savedMatch` is what saveMatch() returned; the match then goes on from there. */
    enter(params = {}) {
        const { application, camera, inputHandler, gameData, textureAtlasManager } = this.services;
        const win = typeof window !== "undefined" ? window : null;
        const deviceLayout = getDeviceLayout(win);
        const deviceMemory = readDeviceMemoryGb(win);
        this.poolLimits = resolveMatchPoolLimits({ layout: deviceLayout, deviceMemory });
        this.phoneFrameWatchdog = new PhoneFrameWatchdog({ enabled: deviceLayout === "phone" });
        this.watchdogFrames = 0;
        this.watchdogElapsedSec = 0;
        this._contextLossCheckpoint = null;
        if (this._contextLossFallbackTimer) {
            clearTimeout(this._contextLossFallbackTimer);
            this._contextLossFallbackTimer = null;
        }
        this._contextLossRecovering = false;
        const saved = params.savedMatch ? JSON.parse(params.savedMatch) : null;
        if (saved) params = { ...params, ...saved.meta.params, seed: saved.seed };
        const carryData = !saved && params.carryOver
            ? (typeof params.carryOver === "string"
                ? deserializeCampaignCarryOver(params.carryOver).carryOver
                : (params.carryOver.carryOver ?? params.carryOver))
            : null;
        this.params = params;
        this.startedAt = Date.now();
        this.ending = false;
        this._lastRenderNowMs = null;
        this._renderedSinceLastTick = false;
        this.stepAhead = null; // begun before it is due: { deltaTime, ms: time so far, isFinished } (P12)
        this.pacer = new StepPacer();
        this._stepWorkMs = 0; // since the last picture
        drawLivePlaces();
        this.participatingSides = new Set();
        this.eliminatedSides = new Set();
        this.result = null;
        this._sightRoleKey = null;
        this.taskBar?.destroy?.();
        this.matchTask = new MatchTaskController();
        this.taskBar = new TaskBar({ matchTask: this.matchTask });
        this.contextLost = Boolean(application?.isContextLost?.());
        this.autoPausedForContextLoss = false;
        if (textureAtlasManager && typeof application?.setTextureAtlasManager === "function") {
            application.setTextureAtlasManager(textureAtlasManager);
        }
        this.bindContextLifecycle();
        this.keyMap.use(loadSettings().hotkeys);
        this.shortcuts = new MatchShortcuts(this);

        camera.reset();

        const campaignDifficulty = params.campaign
            ? normalizeCampaignDifficulty(params.campaign.difficulty || "normal")
            : null;
        this.campaignDifficulty = campaignDifficulty;

        const norm = normalizeMatchPlayers(params.players || params.mission?.players, {
            playerFaction: params.playerFaction || params.faction || FACTION_IDS[0],
            playerId: params.playerId || null
        });
        const migratedSave = saved ? migrateSavedMatchToPlayers(saved, norm.players) : null;
        const rawPlayers = migratedSave ? migratedSave.players : norm.players;
        this.matchPlayers = campaignDifficulty
            ? rawPlayers.map((p) => (
                p && p.isHuman === false && p.type !== "script"
                    ? { ...p, type: campaignDifficulty, aiDifficulty: campaignDifficulty }
                    : p
            ))
            : rawPlayers;
        this.matchStats = new MatchStatsTracker({ players: this.matchPlayers });
        this.oresTold = new Set(); // materials whose pit the player was pointed to
        const localPlayer = this.matchPlayers.find((p) => p.id === norm.playerId) || this.matchPlayers[0];
        this.localPlayer = localPlayer;
        this.playerId = localPlayer.id;
        this.playerFaction = localPlayer.faction;

        const initialSpeed = Number.isFinite(params.speed)
            ? params.speed
            : getSpeedPreset(params.speedId ?? this.services.speedId).multiplier;
        this.match = createMatchState({
            startingCredits: params.startingCredits ?? gameData.rules.startingCredits,
            startingResources: params.startingResources ?? gameData.rules.startingResources,
            players: this.matchPlayers,
            speed: initialSpeed,
            timeOfDay: params.timeOfDay || "cycle",
            superweapons: params.superweapons !== false,
            weather: params.weather === true,
            setEndMinutes: params.setEndMinutes ?? 0,
            setEndRules: gameData.rules.setEnd,
            winWays: params.campaign ? [] : params.extraWinConditions, // in the story nobody finds the cure
            rules: gameData.rules,
            online: Boolean(params.online)
        });
        if (campaignDifficulty && !saved && !carryData && this.match.resources?.[this.playerId]) {
            const missionStart = params.mission?.map?.startingResources;
            const scaledPlayerStart = missionStart && params.mission.resolvedDifficulty ? missionStart : resolveStartingResourcesForDifficulty({
                baseStartingResources: missionStart ?? params.startingResources ?? gameData.rules.startingResources,
                mission: params.mission || null,
                difficulty: campaignDifficulty,
                rules: gameData.rules
            });
            this.match.resources[this.playerId] = {
                ...this.match.resources[this.playerId],
                ...scaledPlayerStart
            };
        }
        this.winCondition = params.winCondition || "destroy-buildings";
        this.superweaponsEnabled = params.superweapons !== false;
        if (typeof document !== "undefined" && FACTION_IDS.includes(this.playerFaction)) {
            document.documentElement.dataset.lastFaction = this.playerFaction;
            document.documentElement.dataset.faction = this.playerFaction;
            try { localStorage.setItem("lastFaction", this.playerFaction); } catch { /* Session only. */ }
        }
        this.commandSystem = new CommandSystem({ defaultPlayerId: this.playerId });
        this.mapData = params.mapData || null;
        this.mapSeed = params.seed ?? this.mapData?.metadata?.seed ?? null;
        this.match.seed = this.mapSeed ?? 1; // towns, traffic, guards and ships draw their luck from it (E16)
        this.mapBiome = params.biome ?? this.mapData?.metadata?.climate ?? "temperate";
        Entity.nextId = 1; // the same match gives its things the same numbers, whatever was played before it (E15)
        this.world = new World({ seed: this.mapSeed ?? 1 });
        this.world.match = this.match;
        this.world.players = this.matchPlayers;
        this.world.getPlayer = (id) => resolvePlayer(this.match, id);
        this.entityFactory = new EntityFactory(this.world, gameData, textureAtlasManager, {
            getPlayer: (id) => resolvePlayer(this.match, id)
        });

        // How high plateaus and how deep pits are shown, and their shading (M69)
        configureGroundLift(gameData.rules?.terrainHeight);
        // Render generated terrain in cached chunks on the terrain layer (M02)
        if ((this.mapData || saved?.tileMap || carryData?.ground?.tileMap) && !params.christmas && !isSpriteTest() && application.layers?.terrain) {
            let tileGrid;
            if (saved) {
                this.tileMap = TileMap.fromJSON(saved.tileMap);
                if (!this.tileMap.acrossWaterKind && saved.meta?.params?.acrossWaterKind) {
                    this.tileMap.acrossWaterKind = saved.meta.params.acrossWaterKind;
                }
                if (saved.groundState && this.tileMap.ground) {
                    this.tileMap.ground.loadFromJSON(saved.groundState);
                }
                tileGrid = this.tileGridWith({ ...saved, ...saved.meta.features });
            } else if (carryData?.ground?.tileMap) {
                this.tileMap = TileMap.fromJSON(carryData.ground.tileMap);
                if (carryData.ground.groundState && this.tileMap.ground) {
                    this.tileMap.ground.loadFromJSON(carryData.ground.groundState);
                }
                tileGrid = this.tileGridWith({
                    stripMines: carryData.ground.stripMines || [],
                    dieselSeeps: carryData.ground.dieselSeeps || [],
                    marineOilSeeps: carryData.ground.marineOilSeeps || [],
                    bolideCraters: carryData.ground.bolideCraters || [],
                    blossomTrees: carryData.ground.blossomTrees || [],
                    startingPositions: carryData.ground.startingPositions || this.mapData?.startingPositions || []
                });
            } else {
                const renderTileSize = Math.max(gameData.getTileSize(), DEFAULT_TILE_SIZE);
                tileGrid = mapDataToTileGrid(this.mapData, renderTileSize);
                // Digging changes the seams, and the map data is used again for the next match
                tileGrid.stripMines = JSON.parse(JSON.stringify(tileGrid.stripMines || []));
                this.tileMap = TileMap.fromTileGrid(tileGrid);
                applyVarietyBlockers(this.tileMap, {
                    biome: this.mapBiome,
                    seed: tileGrid.seed ?? 0,
                    keepClear: [...(this.mapData?.startingPositions || []), ...(this.mapData?.keepClear || [])],
                    towns: this.mapData?.towns || [],
                    stripMines: tileGrid.stripMines || [],
                    dieselSeeps: tileGrid.dieselSeeps || [],
                    marineOilSeeps: tileGrid.marineOilSeeps || [],
                    bolideCraters: tileGrid.bolideCraters || [],
                    blossomTrees: tileGrid.blossomTrees || []
                });
            }
            const uiSettings = loadSettings();
            this.terrainRenderer = new ChunkedTerrainRenderer(application.renderer, tileGrid, {
                biome: this.mapBiome,
                tileAtlas: new TerrainTileAtlas(textureAtlasManager),
                ground: this.tileMap.ground,
                heights: this.tileMap,
                debugGround: isGroundDebug(),
                treesStand: true,
                repaintShare: 0.1,
                paintBudgetMs: 3,
                maxCachedChunks: this.poolLimits.maxCachedChunks,
                maxDirtyRebuildsPerFrame: 2,
                maxFullBuildsPerFrame: 1,
                prefetchMargin: this.poolLimits.prefetchMargin,
                asyncStaticOverlays: true,
                quality: uiSettings.display?.quality,
                reducedMotion: uiSettings.accessibility?.reducedMotion || prefersReducedMotion()
            });
            application.layers.terrain.addChild(this.terrainRenderer.container);
            const worldW = tileGrid.width * tileGrid.tileSize;
            const worldH = tileGrid.height * tileGrid.tileSize;
            camera.bounds = { x: 0, y: 0, width: worldW, height: worldH };
            const startList = this.mapData?.startingPositions || [];
            const startIdx = Number.isInteger(localPlayer?.startIndex) && localPlayer.startIndex >= 0 && localPlayer.startIndex < startList.length
                ? localPlayer.startIndex
                : 0;
            const start = startList[startIdx] ?? startList[0];
            const view = saved ? saved.meta.view : start && { x: start.x * tileGrid.tileSize, y: start.y * tileGrid.tileSize };
            if (view) {
                if (Number.isFinite(view.zoom)) camera.zoom(view.zoom); // saves from before 2 Jan 2027 have none
                camera.centerOn(view.x, view.y);
                camera.setPosition(camera.targetX, camera.targetY);
                if (camera.bounds) camera.applyBounds();
                camera.updateStagePosition();
            }
            this.terrainRenderer.updateViewport({
                x: camera.x,
                y: camera.y,
                width: camera.screenWidth / camera.scale,
                height: camera.screenHeight / camera.scale
            });
        }

        // Systems in priority order
        this.dayNight = new DayNightSystem(this.world, {
            match: this.match,
            tileMap: this.tileMap,
            rules: gameData.rules?.dayNight,
            towns: this.mapData?.towns || [],
            factions: sidesOfMatch(this.match)
        });
        this.world.addSystem(this.dayNight);
        this.stealthSystem = new StealthSystem(this.world, {
            tileSize: gameData.getTileSize(),
            unitDefs: gameData.units,
            buildingDefs: gameData.buildings
        });
        this.world.addSystem(this.stealthSystem);
        this.windSystem = new WindSystem(this.world, {
            getSeed: () => this.mapSeed ?? 1,
            match: this.match,
            rules: gameData.rules?.wind
        });
        this.world.addSystem(this.windSystem);
        this.terrainRenderer?.setWind?.(this.windSystem.wind);
        this.groundSystem = this.tileMap
            ? new GroundSystem(this.world, this.tileMap.ground, {
                tileMap: this.tileMap,
                rules: gameData.rules?.wetGround,
                battleGroundRules: gameData.rules?.battleGround,
                crystalGroundRules: gameData.rules?.crystalGround,
                trackRules: gameData.rules?.tracksAndTrails,
                onAmbientStepChange: () => this.terrainRenderer?.invalidateAll?.()
            })
            : null;
        if (this.groundSystem) this.world.addSystem(this.groundSystem);
        this.weather = new WeatherSystem(this.world, {
            match: this.match,
            getSeed: () => this.mapSeed ?? 1,
            biome: this.mapBiome,
            rules: gameData.rules.weather,
            groundSystem: this.groundSystem,
            dayNight: this.dayNight
        });
        this.world.addSystem(this.weather);
        this.world.addSystem(new MovementSystem(this.world));
        this.pathfindingSystem = new PathfindingSystem(this.world, this.tileMap);
        if (this.groundSystem) this.groundSystem.nav = this.pathfindingSystem.nav;
        this.pathfindingSystem.prepare(gameData.getAvailableUnits().map((unit) => ({
            movementClass: movementClassOf(unit),
            navWidth: navWidthOf(unit)
        })));
        this.world.addSystem(new CarrierDismountSystem(this.world, { tileMap: this.tileMap, unitDefs: gameData.units }));
        this.world.addSystem(new EscortSystem(this.world, { tileMap: this.tileMap, rules: gameData.rules.escort }));
        this.world.addSystem(new TeamSystem(this.world, { match: this.match, pathfinding: this.pathfindingSystem, tileMap: this.tileMap }));
        const { teamwork: teamworkRules, combat: combatRules } = gameData.rules;
        const shield = new ShieldEachOther(this.world, { tileMap: this.tileMap, pathfinding: this.pathfindingSystem, rules: gameData.rules.shield });
        const leapfrog = new Leapfrog(this.world, { eyes: shield, tileMap: this.tileMap, match: this.match, rules: gameData.rules.leapfrog });
        this.world.addSystem(new TeamworkSystem(this.world, { match: this.match, rules: teamworkRules })
            .register(shield)
            .register(new Umbrella(this.world, { tileMap: this.tileMap, pathfinding: this.pathfindingSystem, rules: gameData.rules.umbrella }))
            .register(new TakeTurns(this.world, { eyes: shield, tileMap: this.tileMap, pathfinding: this.pathfindingSystem, rules: gameData.rules.takeTurns, repair: gameData.rules.repair }))
            .register(new ShareTargets(this.world, { eyes: shield, tileMap: this.tileMap, combatRules, rules: gameData.rules.shareTargets }))
            .register(leapfrog)
            .register(new Mines(this.world, {
                pathfinding: this.pathfindingSystem, match: this.match, tileMap: this.tileMap, rules: gameData.rules.mines,
                onAsk: ({ side }) => {
                    if (side === this.playerId) this.showNotice("A minefield blocks the only way. Send the team there again to drive through, or clear it with engineers.");
                }
            }))
            .register(new CheckFirst(this.world, { eyes: shield, pathfinding: this.pathfindingSystem, match: this.match, tileMap: this.tileMap, rules: gameData.rules.check }))
            .register(new Retreat(this.world, { eyes: shield, leapfrog, tileMap: this.tileMap, rules: gameData.rules.retreat }))
            .register(new ThickSide(this.world, { eyes: shield, tileMap: this.tileMap, rules: gameData.rules.thickSide, combatRules, hitSeconds: teamworkRules?.hitSeconds })));
        this.world.addSystem(new ConvoySystem(this.world, { match: this.match, tileMap: this.tileMap, rules: gameData.rules.convoy }));
        this.world.addSystem(new ScoutSystem(this.world, { match: this.match, tileMap: this.tileMap, rules: gameData.rules.scouting }));
        this.world.addSystem(new GroupTaskSystem(this.world, { match: this.match, tileMap: this.tileMap }));
        this.world.addSystem(new TownRunSystem(this.world, { match: this.match, tileSize: gameData.getTileSize(), rules: gameData.rules.winWays?.goodsTruck }));
        this.world.addSystem(new OrderQueueSystem(this.world, { tileSize: gameData.getTileSize() }));
        this.world.addSystem(this.pathfindingSystem);
        this.world.addSystem(new UnitMovementSystem(this.world));
        this.selectionSystem = new SelectionSystem(
            this.world,
            inputHandler,
            camera,
            application.stage,
            application.view,
            this.commandSystem,
            { playerFaction: this.playerId, match: this.match, unitsLayer: application.layers?.units, tileSize: gameData.getTileSize(), matchTask: this.matchTask, onNotice: (message) => this.showNotice(message), isShown: (entity) => this.isInSight(entity) }
        );
        this.selectionSystem.deferEscape = true;
        this.world.addSystem(this.selectionSystem);
        this.world.addSystem(new CombatSystem(this.world, null, {
            tileMap: this.tileMap,
            rimRangeBonusTiles: gameData.rules.bolideAnomaly?.rimRangeBonusTiles ?? 1,
            combatRules: gameData.rules.combat
        }));
        this.world.addSystem(new SmokeSystem(this.world, { match: this.match, tileSize: gameData.getTileSize() }));
        this.projectileSystem = new ProjectileSystem(this.world, {
            tileSize: gameData.getTileSize(),
            friendlyFire: gameData.rules.friendlyFire,
            tileMap: this.tileMap,
            getCraters: () => this.terrainRenderer?.grid?.bolideCraters || this.tileMap?.bolideCraters || [],
            anomalyRules: gameData.rules.bolideAnomaly,
            combatRules: gameData.rules.combat,
            veterancyRules: gameData.rules.veterancy
        });
        this.world.addSystem(this.projectileSystem);
        this.stealthSystem?.attachProjectileSystem(this.projectileSystem);
        this.suppressionSystem = new InfantrySuppressionSystem(this.world, {
            tileSize: gameData.getTileSize(),
            unitDefs: gameData.units,
            projectileSystem: this.projectileSystem
        });
        this.world.addSystem(this.suppressionSystem);
        this.transportSystem = new UnitTransportSystem(this.world, {
            unitDefs: gameData.units,
            getNav: () => this.pathfindingSystem?.nav,
            tileSize: gameData.getTileSize()
        });
        this.world.addSystem(this.transportSystem);
        this.airLiftSystem = new AirLiftSystem(this.world, {
            unitDefs: gameData.units,
            getNav: () => this.pathfindingSystem?.nav,
            tileSize: gameData.getTileSize(),
            onBlocked: (entity) => {
                if (sideOf(entity) === this.playerId) this.showNotice(NO_LANDING_WORDS);
            }
        });
        this.world.addSystem(this.airLiftSystem);
        this.navalCombatSystem = new NavalCombatSystem(this.world, {
            unitDefs: gameData.units,
            seed: this.match.seed
        });
        this.world.addSystem(this.navalCombatSystem);
        this.shipWreckSystem = new ShipWreckSystem(this.world, {
            tileMap: this.tileMap,
            nav: this.pathfindingSystem?.nav ?? null,
            match: this.match,
            unitDefs: gameData.units,
            seed: this.match.seed
        });
        this.world.addSystem(this.shipWreckSystem);
        this.world.shipWreckSystem = this.shipWreckSystem;
        this.airUnitSystem = new AirUnitSystem(this.world, { unitDefs: gameData.units, buildingDefs: gameData.buildings });
        this.world.addSystem(this.airUnitSystem);
        this.superweaponSystem = new SuperweaponSystem(this.world, {
            match: this.match,
            tileMap: this.tileMap,
            buildingDefs: gameData.buildings,
            unitDefs: gameData.units,
            entityFactory: () => this.entityFactory,
            visibilityGrid: this.dayNight?.visibilityGrid || this.contacts?.grid || null,
            rules: gameData.rules?.superweapons,
            enabled: this.superweaponsEnabled,
            getRainIntensity: () => this.weather?.rainIntensity ?? 0,
            onReady: ({ sideId, weaponName, x, y }) => {
                if (sideId !== this.playerId) return;
                this.emitAlert({ kind: "superweapon-ready", title: `${weaponName} ready`, x, y });
                this.showNotice(`${weaponName} ready!`);
                this.baseControls?.refresh?.();
            },
            onLaunch: ({ weaponName, targetX, targetY }) => {
                this.emitAlert({ kind: "superweapon-launched", title: `Warning: ${weaponName} launched!`, x: targetX, y: targetY });
                this.showNotice(`WARNING: ${weaponName} launched!`);
                this.baseControls?.refresh?.();
            },
            onIntercepted: ({ weaponId }) => {
                if (weaponId === "atomic-bomber") {
                    this.showNotice("Atomic bomber shot down — payload lost!");
                }
            },
            onRefused: ({ sideId }) => {
                if (sideId === this.playerId) this.showNotice("No aircraft can fly in a sandstorm. The bomber stays ready.");
            },
            onAborted: ({ weaponName }) => {
                this.showNotice(`${weaponName || "Crystal Gas Rocket"} aborted — launch site destroyed.`);
            }
        });
        this.world.addSystem(this.superweaponSystem);
        this.carrierSystem = new CarrierSystem(this.world, {
            unitDefs: gameData.units,
            airUnitSystem: this.airUnitSystem
        });
        this.world.addSystem(this.carrierSystem);
        this.fallingAircraft = new FallingAircraftSystem(this.world, {
            rules: gameData.rules?.aircraftCrashes, unitDefs: gameData.units, buildingDefs: gameData.buildings,
            tileMap: this.tileMap, tileSize: gameData.getTileSize(), versus: gameData.warheads?.get("high-explosive")?.versus ?? null
        });
        this.world.addSystem(this.fallingAircraft);
        this.unitDeathSystem = new UnitDeathSystem(this.world, { unitDefs: gameData.units });
        this.world.addSystem(this.unitDeathSystem);
        this.world.addSystem(new SetEndSystem(this.world, {
            match: this.match,
            tileSize: gameData.getTileSize(),
            buildingDefs: gameData.buildings,
            unitDefs: gameData.units,
            rules: gameData.rules.setEnd,
            onNews: (news) => {
                const message = setEndMessage(this.match.setEnd, news);
                if (message) this.showNotice(message, 6000);
            }
        }));
        this.world.addSystem(new WinWaysSystem(this.world, {
            match: this.match,
            tileSize: gameData.getTileSize(),
            buildingDefs: gameData.buildings,
            unitDefs: gameData.units,
            rules: gameData.rules.winWays,
            onNews: (news) => this.tellWinWays(news)
        }));
        this.smallThings = new SmallThingsSystem(this.world, {
            match: this.match, tileMap: this.tileMap, projectiles: this.projectileSystem, unitDefs: gameData.units, tileSize: gameData.getTileSize()
        });
        this.world.addSystem(this.smallThings);
        this.buildingDamageSystem = new BuildingDamageSystem(this.world);
        this.world.addSystem(this.buildingDamageSystem);
        this.buildingFireSystem = new BuildingFireSystem(this.world, {
            tileMap: this.tileMap,
            buildingDefs: gameData.buildings,
            rules: gameData.rules?.fire,
            tileSize: gameData.getTileSize(),
            getWind: () => (this.windSystem ? this.windSystem.refresh() : null),
            getRainIntensity: () => this.weather?.rainIntensity ?? 0
        });
        this.world.addSystem(this.buildingFireSystem);
        this.pierSystem = new PierSystem(this.world, {
            buildingDefs: gameData.buildings,
            tileSize: gameData.getTileSize()
        });
        this.world.addSystem(this.pierSystem);
        this.containerQuaySystem = new ContainerQuaySystem(this.world, {
            match: this.match,
            buildingDefs: gameData.buildings,
            rules: gameData.rules,
            tileSize: gameData.getTileSize()
        });
        this.world.addSystem(this.containerQuaySystem);
        this.world.addSystem(new AISystem(this.world, { enableLearning: this.poolLimits.enableLearning }));
        this.veterancySystem = new VeterancySystem(this.world, { rules: gameData.rules.veterancy });
        this.world.addSystem(this.veterancySystem);
        this.emotionSystem = new EmotionSystem(this.world, {
            rules: gameData.emotions,
            tileSize: gameData.getTileSize(),
            tileMap: this.tileMap,
            matchState: this.match
        });
        this.world.addSystem(this.emotionSystem);
        this.guardFatigue = new GuardFatigueSystem(this.world, {
            match: this.match,
            getClock: () => this.dayNight?.getClock() ?? null,
            getProjectiles: () => this.projectileSystem,
            tileSize: gameData.getTileSize()
        });
        this.world.addSystem(this.guardFatigue);
        if (this.terrainRenderer) {
            const toPlayer = (message) => (faction, detail) => {
                if (faction === this.playerId) this.showNotice(message(detail));
            };
            const { buildings: buildingDefs, rules } = gameData;
            this.power = new PowerSystem(this.world, {
                buildingDefs,
                tileSize: this.tileMap.tileSize,
                factions: sidesOfMatch(this.match),
                match: this.match,
                rules
            });
            if (this.superweaponSystem) this.superweaponSystem.powerSystem = this.power;
            this.world.addSystem(new BaseStockSystem(this.world, { match: this.match, tileSize: this.tileMap.tileSize, buildingDefs }));
            this.addSeaLandings(gameData);
            this.world.addSystem(this.power);
            this.pollutionSystem = new PollutionSystem(this.world, {
                match: this.match, buildingDefs, rules: rules.smog, getMap: () => this.tileMap
            });
            this.world.addSystem(this.pollutionSystem);
            this.progress = new BuildingProgressSystem(this.world, { match: this.match, tileSize: this.tileMap.tileSize, buildingDefs });
            this.world.addSystem(this.progress);
            this.repairs = new RepairSystem(this.world, {
                match: this.match,
                rules: rules.repair,
                tileSize: this.tileMap.tileSize,
                onCapture: ({ entity }) => {
                    this.entityFactory?.refreshEntityOwnerVisual(entity);
                }
            });
            this.world.addSystem(this.repairs);
            this.specialistsAndHeroes = new SpecialistAndHeroSystem(this.world, {
                tileSize: this.tileMap.tileSize,
                onVisualChange: (entity) => {
                    this.entityFactory?.refreshEntityOwnerVisual(entity);
                }
            });
            this.world.addSystem(this.specialistsAndHeroes);
            this.mines = new MineSystem(this.world, {
                match: this.match,
                tileMap: this.tileMap,
                tileSize: this.tileMap.tileSize
            });
            this.world.addSystem(this.mines);
            this.base = new BaseBuildingSystem(this.world, {
                match: this.match,
                tileMap: this.tileMap,
                entityFactory: this.entityFactory,
                buildingDefs,
                unitDefs: gameData.units,
                rules,
                power: this.power,
                progress: this.progress,
                pathfinding: this.pathfindingSystem,
                playerId: this.playerId,
                playerFaction: this.playerFaction,
                onRefused: toPlayer((message) => {
                    const cue = /not enough|insufficient|need\b/i.test(String(message || ""))
                        ? "announcer-insufficient-funds"
                        : "announcer-cannot-deploy";
                    if (this.services.audio?.hasSound?.(cue)) this.services.audio.play(cue);
                    else this.services.audio?.play("ui-blocked");
                    return message;
                }),
                onReady: (faction, id, category) => {
                    if (faction !== this.playerId) return;
                    if (category === "unit") {
                        const name = gameData.units.get(id)?.name || id;
                        this.emitAlert({ kind: "unit-ready", detail: name });
                        return;
                    }
                    if (category === "upgrade") {
                        const upg = rules.upgrades[id];
                        this.emitAlert({ kind: "upgrade-complete", title: `${upg?.name || id} complete`, detail: upg?.text || "" });
                        return;
                    }
                    const bName = buildingDefs.get(id)?.name || id;
                    this.emitAlert({ kind: "building-complete", title: `${bName} ready`, detail: "Pick it in the build list to place." });
                }
            });
            this.world.addSystem(this.base);
            this.transport = new TransportSystem(this.world, {
                match: this.match, rules, base: this.base, entityFactory: this.entityFactory, tileSize: this.tileMap.tileSize
            });
            this.world.addSystem(this.transport);
            this.economy = new MatchEconomy({
                world: this.world,
                match: this.match,
                tileMap: this.tileMap,
                terrain: this.terrainRenderer,
                entityFactory: this.entityFactory,
                pathfinding: this.pathfindingSystem,
                onRefused: (faction, message) => {
                    if (faction !== this.playerId) return;
                    if (this.services.audio?.hasSound?.("announcer-cannot-deploy")) this.services.audio.play("announcer-cannot-deploy");
                    else this.services.audio?.play("ui-blocked");
                    this.showNotice(message);
                },
                onHeldUp: (side, message, place) => {
                    if (side === this.playerId) this.showNotice(message, NOTICE_MS, place);
                },
                onDeployed: (entityId, event) => {
                    this.sounds?.deployed(entityId);
                    this.vehicleLooks?.notifyDeployed(event);
                }
            });
            this.base.onFarmUpgraded = (farm) => this.economy.herds.stock(farm);
            this.terrainRenderer?.setCrystalStageLookup?.((tx, ty) => this.economy?.getCrystalStage(tx, ty) ?? null);
            if (!saved && !carryData) this.economy.populate(this.mapData.resources, this.mapBiome);
            if (!params.campaign && !params.tutorial && !params.christmas && !params.online && !isSpriteTest()) {
                this.world.addSystem(new WildlifeSystem(this.world, this.match, this.tileMap, saved ? null : {
                    biome: this.mapBiome, seed: this.mapSeed ?? 1, starts: this.mapData.startingPositions,
                    predators: params.predators
                }));
            }
            this.world.genevaFieldTech = gameData.rules?.genevaFieldTech ?? null;
            this.world.addSystem(new CrystalBatterySystem(this.world));
            this.supply = new SupplySystem(this.world, {
                match: this.match,
                rules: gameData.rules.supply,
                upgrades: gameData.rules.upgrades,
                tileMap: this.tileMap,
                buildingDefs: gameData.buildings,
                unitDefs: gameData.units,
                onEvent: (event) => this.onSupplyEvent(event)
            });
            this.world.addSystem(this.supply);
            this.world.addSystem(new PadWorkSystem(this.world, {
                match: this.match, rules: rules.padWork, buildingDefs: gameData.buildings, unitDefs: gameData.units, base: this.base,
                transport: this.transport, supply: this.supply, getNav: () => this.pathfindingSystem?.nav, tileSize: this.tileMap.tileSize
            }));
            this.offshoreOilSystem = new OffshoreOilSystem(this.world, {
                match: this.match,
                tileSize: this.tileMap.tileSize,
                rules: gameData.rules
            });
            this.world.addSystem(this.offshoreOilSystem);
            this.guardOverlay = new GuardOverlay(application, { guards: this.guardFatigue, playerId: this.playerId, tileSize: this.tileMap.tileSize });
            this.supplyOverlay = new SupplyOverlay(application, {
                supply: this.supply, selection: this.selectionSystem, playerFaction: this.playerFaction, playerId: this.playerId
            });
            this.fuelRanges = new FuelRangeOverlay(application, {
                fuel: this.supply.aircraftFuel, selection: this.selectionSystem, playerId: this.playerId
            });
        }
        this.groupCommands = new GroupCommands(this);
        this.rivals = new Rivals(this, { isSaved: Boolean(saved) });
        this.groupOrders = new GroupOrderOverlay(application, {
            places: this.shortcuts.placeTool,
            world: this.world, match: this.match, selection: this.selectionSystem, playerId: this.playerId, unitDefs: gameData.units, buildingDefs: gameData.buildings
        });
        // Sprites go into the Application's layers for correct z-order
        this.world.addSystem(new RenderingSystem(this.world, application, (entity) => this.isOnBattlefield(entity)));
        this.battleViews = new BattleViews(this);
        this.watchAttention();
        this.wakeLock?.destroy?.();
        this.wakeLock = new MatchWakeLock();
        this.wakeLock.acquire();
        this.showBattle(application, camera);
        this.startSounds(camera);

        if (this.terrainRenderer && this.terrainRenderer.grid && typeof document !== "undefined") {
            const hasRadar = () => this.getLocalSightMode().wholeMap || hasWorkingRadar(this.power.entities, this.playerId);
            this.contacts = new RadarContacts({
                world: this.world,
                faction: this.playerId,
                getMap: () => this.terrainRenderer.grid,
                isOn: hasRadar,
                onSpotted: (ping) => {
                    this.services.audio?.play("ui-radar");
                    this.shortcuts?.alert(ping);
                },
                dayNight: this.dayNight,
                anomalyRules: gameData.rules.bolideAnomaly,
                getViewerSides: () => this.getLocalSightMode().viewerSides,
                seeWholeMap: () => this.getLocalSightMode().wholeMap
            });
            this.terrainRenderer?.setSightFilter?.({
                getVisibilityGrid: () => this.sightGrid(),
                getViewerSides: () => this.getLocalSightMode().viewerSides,
                seeWholeMap: () => this.getLocalSightMode().wholeMap,
                getNowMs: () => this.world?.simTimeMs ?? 0
            });
            this.addFog();
            const getSeeps = () => seepsForSelection({
                selected: this.selectionSystem.selectedEntities,
                seeps: this.terrainRenderer.grid.dieselSeeps,
                entities: this.world.entities,
                isSeen: (entity) => this.contacts?.shows(entity) ?? true
            });
            const getSeams = () => seamsForSelection({
                selected: this.selectionSystem.selectedEntities,
                stripMines: this.terrainRenderer.grid.stripMines,
                entities: this.world.entities,
                world: this.world,
                isMineComing: this.isMineComing(),
                isSeen: (entity) => this.contacts?.shows(entity) ?? true,
                isExplored: (tx, ty) => this.isTileExplored(tx, ty)
            });
            this.selectionSystem.groundHint = (worldPos) => this.oreHintAt(worldPos);
            const getMapDepositHighlights = () => [...getSeeps(), ...getSeams()];
            const reducedMotion = loadSettings().accessibility.reducedMotion || prefersReducedMotion();
            this.seepOverlay = new SeepOverlay(application, { getSeeps, getSeams, tileSize: this.tileMap.tileSize, reducedMotion });
            if (!this.panelManager && typeof document !== "undefined") {
                this.panelManager = new PanelManager({
                    faction: this.playerFaction,
                    scale: loadSettings().display.uiScale
                });
            }
            this.minimap = new Minimap({
                grid: this.terrainRenderer.grid,
                world: this.world,
                camera,
                selectionSystem: this.selectionSystem,
                isVisible: hasRadar,
                contacts: this.contacts,
                fogMap: this.fogMap,
                getSeeps: getMapDepositHighlights,
                getSeaRoutes: () => this.landingControls?.shownRoutes() ?? [],
                reducedMotion,
                onOpenView: point => this.battleViews.open(point),
                onOpenBigMap: () => this.openBigMap(),
                panelManager: this.panelManager,
                faction: this.playerFaction,
                keyMap: this.keyMap
            });
            if (typeof document !== "undefined" && document.body) {
                this.bigMap = new BigMapOverlay({
                    grid: this.terrainRenderer.grid,
                    world: this.world,
                    camera,
                    selectionSystem: this.selectionSystem,
                    contacts: this.contacts,
                    fogMap: this.fogMap,
                    getSeeps: getMapDepositHighlights,
                    getSeaRoutes: () => this.landingControls?.shownRoutes() ?? [],
                    getAlertPings: () => this.minimap?.alertPings || [],
                    onOpenView: point => this.battleViews.open(point),
                    isRadarAvailable: hasRadar,
                    onRadarLost: () => this.showNotice("Radar lost — big map closed."),
                    onClose: () => this.focusGame(),
                    reducedMotion,
                    faction: this.playerFaction
                });
            }
        }

        if (isSpriteTest()) spawnSpriteTest(this.entityFactory);

        if (saved) {
            this.restoreMatch(migratedSave?.migrated ? JSON.stringify(saved) : params.savedMatch);
        } else if (carryData) {
            const appliedCarry = applyCampaignCarryOver({
                carryOver: carryData,
                world: this.world,
                match: this.match,
                entityFactory: this.entityFactory,
                commandSystem: this.commandSystem,
                visibilityGrid: this.dayNight?.visibilityGrid || this.contacts?.grid || null,
                rules: gameData.rules,
                keepEnemyBuildings: params.keepEnemyBuildings !== false,
                playerSide: this.playerId,
                nav: this.pathfindingSystem?.nav ?? null
            });
            if (this.contacts && appliedCarry.visibilityGrid) {
                this.contacts.grid = appliedCarry.visibilityGrid;
            }
            this.economy?.restore();
            if (camera) {
                const playerHq = Array.from(this.world.entities).find((entity) => {
                    const b = entity?.active && entity.getComponent(BuildingComponent);
                    return b && (b.playerId ?? b.faction) === this.playerId && b.isHeadquarters;
                });
                const hqPos = playerHq?.getComponent(TransformComponent);
                if (hqPos) {
                    camera.centerOn(hqPos.x, hqPos.y);
                    camera.setPosition(camera.targetX, camera.targetY);
                    if (camera.bounds) camera.applyBounds();
                    camera.updateStagePosition();
                }
            }
        } else if (!isSpriteTest() && !params.christmas && this.mapData?.startingPositions?.length > 0 && this.entityFactory) {
            this.spawnStartingUnits();
        }
        if (!params.christmas && !isSpriteTest() && this.match && (!Array.isArray(this.match.neutralTowns) || this.match.neutralTowns.length === 0)) {
            const width = this.tileMap?.width || this.mapData?.width || 128;
            const height = this.tileMap?.height || this.mapData?.height || 128;
            const { seed } = this.match;
            const climate = this.tileMap?.biome || this.mapData?.biome || "temperate";
            const missionTowns = params.mission?.towns;
            const named = missionTowns ? missionTowns.map(({ id, name, tx, ty }, i) => createTownRecord({
                id: id || `town-${i + 1}`,
                name,
                x: tx,
                y: ty,
                climate,
                mapW: width,
                mapH: height
            })) : null;
            const startPositions = this.mapData?.startingPositions || [];
            const coastalTownIds = (missionTowns || []).flatMap(({ coastal }, i) => coastal ? [named[i].id] : []);
            const rules = gameData.townRules?.sizes ? gameData.townRules : null;
            const { towns, layouts, changed } = settleTowns({
                tileMap: this.tileMap,
                towns: named,
                coastalTownIds,
                startPositions,
                climate,
                seed,
                width,
                height,
                ...(rules ? { check: (town) => checkTown(town, rules) } : {})
            });
            // The picture has its own copy of the ground, where a felled tree would still stand
            const grid = this.terrainRenderer?.grid;
            changed.forEach(({ x, y }) => {
                if (grid?.tiles) grid.tiles[y * grid.width + x] = this.tileMap.getTerrain(x, y);
                this.terrainRenderer?.invalidateTile?.(x, y);
            });
            towns.forEach((t, i) => {
                t.layout = layouts[i];
                t.seed = seed;
                initTownPopulation(t);
                initTownWork(t);
                initTownBuilder(t);
                initTownServices(t, { climate });
                initTownMood(t);
                initTownInfluence(t);
                initTownIndustry(t);
                initTownRequests(t);
                initTownGathering(t);
                initTownMines(t);
                initTownTech(t, { match: this.match, startingSize: t.size });
                initTownResidents(t, { seed });
                initTownReaction(t);
            });
            this.match.neutralTowns = towns;
            const ruralAssets = missionTowns ? [] : placeRuralCivilianAssets({
                tileMap: this.tileMap,
                towns,
                startPositions: this.mapData?.startingPositions || [],
                climate,
                seed,
                hasSea: Boolean(this.mapData?.metadata?.acrossWaterKind || this.mapData?.metadata?.waterMode === "coast" || this.mapData?.metadata?.waterMode === "islands")
            });
            const preCounts = towns.map((t) => t.layout?.buildings?.length || 0);
            spawnSkirmishCivilianAssets({
                world: this.world,
                tileMap: this.tileMap,
                entityFactory: this.entityFactory,
                towns,
                ruralAssets,
                startPositions: this.mapData?.startingPositions || []
            });
            towns.forEach((t, i) => {
                if ((t.layout?.buildings?.length || 0) !== preCounts[i]) {
                    initTownPopulation(t);
                }
                initTownResidents(t, { seed, tileMap: this.tileMap, allTowns: towns });
            });
            this.match.smallThings = createSmallThings(placeSmallThings({ towns, seed, isFree: (tx, ty) => this.isFreeForSmallThings(tx, ty) }));
            this.match.civilianSide = createCivilianSide({
                mode: this.match.civilianMode,
                towns,
                seed
            });
        }
        if (params.mission) {
            const missionOptions = {
                carryOver: saved ? null : carryData,
                buildingDefs: gameData?.buildings,
                unitDefs: gameData?.units,
                playerSide: this.playerId
            };
            const loadedMission = loadMissionFile(withBuilderIfNoBase(params.mission, missionOptions), missionOptions);
            this.mission = !saved && campaignDifficulty && loadedMission.resolvedDifficulty !== campaignDifficulty
                ? resolveMissionForDifficulty(loadedMission, campaignDifficulty, {
                    rules: gameData?.rules,
                    playerSide: this.playerId
                })
                : loadedMission;
            if (!saved) {
                this.openMissionTier(this.mission.map?.startingTier);
                if (carryData) {
                    // On top of what the last mission left: the lorries that came in the meantime
                    for (const [resource, amount] of Object.entries(this.mission.map?.startingResources || {})) addFactionResource(this.match, this.playerId, resource, amount);
                }
                this.missionLosses = applyMissionBaseDamage({
                    world: this.world,
                    tileMap: this.tileMap,
                    mission: this.mission,
                    playerSide: this.playerId,
                    entityFactory: this.entityFactory,
                    buildingDefs: gameData?.buildings,
                    unitDefs: gameData?.units,
                    rules: gameData?.rules
                });
                this.missionBriefing = buildMissionBriefing(this.mission, this.missionLosses);
                if (this.mission.grow && this.tileMap) {
                    const nextGround = this.mission.grow.ground
                        ?? this.mission.grow.mapFile
                        ?? buildMissionMap(this.mission)
                        ?? generateCampaignGround({
                            width: this.tileMap.width * 2,
                            height: this.tileMap.height * 2,
                            seed: this.mission.grow.seed ?? 1,
                            biome: this.mission.grow.biome ?? this.mapBiome ?? "temperate",
                            tileSize: this.tileMap.tileSize
                        });
                    this.growMap(this.mission.grow.direction, nextGround);
                }
                if (Array.isArray(this.mission.spawns) && this.mission.spawns.length > 0) {
                    spawnMissionEntities(this.mission.spawns, {
                        world: this.world,
                        tileMap: this.tileMap,
                        entityFactory: this.entityFactory,
                        defaultOwner: this.playerId,
                        playerSide: this.playerId,
                        rules: gameData?.rules
                    });
                }
            } else {
                this.missionLosses = { destroyed: [], damaged: [] };
                this.missionBriefing = buildMissionBriefing(this.mission, this.missionLosses);
            }
            this._lastMissionSimMs = this.world.simTimeMs ?? 0;
            this.missionRuntime = new MissionRuntime(this.mission, {
                world: this.world,
                match: this.match,
                tileMap: this.tileMap,
                entityFactory: this.entityFactory,
                visibilityGrid: this.dayNight?.visibilityGrid || this.contacts?.grid || null,
                playerSide: this.playerId,
                rules: gameData?.rules,
                difficulty: campaignDifficulty,
                requireFinishChoice: Boolean(this.mission.confirmBeforeFinish),
                onMessage: (msg) => this.missionHud?.say(msg),
                onIntercept: (msg) => {
                    const kind = msg.channel === "printer"
                        ? "ring-load-warning"
                        : (msg.channel === "teletype" ? "teletype-intercept" : "radio-intercept");
                    this.emitAlert?.({
                        kind,
                        title: msg.speaker || (msg.channel === "printer" ? "RING LOAD ABOVE LIMIT" : "Intercept"),
                        detail: msg.text,
                        severity: msg.alertSeverity || undefined
                    });
                },
                onVisualChange: (entity) => this.entityFactory?.refreshEntityOwnerVisual(entity),
                onAutosave: (info) => { this.triggerAutosave?.(`goal:${info.goalId}`); },
                onFinishPrompt: () => this.renderMissionFinishPrompt?.()
            });
            this.world.missionRuntime = this.missionRuntime; // part of the state hash
            if (this.match?.diplomacy && this.world) {
                this.world.diplomacy = this.match.diplomacy;
            }
            const savedRt = saved?.meta?.missionRuntime;
            if (savedRt) {
                this.missionRuntime.loadFromJSON(savedRt);
                if (this.missionRuntime.awaitingFinishChoice) {
                    this.missionRuntime.finishPromptEmitted = true;
                    this.renderMissionFinishPrompt?.();
                }
            }
            if (!saved && this.missionBriefing.lossSummary) {
                this.showNotice?.(this.missionBriefing.lossSummary, 10000);
            }
        }
        if (this.params?.campaign && !saved && !this.params.replay) {
            try {
                const mapSize = this.tileMap?.width || this.params.campaign.mapSize || 128;
                this.packMatch().then((savedMatch) => saveCampaignMissionStart({
                    campaignId: this.params.campaign.campaignId,
                    missionNumber: this.params.campaign.missionNumber,
                    savedMatch,
                    carryOver: this.params.carryOver || null,
                    mapSize,
                    difficulty: campaignDifficulty || "normal",
                    isAutoSnapshot: true
                })).catch(() => {});
            } catch {
                // Non-fatal in headless test stubs lacking full serializer state.
            }
        }
        if (!params.christmas && !isSpriteTest()) {
            const initialAssets = collectSideAssets(this.world, {
                buildingDefs: gameData?.buildings,
                unitDefs: gameData?.units
            });
            for (const side of initialAssets.keys()) this.participatingSides.add(side);
            for (const [side, did] of Object.entries(this.match?.surrendered || {})) {
                if (did) this.participatingSides.add(side);
            }
        }
        this.dayNight?.refreshNow();

        if (params.christmas) this.christmas = new ChristmasMode(this);

        if (this.base && typeof document !== "undefined") {
            if (!this.panelManager) {
                this.panelManager = new PanelManager({
                    faction: this.playerFaction,
                    scale: loadSettings().display.uiScale
                });
            }
            this.baseControls = new BaseControls({
                application,
                camera,
                world: this.world,
                tileMap: this.tileMap,
                base: this.base,
                power: this.power,
                progress: this.progress,
                repairs: this.repairs,
                herds: this.economy.herds,
                transport: this.transport,
                supply: this.supply,
                dayNight: this.dayNight,
                commandSystem: this.commandSystem,
                selectionSystem: this.selectionSystem,
                matchTask: this.matchTask,
                faction: this.playerFaction,
                playerId: this.playerId,
                textures: this.services.textureAtlasManager,
                teamColor: colorOfSide(this.match, this.playerId, this.services.gameData),
                panelManager: this.panelManager,
                gameData: this.services.gameData,
                onNotice: (message) => this.showNotice(message),
                onFocus: () => this.focusGame(),
                onTrade: () => this.resourceBar?.openDrawer(),
                onOpenBigMap: () => this.openBigMap(),
                onOpenTechTree: (id) => this.openTechTree(id),
                onAdviser: () => this.groupCommands?.toggleAdviser(),
                onOrder: (orderId) => {
                    if (orderId === "unpack") this.orderUnpack();
                    else if (orderId === "refuel") this.orderRefuel();
                    else if (orderId === "makeTeam") this.shortcuts.makeTeam();
                    else if (orderId === "joinTeam") this.shortcuts.pickTeamToJoin();
                    else if (orderId === "hunt") this.orderHunt();
                    else if (orderId === "airDrop") this.orderAirDrop();
                    else this.shortcuts?.run({ id: orderId });
                },
                onSendMine: (resourceType, viewOnly = false) => this.orderMineResource(resourceType, viewOnly),
                getStripMines: () => this.terrainRenderer?.grid?.stripMines || [],
                getDieselSeeps: () => this.terrainRenderer?.grid?.dieselSeeps || [],
                foundThings: {
                    entityAt: (x, y) => this.selectionSystem.getEntityAtPosition(x, y),
                    isShown: (entity) => this.isInSight(entity),
                    isTileSeen: (tx, ty) => this.isTileSeen(tx, ty),
                    isExplored: (tx, ty) => this.isTileExplored(tx, ty),
                    nameOfSide: (side) => labelOfSide(this.match, side, this.services.gameData?.factions),
                    miningRules: this.services.gameData?.rules?.mining
                },
                onStance: (stance) => this.shortcuts.orderStance(stance),
                isKnown: (entity) => this.isOnBattlefield(entity),
                isRadarShown: () => Boolean(this.minimap?.isVisible()),
                keyMap: this.keyMap
            });
            if (this.landings) {
                this.landingControls = new LandingControls({
                    application, world: this.world, match: this.match, tileMap: this.tileMap, getNav: () => this.pathfindingSystem.nav,
                    landings: this.landings, selectionSystem: this.selectionSystem, commandSystem: this.commandSystem, playerId: this.playerId,
                    unitDefs: gameData.units, isExplored: (tx, ty) => this.isTileExplored(tx, ty),
                    onNotice: (text) => this.showNotice(text), onAlert: (alert) => this.emitAlert(alert)
                });
                this.baseControls.landings = this.landingControls;
            }
        }
        if (params.tutorial) {
            if (!saved) this.base.markTierResearched(this.playerId, 2);
            this.tutorial = new Tutorial(camera, params.trainingProgress);
        }
        if (!params.christmas && !isSpriteTest() && this.base && Array.isArray(this.matchPlayers)) {
            const skirmishAI = new SkirmishMatchAI({
                world: this.world,
                match: this.match,
                commandSystem: this.commandSystem,
                baseSystem: this.base,
                powerSystem: this.power,
                transportSystem: this.transport,
                supplySystem: this.supply,
                tileMap: this.tileMap,
                stripMines: this.terrainRenderer?.grid?.stripMines || [],
                dieselSeeps: this.terrainRenderer?.grid?.dieselSeeps || [],
                startingPositions: this.mapData?.startingPositions || [],
                players: this.matchPlayers,
                humanPlayerId: this.localPlayer?.isHuman === false ? null : this.playerId,
                humanPlayerFaction: this.localPlayer?.isHuman === false ? null : this.playerFaction,
                seed: this.mapSeed ?? 1,
                buildOrders: gameData.buildOrders || null,
                applyStartingBonus: !saved
            });
            if (skirmishAI.activeCount > 0) this.skirmishAI = skirmishAI;
        }
        this.startReplay();
        this.bindInput();
        if (isGroundDebug() && this.tileMap && this.terrainRenderer) {
            if (!saved) {
                const centre = camera.screenToWorld(camera.screenWidth / 2, camera.screenHeight / 2);
                const tile = this.tileMap.worldToTile(centre.x, centre.y);
                seedGroundDebugSample(this.tileMap, tile.tx, tile.ty);
            }
            this.groundDebug = new GroundDebugController({
                tileMap: this.tileMap,
                terrainRenderer: this.terrainRenderer,
                camera,
                application,
                selectionSystem: this.selectionSystem
            });
        }
        this.createResourceHud();
        this.applySettings(loadSettings());
        this.unsubscribeSettings?.();
        this.unsubscribeSettings = subscribeSettings((settings) => this.applySettings(settings));
        this.alertManager = new AlertManager({ now: () => this.world?.simTimeMs ?? 0 });
        this.shortageTracker = new ShortageTracker({ rules: gameData?.rules });
        this.shortageMode = loadSettings().sound.shortageWarnings || "voice";
        this._wasLowPower = false;
        this.nextAutosaveSimMs = (this.world?.simTimeMs ?? 0) + AUTOSAVE_INTERVAL_MS;
        this.nextMemoryCheckpointSimMs = (this.world?.simTimeMs ?? 0) + MEMORY_CHECKPOINT_INTERVAL_MS;
        this.autosaveInFlight = false;
        this.autosaveQuotaWarned = false;
        this._closeAutosaveDone = false;
        this._injectedFault = null;
        this.saveLoadDialog = null;
        if (!saved && !params._isCrashRecovery) {
            this.services.crashRecovery?.resetForNewMatch?.();
        } else if (params._isCrashRecovery) {
            this.services.crashRecovery?.notifyResumedOnMatch?.();
            if (params._recoveryNotice) this.showNotice(params._recoveryNotice);
        }
        if (typeof document !== "undefined" && document.body) {
            this.alertFeed = new AlertFeed({
                faction: this.playerFaction,
                onJump: (pt, alert) => this.jumpToAlert(this.alertManager?.nextPlace(alert.id) ?? pt, alert),
                onDismiss: (id) => {
                    this.alertManager?.dismiss(id);
                    this.refreshAlertFeed();
                }
            });
            if (this.missionRuntime) this.openMissionHud();
            if (params.skirmishMode === "across-the-water" && !params.christmas && !isSpriteTest()) {
                this.startHints(params.acrossWaterKind);
            }
        }
        this.focusGame();
        this.setPerformanceMonitorVisible(this.services.debug);
        if (this.terrainRenderer && camera) {
            // Still behind the loading picture, so the first picture of the match has no unfinished ground (M109)
            this.terrainRenderer.finishView({
                x: camera.x,
                y: camera.y,
                width: camera.screenWidth / camera.scale,
                height: camera.screenHeight / camera.scale
            }, { ringMs: 400 });
        }
    }

    /** The whole match as JSON, to go on with later through `enter({ savedMatch })`. */
    /** Shots, explosions, building stages, smoke, fire and rubble (C17). They only watch the engine. */
    showBattle(application, camera) {
        const { textureAtlasManager: textures, gameData } = this.services;
        const tileSize = gameData.getTileSize();
        const reducedMotion = loadSettings().accessibility.reducedMotion || prefersReducedMotion();
        const getWind = () => this.getWind();
        if (this.terrainRenderer) {
            this.world.addSystem(new SlabEdgeLookSystem(this.world, {
                layer: application.layers.terrain,
                camera,
                getTerrain: () => this.terrainRenderer,
                lookOf: (entity) => this.knownLookOf(entity),
                isTileSeen: (tx, ty) => this.isTileSeen(tx, ty)
            }));
        }
        this.world.addSystem(new BuildingLookSystem(this.world, {
            application,
            textures,
            camera,
            base: this.base,
            economy: this.economy,
            repairs: this.repairs,
            buildingDefs: gameData.buildings,
            tileSize,
            teamColor: (side) => colorOfSide(this.match, side, gameData),
            getWind,
            reducedMotion,
            lookOf: (entity) => this.knownLookOf(entity),
            showsRubble: (entity, rubble) => this.contacts?.memory.showsRubble(entity, rubble) ?? true,
            isPlaceSeen: (entity) => this.isPlaceSeen(entity),
            gone: new GoneBuildings({
                world: this.world,
                application,
                getMemory: () => this.contacts?.memory ?? null,
                makeSprite: (seen) => this.entityFactory.createRememberedSprite(seen),
                tintOf: (seen, baseTint) => this.nightLook?.tintOfRemembered(seen, baseTint) ?? baseTint
            })
        }));
        this.world.addSystem(new InfantryLookSystem(this.world, {
            application, textures, isOnFoot: (unitType) => gameData.getUnitInfo(unitType)?.class === "infantry"
        }));
        const wreckLooks = new WreckLookSystem(this.world, {
            application,
            textures,
            camera,
            getWind,
            reducedMotion,
            maxScorches: this.poolLimits.maxScorches
        });
        this.wreckLooks = wreckLooks;
        this.world.addSystem(wreckLooks);
        this.world.addSystem(new ShipWreckLookSystem(this.world, {
            application, textures, unitDefs: gameData.units
        }));
        this.world.addSystem(new HaulageCrateLookSystem(this.world, {
            application, textures, camera, biome: this.mapBiome
        }));
        this.world.addSystem(new MineWorksLookSystem(this.world, {
            application, textures, tileMap: this.tileMap, biome: this.mapBiome, reducedMotion,
            getFaction: (entity) => this.match.players.find(({ id }) => id === sideOf(entity))?.faction
        }));
        if (this.economy?.haulageCrateSystem) {
            this.economy.haulageCrateSystem.onConvoyCrateRaided = (convoyId, count) => {
                this.missionRuntime?.recordConvoyCrateRaided?.(convoyId, count);
            };
        }
        this.vehicleLooks = new VehicleLookSystem(this.world, {
            application,
            textures,
            camera,
            isOnFoot: (unitType) => gameData.getUnitInfo(unitType)?.class === "infantry",
            unitDefs: gameData.units,
            wreckLooks
        });
        this.world.addSystem(this.vehicleLooks);
        this.world.addSystem(new AircraftLookSystem(this.world, {
            application, getSunlight: () => this.dayNight?.lighting?.clock?.sunlight ?? 1
        }));
        this.world.addSystem(new FallingAircraftLookSystem(this.world, {
            application, textures, reducedMotion,
            makeSprite: (fall) => this.entityFactory.createFallingSprite(fall),
            getSunlight: () => this.dayNight?.lighting?.clock?.sunlight ?? 1
        }));
        if (this.economy) {
            this.world.addSystem(new WildlifeLook(this.world, {
                application, textures, match: this.match, tileSize,
                sight: () => ({ ...this.getLocalSightMode(), grid: this.sightGrid() })
            }));
            this.world.addSystem(new FarmLookSystem(this.world, {
                application,
                textures,
                herds: this.economy.herds,
                tileMap: this.tileMap,
                biome: this.mapBiome,
                dayNight: this.dayNight,
                getWind,
                reducedMotion
            }));
        }
        this.weatherLook = new WeatherLook({ application, camera, reducedMotion });
        if (this.dayNight) {
            this.nightLook = new NightLookSystem(this.world, {
                application,
                camera,
                textures,
                dayNight: this.dayNight,
                terrainRenderer: this.terrainRenderer,
                tileSize,
                reducedMotion,
                lookOf: (entity) => this.knownLookOf(entity),
                heightOf: (building) => buildingHeightTiles(building.buildingType, gameData.getBuildingInfo(building.buildingType))
            });
            this.world.addSystem(this.nightLook);
        }
        this.world.addSystem(new StandingLayerSystem(this.world, {
            application, camera, tileSize,
            terrainRenderer: this.terrainRenderer,
            teamColor: (side) => colorOfSide(this.match, side, gameData),
            isSeen: (entity) => this.contacts?.shows(entity) ?? ((entity.getComponent(UnitComponent)?.playerId ?? entity.getComponent(UnitComponent)?.faction) === this.playerId)
        }));
        this.civilianLooks = new CivilianLookSystem(this.world, {
            application,
            textures,
            gameData,
            camera,
            getMatch: () => this.match,
            dayNight: this.dayNight,
            getClimate: () => this.mapBiome || this.tileMap?.biome || "temperate",
            tileSize,
            getQuality: () => loadSettings().display?.quality || "high",
            isTileSeen: (tx, ty) => this.isTileSeen(tx, ty)
        });
        this.world.addSystem(this.civilianLooks);
        if (typeof document !== "undefined" && document.body) {
            this.townTalk = new TownTalkView({
                world: this.world, match: this.match, camera, looks: this.civilianLooks, side: this.playerId, tileSize,
                setting: loadSettings().sound.talk,
                sideName: SIDE_NAMES[this.playerFaction],
                getHour: () => this.dayNight?.hour ?? 12,
                getWeather: () => TOWN_WEATHER[this.weather?.weather.kind] ?? "sunny",
                isBusy: () => Boolean(this.matchTask?.active) || Boolean(this.bigMap?.isOpen())
                    || Boolean(this.alertManager?.getVisible().some(({ severity }) => severity === ALERT_SEVERITIES.CRITICAL))
            });
        }
        this.world.addSystem(new SmallThingsLookSystem(this.world, {
            application, things: this.smallThings, textures, camera, dayNight: this.dayNight, audio: this.services.audio, tileSize, reducedMotion,
            getClimate: () => this.mapBiome || this.tileMap?.biome || "temperate",
            isTileSeen: (tx, ty) => this.isTileSeen(tx, ty)
        }));
        if (this.repairs) this.world.addSystem(new RepairLookSystem(this.world, { application, repairs: this.repairs, reducedMotion, isShown: (entity) => this.isInSight(entity) }));
        const effects = new BattleEffectsSystem(this.world, {
            application,
            textures,
            camera,
            tileSize,
            projectiles: this.projectileSystem,
            reducedMotion,
            getWind,
            isShown: (entity) => this.isInSight(entity),
            isSelected: (entity) => Boolean(this.selectionSystem?.selectedEntities.has(entity)),
            maxEffects: this.poolLimits.maxEffects,
            maxPieces: this.poolLimits.maxPieces,
            maxPuffs: this.poolLimits.maxPuffs
        });
        this.world.addSystem(effects);
        this.battleEffects = effects;
        if (this.vehicleLooks) this.vehicleLooks.onRockDug = (at) => effects.rockDug(at);
        if (this.superweaponSystem) {
            this.superweaponSystem.visibilityGrid = this.dayNight?.visibilityGrid || this.contacts?.grid || null;
        }
        this.world.addSystem(new SmokeLookSystem(this.world, {
            application,
            reducedMotion,
            puffsPerPatch: this.poolLimits.smokePuffsPerPatch,
            artSize: this.poolLimits.smokeArtPx
        }));
        log.info(formatPictureMemorySummary(this.getPictureMemoryStats()));
        this.world.addSystem(new MineSignLookSystem(this.world, { application, getSide: () => this.playerId }));
        this.superweaponLook = new SuperweaponLookSystem(this.world, {
            application,
            camera,
            superweaponSystem: this.superweaponSystem,
            selectionSystem: this.selectionSystem,
            getAimWeaponId: () => (this.matchTask?.active?.kind === "superweapon"
                ? this.matchTask.active.id.slice("superweapon:".length)
                : this.superweaponSystem?.getSlot(this.playerId)?.weaponId ?? null),
            getPointerWorld: () => {
                const st = this.cursorController?.state;
                return st?.hasPointer && camera?.screenToWorld
                    ? camera.screenToWorld(st.clientX, st.clientY, application.view)
                    : null;
            },
            getWind,
            tileSize,
            reducedMotion
        });
        this.world.addSystem(this.superweaponLook);
        this.projectileSystem.onFire = (shot) => {
            effects.shotFired(shot);
            this.sounds?.shotFired(shot);
        };
        this.projectileSystem.onWhistle = (warning) => {
            this.sounds?.shellWhistled(warning);
            if (warning.attackerSide === this.playerId) return;
            const alertRadius = (warning.weapon?.splash?.radius ?? 2.5) * this.tileMap.tileSize * 1.5;
            for (const entity of this.world.entities) {
                if (!entity.active || entity.destroyed) continue;
                const owner = entity.getComponent?.(UnitComponent) ?? entity.getComponent?.(BuildingComponent);
                if ((owner?.playerId ?? owner?.faction) !== this.playerId) continue;
                const pos = entity.getComponent?.(TransformComponent);
                if (!pos) continue;
                if (Math.hypot(pos.x - warning.x, pos.y - warning.y) <= alertRadius) {
                    this.emitAlert({ kind: "under-long-range-fire", x: warning.x, y: warning.y });
                    break;
                }
            }
        };
        this.projectileSystem.onImpact = (impact) => {
            effects.shotLanded(impact);
            this.sounds?.shotLanded(impact);
            this.shortcuts?.shotLanded(impact);
            if (impact.attackerSide !== this.playerId && Array.isArray(impact.hits)) {
                for (const { target } of impact.hits) {
                    if (!target) continue;
                    const owner = target.getComponent?.(UnitComponent) ?? target.getComponent?.(BuildingComponent);
                    const side = owner?.playerId ?? owner?.faction;
                    if (!side) continue;
                    const at = target.getComponent?.(TransformComponent);
                    this.shortageTracker?.notifyBaseAttack(side, this.match, at?.x ?? impact.x, at?.y ?? impact.y, this.world.simTimeMs, this.tileMap.tileSize);
                    if (side !== this.playerId) continue;
                    if (this.isHarvesterEntity(target)) {
                        this.emitAlert({ kind: "harvester-under-attack", unitId: target.id, x: at?.x ?? impact.x, y: at?.y ?? impact.y });
                    } else if (target.hasComponent?.(BuildingComponent)) {
                        this.emitAlert({ kind: "base-under-attack", unitId: target.id, x: at?.x ?? impact.x, y: at?.y ?? impact.y });
                    }
                }
            }
        };
        this.world.onOutOfReachFire = (ev) => {
            if (ev.side === this.playerId) {
                this.emitAlert({ kind: "under-long-range-fire", x: ev.x, y: ev.y });
            }
        };
        if (this.fallingAircraft) this.fallingAircraft.onCrash = (crash) => this.onAircraftCrash(crash, effects, wreckLooks);
        if (this.unitDeathSystem) {
            this.unitDeathSystem.onUnitDeath = (death) => {
                this.transportSystem?.handleTransportDeath(death.entity);
                // Fuel that ran out does not explode; the crash comes with the landing
                if (!death.isFalling) effects.unitDied(death);
                else if (death.entity.getComponent(HealthComponent)?.killedBy) effects.unitDied({ ...death, explosionSize: "small" });
                if (!death.isFalling) this.vehicleLooks?.notifyUnitDeath(death);
                if (!death.isInfantry && !death.isFalling && gameData.getUnitInfo(death.unitType)?.movementClass !== "naval") {
                    wreckLooks.addScorch({ x: death.x, y: death.y, heavy: death.wreckClass === "heavy" });
                }
                const side = death.playerId ?? death.faction;
                if (side === this.playerId) {
                    const name = gameData.units.get(death.unitType)?.name || death.unitType || "Unit";
                    if (this.isHarvesterEntity(death.entity, death.unitType)) {
                        this.emitAlert({ kind: "harvester-lost", detail: name, x: death.x, y: death.y });
                    } else {
                        this.emitAlert({ kind: "unit-lost", detail: name, x: death.x, y: death.y });
                    }
                }
            };
        }
        this.buildingDamageSystem.onDestroy = (fall) => {
            effects.buildingFell(fall);
            this.sounds?.buildingFell(fall);
            const side = fall.playerId ?? fall.faction;
            if (side === this.playerId) {
                const name = gameData.buildings.get(fall.buildingType)?.name || fall.buildingType || "Building";
                this.emitAlert({ kind: "building-lost", detail: name, x: fall.x, y: fall.y });
            }
        };
    }

    /** Single authoritative map-wide wind query (M31). */
    getWind() {
        return this.windSystem ? this.windSystem.refresh() : null;
    }

    /** Single authoritative tile-light query (0..1) for downstream systems and UI. */
    getTileLight(tx, ty) {
        return this.dayNight ? this.dayNight.getTileLight(tx, ty) : 1;
    }

    /** Let the match be heard: the music follows the fighting, sounds come from where things happen. */
    startSounds(camera) {
        const { audio, gameData } = this.services;
        if (!audio) return;
        audio.enterMatch({
            faction: this.playerFaction,
            view: () => ({ x: camera.x, y: camera.y, width: camera.screenWidth / camera.scale, height: camera.screenHeight / camera.scale }),
            muteKeyTaken: () => Boolean(this.christmas) // the same key turns off its carols
        });
        if (this.params.christmas) {
            audio.silence(); // it brings its own carols
            return;
        }
        this.sounds = new MatchSounds({
            audio,
            world: this.world,
            faction: this.playerId,
            selection: this.selectionSystem,
            power: this.power,
            repairs: this.repairs,
            shortageManaged: true,
            tileMap: this.tileMap,
            biome: this.mapBiome,
            isVisible: (tx, ty) => this.isTileSeen(tx, ty),
            getClock: () => this.dayNight?.getClock?.() ?? null,
            getZoom: () => camera.scale ?? 1,
            isOnFoot: (unitType) => gameData.getUnitInfo(unitType)?.class === "infantry"
        });
        this.commandSystem.onOrder = (order) => this.sounds?.ordered(order);
    }

    /** Record this match, or play the recording it was started with (E15). */
    startReplay() {
        const { params, commandSystem } = this;
        if (params.replay) {
            this.playback = new MatchPlayback(params.replay);
            // A saved match brings its waiting orders along; the player's are in the recording too
            const { queue } = commandSystem;
            queue.pending = queue.pending.filter((command) => command.playerId !== this.playerId);
            commandSystem.onRefused = () => this.showNotice("You are watching a replay, so you can't give orders.");
            if (typeof document === "undefined") return;
            this.replayBar = new ReplayBar({
                seconds: this.playback.seconds,
                onSpeed: (speed) => setMatchSpeed(this.match, speed),
                onPause: () => this.togglePause(),
                onAgain: () => this.manager.change(SCENES.LOADING, replayLaunch(params.replay)),
                onLeave: () => this.manager.change(SCENES.MENU)
            });
            return;
        }
        if (params.tutorial || params.christmas || params.online || isSpriteTest() || !this.isSinglePlayerMatch()) return;
        this.recording = new MatchRecording({
            params,
            world: this.world,
            playerId: this.playerId,
            seed: this.mapSeed,
            info: { mapName: this.getSaveMetadata().mapName, biome: this.mapBiome, faction: this.playerFaction }
        });
        commandSystem.onDue = (tick, orders) => this.recording.record(tick, orders);
    }

    /** Store the recording once, when the match ends or the player leaves it. Gives its id, or null. */
    async storeRecording(outcome = null) {
        const { recording } = this;
        this.recording = null;
        if (!recording?.isWorthKeeping) return null;
        try {
            this.finishStepAhead();
            const { mapName, biome, faction } = this.getSaveMetadata();
            const playTimeMs = (this.world.tick - recording.startTick) * 1000 / 15;
            return await storeReplay(recording.finish(outcome), { mapName, biome, faction, playTimeMs, outcome });
        } catch (error) {
            log.warn("The replay could not be kept:", error);
            return null;
        }
    }

    /** The recording is over, or the match in it: hold everything still. */
    endPlayback() {
        this.playback.isOver = true;
        setMatchPaused(this.match, true);
        this.updatePauseUi();
    }

    updateReplayBar() {
        const { playback, match } = this;
        this.replayBar?.update({
            played: playback.secondsPlayed(this.world.tick),
            speed: match.speed,
            isPaused: match.paused,
            isOver: playback.isOver,
            differsFrom: playback.differsFrom === null ? null : playback.secondsPlayed(playback.differsFrom)
        });
    }

    saveMatch() {
        return materializeCheckpoint(this.captureMatch());
    }

    /**
     * The same as it is stored: packed, on another thread, while the match goes on (E11). Everything is copied before
     * this returns its promise, so the save is the match of this step.
     */
    packMatch() {
        return packInBackground(this.captureMatch());
    }

    /** A copy of the whole match as it stands. */
    captureMatch() {
        this.finishStepAhead();
        const { camera } = this.services;
        const grid = this.terrainRenderer?.grid;
        const { playerId, playerFaction, winCondition, superweaponsEnabled, matchPlayers } = this;
        return captureFastCheckpoint({
            world: this.world,
            match: this.match,
            commandSystem: this.commandSystem,
            seed: this.mapSeed,
            tileMap: this.tileMap,
            stripMines: grid?.stripMines,
            dieselSeeps: grid?.dieselSeeps,
            marineOilSeeps: grid?.marineOilSeeps,
            bolideCraters: grid?.bolideCraters,
            meta: {
                params: {
                    ...(this.tutorial ? { tutorial: true, trainingProgress: [...this.tutorial.done] } : {}),
                    ...(this.params?.campaign ? { campaign: this.params.campaign } : {}),
                    ...(this.mission || this.params?.mission ? { mission: this.mission || this.params.mission } : {}),
                    playerId,
                    playerFaction,
                    biome: this.mapBiome,
                    mapName: this.params?.mapName || this.mapData?.metadata?.name || this.mapBiome,
                    mapId: this.params?.mapId || null,
                    skirmishMode: this.params?.skirmishMode || "normal",
                    acrossWaterKind: this.params?.acrossWaterKind || null,
                    winCondition,
                    setEndMinutes: this.match?.setEnd?.minutes ?? 0,
                    extraWinConditions: this.params?.extraWinConditions ?? [],
                    superweapons: superweaponsEnabled,
                    learns: this.params?.learns === true,
                    modelOpponent: this.params?.modelOpponent === true,
                    players: matchPlayers,
                    timeOfDay: this.match?.timeOfDay || "cycle",
                    weather: this.match?.weatherOn === true
                },
                missionRuntime: this.missionRuntime ? this.missionRuntime.toJSON() : null,
                features: { blossomTrees: grid?.blossomTrees || [] },
                // What the match itself never reads: the ground each side has seen, and what this player remembers (FW03)
                sight: {
                    explored: serializeExploredVisibility(this.sightGrid()),
                    playerId,
                    memory: this.contacts?.memory.toJSON() ?? null
                },
                pathfinding: this.pathfindingSystem?.toJSON?.() ?? null,
                harvesterAI: this.economy?.harvesterSystem?.toJSON?.() ?? null,
                view: {
                    x: camera.x + camera.screenWidth / camera.scale / 2,
                    y: camera.y + camera.screenHeight / camera.scale / 2,
                    zoom: camera.scale
                }
            }
        });
    }

    /** Capture the won campaign base, veterans, ground, explored areas, and capped stockpile (CM01). */
    captureCarryOver(options = {}) {
        const grid = this.terrainRenderer?.grid;
        const visibilityGrid = this.dayNight?.visibilityGrid || this.contacts?.grid || null;
        return captureCampaignCarryOver({
            world: this.world,
            match: this.match,
            tileMap: this.tileMap,
            groundState: this.tileMap?.ground ?? null,
            stripMines: grid?.stripMines || [],
            dieselSeeps: grid?.dieselSeeps || [],
            marineOilSeeps: grid?.marineOilSeeps || [],
            bolideCraters: grid?.bolideCraters || [],
            blossomTrees: grid?.blossomTrees || [],
            startingPositions: grid?.startingPositions || [],
            visibilityGrid,
            playerSide: this.playerId,
            playerFaction: this.playerFaction,
            rules: this.services.gameData?.rules ?? null,
            seed: this.mapSeed,
            biome: this.mapBiome,
            missionId: this.params?.missionId ?? null,
            ...options
        });
    }

    /** Put the units, buildings, stockpiles and waiting orders of a saved match into the new world. */
    restoreMatch(json) {
        const { match, meta } = deserializeMatch(json, { world: this.world, commandSystem: this.commandSystem, tileMap: this.tileMap });
        Object.assign(this.match, match); // the systems already hold this object
        if (this.isSinglePlayerMatch()) setMatchPaused(this.match, false);
        if (this.match.players) {
            for (const key of ["credits", "resources", "emissions", "surrendered", "startingUnits", "bases", "construction", "upgrades", "disabledUpgrades", "lineOrders", "airDropReadyAt"]) {
                if (this.match[key] && typeof this.match[key] === "object") {
                    attachUniqueFactionAliases(this.match[key], this.match.players);
                }
            }
        }
        for (const entity of [...this.world.entities]) this.entityFactory.addSprite(entity);
        if (meta?.pathfinding) this.pathfindingSystem?.restoreFromJSON?.(meta.pathfinding);
        if (meta?.harvesterAI) this.economy?.harvesterSystem?.restoreFromJSON?.(meta.harvesterAI);
        this.economy?.restore();
        this.restoreSight(meta?.sight);
        this.dayNight?.refreshNow();
        this.contacts?.look();
        if (isSideOut(this.match, this.playerId)) {
            this.eliminatedSides.add(this.playerId);
            this.applyPostDefeatLock();
            this.refreshPostDefeatUi();
        }
    }

    /** The ground seen before the save. Older saves don't have it, so there only what is in sight now shows. */
    restoreSight({ explored = null, playerId = null, memory = null } = {}) {
        if (explored) {
            const grid = restoreExploredVisibility(explored, { tileMap: this.tileMap, targetGrid: this.sightGrid() });
            if (this.contacts && !this.dayNight) this.contacts.grid = grid;
        }
        if (memory && playerId === this.playerId) this.contacts?.memory.restore(memory);
    }

    /** What the renderer draws for the match's tile map, with the mines, seeps, craters and trees on it. */
    tileGridWith({ stripMines, dieselSeeps, marineOilSeeps, bolideCraters = [], blossomTrees, startingPositions }) {
        const grid = mapDataToTileGrid(this.tileMap);
        // A copy, because Blossom Trees add crystals to the picture
        return {
            ...grid,
            seed: this.mapSeed ?? grid.seed ?? 1,
            tiles: grid.tiles.slice(),
            stripMines,
            dieselSeeps,
            marineOilSeeps,
            bolideCraters,
            blossomTrees,
            startingPositions: startingPositions ?? this.terrainRenderer?.grid?.startingPositions ?? []
        };
    }

    /**
     * Spawn each player's starting units at match start (Q71 / EC15 / GM01):
     * 1 builder/MCV + 1 free `mobile-mine` + 1 free `mine-truck`.
     */
    spawnStartingUnits() {
        const starts = this.mapData?.startingPositions || [];
        if (!this.world || !this.entityFactory || starts.length === 0) return [];
        const tileSize = this.tileMap?.tileSize || DEFAULT_TILE_SIZE;
        const playerEntries = this.matchPlayers && this.matchPlayers.length > 0
            ? this.matchPlayers
            : [
                { id: this.playerId, faction: this.playerFaction },
                { id: "player2", faction: FACTION_IDS.find((f) => f !== this.playerFaction) || FACTION_IDS[1] }
            ];
        const spawned = [];
        const missionMap = this.params?.mission?.map;
        for (const [kind, specs] of [["building", missionMap?.startingBuildings], ["unit", missionMap?.startingUnits]]) {
            const start = starts[this.localPlayer?.startIndex ?? 0] ?? starts[0];
            spawned.push(...spawnMissionEntities((specs || []).map((spec) => ({ ...spec, kind })), {
                world: this.world,
                tileMap: this.tileMap,
                entityFactory: this.entityFactory,
                defaultOwner: this.playerId,
                playerSide: this.playerId,
                fallbackTile: { tx: start.x, ty: start.y },
                rules: this.services.gameData?.rules
            }));
        }
        for (let i = 0; i < Math.min(starts.length, playerEntries.length); i++) {
            const player = playerEntries[i];
            if (player?.type === "script") continue; // the mission brings its own troops
            if (missionMap?.startingUnits && player?.id === this.playerId) continue;
            const faction = player?.faction || FACTION_IDS[i % FACTION_IDS.length];
            const sideId = player?.id || faction;
            const startIdx = Number.isInteger(player?.startIndex) && player.startIndex >= 0 && player.startIndex < starts.length
                ? player.startIndex
                : i;
            if (faction === "civilian") {
                // A civilian mayor takes a start slot like any army: a founding hall and the spawn point that confines building.
                const founded = spawnCivilianPlayerStart({
                    world: this.world,
                    tileMap: this.tileMap,
                    entityFactory: this.entityFactory,
                    match: this.match,
                    player: { ...player, id: sideId },
                    startPosition: starts[startIdx],
                    climate: this.tileMap?.biome || "temperate"
                });
                if (founded.entity) spawned.push(founded.entity);
                continue;
            }
            const loadout = startingLoadoutForFaction(this.services.gameData?.units, faction);
            const specs = getStartingUnitSpecs({
                startPosition: starts[startIdx],
                faction,
                playerId: sideId,
                team: player?.team ?? null,
                colorIndex: Number.isInteger(player?.colorIndex) ? player.colorIndex : null,
                tileSize,
                loadout
            });
            for (const spec of specs) {
                const entity = sideId === this.playerId
                    ? this.entityFactory.createPlayerUnit(spec.unitId, spec.x, spec.y, sideId)
                    : this.entityFactory.createUnit(spec.unitId, spec.x, spec.y, sideId);
                if (entity) spawned.push(entity);
                if (entity && this.tileMap) addArrivalTracks(this.tileMap, entity);
            }
            if (this.params?.skirmishMode === "across-the-water" && this.tileMap) {
                const waterSpot = findStartingLandingCraftSpot(this.tileMap, starts[startIdx]);
                if (waterSpot) {
                    try {
                        const craft = sideId === this.playerId
                            ? this.entityFactory.createPlayerUnit("landing-craft", waterSpot.x, waterSpot.y, sideId)
                            : this.entityFactory.createUnit("landing-craft", waterSpot.x, waterSpot.y, sideId);
                        if (craft) spawned.push(craft);
                    } catch {
                        // Ignore missing optional unit def in minimal test fixtures
                    }
                }
            }
        }
        return spawned;
    }

    /**
     * Place a building for the local civilian player. Enforces the spawn-point and
     * build-radius rules and shows the refusal reason on failure.
     */
    placeCivilianBuilding(buildingType, tx, ty, playerId = this.playerId) {
        if (!this.world || !this.tileMap) return { ok: false, reason: "no-world" };
        const mine = (this.matchPlayers || []).find((p) => p.id === playerId);
        const res = placeCivilianPlayerBuilding({
            world: this.world,
            tileMap: this.tileMap,
            entityFactory: this.entityFactory,
            match: this.match,
            playerId,
            buildingType,
            tx,
            ty,
            team: mine?.team ?? null,
            colorIndex: Number.isInteger(mine?.colorIndex) ? mine.colorIndex : null
        });
        if (!res.ok) this.showNotice?.(res.message || "Cannot build here.", 3200);
        return res;
    }

    /** Spawn a visible neutral ECS building when `stepAllTownBuilders` completes a new structure. */
    _spawnCompletedTownBuilding(town, built) {
        if (!this.world || !this.tileMap || !built) return null;
        const climate = this.tileMap?.biome || this.mapBiome || town?.climate || "temperate";
        let buildingType = built.buildingType;
        if (built.housingTier === "flats" || built.housingTier === "high-block") {
            const denserId = climate === "desert"
                ? "n-1950-desert-house-2"
                : (climate === "winter" ? "n-1950-alpine-terrace-2-snow" : "n-1950-alpine-terrace-2");
            if (CIVILIAN_BUILDING_CATALOG[denserId]) buildingType = denserId;
        }
        if (!CIVILIAN_BUILDING_CATALOG[buildingType]) {
            const role = built.role || "home";
            const matchEntry = Object.values(CIVILIAN_BUILDING_CATALOG).find(
                (d) => d.role === role && (d.climate === climate || d.climate === "shared")
            ) || Object.values(CIVILIAN_BUILDING_CATALOG).find((d) => d.role === role)
                || CIVILIAN_BUILDING_CATALOG[climate === "desert" ? "n-1950-desert-house-1" : climate === "winter" ? "n-1950-chalet-snow" : "n-1950-chalet"];
            buildingType = matchEntry?.id;
        }
        if (!buildingType || !CIVILIAN_BUILDING_CATALOG[buildingType]) return null;
        const def = CIVILIAN_BUILDING_CATALOG[buildingType];
        const w = built.w || def.sizeTiles[0];
        const h = built.h || def.sizeTiles[1];
        const x = Math.round(built.x ?? town?.x ?? 0);
        const y = Math.round(built.y ?? town?.y ?? 0);

        const replaceEntityId = built.replacedEntityId ?? null;
        const ignoreEntityIds = [];
        if (replaceEntityId != null) {
            ignoreEntityIds.push(replaceEntityId);
        } else if (built.housingTier && town?.buildingIds) {
            const occ = this.tileMap.getBuildingAt(x, y);
            if (occ !== 0 && town.buildingIds.includes(occ)) ignoreEntityIds.push(occ);
        }

        const squarePos = town?.squarePos || town?.layout?.center || (town && Number.isFinite(town.x) ? { x: town.x, y: town.y } : null);
        const grid = this.terrainRenderer?.grid;
        const valid = isTownPlotBuildable(this.tileMap, x, y, w, h, {
            role: built.role || def.role,
            squarePos,
            stripMines: grid?.stripMines || this.mapData?.stripMines || [],
            seeps: grid?.dieselSeeps || this.mapData?.dieselSeeps || [],
            ignoreEntityIds: ignoreEntityIds.length > 0 ? ignoreEntityIds : null
        });
        if (!valid) {
            if (Array.isArray(town?.layout?.buildings)) {
                town.layout.buildings = town.layout.buildings.filter((b) => b !== built);
            }
            return null;
        }

        for (const oldId of ignoreEntityIds) {
            this.tileMap.clearBuildingOccupancy(oldId);
            const oldEnt = this.world.getEntityById?.(oldId);
            if (oldEnt) this.world.removeEntity(oldEnt);
            if (Array.isArray(town?.buildingIds)) {
                town.buildingIds = town.buildingIds.filter((id) => id !== oldId);
            }
        }
        if (ignoreEntityIds.length > 0) this.world.cleanupEntities?.();

        const entity = createCivilianBuildingEntity({
            world: this.world,
            tileMap: this.tileMap,
            entityFactory: this.entityFactory,
            entry: {
                ...built,
                buildingType,
                role: built.role || def.role,
                x,
                y,
                w,
                h,
                health: built.health || def.health || 250
            },
            townId: town?.id ?? null
        });
        built.entityId = entity.id;
        if (town) {
            if (!Array.isArray(town.buildingIds)) town.buildingIds = [];
            if (!town.buildingIds.includes(entity.id)) town.buildingIds.push(entity.id);
        }
        return entity;
    }

    /** The story hands out what belongs to this tier: nobody has to research it. */
    openMissionTier(tier = 1) {
        if (!(tier > 1)) return;
        const tiers = this.match.researchedTiers ??= {};
        const known = tiers[this.playerId] ?? [1];
        tiers[this.playerId] = [...new Set([...known, ...Array.from({ length: tier }, (_, i) => i + 1)])].sort((a, b) => a - b);
    }

    /**
     * Double the running match's map in one direction (LM02), such as "northeast".
     * `ground` is a TileMap of the new size, or null for open ground; everything
     * stays on the ground it was on.
     */
    growMap(direction, ground = null, stripMines = [], dieselSeeps = [], marineOilSeeps = [], bolideCraters = []) {
        const old = this.terrainRenderer.grid;
        const shift = growMap(
            this.tileMap,
            direction,
            ground,
            this.pathfindingSystem?.nav ? { oldNav: this.pathfindingSystem.nav } : null
        );
        return this._applyMapShift(shift, old, {
            stripMines,
            dieselSeeps,
            marineOilSeeps,
            bolideCraters
        });
    }

    /** Apply a completed map shift across ECS, camera, renderer, fog, radar, economy, AI, and HUD. */
    _applyMapShift(shift, old, extraFeatures = {}) {
        this.world.shiftPosition(shift);
        this.commandSystem.shiftPosition(shift);
        this.services.camera.shiftPosition(shift);
        this.battleViews?.shiftPosition(shift);
        const moved = (list, move) => (list || []).map((item) => move(item, shift));
        const nf = shift.newFeatures || {};
        const nextCraters = [
            ...moved(old.bolideCraters, shiftBolideCrater),
            ...(nf.bolideCraters || []),
            ...(extraFeatures.bolideCraters || [])
        ];
        const nextStripMines = [
            ...moved(old.stripMines, shiftStripMineSite),
            ...(nf.stripMines || []),
            ...(extraFeatures.stripMines || [])
        ];
        this.tileMap.stripMines = nextStripMines;
        this.tileMap.bolideCraters = nextCraters;
        this.terrainRenderer.setMap(this.tileGridWith({
            stripMines: nextStripMines,
            dieselSeeps: [
                ...moved(old.dieselSeeps, shiftDieselSeep),
                ...(nf.dieselSeeps || []),
                ...(extraFeatures.dieselSeeps || [])
            ],
            marineOilSeeps: [
                ...moved(old.marineOilSeeps, shiftMarineOilSeep),
                ...(nf.marineOilSeeps || []),
                ...(extraFeatures.marineOilSeeps || [])
            ],
            bolideCraters: nextCraters,
            blossomTrees: [
                ...moved(old.blossomTrees, (tree) => shift.tile(tree)),
                ...(nf.blossomTrees || []),
                ...(extraFeatures.blossomTrees || [])
            ],
            startingPositions: moved(old.startingPositions, (pos) => shift.tile(pos))
        }));
        this.contacts?.shiftPosition(shift);
        this.minimap?.setGrid(this.terrainRenderer.grid);
        this.bigMap?.setGrid(this.terrainRenderer.grid);
        if (this.economy) this.economy.grow(shift);
        this.shipWreckSystem?.onMapGrow(shift);
        this.skirmishAI?.shiftPosition(shift);
        this.skirmishAI?.setSites(this.terrainRenderer.grid);
        if (hasSea(this.terrainRenderer.grid)) this.loadSeaArt();
        this.landingControls?.shiftPosition();
        if (this.baseControls) this.baseControls.shiftPosition(shift);
        this.shortcuts?.shiftPosition(shift);
        this.missionRuntime?.shiftPosition?.(shift);
        return shift;
    }

    /** Mount a compact DS08 progress overlay while a campaign map grows asynchronously (CM02). */
    _mountMapGrowProgress() {
        const root = document.createElement("div");
        root.id = "map-grow-progress";
        root.setAttribute("role", "progressbar");
        root.setAttribute("aria-label", "Expanding theater map");
        root.setAttribute("aria-valuemin", "0");
        root.setAttribute("aria-valuemax", "100");
        root.setAttribute("aria-valuenow", "0");
        root.className = "ui map-grow";
        if (this.playerFaction) root.dataset.faction = this.playerFaction;
        const card = document.createElement("div");
        card.className = "map-grow__card";
        const labelEl = document.createElement("div");
        labelEl.textContent = "Expanding theater map...";
        labelEl.className = "map-grow__label";
        const track = document.createElement("div");
        track.className = "map-grow__bar";
        const fill = document.createElement("div");
        fill.className = "map-grow__fill";
        fill.style.width = "0%";
        track.appendChild(fill);
        card.appendChild(labelEl);
        card.appendChild(track);
        root.appendChild(card);
        document.body.appendChild(root);
        return {
            update(pct, label) {
                const value = Math.round(Math.max(0, Math.min(1, pct)) * 100);
                root.setAttribute("aria-valuenow", String(value));
                fill.style.width = `${value}%`;
                if (label) labelEl.textContent = label;
            },
            remove() {
                root.remove();
            }
        };
    }

    /**
     * Time-sliced async map growth with simulation pause and progress bar (CM02).
     */
    async growMapAsync(direction, ground = null, {
        maxSliceMs = 12,
        onProgress = null,
        showProgressBar = true,
        ...extraFeatures
    } = {}) {
        if (this._growingMap) return this._growingMap;
        const wasPaused = Boolean(this.match?.paused);
        if (this.match && !wasPaused) this.match.paused = true;
        const progressUi = showProgressBar && typeof document !== "undefined" && document.body
            ? this._mountMapGrowProgress()
            : null;
        const report = (pct, label) => {
            const clamped = Math.max(0, Math.min(1, Number(pct) || 0));
            if (progressUi) progressUi.update(clamped, label);
            onProgress?.(clamped, label);
        };
        const run = async () => {
            try {
                const old = this.terrainRenderer.grid;
                const shift = await growMapAsync(this.tileMap, direction, ground, {
                    oldNav: this.pathfindingSystem?.nav ?? null,
                    layerKeys: this.pathfindingSystem?.nav ? [...this.pathfindingSystem.nav.layers.keys()] : null,
                    maxSliceMs,
                    onProgress: report
                });
                this._applyMapShift(shift, old, extraFeatures);
                return shift;
            } finally {
                progressUi?.remove();
                if (this.match) this.match.paused = wasPaused;
                this._growingMap = null;
            }
        };
        this._growingMap = run();
        return this._growingMap;
    }

    /** Replace the running map with a square generated campaign map and starter base (dev cheat). */
    setupCampaignMap({ size = 128, seed = 1951, biome = this.tileMap?.biome || "temperate" } = {}) {
        if (!this.tileMap || !this.terrainRenderer) return null;
        const generated = generateCampaignGround({
            width: size,
            height: size,
            seed,
            biome,
            tileSize: this.tileMap.tileSize
        });
        const src = generated.tileMap;
        for (const entity of [...this.world.entities]) {
            this.world.removeEntity(entity);
        }
        this.world.cleanupEntities?.();
        this.tileMap.width = src.width;
        this.tileMap.height = src.height;
        this.tileMap.biome = src.biome;
        this.tileMap.terrain = src.terrain;
        this.tileMap.elevation = src.elevation;
        this.tileMap.flags = src.flags;
        this.tileMap.waterDepth = src.waterDepth;
        this.tileMap.buildingGrid = new Int32Array(src.width * src.height);
        this.tileMap.buildingFootprints.clear();
        this.tileMap.reserved.clear();
        this.tileMap.ground = src.ground;
        if (this.tileMap.ground) this.tileMap.ground.map = this.tileMap;

        const cx = Math.floor(size / 2);
        const cy = Math.floor(size / 2);
        for (let ty = Math.max(0, cy - 12); ty <= Math.min(size - 1, cy + 12); ty++) {
            for (let tx = Math.max(0, cx - 12); tx <= Math.min(size - 1, cx + 12); tx++) {
                const idx = this.tileMap.index(tx, ty);
                this.tileMap.terrain[idx] = TERRAIN.GROUND;
                this.tileMap.elevation[idx] = 0;
                this.tileMap.waterDepth[idx] = 0;
                this.tileMap.flags[idx] = 0;
            }
        }

        const opponents = (this.match?.players || []).filter(
            (p) => p?.id && p.id !== this.playerId && p.type !== "open" && !p.neutral
        );
        const opponentCoords = opponents.map((p, idx) => ({
            player: p,
            tx: Math.max(10, Math.min(size - 10, size - 16 - idx * 12)),
            ty: Math.max(10, Math.min(size - 10, 16 + idx * 12))
        }));
        for (const { tx: ox, ty: oy } of opponentCoords) {
            for (let ty = Math.max(0, oy - 4); ty <= Math.min(size - 1, oy + 4); ty++) {
                for (let tx = Math.max(0, ox - 4); tx <= Math.min(size - 1, ox + 4); tx++) {
                    const idx = this.tileMap.index(tx, ty);
                    this.tileMap.terrain[idx] = TERRAIN.GROUND;
                    this.tileMap.elevation[idx] = 0;
                    this.tileMap.waterDepth[idx] = 0;
                    this.tileMap.flags[idx] = 0;
                }
            }
        }

        this.tileMap.touchGround();

        const clearOfPads = (tx, ty) => {
            if (!Number.isFinite(tx) || !Number.isFinite(ty)) return true;
            if (Math.abs(tx - cx) <= 15 && Math.abs(ty - cy) <= 15) return false;
            return opponentCoords.every(({ tx: ox, ty: oy }) => Math.abs(tx - ox) > 7 || Math.abs(ty - oy) > 7);
        };
        const stripMines = (generated.stripMines || []).filter((site) => {
            const sx = site.x + (site.width || 1) / 2;
            const sy = site.y + (site.height || 1) / 2;
            return clearOfPads(sx, sy);
        });
        const dieselSeeps = (generated.dieselSeeps || []).filter((seep) => {
            const pt = seep.seepTile ?? seep;
            return clearOfPads(pt.x, pt.y);
        });
        const blossomTrees = (generated.blossomTrees || []).filter((tree) => clearOfPads(tree.x, tree.y));
        const bolideCraters = (generated.bolideCraters || []).filter((c) => clearOfPads(c.x, c.y));
        this.tileMap.stripMines = stripMines;
        this.tileMap.bolideCraters = bolideCraters;

        const tileSize = this.tileMap.tileSize;
        this.pathfindingSystem?.resetMap?.(this.tileMap);
        this.terrainRenderer.setMap(this.tileGridWith({
            stripMines,
            dieselSeeps,
            marineOilSeeps: generated.marineOilSeeps || [],
            bolideCraters,
            blossomTrees,
            startingPositions: [{ x: cx, y: cy }]
        }));

        const placeFinishedBuilding = (buildingId, tx, ty, ownerId) => {
            const wx = (tx + 0.5) * tileSize;
            const wy = (ty + 0.5) * tileSize;
            const entity = this.entityFactory.createBuilding(buildingId, wx, wy, ownerId);
            if (!entity) return;
            const b = entity.getComponent(BuildingComponent);
            if (b) {
                b.constructing = false;
                b.constructionProgress = 1;
                if (b.blocksGround !== false) {
                    const fw = Math.max(1, Math.round((b.footprintWidth || tileSize * 2) / tileSize));
                    const fh = Math.max(1, Math.round((b.footprintHeight || tileSize * 2) / tileSize));
                    this.tileMap.setBuildingOccupancy(
                        entity.id,
                        Math.round(wx / tileSize - fw / 2),
                        Math.round(wy / tileSize - fh / 2),
                        fw,
                        fh
                    );
                }
            }
        };

        const placements = [
            ["hq", 0, -1],
            ["power-adv", -5, -3],
            ["power", 5, -3],
            ["radar", -5, 2],
            ["refinery", 5, 2],
            ["factory", 0, 5]
        ];
        for (const [buildingId, ox, oy] of placements) {
            placeFinishedBuilding(buildingId, cx + ox, cy + oy, this.playerId);
        }
        for (const { player, tx, ty } of opponentCoords) {
            placeFinishedBuilding("hq", tx, ty, player.id);
        }

        if (this.contacts) {
            const vis = new VisibilityGrid(size, size);
            vis.getPlayerLayer(this.playerId).revealAll();
            this.contacts.grid = vis;
            if (this.dayNight) {
                this.dayNight.visibilityGrid = vis;
                this.dayNight.lightBytes = null;
                this.dayNight.lastLightSig = null;
                this.dayNight.refreshNow();
            }
        }
        this.services.camera.setBounds(0, 0, size * tileSize, size * tileSize);
        this.services.camera.centerOn((cx + 0.5) * tileSize, (cy + 0.5) * tileSize);
        this.services.camera.setPosition(this.services.camera.targetX, this.services.camera.targetY);
        this.services.camera.updateStagePosition();
        this.minimap?.setGrid(this.terrainRenderer.grid);
        this.bigMap?.setGrid(this.terrainRenderer.grid);
        this.economy?.grow({ dx: 0, dy: 0, oldWidth: 0, oldHeight: 0, newFeatures: generated });
        this.skirmishAI?.shiftPosition?.({
            dx: 0,
            dy: 0,
            x: 0,
            y: 0,
            oldWidth: size,
            oldHeight: size,
            width: size,
            height: size,
            tileSize
        });
        this.skirmishAI?.setSites(this.terrainRenderer.grid);
        if (hasSea(this.terrainRenderer.grid)) this.loadSeaArt();
        this.power?.refresh?.();
        this.baseControls?.refresh?.();
        return generated;
    }

    /** Set up the CM03 sample mission base damage (1 rubble, 2 damaged) and loss notice for visual verification. */
    activateMissionDemo({ completeLastGoal = false } = {}) {
        this.setupCampaignMap({ size: 128, seed: 1951 });
        const gameData = this.services.gameData;
        const mission = loadMissionFile(SAMPLE_TEST_MISSION, {
            buildingDefs: gameData?.buildings,
            unitDefs: gameData?.units,
            playerSide: this.playerId
        });
        const losses = applyMissionBaseDamage({
            world: this.world,
            tileMap: this.tileMap,
            mission,
            playerSide: this.playerId,
            entityFactory: this.entityFactory,
            buildingDefs: gameData?.buildings,
            unitDefs: gameData?.units,
            rules: gameData?.rules
        });
        const briefing = buildMissionBriefing(mission, losses);
        const enemy = (this.match?.players || []).find((p) => p?.id && p.id !== this.playerId && p.type !== "open" && !p.neutral);
        const enemySide = enemy?.id || "factionB";
        const spawnedSpotters = spawnMissionEntities([
            { kind: "unit", type: "scout", owner: enemySide, tx: 76, ty: 54, tag: "enemy-spotter" }
        ], {
            world: this.world,
            tileMap: this.tileMap,
            entityFactory: this.entityFactory,
            defaultOwner: enemySide,
            rules: gameData?.rules
        });
        this.mission = mission;
        this.missionLosses = losses;
        this.missionBriefing = briefing;
        this._lastMissionSimMs = this.world.simTimeMs ?? 0;
        this.missionRuntime = new MissionRuntime(mission, {
            world: this.world,
            match: this.match,
            tileMap: this.tileMap,
            entityFactory: this.entityFactory,
            visibilityGrid: this.dayNight?.visibilityGrid || this.contacts?.grid || null,
            playerSide: this.playerId,
            rules: gameData?.rules,
            requireFinishChoice: Boolean(mission.confirmBeforeFinish),
            onMessage: null,
            onAutosave: (info) => { this.triggerAutosave?.(`goal:${info.goalId}`); },
            onFinishPrompt: () => this.renderMissionFinishPrompt?.()
        });
        this.power?.refresh?.();
        this.baseControls?.refresh?.();
        if (briefing.lossSummary) {
            this.showNotice?.(briefing.lossSummary, 20000);
        }
        if (completeLastGoal) {
            for (const spotter of spawnedSpotters) spotter.active = false;
            this.missionRuntime.update(0.1);
        }
        return {
            destroyed: losses.destroyed.length,
            damaged: losses.damaged.length,
            lossSummary: briefing.lossSummary
        };
    }

    /** Ships and docks of the sides in the match, once its map has grown to the sea. */
    loadSeaArt() {
        const { textureAtlasManager, gameData } = this.services;
        const defs = [...gameData.getAvailableUnits(), ...gameData.getAvailableBuildings()].filter((def) => needsSea(def.id, def));
        return textureAtlasManager?.loadSprites(textureAtlasManager.getMatchSpriteIds({ factions: matchFactions(this.params), climate: normalizeBiome(this.mapBiome), defs, sea: true }));
    }

    /** Give the canvas the keyboard, since that is where game keys are read. */
    focusGame() {
        this.services.application.view?.focus?.();
    }

    bindInput() {
        const { inputHandler, camera } = this.services;
        const bind = (event, handler) => {
            inputHandler.on(event, handler);
            this.inputBindings.push([event, handler]);
        };

        this.scrollInput = cameraScroll(camera, this.services.application.view, window,
            () => Boolean(this.settingsOverlay || this.bigMap?.isOpen()) || hasOpenDialog());
        this.setupCursorController(bind, camera);
        bind("mousemove", (event) => {
            if (getActiveControls() === "touch" || getDeviceProfile()?.isSyntheticTouchMouse(event)) return;
            this.baseControls?.onMouseMove(event);
            this.cursorController?.setPointer({
                clientX: event.clientX,
                clientY: event.clientY,
                shiftKey: Boolean(event.shiftKey),
                overUi: false
            });
            this.cursorController?.update();
        });

        bind("keydown", (event) => {
            if (event.key === "Shift") {
                this.cursorController?.setShift(true);
                this.cursorController?.update();
            }
            if (event.key === "Escape") {
                if (!this.settingsOverlay && !this.inGameMenu?.isOpen() && !this.surrenderDialog && this.resourceBar?.isDrawerOpen()) {
                    this.resourceBar.closeDrawer();
                    return;
                }
                if (event.shiftKey && !this.matchTask?.active && !this.inGameMenu?.isOpen() && !this.settingsOverlay && !this.surrenderDialog && this.shortcuts?.takeBack()) return;
                const busy = this.matchTask?.active || this.baseControls?.tool || this.bigMap?.isOpen();
                if (this.hintCard?.isOpen() && !busy && !this.settingsOverlay && !this.inGameMenu?.isOpen() && !this.surrenderDialog && !hasOpenDialog()) {
                    this.hintCard.finish();
                    return;
                }
                if (this.groupCommands?.isOpen && !busy && !this.settingsOverlay && !this.inGameMenu?.isOpen() && !this.surrenderDialog && !hasOpenDialog()) {
                    this.groupCommands.close();
                    return;
                }
                const action = resolveEscapeAction({
                    settingsOpen: Boolean(this.settingsOverlay),
                    confirmOpen: Boolean(this.surrenderDialog) || (this.inGameMenu?.isOpen() && hasOpenDialog() && document.querySelectorAll(".ui-dialog-backdrop").length > 1),
                    menuOpen: Boolean(this.inGameMenu?.isOpen()),
                    placing: Boolean(this.matchTask?.hasKind("building") || this.baseControls?.tool === "place"),
                    activeTool: Boolean(this.matchTask?.active || this.baseControls?.tool || this.baseControls?.picked || this.selectionSystem?.isFormationDragging || this.selectionSystem?.onPointPicked),
                    bigMapOpen: Boolean(this.bigMap?.isOpen?.()),
                    hasSelection: Boolean(this.selectionSystem?.selectedEntities?.size > 0)
                });
                if (action === "close-settings") {
                    this.closeSettingsOverlay();
                } else if (action === "close-confirm") {
                    if (this.surrenderDialog) this.closeSurrenderDialog();
                } else if (action === "close-menu") {
                    this.closeInGameMenu();
                } else if (action === "cancel-placing" || action === "cancel-tool") {
                    if (this.selectionSystem?.isFormationDragging) this.selectionSystem.cancelFormationDrag();
                    else if (this.matchTask?.active) this.matchTask.stepBack();
                    else if (this.baseControls?.tool) this.baseControls.endTool();
                    else if (this.baseControls?.picked) this.baseControls.pickLine(null);
                    else this.selectionSystem?.cancelActiveOperation();
                } else if (action === "close-big-map") {
                    this.closeBigMap();
                } else if (action === "clear-selection") {
                    this.selectionSystem?.clearSelection();
                } else if (action === "open-menu") {
                    this.openInGameMenu();
                }
                return;
            }
            if (this.inGameMenu?.isOpen() || this.settingsOverlay || hasOpenDialog()) {
                return;
            }
            if (event.key === "Enter" && this.matchTask?.active?.showDone && !this.matchTask.active.doneDisabled) {
                const tag = event.target?.tagName;
                if (tag !== "INPUT" && tag !== "TEXTAREA" && tag !== "SELECT" && tag !== "BUTTON") {
                    this.matchTask.done();
                    event.preventDefault?.();
                    return;
                }
            }
            if (this.services.debug && event.key?.toLowerCase() === "p" && !event.ctrlKey && !event.metaKey) {
                // Toggle pathfinding debug visualisation (?debug=1 only)
                this.pathfindingSystem.toggleDebugMode(this.services.application.stage);
                return;
            }
            if (this.baseControls?.onKeyDown(event)) {
                event.preventDefault?.();
                return;
            }
            const helping = isSideOut(this.match, this.playerId) && this.match?.postDefeatRoles?.[this.playerId] === "helping";
            const hit = this.keyMap.match(event, helping ? ["helping", "match"] : ["match"]);
            if (!hit) return;
            event.preventDefault?.(); // Space, Tab, F1 and others mean something to the browser too
            if (hit.id === "mapMark") this.armHelperMark();
            else if (hit.id === "mute") this.christmas?.toggleMute(); // GameAudio reads it itself, in the menus too
            else this.shortcuts.run(hit, event);
        });

        bind("keyup", (event) => {
            if (event.key === "Shift") {
                this.cursorController?.setShift(false);
                this.cursorController?.update();
            }
            const scroll = SCROLL_AXES[this.keyMap.match(event)?.id];
            if (scroll) this.scrollInput.key(scroll.axis, 0);
        });

        if (typeof window !== "undefined") {
            // Ctrl and W closes the page, and it lies next to the keys for groups
            const askBeforeLeaving = (event) => {
                if (this.ending || this.playback || isSideOut(this.match, this.playerId)) return;
                this.saveMatchOnLeave();
                event.preventDefault();
                event.returnValue = "";
            };
            const saveBeforeClosing = () => {
                this.saveMatchOnLeave({ closing: true });
            };
            window.addEventListener("beforeunload", askBeforeLeaving);
            window.addEventListener("pagehide", saveBeforeClosing);
            this.stopAskingBeforeLeaving = () => {
                window.removeEventListener("beforeunload", askBeforeLeaving);
                window.removeEventListener("pagehide", saveBeforeClosing);
            };
        }
        readKeyboardLayout().then((known) => { if (known && this.world) this.showKeys(); });

        // Bound after the selection system's handler, so its orders are already given
        bind("mousedown", (event) => {
            if (event.button === 1) {
                this.cursorController?.setPanning(true);
                this.cursorController?.update();
            }
            if (this.christmas && event.button === 2) this.christmas.onOrder(event);
            if (this.baseControls) this.baseControls.onMouseDown(event);
        });
        bind("mouseup", (event) => {
            if (event?.button === 1) {
                this.cursorController?.setPanning(false);
                this.cursorController?.update();
            }
            this.baseControls?.onMouseUp();
        });

        const zoom = (event) => {
            if (event.delta === 0) return;
            const dir = (event.delta > 0 ? 1 : -1) * (this.invertZoom ? -1 : 1);
            camera.stepZoom(dir, event.clientX, event.clientY);
        };
        bind("pinchzoom", zoom);
        bind("wheelzoom", zoom);

        bind("trackpadpan", (event) => {
            camera.targetX += event.deltaX;
            camera.targetY += event.deltaY;
        });

        // Touch play (UI16 / DS30 §3): share right-click visibility checks with touch taps.
        if (this.selectionSystem) {
            this.selectionSystem.getOrderVisibility = () => this._buildRightClickVisibility(this.selectionSystem);
            this.selectionSystem.onTouchTap = (worldPos) => Boolean(this.baseControls?.handleTouchTap?.(worldPos));
            this.selectionSystem.onBoxArmedChange = (armed) => {
                if (this.baseControls) {
                    this.baseControls.touchBoxArmed = Boolean(armed);
                    this.baseControls.strip?.setBoxArmed?.(Boolean(armed));
                }
            };
        }
        if (this.services?.inputHandler) {
            this.services.inputHandler.isTouchBoxArmed = () => Boolean(
                this.selectionSystem?.touchBoxArmed
                || this.selectionSystem?.pointPickIsArea
                || this.baseControls?.touchBoxArmed
            );
        }
    }

    /** Install DS07 cursor controller so the canvas cursor matches the next click (UI13). */
    setupCursorController(_bind, camera) {
        const canvas = this.services.application?.view;
        if (!canvas) return;
        this.cursorController = new CursorController({
            canvas,
            resolve: (state) => this.resolveCursorForState(state, camera, canvas)
        });
        if (typeof window !== "undefined") {
            const onMove = (event) => {
                const overUi = Boolean(
                    this.inGameMenu?.isOpen?.()
                    || this.settingsOverlay
                    || hasOpenDialog()
                    || this.bigMap?.isOpen?.()
                    || (event.target && event.target !== canvas)
                );
                this.cursorController?.setPointer({
                    clientX: event.clientX,
                    clientY: event.clientY,
                    shiftKey: Boolean(event.shiftKey),
                    overUi
                });
                this.cursorController?.update();
            };
            const onKey = (event) => {
                if (typeof event.shiftKey === "boolean") {
                    this.baseControls?.setWallToWall(event.shiftKey);
                    this.cursorController?.setShift(event.shiftKey);
                    this.cursorController?.update();
                }
            };
            const onUp = (event) => {
                if (event.button === 1) {
                    this.cursorController?.setPanning(false);
                    this.cursorController?.update();
                }
            };
            const onLeave = () => {
                this.cursorController?.setOverUi(true);
                this.cursorController?.update();
            };
            window.addEventListener("mousemove", onMove, { passive: true });
            window.addEventListener("keydown", onKey, { passive: true });
            window.addEventListener("keyup", onKey, { passive: true });
            window.addEventListener("mouseup", onUp, { passive: true });
            document?.addEventListener?.("mouseleave", onLeave);
            this._windowCursorCleanup = () => {
                window.removeEventListener("mousemove", onMove);
                window.removeEventListener("keydown", onKey);
                window.removeEventListener("keyup", onKey);
                window.removeEventListener("mouseup", onUp);
                document?.removeEventListener?.("mouseleave", onLeave);
            };
        }
        this.cursorController.update();
    }

    /** Whether the player sees this now. An animal shows only on ground in sight (FW06); what else nobody owns has no place to hide. */
    isInSight(entity) {
        if (this.contacts && entity.hasComponent(AnimalComponent)) return this.isPlaceSeen(entity);
        if (isInHangar(entity)) return false; // the card of the hangar lists it (B21)
        return !this.contacts || !(entity.getComponent(UnitComponent) ?? entity.getComponent(BuildingComponent)) || this.contacts.shows(entity);
    }

    /** Units and animals come and go with the player's sight. Buildings stay once somebody has seen them (FW03). */
    isOnBattlefield(entity) {
        if (entity.hasComponent(AnimalComponent)) return this.isPlaceSeen(entity);
        if (entity.hasComponent(UnitComponent)) return this.isInSight(entity);
        return !entity.hasComponent(BuildingComponent) || this.knownLookOf(entity) !== null;
    }

    isPlaceSeen(entity) {
        const { x, y } = entity.getComponent(TransformComponent);
        const { tx, ty } = this.tileMap.worldToTile(x, y);
        return this.isTileSeen(tx, ty);
    }

    /** A building as the player knows it, or null (FW03). */
    knownLookOf(entity) {
        return this.contacts ? this.contacts.lookOf(entity) : entity.getComponent(BuildingComponent);
    }

    /** The cover over ground out of sight: above everything in the world, and below the player's own marks (FW02). */
    addFog() {
        const { stage, layers } = this.services.application;
        const sight = { getGrid: () => this.sightGrid(), getSight: () => this.getLocalSightMode() };
        this.fogMap = new FogMap(sight);
        if (!stage?.addChildAt || !layers?.ui) return;
        this.fog = new FogCover({
            ...sight,
            tileSize: this.tileMap.tileSize,
            reducedMotion: loadSettings().accessibility.reducedMotion || prefersReducedMotion()
        });
        stage.addChildAt(this.fog.container, stage.getChildIndex(layers.ui));
    }

    /** Dry, open ground where a fence or a bench can stand. */
    isFreeForSmallThings(tx, ty) {
        const { tileMap } = this;
        return [TERRAIN.GROUND, TERRAIN.EARTH, TERRAIN.ROAD].includes(tileMap?.getTerrain(tx, ty)) && !tileMap.getBuildingAt(tx, ty)
            && tileMap.isPassable(tx, ty, "wheeled", { ignoreOccupancy: true });
    }

    isTileSeen(tx, ty) {
        const { wholeMap, viewerSides } = this.getLocalSightMode();
        const grid = this.sightGrid();
        return wholeMap || viewerSides.some((side) => grid?.isTileVisible(side, tx, ty));
    }

    /** What every side sees now and has seen: one grid for the whole match. */
    sightGrid() {
        return this.dayNight?.visibilityGrid || this.contacts?.grid || null;
    }

    /** Whether `worldPos` has been explored by the player (never leaks unexplored terrain). */
    isExploredAt(worldPos) {
        const grid = this.contacts && this.sightGrid();
        if (!grid || this.contacts._isWholeMap?.() || !this.tileMap) return true;
        const tile = this.tileMap.worldToTile(worldPos.x, worldPos.y);
        if (!this.tileMap.inBounds(tile.tx, tile.ty)) return false;
        const viewers = this.contacts._activeViewerSides?.() || [this.playerId];
        return grid.isExploredByTeam(viewers, tile.tx, tile.ty);
    }

    isTileExplored(tx, ty) {
        const { tileSize } = this.tileMap;
        return this.isExploredAt({ x: (tx + 0.5) * tileSize, y: (ty + 0.5) * tileSize });
    }

    /** A mobile mine is being built for the player: time to see where it can go (M54). */
    isMineComing() {
        const yard = this.match?.construction?.[this.playerId];
        return Object.values(yard?.unitQueues ?? {}).some(({ items }) => items?.some(({ itemId }) => itemId === "mobile-mine"));
    }

    /** What pointing at the ground says about the ore below it. */
    oreHintAt(worldPos) {
        if (!this.isExploredAt(worldPos)) return "";
        const { tx, ty } = this.tileMap.worldToTile(worldPos.x, worldPos.y);
        return patchHint({
            stripMines: this.terrainRenderer?.grid?.stripMines,
            entities: this.world.entities,
            tx, ty,
            isSeen: (entity) => this.contacts?.shows(entity) ?? true,
            rules: this.services.gameData?.rules?.mining
        });
    }

    _buildRightClickVisibility(selection) {
        const isTargetVisible = (entity) => (entity?.hasComponent?.(AnimalComponent)
            ? this.isPlaceSeen(entity)
            : (this.contacts ? this.contacts.shows(entity) : true));
        const isPassable = this.tileMap
            ? (pos) => {
                const tile = this.tileMap.worldToTile(pos.x, pos.y);
                if (!this.tileMap.inBounds(tile.tx, tile.ty)) return false;
                const movers = [...selection.selectedEntities].filter((e) => e?.active && e.hasComponent?.(MovementComponent));
                if (movers.length === 0) return true;
                return movers.some((e) => this.tileMap.isPassable(tile.tx, tile.ty, e.getComponent(MovementComponent)?.movementClass || "ground", { ignoreOccupancy: true }));
            }
            : null;
        const canHarvestAt = (pos, target) => {
            const selected = [...selection.selectedEntities];
            const hasHarvester = selected.some((e) => e?.active && e.hasComponent?.(HarvesterComponent));
            const hasFood = selected.some((e) => e?.active && e.hasComponent?.(FoodHarvesterComponent));
            const hasMetal = selected.some((e) => e?.active && e.hasComponent?.(MetalTruckComponent));
            if (target) {
                const work = resolveWorkClickAction(target, selected);
                if (work) {
                    if (work.mode === WORK_CLICK_ACTIONS.HARVEST_CRYSTAL) return hasHarvester;
                    if (work.mode === WORK_CLICK_ACTIONS.HARVEST_FOOD) return hasFood || hasHarvester;
                    if (work.mode === WORK_CLICK_ACTIONS.WORK_MINE) return hasMetal;
                    return true;
                }
            }
            if (!hasHarvester) return false;
            if (target?.hasComponent?.(ResourceNodeComponent)) {
                return target.getComponent(ResourceNodeComponent).canHarvest?.() !== false;
            }
            if (this.tileMap) {
                const tile = this.tileMap.worldToTile(pos.x, pos.y);
                if (!this.tileMap.inBounds(tile.tx, tile.ty)) return false;
                if (this.tileMap.getTerrain?.(tile.tx, tile.ty) === "crystal") return true;
                const node = this.economy?.crystalNodesByTile?.get?.(tile.ty * this.tileMap.width + tile.tx);
                return Boolean(node?.canHarvest?.());
            }
            return false;
        };
        return {
            isExplored: (pos) => this.isExploredAt(pos),
            isPassable,
            isTargetVisible,
            canHarvestAt
        };
    }

    resolveCursorForState(state, camera, canvas) {
        this.fuelRanges?.setHover(null);
        const uiBlocking = Boolean(
            state.overUi
            || this.inGameMenu?.isOpen?.()
            || this.settingsOverlay
            || hasOpenDialog()
            || this.bigMap?.isOpen?.()
        );
        if (uiBlocking) return resolveMatchCursor({ overUi: true });

        const rect = typeof canvas.getBoundingClientRect === "function"
            ? canvas.getBoundingClientRect()
            : { left: 0, top: 0, width: camera?.screenWidth || 0, height: camera?.screenHeight || 0 };
        const localX = state.clientX - rect.left;
        const localY = state.clientY - rect.top;

        let overUiNow = false;
        if (state.hasPointer && typeof document !== "undefined" && typeof document.elementFromPoint === "function") {
            const topEl = document.elementFromPoint(state.clientX, state.clientY);
            if (topEl && topEl !== canvas) overUiNow = true;
        }
        if (overUiNow) return resolveMatchCursor({ overUi: true });

        const isPanning = Boolean(state.isPanning || camera?.isDragging);
        if (isPanning) return resolveMatchCursor({ isPanning: true });

        let edgeScroll = null;
        if (state.hasPointer && getActiveControls() !== "touch" && camera?.edgeScrollEnabled !== false && rect.width > 0 && rect.height > 0) {
            const vel = edgeScrollVelocity(localX, localY, rect.width, rect.height, 1, camera?.edgeScrollMarginPx);
            edgeScroll = edgeScrollCursor(vel.x, vel.y);
        }
        if (edgeScroll) return resolveMatchCursor({ edgeScroll });

        const worldPos = (state.hasPointer && camera?.screenToWorld)
            ? camera.screenToWorld(state.clientX, state.clientY, canvas)
            : null;
        const explored = worldPos ? this.isExploredAt(worldPos) : true;
        const mode = this.selectionSystem?.pointPickMode || null;
        if (mode) {
            const fuel = worldPos && FLIGHT_MODES.has(mode) ? this.fuelRanges?.setHover(worldPos) : null;
            return resolveMatchCursor({ mode, explored, outOfFuelRange: Boolean(fuel?.blocked) });
        }

        const selection = this.selectionSystem;
        if (!selection || !worldPos) return resolveMatchCursor({});

        const selectedActive = [...selection.selectedEntities].filter((e) => e?.active);
        const hasUnits = selectedActive.some((e) => e.hasComponent?.(UnitComponent));
        const hasRallyProducers = !hasUnits
            && selectedRallyProducers(selectedActive, this.playerId, this.services?.gameData?.buildings).length > 0;
        const hasRightClickActors = hasUnits || hasRallyProducers;
        const visibility = this._buildRightClickVisibility(selection);
        if (hasRightClickActors) {
            const order = selection.resolveRightClickOrder({
                worldPos,
                shiftKey: state.shiftKey,
                ...visibility
            });
            const goal = order?.target?.getComponent(TransformComponent) ?? worldPos;
            const fuel = hasUnits && FLIGHT_ORDERS.has(order?.kind) ? this.fuelRanges?.setHover(worldPos, goal) : null;
            return resolveMatchCursor({
                hasSelectedUnits: true,
                rightClickOrder: order?.kind || null,
                outOfFuelRange: Boolean(fuel?.blocked),
                explored,
                shiftKey: state.shiftKey
            });
        }

        const hovered = explored ? selection.getEntityAtPosition(worldPos.x, worldPos.y) : null;
        const hoveredSelectable = Boolean(hovered && visibility.isTargetVisible(hovered));
        return resolveMatchCursor({
            hasSelectedUnits: false,
            hoveredSelectable,
            explored,
            shiftKey: state.shiftKey
        });
    }

    /** Write the player's keys on the buttons, also after they were changed in the settings. */
    showKeys() {
        this.resourceBar?.showKeys(this.keyMap);
        this.minimap?.showKeys?.(this.keyMap);
        this.baseControls?.showKeys();
        this.refreshPostDefeatUi();
        this.christmas?.showKeys(this.keyMap);
    }

    openBigMap() {
        if (!this.bigMap) return false;
        if (!this.bigMap.show()) {
            this.showNotice("Build a radar to open the big map.");
            return false;
        }
        this.stopScrolling();
        return true;
    }

    closeBigMap() {
        this.bigMap?.close();
    }

    toggleBigMap() {
        if (!this.bigMap) {
            this.showNotice("Build a radar to open the big map.");
            return false;
        }
        return this.bigMap.isOpen() ? (this.closeBigMap(), false) : this.openBigMap();
    }

    openKeyList() {
        if (typeof document === "undefined" || !document.body || this.keyList) return;
        this.stopScrolling();
        this.keyList = openKeyList({
            keyMap: this.keyMap,
            onChangeKeys: () => this.openSettings("hotkeys"),
            onClose: () => {
                this.keyList = null;
                this.focusGame();
            }
        });
    }

    /** Show how to get everything (UI101), at one thing if it is named. The match goes on. */
    openTechTree(startId = null) {
        if (typeof document === "undefined" || !document.body || this.techTree || !this.base || !this.baseControls) return;
        if (isSideOut(this.match, this.playerId)) return;
        this.stopScrolling();
        const { cameos, teamColor } = this.baseControls;
        this.baseControls.onPicturesLoaded = () => this.techTree?.repaint();
        this.techTree = new TechTreeScreen({
            base: this.base,
            playerId: this.playerId,
            faction: this.playerFaction,
            startId,
            drawPicture: (ctx, width, height, id) => {
                const cameoId = cameos.resolve(this.playerFaction, id, this.base.itemOf(id));
                return cameoId ? cameos.draw(ctx, width, height, cameoId, teamColor) : null;
            },
            onShow: (node) => this.baseControls.showItem(node.itemId),
            onGoTo: (id) => this.baseControls.goToOwn(id),
            onClose: () => {
                this.techTree = null;
                this.focusGame();
            }
        });
    }

    stopScrolling() {
        this.scrollInput?.reset();
    }

    /** Tell the selected builder, headquarters, mobile mine or oil rig to unpack (or, for the headquarters, to pack up). */
    orderUnpack() {
        if (![...this.selectionSystem.selectedEntities].some(canTakeDeployOrder)) {
            this.showNotice("Select a builder, a mobile mine or an oil rig to unpack.");
            return;
        }
        this.matchTask?.cancel({ reason: "order" });
        this.selectionSystem.issueCommandToSelected("deploy");
    }

    /** Send selected mobile mine(s) or oil rig(s) to the nearest free deposit of `resourceType` and unpack on arrival (or pan camera when `viewOnly`). */
    orderMineResource(resourceType, viewOnly = false) {
        const tileSize = this.tileMap?.tileSize || DEFAULT_TILE_SIZE;
        const stripMines = this.terrainRenderer?.grid?.stripMines || [];
        const dieselSeeps = this.terrainRenderer?.grid?.dieselSeeps || [];
        const selected = [...(this.selectionSystem?.selectedEntities || [])].filter((entity) => {
            const mine = entity?.active && !entity.destroyed ? entity.getComponent(MobileMineComponent) : null;
            if (!mine || mine.unpacked) return false;
            return resourceType === "diesel" ? mine.unitType === "oil-rig" : mine.unitType !== "oil-rig";
        });
        const refTransform = selected[0]?.getComponent(TransformComponent);
        const refTx = refTransform ? refTransform.x / tileSize : (this.mapData?.startingPositions?.[0]?.x ?? 0);
        const refTy = refTransform ? refTransform.y / tileSize : (this.mapData?.startingPositions?.[0]?.y ?? 0);

        let targetTile = null;
        let distance = 0;
        let direction = "north";

        if (resourceType === "diesel") {
            const freeSeeps = seepsForSelection({
                selected,
                seeps: dieselSeeps,
                entities: this.world.entities,
                isSeen: () => true
            });
            let best = null;
            for (const seep of freeSeeps) {
                const st = seep.seepTile ?? seep;
                const d = Math.hypot(st.x - refTx, st.y - refTy);
                if (!best || d < best.d) best = { st, d };
            }
            if (best) {
                targetTile = { x: best.st.x, y: best.st.y };
                distance = best.d;
                direction = compassOf(best.st.x - refTx, best.st.y - refTy);
            }
        } else {
            const pit = nearestFreePit(this.world, stripMines, resourceType, refTx, refTy);
            if (pit) {
                const freeSeams = pit.site.seamTiles.filter((seam) => {
                    if (!seam) return false;
                    if (pit.site.finite && (seam.depleted || seam.amount <= 0)) return false;
                    for (const e of this.world.entities) {
                        if (!e?.active || e.destroyed) continue;
                        const m = e.getComponent(MobileMineComponent);
                        if (m?.unpacked && m.stripMineId === pit.site.id && m.pocketId === seam.pocketId) return false;
                    }
                    return true;
                });
                if (freeSeams.length > 0) {
                    const anchor = freeSeams[Math.floor(freeSeams.length / 2)];
                    targetTile = { x: anchor.x, y: anchor.y };
                    distance = pit.distance;
                    direction = compassOf(pit.dx, pit.dy);
                }
            }
        }

        const label = resourceType.charAt(0).toUpperCase() + resourceType.slice(1);
        if (!targetTile) {
            this.showNotice(`No free ${resourceType} deposit is available right now.`);
            return;
        }

        const wx = (targetTile.x + 0.5) * tileSize;
        const wy = (targetTile.y + 0.5) * tileSize;
        const camera = this.services?.camera;
        if (viewOnly) {
            if (camera) {
                camera.centerOn(wx, wy);
                camera.setPosition(camera.targetX, camera.targetY);
                if (camera.bounds) camera.applyBounds();
                camera.updateStagePosition();
                this.terrainRenderer?.updateViewport?.({
                    x: camera.x,
                    y: camera.y,
                    width: camera.screenWidth / camera.scale,
                    height: camera.screenHeight / camera.scale
                });
            }
            this.showNotice(`${label} deposit (~${Math.max(1, Math.round(distance))} tiles ${direction}).`);
            return;
        }

        if (selected.length === 0) return;
        const entityIds = [selected[0].id];
        const tick = (this.world?.tick ?? 0) + 1;
        this.commandSystem.enqueue(COMMAND_TYPES.MOVE, { entityIds, x: wx, y: wy, queued: false }, { tick });
        this.commandSystem.enqueue(
            COMMAND_TYPES.DEPLOY,
            { entityIds, deployed: true, queued: true, tx: targetTile.x, ty: targetTile.y },
            { tick: tick + 1 }
        );
        this.showNotice(`Sending ${resourceType === "diesel" ? "oil rig" : "mobile mine"} to ${resourceType} seam (~${Math.max(1, Math.round(distance))} tiles ${direction}) to unpack.`);
    }

    /** Send the selected vehicles to the nearest base, supply truck or crate with fuel. */
    orderRefuel() {
        if (!this.supply) return;
        if (![...this.selectionSystem.selectedEntities].some((entity) => entity.hasComponent(FuelComponent))) {
            this.showNotice("Select a vehicle to refuel.");
            return;
        }
        this.matchTask?.cancel({ reason: "order" });
        this.selectionSystem.issueCommandToSelected("refuel");
    }

    /** Send the selected units with guns after the nearest wild herd. */
    orderHunt() {
        if (!this.economy) return;
        const [hunter] = this.selectionSystem.selectedHunters();
        if (!hunter) {
            this.showNotice("Select soldiers or vehicles with guns to hunt.");
            return;
        }
        const { x, y } = hunter.getComponent(TransformComponent);
        const quarry = this.economy.herds.nearestQuarry(this.playerId, x, y, Infinity, ({ farmId }) => farmId === null);
        if (quarry) {
            this.matchTask?.cancel({ reason: "order" });
            this.selectionSystem.orderHunt(quarry, true);
        } else this.showNotice("There are no wild animals left on this map.");
    }

    /** Let the player click where a plane drops fuel. */
    orderAirDrop() {
        if (!this.supply) return;
        if (this.matchTask?.is("airDrop")) {
            this.matchTask.cancel({ reason: "toggle" });
            return;
        }
        const { base, waitMs } = this.supply.airDropStatus(this.playerId);
        if (!base || waitMs > 0) {
            this.showNotice(this.airDropRefusal(base ? AIR_DROP_REASONS.NOT_READY : AIR_DROP_REASONS.NO_BASE));
            return;
        }
        this.baseControls?.endTool(); // the next click is for the plane
        this.selectionSystem.pickPoint(({ x, y }) => {
            this.commandSystem.enqueue(COMMAND_TYPES.AIR_DROP, { x, y }, { tick: this.world.tick + 1 });
        }, "target", { task: { id: "airDrop", ...TASKS_COPY.tasks.airDrop } });
    }

    airDropRefusal(reason) {
        const { waitMs, cost } = this.supply.airDropStatus(this.playerId);
        const price = Object.entries(cost).map(([id, amount]) => `${amount} ${id}`).join(" and ");
        return {
            [AIR_DROP_REASONS.NO_BASE]: "An air drop needs a headquarters or an airfield.",
            [AIR_DROP_REASONS.NOT_READY]: `The next plane is ready in ${Math.ceil(waitMs / 1000)} seconds.`,
            [AIR_DROP_REASONS.TOO_EXPENSIVE]: `An air drop costs ${price}.`,
            [AIR_DROP_REASONS.SANDSTORM]: "No plane can fly in a sandstorm.",
            [AIR_DROP_REASONS.BAD_GROUND]: "Vehicles can't reach fuel dropped there."
        }[reason];
    }

    /** What became of an order for aircraft that is far for their tanks (FU02). */
    tellFlightFuel({ refusedIds, riskyFuelIds }) {
        if (refusedIds) {
            this.services.audio?.play("ui-blocked");
            this.showNotice(refusedIds.length === 1
                ? "Too far: that aircraft has no fuel for the way back."
                : `Too far: ${refusedIds.length} aircraft have no fuel for the way back.`);
        } else if (riskyFuelIds) {
            this.showNotice("Just in range: no fuel to spare for the way back.");
        }
    }

    /** An aircraft has come down (C27): fire, noise and a burnt patch, and a warning if it hit the player's base. */
    onAircraftCrash({ fall, x, y, hits, isOnWater }, effects, wreckLooks) {
        const isLarge = fall.radius >= 1.4 * this.tileMap.tileSize;
        effects.crashed({ x, y, size: isLarge ? "large" : "medium", burns: !isOnWater && fall.cause !== "out-of-fuel" });
        this.sounds?.crashed({ x, y, isLarge });
        if (!isOnWater) wreckLooks.addScorch({ x, y, heavy: isLarge });
        const ours = hits.find(({ target }) => target.getComponent(BuildingComponent) && sideOf(target) === this.playerId);
        if (ours) {
            this.showNotice("An aircraft has crashed into your base.");
            this.emitAlert({ kind: "base-under-attack", x, y });
        }
    }

    onSupplyEvent(event) {
        const { type, faction, reason } = event;
        if (type === "fuel:flameout") {
            if (faction === this.playerId) {
                const name = this.services.gameData?.units?.get(event.unitType)?.name ?? "An aircraft";
                this.showNotice(`${name} is out of fuel and falls.`);
            }
            return;
        }
        if (type === "fuel:bingo") {
            if (faction === this.playerId) {
                const name = this.services.gameData?.units?.get(event.unitType)?.name ?? "An aircraft";
                this.showNotice(`${name} turns back for fuel.`);
            }
            return;
        }
        if (type === "runway:short" || type === "runway:overrun") {
            if (faction === this.playerId) {
                const name = this.services.gameData?.units?.get(event.unitType)?.name ?? "An aircraft";
                this.showNotice(type === "runway:short"
                    ? `${name} can't take off: the runway is too short, has a hole or is mud.`
                    : `${name} ran off the end of a short runway.`);
            }
            return;
        }
        if (type === "fuel:low" || type === "fuel:empty" || type === "fuel:no_supply") {
            this.shortageTracker?.notifySupplyEvent(event, this.match, this.world?.simTimeMs ?? 0);
            return;
        }
        if (faction !== this.playerId) return;
        const sound = { "air_drop:refused": "ui-blocked", "air_drop:sent": "supply-plane" }[type];
        if (sound) this.services.audio?.play(sound);
        const message = {
            "air_drop:refused": reason && this.airDropRefusal(reason),
            "air_drop:sent": "Supply plane on its way.",
            "air_drop:landed": "Fuel crate has landed."
        }[type];
        if (message) this.showNotice(message);
    }

    selectEntitiesByIds(entityIds = []) {
        if (!this.world || !this.selectionSystem || !Array.isArray(entityIds)) return [];
        const live = entityIds
            .map((id) => this.world.getEntityById(id))
            .filter((e) => e?.active && !e.destroyed);
        if (live.length > 0 && typeof this.selectionSystem.selectOnly === "function") {
            this.selectionSystem.selectOnly(live);
            this.baseControls?.refresh?.();
        }
        return live;
    }

    openMissionHud() {
        this.missionHud = new MissionHud({
            title: this.mission?.title || "Mission goals",
            faction: this.playerFaction,
            onShowGoal: (goalId) => this.jumpToAlert(this.missionMarks().find((mark) => mark.goalId === goalId))
        });
        this.refreshMissionHud(0);
    }

    refreshMissionHud(seconds) {
        this.missionHud.setGoals(this.missionRuntime.getGoals(), new Set(this.missionMarks().map(({ goalId }) => goalId)));
        this.missionHud.update(seconds);
    }

    /** Where the open goals of the mission are, in the form of map marks. */
    missionMarks() {
        if (!this.missionRuntime || this.missionRuntime.awaitingFinishChoice) return [];
        const look = Math.floor((this.world?.simTimeMs ?? 0) / GOAL_MARKS_MS);
        if (this.goalMarks?.look !== look || this.goalMarks.of !== this.missionRuntime) {
            const marks = this.missionRuntime.getGoalMarks().map((mark) => ({ ...mark, createdAtSimMs: 0, isGoal: true }));
            this.goalMarks = { look, of: this.missionRuntime, marks };
        }
        return this.goalMarks.marks;
    }

    jumpToAlert(pt, alert = null) {
        if (Number.isFinite(pt?.x) && Number.isFinite(pt?.y)) {
            this.shortcuts?.goTo(pt);
        }
        if (Array.isArray(alert?.entityIds) && alert.entityIds.length > 0) {
            this.selectEntitiesByIds(alert.entityIds);
        }
    }

    stepShortageWarnings() {
        if (!this.shortageTracker || !this.world || !this.match) return;
        const events = this.shortageTracker.step({
            world: this.world,
            match: this.match,
            baseSystem: this.base,
            powerSystem: this.power,
            repairSystem: this.repairs,
            supplySystem: this.supply,
            buildingDefs: this.services.gameData?.buildings,
            unitDefs: this.services.gameData?.units,
            tileSize: this.tileMap?.tileSize || DEFAULT_TILE_SIZE
        });
        const mode = this.shortageMode ?? "voice";
        if (!this.alertManager) {
            this.alertManager = new AlertManager({ now: () => this.world?.simTimeMs ?? 0 });
        }
        for (const ev of events) {
            if (ev.side !== this.playerId) {
                this.skirmishAI?.onShortageWarning?.(ev);
                continue;
            }
            if (mode === "off") continue;
            if (Number.isFinite(ev.x) && Number.isFinite(ev.y)) {
                this.minimap?.addPing({ x: ev.x, y: ev.y });
                this.shortcuts?.alert({ x: ev.x, y: ev.y, entityIds: ev.entityIds });
            } else if (ev.entityIds?.length > 0) {
                this.shortcuts?.alert({ x: null, y: null, entityIds: ev.entityIds });
            }
            if (mode === "voice") {
                playShortageAudio(this.services?.audio, ev, mode);
            }
        }
        if (mode === "off") {
            this.alertManager.clearShortages();
            return;
        }
        const active = this.shortageTracker.getActiveShortages(this.match, this.playerId);
        const keepKeys = new Set();
        for (const ep of active) {
            keepKeys.add(ep.key);
            this.alertManager.upsertShortage({
                key: ep.key,
                resource: ep.resource,
                hasMark: this.resourceBar?.marksShortage(ep.resource) ?? false,
                title: ep.title,
                detail: ep.detail,
                help: ep.help,
                iconId: ep.iconId,
                x: ep.x,
                y: ep.y,
                entityIds: ep.entityIds,
                warningId: ep.warningId,
                severity: ep.resource === "power" || ep.stopsDefence ? "critical" : "warn"
            });
        }
        for (const entry of [...this.alertManager.active]) {
            if (entry.kind === "shortage" && !keepKeys.has(entry.dedupeKey)) {
                this.alertManager.removeByKey(entry.dedupeKey);
            }
        }
    }

    /** The first time a build or tier research waits for a metal or stone that the player doesn't dig, say where it lies. */
    tellWhereToDig() {
        const yard = this.match.construction?.[this.playerId];
        const research = this.match.tierResearch?.[this.playerId];
        const queues = [
            ...(yard ? [yard.queue, ...Object.values(yard.unitQueues || {})] : []),
            ...(research ? [{ items: [research] }] : [])
        ];
        if (queues.length === 0) return;
        const resourceType = oreWaitedFor(queues, this.oresTold);
        if (!resourceType) return;
        this.oresTold.add(resourceType);
        const hint = oreHint({
            world: this.world,
            stripMines: this.terrainRenderer?.grid?.stripMines,
            side: this.playerId,
            resourceType,
            tileSize: this.tileMap.tileSize
        });
        if (hint) this.showNotice(hint, ORE_HINT_MS);
    }

    isHarvesterEntity(entity, unitType = null) {
        if (entity?.hasComponent) {
            if (entity.hasComponent(HarvesterComponent)
                || entity.hasComponent(MetalTruckComponent)
                || entity.hasComponent(FoodHarvesterComponent)) {
                return true;
            }
        }
        const type = String(unitType || entity?.getComponent?.(UnitComponent)?.unitType || "").toLowerCase();
        return type.includes("harvester") || type.includes("ore-truck") || type.includes("metal-truck");
    }

    /** Emit a throttled alert with optional toast, minimap ping, and tone/voice audio (UI05). */
    emitAlert(spec) {
        if (!this.alertManager) {
            this.alertManager = new AlertManager({ now: () => this.world?.simTimeMs ?? 0 });
        }
        const result = this.alertManager.push(spec);
        this.refreshAlertFeed();
        if (result.emitted) {
            if (result.ping && Number.isFinite(result.alert.x) && Number.isFinite(result.alert.y)) {
                this.minimap?.addPing({ x: result.alert.x, y: result.alert.y });
                this.shortcuts?.alert({ x: result.alert.x, y: result.alert.y });
            }
            playAlertAudio(this.services?.audio, result);
        }
        return result;
    }

    /** The clock and the points of a match with a set end (GM35), as the board and the results show them. */
    pointsModel() {
        return pointsBoardModel(this.match?.setEnd, {
            nowMs: this.world?.simTimeMs ?? 0,
            playerId: this.playerId,
            describe: (side) => ({
                name: side === this.playerId ? "You" : labelOfSide(this.match, side),
                colorIndex: this.matchPlayers.find(({ id }) => id === side)?.colorIndex ?? 0
            })
        });
    }

    refreshPointsBoard() {
        if (!this.match?.setEnd || typeof document === "undefined" || !document.body) return;
        this.pointsBoard ??= new PointsBoard();
        this.pointsBoard.render(this.pointsModel());
    }

    /** Landings in waves, supply dumps and the craft that supply them (UI88). */
    addSeaLandings(gameData) {
        const { rules } = gameData;
        const tileSize = this.tileMap.tileSize;
        const getNav = () => this.pathfindingSystem?.nav ?? null;
        this.landings = new MatchLandingSystem(this.world, {
            match: this.match, unitDefs: gameData.units, tileSize, getNav, tileMap: this.tileMap,
            makeBuilding: (id, x, y, side) => this.entityFactory.createBuilding(id, x, y, side),
            onNews: (news) => this.tellLanding(news)
        });
        this.world.addSystem(this.landings);
        this.world.addSystem(new SupplyDumpSystem(this.world, { match: this.match, rules, tileSize, leavesRuins: true }));
        this.world.addSystem(new SeaRouteSystem(this.world, {
            match: this.match, rules, tileSize, dockRadiusPx: 4 * tileSize, isReleased: hasOwnOrders, ...seaRouteStores(this.world, this.match, tileSize)
        }));
    }

    tellLanding(news) {
        const words = news.op.side === this.playerId && landingNews(news);
        if (!words) return;
        const { x, y } = news.op.currentBeach;
        this.emitAlert({
            kind: "custom", key: `landing:${news.op.id}:${news.kind}:${news.op.activeWaveIndex}`, title: words.title, detail: words.detail,
            severity: words.isBad ? "warn" : "info", priority: words.isBad ? 1 : 2, soundId: words.isBad ? "ui-alarm" : "ui-ready", x, y
        });
    }

    /** News about the towns and the cure (GM47): told in words, and heard. */
    tellWinWays(news) {
        const message = winWaysMessage(this.match, news, {
            playerId: this.playerId, nameOfSide: (side) => labelOfSide(this.match, side), rules: this.services.gameData.rules.winWays
        });
        if (!message) return;
        const town = this.match.neutralTowns.find(({ id }) => id === message.townId);
        const tileSize = this.tileMap?.tileSize ?? 48;
        this.emitAlert({
            kind: "custom", key: `win-ways:${news.kind}:${news.side}:${news.townId ?? news.step ?? ""}`, title: message.text, durationMs: 9000,
            severity: message.isAlarm ? "critical" : "info", priority: message.isAlarm ? 0 : 1, soundId: message.isAlarm ? "ui-alarm" : "ui-ready",
            ...(town ? { x: (town.x + 0.5) * tileSize, y: (town.y + 0.5) * tileSize, ping: true } : {})
        });
    }

    refreshWinWaysBoard() {
        if (!this.match?.winWays || typeof document === "undefined" || !document.body) return;
        const model = winWaysBoardModel(this.match, {
            playerId: this.playerId,
            rules: this.services.gameData.rules.winWays,
            describe: (side) => ({
                name: side === this.playerId ? "You" : labelOfSide(this.match, side),
                colorIndex: this.matchPlayers.find(({ id }) => id === side)?.colorIndex ?? 0
            })
        });
        if (model) (this.winWaysBoard ??= new WinWaysBoard()).render(model);
    }

    refreshAlertFeed() {
        if (!this.alertFeed || !this.alertManager) return;
        this.alertFeed.keepBelow(this.panelManager?._visibleRects()["resource-bar"]);
        this.alertFeed.render(this.alertManager.getVisible());
    }

    /** A short message to the player that goes away by itself. With a `place` on the map a press on it goes there. */
    showNotice(message, durationMs = NOTICE_MS, place = null) {
        if (typeof document === "undefined" || !document.body) return;
        this.removeNotice();
        const notice = document.createElement(place ? "button" : "div");
        if (place) {
            notice.type = "button";
            notice.title = "Show the place";
            notice.onpointerdown = notice.onmousedown = (event) => event.stopPropagation();
            notice.onclick = () => {
                this.shortcuts?.goTo(place);
                this.removeNotice();
            };
        }
        notice.id = "match-notice";
        notice.setAttribute("role", "status");
        notice.textContent = message;
        notice.className = "ui match-notice";
        if (this.playerFaction) notice.dataset.faction = this.playerFaction;
        document.body.appendChild(notice);
        this.notice = notice;
        this.noticeTimer = setTimeout(() => this.removeNotice(), durationMs);
    }

    removeNotice() {
        clearTimeout(this.noticeTimer);
        if (this.notice) this.notice.remove();
        this.notice = null;
        this.noticeTimer = null;
    }

    /** The hints for a match across the water (GM41) on a card that covers neither panels nor what it speaks of (UI91). */
    startHints(kind) {
        const mine = [...(this.world?.entities ?? [])].filter((entity) => sideOf(entity) === this.playerId);
        const isCraft = (entity) => entity.getComponent(UnitComponent)?.unitType === "landing-craft";
        const first = mine.find((entity) => !isCraft(entity))?.getComponent(TransformComponent);
        if (!first || !this.tileMap) return;
        const start = { x: Math.floor(first.x / this.tileMap.tileSize), y: Math.floor(first.y / this.tileMap.tileSize) };
        const home = homeLand(this.tileMap, start);
        this.hintFacts = { ...acrossWaterHintFacts(this.mapData, start, home), home };
        const hints = acrossWaterHintsFor(kind, this.hintFacts, { hasCraft: mine.some(isCraft) });
        if (hints.length === 0) return;
        const tracker = createAcrossWaterHintTracker({ hints });
        const camera = this.services.camera;
        this.hintCard = new HintCard({
            hints,
            tracker,
            faction: this.playerFaction,
            getBlocked: () => [...(this.panelManager?.coveredRects() ?? []), ...this.alertFeed.openRects()],
            getPlace: (hint) => {
                const place = this.hintPlace(hint);
                return place && camera ? camera.worldToScreen(place.x, place.y) : null;
            },
            onShowPlace: (hint) => {
                const place = this.hintPlace(hint);
                const { tileSize } = this.tileMap;
                // Else the view would go to black ground; the small map before the match has shown it anyway
                this.sightGrid()?.getPlayerLayer(this.playerId).explore(Math.floor(place.x / tileSize), Math.floor(place.y / tileSize), HINT_PHOTO_TILES);
                this.shortcuts?.goTo(place);
                this.minimap?.addPing(place);
            }
        });
        this.alertFeed.setHintButton(() => this.hintCard.reopen());
        this.hintCard.showNext();
    }

    /** Is this thing of the player's on land across the water? */
    isAcrossWater(entity) {
        const transform = entity.getComponent(TransformComponent);
        if (!transform || !this.hintFacts) return false;
        const size = this.tileMap.tileSize;
        const [x, y] = [Math.floor(transform.x / size), Math.floor(transform.y / size)];
        return this.tileMap.getTerrain(x, y) !== TERRAIN.WATER && !this.hintFacts.home[y * this.tileMap.width + x];
    }

    /** What a hint speaks of, as a point of the map, or null where there is none (any more). */
    hintPlace({ place }) {
        const size = this.tileMap.tileSize;
        const fixed = this.hintFacts[place];
        if (fixed) return { x: (fixed.x + 0.5) * size, y: (fixed.y + 0.5) * size };
        const mine = this.hintThings ?? [];
        const isCraft = (entity) => entity.getComponent(UnitComponent)?.unitType === "landing-craft";
        const thing = (place === "landing" && mine.find((entity) => this.isAcrossWater(entity))) || mine.find(isCraft);
        const at = thing?.getComponent(TransformComponent);
        return at ? { x: at.x, y: at.y } : null;
    }

    /** Move the card out of the way, and go on once the player has done what it says. */
    updateHints() {
        if (!this.hintCard) return;
        this.hintThings = [...(this.world?.entities ?? [])].filter((entity) => entity.active && sideOf(entity) === this.playerId
            && !entity.getComponent(HealthComponent)?.isDead);
        const landed = this.hintThings.filter((entity) => this.isAcrossWater(entity));
        const done = new Set([
            landed.some((entity) => entity.getComponent(BuildingComponent)) && "building",
            landed.some((entity) => entity.getComponent(UnitComponent) && entity.getComponent(UnitComponent).unitClass !== "air") && "unit"
        ]);
        for (const { id, doneBy } of this.hintCard.hints) if (done.has(doneBy)) this.hintCard.stepDone(id);
        this.hintCard.update();
    }

    /** Show CM14 Finish now / Look after my base first prompt when all goals are complete. */
    renderMissionFinishPrompt() {
        this.removeMissionFinishPrompt();
        if (!this.missionRuntime?.awaitingFinishChoice || typeof document === "undefined" || !document.body) return;
        const compact = Boolean(this.missionRuntime.lookingAfterBase);
        const finishBtn = button({
            label: "Finish now",
            kind: "primary",
            onClick: () => {
                this.missionRuntime?.finishNow();
                this.removeMissionFinishPrompt();
                this.checkMatchOutcome();
            }
        });
        finishBtn.id = "mission-finish-now-btn";

        const baseCareBtn = !compact
            ? button({
                label: "Look after my base first",
                onClick: () => {
                    this.missionRuntime?.lookAfterBaseFirst();
                    this.renderMissionFinishPrompt();
                }
            })
            : null;
        if (baseCareBtn) baseCareBtn.id = "mission-look-after-base-btn";

        const card = el(
            "aside",
            {
                id: "mission-finish-prompt",
                class: "ui ui-panel",
                role: "dialog",
                "aria-label": compact ? "Objectives complete" : "All objectives complete",
                style: compact
                    ? [
                        "position:fixed",
                        "top:48px",
                        "right:16px",
                        "z-index:905",
                        "display:flex",
                        "align-items:center",
                        "gap:10px",
                        "padding:8px 12px",
                        "border:1px solid var(--hud-accent,#f59e0b)",
                        "background:rgba(15,23,42,0.95)",
                        "color:var(--hud-ink-primary,#f2efe6)",
                        "box-shadow:0 8px 24px rgba(0,0,0,0.45)"
                    ].join(";")
                    : [
                        "position:fixed",
                        "top:58px",
                        "left:50%",
                        "transform:translateX(-50%)",
                        "z-index:905",
                        "max-width:min(34rem,calc(100vw - 2rem))",
                        "display:flex",
                        "flex-direction:column",
                        "gap:10px",
                        "padding:14px 18px",
                        "border:1px solid var(--hud-accent,#f59e0b)",
                        "background:rgba(15,23,42,0.96)",
                        "color:var(--hud-ink-primary,#f2efe6)",
                        "box-shadow:0 12px 32px rgba(0,0,0,0.55)"
                    ].join(";")
            },
            compact
                ? el("span", { style: "font:600 0.8125rem/1.2 var(--font-display,sans-serif);letter-spacing:0.04em;text-transform:uppercase;color:var(--hud-accent,#f59e0b);" }, "Objectives complete")
                : el(
                    "div",
                    { style: "display:flex;flex-direction:column;gap:4px;" },
                    el("div", { style: "font:700 1rem/1.2 var(--font-display,sans-serif);letter-spacing:0.05em;text-transform:uppercase;color:var(--hud-accent,#f59e0b);" }, "All objectives complete"),
                    el("div", { style: "font:400 0.8125rem/1.35 var(--font-ui,sans-serif);color:var(--hud-ink-secondary,#cbd5e1);" }, "Your base and ranked veterans carry over to the next mission. Finish now, or take time to repair and gather first.")
                ),
            el("div", { style: "display:flex;align-items:center;justify-content:flex-end;gap:8px;flex-wrap:wrap;" }, baseCareBtn, finishBtn)
        );
        document.body.appendChild(card);
        this.missionFinishPromptEl = card;
    }

    removeMissionFinishPrompt() {
        if (this.missionFinishPromptEl) this.missionFinishPromptEl.remove();
        this.missionFinishPromptEl = null;
    }

    /** Place player-controlled units in a block at the centre of the view (optional tile offset). */
    spawnUnits(unitId, count, faction, offsetTiles = null) {
        const { camera } = this.services;
        const tileSize = this.services.gameData.getTileSize();
        const centre = camera.screenToWorld(camera.screenWidth / 2, camera.screenHeight / 2);
        const baseX = centre.x + (Number(offsetTiles?.x) || 0) * tileSize;
        const baseY = centre.y + (Number(offsetTiles?.y) || 0) * tileSize;
        // Wide vehicles and aircraft need more room, so that none stands on another
        const def = this.services.gameData.getUnitInfo?.(unitId);
        const wide = Math.max(navWidthOf(def ?? {}), def?.size?.length ?? 0);
        const spacing = Math.max(2, Math.ceil(wide) + 1) * tileSize;
        const columns = Math.ceil(Math.sqrt(count));
        const rows = Math.ceil(count / columns);
        const units = [];
        for (let i = 0; i < count; i++) {
            const x = baseX + ((i % columns) - (columns - 1) / 2) * spacing;
            const y = baseY + (Math.floor(i / columns) - (rows - 1) / 2) * spacing;
            const place = this.placeToStand(def, x, y, spacing, units);
            const unit = this.entityFactory.createPlayerUnit(unitId, place.x, place.y, faction);
            if (unit) units.push(unit);
        }
        return units;
    }

    /** The point nearest to `x, y` where a unit of this kind can stand: a ship in the water, a tank on land, clear of `others`. */
    placeToStand(def, x, y, spacing, others) {
        const map = this.tileMap;
        const movement = movementClassOf(def ?? {});
        if (!map || !def || movement === "air" || def.class === "air") return { x, y };
        const size = map.tileSize;
        const half = Math.floor(navWidthOf(def) / 2);
        const isGood = (tx, ty) => {
            for (let dy = -half; dy <= half; dy++) {
                for (let dx = -half; dx <= half; dx++) {
                    if (!map.inBounds(tx + dx, ty + dy) || !map.isPassable(tx + dx, ty + dy, movement)) return false;
                }
            }
            return true;
        };
        const [cx, cy] = [Math.floor(x / size), Math.floor(y / size)];
        if (isGood(cx, cy)) return { x, y };
        const taken = others.map((unit) => unit.getComponent(TransformComponent));
        let best = { x, y };
        let nearest = Infinity;
        for (let r = 1; r < Math.min(nearest + 1, 60); r++) {
            for (let dy = -r; dy <= r; dy++) {
                for (let dx = -r; dx <= r; dx += Math.abs(dy) === r ? 1 : 2 * r) {
                    const far = Math.hypot(dx, dy);
                    if (far >= nearest || !isGood(cx + dx, cy + dy)) continue;
                    const at = { x: (cx + dx + 0.5) * size, y: (cy + dy + 0.5) * size };
                    if (taken.some((other) => Math.hypot(other.x - at.x, other.y - at.y) < spacing)) continue;
                    [best, nearest] = [at, far];
                }
            }
        }
        return best;
    }

    /** Place grown wild or farm animals in a cluster at the centre of the view. */
    spawnAnimals(species, count) {
        const { camera } = this.services;
        const centre = camera.screenToWorld(camera.screenWidth / 2, camera.screenHeight / 2);
        const spacing = 1.2 * this.services.gameData.getTileSize();
        const columns = Math.ceil(Math.sqrt(count));
        const rows = Math.ceil(count / columns);
        const animals = [];
        for (let i = 0; i < count; i++) {
            const x = centre.x + ((i % columns) - (columns - 1) / 2) * spacing;
            const y = centre.y + (Math.floor(i / columns) - (rows - 1) / 2) * spacing;
            const seed = (this.world.nextEntityId || 1) * 13 + i * 7 + species.length * 31;
            const animal = this.entityFactory.createAnimal(species, x, y, {
                herd: `cheat-${species}`,
                home: { x: centre.x, y: centre.y },
                age: 60,
                seed
            });
            if (animal) animals.push(animal);
        }
        const spriteId = animalSpriteId(species);
        const atlas = this.services.textureAtlasManager;
        if (atlas && !atlas.getSpriteConfig(spriteId) && atlas.manifest?.sprites?.[spriteId]) {
            atlas.loadSprite(spriteId).then(() => {
                if (!this.world) return;
                for (const entity of animals) {
                    if (!entity.active) continue;
                    const old = entity.getComponent(SpriteComponent);
                    old?.sprite?.parent?.removeChild(old.sprite);
                    entity.removeComponent(SpriteComponent);
                    this.world.refreshEntity(entity);
                    this.entityFactory.addSprite(entity);
                }
            });
        }
        return animals;
    }

    /** Submit a deterministic surrender command for `faction` (unpausing in single-player so it executes immediately). */
    surrender(faction = this.playerId) {
        if (!this.world || !this.commandSystem || !faction || this.ending) return false;
        if (this.isSinglePlayerMatch() && faction === this.playerId && this.match?.paused) {
            setMatchPaused(this.match, false);
            this.updatePauseUi();
        }
        this.commandSystem.enqueue(COMMAND_TYPES.SURRENDER, {}, {
            tick: this.world.tick + 1,
            playerId: faction
        });
        return true;
    }

    /** Close the surrender confirmation dialog if open. */
    closeSurrenderDialog() {
        if (this.surrenderDialog) {
            const dlg = this.surrenderDialog;
            this.surrenderDialog = null;
            dlg.close("close");
        }
    }

    /** Open the DS21 confirmation dialog before surrendering the current match. */
    promptSurrender() {
        if (typeof document === "undefined" || !document.body || this.ending) return;
        this.closeSurrenderDialog();
        this.surrenderDialog = confirmDialog({
            id: "surrender-confirm-dialog",
            title: "Surrender this match?",
            confirmLabel: "Surrender",
            cancelLabel: "Keep playing",
            confirmId: "surrender-confirm-btn",
            cancelId: "surrender-cancel-btn",
            onConfirm: () => {
                this.surrenderDialog = null;
                this.surrender();
            },
            onCancel: () => {
                this.surrenderDialog = null;
                this.focusGame();
            }
        });
    }

    getSaveMetadata() {
        return {
            mapName: this.params?.mapName || this.mapData?.metadata?.name || this.mapBiome || "Skirmish",
            biome: this.mapBiome,
            faction: this.playerFaction,
            skirmishMode: this.params?.skirmishMode || "normal",
            acrossWaterKind: this.params?.acrossWaterKind || null,
            playTimeMs: this.world?.simTimeMs ?? (Date.now() - this.startedAt),
            tick: this.world?.tick ?? 0
        };
    }

    /** Save current match into IndexedDB single slot (UI10). */
    async saveToSlot() {
        const packing = this.packMatch();
        const saveMeta = this.getSaveMetadata();
        const payload = await packing;
        const meta = await saveMatchSlot({
            payload,
            ...saveMeta
        });
        if (this.params?.campaign) {
            await saveCampaignActiveMatch({
                campaignId: this.params.campaign.campaignId,
                missionNumber: this.params.campaign.missionNumber,
                payload,
                playTimeMs: saveMeta.playTimeMs,
                tick: saveMeta.tick,
                mapSize: this.tileMap?.width || this.params.campaign.mapSize || 128,
                difficulty: this.campaignDifficulty || "normal"
            });
        }
        return meta;
    }

    /** Write a rotating autosave without altering simulation state (UI20). */
    async triggerAutosave(reason = "periodic") {
        if (this.autosaveInFlight || !this.world || !this.match || this.ending || this.christmas || this.playback) return null;
        if (!this.isSinglePlayerMatch() || isSideOut(this.match, this.playerId)) return null;
        this.autosaveInFlight = true;
        try {
            const packing = this.packMatch();
            const saveMeta = this.getSaveMetadata();
            const payload = await packing;
            const meta = await saveAutosave({ payload, reason, ...saveMeta });
            if (this.params?.campaign) {
                saveCampaignActiveMatch({
                    campaignId: this.params.campaign.campaignId,
                    missionNumber: this.params.campaign.missionNumber,
                    payload,
                    playTimeMs: saveMeta.playTimeMs,
                    tick: saveMeta.tick,
                    mapSize: this.tileMap?.width || this.params.campaign.mapSize || 128,
                    difficulty: this.campaignDifficulty || "normal"
                }).catch(() => {});
            }
            this.autosaveQuotaWarned = false;
            this.inGameMenu?.setHasSave(true);
            return meta;
        } catch (error) {
            log.error("Autosave failed:", error);
            if (!this.autosaveQuotaWarned && (error?.code === "QUOTA_EXCEEDED" || /no room|Quota exceeded/i.test(error?.message || ""))) {
                this.autosaveQuotaWarned = true;
                this.showNotice("Autosave failed: browser storage has no room left. Delete an old save in Load game.");
            }
            return null;
        } finally {
            this.autosaveInFlight = false;
        }
    }

    /** Save without opening the menu. */
    async quickSave() {
        if (this.ending || this.christmas || isSideOut(this.match, this.playerId)) {
            this.showNotice("This match can't be saved now.");
            return;
        }
        try {
            await this.saveToSlot();
            this.showNotice("Match saved.");
        } catch (error) {
            log.error("Quick save failed:", error);
            this.showNotice("The match could not be saved.");
        }
    }

    /** Apply every live setting immediately during a match (UI29). */
    applySettings(settings) {
        if (!settings) return;
        const { camera, audio } = this.services;
        const reducedMotion = Boolean(settings.accessibility?.reducedMotion) || prefersReducedMotion();
        const colorVision = settings.accessibility?.colorVision || "off";
        const shapes = effectiveShapeCues(settings);
        const uiScale = settings.display?.uiScale ?? 1;

        if (camera) {
            camera.setScrollSpeedMultiplier?.(settings.controls?.scrollSpeed ?? 1);
            camera.setEdgeScrollEnabled?.(settings.controls?.edgeScroll !== false);
            camera.setReducedMotion?.(reducedMotion);
        }
        setControlModePreference(settings.controls?.mode);
        this.invertZoom = Boolean(settings.controls?.invertZoom);
        this.pauseWhenHidden = settings.controls?.pauseWhenHidden !== false;

        if (typeof document !== "undefined" && document.documentElement) {
            applyTheme({
                faction: this.playerFaction,
                scale: uiScale,
                reducedMotion,
                colorVision
            }, document.documentElement);
        }

        this.panelManager?.setScale(uiScale);
        this.minimap?.resize();
        this.minimap?.setReducedMotion(reducedMotion);
        this.minimap?.setShapeCues(shapes);
        if (this.seepOverlay) this.seepOverlay.reducedMotion = reducedMotion;

        this.selectionSystem?.setHealthBarMode(settings.accessibility?.healthBars || "smart");
        this.selectionSystem?.setShapeCues(shapes);
        this.resourceBar?.applyColorVision();

        if (this.lastColorVision !== null && this.lastColorVision !== colorVision && this.world?.entities && this.entityFactory?.refreshEntityOwnerVisual) {
            for (const entity of this.world.entities) {
                this.entityFactory.refreshEntityOwnerVisual(entity);
            }
        }
        this.lastColorVision = colorVision;

        this.setFpsCounterVisible(Boolean(settings.display?.showFps));
        this.shortageMode = settings.sound?.shortageWarnings || "voice";
        this.townTalk?.setSetting(settings.sound?.talk ?? "often");
        audio?.applySettings?.(settings);
        if (settings.hotkeys) {
            this.keyMap.use(settings.hotkeys);
            this.showKeys();
        }
    }

    setFpsCounterVisible(visible) {
        if (typeof document === "undefined" || !document.body) return;
        if (visible) {
            if (!this.fpsCounterEl) {
                const counter = document.createElement("div");
                counter.id = "fps-counter";
                counter.setAttribute("aria-label", "Frames per second");
                counter.className = "ui fps-counter";
                counter.textContent = "— FPS";
                document.body.appendChild(counter);
                this.fpsCounterEl = counter;
                this.fpsFrames = 0;
                this.fpsElapsedSec = 0;
            }
            this.fpsCounterEl.hidden = false;
        } else if (this.fpsCounterEl) {
            this.fpsCounterEl.remove();
            this.fpsCounterEl = null;
        }
    }

    openSettings(initialTab = null) {
        if (this.settingsOverlay) return;
        this.inGameMenu?.setVisible(false);
        this.settingsOverlay = new SettingsScreen({
            initialTab,
            onChange: (settings) => this.applySettings(settings),
            onVolumeSample: (bus) => this.services.audio?.playSample(bus),
            onClose: () => this.closeSettingsOverlay()
        });
        this.settingsOverlay.show();
    }

    closeSettingsOverlay() {
        if (!this.settingsOverlay) return;
        this.settingsOverlay.destroy();
        this.settingsOverlay = null;
        if (this.inGameMenu?.isOpen()) this.inGameMenu.setVisible(true);
        else this.focusGame();
    }

    openSaveLoadDialog(mode, trigger = null) {
        if (this.saveLoadDialog?.isOpen()) return;
        this.inGameMenu?.setVisible(false);
        const meta = this.getSaveMetadata();
        this.saveLoadDialog = new SaveLoadDialog({
            mode,
            defaultName: `${meta.mapName} — ${formatPlayTime(meta.playTimeMs)}`,
            trigger,
            listSlots: () => listSaveMetas(),
            onSaveNew: async (name) => {
                const packing = this.packMatch();
                const saveMeta = this.getSaveMetadata();
                const payload = await packing;
                const saved = await saveNamedMatch({
                    name,
                    payload,
                    ...saveMeta
                });
                if (this.params?.campaign) {
                    await saveCampaignActiveMatch({
                        campaignId: this.params.campaign.campaignId,
                        missionNumber: this.params.campaign.missionNumber,
                        payload,
                        playTimeMs: saveMeta.playTimeMs,
                        tick: saveMeta.tick,
                        mapSize: this.tileMap?.width || this.params.campaign.mapSize || 128,
                        difficulty: this.campaignDifficulty || "normal"
                    });
                }
                this.inGameMenu?.setHasSave(true);
                this.inGameMenu?.setStatus(`Saved "${saved.name}".`, false);
                return saved;
            },
            onOverwriteSlot: async (slotId, name) => {
                const packing = this.packMatch();
                const saveMeta = this.getSaveMetadata();
                const payload = await packing;
                const saved = await saveNamedMatch({
                    slotId,
                    name,
                    payload,
                    ...saveMeta
                });
                if (this.params?.campaign) {
                    await saveCampaignActiveMatch({
                        campaignId: this.params.campaign.campaignId,
                        missionNumber: this.params.campaign.missionNumber,
                        payload,
                        playTimeMs: saveMeta.playTimeMs,
                        tick: saveMeta.tick,
                        mapSize: this.tileMap?.width || this.params.campaign.mapSize || 128,
                        difficulty: this.campaignDifficulty || "normal"
                    });
                }
                this.inGameMenu?.setHasSave(true);
                this.inGameMenu?.setStatus(`Saved "${saved.name}".`, false);
                return saved;
            },
            onLoadSlot: async (slotId) => {
                const record = await loadMatchSlot({ slotId });
                if (!record?.payload) throw new Error("No saved match found.");
                this.closeSaveLoadDialog(false);
                this.closeInGameMenu(false);
                await this.manager.change(SCENES.LOADING, {
                    savedMatch: record.payload,
                    biome: record.biome,
                    playerFaction: record.faction,
                    mapName: record.mapName
                });
            },
            onDeleteSlot: async (slotId) => {
                await deleteMatchSlot({ slotId });
                const remaining = await listSaveMetas();
                this.inGameMenu?.setHasSave(remaining.length > 0);
            },
            onClose: () => this.closeSaveLoadDialog(true)
        });
        this.saveLoadDialog.open();
    }

    closeSaveLoadDialog(restoreMenu = true) {
        if (this.saveLoadDialog) {
            const dlg = this.saveLoadDialog;
            this.saveLoadDialog = null;
            dlg.destroy();
        }
        if (restoreMenu) {
            if (this.inGameMenu?.isOpen()) this.inGameMenu.setVisible(true);
            else this.focusGame();
        }
    }

    openInGameMenu() {
        if (typeof document === "undefined" || !document.body || this.ending) return;
        if (this.inGameMenu?.isOpen()) return;
        if (this.isSinglePlayerMatch() && this.match && !this.match.paused) {
            setMatchPaused(this.match, true);
            this.updatePauseUi();
        }
        this.stopScrolling();
        if (!this.inGameMenu) {
            this.inGameMenu = new InGameMenu({
                online: !this.isSinglePlayerMatch(),
                christmas: Boolean(this.christmas),
                hasSave: false,
                onOpenView: () => this.battleViews.open(),
                onResume: () => this.closeInGameMenu(),
                onSave: () => this.saveToSlot(),
                onOpenSaveDialog: (trigger) => this.openSaveLoadDialog("save", trigger),
                onOpenLoadDialog: (trigger) => this.openSaveLoadDialog("load", trigger),
                onLoad: async () => {
                    const record = await loadMatchSlot();
                    if (!record?.payload) throw new Error("No saved match found.");
                    this.closeInGameMenu(false);
                    await this.manager.change(SCENES.LOADING, {
                        savedMatch: record.payload,
                        biome: record.biome,
                        playerFaction: record.faction,
                        mapName: record.mapName
                    });
                },
                onSettings: () => this.openSettings(),
                onTechTree: this.baseControls ? () => {
                    this.closeInGameMenu();
                    this.openTechTree();
                } : null,
                onRestart: () => {
                    this.closeInGameMenu(false);
                    if (this.params?.campaign) {
                        const { campaignId, missionNumber } = this.params.campaign;
                        loadCampaignMissionStart({ campaignId, missionNumber })
                            .then((launch) => this.manager.change(SCENES.LOADING, launch))
                            .catch((err) => log.error("Campaign restart failed:", err));
                        return;
                    }
                    const { savedMatch: _drop, ...restartParams } = this.params || {};
                    this.manager.change(SCENES.LOADING, restartParams).catch((err) => log.error("Restart failed:", err));
                },
                onSurrender: () => {
                    this.closeInGameMenu(false);
                    this.surrender();
                },
                onSaveAndExit: async () => {
                    await this.saveToSlot();
                    this.closeInGameMenu(false);
                    await this.manager.change(SCENES.MENU);
                },
                onExitWithoutSaving: () => {
                    this.closeInGameMenu(false);
                    this.manager.change(SCENES.MENU).catch((err) => log.error("Exit to menu failed:", err));
                },
                getPanels: this.panelManager ? () => this.panelManager.listPanels() : null,
                onTogglePanel: this.panelManager ? (id) => this.panelManager.togglePanel(id) : null,
                onResetLayout: this.panelManager ? () => this.panelManager.resetAll() : null
            });
        }
        this.inGameMenu.open();
        this.tutorial?.openedMenu();
        listSaveMetas().then((metas) => {
            this.inGameMenu?.setHasSave(metas.length > 0);
        }).catch(() => {});
    }

    closeInGameMenu(resumeMatch = true) {
        if (this.saveLoadDialog) this.closeSaveLoadDialog(false);
        if (this.settingsOverlay) this.closeSettingsOverlay();
        this.inGameMenu?.close(false);
        if (resumeMatch && this.isSinglePlayerMatch() && this.match?.paused) {
            setMatchPaused(this.match, false);
            this.updatePauseUi();
        }
        this.focusGame();
    }

    /** Sight mode for the local player (handles living play, Watcher, and Helper rules from GM28). */
    getLocalSightMode() {
        if (!this.match || !isSideOut(this.match, this.playerId)) {
            return { wholeMap: Boolean(this.match?.revealMap), viewerSides: [this.playerId] };
        }
        const livingAllies = getLivingAllies(this.match, this.world, this.playerId, {
            buildingDefs: this.services.gameData?.buildings,
            unitDefs: this.services.gameData?.units
        });
        const role = this.match.postDefeatRoles?.[this.playerId] ?? null;
        const isOnline = Boolean(this.match.online || this.params?.online);
        if (role === "watching") {
            if (!isOnline || livingAllies.length === 0) {
                return { wholeMap: true, viewerSides: [] };
            }
            return { wholeMap: false, viewerSides: livingAllies };
        }
        // Out and alone, with no role picked yet: what the player saw last, and not a black screen
        return { wholeMap: false, viewerSides: livingAllies.length > 0 ? livingAllies : [this.playerId] };
    }

    /** Disable local unit/build commands after defeat while allowing helper map marks. */
    applyPostDefeatLock() {
        if (this.selectionSystem) {
            this.selectionSystem.commandsDisabled = true;
            this.selectionSystem.clearSelection?.();
        }
        if (this.baseControls) {
            this.baseControls.endTool?.();
            this.baseControls.pickLine?.(null);
            this.baseControls.lock?.();
        }
    }

    ensurePostDefeatOverlay() {
        if (typeof document === "undefined" || !document.body) return null;
        if (!this.postDefeatOverlay) {
            this.postDefeatOverlay = new PostDefeatOverlay({
                doc: document,
                keyMap: this.keyMap,
                onWatch: () => {
                    if (!this.commandSystem || !this.world) return;
                    this.commandSystem.enqueue(COMMAND_TYPES.POST_DEFEAT_CHOICE, { role: "watching" }, { tick: this.world.tick + 1, playerId: this.playerId });
                    if (!this.match.postDefeatRoles) this.match.postDefeatRoles = {};
                    this.match.postDefeatRoles[this.playerId] = "watching";
                    this._sightRoleKey = "watching";
                    this.contacts?.look?.();
                    this.refreshPostDefeatUi();
                },
                onHelp: () => {
                    if (!this.commandSystem || !this.world) return;
                    this.commandSystem.enqueue(COMMAND_TYPES.POST_DEFEAT_CHOICE, { role: "helping" }, { tick: this.world.tick + 1, playerId: this.playerId });
                    if (!this.match.postDefeatRoles) this.match.postDefeatRoles = {};
                    this.match.postDefeatRoles[this.playerId] = "helping";
                    this._sightRoleKey = "helping";
                    this.contacts?.look?.();
                    this.refreshPostDefeatUi();
                },
                onLeave: () => {
                    const entry = this.match?.eliminations?.[this.playerId];
                    const totalSides = entry?.totalSides ?? this.participatingSides.size;
                    this.endMatch("lost", {
                        reason: entry?.reason ?? "surrender",
                        place: entry?.place ?? null,
                        totalSides,
                        defeatedBy: entry?.defeatedBy ?? null,
                        winCondition: this.winCondition
                    });
                },
                onSpeed: (speed) => {
                    if (!this.match || !this.isSinglePlayerMatch()) return;
                    this.match.speed = speed;
                    setMatchPaused(this.match, false);
                    this.updatePauseUi?.();
                    this.refreshPostDefeatUi();
                },
                onTogglePause: () => {
                    if (!this.match || !this.isSinglePlayerMatch()) return;
                    toggleMatchPause(this.match);
                    this.updatePauseUi?.();
                    this.refreshPostDefeatUi();
                },
                onArmMark: () => this.armHelperMark(),
                onHandOverStores: (toSide) => {
                    if (!this.commandSystem || !this.world) return;
                    this.commandSystem.enqueue(COMMAND_TYPES.HAND_OVER_STORES, { ...(toSide ? { toSide } : {}) }, { tick: this.world.tick + 1, playerId: this.playerId });
                }
            });
        }
        return this.postDefeatOverlay;
    }

    armHelperMark() {
        if (!this.selectionSystem || !this.commandSystem || !this.world) return;
        if (this.match?.postDefeatRoles?.[this.playerId] !== "helping") return;
        if (this.matchTask?.is("mapMark")) {
            this.matchTask.cancel({ reason: "toggle" });
            return;
        }
        this.selectionSystem.pickPoint((worldPos) => {
            this.commandSystem?.enqueue(
                COMMAND_TYPES.SET_MAP_MARK,
                { x: worldPos.x, y: worldPos.y, label: "Mark" },
                { tick: this.world.tick + 1, playerId: this.playerId }
            );
            this.refreshPostDefeatUi();
        }, null, {
            task: {
                id: "mapMark",
                ...TASKS_COPY.tasks.mapMark,
                onCancel: () => this.refreshPostDefeatUi()
            }
        });
        this.refreshPostDefeatUi();
    }

    refreshPostDefeatUi() {
        if (!this.match || !isSideOut(this.match, this.playerId)) {
            this.postDefeatOverlay?.destroy();
            this.postDefeatOverlay = null;
            return;
        }
        const overlay = this.ensurePostDefeatOverlay();
        if (!overlay) return;
        const entry = this.match.eliminations?.[this.playerId] || {
            side: this.playerId,
            place: Math.max(1, this.participatingSides.size),
            totalSides: Math.max(2, this.participatingSides.size),
            reason: "surrender",
            defeatedBy: null,
            selfMessage: `You finished ${ordinalPlace(Math.max(1, this.participatingSides.size))} of ${Math.max(2, this.participatingSides.size)}.`
        };
        const livingAllies = getLivingAllies(this.match, this.world, this.playerId, {
            buildingDefs: this.services.gameData?.buildings,
            unitDefs: this.services.gameData?.units
        });
        const isOnline = Boolean(this.match.online || this.params?.online);
        const role = this.match.postDefeatRoles?.[this.playerId] ?? null;

        if (!role) {
            overlay.hideBar();
            if (!overlay.isDialogOpen()) {
                overlay.showChoice({ entry, livingAllies, online: isOnline });
            }
            return;
        }

        const sight = this.getLocalSightMode();
        const allyLabels = {};
        for (const side of livingAllies) {
            allyLabels[side] = labelOfSide(this.match, side, this.services.gameData?.factions);
        }
        overlay.closeDialog();
        overlay.showBar({
            role,
            entry,
            canChangeSpeed: role === "watching" && !isOnline && this.isSinglePlayerMatch(),
            speed: this.match.speed,
            paused: Boolean(this.match.paused),
            wholeMap: sight.wholeMap,
            livingAllies,
            allyLabels,
            storesRemaining: remainingStoresTotal(this.match, this.playerId),
            markArmed: Boolean(this.matchTask?.is("mapMark"))
        });
    }

    /** Active map marks visible to the local player or their team (GM28 Do #3). */
    getVisibleMapMarks() {
        const marks = this.match?.mapMarks;
        if (!Array.isArray(marks) || marks.length === 0) return [];
        const nowMs = this.world?.simTimeMs ?? 0;
        const localTeam = this.localPlayer?.team ?? null;
        return marks.filter((mark) => {
            if (!mark || mark.expiresAtSimMs <= nowMs) return false;
            if (mark.side === this.playerId) return true;
            if (localTeam && localTeam !== "none" && mark.team && String(mark.team) === String(localTeam)) return true;
            return this.getLocalSightMode().wholeMap;
        });
    }

    renderMapMarks() {
        const allVisible = this.getVisibleMapMarks();
        const cap = this.poolLimits?.maxMapMarks ?? allVisible.length;
        const visible = [...(allVisible.length > cap ? allVisible.slice(-cap) : allVisible), ...this.missionMarks()];
        if (this.minimap?.setMarks) this.minimap.setMarks(visible);
        if (visible.length === 0) {
            if (this.mapMarksGraphic) this.mapMarksGraphic.clear();
            return;
        }
        if (!this.mapMarksGraphic && this.services?.application?.addToLayer) {
            this.mapMarksGraphic = new PIXI.Graphics();
            this.mapMarksGraphic.eventMode = "none";
            this.services.application.addToLayer(this.mapMarksGraphic, "ui"); // above the fog
        }
        if (!this.mapMarksGraphic) return;
        const g = this.mapMarksGraphic;
        g.clear();
        const nowMs = this.world?.simTimeMs ?? 0;
        for (const mark of visible) {
            if (mark.isGoal) {
                drawGoalMark(g, mark, nowMs / 1000);
                continue;
            }
            const age = Math.max(0, (nowMs - mark.createdAtSimMs) / 1000);
            const radius = 16 + Math.sin(age * 6) * 4;
            g.circle(mark.x, mark.y, radius).stroke({ width: 2.5, color: 0xfbbf24, alpha: 0.95 });
            g.moveTo(mark.x - 10, mark.y).lineTo(mark.x + 10, mark.y).stroke({ width: 2, color: 0xfef3c7, alpha: 0.9 });
            g.moveTo(mark.x, mark.y - 10).lineTo(mark.x, mark.y + 10).stroke({ width: 2, color: 0xfef3c7, alpha: 0.9 });
        }
    }

    /** Evaluate win/lose conditions and end the match once only one team (or none) survives. */
    checkMatchOutcome() {
        if (!this.world || this.ending || this.christmas || isSpriteTest()) return null;
        if (this.tutorial) {
            if (this.tutorial.update(this)) this.endMatch("won", { winner: this.playerId, reason: "tutorial" });
            return null;
        }
        if (this.missionRuntime) {
            const nowMs = this.world.simTimeMs ?? 0;
            const dtSec = Math.max(0, (nowMs - (this._lastMissionSimMs ?? nowMs)) / 1000);
            this._lastMissionSimMs = nowMs;
            const result = this.missionRuntime.update(dtSec);
            if (result.status === "won") {
                this.endMatch("won", { winner: this.playerId, reason: result.reason || "mission-goals" });
                return null;
            }
            if (result.status === "lost") {
                this.endMatch("lost", { winner: null, reason: result.reason || "mission-failed" });
                return null;
            }
            const assets = collectSideAssets(this.world, {
                buildingDefs: this.services.gameData?.buildings,
                unitDefs: this.services.gameData?.units
            }).get(this.playerId) || { vitalBuildings: 0, hqs: 0, mcvs: 0, units: 0 };
            const defeated = this.missionRuntime.mission.allowNoBase
                ? (assets.vitalBuildings === 0 && assets.units === 0)
                : (assets.vitalBuildings === 0 && assets.mcvs === 0);
            if (defeated) {
                this.endMatch("lost", { winner: null, reason: "base-lost" });
                return null;
            }
            return null;
        }
        const verdict = evaluateMatchOutcome({
            world: this.world,
            match: this.match,
            winCondition: this.winCondition,
            players: this.matchPlayers,
            playerId: this.playerId,
            playerFaction: this.playerFaction,
            knownSides: this.participatingSides,
            singlePlayer: this.isSinglePlayerMatch(),
            buildingDefs: this.services.gameData?.buildings,
            unitDefs: this.services.gameData?.units,
            factions: this.services.gameData?.factions,
            onVisualChange: (entity) => this.entityFactory?.refreshEntityOwnerVisual(entity)
        });
        for (const entry of verdict.newEliminations || []) {
            this.eliminatedSides.add(entry.side);
            if (!verdict.over) {
                if (entry.side === this.playerId) {
                    this.closeInGameMenu?.(false);
                    this.closeSurrenderDialog?.();
                    this.applyPostDefeatLock();
                    this.refreshPostDefeatUi();
                } else {
                    this.showNotice(entry.publicMessage, 5200);
                }
            }
        }
        // Fallback for any pre-recorded eliminated side not in newEliminations.
        for (const side of verdict.defeatedSides) {
            if (!this.eliminatedSides.has(side)) {
                this.eliminatedSides.add(side);
                if (!verdict.over && side !== this.playerId) {
                    const entry = this.match?.eliminations?.[side];
                    const msg = entry?.publicMessage || `${labelOfSide(this.match, side, this.services.gameData?.factions)} defeated.`;
                    this.showNotice(msg, 5200);
                }
            }
        }
        // If our last living ally fell while we were helping, automatically switch to watching.
        if (!verdict.over && isSideOut(this.match, this.playerId) && this.match.postDefeatRoles?.[this.playerId] === "helping") {
            const allies = getLivingAllies(this.match, this.world, this.playerId, {
                buildingDefs: this.services.gameData?.buildings,
                unitDefs: this.services.gameData?.units
            });
            if (allies.length === 0) {
                this.match.postDefeatRoles[this.playerId] = "watching";
                this.contacts?.look?.();
                this.refreshPostDefeatUi();
                this.showNotice("Your last ally has fallen — now watching the match.", 5200);
            }
        }
        if (verdict.over) {
            this.postDefeatOverlay?.destroy();
            this.postDefeatOverlay = null;
            const localRecord = this.match?.eliminations?.[this.playerId] || null;
            const totalSides = Math.max(2, this.participatingSides.size || verdict.standings?.length || 2);
            const place = verdict.outcome === "won" ? 1
                : (localRecord?.place ?? verdict.standings?.find(({ side }) => side === this.playerId)?.place ?? null);
            this.endMatch(verdict.outcome, {
                winner: verdict.winner,
                winningSides: verdict.winningSides,
                reason: verdict.reason,
                winCondition: verdict.winCondition,
                place,
                totalSides,
                standings: verdict.standings,
                defeatedBy: localRecord?.defeatedBy ?? null
            });
        }
        return verdict;
    }

    endMatch(outcome, details = {}) {
        if (this.ending) return;
        if (this.playback) {
            this.endPlayback();
            return;
        }
        this.ending = true;
        const replay = this.recording?.isWorthKeeping ? this.storeRecording(outcome) : null;
        this.closeSurrenderDialog();
        const durationMs = Date.now() - this.startedAt;
        const summary = this.christmas ? this.christmas.results() : {};
        const seed = this.mapSeed !== null ? this.mapSeed : undefined;
        const mapName = this.params?.mapName || this.mapData?.metadata?.name || this.mapBiome;
        let battlefieldSnapshot = null;
        try {
            const view = this.services?.application?.view;
            if (view && typeof view.toDataURL === "function") {
                battlefieldSnapshot = view.toDataURL("image/png");
            }
        } catch {
            battlefieldSnapshot = null;
        }
        const stats = this.matchStats?.summarize({
            durationMs,
            outcome,
            reason: details.reason ?? null,
            winner: details.winner ?? null,
            seed,
            mapName,
            playerId: this.playerId,
            playerFaction: this.playerFaction,
            world: this.world,
            match: this.match
        }) || null;
        const carryOver = outcome === "won"
            && (this.params?.campaign || details.captureCarryOver)
            && !details.carryOver
            ? this.captureCarryOver()
            : details.carryOver;
        const opponentNotes = this.rivals?.finish() ?? [];
        const payload = {
            outcome,
            durationMs,
            ...(opponentNotes.length > 0 ? { opponentNotes } : {}),
            seed,
            mapName,
            playerId: this.playerId,
            playerFaction: this.playerFaction,
            stats,
            battlefieldSnapshot,
            ...(this.match?.setEnd ? { points: this.pointsModel() } : {}),
            ...summary,
            ...details,
            ...(this.params?.campaign ? { campaign: this.params.campaign } : {}),
            ...(carryOver ? { carryOver } : {}),
            ...(replay ? { replay } : {}) // the promise of its id
        };
        if (this.params?.campaign) {
            this.removeMissionFinishPrompt();
            const { campaignId, missionNumber } = this.params.campaign;
            if (outcome === "won") {
                recordCampaignVictory({
                    campaignId,
                    missionNumber,
                    carryOver,
                    difficulty: this.campaignDifficulty || "normal"
                }).catch(() => {});
            } else if (outcome === "lost") {
                const activeGoalId = this.missionRuntime
                    ? ([...this.missionRuntime.goalStates.values()].find((s) => !s.goal.optional && !s.done)?.goal.id || details.reason || "mission")
                    : (details.reason || "mission");
                const snap = loadCampaignProgress();
                const entry = snap.campaigns?.[campaignId];
                if (entry) {
                    const key = `${missionNumber}:${activeGoalId}`;
                    entry.lossCountsByPlace = {
                        ...(entry.lossCountsByPlace || {}),
                        [key]: (Number(entry.lossCountsByPlace?.[key]) || 0) + 1
                    };
                    payload.defeatAid = getCampaignDefeatAid(snap, {
                        campaignId,
                        missionNumber,
                        placeKey: activeGoalId,
                        mission: this.mission
                    });
                }
                recordCampaignDefeat({ campaignId, missionNumber, placeKey: activeGoalId }).catch(() => {});
            }
        }
        this.result = payload;
        if (typeof this.manager?.change === "function") {
            this.manager.change(SCENES.RESULTS, payload).catch((error) => {
                log.error("Failed to show results:", error);
            });
        }
    }

    captureMemoryCheckpoint() {
        if (!this.world || !this.match || !this.services.crashRecovery || this.playback) return null;
        return this.services.crashRecovery.recordMemoryCheckpoint({
            checkpoint: this.captureMatch(),
            ...this.getSaveMetadata()
        });
    }

    injectFault({ phase = "step", mode = "once", message = "Synthetic test fault" } = {}) {
        this._injectedFault = { phase, mode, message };
    }

    update(deltaTime) {
        if (this._injectedFault?.phase === "step") {
            const fault = this._injectedFault;
            if (fault.mode === "once") this._injectedFault = null;
            throw new Error(fault.message);
        }
        const startedAt = performance.now();
        const { camera, performanceMonitor } = this.services;
        const stepCameraInUpdate = !this._renderedSinceLastTick;
        this._renderedSinceLastTick = false;
        if (stepCameraInUpdate) camera.update(deltaTime);
        const steps = takeWorldSteps(this.match);
        const isAhead = this.stepAhead !== null && steps > 0;
        if (isAhead) {
            this.finishStepAhead();
            this.stepAhead = null;
            this.world.isAhead = false;
            this.checkMatchOutcome();
        }
        // A step can end the match, which tears the world down
        for (let i = isAhead ? 1 : 0; i < steps && this.world && !this.ending && !this.playback?.isOver; i++) {
            const stepFrom = performance.now();
            this.beforeWorldStep();
            this.world.update(deltaTime);
            this.afterWorldStep(deltaTime);
            this.pacer.noteStep(performance.now() - stepFrom);
            this.checkMatchOutcome();
        }
        if (!this.world) return;
        this.updateResourceHud();
        if (this.playback) this.updateReplayBar();
        this.refreshAlertFeed();
        if (this.missionHud) this.refreshMissionHud(this.match.paused ? 0 : deltaTime);
        this.refreshPointsBoard();
        this.refreshWinWaysBoard();
        this.tellWhereToDig();
        this.landingControls?.update();
        if (this.baseControls) this.baseControls.update();
        this.techTree?.update();
        if (stepCameraInUpdate) this.cursorController?.update();
        if (!this.match.paused) this.contacts?.update(deltaTime);
        this.sounds?.update(Boolean(this.match.paused));
        this._closeAutosaveDone = false;
        if (
            this.world
            && this.match
            && !this.ending
            && !this.christmas
            && this.isSinglePlayerMatch()
            && !this.match.paused
            && !isSideOut(this.match, this.playerId)
            && this.world.simTimeMs >= this.nextAutosaveSimMs
        ) {
            this.nextAutosaveSimMs = this.world.simTimeMs + AUTOSAVE_INTERVAL_MS;
            this.triggerAutosave("periodic");
        }
        if (
            this.world
            && this.match
            && !this.ending
            && !this.christmas
            && this.isSinglePlayerMatch()
            && !this.match.paused
            && !isSideOut(this.match, this.playerId)
            && this.services.crashRecovery
            && this.world.simTimeMs >= this.nextMemoryCheckpointSimMs
        ) {
            this.nextMemoryCheckpointSimMs = this.world.simTimeMs + MEMORY_CHECKPOINT_INTERVAL_MS;
            try {
                this.captureMemoryCheckpoint();
            } catch (err) {
                log.warn("In-memory recovery checkpoint failed:", err);
            }
        }
        if (this.world && !this.ending && this.matchStats) {
            this.matchStats.sample({
                simTimeMs: this.world.simTimeMs,
                world: this.world,
                match: this.match
            });
        }
        if (this.services.debug) {
            if (performanceMonitor) performanceMonitor.update();
            this.updatePerformanceUI();
        }
        this.beginStepAhead(deltaTime);
        this._stepWorkMs += performance.now() - startedAt;
        return this.stepAhead !== null;
    }

    /** Orders and decisions, just before the systems of the world take their step. */
    beforeWorldStep() {
        if (this.skirmishAI) {
            this.skirmishAI.update(1 / 15, { tick: this.world.tick });
        }
        for (const order of this.playback?.ordersFor(this.world.tick + 1) ?? []) this.commandSystem.schedule(order);
        if (this.commandSystem) {
            const results = this.commandSystem.processTick(this.world.tick + 1, {
                world: this.world,
                match: this.match,
                buildingDefs: this.services.gameData?.buildings,
                unitDefs: this.services.gameData?.units,
                waveLandingSystem: this.landings,
                startSeaRoute: this.landings && ((order) => startSeaRoute({
                    world: this.world, match: this.match, tileMap: this.tileMap, nav: this.pathfindingSystem.nav, ...order
                })),
                pathfindingSystem: this.pathfindingSystem,
                supplySystem: this.supply,
                tileSize: this.tileMap?.tileSize,
                sellBuilding: this.progress && ((entity) => this.progress.sell(entity)),
                onVisualChange: (entity) => this.entityFactory?.refreshEntityOwnerVisual(entity),
                onPostDefeatChoice: ({ side, role }) => {
                    if (side === this.playerId) {
                        this._sightRoleKey = role;
                        this.contacts?.look?.();
                        this.refreshPostDefeatUi();
                    }
                },
                onStoresHandedOver: ({ fromSide, toSide, transferred, credits }) => {
                    const targetLabel = labelOfSide(this.match, toSide, this.services.gameData?.factions);
                    const parts = Object.entries(transferred || {}).map(([k, v]) => `${v} ${resourceDisplayName(k)}`);
                    if (credits > 0) parts.push(`${credits} credits`);
                    if (fromSide === this.playerId) {
                        this.showNotice(`Handed over ${parts.join(", ")} to ${targetLabel}.`);
                        this.refreshPostDefeatUi();
                    } else if (toSide === this.playerId) {
                        const fromLabel = labelOfSide(this.match, fromSide, this.services.gameData?.factions);
                        this.showNotice(`${fromLabel} handed over ${parts.join(", ")}.`);
                    }
                },
                onEvent: (event) => this.base?.handleCommand(event),
                onCommandExecuted: (cmd, res) => this.contacts?.recordOrderCommand?.(cmd, res)
            });
            this.groupCommands?.onResults(results);
            for (const res of results) {
                if (res.playerId === this.playerId && (res.refusedIds || res.riskyFuelIds)) this.tellFlightFuel(res);
                if (res.playerId === this.playerId && (res.endedEndless || res.endless)) this.showNotice(endlessWords(res));
                if (!res.ok && res.playerId === this.playerId && res.reason === NO_LANDING_PLACE) {
                    this.services.audio?.play("ui-blocked");
                    this.showNotice(NO_LANDING_WORDS);
                }
                if (!res.ok && res.playerId === this.playerId && res.type === COMMAND_TYPES.SEA_ROUTE) this.showNotice("These craft can't get from your base to there.");
                if (!res.ok && res.playerId === this.playerId && res.type === COMMAND_TYPES.SCOUT) {
                    if (res.reason === SCOUT_REASONS.IN_SIGHT) this.showNotice("You can see all of that already.");
                    else if (res.reason === SCOUT_REASONS.NO_WAY) this.showNotice("These units can't get there.");
                }
                if (!res.ok && res.playerId === this.playerId && res.reason === "insufficient_resources") {
                    if (res.type === COMMAND_TYPES.TRADE_RESOURCES) {
                        this.showNotice(`Need ${res.details.required} ${resourceDisplayName(res.details.giveType)} to trade (${res.details.ratio}:1).`);
                    } else if (res.type === COMMAND_TYPES.CONVERT_ENERGY) {
                        this.showNotice(`Need ${DIESEL_BURN.dieselCost} diesel in this base to burn for dirty energy.`);
                    }
                }
            }
        }
    }

    /** Everything that takes its step after the world: towns, trade, mist. */
    afterWorldStep(deltaTime) {
        stepNeutralTowns(this.match, deltaTime, {
            world: this.world,
            powerSystem: this.power,
            tileSize: this.tileSize || this.tileMap?.tileSize || 48,
            tileMap: this.tileMap,
            rules: this.services.gameData?.rules
        });
        const ts = this.tileSize || this.tileMap?.tileSize || 48;
        const cam = this.services?.camera;
        const townViewBounds = cam ? {
            minX: Math.floor((cam.x || 0) / ts) - 6,
            minY: Math.floor((cam.y || 0) / ts) - 6,
            maxX: Math.ceil(((cam.x || 0) + (cam.screenWidth || 1280) / Math.max(0.01, cam.scale || 1)) / ts) + 6,
            maxY: Math.ceil(((cam.y || 0) + (cam.screenHeight || 720) / Math.max(0.01, cam.scale || 1)) / ts) + 6
        } : null;
        const vehiclePositions = this.match?.townTraffic?.byTown
            ? Object.values(this.match.townTraffic.byTown).flatMap((st) => st?.vehicles || [])
            : [];
        stepTownspeople(this.match, deltaTime, {
            hourOfDay: this.dayNight?.hour ?? 12,
            weather: TOWN_WEATHER[this.weather?.weather.kind] ?? "sunny",
            viewBounds: townViewBounds,
            vehiclePositions,
            tileMap: this.tileMap
        });
        stepTownReactions(this.match, deltaTime, {
            hazards: this.superweaponSystem ? this.superweaponSystem.getGasZonesInTiles() : [],
            simTimeMs: (this.world?.tick || 0) * 16,
            tileMap: this.tileMap
        });
        stepCivilianSide(this.match, {
            simSec: (this.world.simTimeMs || 0) / 1000,
            tick: this.world.tick || 0,
            commandSystem: this.commandSystem,
            tileMap: this.tileMap
        });
        stepAllTownPopulations(this.match, deltaTime);
        stepAllTownWork(this.match, deltaTime);
        stepAllTownServices(this.match, deltaTime);
        stepAllTownMoods(this.match, deltaTime);
        stepAllTownInfluence(this.match, deltaTime);
        stepAllTownRequests(this.match, deltaTime);
        stepTownEconomy(this.match, deltaTime, { tileMap: this.tileMap });
        stepAllTownIndustry(this.match, deltaTime);
        const grid = this.terrainRenderer?.grid;
        const tsTiles = this.tileMap?.tileSize || ts;
        const occVer = `${this.world?.tick || 0}:${this.tileMap?._occupancyVersion || 0}`;
        if (!this._townBuilderCtxCache || this._townBuilderCtxCache.key !== occVer) {
            const stripMines = grid?.stripMines || this.mapData?.stripMines || [];
            const seeps = grid?.dieselSeeps || this.mapData?.dieselSeeps || [];
            const seams = [];
            for (const mine of stripMines) {
                if (Array.isArray(mine?.seamTiles)) {
                    for (const st of mine.seamTiles) seams.push(st);
                }
            }
            const playerBases = [];
            const playerSites = [];
            if (this.world?.entities) {
                for (const ent of this.world.entities) {
                    if (!ent?.active || ent.destroyed) continue;
                    const b = ent.getComponent?.(BuildingComponent);
                    if (!b || b.isCivilian || b.faction === NEUTRAL_FACTION) continue;
                    const tr = ent.getComponent?.(TransformComponent);
                    if (!tr) continue;
                    const pt = { x: tr.x / tsTiles, y: tr.y / tsTiles };
                    if (b.isHeadquarters) playerBases.push(pt);
                    if (b.constructing) playerSites.push(pt);
                }
            }
            this._townBuilderCtxCache = { key: occVer, stripMines, seams, seeps, playerBases, playerSites };
        }
        stepAllTownBuilders(this.match, deltaTime, {
            tileMap: this.tileMap,
            stripMines: this._townBuilderCtxCache.stripMines,
            seams: this._townBuilderCtxCache.seams,
            seeps: this._townBuilderCtxCache.seeps,
            playerBases: this._townBuilderCtxCache.playerBases,
            playerSites: this._townBuilderCtxCache.playerSites,
            onBuildingComplete: (town, built) => this._spawnCompletedTownBuilding(town, built)
        });
        stepAllTownGathering(this.match, deltaTime);
        stepAllTownMines(this.match, deltaTime);
        stepAllTownTech(this.match, deltaTime);
        stepTradeDeliveries(this.match, deltaTime, { tileMap: this.tileMap });
        stepEnergyConversions(this.match, deltaTime);
        this.stepShortageWarnings(); // computer players act on them, so once a step at every speed
        this.recording?.stepped();
        this.rivals?.step();
        if (this.playback && !this.playback.isOver && this.playback.stepped(this.world)) this.endPlayback();
        if (this.christmas) this.christmas.update(deltaTime);
        if (this.terrainRenderer?.setMistOpacity) {
            const mistOp = this.mistOverride ?? getMorningMistOpacity(
                this.dayNight?.hour ?? 12,
                this.tileMap?.biome ?? this.terrainRenderer.biome
            );
            this.terrainRenderer.setMistOpacity(mistOp);
        }
    }

    /**
     * In a large battle the step that is due next begins now, and `render` goes on with it a piece at a time. Until
     * it is due, everything is drawn on the way to the step that is finished (P12).
     */
    beginStepAhead(deltaTime) {
        if (!this.world || this.ending || this.stepAhead) return;
        if (!this.pacer.isSpreading || this.match.paused || this.match.speed !== 1 || this.christmas) {
            drawLivePlaces();
            return;
        }
        const startedAt = performance.now();
        keepShownPlaces(this.world.getEntitiesWith(TransformComponent).map((entity) => entity.getComponent(TransformComponent)));
        this.beforeWorldStep();
        this.world.beginStep(deltaTime);
        this.world.isAhead = true;
        this.stepAhead = { deltaTime, ms: performance.now() - startedAt, isFinished: false };
    }

    /** Finish the step that was begun ahead. Saves need it too: they hold whole steps only. */
    finishStepAhead() {
        const ahead = this.stepAhead;
        if (!ahead || ahead.isFinished) return;
        const startedAt = performance.now();
        this.world.goOn();
        this.afterWorldStep(ahead.deltaTime);
        ahead.isFinished = true;
        this.pacer.noteStep(ahead.ms + performance.now() - startedAt);
    }

    /** Before a picture: a piece of the step ahead. */
    goOnWithStepAhead() {
        if (!this.stepAhead || this.stepAhead.isFinished || !this.world.step) return;
        const startedAt = performance.now();
        this.world.goOn(this.pacer.pieceMs());
        const ms = performance.now() - startedAt;
        this.stepAhead.ms += ms;
        this._stepWorkMs += ms;
    }

    render(interpolation) {
        if (this._injectedFault?.phase === "render") {
            const fault = this._injectedFault;
            if (fault.mode === "once") this._injectedFault = null;
            throw new Error(fault.message);
        }
        if (this.contextLost || this._pictureSetSwapInFlight || this.services.application?.isContextLost?.()) return;
        const nowPerfMs = typeof performance !== "undefined" ? performance.now() : Date.now();
        const renderDtSec = this._lastRenderNowMs !== null
            ? Math.max(0, Math.min(0.1, (nowPerfMs - this._lastRenderNowMs) / 1000))
            : (1 / 60);
        const betweenMs = this._lastRenderNowMs === null ? 0 : nowPerfMs - this._lastRenderNowMs - this._stepWorkMs;
        this._stepWorkMs = 0;
        this._lastRenderNowMs = nowPerfMs;
        this._renderedSinceLastTick = true;
        this.goOnWithStepAhead();
        const drawnFrom = performance.now();
        this.services.camera?.update(renderDtSec);
        this.cursorController?.update();
        if (this.fpsCounterEl) {
            this.fpsFrames += 1;
            this.fpsElapsedSec += renderDtSec;
            if (this.fpsElapsedSec >= 0.5) {
                const fps = Math.round(this.fpsFrames / this.fpsElapsedSec);
                this.fpsCounterEl.textContent = `${fps} FPS`;
                this.fpsFrames = 0;
                this.fpsElapsedSec = 0;
            }
        }
        if (this.phoneFrameWatchdog?.enabled && renderDtSec > 0) {
            this.watchdogFrames += 1;
            this.watchdogElapsedSec += renderDtSec;
            if (this.watchdogElapsedSec >= 1) {
                const sampleFps = this.watchdogFrames / this.watchdogElapsedSec;
                const durationMs = this.watchdogElapsedSec * 1000;
                this.watchdogFrames = 0;
                this.watchdogElapsedSec = 0;
                const decision = this.phoneFrameWatchdog.recordSample({
                    fps: sampleFps,
                    durationMs,
                    paused: Boolean(this.match?.paused),
                    hidden: typeof document !== "undefined" && Boolean(document.hidden),
                    contextLost: this.contextLost
                });
                if (decision.stepDown) {
                    this.stepDownGraphicsQuality({ notify: decision.notify });
                }
            }
        }
        if (this.terrainRenderer) {
            if (this.windSystem) this.terrainRenderer.setWind(this.getWind());
            const waterAlpha = stepInterpolation(this.match, interpolation);
            const waterTimeSec = (this.world.simTimeMs + waterAlpha * (1000 / 15)) / 1000;
            this.terrainRenderer.setWaterTime(waterTimeSec);
            this.battleViews?.prepareTerrain();
            const { camera } = this.services;
            this.terrainRenderer.updateViewport({
                x: camera.x,
                y: camera.y,
                width: camera.screenWidth / camera.scale,
                height: camera.screenHeight / camera.scale
            });
        }
        if (this.fog) {
            const { camera } = this.services;
            this.fog.update({
                x: camera.x,
                y: camera.y,
                width: camera.screenWidth / camera.scale,
                height: camera.screenHeight / camera.scale
            }, renderDtSec * 1000);
        }
        if (this.minimap) this.minimap.update();
        if (this.bigMap?.isOpen()) this.bigMap.render();
        this.renderMapMarks();
        this.world.render(stepInterpolation(this.match, interpolation));
        this.townTalk?.update(renderDtSec);
        this.battleViews?.render();
        this.guardOverlay?.render(stepInterpolation(this.match, interpolation));
        this.supplyOverlay?.render(stepInterpolation(this.match, interpolation));
        this.fuelRanges?.render(stepInterpolation(this.match, interpolation), this.services.camera?.scale || 1);
        this.groupOrders?.render(stepInterpolation(this.match, interpolation), this.services.camera?.scale || 1);
        this.seepOverlay?.render(this.world.simTimeMs);
        this.weatherLook?.render({
            weather: this.weather?.weather, wind: this.windSystem?.wind, simTimeMs: this.world.simTimeMs, deltaSeconds: renderDtSec
        });
        this.baseControls?.render(stepInterpolation(this.match, interpolation));
        if (this.christmas) this.christmas.render();
        this.pacer.notePicture(performance.now() - drawnFrom + (this.services.application?.drawMs ?? 0), betweenMs);
    }

    resize() {
        if (this.minimap) this.minimap.resize();
        if (this.bigMap?.isOpen()) {
            this.bigMap.resize();
            this.bigMap.render();
        }
        if (this.christmas) this.christmas.fitCamera();
    }

    updatePerformanceUI() {
        const { uiUpdateManager, performanceMonitor, application } = this.services;
        if (!uiUpdateManager || !performanceMonitor) return;

        const drawCalls = application.renderer.gl?.drawingBufferHeight
            ? application.renderer.drawCalls || 0
            : 0;
        const emotionLines = [];
        if (this.selectionSystem?.selectedEntities) {
            const selected = [...this.selectionSystem.selectedEntities]
                .filter((e) => e && e.active && e.hasComponent?.(EmotionComponent))
                .sort((a, b) => a.id - b.id);
            for (const entity of selected) {
                const em = entity.getComponent(EmotionComponent);
                const unit = entity.getComponent(UnitComponent);
                const panicNote = formatUnitPanicStatus(entity, this.world.simTimeMs);
                emotionLines.push(`#${entity.id} ${unit?.unitType || "unit"}: F:${em.fear} A:${em.anger} P:${em.pride} L:${em.loyalty}${panicNote ? ` [${panicNote}]` : ""}`);
            }
        }
        uiUpdateManager.updatePerformanceStats({
            fps: Math.round(performanceMonitor.getFPS()),
            drawCalls,
            spriteCount: `${application.stage.children.length} (${this.world.entities.size} ECS)`,
            memory: Math.round(performanceMonitor.getMemoryUsage()),
            emotions: emotionLines.join("\n")
        });
    }

    createResourceHud() {
        if (typeof document === "undefined" || !document.body) return;
        this.removeResourceHud();
        this.incomeTracker.reset();

        const resourceDefs = this.services.gameData?.rules?.resources || {};
        this.resourceBar = new ResourceBar({
            faction: this.playerFaction,
            resources: resourceDefs,
            hasBases: Boolean(this.base),
            hasEconomy: Boolean(this.economy),
            fromEditor: Boolean(this.params?.fromEditor),
            onTrade: (giveType, receiveType) => {
                if (!this.match || !this.commandSystem) return;
                if (giveType === receiveType) {
                    this.showNotice("Pick two different commodities to trade.");
                    return;
                }
                const baseId = this.baseControls?.tradingBase()?.id;
                this.commandSystem.enqueue(COMMAND_TYPES.TRADE_RESOURCES, {
                    giveType,
                    receiveType,
                    ...(baseId ? { baseId } : {})
                }, { tick: this.world.tick + 1 });
            },
            onTogglePause: () => this.togglePause(),
            onOpenMenu: () => {
                this.resourceBar?.closeDrawer();
                this.openInGameMenu();
            },
            onReport: this.services.reportProblem ? () => this.services.reportProblem() : null,
            onBackToEditor: () => {
                this.manager.change(SCENES.EDITOR).catch((err) => log.error("Return to editor failed:", err));
            },
            onNeedPower: () => this.baseControls?.openKind("base"),
            onShortage: (resource) => this.alertManager?.showShortage(resource),
            onUnpack: () => this.orderUnpack(),
            onRefuel: () => this.orderRefuel(),
            onHunt: () => this.orderHunt(),
            onAirDrop: () => this.orderAirDrop(),
            onFocus: () => this.focusGame(),
            hideOrderBar: true,
            keyMap: this.keyMap,
            panelManager: this.panelManager
        });

        this.resourceHud = this.resourceBar.barEl;
        this.pauseButton = this.resourceBar.pauseBtn;
        this.menuButton = this.resourceBar.menuBtn;
        this.airDropButton = this.resourceBar.airDropBtn;
        this.tradeButton = this.resourceBar.tradeBtn;

        const banner = document.createElement("div");
        banner.id = "pause-banner";
        banner.textContent = "PAUSED";
        banner.className = "ui pause-banner";
        if (this.playerFaction) banner.dataset.faction = this.playerFaction;
        banner.style.display = "none";
        document.body.appendChild(banner);
        this.pauseBanner = banner;

        this.touchHoldHints?.destroy?.();
        this.touchHoldHints = installTouchHoldHints({
            root: document.body,
            doc: document,
            win: typeof window !== "undefined" ? window : null,
            buildTooltip: this.baseControls?.buildTooltip ?? null,
            resourceBar: this.resourceBar
        });

        this.updateResourceHud();
        this.updatePauseUi();
    }

    /** A click on a building of a town opens the panel of that town (UI39); a click elsewhere closes it, unless it is pinned. */
    updateTownPanel() {
        const towns = this.match?.neutralTowns ?? [];
        const [selected, ...others] = this.selectionSystem?.selectedEntities ?? [];
        const townId = others.length === 0 ? selected?.getComponent?.(BuildingComponent)?.townId : null;
        const town = townId ? towns.find((t) => t?.id === townId) : null;
        if (town && selected !== this._townPanelFor) {
            this.townPanel ??= this.createTownPanel();
            this.townPanel.open(town, towns);
        } else if (!town && this._townPanelFor && this.townPanel.visible && !this.townPanel.pinned) {
            this.townPanel.close();
        } else if (this.townPanel?.visible) {
            this.townPanel.update(null, towns);
        }
        this._townPanelFor = town ? selected : null;
    }

    createTownPanel() {
        const order = (town, payload) => this.commandSystem?.enqueue(
            COMMAND_TYPES.TOWN_REQUEST_ACTION, { townId: town.id, ...payload }, { tick: this.world.tick + 1, playerId: this.playerId }
        );
        return new TownPanel({
            faction: this.playerFaction,
            viewerSide: this.playerId,
            panelManager: this.panelManager,
            onAccept: (town, request) => order(town, { action: "respond", requestId: request.id, response: "accept" }),
            onRefuse: (town, request) => order(town, { action: "respond", requestId: request.id, response: "refuse" }),
            onPlayerRequest: (town, kind) => order(town, { action: "player_request", kind }),
            onSetPower: (town, enabled) => order(town, { action: "set_power", enabled }),
            onSetLights: (town, mode) => this.commandSystem?.enqueue(
                COMMAND_TYPES.SET_BASE_LIGHTS, { townId: town.id, mode }, { tick: this.world.tick + 1, playerId: this.playerId }
            )
        });
    }

    updateResourceHud() {
        if (!this.resourceBar || !this.match) return;
        this.updateTownPanel();
        this.groupCommands?.update();
        this.rivals?.look();
        this.updateHints();
        const pool = getFactionResources(this.match, this.playerId);
        const nowMs = this.world?.simTimeMs ?? 0;
        this.incomeTracker.sample(pool, nowMs);
        const incomePerMin = this.incomeTracker.incomePerMin(nowMs);
        const activeSources = detectActiveIncomeSources({
            world: this.world,
            playerId: this.playerId,
            transport: this.transport
        });

        const techTiers = this.services.gameData?.rules?.techTiers;
        let techTier = 1;
        if (techTiers && this.world?.entities) {
            const owned = ownedBuildings(this.world.entities, this.playerId, this.services.gameData?.buildings);
            techTier = currentTier(techTiers, owned);
        }

        const power = this.baseControls
            ? this.baseControls.powerReadings()
            : { local: powerReading(null), global: powerReading(null) };
        const selected = this.selectionSystem?.selectedEntities;
        const selectedList = selected ? [...selected] : [];
        const hasFuelSelected = selectedList.some((entity) => entity.hasComponent?.(FuelComponent));
        const airDropInfo = this.supply ? this.supply.airDropStatus(this.playerId) : { base: null, waitMs: 0 };
        const shortageResources = this.shortageMode === "off"
            ? new Set()
            : (this.shortageTracker?.getActiveShortageResources(this.match, this.playerId) ?? new Set());
        for (const resource of this.alertManager?.shortResources() ?? []) shortageResources.add(resource);
        const yardItems = this.base?.yardOf?.(this.playerId)?.queue?.items || [];
        for (const entry of yardItems) {
            if (!entry.pausedMessage || /power/i.test(entry.pausedMessage)) continue;
            if (entry.missingResource) shortageResources.add(entry.missingResource);
            for (const rid of entry.missingResources || []) shortageResources.add(rid);
        }

        this.resourceBar.update({
            pool,
            localBase: this.baseControls?.localBase() ?? null,
            tradeStock: this.baseControls?.tradingBase()?.goods ?? pool,
            baseCount: this.base ? basesOf(this.match, this.playerId).length : 0,
            techTier,
            incomePerMin,
            activeSources,
            nowMs,
            pollution: this.match.pollution || 0,
            power,
            armyCount: countPlayerArmy(this.world, this.playerId),
            simTimeSeconds: nowMs / 1000,
            clock: this.dayNight ? this.dayNight.getClock() : null,
            wind: this.windSystem ? this.getWind() : null,
            weather: this.weather?.isOn ? this.weather.weather : null,
            tradeRatio: getFactionTradeRatio(this.world, this.playerId, {
                buildingDefs: this.services.gameData?.buildings
            }) || DEFAULT_TRADE_RATIO,
            shortageResources,
            orders: this.economy ? {
                canUnpack: selectedList.some(canTakeDeployOrder),
                canRefuel: Boolean(this.supply) && hasFuelSelected,
                canHunt: Boolean(this.selectionSystem?.selectedHunters?.().length > 0),
                canAirDrop: Boolean(this.supply) && hasFuelSelected,
                airDropReady: Boolean(airDropInfo.base),
                airDropWaitMs: airDropInfo.waitMs || 0
            } : null
        });
    }

    /** Toggle match pause/resume and update the pause UI indicators. */
    togglePause() {
        if (!this.match) return false;
        if (this.playback?.isOver) return true;
        this.autoPausedForContextLoss = false;
        this.attention?.forgetPause();
        const paused = toggleMatchPause(this.match);
        this.updatePauseUi();
        return paused;
    }

    /** Save single-player match synchronously to unload stash and best-effort to IndexedDB when leaving the page (UI62 / E13 / UI20). */
    saveMatchOnLeave({ closing = false } = {}) {
        const canSaveNow = Boolean(
            this.world
            && this.match
            && !this.ending
            && !this.christmas
            && !this.playback
            && this.isSinglePlayerMatch()
            && !isSideOut(this.match, this.playerId)
        );
        if (!canSaveNow) return false;
        if (closing && this._closeAutosaveDone) return false;
        if (!closing && this._lastLeaveSaveTick === this.world.tick) return false;
        if (closing) this._closeAutosaveDone = true;
        this._lastLeaveSaveTick = this.world.tick;
        try {
            const payload = this.saveMatch();
            const meta = this.getSaveMetadata();
            stashUnloadAutosave({ payload, ...meta });
            saveAutosave({ payload, reason: "close", ...meta }).catch((err) => {
                log.warn("Autosave on leave skipped:", err);
            });
            return true;
        } catch (error) {
            log.error("Autosave on leave failed:", error);
            return false;
        }
    }

    /** Pause, save, go on and let go of keys and drags when the tab or the window is left (E13 / UI62). */
    watchAttention() {
        if (typeof document === "undefined") return;
        this.attention?.destroy();
        this._unsubDeviceHints?.();
        this._unsubDeviceHints = subscribeDeviceProfile(() => {
            this.resourceBar?.showKeys(this.keyMap);
            this.minimap?.showKeys(this.keyMap);
            this.baseControls?.refresh?.();
        });
        const setPaused = (paused) => {
            setMatchPaused(this.match, paused);
            this.updatePauseUi();
        };
        this.attention = new MatchAttention({
            loop: () => this.services.gameLoop,
            canPause: () => this.pauseWhenHidden !== false && this.isSinglePlayerMatch(),
            isSeenElsewhere: () => Boolean(this.battleViews?.isSeen()),
            pause: () => {
                if (!this.match || this.match.paused) return false;
                setPaused(true);
                return true;
            },
            resume: async () => {
                await this._growingMap; // it holds the match still itself, and puts the pause back at its end
                if (this.match && !this.attention?.paused) setPaused(false);
            },
            letGo: () => {
                this.services.inputHandler?.releaseAll?.();
                this.scrollInput?.reset();
                this.selectionSystem?.cancelDrags();
                this.baseControls?.cancelDrag();
                this.cursorController?.forget();
                if (this.minimap) this.minimap.dragging = false;
                if (this.bigMap) this.bigMap.dragState = null;
            },
            leave: () => {
                this.baseControls?.putAway();
                this.saveMatchOnLeave();
            }
        });
    }

    isSinglePlayerMatch() {
        return !(this.params?.multiplayer || this.params?.isMultiplayer || this.services?.multiplayer);
    }

    bindContextLifecycle() {
        this.cleanupContextListeners?.();
        this.cleanupContextListeners = null;
        const { application } = this.services;
        if (typeof application?.onContextLost === "function" && typeof application?.onContextRestored === "function") {
            const offLost = application.onContextLost(() => this.handleContextLost());
            const offRestored = application.onContextRestored(() => this.handleContextRestored());
            this.cleanupContextListeners = () => {
                offLost?.();
                offRestored?.();
            };
            return;
        }
        const canvas = application?.view;
        if (canvas && typeof canvas.addEventListener === "function") {
            const onLost = (event) => {
                event?.preventDefault?.();
                this.handleContextLost();
            };
            const onRestored = () => {
                this.handleContextRestored();
            };
            canvas.addEventListener("webglcontextlost", onLost);
            canvas.addEventListener("webglcontextrestored", onRestored);
            this.cleanupContextListeners = () => {
                canvas.removeEventListener("webglcontextlost", onLost);
                canvas.removeEventListener("webglcontextrestored", onRestored);
            };
        }
    }

    /** Return structured GPU picture memory stats across atlases, terrain chunks, and backbuffer (P11). */
    getPictureMemoryStats() {
        return measureMatchPictureMemory({
            textureAtlasManager: this.services?.textureAtlasManager,
            terrainRenderer: this.terrainRenderer,
            renderer: this.services?.application?.renderer
        });
    }

    /** Hot-swap the active P06 picture set in place without recreating match entities (P11). */
    async applyPictureSet(nextSetId) {
        if (this._pictureSetSwapInFlight || !this.world) return { changed: false };
        const { application, camera, textureAtlasManager } = this.services || {};
        if (!textureAtlasManager || typeof textureAtlasManager.setPictureSet !== "function") {
            return { changed: false };
        }
        this._pictureSetSwapInFlight = true;
        try {
            const result = await textureAtlasManager.setPictureSet(nextSetId, { reloadActive: true });
            if (!result?.changed || !this.world) return result;
            if (application?.stage) {
                const visit = (node) => {
                    if (!node) return;
                    if (typeof node.rebindAtlas === "function") node.rebindAtlas(textureAtlasManager);
                    else node.refreshTextures?.();
                    if (node.texture && (node.texture.destroyed || !node.texture.source || !node.texture.source.style)) {
                        node.texture = PIXI.Texture.EMPTY;
                    }
                    if (node.renderGroup) node.renderGroup.structureDidChange = true;
                    node.onViewUpdate?.();
                    if (Array.isArray(node.children)) {
                        for (const child of node.children) visit(child);
                    }
                };
                visit(application.stage);
            }
            this.wreckLooks?.refreshTextures?.();
            if (this.terrainRenderer) {
                this.terrainRenderer.tileAtlas = new TerrainTileAtlas(textureAtlasManager);
                this.terrainRenderer.restoreAfterContextLoss();
                if (camera) {
                    this.terrainRenderer.updateViewport({
                        x: camera.x,
                        y: camera.y,
                        width: camera.screenWidth / camera.scale,
                        height: camera.screenHeight / camera.scale
                    });
                }
            }
            log.info(formatPictureMemorySummary(this.getPictureMemoryStats()));
            return result;
        } finally {
            this._pictureSetSwapInFlight = false;
        }
    }

    /** Step down one quality level when a phone stays below threshold FPS for 10 s (P11). */
    async stepDownGraphicsQuality({ notify = true } = {}) {
        const { application, textureAtlasManager } = this.services || {};
        const weakLimits = resolveMatchPoolLimits({ layout: "phone", deviceMemory: 4 });
        this.poolLimits = weakLimits;
        if (this.terrainRenderer) {
            this.terrainRenderer.maxCachedChunks = Math.min(this.terrainRenderer.maxCachedChunks, weakLimits.maxCachedChunks);
        }
        this.battleEffects?.setLimits?.(weakLimits);
        this.wreckLooks?.setMaxScorches?.(weakLimits.maxScorches);

        let targetSet = null;
        if (textureAtlasManager?.pictureSet) {
            targetSet = nextSmallerPictureSet(textureAtlasManager.pictureSet);
            if (targetSet) {
                await this.applyPictureSet(targetSet);
            }
        }
        if (application?.renderer && Number(application.renderer.resolution) > 1.5) {
            application.renderer.resolution = 1.5;
            if (typeof application.resize === "function" && typeof window !== "undefined") {
                application.resize(window.innerWidth, window.innerHeight);
            }
        }
        if (notify) {
            const label = targetSet ? (pictureSet(targetSet)?.name || targetSet) : "a lighter setting";
            this.showNotice(`Graphics lowered to ${label} to keep the match smooth.`);
        }
    }

    clearContextLossFallbackTimer() {
        if (this._contextLossFallbackTimer) {
            clearTimeout(this._contextLossFallbackTimer);
            this._contextLossFallbackTimer = null;
        }
    }

    handleContextLost() {
        if (!this.world || this.contextLost) return;
        this.contextLost = true;
        try {
            this._contextLossCheckpoint = this.captureMatch();
        } catch {
            this._contextLossCheckpoint = null;
        }
        if (typeof indexedDB !== "undefined" && this.isSinglePlayerMatch()) {
            this.triggerAutosave("context-loss").catch(() => {});
        }
        if (this.isSinglePlayerMatch() && this.match && !this.match.paused) {
            setMatchPaused(this.match, true);
            this.autoPausedForContextLoss = true;
            this.updatePauseUi();
        }
        this.sounds?.update(true);

        this.clearContextLossFallbackTimer();
        const fallbackMs = Number(this.services?.contextRestoreFallbackMs);
        const timeoutMs = Number.isFinite(fallbackMs) && fallbackMs >= 0 ? fallbackMs : 8000;
        if (timeoutMs > 0) {
            this._contextLossFallbackTimer = setTimeout(() => {
                if (this.world && this.contextLost) {
                    this.recoverFromContextLossViaSave().catch(() => {});
                }
            }, timeoutMs);
            this._contextLossFallbackTimer?.unref?.();
        }
    }

    async handleContextRestored() {
        this.clearContextLossFallbackTimer();
        if (!this.world) return;
        try {
            const { application, camera, textureAtlasManager } = this.services;
            if (!application?.contextManager) {
                await textureAtlasManager?.reloadActivePages?.();
                if (application?.stage) {
                    const visit = (node) => {
                        if (!node) return;
                        node.refreshTextures?.();
                        node.texture?.source?.update?.();
                        if (node.renderGroup) node.renderGroup.structureDidChange = true;
                        node.onViewUpdate?.();
                        if (Array.isArray(node.children)) {
                            for (const child of node.children) visit(child);
                        }
                    };
                    visit(application.stage);
                }
            }
            if (!this.world) return;
            if (this.terrainRenderer) {
                this.terrainRenderer.restoreAfterContextLoss();
                this.fog?.restoreAfterContextLoss();
                if (camera) {
                    this.terrainRenderer.updateViewport({
                        x: camera.x,
                        y: camera.y,
                        width: camera.screenWidth / camera.scale,
                        height: camera.screenHeight / camera.scale
                    });
                }
            }
            if (this.minimap) {
                this.minimap.restoreContext();
            }
            this.contextLost = false;
            this._contextLossCheckpoint = null;
            if (this.autoPausedForContextLoss) {
                this.autoPausedForContextLoss = false;
                if (this.match) setMatchPaused(this.match, false);
            }
            this.updateResourceHud();
            this.updatePauseUi();
            this.sounds?.update(Boolean(this.match?.paused));
        } catch {
            await this.recoverFromContextLossViaSave();
        }
    }

    /** Fall back to resuming from the last save when WebGL context cannot be restored (P11). */
    async recoverFromContextLossViaSave() {
        this.clearContextLossFallbackTimer();
        if (!this.world || this._contextLossRecovering) return false;
        this._contextLossRecovering = true;
        try {
            let payload = null;
            if (this._contextLossCheckpoint) {
                try {
                    payload = materializeCheckpoint(this._contextLossCheckpoint);
                } catch {
                    payload = null;
                }
            }
            if (!payload && typeof this.services?.loadLatestSavePayload === "function") {
                try {
                    payload = await this.services.loadLatestSavePayload();
                } catch {
                    payload = null;
                }
            }
            if (!payload && typeof indexedDB !== "undefined") {
                try {
                    const metas = await listSaveMetas();
                    const newest = metas?.[0];
                    if (newest?.id) {
                        const record = await loadMatchSlot({ slotId: newest.id });
                        payload = record?.payload || null;
                    }
                } catch {
                    payload = null;
                }
            }
            const notice = "Graphics memory was lost; resumed from the last save.";
            if (!payload) {
                this.showNotice("Graphics memory was lost. No saved game was found to resume.");
                return false;
            }
            const { textureAtlasManager } = this.services || {};
            const win = typeof window !== "undefined" ? window : null;
            if (getDeviceLayout(win) === "phone" && textureAtlasManager?.pictureSet) {
                const smaller = nextSmallerPictureSet(textureAtlasManager.pictureSet);
                if (smaller) {
                    await textureAtlasManager.setPictureSet(smaller, { reloadActive: false }).catch(() => {});
                }
            }
            this.contextLost = false;
            this.autoPausedForContextLoss = false;
            if (typeof this.manager?.change === "function") {
                await this.manager.change(SCENES.LOADING, {
                    ...this.params,
                    savedMatch: payload,
                    _isCrashRecovery: true,
                    _recoveryNotice: notice
                });
            } else {
                this.showNotice(notice);
            }
            return true;
        } finally {
            this._contextLossRecovering = false;
        }
    }

    updatePauseUi() {
        const paused = Boolean(this.match?.paused);
        this.resourceBar?.setPaused(paused);
        if (this.pauseBanner) {
            if (paused && this.resourceHud && typeof this.resourceHud.getBoundingClientRect === "function") {
                const bottom = Math.ceil(this.resourceHud.getBoundingClientRect().bottom);
                if (bottom > 0) this.pauseBanner.style.top = `${bottom + 12}px`;
            }
            this.pauseBanner.style.display = paused && !this.playback?.isOver ? "block" : "none";
        }
    }

    removeResourceHud() {
        this.closeSurrenderDialog();
        if (this.settingsOverlay) {
            this.settingsOverlay.destroy();
            this.settingsOverlay = null;
        }
        if (this.inGameMenu) {
            this.inGameMenu.destroy();
            this.inGameMenu = null;
        }
        this.townPanel?.destroy();
        this.townPanel = null;
        this._townPanelFor = null;
        if (this.resourceBar) {
            this.resourceBar.destroy();
            this.resourceBar = null;
        }
        if (this.pauseBanner && this.pauseBanner.parentNode) {
            this.pauseBanner.parentNode.removeChild(this.pauseBanner);
        }
        this.resourceHud = null;
        this.pauseButton = null;
        this.menuButton = null;
        this.airDropButton = null;
        this.tradeButton = null;
        this.pauseBanner = null;
    }

    setPerformanceMonitorVisible(visible) {
        const el = typeof document !== "undefined" ? document.getElementById("performance-monitor") : null;
        if (el) el.classList.toggle("hidden", !visible);
    }

    exit() {
        this.storeRecording();
        this.rivals?.finish();
        this.replayBar?.destroy();
        this.replayBar = null;
        this.playback = null;
        this.tutorial?.destroy();
        this.tutorial = null;
        const { inputHandler, camera } = this.services;

        this.cleanupContextListeners?.();
        this.cleanupContextListeners = null;
        this.contextLost = false;
        this.autoPausedForContextLoss = false;

        this._windowCursorCleanup?.();
        this._windowCursorCleanup = null;
        this._lastRenderNowMs = null;
        this._renderedSinceLastTick = false;
        this.stepAhead = null; // begun before it is due: { deltaTime, ms: time so far, isFinished } (P12)
        this.pacer = new StepPacer();
        this._stepWorkMs = 0; // since the last picture
        drawLivePlaces();
        this.attention?.destroy();
        this.attention = null;
        this._unsubDeviceHints?.();
        this._unsubDeviceHints = null;
        this.wakeLock?.destroy?.();
        this.wakeLock = null;
        this.touchHoldHints?.destroy?.();
        this.touchHoldHints = null;
        this.battleViews?.destroy();
        this.battleViews = null;
        this.cursorController?.destroy();
        this.cursorController = null;
        this.scrollInput?.destroy();
        this.scrollInput = null;
        for (const [event, handler] of this.inputBindings) {
            inputHandler.off(event, handler);
        }
        this.inputBindings = [];
        this.stopAskingBeforeLeaving?.();
        this.stopAskingBeforeLeaving = null;
        this.closeSaveLoadDialog(false);
        this.keyList?.close();
        this.techTree?.close();
        this.keyList = null;
        this.shortcuts = null;

        // Pathfinding debug overlay lives on the stage, outside the world
        const debug = this.pathfindingSystem && this.pathfindingSystem.debugGraphics;
        if (debug) {
            if (debug.parent) debug.parent.removeChild(debug);
            debug.destroy({ children: true });
        }

        if (this.christmas) this.christmas.destroy();
        this.christmas = null;

        if (this.skirmishAI) this.skirmishAI.destroy();
        this.skirmishAI = null;

        this.landingControls?.destroy();
        this.landingControls = null;
        this.townTalk?.destroy();
        this.townTalk = null;
        this.landings = null;
        if (this.baseControls) this.baseControls.destroy();
        this.baseControls = null;
        this.sounds = null;
        this.services.audio?.leaveMatch();

        // Destroys every system (SelectionSystem removes its input handlers
        // and graphics, RenderingSystem removes sprites) and every entity
        if (this.world) this.world.destroy();
        this.economy = null;
        this.supply = null;
        this.guardOverlay?.destroy();
        this.supplyOverlay?.destroy();
        this.fuelRanges?.destroy();
        this.fuelRanges = null;
        this.rivals?.destroy();
        this.rivals = null;
        this.groupCommands?.destroy();
        this.groupCommands = null;
        this.groupOrders?.destroy();
        this.groupOrders = null;
        this.guardOverlay = null;
        this.supplyOverlay = null;
        this.fog?.destroy();
        this.fog = null;
        this.seepOverlay?.destroy();
        this.seepOverlay = null;
        this.base = null;
        this.power = null;
        this.progress = null;
        this.repairs = null;
        this.battleEffects = null;
        this.civilianLooks = null;
        this.superweaponLook = null;
        this.unitDeathSystem = null;
        this.fallingAircraft = null;
        this.transportSystem = null;
        this.airLiftSystem = null;
        this.navalCombatSystem = null;
        this.airUnitSystem = null;
        this.superweaponSystem = null;
        this.carrierSystem = null;
        this.offshoreOilSystem = null;
        this.dayNight = null;
        this.stealthSystem = null;
        this.nightLook = null;
        this.weatherLook?.destroy();
        this.weatherLook = null;
        this.weather = null;
        this.buildingFireSystem = null;
        this.pierSystem = null;
        this.windSystem = null;
        this.groundDebug?.destroy();
        this.groundDebug = null;
        this.groundSystem = null;
        this.transport = null;
        this.pollutionSystem = null;
        this.emotionSystem = null;

        if (this.bigMap) {
            this.bigMap.destroy();
            this.bigMap = null;
        }
        if (this.minimap) {
            this.minimap.destroy();
            this.minimap = null;
            this.contacts = null;
        }
        if (this.terrainRenderer) {
            this.terrainRenderer.destroy();
            this.terrainRenderer = null;
        }
        camera.bounds = null;
        if (this.commandSystem) this.commandSystem.clear();
        this.commandSystem = null;
        this.mapData = null;
        this.tileMap = null;
        this.mapSeed = null;
        this.world = null;
        this.match = null;
        this.entityFactory = null;
        this.pathfindingSystem = null;
        this.selectionSystem = null;
        this.suppressionSystem = null;

        this.clearContextLossFallbackTimer();
        this._contextLossCheckpoint = null;
        this.wreckLooks = null;
        this.battleEffects = null;
        this.removeResourceHud();
        this.unsubscribeSettings?.();
        this.unsubscribeSettings = null;
        this.setFpsCounterVisible(false);
        if (this.panelManager) {
            this.panelManager.destroy();
            this.panelManager = null;
        }
        this.removeNotice();
        this.hintCard?.close();
        this.hintCard = null;
        this.taskBar?.destroy?.();
        this.taskBar = null;
        this.matchTask?.clearListeners?.();
        this.matchTask = null;
        this.removeMissionFinishPrompt();
        this.hintFacts = this.hintThings = null;
        this.missionHud?.destroy();
        this.missionHud = null;
        this.pointsBoard?.destroy();
        this.pointsBoard = null;
        this.winWaysBoard?.destroy();
        this.winWaysBoard = null;
        this.alertFeed?.destroy();
        this.alertFeed = null;
        this.alertManager?.clear();
        this.alertManager = null;
        this.postDefeatOverlay?.destroy();
        this.postDefeatOverlay = null;
        if (this.mapMarksGraphic) {
            if (this.mapMarksGraphic.parent) this.mapMarksGraphic.parent.removeChild(this.mapMarksGraphic);
            this.mapMarksGraphic.destroy();
            this.mapMarksGraphic = null;
        }

        // The menus are drawn on the same stage, so a moved camera would shift them
        camera.reset();
        this.setPerformanceMonitorVisible(false);
    }
}
