/**
 * World-space animated water surface rendered beneath chunked ground textures (M29).
 *
 * Uses a single PixiJS v8 quad mesh + custom GLSL shader driven by the match
 * clock so water ripples and shore foam animate smoothly across seas, rivers,
 * and beaches with zero chunk redraws, zero 48x48 grid tiling, and pixel-exact
 * shoreline edges (via cached inverse `water-shore` erase masks).
 */

import * as PIXI from "pixi.js";
import {
    WATER_MACRO_GRID,
    WATER_MACRO_PX,
    WATER_TILE_PX,
    classifyWaterBodiesAndShoreField,
    computeWaterShoreEraseAlpha,
    getWaterPaletteRgb
} from "./waterMath.js";

const WATER_VERT = `
    in vec2 aPosition;
    in vec2 aUV;

    uniform mat3 uProjectionMatrix;
    uniform mat3 uWorldTransformMatrix;
    uniform vec4 uWorldColorAlpha;
    uniform mat3 uTransformMatrix;
    uniform vec4 uColor;

    out vec2 vWorldPos;
    out vec2 vUV;
    out vec4 vColor;

    void main(void) {
        vWorldPos = aPosition;
        vUV = aUV;
        vColor = uColor * uWorldColorAlpha;
        mat3 mvp = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix;
        gl_Position = vec4((mvp * vec3(aPosition, 1.0)).xy, 0.0, 1.0);
    }
`;

/**
 * Multi-octave world-space wave field using frequencies coprime to 48px
 * (wavelengths ~67px, ~113px, ~181px, ~283px) rotated at non-orthogonal angles
 * so neither a square tile grid nor obvious wave repeats appear at 50% zoom.
 */
const WATER_FRAG = `
    precision highp float;

    in vec2 vWorldPos;
    in vec2 vUV;
    in vec4 vColor;

    uniform sampler2D uShoreField;
    uniform float uTime;
    uniform vec2 uMapSize;
    uniform float uTileSize;
    uniform vec3 uShallowColor;
    uniform vec3 uDeepColor;
    uniform vec3 uMidColor;
    uniform vec3 uCrestColor;
    uniform vec3 uFoamColor;
    uniform vec2 uWindDir;
    uniform float uWindSpeed;

    out vec4 finalColor;

    float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
    }

    float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
    }

    void main(void) {
        vec2 uv = clamp(vWorldPos / max(uMapSize, vec2(1.0)), 0.0, 1.0);
        vec4 shore = texture(uShoreField, uv);
        float shoreProx = shore.r;
        float cadence = clamp((shore.g - 0.38) / 0.62, 0.0, 1.0); // 0 = river, 1 = sea
        float phaseOff = shore.b * 6.2831853;

        float windBoost = 0.85 + 0.45 * clamp(uWindSpeed, 0.0, 1.0);
        vec2 wDir = normalize(length(uWindDir) > 0.001 ? uWindDir : vec2(0.86, 0.51));
        float t = uTime * (0.42 + 0.42 * cadence) * windBoost;

        // Broad non-repeating water depth & current drift (scales coprime to 48px tile size)
        vec2 broadP = vWorldPos / vec2(197.0, 163.0) + wDir * t * 0.08;
        float broad = vnoise(broadP) * 0.65 + vnoise(vWorldPos / vec2(107.0, 89.0) - vec2(t * 0.07, -t * 0.05)) * 0.35;

        // Two overlapping subtle swell bands (elongated horizontally for oblique 3/4 RTS look)
        vec2 swellCoord = vWorldPos + vec2(sin(vWorldPos.y / 113.0 + t * 0.45) * 18.0, cos(vWorldPos.x / 137.0 - t * 0.38) * 10.0);
        float swellA = sin(dot(swellCoord, vec2(0.16, 0.98)) * (6.2831853 / 83.0) - t * 0.72 + phaseOff * 0.25);
        float swellB = sin(dot(swellCoord, vec2(-0.22, 0.97)) * (6.2831853 / 127.0) + t * 0.54 - broad * 2.1);
        float swell = (swellA * 0.55 + swellB * 0.45) * 0.5 + 0.5;

        // Base water shading: smooth Euclidean coastal shelf blended with M46 discrete depth (DS15 §4)
        float rawDepth = shore.a > 0.01 ? clamp((shore.a - 0.3333) / 0.6667, 0.0, 1.0) : 0.0;
        float shelfT = smoothstep(0.0, 0.92, 1.0 - shoreProx);
        float depthT = clamp(mix(shelfT, rawDepth, 0.28) + (broad - 0.5) * 0.14, 0.0, 1.0);
        vec3 col = depthT < 0.52
            ? mix(uShallowColor, uMidColor, smoothstep(0.0, 0.52, depthT))
            : mix(uMidColor, uDeepColor, smoothstep(0.52, 1.0, depthT));
        // Subtle sandbank/seabed warmth bleeding through shallow water
        col = mix(col, uShallowColor, smoothstep(0.45, 0.96, shoreProx) * 0.20);
        // Gentle moving caustic tint from broad swells
        col = mix(col, uCrestColor, (swell - 0.5) * 0.12 + (broad - 0.5) * 0.08);

        // Crisp elongated horizontal wavelet glints (DS15 §4 short light waves, zero blobby dots)
        vec2 rippleP1 = vWorldPos / vec2(58.0, 14.0) + vec2(t * 0.26, t * 0.08);
        vec2 rippleP2 = vWorldPos / vec2(39.0, 11.0) - vec2(t * 0.21, -t * 0.06) + vec2(17.3, 9.1);
        float r1 = vnoise(rippleP1);
        float r2 = vnoise(rippleP2);
        float crestLong = smoothstep(0.70, 0.92, r1 * 0.65 + swell * 0.35)
                        * smoothstep(0.42, 0.82, sin(vWorldPos.y * (6.2831853 / 31.0) + r2 * 4.2 - t * 1.15) * 0.5 + 0.5);
        float crestFine = smoothstep(0.77, 0.95, r2 * 0.72 + (1.0 - swell) * 0.28);
        float glintMask = clamp(crestLong * 0.55 + crestFine * 0.35, 0.0, 1.0);
        float glintAmt = glintMask * glintMask * (0.55 + 0.45 * cadence);
        vec3 glintColor = mix(uCrestColor, uFoamColor, 0.32 * glintMask);
        col = mix(col, glintColor, glintAmt * 0.58);

        // Organic broken shore foam: soft lapping wash visible along beaches & banks
        float foamSpeed = mix(0.42, 1.0, cadence);
        float froth = vnoise(vWorldPos / vec2(23.0, 19.0) + vec2(uTime * 0.14 * foamSpeed, -uTime * 0.09 * foamSpeed));
        float warpShore = shoreProx + (froth - 0.5) * 0.18 + (broad - 0.5) * 0.08;
        float lapWave = sin(uTime * foamSpeed * 1.25 + phaseOff * 1.6 + froth * 2.4 + (1.0 - warpShore) * 11.5);
        float surfWash = smoothstep(0.48, 0.88, warpShore)
                       * smoothstep(0.20, 0.88, lapWave * 0.5 + 0.5)
                       * smoothstep(0.25, 0.75, froth);
        float bankLip = smoothstep(0.72, 0.93, warpShore) * (0.45 + 0.45 * froth);
        float foam = clamp(surfWash * 0.68 + bankLip * 0.58, 0.0, 1.0);
        col = mix(col, uFoamColor, foam * mix(0.42, 0.65, cadence));

        // Premultiplied output multiplied by mesh tint (day/night cycle)
        finalColor = vec4(col * vColor.rgb, 1.0) * vColor.a;
    }
`;

const cutoutCache = new Map();

/**
 * Lazily generate and cache the inverse-alpha erase cutout textures for
 * `water` (index `"solid"`) and `water-shore` (`edgeVersion` frames 0..16*v-1).
 *
 * Returns `null` safely in non-DOM/mocked test environments.
 */
export function getWaterCutoutTextures(versionCount = 3) {
    if (
        typeof document === "undefined"
        || typeof PIXI.CanvasSource !== "function"
        || typeof PIXI.Rectangle !== "function"
    ) {
        return null;
    }
    const versions = Math.max(1, versionCount | 0);
    if (cutoutCache.has(versions)) return cutoutCache.get(versions);

    const sample = document.createElement("canvas");
    const ctx = sample.getContext?.("2d");
    if (!ctx || typeof ctx.fillRect !== "function") {
        return null;
    }

    const totalShoreFrames = versions * 16;
    const cols = 16;
    const rows = versions + 1; // row 0..versions-1 = water-shore masks; last row col 0 = solid erase
    sample.width = cols * WATER_TILE_PX;
    sample.height = rows * WATER_TILE_PX;
    ctx.clearRect(0, 0, sample.width, sample.height);

    // Draw each exact inverse water-shore mask matching scripts/art/terrainTiles.js
    for (let v = 0; v < versions; v++) {
        for (let mask = 0; mask < 16; mask++) {
            const ox = mask * WATER_TILE_PX;
            const oy = v * WATER_TILE_PX;
            for (let cy = 0; cy < WATER_MACRO_GRID; cy++) {
                const tv = (cy + 0.5) / WATER_MACRO_GRID;
                for (let cx = 0; cx < WATER_MACRO_GRID; cx++) {
                    const tu = (cx + 0.5) / WATER_MACRO_GRID;
                    const eraseAlpha = computeWaterShoreEraseAlpha(tu, tv, mask, v);
                    if (eraseAlpha <= 0.002) continue;
                    ctx.fillStyle = `rgba(0,0,0,${eraseAlpha.toFixed(4)})`;
                    ctx.fillRect(ox + cx * WATER_MACRO_PX, oy + cy * WATER_MACRO_PX, WATER_MACRO_PX, WATER_MACRO_PX);
                }
            }
        }
    }

    // Solid black tile on the last row col 0 for full water erasure
    const solidX = 0;
    const solidY = versions * WATER_TILE_PX;
    ctx.fillStyle = "rgba(0,0,0,1)";
    ctx.fillRect(solidX, solidY, WATER_TILE_PX, WATER_TILE_PX);

    const source = new PIXI.CanvasSource({ resource: sample, scaleMode: "linear" });
    const shoreFrames = new Array(totalShoreFrames);
    for (let i = 0; i < totalShoreFrames; i++) {
        const mask = i & 15;
        const v = i >> 4;
        shoreFrames[i] = new PIXI.Texture({
            source,
            frame: new PIXI.Rectangle(mask * WATER_TILE_PX, v * WATER_TILE_PX, WATER_TILE_PX, WATER_TILE_PX)
        });
    }
    const solid = new PIXI.Texture({
        source,
        frame: new PIXI.Rectangle(solidX, solidY, WATER_TILE_PX, WATER_TILE_PX)
    });
    const entry = { source, solid, shoreFrames, versions };
    cutoutCache.set(versions, entry);
    return entry;
}

/**
 * Single animated water layer placed directly underneath cached ground chunks.
 * Advancing time updates only one float uniform (`uTime`) — never triggers any
 * ground chunk rebuild.
 */
export class WaterSurface {
    constructor(grid, options = {}) {
        this.grid = grid || null;
        this.biome = options.biome || grid?.biome || "temperate";
        this.animated = options.animated !== false;
        this.tint = options.tint ?? 0xffffff;
        this.wind = options.wind || null;
        this.timeSeconds = 0;
        this.shoreField = null;
        this.shoreTexture = null;
        this.shoreSource = null;
        this.geometry = null;
        this.uniforms = null;
        this.shader = null;
        this.mesh = null;
        this.destroyed = false;
        this.lastViewport = null;

        this.container = new PIXI.Container();
        this.container.label = "animated-water";
        this.container.visible = this.animated;

        this._canRenderMesh = typeof PIXI.Mesh === "function"
            && typeof PIXI.MeshGeometry === "function"
            && typeof PIXI.Shader?.from === "function"
            && typeof PIXI.UniformGroup === "function"
            && typeof PIXI.BufferImageSource === "function";

        this.setMap(grid, options.cornerGrid || null);
    }

    _buildMeshIfNeeded() {
        if (this.mesh || !this._canRenderMesh || !this.grid) return;
        const pal = getWaterPaletteRgb(this.biome);
        const w = Math.max(1, this.grid.width * this.grid.tileSize);
        const h = Math.max(1, this.grid.height * this.grid.tileSize);

        this.geometry = new PIXI.MeshGeometry({
            positions: new Float32Array([0, 0, w, 0, w, h, 0, h]),
            uvs: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]),
            indices: new Uint32Array([0, 1, 2, 0, 2, 3])
        });

        this.uniforms = new PIXI.UniformGroup({
            uTime: { value: this.timeSeconds, type: "f32" },
            uMapSize: { value: new Float32Array([w, h]), type: "vec2<f32>" },
            uTileSize: { value: this.grid.tileSize || WATER_TILE_PX, type: "f32" },
            uShallowColor: { value: new Float32Array(pal.shallow), type: "vec3<f32>" },
            uDeepColor: { value: new Float32Array(pal.deep), type: "vec3<f32>" },
            uMidColor: { value: new Float32Array(pal.mid), type: "vec3<f32>" },
            uCrestColor: { value: new Float32Array(pal.crest), type: "vec3<f32>" },
            uFoamColor: { value: new Float32Array(pal.foam), type: "vec3<f32>" },
            uWindDir: { value: new Float32Array([0.86, 0.51]), type: "vec2<f32>" },
            uWindSpeed: { value: 0.35, type: "f32" }
        });

        this._uploadShoreTexture();

        this.shader = PIXI.Shader.from({
            gl: { vertex: WATER_VERT, fragment: WATER_FRAG },
            resources: {
                waterUniforms: this.uniforms,
                uShoreField: this.shoreSource,
                uSampler: this.shoreSource.style
            }
        });

        this.mesh = new PIXI.Mesh({ geometry: this.geometry, shader: this.shader });
        this.mesh.tint = this.tint;
        this.container.addChild(this.mesh);
        this.setWind(this.wind);
        if (this.lastViewport) this.updateViewport(this.lastViewport);
    }

    _uploadShoreTexture() {
        if (!this._canRenderMesh || !this.shoreField) return;
        const { data, width, height } = this.shoreField;
        const prevSource = this.shoreSource;
        const nextSource = new PIXI.BufferImageSource({
            resource: data,
            width,
            height,
            format: "rgba8unorm",
            scaleMode: "linear",
            addressMode: "clamp-to-edge"
        });
        this.shoreSource = nextSource;
        // Rebind shader resources BEFORE destroying the previous GPU source (avoids PixiJS BindGroup warning)
        if (this.shader?.resources) {
            this.shader.resources.uShoreField = nextSource;
            this.shader.resources.uSampler = nextSource.style;
        }
        if (prevSource && prevSource !== nextSource) {
            prevSource.destroy();
        }
    }

    setMap(grid, cornerGrid = null) {
        this.grid = grid || null;
        if (!grid) {
            this.shoreField = null;
            return;
        }
        this.shoreField = classifyWaterBodiesAndShoreField(grid, cornerGrid);
        if (this.uniforms) {
            const w = Math.max(1, grid.width * grid.tileSize);
            const h = Math.max(1, grid.height * grid.tileSize);
            this.uniforms.uniforms.uMapSize[0] = w;
            this.uniforms.uniforms.uMapSize[1] = h;
            this.uniforms.uniforms.uTileSize = grid.tileSize || WATER_TILE_PX;
            this.uniforms.update?.();
        }
        this._buildMeshIfNeeded();
        if (this.mesh) {
            this._uploadShoreTexture();
            if (this.lastViewport) this.updateViewport(this.lastViewport);
        }
    }

    updateShoreField(cornerGrid = null) {
        if (!this.grid) return;
        this.shoreField = classifyWaterBodiesAndShoreField(this.grid, cornerGrid);
        if (this.mesh) this._uploadShoreTexture();
    }

    setBiome(biome) {
        this.biome = biome || "temperate";
        if (!this.uniforms) return;
        const pal = getWaterPaletteRgb(this.biome);
        this.uniforms.uniforms.uShallowColor.set(pal.shallow);
        this.uniforms.uniforms.uDeepColor.set(pal.deep);
        this.uniforms.uniforms.uMidColor.set(pal.mid);
        this.uniforms.uniforms.uCrestColor.set(pal.crest);
        this.uniforms.uniforms.uFoamColor.set(pal.foam);
        this.uniforms.update?.();
    }

    setTint(tint = 0xffffff) {
        this.tint = tint;
        if (this.mesh) this.mesh.tint = tint;
    }

    setWind(wind) {
        this.wind = wind || null;
        if (!this.uniforms) return;
        const vx = wind?.vx ?? 0.86;
        const vy = wind?.vy ?? 0.51;
        const len = Math.hypot(vx, vy);
        this.uniforms.uniforms.uWindDir[0] = len > 0.001 ? vx / len : 0.86;
        this.uniforms.uniforms.uWindDir[1] = len > 0.001 ? vy / len : 0.51;
        this.uniforms.uniforms.uWindSpeed = Math.max(0, Math.min(1, len || 0.35));
        this.uniforms.update?.();
    }

    setAnimated(animated) {
        this.animated = Boolean(animated);
        if (this.container) {
            this.container.visible = this.animated && Boolean(this.shoreField?.waterCorners > 0);
        }
    }

    /** Set exact simulation time in seconds (ideal for interpolated 60 FPS match rendering). */
    setTime(seconds) {
        if (!this.animated || !Number.isFinite(seconds)) return;
        this.timeSeconds = seconds;
        if (this.uniforms) {
            this.uniforms.uniforms.uTime = this.timeSeconds;
            this.uniforms.update?.();
        }
    }

    /** Advance water clock by `dtSeconds` unless paused or disabled. */
    advance(dtSeconds, { paused = false } = {}) {
        if (paused || !this.animated || !Number.isFinite(dtSeconds) || dtSeconds <= 0) return;
        this.setTime(this.timeSeconds + dtSeconds);
    }

    /** Fit the single world-space quad tightly to the camera viewport. */
    updateViewport(viewport) {
        this.lastViewport = viewport || null;
        if (this.container) {
            this.container.visible = this.animated && Boolean(this.shoreField?.waterCorners > 0);
        }
        if (!this.geometry || !this.grid || !viewport) return;
        const mapW = this.grid.width * this.grid.tileSize;
        const mapH = this.grid.height * this.grid.tileSize;
        const pad = this.grid.tileSize;
        const x0 = Math.max(0, viewport.x - pad);
        const y0 = Math.max(0, viewport.y - pad);
        const x1 = Math.min(mapW, viewport.x + viewport.width + pad);
        const y1 = Math.min(mapH, viewport.y + viewport.height + pad);
        if (x1 <= x0 || y1 <= y0) return;

        const pos = this.geometry.positions;
        if (pos && pos.length >= 8) {
            pos[0] = x0; pos[1] = y0;
            pos[2] = x1; pos[3] = y0;
            pos[4] = x1; pos[5] = y1;
            pos[6] = x0; pos[7] = y1;
            this.geometry.getBuffer?.("aPosition")?.update?.();
        }
        const uvs = this.geometry.uvs;
        if (uvs && uvs.length >= 8) {
            uvs[0] = x0 / mapW; uvs[1] = y0 / mapH;
            uvs[2] = x1 / mapW; uvs[3] = y0 / mapH;
            uvs[4] = x1 / mapW; uvs[5] = y1 / mapH;
            uvs[6] = x0 / mapW; uvs[7] = y1 / mapH;
            this.geometry.getBuffer?.("aUV")?.update?.();
        }
    }

    restoreAfterContextLoss() {
        if (this.destroyed || !this.grid) return;
        if (this.mesh) {
            this._uploadShoreTexture();
            if (this.lastViewport) this.updateViewport(this.lastViewport);
        }
    }

    destroy() {
        if (this.destroyed) return;
        this.destroyed = true;
        this.mesh?.destroy?.();
        this.shader?.destroy?.(false);
        this.geometry?.destroy?.();
        this.shoreSource?.destroy?.();
        this.container?.destroy?.({ children: true });
        this.mesh = null;
        this.shader = null;
        this.geometry = null;
        this.uniforms = null;
        this.shoreSource = null;
        this.container = null;
        this.grid = null;
        this.shoreField = null;
    }
}
