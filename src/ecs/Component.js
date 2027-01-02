import { log } from "../utils/logger.js";
import { toFixed, fromFixed, isqrt } from "../core/fixedPoint.js";
import { LAYERS, canTarget } from "./combat/weapons.js";
import { NO_ARMOUR } from "./combat/damage.js";
import { placesToDraw, shiftShownPlace } from "./shownPlaces.js";

/**
 * Base Component class
 * Components are pure data containers that represent different aspects of entities
 */
export class Component {
    constructor() {
        this.entity = null;
        this.destroyed = false;
        this.creationTime = 0;
    }

    /** Current deterministic simulation clock in milliseconds (E01). */
    simNow() {
        return this.entity?.world ? this.entity.world.simTimeMs : 0;
    }
    
    /** The map grew: a component that stores positions moves them here (see MapShift). */
    shiftPosition() {}

    /**
     * Called when component is destroyed
     */
    destroy() {
        if (this.destroyed) {
            log.warn(`Component ${this.constructor.name} already destroyed`);
            return;
        }
        this.destroyed = true;
        this.entity = null;
    }
    
    /**
     * Check if component is valid and attached to a living entity
     */
    isValid() {
        return !this.destroyed && this.entity && this.entity.isValid();
    }
}

/**
 * Transform Component - Position, rotation, scale
 */
const HALF_TURN = toFixed(Math.PI);

export class TransformComponent extends Component {
    constructor(x = 0, y = 0, rotation = 0, scaleX = 1, scaleY = 1) {
        super();
        // Integer fixed-point positions/rotations for deterministic simulation (E01)
        this.fx = toFixed(x);
        this.fy = toFixed(y);
        this.fRotation = toFixed(rotation);
        this.prevFx = this.fx;
        this.prevFy = this.fy;
        this.prevFRotation = this.fRotation;
        this.scaleX = scaleX;
        this.scaleY = scaleY;
    }

    get x() {
        return fromFixed(this.fx);
    }

    set x(value) {
        this.fx = toFixed(value);
    }

    get y() {
        return fromFixed(this.fy);
    }

    set y(value) {
        this.fy = toFixed(value);
    }

    get rotation() {
        return fromFixed(this.fRotation);
    }

    set rotation(value) {
        this.fRotation = toFixed(value);
    }

    get prevX() {
        return fromFixed(this.prevFx);
    }

    set prevX(value) {
        this.prevFx = toFixed(value);
    }

    get prevY() {
        return fromFixed(this.prevFy);
    }

    set prevY(value) {
        this.prevFy = toFixed(value);
    }

    get prevRotation() {
        return fromFixed(this.prevFRotation);
    }

    set prevRotation(value) {
        this.prevFRotation = toFixed(value);
    }
    
    /**
     * Store previous position for interpolation
     */
    storePrevious() {
        this.prevFx = this.fx;
        this.prevFy = this.fy;
        this.prevFRotation = this.fRotation;
    }
    
    shiftPosition(shift) {
        const fx = toFixed(shift.x);
        const fy = toFixed(shift.y);
        this.fx += fx;
        this.prevFx += fx;
        this.fy += fy;
        this.prevFy += fy;
        shiftShownPlace(this, fx, fy);
    }

    /**
     * Get interpolated position
     */
    getInterpolated(alpha) {
        const place = placesToDraw(this);
        // The short way round, also from just under half a turn to just over it
        let turn = place.fRotation - place.prevFRotation;
        if (turn > HALF_TURN) turn -= 2 * HALF_TURN;
        else if (turn < -HALF_TURN) turn += 2 * HALF_TURN;
        return {
            x: fromFixed(place.prevFx + (place.fx - place.prevFx) * alpha),
            y: fromFixed(place.prevFy + (place.fy - place.prevFy) * alpha),
            rotation: fromFixed(place.prevFRotation + turn * alpha)
        };
    }
}

/**
 * Velocity Component - Movement speed and direction
 */
export class VelocityComponent extends Component {
    constructor(vx = 0, vy = 0, maxSpeed = 100) {
        super();
        this.fvx = toFixed(vx);
        this.fvy = toFixed(vy);
        this.fMaxSpeed = toFixed(maxSpeed);
        this.friction = 0.95;
    }

    get vx() {
        return fromFixed(this.fvx);
    }

    set vx(value) {
        this.fvx = toFixed(value);
    }

    get vy() {
        return fromFixed(this.fvy);
    }

    set vy(value) {
        this.fvy = toFixed(value);
    }

    get maxSpeed() {
        return fromFixed(this.fMaxSpeed);
    }

    set maxSpeed(value) {
        this.fMaxSpeed = toFixed(value);
    }
    
    /**
     * Get current speed magnitude
     */
    getSpeed() {
        return fromFixed(isqrt(this.fvx * this.fvx + this.fvy * this.fvy));
    }
    
    /**
     * Normalize velocity to max speed
     */
    clampToMaxSpeed() {
        const speedFp = isqrt(this.fvx * this.fvx + this.fvy * this.fvy);
        if (speedFp > this.fMaxSpeed && speedFp > 0) {
            this.fvx = Math.trunc((this.fvx * this.fMaxSpeed) / speedFp);
            this.fvy = Math.trunc((this.fvy * this.fMaxSpeed) / speedFp);
        }
    }
}

/**
 * Sprite Component - Visual representation
 */
export class SpriteComponent extends Component {
    constructor(texture, anchor = { x: 0.5, y: 0.5 }, layer = "units") {
        super();
        this.texture = texture;
        this.anchor = anchor;

        // Sprites need to know which rendering layer they belong to so they can
        // be inserted into the appropriate PIXI container. Without this the
        // RenderingSystem added everything directly to the stage, causing UI,
        // units and buildings to render in the wrong order. Default to the
        // "units" layer to maintain existing behaviour.
        this.layer = layer;

        this.sprite = null;
        this.visible = true;
        this.alpha = 1.0;
        this.tint = 0xffffff;
        this.baseTint = 0xffffff; // in full daylight, before NightLookSystem darkens it
    }
    
    destroy() {
        if (this.destroyed) return;
        
        if (this.sprite) {
            try {
                // Properly cleanup PIXI sprite
                if (this.sprite.parent) {
                    this.sprite.parent.removeChild(this.sprite);
                }
                
                // Destroy sprite and release texture references
                if (this.sprite.destroy) {
                    this.sprite.destroy({
                        children: true,
                        texture: false // Don't destroy shared textures
                    });
                }
            } catch (error) {
                log.error("Error destroying sprite:", error);
            }
            
            this.sprite = null;
        }
        
        // Clear texture reference
        this.texture = null;
        
        super.destroy();
    }
}

/**
 * Health Component - Hit points and damage
 */
export class HealthComponent extends Component {
    /** @param {string} armorType - armour id from armour.json */
    constructor(maxHealth = 100, armorType = NO_ARMOUR) {
        super();
        this.maxHealth = maxHealth;
        this.currentHealth = maxHealth;
        this.isDead = false;
        this.killedBy = null; // the side whose shot it was
        this.armor = 0;
        this.armorType = armorType;
        this.crystalSickHp = 0; // AB20: max HP blocked from ordinary healing until cured
        this.crystalSickCarryMilli = 0; // AB20: fractional cure accumulator
    }
    
    /** Effective max HP after subtracting active Cherenkovite sickness (AB20). */
    getEffectiveMaxHealth() {
        const sick = Math.max(0, Number(this.crystalSickHp) || 0);
        return Math.max(1, this.maxHealth - sick);
    }

    /** Record crystal sickness ceiling damage (cannot exceed maxFraction of maxHealth or drop below 1 effective HP). */
    addCrystalSickness(amount, maxFraction = 0.6) {
        if (this.isDead) return 0;
        const add = Math.max(0, Number(amount) || 0);
        if (add <= 0) return 0;
        const clampedFrac = Math.min(0.95, Math.max(0, maxFraction));
        const maxSick = Math.max(0, Math.min(this.maxHealth - 1, Math.floor(this.maxHealth * clampedFrac)));
        const prev = Math.max(0, Number(this.crystalSickHp) || 0);
        this.crystalSickHp = Math.min(maxSick, prev + add);
        const cap = this.getEffectiveMaxHealth();
        if (this.currentHealth > cap) this.currentHealth = cap;
        return this.crystalSickHp - prev;
    }

    /** Remove crystal sickness ceiling damage so health can recover normally again. */
    cureCrystalSickness(amount) {
        if (this.isDead) return 0;
        const cure = Math.max(0, Number(amount) || 0);
        if (cure <= 0) return 0;
        const prev = Math.max(0, Number(this.crystalSickHp) || 0);
        this.crystalSickHp = Math.max(0, prev - cure);
        if (this.crystalSickHp === 0) this.crystalSickCarryMilli = 0;
        return prev - this.crystalSickHp;
    }
    
    /**
     * Take damage
     */
    takeDamage(amount, damageType = "normal") {
        if (this.isDead) return;
        
        // Apply armor reduction
        const actualDamage = Math.max(0, amount - this.armor);
        this.currentHealth -= actualDamage;
        
        if (this.currentHealth <= 0) {
            this.currentHealth = 0;
            this.isDead = true;
        }
        
        return actualDamage;
    }
    
    /**
     * Heal unit
     */
    heal(amount) {
        if (this.isDead) return 0;
        const cap = this.getEffectiveMaxHealth();
        if (this.currentHealth >= cap) return 0;
        const oldHealth = this.currentHealth;
        this.currentHealth = Math.min(cap, this.currentHealth + Math.max(0, amount));
        return this.currentHealth - oldHealth;
    }
    
    /**
     * Get health percentage
     */
    getHealthPercentage() {
        return this.currentHealth / this.maxHealth;
    }
}

/**
 * Unit Component - per-unit game data
 */
export class UnitComponent extends Component {
    constructor(unitType, faction, cost = 0, playerId = null, team = null, colorIndex = null) {
        super();
        this.unitType = unitType;
        this.faction = faction;
        this.playerId = typeof playerId === "string" && playerId.length > 0 ? playerId : faction;
        this.team = typeof team === "string" ? team : null;
        this.colorIndex = Number.isInteger(colorIndex) ? colorIndex : null;
        this.cost = cost;
        this.selected = false;
        this.facing = 0; // 0-31 for 32 directions
        this.experience = 0;
        this.xpMilli = 0;
        this.rank = 0;
        this.veterancy = "rookie"; // rookie, veteran, elite
        this.selfHealCarryMilli = 0;
        this.lastCombatMs = -1000000;
        this.canAttack = true;
        this.canMove = true;
        this.sight = 4; // vision range
        this.justBuiltAtMs = null; // ground vehicle freshly spawned from a producer (U45)
        this.idleInKeepClearSinceMs = null;
        this.assignedPost = null; // { x, y } explicit stand/guard post inside a keep-clear zone
        this.yieldReturnPost = null; // { x, y } post to return to after making room
        this.yieldClearAtMs = 0;
        this.resumeMoveAfterClear = null; // { x, y } move destination paused to clear an enemy
        this.jamCheck = null; // { x, y, sinceMs, targetX, targetY, rerouted, notified }
        this.outOfReachReaction = null; // active U63 reaction state
        this.hatches = false; // C26: a tank whose armour stops bullets
        this.hatchesClosedUntilMs = 0; // C26: bullets make the crew close them for a while
        this.holdSignUntilMs = 0; // overhead Hold sign expiry (U63)
        this.teamId = null; // U49: the team it belongs to (ecs/teams/teams.js)
        this.newSinceMs = null; // U49: came out of a factory at this time and has had no order of its own yet
        this.fillsTeamId = null; // U49: the team that it is driving to, to take a free place
        this.teamTurn = null; // U55: on a turn from the front to the back or up again, which one (ecs/teams/TakeTurns.js)
        this.trail = null; // U59: where a vehicle drove last, [{ x, y }], while there are mines on the map (ecs/combat/MineSystem.js)
        this.laneMineId = null; // U59: the mine that an engineer clears for its team
        this.teamStep = null; // U53: a few steps for its team, { x, y, untilMs } (ecs/teams/teamSteps.js)
        this.shieldedBy = null; // U53: ids of comrades whose vehicles stop flat shots for it, while its team does that
        this.teamwork = 0; // U51: how well it is used to acting with others, 0 to 1000 (ecs/teams/teamwork.js)
        this.fillAgainMs = 0; // U49: when it looks for a safe way there again
        this.embarkedInId = null; // transport entity id while carried (U09)
        this.airPlace = null; // { partId, index }: where an aircraft stands on its airfield (B21, air/airfieldPlaces.js)
        this.shelteredInId = null; // the hangar it stands in, out of sight and out of reach
        this.underNets = false; // on a stand of the Front, under its nets (StealthSystem)
        this.inCrystalHazard = false; // EC09: standing on live Cherenkovite (blocks healing)
        this.crystalLastTileX = null; // EC09: previous integer tile X for traversal damage
        this.crystalLastTileY = null; // EC09: previous integer tile Y for traversal damage
        this.medicalHealCarryMilli = 0; // AB20: fractional doctor/hospital HP heal accumulator
        this.treatingTargetId = null; // AB20: current single patient entity id for UN Doctor
        this.abilities = null; // AB32: cloned structured abilities from units.json
        this.stationarySinceMs = null; // AB32: tripod HMG brace timer
        this.flashBlindedUntilMs = 0; // AB32: Facility Shock Guard flash-smoke accuracy debuff
        this.nextFlashCanisterAtMs = 0; // AB32: Facility Shock Guard canister cooldown
        this.onRoof = false; // U39/AB32: soldier standing on flat roof
        this.garrisonedInBuildingType = null; // AB26/AB32: garrisoned building id (e.g. garrison-blockhouse)
    }

    shiftPosition(shift) {
        if (this.assignedPost) this.assignedPost = shift.point(this.assignedPost);
        if (this.yieldReturnPost) this.yieldReturnPost = shift.point(this.yieldReturnPost);
        if (this.resumeMoveAfterClear) this.resumeMoveAfterClear = shift.point(this.resumeMoveAfterClear);
        if (this.jamCheck) {
            const p = shift.point({ x: this.jamCheck.x, y: this.jamCheck.y });
            const t = this.jamCheck.targetX !== null && this.jamCheck.targetY !== null
                ? shift.point({ x: this.jamCheck.targetX, y: this.jamCheck.targetY })
                : { x: null, y: null };
            this.jamCheck = { ...this.jamCheck, x: p.x, y: p.y, targetX: t.x, targetY: t.y };
        }
        const r = this.outOfReachReaction;
        if (!r) return;
        if (Number.isFinite(r.goalX)) r.goalX += shift.x;
        if (Number.isFinite(r.goalY)) r.goalY += shift.y;
        if (Number.isFinite(r.postX)) r.postX += shift.x;
        if (Number.isFinite(r.postY)) r.postY += shift.y;
    }
}

/**
 * Building Component - per-building game data
 */
export class BuildingComponent extends Component {
    constructor(buildingType, faction, cost = 0, playerId = null, team = null, colorIndex = null) {
        super();
        this.buildingType = buildingType;
        this.faction = faction;
        this.playerId = typeof playerId === "string" && playerId.length > 0 ? playerId : faction;
        this.team = typeof team === "string" ? team : null;
        this.colorIndex = Number.isInteger(colorIndex) ? colorIndex : null;
        this.cost = cost;
        this.powerOutput = 0;
        this.powerRequired = 0;
        this.constructing = false;
        this.constructionProgress = 0; // 0 to 1 while `constructing`, see BuildingProgressSystem
        this.repairing = false; // the player's repair button, see RepairSystem
        this.selling = false; // on its way down; `constructing` is true as well
        this.active = true;
        this.sellable = true;
        this.powered = true;
        this.flat = false; // true for landing pads / repair bays that shots clear
        this.coastalFacing = null; // 0=N, 1=E, 2=S, 3=W toward water for coastal buildings (NV03/NV17)
        this.blocksGround = true; // false for tracks and pipes, which vehicles drive over
        this.buried = false; // no enemy sees or hits it // set by PowerSystem; false while it needs power and gets none
        this.unitToBring = null; // the free unit it still owes its owner, see BaseBuildingSystem
        this.padWork = null; // U38: { work, toId } that the player chose for a helipad, null = by itself
        this.squadWaits = null; // U38: { id, sinceMs } of new soldiers who wait beside this pad for a flight
        this.dirtyEnergyCarryMs = 0; // saved trickle progress toward next dirty-energy unit (EC39)
        this.cleanEnergyCarryMs = 0; // the same for a clean plant and its next clean energy
        this.dirtyTrickleSimMs = null; // last simTimeMs at which PowerSystem looked at this plant, dirty or clean (EC39)
        this.burnsDirtyCoal = false; // the player's switch on a coal power plant: more energy, more smoke
        this.gateLock = null; // "open" or "shut" while the player keeps a gate so, null while it opens by itself
        this.gateOpen = 0; // how far the leaves of a gate stand open, 0 to 1 (see Gates)
        this.holdFire = false; // C29: player ordered this defence to hold fire
        this.bombardSpot = null; // C29: { x, y } ground target ordered for shelling
        this.shellMode = "explosive"; // C29: mortar shell type ("explosive" | "smoke" | "light")
        this.smokeUnlocked = false; // AB04 unlock hook for smoke shells
        this.lightUnlocked = false; // AB18 unlock hook for star/light shells
        this.crewMaxHealth = 0; // C29: open-crew pit max HP (0 = enclosed/standard)
        this.crewHealth = 0; // C29: current open-crew HP
        this.crewEmpty = false; // C29: pit survives crew loss and can be re-manned
        this.salvoRemaining = 0; // C29: rockets/shells left in the active salvo
        this.salvoNextShotMs = 0; // C29: simTimeMs for next shot in active salvo
        this.salvoCenterX = 0; // C29: active salvo patch center X
        this.salvoCenterY = 0; // C29: active salvo patch center Y
    }
}

/**
 * Movement Component - Pathfinding and movement state
 */
export class MovementComponent extends Component {
    constructor() {
        super();
        this.targetX = null;
        this.targetY = null;
        this.path = [];
        this.pathIndex = 0;
        this.isMoving = false;
        this.speed = 50; // pixels per second
        // How heavy it is (see Handling): degrees a second, and seconds to its full speed and to a stop. 0 = at once
        this.turnRate = 0;
        this.accelTime = 0;
        this.brakeTime = 0;
        this.pace = 0; // px a second it has now, below 0 when it backs up
        this.backShare = 0; // above 0 it drives backwards, at this share of its speed (U54)
        this.braking = false; // slowing to a stop after a Stop order (U36)
        this.makingWay = false; // on a way of its own to let others pass, or waiting there (see Knots)
        this.arrivalHeading = null; // heading to align to once a group move finishes (U36)
        this.hullX = 1; // where the hull points
        this.hullY = 0;
        this.hullRotation = null; // the transform's angle that belongs to it
        this.aimX = 0; // where it turns to, 0, 0 = nowhere
        this.aimY = 0;
        this.askedX = 0; // where it wanted to go in this step
        this.askedY = 0;
        this.arrivalDistance = 5; // pixels
        this.movementClass = "tracked"; // infantry, wheeled, tracked, air or naval (TileMap)
        this.gateClass = null; // the same with its side, where that side has gates to drive through (see Gates)
        this.navWidth = 1; // tiles of free ground the unit needs from side to side
        this.bodyRadius = 0; // pixels it keeps others away from its middle, 0 = from navWidth (see Crowd)
        this.pathPlanned = false;
        this.planRank = 0;
        // Escorts (U47): px a second it may drive at most, and the guard that it waits for
        this.fuelCap = null; // NV22: how fast an empty ship, or one that tows, may go, in px a second
        this.teamCap = null; // U53: a slower pace for its team, in px a second
        this.teamFree = false; // U58: it drives on without waiting for the others of its march
        this.teamHold = false; // U57: it stands on its way and lets others of its team go ahead
        this.teamBack = null; // U56: how far behind the middle of its group it drives, in px, instead of its own place
        this.escortCap = null;
        this.escortWaitsFor = null;
        this.slowsForGuards = true;
        this.escortHealth = null; // health at the last look, and when it last fell
        this.escortHitMs = null;
        this.avoid = []; // places [{ x, y, r, until }] that its routes go round until that time, where they can
    }
    
    /**
     * Set movement target
     */
    setTarget(x, y) {
        this.targetX = x;
        this.targetY = y;
        this.path = [{ x, y }]; // Simple direct path for now
        this.pathIndex = 0;
        this.isMoving = true;
        this.braking = false;
        this.makingWay = false;
        this.arrivalHeading = null;
        this.pathPlanned = false;
    }
    
    shiftPosition(shift) {
        if (this.targetX !== null) this.targetX += shift.x;
        if (this.targetY !== null) this.targetY += shift.y;
        this.path = shift.path(this.path);
        this.avoid = shift.path(this.avoid);
    }

    /**
     * Clear movement target immediately (natural arrival, deploy, docking).
     */
    stop() {
        this.targetX = null;
        this.targetY = null;
        this.path = [];
        this.pathIndex = 0;
        this.isMoving = false;
        this.braking = false;
        this.makingWay = false;
        this.pathPlanned = false;
    }

    /**
     * Clear movement target and let heavy vehicles decelerate along their heading (U36).
     */
    brake(velocity = null, transform = null) {
        this.targetX = null;
        this.targetY = null;
        this.path = [];
        this.pathIndex = 0;
        this.isMoving = false;
        this.makingWay = false;
        this.pathPlanned = false;
        this.arrivalHeading = null;
        const velMag = velocity ? Math.hypot(velocity.vx || 0, velocity.vy || 0) : 0;
        if (this.turnRate > 0 && this.brakeTime > 0 && (Math.abs(this.pace) > 1 || velMag > 1)) {
            if (Math.abs(this.pace) <= 1) {
                const rot = transform?.rotation || 0;
                const dot = (velocity?.vx || 0) * Math.cos(rot) + (velocity?.vy || 0) * Math.sin(rot);
                this.pace = dot < 0 ? -velMag : velMag;
            }
            this.braking = true;
            this.aimX = 0;
            this.aimY = 0;
            return;
        }
        this.pace = 0;
        this.braking = false;
        if (velocity) {
            velocity.vx = 0;
            velocity.vy = 0;
        }
    }
}

/** Without a shot for this long, the next one is the first of a new fight. */
const FIGHT_OVER_MS = 5000;

/**
 * Combat Component - Attack capabilities
 */
export class CombatComponent extends Component {
    /**
     * @param {number} range - pixels, unlike the tiles in weapons.json
     * @param {object|null} weapon - definition from weapons.json, when the entity has one
     * @param {number} minRange - pixels
     */
    constructor(damage = 10, range = 100, attackSpeed = 1.0, weapon = null, minRange = 0) {
        super();
        this.weapon = weapon;
        this.damage = damage;
        this.range = range;
        this.minRange = minRange;
        this.attackSpeed = attackSpeed; // attacks per second
        this.lastAttackTime = 0;
        this.holdUntil = 0; // U85: no first shot before this time
        this.target = null;
        this.nextChaseTime = 0; // when to look again where an ordered target went
        this.canAttackGround = weapon ? canTarget(weapon, LAYERS.GROUND) : true;
        this.canAttackAir = weapon ? canTarget(weapon, LAYERS.AIR) : false;
        this.ammo = -1; // -1 = unlimited
        this.damageType = "normal";
        this.hasTurret = true;
        this.turretTraverseRate = 0; // degrees per second; 0 = instant snap
        this.fireArcDeg = 360;
        this.restAngleRad = 0;
        this.watchRad = 0; // U58: so far beside that its guns look while there is nobody to shoot at
        this.fTurretRotation = 0;
        this.turrets = null;
        this.stationaryFire = null;
        this.autoloaderShotsFired = 0;
        this.repositioning = false;
        this.nextRepositionTime = 0;
        this.lastAttackerId = null;
        this.lastAttackedAtMs = 0;
        this.provokedBy = [];
    }

    get turretRotation() {
        return fromFixed(this.fTurretRotation);
    }

    set turretRotation(value) {
        this.fTurretRotation = toFixed(value);
    }
    
    /**
     * Check if can attack now
     */
    canAttack(now = this.simNow(), cooldownMs = null) {
        const cooldown = cooldownMs !== null ? cooldownMs : (1000 / this.attackSpeed);
        return now >= this.holdUntil && (now - this.lastAttackTime) >= cooldown;
    }

    /** A tired guard needs a moment before the first shot of a fight (U85). */
    takeAim(now, delayMs = 0) {
        if (delayMs > 0 && (this.lastAttackTime === 0 || now - this.lastAttackTime > FIGHT_OVER_MS)) this.holdUntil = now + delayMs;
    }
    
    /**
     * Record attack
     */
    attack(now = this.simNow()) {
        this.lastAttackTime = now;
        if (this.ammo > 0) {
            this.ammo--;
        }
    }
}

/**
 * AI Component - Artificial intelligence behavior
 */
export class AIComponent extends Component {
    constructor(behaviorType = "idle") {
        super();
        this.behaviorType = behaviorType; // idle, guard, patrol, attack, harvest
        this.state = "idle";
        this.lastThinkTime = 0;
        this.thinkInterval = 100; // ms between AI updates
        this.alertRadius = 200;
        this.leashRadius = 300; // max distance from spawn point
        this.isOnOrders = false; // sent somewhere: look for a fight again on arrival, and guard that place
        this.spawnX = 0;
        this.spawnY = 0;
        // The enemy it goes after, and where it saw it last (see combat/stances.js)
        this.trailId = null;
        this.trailX = 0;
        this.trailY = 0;
        this.trailUntil = 0; // later than this it doesn't set out for that place any more
        this.helpsAgainst = null; // id of the shooter that it was called against by a work vehicle
        // Escort and looping patrol state (U24)
        this.escortTargetId = null;
        // Its place among the guards (U47, see orders/EscortSystem.js)
        this.escortPlace = "ahead"; // ahead, close or behind, as the player chose
        this.escortWay = null; // what its route there was made for, null for none
        this.escortWayMs = 0;
        this.escortLate = 0; // seconds that the guarded unit has waited for it in vain
        this.escortGap = null; // px that it was behind its place at the last look
        this.escortContact = 0; // and while it fights
        this.patrolLegs = null;
        this.patrolIndex = 0;
        this.patrolDirection = 1;
        this.patrolIsOpen = false; // three places or more, there and back instead of round (U84)
        this.patrolWaitUntil = 0; // it stands until then, for a carrier of its patrol (U48)
    }
    
    /** Guard this place from now on, instead of going back to the old one. */
    setPost({ x, y }) {
        this.spawnX = x;
        this.spawnY = y;
    }

    shiftPosition(shift) {
        this.spawnX += shift.x;
        this.spawnY += shift.y;
        this.trailX += shift.x;
        this.trailY += shift.y;
        this.escortWay = null;
        if (Array.isArray(this.patrolLegs)) {
            this.patrolLegs = this.patrolLegs.map((leg) => shift.point(leg));
        }
    }

    /**
     * Check if AI should think
     */
    shouldThink(now = this.simNow()) {
        return (now - this.lastThinkTime) >= this.thinkInterval;
    }
    
    /**
     * Update think timer
     */
    think(now = this.simNow()) {
        this.lastThinkTime = now;
    }
}

/**
 * Selectable Component - Makes entity selectable by player
 */
export class SelectableComponent extends Component {
    constructor(selectionPriority = 0) {
        super();
        this.isSelected = false;
        this.isHovered = false;
        this.selectionPriority = selectionPriority; // Higher priority selected first
        this.selectionGroup = null; // For grouping units (Ctrl+1, Ctrl+2, etc.)
        this.selectionBox = null; // Visual selection indicator
        this.healthBar = null; // Visual health bar
        this.selectableRadius = 16; // Click detection radius
        this.length = 0; // pixels a large vehicle covers as drawn, 0 = an ordinary unit
        this.width = 0;
        this.barDrop = 0; // px the bar of a long vehicle hangs lower, to lie just above its picture
    }

    setSize(length, width) {
        this.length = length;
        this.width = width;
        this.selectableRadius = length / 2;
    }
    
    /**
     * Select this entity
     */
    select() {
        this.isSelected = true;
    }
    
    /**
     * Deselect this entity
     */
    deselect() {
        this.isSelected = false;
    }
    
    /**
     * Toggle selection state
     */
    toggleSelection() {
        this.isSelected = !this.isSelected;
    }
    
    destroy() {
        if (this.destroyed) return;
        
        // Cleanup selection box
        if (this.selectionBox) {
            try {
                if (this.selectionBox.parent) {
                    this.selectionBox.parent.removeChild(this.selectionBox);
                }
                if (this.selectionBox.destroy) {
                    this.selectionBox.destroy({ children: true });
                }
            } catch (error) {
                log.error("Error destroying selection box:", error);
            }
            this.selectionBox = null;
        }
        
        // Cleanup health bar
        if (this.healthBar) {
            try {
                if (this.healthBar.parent) {
                    this.healthBar.parent.removeChild(this.healthBar);
                }
                if (this.healthBar.destroy) {
                    this.healthBar.destroy({ children: true });
                }
            } catch (error) {
                log.error("Error destroying health bar:", error);
            }
            this.healthBar = null;
        }
        
        super.destroy();
    }
}

/**
 * Command Component - Stores unit commands and orders
 */
export class CommandComponent extends Component {
    constructor() {
        super();
        this.currentCommand = null; // move, attack, guard, patrol, stop
        this.commandQueue = []; // Queue of commands
        this.commandTarget = null; // Target entity or position
        this.rallyPoint = null; // For buildings that produce units
        this.stance = "guard"; // aggressive, guard, hold, return_fire
        this.stanceAfterHold = null; // hold ends with the next order, and this one comes back
        this.formation = null; // Formation when moving in group
    }
    
    /**
     * Issue a new command
     */
    issueCommand(command, target = null, queued = false) {
        if (queued && (this.currentCommand || this.commandQueue.length > 0)) {
            this.commandQueue.push({ command, target });
        } else {
            this.currentCommand = command;
            this.commandTarget = target;
            this.commandQueue = [];
        }
    }
    
    shiftPosition(shift) {
        this.commandTarget = shift.point(this.commandTarget);
        this.commandQueue = this.commandQueue.map((order) => {
            const target = shift.point(order.target);
            return { ...order, target: target?.places ? { ...target, places: target.places.map((place) => shift.point(place)) } : target };
        });
        this.rallyPoint = shift.point(this.rallyPoint);
    }

    /**
     * Get next command from queue
     */
    nextCommand() {
        if (this.commandQueue.length > 0) {
            const next = this.commandQueue.shift();
            this.currentCommand = next.command;
            this.commandTarget = next.target;
            return true;
        }
        return false;
    }
    
    /** This one is done. What the player lined up behind it stays: OrderQueueSystem starts it, and without that system it is the current one now. */
    finishCommand(world = null) {
        if (world && !world.orderQueueSystem && this.nextCommand()) return;
        this.currentCommand = null;
        this.commandTarget = null;
    }

    /**
     * Clear all commands
     */
    clearCommands() {
        this.currentCommand = null;
        this.commandQueue = [];
        this.commandTarget = null;
    }
}