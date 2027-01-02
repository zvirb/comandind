import { inputConfig } from "./InputConfig.js";
import { log } from "../utils/logger.js";
import { TouchGestureTracker, shouldDropSyntheticMouse } from "./touchGestures.js";

function readTouchList(touchList) {
    if (!touchList) return [];
    const out = [];
    for (let i = 0; i < touchList.length; i++) {
        const t = touchList[i];
        out.push({ id: t.identifier, x: t.clientX, y: t.clientY });
    }
    return out;
}

function nowMs() {
    return typeof performance !== "undefined" ? performance.now() : Date.now();
}

function eventTimeMs(e) {
    const now = nowMs();
    const ts = e?.timeStamp;
    return (Number.isFinite(ts) && ts > 0 && Math.abs(now - ts) < 10000) ? ts : now;
}

export class InputHandler {
    constructor(element) {
        this.element = element || document;
        this.listeners = new Map();
        this.keys = new Set();
        this.mouseButtons = new Set();
        this.mousePosition = { x: 0, y: 0 };
        this.inputConfig = inputConfig;
        
        // Touch/gesture tracking (UI16 / DS30 §3)
        this.touches = new Map();
        this.lastTouchDistance = 0;
        this.isPinching = false;
        this.isPanning = false;
        this.isTouchBoxArmed = () => false;
        this.touchTracker = new TouchGestureTracker({
            onAction: (action) => this.emit("touchgesture", action),
            vibrate: (ms) => {
                if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
                    navigator.vibrate(ms);
                }
            }
        });
        
        // Wheel event tracking for trackpad detection
        this.lastWheelEvent = null;
        this.wheelEventCount = 0;
        
        // Event listener tracking for cleanup
        this.eventListeners = new Map();
        this.isDestroyed = false;
        
        this.setupEventListeners();
    }
    
    setupEventListeners() {
        if (this.isDestroyed) return;
        
        // Create bound event handlers for proper cleanup
        const keydownHandler = (e) => {
            if (this.isDestroyed) return;
            
            // Allow browser navigation shortcuts
            if (this.isNavigationKey(e)) {
                log.debug(`🔑 Allowing navigation key: ${e.key} ${e.ctrlKey ? "+ Ctrl" : ""} ${e.metaKey ? "+ Meta" : ""}`);
                return; // Don't prevent default or emit for navigation keys
            }
            
            this.keys.add(e.key);
            this.emit("keydown", e);
        };
        
        const keyupHandler = (e) => {
            if (this.isDestroyed) return;
            
            // Skip processing for navigation keys
            if (this.isNavigationKey(e)) {
                return;
            }
            
            this.keys.delete(e.key);
            this.emit("keyup", e);
        };

        const isSyntheticMouse = (e) => (
            shouldDropSyntheticMouse(this.touchTracker?.lastTouchTimeMs, eventTimeMs(e))
            || shouldDropSyntheticMouse(this.touchTracker?.lastTouchWallMs, nowMs())
        );
        
        const mousedownHandler = (e) => {
            if (this.isDestroyed) return;
            if (isSyntheticMouse(e)) return;
            this.mouseButtons.add(e.button);
            this.emit("mousedown", e);
        };
        
        const mouseupHandler = (e) => {
            if (this.isDestroyed) return;
            if (isSyntheticMouse(e)) return;
            this.mouseButtons.delete(e.button);
            this.emit("mouseup", e);
        };
        
        const mousemoveHandler = (e) => {
            if (this.isDestroyed) return;
            if (isSyntheticMouse(e)) return;
            this.mousePosition.x = e.clientX;
            this.mousePosition.y = e.clientY;
            this.emit("mousemove", e);
        };
        
        const wheelHandler = (e) => {
            if (this.isDestroyed) return;
            this.handleWheel(e);
        };
        
        const touchstartHandler = (e) => {
            if (this.isDestroyed) return;
            this.handleTouchStart(e);
        };
        
        const touchmoveHandler = (e) => {
            if (this.isDestroyed) return;
            this.handleTouchMove(e);
        };
        
        const touchendHandler = (e) => {
            if (this.isDestroyed) return;
            this.handleTouchEnd(e);
        };

        const touchcancelHandler = (e) => {
            if (this.isDestroyed) return;
            this.handleTouchCancel(e);
        };
        
        const contextmenuHandler = (e) => {
            if (this.isDestroyed) return;
            
            // Only prevent context menu on the game canvas, not on other elements
            const target = e.target;
            const isCanvasElement = target.tagName === "CANVAS" || 
                                  target.closest("#game-container") ||
                                  target.closest("canvas");
            
            if (isCanvasElement) {
                e.preventDefault(); // Prevent context menu on game elements
                log.debug("🚫 Context menu prevented on game canvas");
            } else {
                log.debug("📋 Allowing context menu on non-game element");
            }
        };
        
        // Store handlers for cleanup
        this.eventListeners.set("keydown", keydownHandler);
        this.eventListeners.set("keyup", keyupHandler);
        this.eventListeners.set("mousedown", mousedownHandler);
        this.eventListeners.set("mouseup", mouseupHandler);
        this.eventListeners.set("mousemove", mousemoveHandler);
        this.eventListeners.set("wheel", wheelHandler);
        this.eventListeners.set("touchstart", touchstartHandler);
        this.eventListeners.set("touchmove", touchmoveHandler);
        this.eventListeners.set("touchend", touchendHandler);
        this.eventListeners.set("touchcancel", touchcancelHandler);
        this.eventListeners.set("contextmenu", contextmenuHandler);
        
        // Add event listeners with proper options
        this.element.addEventListener("keydown", keydownHandler);
        this.element.addEventListener("keyup", keyupHandler);
        this.element.addEventListener("mousedown", mousedownHandler);
        this.element.addEventListener("mouseup", mouseupHandler);
        
        // A button that went down on the map can be let go over a panel (the element's own handler comes first)
        this.releaseElsewhere = (e) => {
            if (this.mouseButtons.has(e.button)) mouseupHandler(e);
        };
        window.addEventListener("mouseup", this.releaseElsewhere);

        this.cancelOnBlur = () => {
            this.touchTracker?.cancel("blur");
            this.touches.clear();
            this.isPinching = this.isPanning = false;
        };
        this.cancelOnHide = () => {
            if (typeof document !== "undefined" && document.visibilityState === "hidden") {
                this.touchTracker?.cancel("hidden");
                this.touches.clear();
                this.isPinching = this.isPanning = false;
            }
        };
        window.addEventListener("blur", this.cancelOnBlur);
        if (typeof document !== "undefined") {
            document.addEventListener("visibilitychange", this.cancelOnHide);
        }

        // Use passive for mousemove when possible (better performance)
        this.element.addEventListener("mousemove", mousemoveHandler, { passive: true });
        
        // Wheel event needs to be non-passive since we prevent default for zoom
        this.element.addEventListener("wheel", wheelHandler, { passive: false });
        
        // Canvas touch events are non-passive so browsers don't scroll, zoom or emit ghost clicks
        this.element.addEventListener("touchstart", touchstartHandler, { passive: false });
        this.element.addEventListener("touchmove", touchmoveHandler, { passive: false });
        this.element.addEventListener("touchend", touchendHandler, { passive: false });
        this.element.addEventListener("touchcancel", touchcancelHandler, { passive: true });
        
        // Context menu prevention (for right-click commands)
        this.element.addEventListener("contextmenu", contextmenuHandler);
        
        log.debug("✅ InputHandler event listeners setup completed");
    }
    
    on(event, callback) {
        if (!this.listeners.has(event)) {
            this.listeners.set(event, []);
        }
        this.listeners.get(event).push(callback);
    }
    
    off(event, callback) {
        if (!this.listeners.has(event)) return;
        
        const callbacks = this.listeners.get(event);
        const index = callbacks.indexOf(callback);
        
        if (index !== -1) {
            callbacks.splice(index, 1);
        }
    }
    
    emit(event, data) {
        if (!this.listeners.has(event)) return;
        
        const callbacks = this.listeners.get(event);
        callbacks.forEach(callback => callback(data));
    }
    
    /** Forget held keys, buttons and fingers: they were let go in another window. */
    releaseAll() {
        this.keys.clear();
        this.mouseButtons.clear();
        this.touches.clear();
        this.isPinching = this.isPanning = false;
        this.touchTracker?.cancel("releaseAll");
    }

    isKeyPressed(key) {
        return this.keys.has(key);
    }
    
    isMouseButtonPressed(button) {
        return this.mouseButtons.has(button);
    }
    
    getMousePosition() {
        return { ...this.mousePosition };
    }
    
    /**
     * Check if a key event should be allowed for browser navigation
     */
    isNavigationKey(event) {
        const key = event.key;
        const ctrl = event.ctrlKey || event.metaKey; // Cmd on Mac
        const alt = event.altKey;
        const shift = event.shiftKey;
        
        // Function keys for refresh
        if (key === "F5" || (key === "F5" && ctrl)) {
            return true; // Allow F5 and Ctrl+F5 for refresh
        }
        
        // Browser refresh shortcuts
        if (ctrl && key === "r") {
            return true; // Ctrl+R for refresh
        }
        
        // Hard refresh
        if (ctrl && shift && key === "r") {
            return true; // Ctrl+Shift+R for hard refresh
        }
        
        // Navigation shortcuts
        if (alt && (key === "ArrowLeft" || key === "ArrowRight")) {
            return true; // Alt+Arrow for back/forward
        }
        
        // Address bar focus
        if (ctrl && key === "l") {
            return true; // Ctrl+L for address bar
        }
        
        // New tab/window
        if (ctrl && (key === "t" || key === "n")) {
            return true; // Ctrl+T/N for new tab/window
        }
        
        // Close tab/window
        if (ctrl && key === "w") {
            return true; // Ctrl+W to close
        }
        
        // Other browser shortcuts we shouldn't interfere with
        if (ctrl && ["d", "f", "h", "j", "k", "o", "p", "u", "y", "z"].includes(key)) {
            return true; // Various browser shortcuts, but not G: a match makes teams with it (U49)
        }
        
        // Developer tools
        if (event.key === "F12" || (ctrl && shift && key === "I")) {
            return true; // F12 or Ctrl+Shift+I for dev tools
        }
        
        return false;
    }
    
    /**
     * Handle wheel events with trackpad support
     */
    handleWheel(e) {
        // Prevent browser scroll/zoom for wheel events handled by the game canvas
        e.preventDefault();
        
        // Update trackpad detection
        this.wheelEventCount++;
        if (this.wheelEventCount <= 5) {
            this.inputConfig.updateTrackpadDetection(e);
        }
        
        const config = this.inputConfig.config.camera;
        const hasDelta = Math.abs(e.deltaX) > 0 || Math.abs(e.deltaY) > 0;
        
        // Detect pinch-to-zoom (Ctrl+wheel or gesture)
        if (e.ctrlKey || e.metaKey) {
            // Pinch zoom on trackpad (browsers send ctrl+wheel for pinch)
            const zoomDelta = -e.deltaY * config.pinchZoomSpeed;
            this.emit("pinchzoom", {
                delta: config.zoomInverted ? -zoomDelta : zoomDelta,
                clientX: e.clientX,
                clientY: e.clientY
            });
        } 
        // Regular mouse wheel zoom (or optional two-finger trackpad pan when enabled)
        else if (hasDelta) {
            const isTrackpadPan = config.trackpadEnabled
                && this.inputConfig.isTrackpad
                && config.twoFingerPanEnabled;
            
            if (isTrackpadPan) {
                // Two-finger trackpad pan
                const panX = e.deltaX * config.trackpadPanSpeed;
                const panY = e.deltaY * config.trackpadPanSpeed;
                
                this.emit("trackpadpan", {
                    deltaX: config.trackpadPanInverted ? -panX : panX,
                    deltaY: config.trackpadPanInverted ? -panY : panY
                });
            } else if (Math.abs(e.deltaY) > 0) {
                // Regular mouse wheel zoom
                const zoomDelta = -e.deltaY * config.wheelZoomSpeed;
                this.emit("wheelzoom", {
                    delta: config.zoomInverted ? -zoomDelta : zoomDelta,
                    clientX: e.clientX,
                    clientY: e.clientY
                });
            }
        }
        
        // Always emit the raw wheel event for compatibility
        this.emit("wheel", e);
    }
    
    /**
     * Handle touch start via the pure gesture recogniser (`touchGestures.js`).
     */
    handleTouchStart(e) {
        if (typeof e.preventDefault === "function") e.preventDefault();
        for (let i = 0; i < e.touches.length; i++) {
            const touch = e.touches[i];
            this.touches.set(touch.identifier, {
                x: touch.clientX,
                y: touch.clientY,
                startX: touch.clientX,
                startY: touch.clientY
            });
        }
        this.isPinching = e.touches.length === 2;
        this.isPanning = e.touches.length === 1;
        this.touchTracker?.handle({
            type: "touchstart",
            touches: readTouchList(e.touches),
            changedTouches: readTouchList(e.changedTouches),
            timeMs: eventTimeMs(e),
            boxArmed: Boolean(this.isTouchBoxArmed?.())
        });
        this.emit("touchstart", e);
    }
    
    /**
     * Handle touch move via the pure gesture recogniser (`touchGestures.js`).
     */
    handleTouchMove(e) {
        if (typeof e.preventDefault === "function") e.preventDefault();
        if (typeof e.stopPropagation === "function") e.stopPropagation();
        for (let i = 0; i < e.touches.length; i++) {
            const touch = e.touches[i];
            if (this.touches.has(touch.identifier)) {
                const stored = this.touches.get(touch.identifier);
                stored.x = touch.clientX;
                stored.y = touch.clientY;
            }
        }
        this.isPinching = e.touches.length === 2;
        this.isPanning = e.touches.length === 1;
        this.touchTracker?.handle({
            type: "touchmove",
            touches: readTouchList(e.touches),
            changedTouches: readTouchList(e.changedTouches),
            timeMs: eventTimeMs(e)
        });
        this.emit("touchmove", e);
    }
    
    /**
     * Handle touch end via the pure gesture recogniser (`touchGestures.js`).
     */
    handleTouchEnd(e) {
        if (typeof e.preventDefault === "function") e.preventDefault();
        for (let i = 0; i < e.changedTouches.length; i++) {
            this.touches.delete(e.changedTouches[i].identifier);
        }
        if (e.touches.length === 0) {
            this.isPinching = false;
            this.isPanning = false;
            this.lastTouchDistance = 0;
            this.touches.clear();
        } else if (e.touches.length === 1) {
            this.isPinching = false;
            this.isPanning = true;
            const touch = e.touches[0];
            if (this.touches.has(touch.identifier)) {
                const stored = this.touches.get(touch.identifier);
                stored.startX = stored.x;
                stored.startY = stored.y;
            }
        }
        this.touchTracker?.handle({
            type: "touchend",
            touches: readTouchList(e.touches),
            changedTouches: readTouchList(e.changedTouches),
            timeMs: eventTimeMs(e)
        });
        this.emit("touchend", e);
    }

    /** Handle cancelled touch (call, OS gesture, leaving page). */
    handleTouchCancel(e) {
        this.touches.clear();
        this.isPinching = false;
        this.isPanning = false;
        this.lastTouchDistance = 0;
        this.touchTracker?.handle({
            type: "touchcancel",
            touches: [],
            changedTouches: readTouchList(e?.changedTouches),
            timeMs: eventTimeMs(e)
        });
        this.emit("touchcancel", e);
    }
    
    /**
     * Calculate distance between two touches
     */
    getTouchDistance(touch1, touch2) {
        const dx = touch2.clientX - touch1.clientX;
        const dy = touch2.clientY - touch1.clientY;
        return Math.sqrt(dx * dx + dy * dy);
    }
    
    /**
     * Remove a specific event listener callback
     */
    removeListener(event, callback) {
        if (!this.listeners.has(event)) return false;
        
        const callbacks = this.listeners.get(event);
        const index = callbacks.indexOf(callback);
        
        if (index !== -1) {
            callbacks.splice(index, 1);
            if (callbacks.length === 0) {
                this.listeners.delete(event);
            }
            return true;
        }
        
        return false;
    }
    
    /**
     * Remove all listeners for a specific event
     */
    removeAllListeners(event) {
        if (event) {
            this.listeners.delete(event);
        } else {
            this.listeners.clear();
        }
    }
    
    /**
     * Clean up all event listeners and resources
     */
    destroy() {
        if (this.isDestroyed) {
            log.warn("InputHandler already destroyed");
            return;
        }
        
        log.debug("🗑️ Destroying InputHandler...");
        
        this.isDestroyed = true;
        
        // Remove DOM event listeners
        for (const [eventType, handler] of this.eventListeners) {
            try {
                this.element.removeEventListener(eventType, handler);
            } catch (error) {
                log.warn(`Failed to remove ${eventType} listener:`, error);
            }
        }
        
        window.removeEventListener("mouseup", this.releaseElsewhere);
        window.removeEventListener("blur", this.cancelOnBlur);
        if (typeof document !== "undefined") {
            document.removeEventListener("visibilitychange", this.cancelOnHide);
        }
        this.touchTracker?.destroy();

        // Clear all event listener references
        this.eventListeners.clear();
        this.listeners.clear();
        
        // Clear state
        this.keys.clear();
        this.mouseButtons.clear();
        this.touches.clear();
        
        // Reset references
        this.element = null;
        this.inputConfig = null;
        this.mousePosition = null;
        
        log.debug("✅ InputHandler destroyed successfully");
    }
    
    /**
     * Check if InputHandler is destroyed
     */
    isAlive() {
        return !this.isDestroyed;
    }
    
    /**
     * Clean up event listeners
     */
    cleanup() {
        if (this.isDestroyed) return;
        
        log.debug("🧹 Cleaning up InputHandler...");
        
        // Remove all DOM event listeners
        for (const [eventName, handler] of this.eventListeners) {
            this.element.removeEventListener(eventName, handler);
        }
        window.removeEventListener("mouseup", this.releaseElsewhere);
        window.removeEventListener("blur", this.cancelOnBlur);
        if (typeof document !== "undefined") {
            document.removeEventListener("visibilitychange", this.cancelOnHide);
        }
        this.touchTracker?.destroy();
        this.eventListeners.clear();
        
        // Clear custom event listeners
        this.listeners.clear();
        
        // Clear state
        this.keys.clear();
        this.mouseButtons.clear();
        this.touches.clear();
        
        this.isDestroyed = true;
        log.debug("✅ InputHandler cleanup completed");
    }
    
    /**
     * Get event listener statistics for debugging
     */
    getListenerStats() {
        const stats = {
            domListeners: this.eventListeners.size,
            customListeners: this.listeners.size,
            totalCallbacks: 0,
            isDestroyed: this.isDestroyed
        };
        
        for (const callbacks of this.listeners.values()) {
            stats.totalCallbacks += callbacks.length;
        }
        
        return stats;
    }
}