/**
 * Deterministic fixed-point integer math and simulation state hashing (E01).
 *
 * Positions, rotations, and velocities inside simulation code are quantized to
 * integer milli-units (`FP_SCALE = 1000`, so `12.345` is stored as `12345`).
 * Integer arithmetic keeps unit motion deterministic across frame rates and
 * JS runtimes. Pure module with no DOM, PIXI, or wall-clock dependencies.
 */

export const FP_SCALE = 1000;

/** Quantize a floating-point number to an integer fixed-point value. */
export function toFixed(value) {
    if (!Number.isFinite(value)) return 0;
    return Math.round(value * FP_SCALE);
}

/** Convert an integer fixed-point value back to a floating-point number. */
export function fromFixed(fp) {
    return fp / FP_SCALE;
}

/** Add two fixed-point integers. */
export function fpAdd(a, b) {
    return Math.trunc(a) + Math.trunc(b);
}

/** Subtract two fixed-point integers. */
export function fpSub(a, b) {
    return Math.trunc(a) - Math.trunc(b);
}

/** Multiply two fixed-point integers, returning a fixed-point integer. */
export function fpMul(a, b) {
    return Math.trunc((Math.trunc(a) * Math.trunc(b)) / FP_SCALE);
}

/** Divide two fixed-point integers, returning a fixed-point integer. */
export function fpDiv(a, b) {
    const denom = Math.trunc(b);
    if (denom === 0) return 0;
    return Math.trunc((Math.trunc(a) * FP_SCALE) / denom);
}

/** Exact floor square root of a non-negative BigInt, as a number. */
function bigSqrt(n) {
    if (n < 2n) return Number(n);
    let x = n;
    let y = (x + 1n) >> 1n;
    while (y < x) {
        x = y;
        y = (x + n / x) >> 1n;
    }
    return Number(x);
}

/**
 * Exact floor square root. Math.sqrt is correctly rounded on every runtime, so
 * its floor is at most one off, and whole numbers put that right. Only values
 * past 2^53 need the slow BigInt way.
 */
export function isqrt(value) {
    const n = Math.max(0, Math.trunc(value));
    if (n > Number.MAX_SAFE_INTEGER) return bigSqrt(BigInt(n));
    const root = Math.floor(Math.sqrt(n));
    return root * root > n ? root - 1 : root;
}

/** Distance in fixed-point integers between `(ax, ay)` and `(bx, by)`. */
export function fpDistance(ax, ay, bx, by) {
    const dx = Math.trunc(bx) - Math.trunc(ax);
    const dy = Math.trunc(by) - Math.trunc(ay);
    const sq = dx * dx + dy * dy;
    if (sq <= Number.MAX_SAFE_INTEGER) return isqrt(sq);
    return bigSqrt(BigInt(dx) * BigInt(dx) + BigInt(dy) * BigInt(dy));
}

/**
 * Compute a deterministic integer fixed-point step from `(fx, fy)` towards
 * `(tx, ty)` capped at `maxStepFp`.
 */
export function fpStepTowards(fx, fy, tx, ty, maxStepFp) {
    const dx = Math.trunc(tx) - Math.trunc(fx);
    const dy = Math.trunc(ty) - Math.trunc(fy);
    const dist = fpDistance(fx, fy, tx, ty);
    if (dist === 0 || dist <= maxStepFp) {
        return { fx: Math.trunc(tx), fy: Math.trunc(ty), arrived: true };
    }
    const stepX = Number((BigInt(dx) * BigInt(maxStepFp)) / BigInt(dist));
    const stepY = Number((BigInt(dy) * BigInt(maxStepFp)) / BigInt(dist));
    return {
        fx: Math.trunc(fx) + stepX,
        fy: Math.trunc(fy) + stepY,
        arrived: false
    };
}

/**
 * Seeded Mulberry32 PRNG for deterministic simulation tests and replays.
 */
export function createSeededRng(seed) {
    let state = seed >>> 0;
    return function next() {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/**
 * Deterministic 32-bit FNV-1a hex hash of the active ECS simulation state.
 * Sorts entities by numeric `id` so insertion order never perturbs the hash.
 */
export function hashSimState(world, tick = world?.tick ?? 0) {
    let hash = 0x811c9dc5;
    const mixStr = (str) => {
        for (let i = 0; i < str.length; i++) {
            hash ^= str.charCodeAt(i);
            hash = Math.imul(hash, 0x01000193) >>> 0;
        }
    };

    mixStr(`t:${Math.trunc(tick)};s:${Math.trunc(world?.simTimeMs ?? 0)};`);

    const entities = Array.from(world?.entities ?? [])
        .filter((e) => e && e.active && !e.destroyed)
        .sort((a, b) => a.id - b.id);

    for (const entity of entities) {
        mixStr(`e:${entity.id}|`);
        const t = entity.getComponent?.("TransformComponent");
        if (t) {
            mixStr(`T:${t.fx ?? toFixed(t.x)},${t.fy ?? toFixed(t.y)},${t.fRotation ?? toFixed(t.rotation)}|`);
        }
        const v = entity.getComponent?.("VelocityComponent");
        if (v) {
            mixStr(`V:${v.fvx ?? toFixed(v.vx)},${v.fvy ?? toFixed(v.vy)}|`);
        }
        const h = entity.getComponent?.("HealthComponent");
        if (h) {
            mixStr(`H:${Math.trunc(h.currentHealth)},${Math.trunc(h.maxHealth)},${h.isDead ? 1 : 0}|`);
        }
        const m = entity.getComponent?.("MovementComponent");
        if (m) {
            const tx = m.targetX === null ? "n" : toFixed(m.targetX);
            const ty = m.targetY === null ? "n" : toFixed(m.targetY);
            mixStr(`M:${m.isMoving ? 1 : 0},${tx},${ty},${m.pathIndex}|`);
        }
        const c = entity.getComponent?.("CombatComponent");
        if (c) {
            const multi = Array.isArray(c.turrets) && c.turrets.length > 0
                ? `,${c.turrets.map((tr) => tr.fRotation ?? 0).join(",")}`
                : "";
            const auto = (c.autoloaderShotsFired || 0) > 0 ? `:a${Math.trunc(c.autoloaderShotsFired)}` : "";
            mixStr(`C:${Math.trunc(c.lastAttackTime)},${Math.trunc(c.ammo)},${c.fTurretRotation ?? 0},${c.lastAttackerId ?? 0}${multi}${auto}|`);
        }
        const a = entity.getComponent?.("AIComponent");
        if (a) {
            mixStr(`A:${a.behaviorType},${a.state},${Math.trunc(a.lastThinkTime)}|`);
        }
        const cmd = entity.getComponent?.("CommandComponent");
        if (cmd) {
            mixStr(`S:${cmd.stance ?? "guard"}|`);
        }
        const em = entity.getComponent?.("EmotionComponent");
        if (em) {
            const orderTag = em.savedOrder ? (em.savedOrder.type ?? String(em.savedOrder)) : "n";
            mixStr(`E:${Math.trunc(em.fear)},${Math.trunc(em.anger)},${Math.trunc(em.pride)},${Math.trunc(em.loyalty)},${Math.trunc(em.panickingUntilMs || 0)},${Math.trunc(em.panicCooldownUntilMs || 0)},${em.cornered ? 1 : 0},${orderTag}|`);
        }
        const tired = entity.getComponent?.("GuardFatigueComponent");
        if (tired && (tired.tiredness > 0 || tired.wakeAtMs !== null)) {
            mixStr(`GF:${tired.tiredness},${tired.remainderMilli},${tired.wakeAtMs ?? "n"},${tired.wideAwake ? 1 : 0}|`);
        }
        const u = entity.getComponent?.("UnitComponent");
        if (u && (u.rank > 0 || u.xpMilli > 0 || u.selfHealCarryMilli > 0)) {
            mixStr(`R:${Math.trunc(u.rank || 0)},${Math.trunc(u.xpMilli || 0)},${Math.trunc(u.selfHealCarryMilli || 0)}|`);
        }
        if (u && (u.parked || u.autoWorkEnabled === false || u.workOrder != null)) {
            const wo = u.workOrder ? `${u.workOrder.mode ?? "w"}:${u.workOrder.targetId ?? 0}` : "n";
            mixStr(`WV:${u.parked ? 1 : 0},${u.autoWorkEnabled === false ? 0 : 1},${u.waitReason ?? "n"},${wo}|`);
        }
        if (u?.raidedCargo && typeof u.raidedCargo === "object") {
            const rc = Object.keys(u.raidedCargo)
                .filter((k) => Number(u.raidedCargo[k]) > 0)
                .sort()
                .map((k) => `${k}=${Math.round(Number(u.raidedCargo[k]) * 100)}`)
                .join(",");
            if (rc) mixStr(`RC:${rc}|`);
        }
        const fu = entity.getComponent?.("FuelComponent");
        if (fu && fu.dopedAmount > 0) {
            mixStr(`FD:${toFixed(fu.dopedAmount)},${toFixed(fu.dopedRangeMultiplier || 1)}|`);
        }
        if (fu?.flight) {
            const { bingo, siteId, goalId, isRisky, isDown, isDiverted } = fu.flight;
            mixStr(`FF:${toFixed(fu.amount)},${toFixed(fu.capacity)},${toFixed(bingo)},${siteId ?? 0},${goalId ?? 0},${isRisky ? 1 : 0}${isDown ? 1 : 0}${isDiverted ? 1 : 0}|`);
        }
        const un = entity.getComponent?.("UnitComponent");
        if (un && (un.teamId || un.fillsTeamId)) mixStr(`TM:${un.teamId ?? 0},${un.fillsTeamId ?? 0}|`);
        if (un?.teamwork > 0) mixStr(`TW:${un.teamwork}|`);
        if (un?.teamStep) mixStr(`TS:${toFixed(un.teamStep.x)},${toFixed(un.teamStep.y)},${Math.trunc(un.teamStep.untilMs)}|`);
        if (un?.shieldedBy) mixStr(`SB:${un.shieldedBy.join(",")}|`);
        const fa = entity.getComponent?.("FallingAircraftComponent");
        if (fa) {
            mixStr(`FA:${fa.unitType},${fa.cause},${toFixed(fa.x1)},${toFixed(fa.y1)},${Math.trunc(fa.startMs)},${Math.trunc(fa.fallMs)},${Math.trunc(fa.damage)}|`);
        }
        const ss = entity.getComponent?.("SupplySourceComponent");
        if (ss && (ss.dopedStock > 0 || ss.crystalBuffer > 0)) {
            mixStr(`SD:${toFixed(ss.dopedStock || 0)},${toFixed(ss.crystalBuffer || 0)}|`);
        }
        const tr = entity.getComponent?.("TransportComponent");
        if (tr) {
            const pids = Array.isArray(tr.passengerIds) ? tr.passengerIds.join(",") : "";
            const cargo = tr.cargo && typeof tr.cargo === "object"
                ? Object.keys(tr.cargo).sort().map((k) => `${k}=${Math.trunc(Number(tr.cargo[k]) || 0)}`).join(",")
                : "";
            mixStr(`TR:${pids};${cargo}|`);
            if (tr.lift) mixStr(`TL:${tr.lift.job},${tr.lift.phase},${toFixed(tr.lift.x)},${toFixed(tr.lift.y)},${Math.round(tr.lift.ms)},${tr.lift.hookId ?? "n"}|`);
            if (tr.sortie) mixStr(`TS:${tr.sortie.phase},${tr.sortie.outIds.join(",")}|`);
        }
        const pd = entity.getComponent?.("PierDockComponent");
        if (pd) {
            const berths = Array.isArray(pd.berths) ? pd.berths.join(",") : "";
            const queue = Array.isArray(pd.queue) ? pd.queue.join(",") : "";
            mixStr(`PD:${berths};${queue};${pd.lastOwnerSide ?? "n"}|`);
        }
        const cq = entity.getComponent?.("ContainerQuayComponent");
        if (cq) {
            const queue = Array.isArray(cq.queue) ? cq.queue.join(",") : "";
            const cranes = Array.isArray(cq.cranes)
                ? cq.cranes.map((c) => `${toFixed(c.progressSec || 0)}:${c.busy ? 1 : 0}:${c.material ?? "n"}`).join(",")
                : "";
            const stacks = Array.isArray(cq.stacks)
                ? cq.stacks.map((s) => `${s.material}=${Math.trunc(Number(s.amount) || 0)}:${s.creditedBaseId ?? "n"}`).join(",")
                : "";
            mixStr(`CQ:${cq.berthShipId ?? "n"};${queue};${cq.lastOwnerSide ?? "n"};${cq.craneStyle ?? ""};${cranes};${stacks}|`);
        }
        const st = entity.getComponent?.("ShipTurretComponent");
        if (st && Array.isArray(st.turrets)) {
            const ts = st.turrets.map((x) => `${x.targetId ?? 0}:${toFixed(x.facing || 0)}:${toFixed(x.cooldown || 0)}`).join(",");
            mixStr(`ST:${ts}|`);
        }
        const sk = entity.getComponent?.("SinkingShipComponent");
        if (sk) {
            mixStr(`SK:${toFixed(sk.elapsedSeconds || 0)},${toFixed(sk.durationSeconds || 0)},${sk.complete ? 1 : 0},${sk.sinkStyle || ""},${sk.scuttled ? 1 : 0},${sk.wreckSpawned ? 1 : 0}|`);
        }
        const sw = entity.getComponent?.("ShipWreckComponent");
        if (sw) {
            const tileKey = Array.isArray(sw.tiles) ? sw.tiles.map((t) => `${t.tx},${t.ty}`).join(".") : "";
            mixStr(`SW:${sw.shipType},${sw.blockLevel},${sw.cleared ? 1 : 0},${sw.providesCover ? 1 : 0},${toFixed(sw.rotation || 0)},${tileKey}|`);
        }
        const sd = entity.getComponent?.("SeaDebrisComponent");
        if (sd) {
            mixStr(`SD:${sd.kind},${sd.resource ?? "n"},${sd.amount || 0},${sd.variant || 0}|`);
        }
        const ac = entity.getComponent?.("AircraftComponent");
        if (ac) {
            const carrierTag = ac.homeCarrierId !== null && ac.homeCarrierId !== undefined ? `,c${ac.homeCarrierId}` : "";
            const fuelTag = ac.fuel !== null && ac.fuel !== undefined ? `,f${toFixed(ac.fuel)}` : "";
            mixStr(`AC:${ac.aircraftId},${ac.flightMode ?? "r"},${ac.state},${Math.trunc(ac.ammo || 0)},${toFixed(ac.ammoProgress || 0)},${toFixed(ac.heading || 0)},${toFixed(ac.loiterAngle || 0)},${ac.homePadId ?? 0},${ac.interceptTargetId ?? 0},${ac.escortTargetId ?? 0}${carrierTag}${fuelTag}|`);
        }
        const hp = entity.getComponent?.("HelipadComponent");
        if (hp) {
            const docked = Array.isArray(hp.dockedAircraftIds) ? hp.dockedAircraftIds.join(",") : "";
            mixStr(`HP:${hp.faction},${hp.capacity},${toFixed(hp.runwayLength || 0)},${docked}|`);
        }
        const cd = entity.getComponent?.("CarrierDeckComponent");
        if (cd) {
            const emb = Array.isArray(cd.embarkedAircraftIds) ? cd.embarkedAircraftIds.join(",") : "";
            const asg = Array.isArray(cd.assignedAircraftIds) ? cd.assignedAircraftIds.join(",") : "";
            const op = cd.activeOp ? `${cd.activeOp.kind}:${cd.activeOp.aircraftId}:${toFixed(cd.activeOp.remainingSec || 0)}` : "n";
            mixStr(`CD:${cd.faction},${cd.capacity},${cd.deckOperational ? 1 : 0},${emb};${asg};${op}|`);
        }
        const bldg = entity.getComponent?.("BuildingComponent");
        if (bldg && Number.isInteger(bldg.coastalFacing)) {
            mixStr(`CF:${bldg.coastalFacing}|`);
        }
        if (
            bldg
            && (
                bldg.holdFire
                || bldg.bombardSpot
                || (bldg.shellMode && bldg.shellMode !== "explosive")
                || bldg.crewEmpty
                || bldg.salvoRemaining > 0
                || (bldg.crewMaxHealth > 0 && bldg.crewHealth !== bldg.crewMaxHealth)
            )
        ) {
            const spot = bldg.bombardSpot ? `${Math.round(bldg.bombardSpot.x)},${Math.round(bldg.bombardSpot.y)}` : "n";
            mixStr(`DF:${bldg.holdFire ? 1 : 0},${spot},${bldg.shellMode || "explosive"},${bldg.crewEmpty ? 1 : 0},${Math.trunc(bldg.crewHealth || 0)},${Math.trunc(bldg.salvoRemaining || 0)},${Math.trunc(bldg.salvoNextShotMs || 0)}|`);
        }
        mixStr(";");
    }

    const ground = world?.ground ?? world?.tileMap?.ground;
    if (ground && ground.blockCount > 0 && typeof ground.hash === "function") {
        mixStr(`G:${ground.hash()};`);
    }
    if (world?.wind) {
        mixStr(`W:${world.wind.directionIndex},${world.wind.strengthIndex};`);
    }
    if (world?.teamSystem?.hasActiveState()) {
        mixStr(`TE:${world.teamSystem.hash()};`);
    }
    for (const [tag, system] of [["CV", world?.convoySystem], ["SC", world?.scoutSystem], ["GT", world?.groupTaskSystem], ["TW", world?.teamworkSystem], ["SM", world?.smokeSystem], ["MS", world?.mineSystem], ["TR", world?.townRunSystem], ["WW", world?.winWaysSystem], ["ST", world?.smallThingsSystem], ["LA", world?.waveLandingSystem], ["SR", world?.seaRouteSystem]]) {
        if (system?.hasActiveState?.()) mixStr(`${tag}:${system.hash()};`);
    }
    if (world?.missionRuntime) mixStr(`MI:${world.missionRuntime.hash()};`);
    if (world?.chemicalResidueSystem?.hasActiveState?.()) {
        mixStr(`CR:${world.chemicalResidueSystem.hash()};`);
    }
    if (world?.haulageCrateSystem?.hasActiveState?.()) {
        mixStr(`HC:${world.haulageCrateSystem.hash()};`);
    }

    return (hash >>> 0).toString(16).padStart(8, "0");
}
