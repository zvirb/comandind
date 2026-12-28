import {
    World,
    EntityFactory,
    MovementSystem,
    RenderingSystem,
    UnitMovementSystem,
    CombatSystem,
    ProjectileSystem,
    UnitDeathSystem,
    BuildingDamageSystem,
    AISystem,
    SelectionSystem,
    TransformComponent,
    UnitComponent,
    EmotionComponent,
    EmotionSystem,
    formatUnitPanicStatus
} from "../ecs/index.js";
import { MatchEconomy, canTakeDeployOrder } from "../ecs/economy/MatchEconomy.js";
import { BaseStockSystem } from "../ecs/economy/BaseStockSystem.js";
import { PowerSystem } from "../ecs/economy/PowerSystem.js";
import { PollutionSystem } from "../ecs/economy/PollutionSystem.js";
import { TransportSystem } from "../ecs/economy/TransportSystem.js";
import { RadarContacts } from "../fog/RadarContacts.js";
import { hasWorkingRadar } from "../ecs/building/radar.js";
import { BaseBuildingSystem } from "../ecs/building/BaseBuildingSystem.js";
import { RepairSystem } from "../ecs/combat/RepairSystem.js";
import { BuildingProgressSystem } from "../ecs/building/BuildingProgressSystem.js";
import { PathfindingSystem } from "../ecs/PathfindingSystem.js";
import { MatchStatsTracker } from "../game/matchStats.js";
import { COMMAND_TYPES, CommandSystem } from "../core/CommandSystem.js";
import { deserializeMatch, serializeMatch } from "../core/SaveLoad.js";
import { getSpeedPreset, isPauseKey } from "../core/gameSpeed.js";
import { ChunkedTerrainRenderer } from "../rendering/ChunkedTerrainRenderer.js";
import { InfantryLookSystem } from "../rendering/InfantryLookSystem.js";
import { VehicleLookSystem } from "../rendering/VehicleLookSystem.js";
import { FarmLookSystem } from "../rendering/FarmLookSystem.js";
import { RepairLookSystem } from "../rendering/RepairLookSystem.js";
import { BattleEffectsSystem } from "../rendering/BattleEffectsSystem.js";
import { BuildingLookSystem } from "../rendering/BuildingLookSystem.js";
import { WreckLookSystem } from "../rendering/WreckLookSystem.js";
import { StandingLayerSystem } from "../rendering/StandingLayerSystem.js";
import { NightLookSystem } from "../rendering/NightLookSystem.js";
import { DayNightSystem } from "../ecs/DayNightSystem.js";
import { GroundSystem } from "../ecs/GroundSystem.js";
import { WindSystem } from "../ecs/WindSystem.js";
import { formatCountdown } from "../game/dayNight.js";
import { TerrainTileAtlas } from "../rendering/TerrainTileAtlas.js";
import { BaseControls } from "../ui/BaseControls.js";
import { Minimap } from "../ui/Minimap.js";
import { growMap } from "../map/growMap.js";
import { shiftStripMineSite } from "../map/stripMines.js";
import { shiftBolideCrater, shiftDieselSeep, shiftMarineOilSeep } from "../map/mapFeatures.js";
import { mapDataToTileGrid, normalizeBiome } from "../rendering/terrainChunkMath.js";
import { DEFAULT_TILE_SIZE, TileMap } from "../map/TileMap.js";
import { prefersReducedMotion } from "../theme/css.js";
import { loadSettings } from "../ui/settingsStore.js";
import { SCENES } from "../core/SceneManager.js";
import { hasSea, matchFactions, needsSea } from "../data/matchArt.js";
import { isSpriteTest, spawnSpriteTest } from "../dev/spriteTest.js";
import { GroundDebugController, isGroundDebug, seedGroundDebugSample } from "../dev/groundDebug.js";
import { cameraScroll } from "./cameraScroll.js";
import { keyScroll, isAirDropKey, isHuntKey, isRefuelKey, isUnpackKey, resolveEscapeAction } from "./gameInput.js";
import { getLatestSaveMeta, loadMatchSlot, saveMatchSlot } from "../core/saveStore.js";
import { InGameMenu } from "../ui/InGameMenu.js";
import { SettingsScreen } from "../ui/SettingsScreen.js";
import { confirmDialog, hasOpenDialog } from "../ui/kit/dialog.js";
import { FACTION_IDS, COMMODITY_IDS, RESOURCE_IDS, movementClassOf, navWidthOf, startingLoadoutForFaction } from "../data/gameData.js";
import {
    createMatchState,
    getStartingUnitSpecs,
    getFactionResources,
    getMatchSmogTier,
    setMatchPaused,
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
import { STORED_IDS } from "../game/baseStocks.js";
import { collectSideAssets, evaluateMatchOutcome } from "../game/winConditions.js";
import { getFactionTradeRatio } from "../ecs/economy/trade.js";
import { DEFAULT_TRADE_RATIO } from "../game/resources.js";
import { AIR_DROP_REASONS, FuelComponent, SupplySystem } from "../ecs/supply/index.js";
import { MatchSounds } from "../audio/MatchSounds.js";
import { SupplyOverlay } from "../ui/SupplyOverlay.js";
import { ChristmasMode } from "../christmas/ChristmasMode.js";
import { SkirmishMatchAI } from "../ai/SkirmishMatchAI.js";
import { SpriteComponent } from "../ecs/Component.js";
import { animalSpriteId } from "../game/livestock.js";
import { log } from "../utils/logger.js";

/** How long a message to the player stays on the screen. */
const NOTICE_MS = 4000;
/** Half a unit in one base and half in another read as one, not as 0.99999. */
const ROUNDING = 1e-6;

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
        this.commandSystem = null;
        this.mapData = null;
        this.mapSeed = null;
        this.mapBiome = "temperate";
        this.tileMap = null; // the ground units drive on
        this.terrainRenderer = null;
        this.minimap = null;
        this.contacts = null; // which enemies the radar map may show
        this.dayNight = null; // deterministic day/night cycle and tile lighting (M16)
        this.nightLook = null; // blue night tint and pooled light overlays
        this.windSystem = null; // deterministic map-wide wind (M31)
        this.groundSystem = null; // sparse persistent ground state ticker (M19)
        this.groundDebug = null; // ?debug=ground interactive brush overlay (M19)
        this.economy = null; // mines, trucks, harvesters and crystals, in matches with a map
        this.transport = null; // pipelines and trains
        this.pollutionSystem = null; // match-wide smog & corrosion (EC11)
        this.supply = null; // fuel, supply trucks and air drops, in matches with a map
        this.supplyOverlay = null;
        this.airDropButton = null;
        this.tradeButton = null;
        this.base = null; // buildings and power lines, in matches with a map
        this.baseControls = null;
        this.skirmishAI = null;
        this.unitDeathSystem = null;
        this.emotionSystem = null;
        this.christmas = null; // only while params.christmas is set
        this.playerId = FACTION_IDS[0];
        this.playerFaction = FACTION_IDS[0];
        this.localPlayer = null;
        this.winCondition = "destroy-buildings";
        this.superweaponsEnabled = true;
        this.matchPlayers = null;
        this.resourceHud = null;
        this.resourceHudValues = {};
        this.resourceHudLocal = {};
        this.smogHudBadge = null;
        this.clockHudBadge = null;
        this.windHudBadge = null;
        this.pauseButton = null;
        this.menuButton = null;
        this.surrenderButton = null;
        this.surrenderDialog = null;
        this.inGameMenu = null;
        this.settingsOverlay = null;
        this.pauseBanner = null;
        this.notice = null;
        this.noticeTimer = null;
        this.sounds = null; // what the match sounds like, where the game has sound
        this.inputBindings = [];
        this.contextLost = false;
        this.autoPausedForContextLoss = false;
        this.cleanupContextListeners = null;
        this.startedAt = 0;
        this.ending = false;
        this.participatingSides = new Set();
        this.eliminatedSides = new Set();
        this.result = null;
    }

    /** `params.savedMatch` is what saveMatch() returned; the match then goes on from there. */
    enter(params = {}) {
        const { application, camera, inputHandler, gameData, textureAtlasManager } = this.services;
        const saved = params.savedMatch ? JSON.parse(params.savedMatch) : null;
        if (saved) params = { ...params, ...saved.meta.params, seed: saved.seed };
        this.params = params;
        this.startedAt = Date.now();
        this.ending = false;
        this.participatingSides = new Set();
        this.eliminatedSides = new Set();
        this.result = null;
        this.contextLost = Boolean(application?.isContextLost?.());
        this.autoPausedForContextLoss = false;
        if (textureAtlasManager && typeof application?.setTextureAtlasManager === "function") {
            application.setTextureAtlasManager(textureAtlasManager);
        }
        this.bindContextLifecycle();

        camera.reset();

        const norm = normalizeMatchPlayers(params.players, {
            playerFaction: params.playerFaction || params.faction || FACTION_IDS[0],
            playerId: params.playerId || null
        });
        const migratedSave = saved ? migrateSavedMatchToPlayers(saved, norm.players) : null;
        this.matchPlayers = migratedSave ? migratedSave.players : norm.players;
        this.matchStats = new MatchStatsTracker({ players: this.matchPlayers });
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
            timeOfDay: params.timeOfDay || "cycle"
        });
        this.winCondition = params.winCondition || "destroy-buildings";
        this.superweaponsEnabled = params.superweapons !== false;
        this.commandSystem = new CommandSystem({ defaultPlayerId: this.playerId });
        this.mapData = params.mapData || null;
        this.mapSeed = params.seed ?? this.mapData?.metadata?.seed ?? null;
        this.mapBiome = params.biome ?? this.mapData?.metadata?.climate ?? "temperate";
        this.world = new World();
        this.world.match = this.match;
        this.world.players = this.matchPlayers;
        this.world.getPlayer = (id) => resolvePlayer(this.match, id);
        this.entityFactory = new EntityFactory(this.world, gameData, textureAtlasManager, {
            getPlayer: (id) => resolvePlayer(this.match, id)
        });

        // Render generated terrain in cached chunks on the terrain layer (M02)
        if ((this.mapData || saved?.tileMap) && !params.christmas && !isSpriteTest() && application.layers?.terrain) {
            let tileGrid;
            if (saved) {
                this.tileMap = TileMap.fromJSON(saved.tileMap);
                if (saved.groundState && this.tileMap.ground) {
                    this.tileMap.ground.loadFromJSON(saved.groundState);
                }
                tileGrid = this.tileGridWith({ ...saved, ...saved.meta.features });
            } else {
                const renderTileSize = Math.max(gameData.getTileSize(), DEFAULT_TILE_SIZE);
                tileGrid = mapDataToTileGrid(this.mapData, renderTileSize);
                // Digging changes the seams, and the map data is used again for the next match
                tileGrid.stripMines = JSON.parse(JSON.stringify(tileGrid.stripMines || []));
                this.tileMap = TileMap.fromTileGrid(tileGrid);
            }
            const uiSettings = loadSettings();
            this.terrainRenderer = new ChunkedTerrainRenderer(application.renderer, tileGrid, {
                biome: this.mapBiome,
                tileAtlas: new TerrainTileAtlas(textureAtlasManager),
                ground: this.tileMap.ground,
                debugGround: isGroundDebug(),
                treesStand: true,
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
        this.windSystem = new WindSystem(this.world, {
            getSeed: () => this.mapSeed ?? 1,
            match: this.match,
            rules: gameData.rules?.wind
        });
        this.world.addSystem(this.windSystem);
        this.terrainRenderer?.setWind?.(this.windSystem.wind);
        this.groundSystem = this.tileMap ? new GroundSystem(this.world, this.tileMap.ground) : null;
        if (this.groundSystem) this.world.addSystem(this.groundSystem);
        this.world.addSystem(new MovementSystem(this.world));
        this.pathfindingSystem = new PathfindingSystem(this.world, this.tileMap);
        this.pathfindingSystem.prepare(gameData.getAvailableUnits().map((unit) => ({
            movementClass: movementClassOf(unit),
            navWidth: navWidthOf(unit)
        })));
        this.world.addSystem(this.pathfindingSystem);
        this.world.addSystem(new UnitMovementSystem(this.world));
        this.selectionSystem = new SelectionSystem(
            this.world,
            inputHandler,
            camera,
            application.stage,
            application.view,
            this.commandSystem,
            { playerFaction: this.playerId, unitsLayer: application.layers?.units }
        );
        this.selectionSystem.deferEscape = true;
        this.world.addSystem(this.selectionSystem);
        this.world.addSystem(new CombatSystem(this.world, null, {
            tileMap: this.tileMap,
            rimRangeBonusTiles: gameData.rules.bolideAnomaly?.rimRangeBonusTiles ?? 1,
            combatRules: gameData.rules.combat
        }));
        this.projectileSystem = new ProjectileSystem(this.world, {
            tileSize: gameData.getTileSize(),
            friendlyFire: gameData.rules.friendlyFire,
            tileMap: this.tileMap,
            getCraters: () => this.terrainRenderer?.grid?.bolideCraters || this.tileMap?.bolideCraters || [],
            anomalyRules: gameData.rules.bolideAnomaly,
            combatRules: gameData.rules.combat
        });
        this.world.addSystem(this.projectileSystem);
        this.unitDeathSystem = new UnitDeathSystem(this.world, { unitDefs: gameData.units });
        this.world.addSystem(this.unitDeathSystem);
        this.buildingDamageSystem = new BuildingDamageSystem(this.world);
        this.world.addSystem(this.buildingDamageSystem);
        this.world.addSystem(new AISystem(this.world));
        this.emotionSystem = new EmotionSystem(this.world, {
            rules: gameData.emotions,
            tileSize: gameData.getTileSize(),
            tileMap: this.tileMap,
            matchState: this.match
        });
        this.world.addSystem(this.emotionSystem);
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
            this.world.addSystem(new BaseStockSystem(this.world, { match: this.match, tileSize: this.tileMap.tileSize, buildingDefs }));
            this.world.addSystem(this.power);
            this.pollutionSystem = new PollutionSystem(this.world, {
                match: this.match, buildingDefs, rules: rules.smog, getMap: () => this.tileMap
            });
            this.world.addSystem(this.pollutionSystem);
            this.progress = new BuildingProgressSystem(this.world, { match: this.match, tileSize: this.tileMap.tileSize, buildingDefs });
            this.world.addSystem(this.progress);
            this.repairs = new RepairSystem(this.world, { match: this.match, rules: rules.repair, tileSize: this.tileMap.tileSize });
            this.world.addSystem(this.repairs);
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
                    this.services.audio?.play("ui-blocked");
                    return message;
                }),
                onReady: (faction, id, category) => toPlayer(() => {
                    this.services.audio?.play(category === "upgrade" ? "ui-upgrade" : "ui-ready");
                    if (category === "unit") {
                        return `${gameData.units.get(id)?.name || id} is ready.`;
                    }
                    return category === "upgrade"
                        ? `${rules.upgrades[id].name}: done. ${rules.upgrades[id].text}`
                        : `${buildingDefs.get(id).name} is ready. Pick it in the build list and click the ground.`;
                })(faction)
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
                    this.services.audio?.play("ui-blocked");
                    this.showNotice(message);
                },
                onDeployed: (entityId, event) => {
                    this.sounds?.deployed(entityId);
                    this.vehicleLooks?.notifyDeployed(event);
                }
            });
            this.base.onFarmUpgraded = (farm) => this.economy.herds.stock(farm);
            if (!saved) this.economy.populate(this.mapData.resources, this.mapBiome);
            this.supply = new SupplySystem(this.world, {
                match: this.match,
                rules: gameData.rules.supply,
                upgrades: gameData.rules.upgrades,
                tileMap: this.tileMap,
                onEvent: (event) => this.onSupplyEvent(event)
            });
            this.world.addSystem(this.supply);
            this.supplyOverlay = new SupplyOverlay(application, {
                supply: this.supply, selection: this.selectionSystem, playerFaction: this.playerFaction, playerId: this.playerId
            });
        }
        // Sprites go into the Application's layers for correct z-order
        this.world.addSystem(new RenderingSystem(this.world, application));
        this.showBattle(application, camera);
        this.startSounds(camera);

        if (this.terrainRenderer && this.terrainRenderer.grid && typeof document !== "undefined") {
            const hasRadar = () => hasWorkingRadar(this.power.entities, this.playerId);
            this.contacts = new RadarContacts({
                world: this.world,
                faction: this.playerId,
                getMap: () => this.terrainRenderer.grid,
                isOn: hasRadar,
                onSpotted: () => this.services.audio?.play("ui-radar"),
                dayNight: this.dayNight,
                anomalyRules: gameData.rules.bolideAnomaly
            });
            this.minimap = new Minimap({
                grid: this.terrainRenderer.grid,
                world: this.world,
                camera,
                selectionSystem: this.selectionSystem,
                isVisible: hasRadar,
                contacts: this.contacts,
                reducedMotion: loadSettings().accessibility.reducedMotion || prefersReducedMotion()
            });
        }

        if (isSpriteTest()) spawnSpriteTest(this.entityFactory);

        if (saved) {
            this.restoreMatch(migratedSave?.migrated ? JSON.stringify(saved) : params.savedMatch);
        } else if (params.fromEditor && this.mapData?.startingPositions?.length > 0 && this.entityFactory) {
            const tileSize = this.tileMap?.tileSize || DEFAULT_TILE_SIZE;
            const squads = [
                { faction: FACTION_IDS[0], units: ["builder", "main-tank", "main-tank", "scout"] },
                { faction: FACTION_IDS[1], units: ["builder", "main-tank", "scout"] }
            ];
            for (let i = 0; i < Math.min(squads.length, this.mapData.startingPositions.length); i++) {
                const start = this.mapData.startingPositions[i];
                const squad = squads[i];
                squad.units.forEach((unitId, uIdx) => {
                    const ox = (uIdx % 2 === 0 ? -2.2 : 2.2) * tileSize;
                    const oy = (uIdx < 2 ? -1.2 : 1.8) * tileSize;
                    try {
                        this.entityFactory.createUnit(unitId, (start.x + 0.5) * tileSize + ox, (start.y + 0.5) * tileSize + oy, squad.faction);
                    } catch {
                        // Ignore optional missing unit defs
                    }
                });
            }
        } else if (!isSpriteTest() && !params.christmas && this.mapData?.startingPositions?.length > 0 && this.entityFactory) {
            this.spawnStartingUnits();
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
                commandSystem: this.commandSystem,
                selectionSystem: this.selectionSystem,
                faction: this.playerFaction,
                playerId: this.playerId,
                onNotice: (message) => this.showNotice(message),
                onFocus: () => this.focusGame()
            });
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
                startingPositions: this.mapData?.startingPositions || [],
                players: this.matchPlayers,
                humanPlayerId: this.playerId,
                humanPlayerFaction: this.playerFaction,
                seed: this.mapSeed ?? 1,
                buildOrders: gameData.buildOrders || null,
                applyStartingBonus: !saved
            });
            if (skirmishAI.activeCount > 0) this.skirmishAI = skirmishAI;
        }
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
        this.focusGame();
        this.setPerformanceMonitorVisible(this.services.debug);
    }

    /** The whole match as JSON, to go on with later through `enter({ savedMatch })`. */
    /** Shots, explosions, building stages, smoke, fire and rubble (C17). They only watch the engine. */
    showBattle(application, camera) {
        const { textureAtlasManager: textures, gameData } = this.services;
        const tileSize = gameData.getTileSize();
        const reducedMotion = loadSettings().accessibility.reducedMotion || prefersReducedMotion();
        const getWind = () => this.getWind();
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
            reducedMotion
        }));
        this.world.addSystem(new InfantryLookSystem(this.world, {
            application, textures, isOnFoot: (unitType) => gameData.getUnitInfo(unitType)?.class === "infantry"
        }));
        const wreckLooks = new WreckLookSystem(this.world, {
            application, textures, camera, getWind, reducedMotion
        });
        this.world.addSystem(wreckLooks);
        this.vehicleLooks = new VehicleLookSystem(this.world, {
            application,
            textures,
            camera,
            isOnFoot: (unitType) => gameData.getUnitInfo(unitType)?.class === "infantry",
            unitDefs: gameData.units,
            wreckLooks
        });
        this.world.addSystem(this.vehicleLooks);
        if (this.economy) this.world.addSystem(new FarmLookSystem(this.world, { application, textures, herds: this.economy.herds, tileMap: this.tileMap, biome: this.mapBiome }));
        if (this.dayNight) {
            this.nightLook = new NightLookSystem(this.world, {
                application,
                camera,
                textures,
                dayNight: this.dayNight,
                terrainRenderer: this.terrainRenderer,
                tileSize,
                reducedMotion
            });
            this.world.addSystem(this.nightLook);
        }
        this.world.addSystem(new StandingLayerSystem(this.world, {
            application, camera, tileSize,
            terrainRenderer: this.terrainRenderer,
            teamColor: (side) => colorOfSide(this.match, side, gameData),
            isSeen: (entity) => this.contacts?.shows(entity) ?? ((entity.getComponent(UnitComponent)?.playerId ?? entity.getComponent(UnitComponent)?.faction) === this.playerId)
        }));
        if (this.repairs) this.world.addSystem(new RepairLookSystem(this.world, { application, repairs: this.repairs, reducedMotion }));
        const effects = new BattleEffectsSystem(this.world, {
            application, textures, camera, tileSize, projectiles: this.projectileSystem, reducedMotion, getWind
        });
        this.world.addSystem(effects);
        this.battleEffects = effects;
        this.projectileSystem.onFire = (shot) => {
            effects.shotFired(shot);
            this.sounds?.shotFired(shot);
        };
        this.projectileSystem.onImpact = (impact) => {
            effects.shotLanded(impact);
            this.sounds?.shotLanded(impact);
        };
        if (this.unitDeathSystem) {
            this.unitDeathSystem.onUnitDeath = (death) => {
                effects.unitDied(death);
                this.vehicleLooks?.notifyUnitDeath(death);
                if (!death.isInfantry) {
                    wreckLooks.addScorch({ x: death.x, y: death.y, heavy: death.wreckClass === "heavy" });
                }
            };
        }
        this.buildingDamageSystem.onDestroy = (fall) => {
            effects.buildingFell(fall);
            this.sounds?.buildingFell(fall);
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
            isOnFoot: (unitType) => gameData.getUnitInfo(unitType)?.class === "infantry"
        });
        this.commandSystem.onOrder = (order) => this.sounds?.ordered(order);
    }

    saveMatch() {
        const { camera } = this.services;
        const grid = this.terrainRenderer?.grid;
        const { playerId, playerFaction, winCondition, superweaponsEnabled, matchPlayers } = this;
        return serializeMatch({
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
                    playerId,
                    playerFaction,
                    biome: this.mapBiome,
                    mapName: this.params?.mapName || this.mapData?.metadata?.name || this.mapBiome,
                    mapId: this.params?.mapId || null,
                    winCondition,
                    superweapons: superweaponsEnabled,
                    players: matchPlayers,
                    timeOfDay: this.match?.timeOfDay || "cycle"
                },
                features: { blossomTrees: grid?.blossomTrees || [] },
                pathfinding: this.pathfindingSystem?.toJSON?.() ?? null,
                view: {
                    x: camera.x + camera.screenWidth / camera.scale / 2,
                    y: camera.y + camera.screenHeight / camera.scale / 2
                }
            }
        });
    }

    /** Put the units, buildings, stockpiles and waiting orders of a saved match into the new world. */
    restoreMatch(json) {
        const { match, meta } = deserializeMatch(json, { world: this.world, commandSystem: this.commandSystem });
        Object.assign(this.match, match); // the systems already hold this object
        if (this.match.players) {
            for (const key of ["credits", "resources", "emissions", "surrendered", "startingUnits", "bases", "construction", "upgrades", "lineOrders", "airDropReadyAt"]) {
                if (this.match[key] && typeof this.match[key] === "object") {
                    attachUniqueFactionAliases(this.match[key], this.match.players);
                }
            }
        }
        for (const entity of [...this.world.entities]) this.entityFactory.addSprite(entity);
        if (meta?.pathfinding) this.pathfindingSystem?.restoreFromJSON?.(meta.pathfinding);
        this.economy?.restore();
        this.dayNight?.refreshNow();
    }

    /** What the renderer draws for the match's tile map, with the mines, seeps, craters and trees on it. */
    tileGridWith({ stripMines, dieselSeeps, marineOilSeeps, bolideCraters = [], blossomTrees }) {
        const grid = mapDataToTileGrid(this.tileMap);
        // A copy, because Blossom Trees add crystals to the picture
        return { ...grid, tiles: grid.tiles.slice(), stripMines, dieselSeeps, marineOilSeeps, bolideCraters, blossomTrees };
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
        for (let i = 0; i < Math.min(starts.length, playerEntries.length); i++) {
            const player = playerEntries[i];
            const faction = player?.faction || FACTION_IDS[i % FACTION_IDS.length];
            const sideId = player?.id || faction;
            const loadout = startingLoadoutForFaction(this.services.gameData?.units, faction);
            const startIdx = Number.isInteger(player?.startIndex) && player.startIndex >= 0 && player.startIndex < starts.length
                ? player.startIndex
                : i;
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
            }
        }
        return spawned;
    }

    /**
     * Double the running match's map in one direction (LM02), such as "northeast".
     * `ground` is a TileMap of the new size, or null for open ground; everything
     * stays on the ground it was on.
     */
    growMap(direction, ground = null, stripMines = [], dieselSeeps = [], marineOilSeeps = [], bolideCraters = []) {
        const old = this.terrainRenderer.grid;
        const shift = growMap(this.tileMap, direction, ground);
        this.world.shiftPosition(shift);
        this.commandSystem.shiftPosition(shift);
        this.services.camera.shiftPosition(shift);
        const moved = (list, move) => (list || []).map((item) => move(item, shift));
        const nextCraters = [...moved(old.bolideCraters, shiftBolideCrater), ...bolideCraters];
        this.tileMap.bolideCraters = nextCraters;
        this.terrainRenderer.setMap(this.tileGridWith({
            stripMines: [...moved(old.stripMines, shiftStripMineSite), ...stripMines],
            dieselSeeps: [...moved(old.dieselSeeps, shiftDieselSeep), ...dieselSeeps],
            marineOilSeeps: [...moved(old.marineOilSeeps, shiftMarineOilSeep), ...marineOilSeeps],
            bolideCraters: nextCraters,
            blossomTrees: moved(old.blossomTrees, (tree) => shift.tile(tree))
        }));
        this.contacts?.shiftPosition(shift);
        this.minimap?.setGrid(this.terrainRenderer.grid);
        if (this.economy) this.economy.grow(shift);
        this.skirmishAI?.shiftPosition(shift);
        this.skirmishAI?.setStripMines(this.terrainRenderer.grid.stripMines || []);
        if (hasSea(this.terrainRenderer.grid)) this.loadSeaArt();
        if (this.baseControls) this.baseControls.shiftPosition(shift);
        return shift;
    }

    /** Ships and docks of the sides in the match, once its map has grown to the sea. */
    loadSeaArt() {
        const { textureAtlasManager, gameData } = this.services;
        const defs = [...gameData.getAvailableUnits(), ...gameData.getAvailableBuildings()].filter((def) => needsSea(def.id, def));
        return textureAtlasManager?.loadSprites(textureAtlasManager.getMatchSpriteIds({ factions: matchFactions(this.params), climate: normalizeBiome(this.mapBiome), defs }));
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

        this.scrollInput = cameraScroll(camera, this.services.application.view);
        bind("mousemove", (event) => this.baseControls?.onMouseMove(event));

        bind("keydown", (event) => {
            if (event.key === "Escape") {
                const action = resolveEscapeAction({
                    settingsOpen: Boolean(this.settingsOverlay),
                    confirmOpen: Boolean(this.surrenderDialog) || (this.inGameMenu?.isOpen() && hasOpenDialog() && document.querySelectorAll(".ui-dialog-backdrop").length > 1),
                    menuOpen: Boolean(this.inGameMenu?.isOpen()),
                    placing: this.baseControls?.tool === "place",
                    activeTool: Boolean(this.baseControls?.tool || this.baseControls?.picked || this.selectionSystem?.isFormationDragging || this.selectionSystem?.onPointPicked),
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
                    if (this.baseControls?.tool) this.baseControls.endTool();
                    else if (this.baseControls?.picked) this.baseControls.pickLine(null);
                    else this.selectionSystem?.cancelActiveOperation();
                } else if (action === "close-big-map") {
                    this.bigMap?.close?.();
                } else if (action === "clear-selection") {
                    this.selectionSystem?.clearSelection();
                } else if (action === "open-menu") {
                    this.openInGameMenu();
                }
                return;
            }
            if (this.inGameMenu?.isOpen() || this.settingsOverlay) {
                return;
            }
            if (this.christmas) this.christmas.onKeyDown(event);
            if (this.baseControls?.onKeyDown(event)) return;
            const scroll = keyScroll(event.key, camera.getEffectiveKeySpeed());
            if (scroll) {
                this.scrollInput.key(scroll.axis, scroll.value);
                return;
            }
            if (isPauseKey(event.key, this.services.debug)) {
                this.togglePause();
                return;
            }
            if (this.services.debug && (event.key === "p" || event.key === "P")) {
                // Toggle pathfinding debug visualisation (?debug=1 only)
                this.pathfindingSystem.toggleDebugMode(this.services.application.stage);
            } else if (isUnpackKey(event)) {
                this.orderUnpack();
            } else if (isRefuelKey(event)) {
                this.orderRefuel();
            } else if (isAirDropKey(event)) {
                this.orderAirDrop();
            } else if (isHuntKey(event)) {
                this.orderHunt();
            }
        });

        bind("keyup", (event) => {
            const scroll = keyScroll(event.key);
            if (scroll) this.scrollInput.key(scroll.axis, 0);
        });

        // Bound after the selection system's handler, so its orders are already given
        bind("mousedown", (event) => {
            if (this.christmas && event.button === 2) this.christmas.onOrder(event);
            if (this.baseControls) this.baseControls.onMouseDown(event);
        });
        bind("mouseup", () => this.baseControls?.onMouseUp());

        const zoom = (event) => {
            if (event.delta === 0) return;
            camera.stepZoom(event.delta > 0 ? 1 : -1, event.clientX, event.clientY);
        };
        bind("pinchzoom", zoom);
        bind("wheelzoom", zoom);

        bind("trackpadpan", (event) => {
            camera.targetX += event.deltaX;
            camera.targetY += event.deltaY;
        });
    }

    /** Tell the selected builder, headquarters or mobile mine to unpack (or, for the headquarters, to pack up). */
    orderUnpack() {
        if (![...this.selectionSystem.selectedEntities].some(canTakeDeployOrder)) {
            this.showNotice("Select a builder or a mobile mine to unpack.");
            return;
        }
        this.selectionSystem.issueCommandToSelected("deploy");
    }

    /** Send the selected vehicles to the nearest base, supply truck or crate with fuel. */
    orderRefuel() {
        if (!this.supply) return;
        if (![...this.selectionSystem.selectedEntities].some((entity) => entity.hasComponent(FuelComponent))) {
            this.showNotice("Select a vehicle to refuel.");
            return;
        }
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
        if (quarry) this.selectionSystem.orderHunt(quarry, true);
        else this.showNotice("There are no wild animals left on this map.");
    }

    /** Let the player click where a plane drops fuel. */
    orderAirDrop() {
        if (!this.supply) return;
        const { base, waitMs } = this.supply.airDropStatus(this.playerId);
        if (!base || waitMs > 0) {
            this.showNotice(this.airDropRefusal(base ? AIR_DROP_REASONS.NOT_READY : AIR_DROP_REASONS.NO_BASE));
            return;
        }
        this.baseControls?.endTool(); // the next click is for the plane
        this.showNotice("Click where the plane should drop fuel. Right-click to cancel.");
        this.selectionSystem.pickPoint(({ x, y }) => {
            this.commandSystem.enqueue(COMMAND_TYPES.AIR_DROP, { x, y }, { tick: this.world.tick + 1 });
        });
    }

    airDropRefusal(reason) {
        const { waitMs, cost } = this.supply.airDropStatus(this.playerId);
        const price = Object.entries(cost).map(([id, amount]) => `${amount} ${id}`).join(" and ");
        return {
            [AIR_DROP_REASONS.NO_BASE]: "An air drop needs a headquarters or an airfield.",
            [AIR_DROP_REASONS.NOT_READY]: `The next plane is ready in ${Math.ceil(waitMs / 1000)} seconds.`,
            [AIR_DROP_REASONS.TOO_EXPENSIVE]: `An air drop costs ${price}.`,
            [AIR_DROP_REASONS.BAD_GROUND]: "Vehicles can't reach fuel dropped there."
        }[reason];
    }

    onSupplyEvent({ type, faction, unitType, reason }) {
        if (faction !== this.playerId) return;
        const sound = { "fuel:empty": "ui-blocked", "air_drop:refused": "ui-blocked", "air_drop:sent": "supply-plane" }[type];
        if (sound) this.services.audio?.play(sound);
        const name = this.services.gameData.getUnitInfo?.(unitType)?.name ?? "Vehicle";
        const fuel = this.supply.resourceFor(faction) === "diesel" ? "fuel" : "power";
        const message = {
            "fuel:low": `${name} is low on ${fuel}.`,
            "fuel:empty": `${name} is out of ${fuel}. Send a supply truck or an air drop.`,
            "fuel:no_supply": `No ${fuel} to be had. Build a base or send a supply truck.`,
            "air_drop:refused": reason && this.airDropRefusal(reason),
            "air_drop:sent": "Supply plane on its way.",
            "air_drop:landed": "Fuel crate has landed."
        }[type];
        if (message) this.showNotice(message);
    }

    /** A short message to the player that goes away by itself. */
    showNotice(message) {
        if (typeof document === "undefined" || !document.body) return;
        this.removeNotice();
        const notice = document.createElement("div");
        notice.id = "match-notice";
        notice.setAttribute("role", "status");
        notice.textContent = message;
        notice.style.cssText = [
            "position:fixed",
            "bottom:48px",
            "left:50%",
            "transform:translateX(-50%)",
            "padding:8px 16px",
            "background:rgba(15,23,42,0.92)",
            "border:1px solid #f59e0b",
            "border-radius:6px",
            "color:#fef3c7",
            "font-family:monospace",
            "font-size:14px",
            "z-index:901",
            "pointer-events:none"
        ].join(";");
        document.body.appendChild(notice);
        this.notice = notice;
        this.noticeTimer = setTimeout(() => this.removeNotice(), NOTICE_MS);
    }

    removeNotice() {
        clearTimeout(this.noticeTimer);
        if (this.notice) this.notice.remove();
        this.notice = null;
        this.noticeTimer = null;
    }

    /** Place player-controlled units in a block at the centre of the view. */
    spawnUnits(unitId, count, faction) {
        const { camera } = this.services;
        const centre = camera.screenToWorld(camera.screenWidth / 2, camera.screenHeight / 2);
        const spacing = 2 * this.services.gameData.getTileSize();
        const columns = Math.ceil(Math.sqrt(count));
        const rows = Math.ceil(count / columns);
        const units = [];
        for (let i = 0; i < count; i++) {
            const x = centre.x + ((i % columns) - (columns - 1) / 2) * spacing;
            const y = centre.y + (Math.floor(i / columns) - (rows - 1) / 2) * spacing;
            const unit = this.entityFactory.createPlayerUnit(unitId, x, y, faction);
            if (unit) units.push(unit);
        }
        return units;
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

    /** Save current match into IndexedDB single slot (UI10). */
    async saveToSlot() {
        const payload = this.saveMatch();
        const meta = await saveMatchSlot({
            payload,
            mapName: this.params?.mapName || this.mapData?.metadata?.name || this.mapBiome,
            biome: this.mapBiome,
            faction: this.playerFaction,
            playTimeMs: this.world?.simTimeMs ?? (Date.now() - this.startedAt),
            tick: this.world?.tick ?? 0
        });
        return meta;
    }

    closeSettingsOverlay() {
        if (!this.settingsOverlay) return;
        this.settingsOverlay.destroy();
        this.settingsOverlay = null;
        this.inGameMenu?.setVisible(true);
    }

    openInGameMenu() {
        if (typeof document === "undefined" || !document.body || this.ending) return;
        if (this.inGameMenu?.isOpen()) return;
        if (this.isSinglePlayerMatch() && this.match && !this.match.paused) {
            setMatchPaused(this.match, true);
            this.updatePauseUi();
        }
        this.scrollInput?.key("x", 0);
        this.scrollInput?.key("y", 0);
        if (!this.inGameMenu) {
            this.inGameMenu = new InGameMenu({
                online: !this.isSinglePlayerMatch(),
                christmas: Boolean(this.christmas),
                hasSave: false,
                onResume: () => this.closeInGameMenu(),
                onSave: () => this.saveToSlot(),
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
                onSettings: () => {
                    if (this.settingsOverlay) return;
                    this.inGameMenu?.setVisible(false);
                    this.settingsOverlay = new SettingsScreen({
                        onChange: (settings) => this.services.audio?.applySettings(settings),
                        onClose: () => this.closeSettingsOverlay()
                    });
                    this.settingsOverlay.show();
                },
                onRestart: () => {
                    this.closeInGameMenu(false);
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
                }
            });
        }
        this.inGameMenu.open();
        getLatestSaveMeta().then((meta) => {
            this.inGameMenu?.setHasSave(Boolean(meta));
        }).catch(() => {});
    }

    closeInGameMenu(resumeMatch = true) {
        if (this.settingsOverlay) this.closeSettingsOverlay();
        this.inGameMenu?.close(false);
        if (resumeMatch && this.isSinglePlayerMatch() && this.match?.paused) {
            setMatchPaused(this.match, false);
            this.updatePauseUi();
        }
        this.focusGame();
    }

    /** Evaluate win/lose conditions and end the match once only one team (or none) survives. */
    checkMatchOutcome() {
        if (!this.world || this.ending || this.christmas || isSpriteTest()) return null;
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
            unitDefs: this.services.gameData?.units
        });
        for (const side of verdict.defeatedSides) {
            if (!this.eliminatedSides.has(side)) {
                this.eliminatedSides.add(side);
                if (!verdict.over && side !== this.playerId) {
                    const p = resolvePlayer(this.match, side);
                    const name = this.services.gameData?.factions?.get?.(p?.faction || side)?.name || side;
                    this.showNotice(`${name} defeated.`);
                }
            }
        }
        if (verdict.over) {
            this.endMatch(verdict.outcome, {
                winner: verdict.winner,
                winningSides: verdict.winningSides,
                reason: verdict.reason,
                winCondition: verdict.winCondition
            });
        }
        return verdict;
    }

    endMatch(outcome, details = {}) {
        if (this.ending) return;
        this.ending = true;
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
        const payload = {
            outcome,
            durationMs,
            seed,
            mapName,
            playerId: this.playerId,
            playerFaction: this.playerFaction,
            stats,
            battlefieldSnapshot,
            ...summary,
            ...details
        };
        this.result = payload;
        if (typeof this.manager?.change === "function") {
            this.manager.change(SCENES.RESULTS, payload).catch((error) => {
                log.error("Failed to show results:", error);
            });
        }
    }

    update(deltaTime) {
        const { camera, performanceMonitor } = this.services;
        camera.update(deltaTime);
        const steps = takeWorldSteps(this.match);
        // A step can end the match, which tears the world down
        for (let i = 0; i < steps && this.world && !this.ending; i++) {
            if (this.skirmishAI) {
                this.skirmishAI.update(1 / 15, { tick: this.world.tick });
            }
            if (this.commandSystem) {
                const results = this.commandSystem.processTick(this.world.tick + 1, {
                    world: this.world,
                    match: this.match,
                    buildingDefs: this.services.gameData?.buildings,
                    pathfindingSystem: this.pathfindingSystem,
                    supplySystem: this.supply,
                    sellBuilding: this.progress && ((entity) => this.progress.sell(entity)),
                    onEvent: (event) => this.base?.handleCommand(event)
                });
                for (const res of results) {
                    if (!res.ok && res.playerId === this.playerId && res.reason === "insufficient_resources") {
                        if (res.type === COMMAND_TYPES.TRADE_RESOURCES) {
                            this.showNotice(`Need ${res.details.required} ${res.details.giveType} to trade (${res.details.ratio}:1).`);
                        } else if (res.type === COMMAND_TYPES.CONVERT_ENERGY) {
                            this.showNotice(res.details.mode === "dirty"
                                ? "Need 2 diesel to burn for dirty energy."
                                : "Need 1 copper and 1 Cherenkovite for clean energy.");
                        }
                    }
                }
            }
            this.world.update(deltaTime);
            if (this.christmas) this.christmas.update(deltaTime);
            this.checkMatchOutcome();
        }
        if (!this.world) return;
        this.updateResourceHud();
        if (this.baseControls) this.baseControls.update();
        if (!this.match.paused) this.contacts?.update(deltaTime);
        this.sounds?.update(Boolean(this.match.paused));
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
    }

    render(interpolation) {
        if (this.contextLost || this.services.application?.isContextLost?.()) return;
        if (this.terrainRenderer) {
            if (this.windSystem) this.terrainRenderer.setWind(this.getWind());
            const waterAlpha = stepInterpolation(this.match, interpolation);
            const waterTimeSec = (this.world.simTimeMs + waterAlpha * (1000 / 15)) / 1000;
            this.terrainRenderer.setWaterTime(waterTimeSec);
            const { camera } = this.services;
            this.terrainRenderer.updateViewport({
                x: camera.x,
                y: camera.y,
                width: camera.screenWidth / camera.scale,
                height: camera.screenHeight / camera.scale
            });
        }
        if (this.minimap) this.minimap.update();
        this.world.render(stepInterpolation(this.match, interpolation));
        this.supplyOverlay?.render(stepInterpolation(this.match, interpolation));
        this.baseControls?.render(stepInterpolation(this.match, interpolation));
        if (this.christmas) this.christmas.render();
    }

    resize() {
        if (this.minimap) this.minimap.resize();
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

        const bar = document.createElement("div");
        bar.id = "resource-hud";
        bar.style.cssText = [
            "position:fixed",
            "top:8px",
            "left:50%",
            "transform:translateX(-50%)",
            "display:flex",
            "flex-wrap:wrap",
            "justify-content:center",
            "align-items:center",
            "gap:8px 12px",
            "max-width:96vw",
            "padding:6px 12px",
            "background:rgba(15,23,42,0.9)",
            "border:1px solid rgba(148,163,184,0.45)",
            "border-radius:8px",
            "color:#f8fafc",
            "font-family:monospace",
            "font-size:12px",
            "z-index:900",
            "user-select:none",
            "backdrop-filter:blur(4px)"
        ].join(";");

        const resourceDefs = this.services.gameData?.rules?.resources || {};
        this.resourceHudValues = {};
        this.resourceHudLocal = {};
        if (this.base) {
            const legend = document.createElement("span");
            legend.id = "stock-legend";
            legend.title = "Local is the base in the middle of the screen, global is all your bases together. Energy is shared by all bases.";
            const local = document.createElement("span");
            local.style.color = "#fde68a";
            local.textContent = "Local";
            const all = document.createElement("strong");
            all.textContent = "Global";
            legend.append(local, " | ", all);
            bar.appendChild(legend);
        }
        for (const id of RESOURCE_IDS) {
            const def = resourceDefs[id] || { name: id, color: "#94a3b8" };
            const item = document.createElement("span");
            item.style.cssText = "display:inline-flex;align-items:center;gap:4px;";

            const swatch = document.createElement("span");
            swatch.style.cssText = `width:9px;height:9px;border-radius:2px;background:${def.color};display:inline-block;border:1px solid rgba(255,255,255,0.35);`;

            const label = document.createElement("span");
            const shortName = def.name.replace("Rolled ", "").replace("Crude ", "").replace(" & Tubes", "").replace("Resonance ", "");
            label.textContent = `${shortName}:`;
            label.style.opacity = "0.85";

            const val = document.createElement("strong");
            val.dataset.resourceValue = id;
            val.textContent = "0";
            this.resourceHudValues[id] = val;

            // Local, the base in view, before global
            let local = null;
            if (this.base && STORED_IDS.includes(id)) {
                local = document.createElement("span");
                local.dataset.localValue = id;
                local.style.color = "#fde68a";
                this.resourceHudLocal[id] = local;
            }

            item.appendChild(swatch);
            item.appendChild(label);
            if (local) item.append(local, " | ");
            item.appendChild(val);
            bar.appendChild(item);
        }

        const smogBadge = document.createElement("span");
        smogBadge.id = "smog-badge";
        smogBadge.style.cssText = "padding:2px 7px;border-radius:4px;font-weight:bold;border:1px solid rgba(255,255,255,0.25);background:rgba(34,197,94,0.22);color:#86efac;";
        smogBadge.textContent = "Smog: 0/100 (Clean Skies)";
        this.smogHudBadge = smogBadge;
        bar.appendChild(smogBadge);

        const clockBadge = document.createElement("span");
        clockBadge.id = "day-night-clock";
        clockBadge.setAttribute("aria-label", "Match time and next light change");
        clockBadge.style.cssText = "padding:2px 7px;border-radius:4px;font-weight:bold;font-variant-numeric:tabular-nums;border:1px solid rgba(255,255,255,0.28);background:rgba(234,179,8,0.2);color:#fef08a;";
        clockBadge.textContent = "05:00 Day · Dusk in 14:00";
        this.clockHudBadge = clockBadge;
        bar.appendChild(clockBadge);

        const windBadge = document.createElement("span");
        windBadge.id = "wind-hud";
        windBadge.setAttribute("aria-label", "Wind direction, strength, and next turn");
        windBadge.style.cssText = "display:inline-flex;align-items:center;gap:5px;padding:2px 7px;border-radius:4px;font-weight:bold;font-variant-numeric:tabular-nums;border:1px solid rgba(255,255,255,0.28);background:rgba(148,163,184,0.2);color:#e2e8f0;";
        const svgNS = "http://www.w3.org/2000/svg";
        const windSvg = document.createElementNS(svgNS, "svg");
        windSvg.setAttribute("width", "18");
        windSvg.setAttribute("height", "18");
        windSvg.setAttribute("viewBox", "0 0 18 18");
        windSvg.style.cssText = "flex:none;display:block;";
        const nextGroup = document.createElementNS(svgNS, "g");
        nextGroup.setAttribute("data-role", "wind-next");
        nextGroup.style.display = "none";
        const nextPath = document.createElementNS(svgNS, "path");
        nextPath.setAttribute("d", "M3 9 H14 M10 5 L14.5 9 L10 13");
        nextPath.setAttribute("fill", "none");
        nextPath.setAttribute("stroke", "#fbbf24");
        nextPath.setAttribute("stroke-width", "1.6");
        nextPath.setAttribute("stroke-dasharray", "2 1.5");
        nextPath.setAttribute("stroke-linecap", "round");
        nextPath.setAttribute("stroke-linejoin", "round");
        nextGroup.appendChild(nextPath);
        const nowGroup = document.createElementNS(svgNS, "g");
        nowGroup.setAttribute("data-role", "wind-now");
        const nowPath = document.createElementNS(svgNS, "path");
        nowPath.setAttribute("d", "M3 9 H14 M10 5 L14.5 9 L10 13");
        nowPath.setAttribute("fill", "none");
        nowPath.setAttribute("stroke", "currentColor");
        nowPath.setAttribute("stroke-width", "2.1");
        nowPath.setAttribute("stroke-linecap", "round");
        nowPath.setAttribute("stroke-linejoin", "round");
        nowGroup.appendChild(nowPath);
        windSvg.appendChild(nextGroup);
        windSvg.appendChild(nowGroup);
        const windText = document.createElement("span");
        windText.setAttribute("data-role", "wind-text");
        windText.textContent = "E Breeze";
        windBadge.appendChild(windSvg);
        windBadge.appendChild(windText);
        this.windHudBadge = windBadge;
        bar.appendChild(windBadge);

        const sep = document.createElement("span");
        sep.style.cssText = "width:1px;height:14px;background:rgba(148,163,184,0.35);";
        bar.appendChild(sep);

        const giveSelect = document.createElement("select");
        giveSelect.setAttribute("aria-label", "Commodity to give");
        const receiveSelect = document.createElement("select");
        receiveSelect.setAttribute("aria-label", "Commodity to receive");
        const selectStyle = "background:#1e293b;color:#f8fafc;border:1px solid #475569;border-radius:4px;font-family:monospace;font-size:11px;padding:1px 4px;";
        giveSelect.style.cssText = selectStyle;
        receiveSelect.style.cssText = selectStyle;
        for (const id of COMMODITY_IDS) {
            const name = (resourceDefs[id]?.name || id).replace("Rolled ", "").replace("Crude ", "").replace(" & Tubes", "").replace("Resonance ", "");
            const optA = document.createElement("option");
            optA.value = id;
            optA.textContent = name;
            giveSelect.appendChild(optA);

            const optB = document.createElement("option");
            optB.value = id;
            optB.textContent = name;
            receiveSelect.appendChild(optB);
        }
        receiveSelect.value = COMMODITY_IDS[1];

        const btnStyle = "background:#334155;color:#f8fafc;border:1px solid #64748b;border-radius:4px;font-family:monospace;font-size:11px;padding:2px 7px;cursor:pointer;";

        const tradeBtn = document.createElement("button");
        tradeBtn.id = "trade-btn";
        tradeBtn.type = "button";
        tradeBtn.textContent = `Trade ${DEFAULT_TRADE_RATIO}:1`;
        tradeBtn.style.cssText = btnStyle;
        tradeBtn.addEventListener("click", () => {
            if (!this.match || !this.commandSystem) return;
            if (giveSelect.value === receiveSelect.value) {
                this.showNotice("Pick two different commodities to trade.");
                return;
            }
            const baseId = this.baseControls?.tradingBase()?.id;
            this.commandSystem.enqueue(COMMAND_TYPES.TRADE_RESOURCES, {
                giveType: giveSelect.value,
                receiveType: receiveSelect.value,
                ...(baseId ? { baseId } : {})
            }, { tick: this.world.tick + 1 });
        });
        this.tradeButton = tradeBtn;

        const dirtyBtn = document.createElement("button");
        dirtyBtn.id = "convert-dirty-btn";
        dirtyBtn.type = "button";
        dirtyBtn.textContent = "Diesel→Dirty⚡";
        dirtyBtn.style.cssText = btnStyle;
        dirtyBtn.addEventListener("click", () => {
            if (!this.match || !this.commandSystem) return;
            const baseId = this.baseControls?.tradingBase()?.id;
            this.commandSystem.enqueue(COMMAND_TYPES.CONVERT_ENERGY, {
                mode: "dirty",
                ...(baseId ? { baseId } : {})
            }, { tick: this.world.tick + 1 });
        });

        const cleanBtn = document.createElement("button");
        cleanBtn.id = "convert-clean-btn";
        cleanBtn.type = "button";
        cleanBtn.textContent = "Cherenkovite→Clean⚡";
        cleanBtn.style.cssText = btnStyle;
        cleanBtn.addEventListener("click", () => {
            if (!this.match || !this.commandSystem) return;
            const baseId = this.baseControls?.tradingBase()?.id;
            this.commandSystem.enqueue(COMMAND_TYPES.CONVERT_ENERGY, {
                mode: "clean",
                ...(baseId ? { baseId } : {})
            }, { tick: this.world.tick + 1 });
        });

        const arrow = document.createElement("span");
        arrow.textContent = "→";
        arrow.style.opacity = "0.7";

        const pauseBtn = document.createElement("button");
        pauseBtn.id = "pause-toggle-btn";
        pauseBtn.type = "button";
        pauseBtn.textContent = "Pause";
        pauseBtn.style.cssText = btnStyle;
        pauseBtn.addEventListener("click", () => {
            this.togglePause();
        });
        this.pauseButton = pauseBtn;

        bar.appendChild(giveSelect);
        bar.appendChild(arrow);
        bar.appendChild(receiveSelect);
        bar.appendChild(tradeBtn);
        bar.appendChild(dirtyBtn);
        bar.appendChild(cleanBtn);
        if (this.economy) {
            const unpackBtn = document.createElement("button");
            unpackBtn.id = "unpack-btn";
            unpackBtn.type = "button";
            unpackBtn.textContent = "Unpack (U)";
            unpackBtn.style.cssText = btnStyle;
            unpackBtn.addEventListener("click", () => this.orderUnpack());
            bar.appendChild(unpackBtn);

            const refuelBtn = document.createElement("button");
            refuelBtn.id = "refuel-btn";
            refuelBtn.type = "button";
            refuelBtn.textContent = "Refuel (F)";
            refuelBtn.title = "Send the selected vehicles to the nearest fuel";
            refuelBtn.style.cssText = btnStyle;
            refuelBtn.addEventListener("click", () => this.orderRefuel());
            bar.appendChild(refuelBtn);

            const huntBtn = document.createElement("button");
            huntBtn.id = "hunt-btn";
            huntBtn.type = "button";
            huntBtn.textContent = "Hunt (H)";
            huntBtn.title = "Send the selected units with guns to the nearest wild herd. What they shoot is food.";
            huntBtn.style.cssText = btnStyle;
            huntBtn.addEventListener("click", () => this.orderHunt());
            bar.appendChild(huntBtn);

            this.airDropButton = document.createElement("button");
            this.airDropButton.id = "air-drop-btn";
            this.airDropButton.type = "button";
            this.airDropButton.title = "A plane drops fuel where you click";
            this.airDropButton.style.cssText = `${btnStyle}min-width:112px;`;
            this.airDropButton.addEventListener("click", () => this.orderAirDrop());
            bar.appendChild(this.airDropButton);
        }
        bar.appendChild(pauseBtn);
        if (this.services.reportProblem) {
            const reportBtn = document.createElement("button");
            reportBtn.id = "report-problem-btn";
            reportBtn.type = "button";
            reportBtn.textContent = "Report a problem";
            reportBtn.style.cssText = btnStyle;
            reportBtn.addEventListener("click", () => this.services.reportProblem());
            bar.appendChild(reportBtn);
        }
        const menuBtn = document.createElement("button");
        menuBtn.id = "menu-btn";
        menuBtn.type = "button";
        menuBtn.textContent = "Menu";
        menuBtn.title = "Open match menu (Esc)";
        menuBtn.style.cssText = btnStyle;
        menuBtn.addEventListener("click", () => this.openInGameMenu());
        this.menuButton = menuBtn;
        bar.appendChild(menuBtn);

        if (this.params?.fromEditor) {
            const editorBtn = document.createElement("button");
            editorBtn.id = "back-to-editor-btn";
            editorBtn.type = "button";
            editorBtn.textContent = "Back to Editor";
            editorBtn.style.cssText = `${btnStyle}background:#1e3a5f;border-color:#38bdf8;color:#e0f2fe;`;
            editorBtn.addEventListener("click", () => {
                this.manager.change(SCENES.EDITOR).catch((err) => log.error("Return to editor failed:", err));
            });
            bar.appendChild(editorBtn);
        }

        const banner = document.createElement("div");
        banner.id = "pause-banner";
        banner.textContent = "PAUSED";
        banner.style.cssText = [
            "position:fixed",
            "top:116px",
            "left:50%",
            "transform:translateX(-50%)",
            "padding:6px 18px",
            "background:rgba(15,23,42,0.92)",
            "border:2px solid #f59e0b",
            "border-radius:6px",
            "color:#fef3c7",
            "font-family:\"Arial Black\",Gadget,sans-serif",
            "font-size:18px",
            "letter-spacing:2px",
            "z-index:901",
            "pointer-events:none",
            "display:none"
        ].join(";");
        document.body.appendChild(banner);
        this.pauseBanner = banner;

        // Game keys are read from the canvas, so using the bar must not keep the focus
        bar.addEventListener("mousedown", (event) => {
            if (event.target.tagName === "BUTTON") event.preventDefault();
        });
        for (const select of [giveSelect, receiveSelect]) {
            select.addEventListener("change", () => this.focusGame());
        }

        document.body.appendChild(bar);
        this.resourceHud = bar;
        this.updateResourceHud();
        this.updatePauseUi();
    }

    updateResourceHud() {
        if (!this.resourceHud || !this.match) return;
        const pool = getFactionResources(this.match, this.playerId);
        for (const id of RESOURCE_IDS) {
            const el = this.resourceHudValues[id];
            if (el) el.textContent = String(Math.floor((pool[id] ?? 0) + ROUNDING));
        }
        const base = this.baseControls?.localBase();
        for (const [id, el] of Object.entries(this.resourceHudLocal)) {
            el.textContent = base ? String(Math.floor(base.goods[id] + ROUNDING)) : "none";
        }
        if (this.tradeButton) {
            const ratio = getFactionTradeRatio(this.world, this.playerId, {
                buildingDefs: this.services.gameData?.buildings
            });
            const text = `Trade ${ratio}:1`;
            if (this.tradeButton.textContent !== text) this.tradeButton.textContent = text;
        }
        if (this.airDropButton) {
            const { base, waitMs } = this.supply.airDropStatus(this.playerId);
            const wait = Math.ceil(waitMs / 1000);
            const text = wait > 0 ? `Air drop ${Math.floor(wait / 60)}:${String(wait % 60).padStart(2, "0")}` : "Air drop (G)";
            if (this.airDropButton.textContent !== text) this.airDropButton.textContent = text;
            this.airDropButton.style.opacity = base && wait === 0 ? "1" : "0.55";
        }
        if (this.smogHudBadge) {
            const tier = getMatchSmogTier(this.match);
            const p = Math.round(this.match.pollution || 0);
            this.smogHudBadge.textContent = `Smog: ${p}/100 (${tier.label})`;
            const colors = {
                "clean-skies": ["rgba(34,197,94,0.22)", "#86efac"],
                "industrial-haze": ["rgba(234,179,8,0.24)", "#fde047"],
                "acid-smog": ["rgba(249,115,22,0.26)", "#fdba74"],
                "blackout-crisis": ["rgba(239,68,68,0.3)", "#fca5a5"]
            };
            const [bg, fg] = colors[tier.id] || colors["clean-skies"];
            this.smogHudBadge.style.background = bg;
            this.smogHudBadge.style.color = fg;
        }
        if (this.clockHudBadge && this.dayNight) {
            const clock = this.dayNight.getClock();
            if (this.clockHudBadge.textContent !== clock.hudText) {
                this.clockHudBadge.textContent = clock.hudText;
            }
            const phaseColors = {
                day: ["rgba(234,179,8,0.22)", "#fef08a"],
                dusk: ["rgba(192,132,252,0.24)", "#e9d5ff"],
                dawn: ["rgba(251,146,60,0.24)", "#fed7aa"],
                night: ["rgba(56,189,248,0.22)", "#bae6fd"]
            };
            const [bg, fg] = phaseColors[clock.phase] || phaseColors.day;
            this.clockHudBadge.style.background = bg;
            this.clockHudBadge.style.color = fg;
        }
        if (this.windHudBadge && this.windSystem) {
            const wind = this.getWind();
            const nowGroup = this.windHudBadge.querySelector("[data-role='wind-now']");
            const nextGroup = this.windHudBadge.querySelector("[data-role='wind-next']");
            const textEl = this.windHudBadge.querySelector("[data-role='wind-text']");
            if (nowGroup) {
                nowGroup.setAttribute("transform", `rotate(${wind.angleDeg}, 9, 9)`);
                nowGroup.setAttribute("opacity", wind.strengthIndex === 0 ? "0.45" : "1");
            }
            if (nextGroup) {
                nextGroup.style.display = wind.noticeActive ? "inline" : "none";
                if (wind.noticeActive) {
                    nextGroup.setAttribute("transform", `rotate(${wind.next.angleDeg}, 9, 9)`);
                }
            }
            const nextText = wind.noticeActive
                ? `${wind.direction} ${wind.strengthLabel} → ${wind.next.direction} ${wind.next.strengthLabel} (${formatCountdown(wind.secondsUntilChange)})`
                : wind.hudText;
            if (textEl && textEl.textContent !== nextText) {
                textEl.textContent = nextText;
            }
            const windColors = {
                calm: ["rgba(148,163,184,0.18)", "#cbd5e1"],
                breeze: ["rgba(45,212,191,0.20)", "#99f6e4"],
                strong: ["rgba(245,158,11,0.24)", "#fde68a"]
            };
            const [bg, fg] = windColors[wind.strength] || windColors.breeze;
            this.windHudBadge.style.background = bg;
            this.windHudBadge.style.color = fg;
            this.windHudBadge.style.borderColor = wind.noticeActive ? "rgba(251,191,36,0.75)" : "rgba(255,255,255,0.28)";
        }
    }

    /** Toggle match pause/resume and update the pause UI indicators. */
    togglePause() {
        if (!this.match) return false;
        this.autoPausedForContextLoss = false;
        const paused = toggleMatchPause(this.match);
        this.updatePauseUi();
        return paused;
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

    handleContextLost() {
        if (!this.world || this.contextLost) return;
        this.contextLost = true;
        if (this.isSinglePlayerMatch() && this.match && !this.match.paused) {
            setMatchPaused(this.match, true);
            this.autoPausedForContextLoss = true;
            this.updatePauseUi();
        }
        this.sounds?.update(true);
    }

    async handleContextRestored() {
        if (!this.world) return;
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
        if (this.autoPausedForContextLoss) {
            this.autoPausedForContextLoss = false;
            if (this.match) setMatchPaused(this.match, false);
        }
        this.updateResourceHud();
        this.updatePauseUi();
        this.sounds?.update(Boolean(this.match?.paused));
    }

    updatePauseUi() {
        const paused = Boolean(this.match?.paused);
        if (this.pauseButton) {
            this.pauseButton.textContent = paused ? "Resume" : "Pause";
            this.pauseButton.style.background = paused ? "#b45309" : "#334155";
            this.pauseButton.style.borderColor = paused ? "#f59e0b" : "#64748b";
        }
        if (this.pauseBanner) {
            if (paused && this.resourceHud && typeof this.resourceHud.getBoundingClientRect === "function") {
                const bottom = Math.ceil(this.resourceHud.getBoundingClientRect().bottom);
                if (bottom > 0) this.pauseBanner.style.top = `${bottom + 12}px`;
            }
            this.pauseBanner.style.display = paused ? "block" : "none";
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
        if (this.resourceHud && this.resourceHud.parentNode) {
            this.resourceHud.parentNode.removeChild(this.resourceHud);
        }
        if (this.pauseBanner && this.pauseBanner.parentNode) {
            this.pauseBanner.parentNode.removeChild(this.pauseBanner);
        }
        this.resourceHud = null;
        this.resourceHudValues = {};
        this.smogHudBadge = null;
        this.clockHudBadge = null;
        this.windHudBadge = null;
        this.pauseButton = null;
        this.menuButton = null;
        this.surrenderButton = null;
        this.airDropButton = null;
        this.tradeButton = null;
        this.pauseBanner = null;
    }

    setPerformanceMonitorVisible(visible) {
        const el = typeof document !== "undefined" ? document.getElementById("performance-monitor") : null;
        if (el) el.classList.toggle("hidden", !visible);
    }

    exit() {
        const { inputHandler, camera } = this.services;

        this.cleanupContextListeners?.();
        this.cleanupContextListeners = null;
        this.contextLost = false;
        this.autoPausedForContextLoss = false;

        this.scrollInput?.destroy();
        this.scrollInput = null;
        for (const [event, handler] of this.inputBindings) {
            inputHandler.off(event, handler);
        }
        this.inputBindings = [];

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

        if (this.baseControls) this.baseControls.destroy();
        this.baseControls = null;
        this.sounds = null;
        this.services.audio?.leaveMatch();

        // Destroys every system (SelectionSystem removes its input handlers
        // and graphics, RenderingSystem removes sprites) and every entity
        if (this.world) this.world.destroy();
        this.economy = null;
        this.supply = null;
        this.supplyOverlay?.destroy();
        this.supplyOverlay = null;
        this.base = null;
        this.power = null;
        this.progress = null;
        this.repairs = null;
        this.battleEffects = null;
        this.unitDeathSystem = null;
        this.dayNight = null;
        this.nightLook = null;
        this.windSystem = null;
        this.groundDebug?.destroy();
        this.groundDebug = null;
        this.groundSystem = null;
        this.transport = null;
        this.pollutionSystem = null;
        this.emotionSystem = null;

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

        this.removeResourceHud();
        this.removeNotice();

        // The menus are drawn on the same stage, so a moved camera would shift them
        camera.reset();
        this.setPerformanceMonitorVisible(false);
    }
}
