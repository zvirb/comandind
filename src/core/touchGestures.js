/**
 * Pure touch gesture recogniser for phone and tablet play (UI16 / DS30 §3).
 *
 * Zero DOM or PixiJS globals: callers pass normalised touch snapshots and
 * timestamps, and handle the returned action list.
 */

export const TAP_MAX_MOVE_PX = 12;
export const PAN_START_PX = 10;
export const BOX_ARMED_START_PX = 6;
export const DOUBLE_TAP_MS = 320;
export const DOUBLE_TAP_RADIUS_PX = 32;
export const HOLD_BOX_MS = 333;
export const FLICK_WINDOW_MS = 80;
export const FLICK_MIN_SPEED_PX_S = 180;
export const SYNTHETIC_MOUSE_WINDOW_MS = 650;
export const VIBRATE_BOX_MS = 18;

/**
 * Drop browser-synthesised mouse events that arrive shortly after a touch on
 * the same canvas, so nothing selects, pans, or orders twice.
 */
export function shouldDropSyntheticMouse(lastTouchTimeMs, eventTimeMs, windowMs = SYNTHETIC_MOUSE_WINDOW_MS) {
    if (!Number.isFinite(lastTouchTimeMs) || !Number.isFinite(eventTimeMs)) return false;
    const elapsed = eventTimeMs - lastTouchTimeMs;
    return elapsed >= 0 && elapsed <= windowMs;
}

export function createGestureState() {
    return {
        phase: "idle", // idle | pending | pan | box | boxArmed | pinch | afterPinch
        primaryId: null,
        startX: 0,
        startY: 0,
        startTimeMs: 0,
        lastX: 0,
        lastY: 0,
        lastTimeMs: 0,
        samples: [],
        boxStart: null,
        boxDragged: false,
        pinch: null,
        lastTap: null
    };
}

function twoFingerGeometry(touches) {
    const a = touches[0];
    const b = touches[1];
    return {
        cx: (a.x + b.x) / 2,
        cy: (a.y + b.y) / 2,
        dist: Math.hypot(b.x - a.x, b.y - a.y)
    };
}

function pushSample(samples, x, y, timeMs) {
    const cutoff = timeMs - FLICK_WINDOW_MS * 2;
    const kept = samples.filter((s) => s.timeMs >= cutoff);
    kept.push({ x, y, timeMs });
    return kept;
}

/** Trailing screen-space velocity in px/s over the recent `windowMs` samples. */
export function computeFlickVelocity(samples, nowMs, windowMs = FLICK_WINDOW_MS) {
    if (!Array.isArray(samples) || samples.length < 2) return { vx: 0, vy: 0 };
    const latest = samples[samples.length - 1];
    const cutoff = nowMs - windowMs;
    let first = samples[0];
    for (let i = 0; i < samples.length - 1; i++) {
        if (samples[i].timeMs >= cutoff) {
            first = samples[i];
            break;
        }
    }
    const dtMs = latest.timeMs - first.timeMs;
    if (dtMs <= 4) return { vx: 0, vy: 0 };
    const dtSec = dtMs / 1000;
    return {
        vx: (latest.x - first.x) / dtSec,
        vy: (latest.y - first.y) / dtSec
    };
}

function resetActive(state, nextPhase = "idle") {
    return {
        ...state,
        phase: nextPhase,
        primaryId: null,
        samples: [],
        boxStart: null,
        boxDragged: false,
        pinch: null
    };
}

/**
 * Pure transition: `(state, event) => { state, actions }`.
 * Touches are plain `{ id, x, y }` objects in client pixels.
 */
export function stepTouchGesture(prevState, event) {
    const state = prevState || createGestureState();
    const actions = [];
    const timeMs = Number.isFinite(event?.timeMs) ? event.timeMs : state.lastTimeMs;
    const touches = Array.isArray(event?.touches) ? event.touches : [];
    const type = event?.type;

    if (type === "touchcancel" || type === "cancel") {
        if (state.phase !== "idle") {
            actions.push({ type: "cancel", reason: event?.reason || type });
        }
        return { state: resetActive(state, "idle"), actions };
    }

    if (type === "timer") {
        if (state.phase === "pending" && timeMs - state.startTimeMs >= HOLD_BOX_MS) {
            const moved = Math.hypot(state.lastX - state.startX, state.lastY - state.startY);
            if (moved <= TAP_MAX_MOVE_PX) {
                actions.push({ type: "boxReady", x: state.startX, y: state.startY, timeMs });
                actions.push({ type: "boxStart", x: state.startX, y: state.startY, timeMs });
                return {
                    state: {
                        ...state,
                        phase: "box",
                        boxStart: { x: state.startX, y: state.startY },
                        samples: []
                    },
                    actions
                };
            }
        }
        return { state, actions };
    }

    if (type === "touchstart") {
        if (touches.length > 2) {
            if (state.phase !== "idle") {
                actions.push({ type: "cancel", reason: "multi-touch" });
            }
            return { state: resetActive(state, "afterPinch"), actions };
        }
        if (touches.length === 2) {
            // A 2nd finger always cancels any pending tap, hold, pan, or active box without issuing an order.
            if (state.phase === "box" || state.phase === "boxArmed") {
                actions.push({ type: "cancel", reason: "second-finger" });
            }
            const geom = twoFingerGeometry(touches);
            return {
                state: {
                    ...resetActive(state, "pinch"),
                    pinch: geom,
                    lastTimeMs: timeMs
                },
                actions
            };
        }
        if (touches.length === 1) {
            const t = touches[0];
            if (event.boxArmed) {
                return {
                    state: {
                        ...state,
                        phase: "boxArmed",
                        primaryId: t.id,
                        startX: t.x,
                        startY: t.y,
                        startTimeMs: timeMs,
                        lastX: t.x,
                        lastY: t.y,
                        lastTimeMs: timeMs,
                        samples: [],
                        boxStart: { x: t.x, y: t.y },
                        pinch: null
                    },
                    actions
                };
            }
            return {
                state: {
                    ...state,
                    phase: "pending",
                    primaryId: t.id,
                    startX: t.x,
                    startY: t.y,
                    startTimeMs: timeMs,
                    lastX: t.x,
                    lastY: t.y,
                    lastTimeMs: timeMs,
                    samples: [{ x: t.x, y: t.y, timeMs }],
                    boxStart: null,
                    pinch: null
                },
                actions
            };
        }
        return { state, actions };
    }

    if (type === "touchmove") {
        if (touches.length > 2) {
            if (state.phase !== "idle" && state.phase !== "afterPinch") {
                actions.push({ type: "cancel", reason: "multi-touch" });
            }
            return { state: resetActive(state, "afterPinch"), actions };
        }
        if (state.phase === "pinch" && touches.length === 2 && state.pinch) {
            const next = twoFingerGeometry(touches);
            const panDx = next.cx - state.pinch.cx;
            const panDy = next.cy - state.pinch.cy;
            const scaleFactor = state.pinch.dist > 1 && next.dist > 1
                ? next.dist / state.pinch.dist
                : 1;
            actions.push({
                type: "pinchPan",
                cx: next.cx,
                cy: next.cy,
                panDx,
                panDy,
                scaleFactor,
                timeMs
            });
            return {
                state: { ...state, pinch: next, lastTimeMs: timeMs },
                actions
            };
        }
        if (touches.length !== 1) return { state, actions };
        const t = touches.find((item) => item.id === state.primaryId) ?? touches[0];
        if (state.phase === "pending") {
            const moved = Math.hypot(t.x - state.startX, t.y - state.startY);
            const samples = pushSample(state.samples, t.x, t.y, timeMs);
            if (moved > PAN_START_PX) {
                actions.push({
                    type: "pan",
                    dx: t.x - state.startX,
                    dy: t.y - state.startY,
                    x: t.x,
                    y: t.y,
                    timeMs
                });
                return {
                    state: { ...state, phase: "pan", lastX: t.x, lastY: t.y, lastTimeMs: timeMs, samples },
                    actions
                };
            }
            return {
                state: { ...state, lastX: t.x, lastY: t.y, lastTimeMs: timeMs, samples },
                actions
            };
        }
        if (state.phase === "pan") {
            const samples = pushSample(state.samples, t.x, t.y, timeMs);
            actions.push({
                type: "pan",
                dx: t.x - state.lastX,
                dy: t.y - state.lastY,
                x: t.x,
                y: t.y,
                timeMs
            });
            return {
                state: { ...state, lastX: t.x, lastY: t.y, lastTimeMs: timeMs, samples },
                actions
            };
        }
        if (state.phase === "boxArmed") {
            const moved = Math.hypot(t.x - state.startX, t.y - state.startY);
            if (moved > BOX_ARMED_START_PX) {
                actions.push({ type: "boxStart", x: state.startX, y: state.startY, timeMs });
                actions.push({ type: "boxUpdate", startX: state.startX, startY: state.startY, endX: t.x, endY: t.y, timeMs });
                return {
                    state: { ...state, phase: "box", boxDragged: true, lastX: t.x, lastY: t.y, lastTimeMs: timeMs },
                    actions
                };
            }
            return { state: { ...state, lastX: t.x, lastY: t.y, lastTimeMs: timeMs }, actions };
        }
        if (state.phase === "box") {
            const boxDragged = Boolean(state.boxDragged || Math.hypot(t.x - state.startX, t.y - state.startY) > TAP_MAX_MOVE_PX);
            actions.push({ type: "boxUpdate", startX: state.startX, startY: state.startY, endX: t.x, endY: t.y, timeMs });
            return { state: { ...state, boxDragged, lastX: t.x, lastY: t.y, lastTimeMs: timeMs }, actions };
        }
        return { state, actions };
    }

    if (type === "touchend") {
        if (touches.length > 0) {
            // One finger lifted while another stays down (e.g. ending pinch): never fire a tap/order.
            if (state.phase === "pinch" || state.phase === "afterPinch") {
                return { state: resetActive(state, "afterPinch"), actions };
            }
            return { state, actions };
        }

        const changed = Array.isArray(event?.changedTouches) ? event.changedTouches : [];
        const released = changed.find((item) => item.id === state.primaryId) ?? changed[0] ?? null;
        const endX = released ? released.x : state.lastX;
        const endY = released ? released.y : state.lastY;

        if (state.phase === "pending") {
            const moved = Math.hypot(endX - state.startX, endY - state.startY);
            if (moved <= TAP_MAX_MOVE_PX) {
                const prev = state.lastTap;
                const isDouble = Boolean(
                    prev
                    && (timeMs - prev.timeMs) <= DOUBLE_TAP_MS
                    && Math.hypot(state.startX - prev.x, state.startY - prev.y) <= DOUBLE_TAP_RADIUS_PX
                );
                if (isDouble) {
                    actions.push({ type: "doubleTap", x: state.startX, y: state.startY, timeMs });
                    return { state: { ...resetActive(state, "idle"), lastTap: null, lastTimeMs: timeMs }, actions };
                }
                actions.push({ type: "tap", x: state.startX, y: state.startY, timeMs });
                return {
                    state: {
                        ...resetActive(state, "idle"),
                        lastTap: { x: state.startX, y: state.startY, timeMs },
                        lastTimeMs: timeMs
                    },
                    actions
                };
            }
            return { state: { ...resetActive(state, "idle"), lastTimeMs: timeMs }, actions };
        }

        if (state.phase === "pan") {
            const samples = pushSample(state.samples, endX, endY, timeMs);
            const { vx, vy } = computeFlickVelocity(samples, timeMs);
            if (Math.hypot(vx, vy) >= FLICK_MIN_SPEED_PX_S) {
                actions.push({ type: "flick", vx, vy, timeMs });
            }
            return { state: { ...resetActive(state, "idle"), lastTimeMs: timeMs }, actions };
        }

        if (state.phase === "box") {
            const moved = Math.hypot(endX - state.startX, endY - state.startY);
            if (!state.boxDragged && moved <= TAP_MAX_MOVE_PX) {
                actions.push({ type: "cancel", reason: "slow-tap" });
                actions.push({ type: "tap", x: state.startX, y: state.startY, timeMs });
            } else {
                actions.push({ type: "boxEnd", startX: state.startX, startY: state.startY, endX, endY, timeMs });
            }
            return { state: { ...resetActive(state, "idle"), lastTimeMs: timeMs }, actions };
        }

        if (state.phase === "boxArmed") {
            const moved = Math.hypot(endX - state.startX, endY - state.startY);
            if (moved <= TAP_MAX_MOVE_PX) {
                actions.push({ type: "tap", x: state.startX, y: state.startY, timeMs, fromBoxArmed: true });
            } else {
                actions.push({ type: "cancel", reason: "box-tap" });
            }
            return { state: { ...resetActive(state, "idle"), lastTimeMs: timeMs }, actions };
        }

        return { state: { ...resetActive(state, "idle"), lastTimeMs: timeMs }, actions };
    }

    return { state, actions };
}

/** Stateful timer wrapper around `stepTouchGesture` for `InputHandler`. */
export class TouchGestureTracker {
    constructor({ onAction = () => {}, holdMs = HOLD_BOX_MS, now = () => (typeof performance !== "undefined" ? performance.now() : Date.now()), schedule = (fn, ms) => setTimeout(fn, ms), unschedule = (id) => clearTimeout(id), vibrate = null } = {}) {
        this.onAction = onAction;
        this.holdMs = holdMs;
        this.now = now;
        this.schedule = schedule;
        this.unschedule = unschedule;
        this.vibrate = vibrate;
        this.state = createGestureState();
        this.holdTimer = null;
        this.lastTouchTimeMs = -Infinity;
        this.lastTouchWallMs = -Infinity;
    }

    _clearTimer() {
        if (this.holdTimer !== null) {
            this.unschedule(this.holdTimer);
            this.holdTimer = null;
        }
    }

    _emit(actions) {
        for (const action of actions) {
            if (action.type === "boxReady") {
                try { this.vibrate?.(VIBRATE_BOX_MS); } catch { /* ignore unsupported vibrate */ }
            }
            this.onAction(action);
        }
    }

    handle(event) {
        const wallNow = this.now();
        const timeMs = Number.isFinite(event?.timeMs) ? event.timeMs : wallNow;
        this.lastTouchTimeMs = timeMs;
        this.lastTouchWallMs = wallNow;
        const { state, actions } = stepTouchGesture(this.state, { ...event, timeMs });
        this.state = state;
        if (state.phase !== "pending") {
            this._clearTimer();
        } else if (event.type === "touchstart" && this.holdTimer === null) {
            const startMs = state.startTimeMs;
            const scheduledAtWall = wallNow;
            const fireHold = () => {
                this.holdTimer = null;
                const firedAt = Math.max(this.now(), startMs + this.holdMs);
                const stepped = stepTouchGesture(this.state, { type: "timer", timeMs: firedAt });
                this.state = stepped.state;
                this._emit(stepped.actions);
            };
            this.holdTimer = this.schedule(() => {
                // If a main-thread frame froze well past holdMs, yield one macrotask so already-queued touchmove/touchend events drain first.
                if (this.state.phase === "pending" && (this.now() - scheduledAtWall) > this.holdMs + 80) {
                    this.holdTimer = this.schedule(fireHold, 0);
                    return;
                }
                fireHold();
            }, this.holdMs);
        }
        this._emit(actions);
        return actions;
    }

    cancel(reason = "cancel") {
        this._clearTimer();
        const { state, actions } = stepTouchGesture(this.state, { type: "cancel", reason, timeMs: this.now() });
        this.state = state;
        this._emit(actions);
        return actions;
    }

    destroy() {
        this._clearTimer();
        this.state = createGestureState();
    }
}
