import {
    clampCameraPosition,
    clampScrollMultiplier,
    clampZoom,
    easeZoomFactor,
    stepZoomScale,
    worldPanSpeed,
    zoomAboutPoint,
    DEFAULT_MAX_ZOOM,
    DEFAULT_MIN_ZOOM,
    EDGE_PAN_SPEED_PX_S,
    EDGE_SCROLL_MARGIN_PX,
    KEY_PAN_SPEED_PX_S,
    PRIMARY_ZOOM_LEVELS,
    ZOOM_SMOOTHING_MS,
    ZOOM_STEPS
} from "./cameraMath.js";

export class Camera {
    constructor(stage, screenWidth, screenHeight) {
        this.stage = stage;
        this.screenWidth = screenWidth;
        this.screenHeight = screenHeight;

        // Camera position (world coordinates)
        this.x = 0;
        this.y = 0;

        // Camera velocity for smooth movement
        this.velocity = { x: 0, y: 0 };

        // Camera bounds (if set, camera won't go outside these bounds)
        this.bounds = null;

        // Right-hand sidebar width in screen pixels so rightmost tiles clear the HUD (DS19)
        this.sidebarWidthPx = 0;

        // Zoom level and smooth stepping (DS19)
        this.scale = 1;
        this.targetScale = 1;
        this.minScale = DEFAULT_MIN_ZOOM;
        this.maxScale = DEFAULT_MAX_ZOOM;
        this.zoomSmoothingMs = ZOOM_SMOOTHING_MS;
        this.reducedMotion = false;
        this.zoomAnchor = null;

        // Player-configurable camera feel settings (UI09 / DS19)
        this.scrollSpeedMultiplier = 1;
        this.edgeScrollEnabled = true;
        this.edgeScrollMarginPx = EDGE_SCROLL_MARGIN_PX;

        // Smooth movement parameters
        this.smoothing = 0.1; // Lerp factor for smooth movement
        this.targetX = 0;
        this.targetY = 0;

        // Follow target
        this.followTarget = null;
        this.followOffset = { x: 0, y: 0 };
        this.followDeadzone = { width: 100, height: 100 };

        // Touch flick inertia in screen px/s (UI16 / DS30 §3)
        this.flickVelocity = { x: 0, y: 0 };
    }

    /** Configure scroll speed multiplier (DS19: clamped to 0.5..2.0). */
    setScrollSpeedMultiplier(multiplier) {
        this.scrollSpeedMultiplier = clampScrollMultiplier(multiplier);
        return this.scrollSpeedMultiplier;
    }

    /** Enable or disable screen-edge scrolling (DS22 / UI09). */
    setEdgeScrollEnabled(enabled) {
        this.edgeScrollEnabled = Boolean(enabled);
        return this.edgeScrollEnabled;
    }

    /** Set right-hand sidebar width in screen pixels for bounds clamping (DS19). */
    setSidebarWidth(widthPx) {
        this.sidebarWidthPx = Math.max(0, Number.isFinite(widthPx) ? widthPx : 0);
        if (this.bounds) this.applyBounds();
        this.updateStagePosition();
    }

    /** Honour reduced-motion preference by snapping zoom steps instantly (DS22). */
    setReducedMotion(reduced) {
        this.reducedMotion = Boolean(reduced);
    }

    /** Effective keyboard scroll speed in per-60Hz-frame world units (inverse-zoom scaled). */
    getEffectiveKeySpeed() {
        return worldPanSpeed(KEY_PAN_SPEED_PX_S, this.scale, this.scrollSpeedMultiplier) / 60;
    }

    /** Effective edge scroll speed in per-60Hz-frame world units (inverse-zoom scaled). */
    getEffectiveEdgeSpeed() {
        if (!this.edgeScrollEnabled) return 0;
        return worldPanSpeed(EDGE_PAN_SPEED_PX_S, this.scale, this.scrollSpeedMultiplier) / 60;
    }

    /** Stop any active touch flick inertia. */
    stopFlick() {
        this.flickVelocity.x = 0;
        this.flickVelocity.y = 0;
    }

    /** Move camera 1:1 with a screen-space finger drag delta `(dxPx, dyPx)`. */
    panByScreenDelta(dxPx, dyPx) {
        this.stopFlick();
        const wx = dxPx / this.scale;
        const wy = dyPx / this.scale;
        this.x -= wx;
        this.y -= wy;
        this.targetX = this.x;
        this.targetY = this.y;
        if (this.bounds) this.applyBounds();
        this.updateStagePosition();
    }

    /** Start exponential flick inertia from a screen-space release velocity `(vxPxS, vyPxS)`. */
    startFlick(vxPxS, vyPxS) {
        if (this.reducedMotion || !Number.isFinite(vxPxS) || !Number.isFinite(vyPxS)) {
            this.stopFlick();
            return;
        }
        this.flickVelocity.x = vxPxS;
        this.flickVelocity.y = vyPxS;
    }

    /** Continuously zoom around `(anchorScreenX, anchorScreenY)` and pan by `(panDxPx, panDyPx)`. */
    pinchPan(scaleFactor, anchorScreenX, anchorScreenY, panDxPx = 0, panDyPx = 0) {
        this.stopFlick();
        if (panDxPx !== 0 || panDyPx !== 0) {
            this.x -= panDxPx / this.scale;
            this.y -= panDyPx / this.scale;
            this.targetX = this.x;
            this.targetY = this.y;
        }
        if (Number.isFinite(scaleFactor) && scaleFactor > 0 && Math.abs(scaleFactor - 1) > 1e-4) {
            const nextScale = clampZoom(this.scale * scaleFactor, this.minScale, this.maxScale, this.scale);
            this._applyScaleAt(nextScale, anchorScreenX, anchorScreenY);
            this.targetScale = this.scale;
            this.zoomAnchor = null;
        } else if (this.bounds) {
            this.applyBounds();
        }
        this.updateStagePosition();
    }

    update(deltaTime) {
        // Smooth zoom damping toward targetScale while pinning cursor anchor (DS19)
        if (Math.abs(this.targetScale - this.scale) > 1e-4) {
            const factor = easeZoomFactor(deltaTime, this.zoomSmoothingMs, this.reducedMotion);
            const nextScale = factor >= 1
                ? this.targetScale
                : this.scale + (this.targetScale - this.scale) * factor;
            const anchorX = this.zoomAnchor ? this.zoomAnchor.x : this.screenWidth / 2;
            const anchorY = this.zoomAnchor ? this.zoomAnchor.y : this.screenHeight / 2;
            this._applyScaleAt(nextScale, anchorX, anchorY);
            if (Math.abs(this.targetScale - this.scale) <= 1e-4) {
                this._applyScaleAt(this.targetScale, anchorX, anchorY);
                this.zoomAnchor = null;
            }
        }

        // Update position based on keyboard/edge velocity
        if (this.velocity.x !== 0 || this.velocity.y !== 0) {
            this.stopFlick();
            this.targetX += this.velocity.x * deltaTime * 60;
            this.targetY += this.velocity.y * deltaTime * 60;
        }

        // Apply decaying touch flick inertia (half-life ~180 ms)
        if (this.flickVelocity.x !== 0 || this.flickVelocity.y !== 0) {
            const dt = Number.isFinite(deltaTime) && deltaTime > 0 ? deltaTime : (1 / 60);
            const moveX = (this.flickVelocity.x * dt) / this.scale;
            const moveY = (this.flickVelocity.y * dt) / this.scale;
            this.x -= moveX;
            this.y -= moveY;
            this.targetX = this.x;
            this.targetY = this.y;
            const decay = Math.pow(0.5, dt / 0.18);
            this.flickVelocity.x *= decay;
            this.flickVelocity.y *= decay;
            if (Math.hypot(this.flickVelocity.x, this.flickVelocity.y) < 12) {
                this.stopFlick();
            }
        }

        // Follow target if set
        if (this.followTarget) {
            this.updateFollow();
        }

        // Apply frame-rate-independent smooth movement (matches `this.smoothing` per 60 Hz frame)
        const dtFrames = Number.isFinite(deltaTime) && deltaTime > 0 ? deltaTime * 60 : 1;
        const lerpFactor = this.reducedMotion ? 1 : (1 - Math.pow(1 - this.smoothing, dtFrames));
        this.x += (this.targetX - this.x) * lerpFactor;
        this.y += (this.targetY - this.y) * lerpFactor;

        // Apply bounds if set
        if (this.bounds) {
            this.applyBounds();
        }

        // Update stage position
        this.updateStagePosition();
    }

    updateFollow() {
        if (!this.followTarget) return;

        const targetWorldX = this.followTarget.x + this.followOffset.x;
        const targetWorldY = this.followTarget.y + this.followOffset.y;

        const cameraTargetX = targetWorldX - this.screenWidth / 2 / this.scale;
        const cameraTargetY = targetWorldY - this.screenHeight / 2 / this.scale;

        // Apply deadzone
        const dx = cameraTargetX - this.targetX;
        const dy = cameraTargetY - this.targetY;

        if (Math.abs(dx) > this.followDeadzone.width / 2) {
            this.targetX = cameraTargetX;
        }

        if (Math.abs(dy) > this.followDeadzone.height / 2) {
            this.targetY = cameraTargetY;
        }
    }

    applyBounds() {
        if (!this.bounds) return;

        const opts = { scale: this.scale, sidebarWidthPx: this.sidebarWidthPx };
        const clampedTarget = clampCameraPosition(
            this.targetX,
            this.targetY,
            this.screenWidth,
            this.screenHeight,
            this.bounds,
            opts
        );
        this.targetX = clampedTarget.x;
        this.targetY = clampedTarget.y;

        const clamped = clampCameraPosition(
            this.x,
            this.y,
            this.screenWidth,
            this.screenHeight,
            this.bounds,
            opts
        );
        this.x = clamped.x;
        this.y = clamped.y;
    }

    updateStagePosition() {
        // Apply camera transform to stage
        this.stage.x = -this.x * this.scale;
        this.stage.y = -this.y * this.scale;
        this.stage.scale.x = this.scale;
        this.stage.scale.y = this.scale;
    }

    _applyScaleAt(newScale, screenX, screenY) {
        const clamped = clampZoom(newScale, this.minScale, this.maxScale, this.scale);
        if (clamped === this.scale) return;
        const pos = zoomAboutPoint(this, clamped, screenX, screenY);
        this.scale = clamped;
        this.x = pos.x;
        this.y = pos.y;
        this.targetX = this.x;
        this.targetY = this.y;
        if (this.bounds) this.applyBounds();
    }

    // Set camera position (instant)
    setPosition(x, y) {
        this.x = x;
        this.y = y;
        this.targetX = x;
        this.targetY = y;
        if (this.bounds) this.applyBounds();
        this.updateStagePosition();
    }

    // Back to the origin at normal zoom, standing still
    reset() {
        this.velocity.x = 0;
        this.velocity.y = 0;
        this.scale = 1;
        this.targetScale = 1;
        this.zoomAnchor = null;
        this.setPosition(0, 0);
    }

    // Move camera to position (smooth)
    moveTo(x, y) {
        this.targetX = x;
        this.targetY = y;
    }

    // Center camera on a point
    centerOn(x, y) {
        const playableW = Math.max(0, this.screenWidth - this.sidebarWidthPx);
        const centerX = x - (playableW / 2 / this.scale);
        const centerY = y - (this.screenHeight / 2 / this.scale);
        this.moveTo(centerX, centerY);
    }

    // Set zoom level immediately around screen center
    zoom(scale) {
        scale = clampZoom(scale, this.minScale, this.maxScale, this.scale);
        this.targetScale = scale;
        this.zoomAnchor = null;
        this._applyScaleAt(scale, this.screenWidth / 2, this.screenHeight / 2);
        this.updateStagePosition();
    }

    /** Step one discrete DS19 wheel zoom notch anchored at `(screenX, screenY)`. */
    stepZoom(direction, screenX = this.screenWidth / 2, screenY = this.screenHeight / 2) {
        const next = stepZoomScale(this.targetScale, direction, ZOOM_STEPS);
        this.targetScale = clampZoom(next, this.minScale, this.maxScale, this.targetScale);
        this.zoomAnchor = { x: screenX, y: screenY };
        if (this.reducedMotion) {
            this._applyScaleAt(this.targetScale, screenX, screenY);
            this.zoomAnchor = null;
            this.updateStagePosition();
        }
        return this.targetScale;
    }

    /** Jump smoothly (or instantly with reducedMotion) to one of the 3 primary zoom levels (0.5, 1.0, 2.0). */
    setZoomLevel(levelIndex) {
        const idx = Math.max(0, Math.min(PRIMARY_ZOOM_LEVELS.length - 1, Math.trunc(levelIndex)));
        const target = clampZoom(PRIMARY_ZOOM_LEVELS[idx], this.minScale, this.maxScale, 1);
        this.targetScale = target;
        this.zoomAnchor = { x: this.screenWidth / 2, y: this.screenHeight / 2 };
        if (this.reducedMotion) {
            this._applyScaleAt(target, this.zoomAnchor.x, this.zoomAnchor.y);
            this.zoomAnchor = null;
            this.updateStagePosition();
        }
        return this.targetScale;
    }

    // Zoom keeping the world point under (screenX, screenY) fixed; scale is clamped immediately
    zoomToPoint(scale, screenX, screenY) {
        scale = clampZoom(scale, this.minScale, this.maxScale, this.scale);
        this.targetScale = scale;
        this.zoomAnchor = null;
        if (scale === this.scale) return;

        this._applyScaleAt(scale, screenX, screenY);
        this.updateStagePosition();
    }

    // Convert screen coordinates to world coordinates
    screenToWorld(screenX, screenY, canvasElement = null) {
        let canvasX = screenX;
        let canvasY = screenY;

        if (canvasElement) {
            const rect = canvasElement.getBoundingClientRect();
            canvasX = screenX - rect.left;
            canvasY = screenY - rect.top;
        }

        return {
            x: (canvasX / this.scale) + this.x,
            y: (canvasY / this.scale) + this.y
        };
    }

    // Convert world coordinates to screen coordinates
    worldToScreen(worldX, worldY) {
        return {
            x: (worldX - this.x) * this.scale,
            y: (worldY - this.y) * this.scale
        };
    }

    // The map grew: keep looking at the same ground, and allow scrolling over the new area
    shiftPosition(shift) {
        this.x += shift.x;
        this.y += shift.y;
        this.targetX += shift.x;
        this.targetY += shift.y;
        this.setBounds(0, 0, shift.width * shift.tileSize, shift.height * shift.tileSize);
        this.updateStagePosition();
    }

    // Set camera bounds
    setBounds(x, y, width, height) {
        this.bounds = { x, y, width, height };
    }

    // Clear camera bounds
    clearBounds() {
        this.bounds = null;
    }

    // Set follow target
    follow(target, offsetX = 0, offsetY = 0) {
        this.followTarget = target;
        this.followOffset.x = offsetX;
        this.followOffset.y = offsetY;
    }

    // Stop following
    stopFollowing() {
        this.followTarget = null;
    }

    // Resize camera viewport
    resize(width, height) {
        this.screenWidth = width;
        this.screenHeight = height;
        if (this.bounds) this.applyBounds();
        this.updateStagePosition();
    }

    // Shake effect (non-simulation visual feedback)
    shake(intensity = 10, duration = 500) {
        const startTime = Date.now();
        const originalX = this.x;
        const originalY = this.y;

        const shakeInterval = setInterval(() => {
            const elapsed = Date.now() - startTime;

            if (elapsed >= duration) {
                clearInterval(shakeInterval);
                this.x = originalX;
                this.y = originalY;
                this.updateStagePosition();
                return;
            }

            const progress = elapsed / duration;
            const currentIntensity = intensity * (1 - progress);

            this.x = originalX + (Math.random() - 0.5) * currentIntensity;
            this.y = originalY + (Math.random() - 0.5) * currentIntensity;
            this.updateStagePosition();
        }, 16);
    }
}
