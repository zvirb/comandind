import { log } from "../utils/logger.js";
import { minFrameIntervalForCap } from "../rendering/phoneBudget.js";

/** Default fixed simulation tick rate (Hz), decoupled from 60 FPS rendering (E01). */
export const DEFAULT_SIM_TICK_HZ = 15;
/** Consecutive failed draw frames before escalating to a step-level crash stop (E12). */
export const MAX_CONSECUTIVE_RENDER_ERRORS = 30;

/**
 * Once the steps of a frame have taken this long, it is time to draw. Steps that are still due are left out, so the
 * match runs slower but evenly, and the picture goes on moving (P10).
 */
export const MAX_STEP_TIME_PER_FRAME_MS = 50;

export class GameLoop {
    constructor(updateCallback, renderCallback, targetFPS = 60, { onError = null, maxRenderErrors = MAX_CONSECUTIVE_RENDER_ERRORS } = {}) {
        this.updateCallback = updateCallback;
        this.renderCallback = renderCallback;
        this.targetFPS = targetFPS;
        this.maxRenderFPS = 0;
        this.lastRenderTime = -Infinity;
        this.onError = onError;
        this.maxRenderErrors = Math.max(1, Math.trunc(Number(maxRenderErrors) || MAX_CONSECUTIVE_RENDER_ERRORS));
        this.consecutiveRenderErrors = 0;
        
        // Fixed timestep configuration
        this.fixedDeltaTime = 1000 / targetFPS; // In milliseconds
        this.maxUpdateSteps = 5; // Maximum updates per frame to prevent spiral of death
        
        // Timing variables
        this.lastTime = 0;
        this.accumulator = 0;
        this.currentTime = 0;
        this.frameCount = 0;
        this.tickCount = 0;
        this.simTimeMs = 0;
        
        // Performance tracking
        this.fps = 0;
        this.frameTime = 0;
        this.lastFPSUpdate = 0;
        this.framesThisSecond = 0;
        
        // State
        this.isRunning = false;
        this.rafId = null;
        
        // Bind methods
        this.loop = this.loop.bind(this);
    }
    
    start() {
        if (this.isRunning) {
            log.warn("Game loop is already running");
            return;
        }
        
        this.isRunning = true;
        this.consecutiveRenderErrors = 0;
        this.lastTime = performance.now();
        this.lastFPSUpdate = this.lastTime;
        this.accumulator = 0;
        
        log.debug(`Starting game loop with target ${this.targetFPS} FPS`);
        this.rafId = requestAnimationFrame(this.loop);
    }
    
    stop() {
        if (!this.isRunning) {
            log.warn("Game loop is not running");
            return;
        }
        
        this.isRunning = false;
        if (this.rafId) {
            cancelAnimationFrame(this.rafId);
            this.rafId = null;
        }
        
        log.debug("Game loop stopped");
    }
    
    // A visible child or the online clock can wake a throttled host.
    // Replace its outstanding callback so there is still just one tick stream.
    wake(timestamp = performance.now()) {
        if (!this.isRunning || timestamp - this.lastTime < 15) return;
        cancelAnimationFrame(this.rafId);
        this.loop(timestamp);
    }

    loop(timestamp) {
        if (!this.isRunning) return;
        timestamp = Math.max(timestamp, this.lastTime);

        try {
            // Calculate delta time
            const deltaTime = Math.min(timestamp - this.lastTime, 250); // Cap at 250ms to prevent huge jumps
            this.lastTime = timestamp;
            
            // Update FPS counter
            this.updateFPS(timestamp);
            
            // Add to accumulator
            this.accumulator += deltaTime;
            
            // Fixed timestep update loop
            let updateSteps = 0;
            const stepsStart = performance.now();
            while (this.accumulator >= this.fixedDeltaTime && updateSteps < this.maxUpdateSteps) {
                let oneAPicture = false;
                try {
                    oneAPicture = this.stepTick();
                } catch (updateError) {
                    log.error("Error in update callback:", updateError);
                    log.error("Stack trace:", updateError?.stack);
                    this._reportFatalError(updateError, {
                        phase: "step",
                        countAsStep: true,
                        consecutiveRenderErrors: 0,
                        tick: this.tickCount,
                        frame: this.frameCount
                    });
                    return;
                }
                
                this.accumulator -= this.fixedDeltaTime;
                updateSteps++;
                if (this.accumulator >= this.fixedDeltaTime && (oneAPicture || performance.now() - stepsStart > MAX_STEP_TIME_PER_FRAME_MS)) {
                    this.accumulator = this.fixedDeltaTime * 0.999; // the next step comes with the next frame
                }
            }
            
            // Note when we're falling behind (debug only: a slow machine hits this every frame)
            if (updateSteps >= this.maxUpdateSteps) {
                log.debug(`Game loop is falling behind! ${updateSteps} updates in one frame`);
                // Reset accumulator to prevent spiral of death
                this.accumulator = 0;
            }
            
            // Throttle rendering on phones while simulation ticks keep their exact cadence (P11).
            if (
                this.maxRenderFPS > 0
                && this.frameCount > 0
                && (timestamp - this.lastRenderTime) < minFrameIntervalForCap(this.maxRenderFPS)
            ) {
                this.rafId = requestAnimationFrame(this.loop);
                return;
            }
            this.lastRenderTime = timestamp;

            // Calculate clamped interpolation value for smooth rendering
            const interpolation = Math.max(0, Math.min(1, this.accumulator / this.fixedDeltaTime));
            
            try {
                // Render with interpolation
                this.renderCallback(interpolation);
                this.consecutiveRenderErrors = 0;
            } catch (renderError) {
                this.consecutiveRenderErrors += 1;
                log.error(`Error in render callback (${this.consecutiveRenderErrors}/${this.maxRenderErrors}):`, renderError);
                if (this.consecutiveRenderErrors >= this.maxRenderErrors) {
                    log.error("Stack trace:", renderError?.stack);
                    this._reportFatalError(renderError, {
                        phase: "render",
                        countAsStep: true,
                        consecutiveRenderErrors: this.consecutiveRenderErrors,
                        tick: this.tickCount,
                        frame: this.frameCount
                    });
                    return;
                }
                // Skip this broken frame and carry on
                this.rafId = requestAnimationFrame(this.loop);
                return;
            }
            
            // Increment frame counter
            this.frameCount++;
            
            // Request next frame
            this.rafId = requestAnimationFrame(this.loop);
            
        } catch (loopError) {
            log.error("Critical error in game loop:", loopError);
            log.error("Stack trace:", loopError.stack);
            this.stop();
            
            // Prevent endless error loops
            throw loopError;
        }
    }
    
    updateFPS(timestamp) {
        this.framesThisSecond++;
        
        // Update FPS every second
        if (timestamp >= this.lastFPSUpdate + 1000) {
            this.fps = this.framesThisSecond;
            this.frameTime = 1000 / this.framesThisSecond;
            this.framesThisSecond = 0;
            this.lastFPSUpdate = timestamp;
        }
    }
    
    // Get current FPS
    getFPS() {
        return this.fps;
    }
    
    // Get average frame time in ms
    getFrameTime() {
        return this.frameTime;
    }
    
    _reportFatalError(error, info) {
        this.accumulator = 0;
        this.stop();
        if (typeof this.onError === "function") {
            try {
                this.onError(error, info);
            } catch (handlerError) {
                log.error("Error in GameLoop onError handler:", handlerError);
            }
        }
    }

    /**
     * Execute exactly one fixed simulation tick and advance deterministic counters. Returns whether a picture has to
     * come before the next one: the match works its steps out between pictures (P12).
     */
    stepTick() {
        const dtSeconds = this.fixedDeltaTime / 1000;
        this.tickCount++;
        this.simTimeMs = Math.round(this.tickCount * this.fixedDeltaTime);
        return this.updateCallback(dtSeconds) === true;
    }

    getTickCount() {
        return this.tickCount;
    }

    getSimTimeMs() {
        return this.simTimeMs;
    }

    // Get total frames rendered
    getFrameCount() {
        return this.frameCount;
    }
    
    // Change target FPS
    setTargetFPS(fps) {
        this.targetFPS = fps;
        this.fixedDeltaTime = 1000 / fps;
        log.debug(`Target FPS changed to ${fps}`);
    }

    /** Cap rendered frames per second (0 = uncapped) without altering fixed sim tick rate (P11). */
    setMaxRenderFPS(fps) {
        const next = Number(fps);
        this.maxRenderFPS = Number.isFinite(next) && next > 0 ? next : 0;
        this.lastRenderTime = -Infinity;
    }
    
    // Pause/resume functionality
    pause() {
        if (this.isRunning) {
            this.stop();
            log.debug("Game loop paused");
        }
    }
    
    resume() {
        if (!this.isRunning) {
            this.start();
            log.debug("Game loop resumed");
        }
    }
    
    // Reset timing (useful after long pauses)
    resetTiming() {
        this.lastTime = performance.now();
        this.lastRenderTime = -Infinity;
        this.accumulator = 0;
        this.lastFPSUpdate = this.lastTime;
        this.framesThisSecond = 0;
    }
}