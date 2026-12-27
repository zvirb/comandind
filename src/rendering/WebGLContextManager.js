/**
 * WebGL Context Manager for Command & Independent Thought
 * 
 * Handles WebGL context loss/restore, texture management, and GPU memory pressure
 * Critical for maintaining stability with thousands of sprites and large texture atlases
 */

import * as PIXI from "pixi.js";
import { log } from "../utils/logger.js";

export class WebGLContextManager {
    constructor(application, options = {}) {
        this.app = application;
        this.canvas = null;
        this.gl = null;
        this.contextLost = false;
        this.restoreAttempts = 0;
        this.maxRestoreAttempts = options.maxRestoreAttempts ?? 5;
        this.retryDelays = options.retryDelays || [1000, 2000, 5000, 10000, 20000]; // Progressive backoff in ms
        this.textureAtlasManager = options.textureAtlasManager || null;
        this.onStageRestore = options.onStageRestore || null;
        this.lostListeners = new Set();
        this.restoredListeners = new Set();
        this.loseContextExt = null;
        this.lastRestorePromise = Promise.resolve();
        
        // Context monitoring
        this.contextStats = {
            textureUnitsUsed: 0,
            maxTextureUnits: 0,
            textureMemoryUsed: 0,
            maxTextureSize: 0,
            drawingBufferSize: { width: 0, height: 0 }
        };
        
        // Texture management
        this.textureCache = new Map();
        this.texturePool = new Map();
        this.pendingTextures = new Set();
        
        // Context state management
        this.contextState = {
            viewport: { x: 0, y: 0, width: 0, height: 0 },
            clearColor: [0, 0, 0, 1],
            blendMode: null,
            activeProgram: null,
            boundTextures: new Map(),
            vertexArrays: new Map(),
            framebuffers: new Map()
        };
        
        // Recovery system
        this.recoveryState = {
            isRecovering: false,
            recoveryStartTime: 0,
            recoveryTimeout: 30000, // 30 seconds
            progressCallback: null,
            validationSteps: []
        };
        
        // Extension support tracking
        this.extensions = {
            required: ["WEBGL_lose_context"],
            optional: ["EXT_texture_filter_anisotropic", "WEBGL_compressed_texture_s3tc"],
            supported: new Map(),
            fallbacks: new Map()
        };
        
        // Memory pressure thresholds (in MB)
        this.memoryThresholds = {
            warning: 512,    // 512MB
            critical: 1024,  // 1GB
            maximum: 2048    // 2GB
        };
        
        // Fallback options
        this.fallbackOptions = {
            reduceTextureQuality: true,
            disableAntialiasing: true,
            reduceMaxTextureSize: true,
            enableTextureCompression: true,
            enableCanvasFallback: true,
            maxCanvasSize: 2048
        };
        
        // User notification system
        this.notificationState = {
            currentNotification: null,
            notificationQueue: [],
            showUserFeedback: options.showUserFeedback !== undefined ? Boolean(options.showUserFeedback) : true
        };
        
        // Event listener and timer tracking for cleanup
        this.isDestroyed = false;
        this.contextLostHandler = null;
        this.contextRestoredHandler = null;
        this.memoryMonitorInterval = null;
        this.healthMonitorInterval = null;
        this.restoreRetryTimer = null;
        this.restoreTimeoutTimer = null;
        this.notificationTimeout = null;
        
        this.init();
    }

    setTextureAtlasManager(manager) {
        this.textureAtlasManager = manager || null;
    }

    isRenderingPaused() {
        return Boolean(this.contextLost || this.recoveryState.isRecovering || this.gl?.isContextLost?.());
    }

    onContextLost(listener) {
        if (typeof listener !== "function") return () => {};
        this.lostListeners.add(listener);
        return () => this.lostListeners.delete(listener);
    }

    onContextRestored(listener) {
        if (typeof listener !== "function") return () => {};
        this.restoredListeners.add(listener);
        return () => this.restoredListeners.delete(listener);
    }

    whenRestored() {
        return this.lastRestorePromise;
    }

    _clearRestoreTimers() {
        if (this.restoreRetryTimer) {
            clearTimeout(this.restoreRetryTimer);
            this.restoreRetryTimer = null;
        }
        if (this.restoreTimeoutTimer) {
            clearTimeout(this.restoreTimeoutTimer);
            this.restoreTimeoutTimer = null;
        }
    }
    
    /**
     * Initialize context management
     */
    init() {
        log.debug("🔧 Initializing WebGL Context Manager...");
        
        // Set up context event listeners after application is ready
        if (this.app && this.app.canvas) {
            this.setupContextListeners();
            this.analyzeWebGLCapabilities();
        } else {
            log.warn("⚠️ Application not ready, deferring context setup");
        }
    }
    
    /**
     * Set up WebGL context event listeners
     */
    setupContextListeners() {
        this.canvas = this.app.canvas;
        this.gl = this.app.renderer?.gl;
        
        if (!this.canvas || !this.gl) {
            log.warn("⚠️ Failed to get canvas or WebGL context");
            return;
        }

        // Cache WEBGL_lose_context before loss because getExtension returns null while lost.
        this.loseContextExt = this.gl.getExtension?.("WEBGL_lose_context")
            || this.app?.renderer?.context?.extensions?.loseContext
            || null;
        
        // Store initial context state
        this.captureContextState();
        
        // Validate and cache extension support
        this.validateExtensions();
        
        // Create bound handlers for proper cleanup
        this.contextLostHandler = (event) => {
            if (this.isDestroyed) return;
            
            log.warn("⚠️ WebGL Context Lost — pausing rendering and waiting for restoration");
            event.preventDefault(); // Prevent default browser behavior
            
            const contextInfo = {
                timestamp: Date.now(),
                reason: event.statusMessage || "Unknown",
                userAgent: typeof navigator !== "undefined" ? navigator.userAgent : "",
                viewport: [this.gl?.drawingBufferWidth, this.gl?.drawingBufferHeight],
                memoryPressure: this.contextStats.textureMemoryUsed
            };
            
            log.debug("Context loss details:", contextInfo);
            this.handleContextLost(contextInfo);
        };
        
        this.contextRestoredHandler = (_event) => {
            if (this.isDestroyed) return;
            
            this.gl = this.app?.renderer?.gl || this.gl;
            log.debug("✅ WebGL Context Restored");
            const restoreInfo = {
                timestamp: Date.now(),
                attempt: this.restoreAttempts,
                timeLost: Date.now() - (this.contextLostTime || Date.now())
            };
            
            this.lastRestorePromise = this.handleContextRestored(restoreInfo);
        };
        
        // Add event listeners with bound handlers
        this.canvas.addEventListener("webglcontextlost", this.contextLostHandler);
        this.canvas.addEventListener("webglcontextrestored", this.contextRestoredHandler);
        
        // Monitor memory pressure
        this.startMemoryMonitoring();
        
        // Setup periodic health checks
        this.startHealthMonitoring();
        
        log.debug("✅ Enhanced WebGL context listeners established");
    }
    
    /**
     * Analyze WebGL capabilities and limits
     */
    analyzeWebGLCapabilities() {
        if (!this.gl) {
            log.error("❌ No WebGL context available for analysis");
            return;
        }
        
        const gl = this.gl;
        
        // Gather context information
        this.contextStats.maxTextureUnits = gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS);
        this.contextStats.maxTextureSize = gl.getParameter(gl.MAX_TEXTURE_SIZE);
        this.contextStats.drawingBufferSize = {
            width: gl.drawingBufferWidth,
            height: gl.drawingBufferHeight
        };
        
        // WebGL version and extensions
        const version = gl.getParameter(gl.VERSION);
        const renderer = gl.getParameter(gl.RENDERER);
        const vendor = gl.getParameter(gl.VENDOR);
        
        log.debug("📊 WebGL Capabilities Analysis:");
        log.debug(`   Version: ${version}`);
        log.debug(`   Renderer: ${renderer}`);
        log.debug(`   Vendor: ${vendor}`);
        log.debug(`   Max Texture Units: ${this.contextStats.maxTextureUnits}`);
        log.debug(`   Max Texture Size: ${this.contextStats.maxTextureSize}px`);
        log.debug(`   Drawing Buffer: ${this.contextStats.drawingBufferSize.width}x${this.contextStats.drawingBufferSize.height}`);
        
        // Check for useful extensions
        const extensions = [
            "EXT_texture_filter_anisotropic",
            "WEBGL_compressed_texture_s3tc",
            "WEBGL_compressed_texture_pvrtc",
            "WEBGL_compressed_texture_etc1",
            "OES_texture_float",
            "ANGLE_instanced_arrays",
            "WEBGL_lose_context" // For testing
        ];
        
        log.debug("   Extensions:");
        extensions.forEach(ext => {
            const supported = gl.getExtension(ext) !== null;
            log.debug(`     ${ext}: ${supported ? "✅" : "❌"}`);
        });
        
        // Check memory info if available
        const memoryInfo = gl.getExtension("WEBGL_debug_renderer_info");
        if (memoryInfo) {
            const unmaskedRenderer = gl.getParameter(memoryInfo.UNMASKED_RENDERER_WEBGL);
            const unmaskedVendor = gl.getParameter(memoryInfo.UNMASKED_VENDOR_WEBGL);
            log.debug(`   Unmasked Renderer: ${unmaskedRenderer}`);
            log.debug(`   Unmasked Vendor: ${unmaskedVendor}`);
        }
    }
    
    /**
     * Handle WebGL context loss with enhanced recovery
     */
    handleContextLost(contextInfo = {}) {
        this._clearRestoreTimers();
        this.contextLost = true;
        this.contextLostTime = Date.now();
        this.restoreAttempts++;
        
        log.debug(`🚨 Context Loss Event #${this.restoreAttempts}`);
        log.debug("Loss details:", contextInfo);

        // Notify match listeners synchronously so rendering & single-player simulation pause at once.
        for (const listener of this.lostListeners) {
            try {
                listener(contextInfo);
            } catch (err) {
                log.warn("Context lost listener failed:", err);
            }
        }
        
        // Show user notification (if in browser environment)
        if (typeof document !== "undefined") {
            this.showContextLossNotification();
        }
        
        // Stop all rendering operations gracefully
        this.pauseRenderingOperations();
        
        // Preserve current game state
        this.preserveGameState();
        
        // Clear texture caches and free memory
        this.clearTextureCaches();
        
        // Dispatch enhanced custom event
        if (typeof window !== "undefined" && typeof CustomEvent !== "undefined") {
            const contextLostEvent = new CustomEvent("webgl-context-lost", {
                detail: {
                    attempt: this.restoreAttempts,
                    maxAttempts: this.maxRestoreAttempts,
                    contextInfo,
                    timestamp: this.contextLostTime,
                    canFallback: this.fallbackOptions.enableCanvasFallback
                }
            });
            window.dispatchEvent(contextLostEvent);
        }
        
        // Try to force context restoration with improved logic
        this.attemptContextRestore();
    }
    
    /**
     * Handle WebGL context restoration with validation
     */
    async handleContextRestored(restoreInfo = {}) {
        this._clearRestoreTimers();
        this.restoreAttempts = 0;
        this.gl = this.app?.renderer?.gl || this.gl;
        this.loseContextExt = this.gl?.getExtension?.("WEBGL_lose_context") || this.loseContextExt;
        log.debug("✅ WebGL Context Restored Successfully");
        log.debug("Restore info:", restoreInfo);
        
        // Mark recovery as in progress
        this.recoveryState.isRecovering = true;
        this.recoveryState.recoveryStartTime = Date.now();
        
        try {
            // Update progress notification
            this.updateContextNotification("Restoring WebGL context...", "info");
            
            // Step 1: Validate context health
            const healthCheck = this.checkContextHealth();
            if (!healthCheck.healthy) {
                throw new Error(`Context unhealthy after restoration: ${healthCheck.reason}`);
            }
            
            // Step 2: Re-initialize WebGL state
            await this.reinitializeWebGLState();
            this.updateContextNotification("Reinitializing graphics state...", "info");
            
            // Step 3: Restore context state
            this.restoreContextState();
            
            // Step 4: Reload active atlas textures in place
            await this.reloadTextures((progress) => {
                this.updateContextNotification(`Loading textures... ${Math.round(progress * 100)}%`, "info");
            });
            
            // Step 5: Validate rendering capabilities
            const renderTest = await this.validateRenderingCapabilities();
            if (!renderTest.success) {
                throw new Error(`Rendering validation failed: ${renderTest.reason}`);
            }

            // Rebind stage sprites & invalidate PixiJS v8 render groups before resuming.
            this.onStageRestore?.();
            
            // Step 6: Clear recovery state and resume rendering BEFORE awaiting scene listeners
            // so GameScene can rebuild visible terrain chunks into RenderTextures immediately.
            this.recoveryState.isRecovering = false;
            this.contextLost = false;
            this.resumeRenderingOperations();

            for (const listener of this.restoredListeners) {
                await listener(restoreInfo);
            }
            
            // Success notification
            this.updateContextNotification("WebGL context restored successfully!", "success");
            clearTimeout(this.notificationTimeout);
            this.notificationTimeout = setTimeout(() => this.hideContextNotification(), 3000);
            this.notificationTimeout?.unref?.();
            
            // Dispatch restoration event with details
            if (typeof window !== "undefined" && typeof CustomEvent !== "undefined") {
                const contextRestoredEvent = new CustomEvent("webgl-context-restored", {
                    detail: {
                        restoreInfo,
                        recoveryTime: Date.now() - this.recoveryState.recoveryStartTime,
                        success: true
                    }
                });
                window.dispatchEvent(contextRestoredEvent);
            }
            
            log.debug("🎉 Enhanced context restoration complete");
            
        } catch (error) {
            log.error("❌ Context restoration failed:", error);
            
            // Clear recovery state
            this.recoveryState.isRecovering = false;
            
            // Show error and attempt fallback
            this.updateContextNotification("WebGL restoration failed, attempting fallback...", "error");
            
            // Try fallback or show error
            if (this.restoreAttempts <= this.maxRestoreAttempts) {
                this._clearRestoreTimers();
                this.restoreRetryTimer = setTimeout(() => this.attemptContextRestore(), 2000);
                this.restoreRetryTimer?.unref?.();
            } else {
                this.fallbackToCanvasRenderer();
            }
        }
    }
    
    /**
     * Intelligent context restoration with exponential backoff
     */
    attemptContextRestore() {
        this._clearRestoreTimers();
        if (!this.contextLost || this.isDestroyed) return;
        if (this.restoreAttempts > this.maxRestoreAttempts) {
            log.error("💪 Max context restore attempts exceeded");
            this.updateContextNotification("WebGL restore failed, switching to Canvas mode...", "warning");
            this.restoreRetryTimer = setTimeout(() => this.fallbackToCanvasRenderer(), 2000);
            this.restoreRetryTimer?.unref?.();
            return;
        }
        
        const delay = this.retryDelays[this.restoreAttempts - 1] || this.retryDelays[this.retryDelays.length - 1];
        
        log.debug(`🔄 Attempting context restore (${this.restoreAttempts}/${this.maxRestoreAttempts}) in ${delay}ms`);
        
        // Update user notification
        this.updateContextNotification(
            `Attempting to restore WebGL... (${this.restoreAttempts}/${this.maxRestoreAttempts})`, 
            "info"
        );
        
        // Setup timeout for this restoration attempt
        this.restoreTimeoutTimer = setTimeout(() => {
            if (!this.contextLost || this.isDestroyed) return;
            log.warn(`⏰ Restore attempt ${this.restoreAttempts} timed out`);
            
            if (this.restoreAttempts < this.maxRestoreAttempts) {
                this.restoreAttempts++;
                this.attemptContextRestore();
            } else {
                this.fallbackToCanvasRenderer();
            }
        }, this.recoveryState.recoveryTimeout);
        this.restoreTimeoutTimer?.unref?.();
        
        // Try cached WEBGL_lose_context extension when available; otherwise wait for browser restore.
        this.restoreRetryTimer = setTimeout(() => {
            if (!this.contextLost || this.isDestroyed) return;
            const loseContextExt = this.loseContextExt || this.gl?.getExtension?.("WEBGL_lose_context");
            if (loseContextExt?.restoreContext && (!this.gl?.isContextLost || this.gl.isContextLost())) {
                try {
                    loseContextExt.restoreContext();
                    log.debug(`🔄 Restore context called for attempt ${this.restoreAttempts}`);
                } catch {
                    // Browser restores native GPU resets itself; wait for webglcontextrestored or timeout.
                }
            }
        }, delay);
        this.restoreRetryTimer?.unref?.();
    }
    
    /**
     * Show WebGL error message to user
     */
    showWebGLErrorMessage() {
        if (typeof document === "undefined") return;
        
        const errorDiv = document.createElement("div");
        errorDiv.style.cssText = `
            position: fixed;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%);
            background: rgba(255, 0, 0, 0.9);
            color: white;
            padding: 20px;
            border-radius: 10px;
            font-family: Arial, sans-serif;
            text-align: center;
            z-index: 10000;
        `;
        
        errorDiv.innerHTML = `
            <h3>WebGL Error</h3>
            <p>Your browser or graphics driver has encountered an issue.</p>
            <p>Please try:</p>
            <ul style="text-align: left;">
                <li>Refreshing the page</li>
                <li>Updating your browser</li>
                <li>Updating your graphics drivers</li>
                <li>Disabling browser extensions</li>
            </ul>
            <button onclick="window.location.reload()">Reload Page</button>
        `;
        
        if (document.body) {
            document.body.appendChild(errorDiv);
        }
    }
    
    /**
     * Re-initialize WebGL state after context restoration
     */
    reinitializeWebGLState() {
        if (!this.app || !this.app.renderer) return;
        
        const renderer = this.app.renderer;
        
        // Reconfigure renderer
        if (renderer.background) {
            renderer.background.alpha = 1;
            renderer.background.color = this.app.options?.backgroundColor || 0x1a1a1a;
        }
        
        log.debug("✅ WebGL state reinitialized");
    }
    
    /**
     * Forget the textures held here. PixiJS uploads its own again after a lost context.
     */
    clearTextureCaches() {
        this.textureCache.clear();
        this.texturePool.clear();
        this.pendingTextures.clear();
        
        log.debug("🗑️ Texture caches cleared");
    }
    
    /**
     * Reload critical textures after context restoration
     */
    async reloadTextures(progressCallback = null) {
        log.debug("🔄 Reloading textures...");
        try {
            if (this.textureAtlasManager?.reloadActivePages) {
                const result = await this.textureAtlasManager.reloadActivePages();
                progressCallback?.(1);
                log.debug("✅ Active atlas textures reloaded:", result);
                return result;
            }
            progressCallback?.(1);
            return { reloadedPages: 0, updatedSprites: 0, updatedFrames: 0 };
        } catch (error) {
            log.error("❌ Failed to reload textures:", error);
            throw error;
        }
    }
    
    /**
     * Create a placeholder texture
     */
    async createPlaceholderTexture(key, size) {
        if (typeof document === "undefined") {
            // Return a mock texture for Node.js environment
            return { mock: true, key, size };
        }
        
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = size;
        const ctx = canvas.getContext("2d");
        
        // Create simple colored rectangle
        ctx.fillStyle = "#666666";
        ctx.fillRect(0, 0, size, size);
        ctx.strokeStyle = "#333333";
        ctx.strokeRect(0, 0, size, size);
        
        // Convert to PIXI texture
        const texture = PIXI.Texture.from(canvas);
        this.textureCache.set(key, texture);
        
        return texture;
    }
    
    /**
     * Start memory monitoring
     */
    startMemoryMonitoring() {
        // Store interval ID for cleanup
        this.memoryMonitorInterval = setInterval(() => {
            if (!this.isDestroyed) {
                this.checkMemoryPressure();
            }
        }, 30000); // Check every 30 seconds
        this.memoryMonitorInterval?.unref?.();
        
        log.debug("📊 Memory monitoring started");
    }
    
    /**
     * Check for GPU memory pressure
     */
    checkMemoryPressure() {
        if (!this.gl || this.contextLost) return;
        
        try {
            // Estimate texture memory usage
            let estimatedMemory = 0;
            
            for (const source of this.app.renderer.texture.managedTextures ?? []) {
                if (!source) continue; // already freed
                // Estimate: width * height * 4 bytes (RGBA)
                estimatedMemory += source.pixelWidth * source.pixelHeight * 4;
            }
            
            this.contextStats.textureMemoryUsed = estimatedMemory;
            const memoryMB = estimatedMemory / (1024 * 1024);
            
            // Check thresholds
            if (memoryMB > this.memoryThresholds.critical) {
                log.warn(`🚨 Critical GPU memory usage: ${memoryMB.toFixed(2)}MB`);
                this.handleMemoryPressure("critical");
            } else if (memoryMB > this.memoryThresholds.warning) {
                log.warn(`⚠️ High GPU memory usage: ${memoryMB.toFixed(2)}MB`);
                this.handleMemoryPressure("warning");
            }
            
        } catch (error) {
            log.error("Error checking memory pressure:", error);
        }
    }
    
    /**
     * Handle memory pressure
     */
    handleMemoryPressure(level) {
        log.debug(`🧹 Handling ${level} memory pressure`);
        
        // Free textures that have not been drawn for a while
        this.app?.renderer?.gc?.run();
        
        if (level === "critical") {
            // More aggressive cleanup
            this.forceTextureCleanup();
            
            // Dispatch memory pressure event
            const memoryEvent = new CustomEvent("gpu-memory-pressure", {
                detail: { level, memoryMB: this.contextStats.textureMemoryUsed / (1024 * 1024) }
            });
            if (typeof window !== "undefined") {
                window.dispatchEvent(memoryEvent);
            }
        }
    }
    
    /**
     * Force aggressive texture cleanup
     */
    forceTextureCleanup() {
        log.debug("🧹 Performing aggressive texture cleanup");
        
        // Force garbage collection if available
        if (typeof window !== "undefined" && window.gc && typeof window.gc === "function") {
            window.gc();
        }
        
        // Clear our internal caches
        this.textureCache.clear();
        this.texturePool.clear();
    }
    
    /**
     * Check WebGL context health
     */
    checkContextHealth() {
        if (!this.gl) return { healthy: false, reason: "No WebGL context" };
        
        try {
            // Check if context is lost
            if (this.gl.isContextLost && this.gl.isContextLost()) {
                return { healthy: false, reason: "Context is lost" };
            }

            if (typeof this.gl.getError === "function") {
                const error = this.gl.getError();
                const NO_ERROR = this.gl.NO_ERROR || 0;
                if (error !== NO_ERROR) {
                    return { healthy: false, reason: `WebGL Error: ${error}` };
                }
            }
            
            return { healthy: true };
            
        } catch (error) {
            return { healthy: false, reason: error.message };
        }
    }
    
    /**
     * Get context statistics
     */
    getStats() {
        return {
            ...this.contextStats,
            contextLost: this.contextLost,
            restoreAttempts: this.restoreAttempts,
            health: this.checkContextHealth()
        };
    }
    
    /**
     * Force context loss for testing
     */
    testContextLoss() {
        const loseContextExt = this.loseContextExt || this.gl?.getExtension?.("WEBGL_lose_context");
        if (loseContextExt?.loseContext) {
            loseContextExt.loseContext();
            log.debug("🧪 Context loss triggered for testing");
        }
    }
    
    /**
     * Capture and store current WebGL context state
     */
    captureContextState() {
        if (!this.gl || typeof this.gl.getParameter !== "function") return;
        
        const gl = this.gl;
        
        try {
            // Store viewport state
            const viewport = gl.getParameter(gl.VIEWPORT);
            if (viewport && viewport.length >= 4) {
                this.contextState.viewport = {
                    x: viewport[0],
                    y: viewport[1],
                    width: viewport[2],
                    height: viewport[3]
                };
            }
            
            // Store clear color
            const clearColor = gl.getParameter(gl.COLOR_CLEAR_VALUE);
            if (clearColor && clearColor.length >= 4) {
                this.contextState.clearColor = clearColor;
            }
            
            // Store blend mode
            this.contextState.blendMode = {
                enabled: gl.getParameter(gl.BLEND),
                srcRGB: gl.getParameter(gl.BLEND_SRC_RGB),
                dstRGB: gl.getParameter(gl.BLEND_DST_RGB),
                srcAlpha: gl.getParameter(gl.BLEND_SRC_ALPHA),
                dstAlpha: gl.getParameter(gl.BLEND_DST_ALPHA)
            };
            
            log.debug("📸 WebGL context state captured");
            
        } catch (error) {
            log.warn("Error capturing context state:", error);
        }
    }
    
    /**
     * Validate WebGL extensions and setup fallbacks
     */
    validateExtensions() {
        if (!this.gl) return;
        
        const gl = this.gl;
        
        // Check required extensions
        this.extensions.required.forEach(ext => {
            const supported = gl.getExtension(ext) !== null;
            this.extensions.supported.set(ext, supported);
            
            if (!supported) {
                log.warn(`⚠️ Required extension ${ext} not supported`);
            }
        });
        
        // Check optional extensions with fallbacks
        this.extensions.optional.forEach(ext => {
            const supported = gl.getExtension(ext) !== null;
            this.extensions.supported.set(ext, supported);
            
            if (supported) {
                log.debug(`✅ Optional extension ${ext} available`);
            } else {
                log.debug(`ℹ️ Optional extension ${ext} not available - fallback will be used`);
            }
        });
        
        // Setup specific fallbacks
        if (!this.extensions.supported.get("EXT_texture_filter_anisotropic")) {
            this.extensions.fallbacks.set("anisotropic_filtering", "disabled");
        }
        
        if (!this.extensions.supported.get("WEBGL_compressed_texture_s3tc")) {
            this.extensions.fallbacks.set("texture_compression", "uncompressed");
        }
    }
    
    /**
     * Show context loss notification to user
     */
    showContextLossNotification() {
        if (!this.notificationState.showUserFeedback) return;
        
        const notification = this.createNotificationElement();
        notification.innerHTML = `
            <div class="context-notification-content">
                <div class="notification-icon">⚠️</div>
                <div class="notification-text">
                    <strong>Graphics Issue Detected</strong><br>
                    Attempting to restore WebGL context...
                </div>
                <div class="notification-progress">
                    <div class="progress-bar">
                        <div class="progress-fill"></div>
                    </div>
                </div>
            </div>
        `;
        
        this.notificationState.currentNotification = notification;
        if (document.body) {
            document.body.appendChild(notification);
        }
    }
    
    /**
     * Update context notification with progress
     */
    updateContextNotification(message, type = "info") {
        if (!this.notificationState.showUserFeedback) return;
        if (!this.notificationState.currentNotification) {
            this.showContextLossNotification();
        }
        
        const notification = this.notificationState.currentNotification;
        if (!notification || typeof notification.querySelector !== "function") return;
        const textElement = notification.querySelector(".notification-text");
        const iconElement = notification.querySelector(".notification-icon");
        
        if (textElement) {
            textElement.innerHTML = `<strong>${this.getNotificationTitle(type)}</strong><br>${message}`;
        }
        
        if (iconElement) {
            iconElement.textContent = this.getNotificationIcon(type);
        }
        
        // Update notification styling based on type
        notification.className = `context-notification ${type}`;
    }
    
    /**
     * Hide context notification
     */
    hideContextNotification() {
        if (this.notificationState.currentNotification) {
            this.notificationState.currentNotification.remove();
            this.notificationState.currentNotification = null;
        }
    }
    
    /**
     * Create notification DOM element
     */
    createNotificationElement() {
        if (typeof document === "undefined") {
            return { mock: true };
        }
        
        const notification = document.createElement("div");
        notification.className = "context-notification info";
        notification.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            background: rgba(0, 0, 0, 0.9);
            color: white;
            padding: 15px;
            border-radius: 8px;
            font-family: Arial, sans-serif;
            font-size: 14px;
            z-index: 10000;
            max-width: 300px;
            box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
            border-left: 4px solid #2196F3;
        `;
        return notification;
    }
    
    /**
     * Get notification title based on type
     */
    getNotificationTitle(type) {
        switch (type) {
        case "error": return "Graphics Error";
        case "warning": return "Graphics Warning";
        case "success": return "Graphics Restored";
        default: return "Graphics Status";
        }
    }
    
    /**
     * Get notification icon based on type
     */
    getNotificationIcon(type) {
        switch (type) {
        case "error": return "❌";
        case "warning": return "⚠️";
        case "success": return "✅";
        default: return "ℹ️";
        }
    }
    
    /**
     * Pause rendering operations gracefully
     */
    pauseRenderingOperations() {
        if (this.app && this.app.ticker) {
            this.app.ticker.stop();
            log.debug("⏸️ Rendering operations paused");
        }
    }
    
    /**
     * Resume rendering operations
     */
    resumeRenderingOperations() {
        if (this.app && this.app.ticker && !this.app.ticker.started) {
            this.app.ticker.start();
            log.debug("▶️ Rendering operations resumed");
        }
    }
    
    /**
     * Preserve current game state during context loss
     */
    preserveGameState() {
        // This would typically save current game state to localStorage
        // or send it to a server. For now, we'll just log it.
        log.debug("💾 Game state preservation (placeholder)");
        
        // Example of what could be preserved:
        const gameState = {
            timestamp: Date.now(),
            contextLossCount: this.restoreAttempts,
            // Add actual game state here
        };
        
        // Save to localStorage if available (browser environment)
        if (typeof localStorage !== "undefined") {
            localStorage.setItem("webgl_recovery_state", JSON.stringify(gameState));
        }
    }
    
    /**
     * Restore context state after successful restoration
     */
    restoreContextState() {
        if (!this.gl) return;
        
        const gl = this.gl;
        
        try {
            // Restore viewport
            const vp = this.contextState.viewport;
            if (vp && typeof gl.viewport === "function") {
                gl.viewport(vp.x, vp.y, vp.width, vp.height);
            }
            
            // Restore clear color
            const cc = this.contextState.clearColor;
            if (cc && cc.length >= 4 && typeof gl.clearColor === "function") {
                gl.clearColor(cc[0], cc[1], cc[2], cc[3]);
            }
            
            // Restore blend state
            const blend = this.contextState.blendMode;
            if (blend && typeof gl.enable === "function" && typeof gl.disable === "function") {
                if (blend.enabled) {
                    gl.enable(gl.BLEND);
                    if (typeof gl.blendFuncSeparate === "function") {
                        gl.blendFuncSeparate(blend.srcRGB, blend.dstRGB, blend.srcAlpha, blend.dstAlpha);
                    }
                } else {
                    gl.disable(gl.BLEND);
                }
            }
            
            log.debug("🔄 WebGL context state restored");
            
        } catch (error) {
            log.warn("Error restoring context state:", error);
        }
    }
    
    /**
     * Validate rendering capabilities directly on the restored WebGL context.
     */
    async validateRenderingCapabilities() {
        if (!this.gl) {
            return { success: false, reason: "No WebGL context available" };
        }
        
        const gl = this.gl;
        
        try {
            if (gl.isContextLost && gl.isContextLost()) {
                return { success: false, reason: "Context is still lost" };
            }

            if (typeof gl.createTexture === "function" && typeof gl.deleteTexture === "function") {
                const texture = gl.createTexture();
                if (!texture) {
                    return { success: false, reason: "Texture creation failed" };
                }
                gl.deleteTexture(texture);
            }

            if (typeof gl.createBuffer === "function" && typeof gl.deleteBuffer === "function") {
                const buffer = gl.createBuffer();
                if (!buffer) {
                    return { success: false, reason: "Buffer creation failed" };
                }
                gl.deleteBuffer(buffer);
            }
            
            log.debug("✅ Rendering capabilities validated");
            return { success: true };
            
        } catch (error) {
            return { success: false, reason: `Validation error: ${error.message}` };
        }
    }
    
    /**
     * Start periodic health monitoring
     */
    startHealthMonitoring() {
        this.healthMonitorInterval = setInterval(() => {
            if (this.isDestroyed) return;
            const health = this.checkContextHealth();
            if (!health.healthy && !this.contextLost) {
                log.warn("⚠️ Context health check failed:", health.reason);
                
                if (typeof window !== "undefined" && typeof CustomEvent !== "undefined") {
                    const warningEvent = new CustomEvent("webgl-health-warning", {
                        detail: health
                    });
                    window.dispatchEvent(warningEvent);
                }
            }
        }, 10000); // Check every 10 seconds
        this.healthMonitorInterval?.unref?.();
        
        log.debug("🏥 WebGL health monitoring started");
    }
    
    /**
     * Enhanced Canvas fallback with better integration
     */
    async fallbackToCanvasRenderer() {
        log.warn("⚠️ Falling back to Canvas renderer");
        
        this.updateContextNotification("Switching to Canvas renderer for stability...", "warning");
        
        try {
            // Create new PIXI app with Canvas renderer
            const canvasOptions = {
                width: this.app.screen.width,
                height: this.app.screen.height,
                backgroundColor: this.app.renderer.background?.color ?? 0x1a1a1a,
                preference: "canvas",
                resolution: Math.min(this.app.renderer.resolution || 1, 2), // Limit resolution for performance
                antialias: false // Disable for better Canvas performance
            };
            
            const canvasApp = new PIXI.Application();
            await canvasApp.init(canvasOptions);
            
            // Transfer the stage content to new Canvas renderer
            const oldStage = this.app.stage;
            const newStage = canvasApp.stage;
            
            // Move children from old stage to new stage
            while (oldStage.children.length > 0) {
                const child = oldStage.removeChildAt(0);
                newStage.addChild(child);
            }
            
            // Replace the renderer in the DOM
            const oldCanvas = this.app.canvas;
            const newCanvas = canvasApp.canvas;
            
            if (oldCanvas.parentNode) {
                oldCanvas.parentNode.replaceChild(newCanvas, oldCanvas);
            }
            
            // Update application references
            this.app = canvasApp;
            this.canvas = newCanvas;
            this.gl = null; // No WebGL in Canvas mode
            this.fallbackMode = true;
            
            // Success notification
            this.updateContextNotification("Successfully switched to Canvas mode", "success");
            setTimeout(() => this.hideContextNotification(), 5000);
            
            // Dispatch fallback event
            const fallbackEvent = new CustomEvent("webgl-fallback-canvas", {
                detail: {
                    reason: "context_loss_recovery_failed",
                    canvasOptions
                }
            });
            if (typeof window !== "undefined") {
                window.dispatchEvent(fallbackEvent);
            }
            
            log.debug("✅ Successfully switched to Canvas renderer");
            
        } catch (error) {
            log.error("💀 Canvas fallback failed:", error);
            
            // Show critical error
            this.updateContextNotification("Graphics system failure. Please reload the page.", "error");
            
            // Last resort - show error message
            this.showWebGLErrorMessage();
        }
    }
    
    /**
     * Destroy and cleanup
     */
    destroy() {
        if (this.isDestroyed) {
            log.warn("WebGLContextManager already destroyed");
            return;
        }
        
        log.debug("🗑️ Destroying WebGL Context Manager...");
        
        this.isDestroyed = true;
        
        // Remove event listeners with proper handlers
        if (this.canvas) {
            if (this.contextLostHandler) {
                this.canvas.removeEventListener("webglcontextlost", this.contextLostHandler);
            }
            if (this.contextRestoredHandler) {
                this.canvas.removeEventListener("webglcontextrestored", this.contextRestoredHandler);
            }
        }
        
        // Clear memory monitoring interval
        if (this.memoryMonitorInterval) {
            clearInterval(this.memoryMonitorInterval);
            this.memoryMonitorInterval = null;
        }
        
        // Clear health monitoring interval (if exists)
        if (this.healthMonitorInterval) {
            clearInterval(this.healthMonitorInterval);
            this.healthMonitorInterval = null;
        }
        
        // Clear texture caches
        this.clearTextureCaches();
        
        // Clear recovery and notification timeouts
        this._clearRestoreTimers();
        if (this.notificationTimeout) {
            clearTimeout(this.notificationTimeout);
            this.notificationTimeout = null;
        }
        this.hideContextNotification();
        this.lostListeners.clear();
        this.restoredListeners.clear();
        
        // Clear references
        this.canvas = null;
        this.gl = null;
        this.app = null;
        this.loseContextExt = null;
        this.textureAtlasManager = null;
        this.onStageRestore = null;
        this.contextLostHandler = null;
        this.contextRestoredHandler = null;
        
        log.debug("✅ WebGL Context Manager destroyed successfully");
    }
}