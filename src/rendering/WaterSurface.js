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
    BANK_MASKS,
    NOISE_CELLS,
    WATER_MACRO_GRID,
    WATER_MACRO_PX,
    WATER_TILE_PX,
    buildNoisePicture,
    classifyWaterBodiesAndShoreField,
    computeBankEraseAlpha,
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
 * Waves in world space: three trains around the direction of the wind, bent by slow noise, so that neither the grid
 * of the map nor a repeat shows at 50% zoom.
 */
const WATER_FRAG = `
    precision highp float;

    in vec2 vWorldPos;
    in vec2 vUV;
    in vec4 vColor;

    uniform sampler2D uShoreField;
    uniform sampler2D uNoise;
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
    uniform vec4 uSeeps[8]; // middle and half size of each oil seep in sight, in world pixels; size 0 = none

    out vec4 finalColor;

    float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
    }

    float vnoise(vec2 p) {
        return texture(uNoise, p / ${NOISE_CELLS.toFixed(1)}).r;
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

        // Broad patches that drift with the wind, and a slow bend of the waves, so that no crest runs straight or far
        vec2 drift = wDir * t;
        float broad = vnoise(vWorldPos / vec2(197.0, 163.0) - drift * 0.08) * 0.65
                    + vnoise(vWorldPos / vec2(107.0, 89.0) - drift * 0.07 + 7.7) * 0.35;
        float bend = vnoise(vWorldPos / vec2(71.0, 53.0) - drift * 0.11 + 31.4);

        // Depth is one slope (M96). Slow noise that stays in place makes its edge uneven, like a seabed
        float bed = vnoise(vWorldPos / 311.0) * 0.6 + vnoise(vWorldPos / 127.0 + 5.3) * 0.4;
        float rawDepth = clamp((shore.a - 0.3333) / 0.6667, 0.0, 1.0);
        float depthT = clamp(rawDepth + (bed - 0.5) * 0.55 * smoothstep(0.0, 0.25, rawDepth), 0.0, 1.0);
        vec3 col = depthT < 0.5
            ? mix(uShallowColor, uMidColor, depthT * 2.0)
            : mix(uMidColor, uDeepColor, depthT * 2.0 - 1.0);
        // In the shallows the ground shows through: pale banks and darker weed that stay where they are
        float clear = 1.0 - smoothstep(0.0, 0.42, rawDepth);
        float seabed = vnoise(vWorldPos / vec2(83.0, 61.0) + 11.9) * 0.6 + bed * 0.4;
        col *= 1.0 + (seabed - 0.5) * 0.34 * clear;

        // Oil that seeps from the seabed (M110): a ragged dark patch in the water, drawn out a little by the wind
        float oil = 0.0;
        vec2 oilAt = vec2(0.0);
        for (int i = 0; i < 8; i++) {
            if (uSeeps[i].z <= 0.0) break;
            vec2 from = vWorldPos - uSeeps[i].xy;
            float downwind = dot(from, wDir) / uSeeps[i].z;
            if (abs(downwind) > 2.0 || dot(from, from) > uSeeps[i].z * uSeeps[i].z * 4.0) continue;
            float ragged = vnoise(vWorldPos / vec2(41.0, 33.0) - drift * 0.05) * 0.6 + vnoise(vWorldPos / 15.0 + 2.7) * 0.25;
            float away = length(from / uSeeps[i].zw) * (1.0 - 0.18 * clamp(downwind, -1.0, 1.0)) + (ragged - 0.42) * 0.95;
            float here = 1.0 - smoothstep(0.45, 1.0, away);
            if (here > oil) { oil = here; oilAt = from; }
        }
        col = mix(col, vec3(0.045, 0.043, 0.04), oil * 0.78);

        // Waves that run with the wind. Each has a side to the light (upper left) and a side away from it
        vec2 seen = vec2(vWorldPos.x, vWorldPos.y * 1.45);
        vec2 side = vec2(-wDir.y, wDir.x);
        vec2 dirA = normalize(wDir + side * 0.22);
        vec2 dirB = normalize(wDir - side * 0.47);
        vec2 dirC = normalize(wDir + side * 0.81);
        float far = (broad - 0.5) * 7.0;
        float near = (bend - 0.5) * 5.2;
        float a = dot(seen, dirA) * (6.2831853 / 97.0) - t * 1.2 + far + near;
        float b = dot(seen, dirB) * (6.2831853 / 61.0) - t * 1.5 - (far + near) * 0.8;
        float c = dot(seen, dirC) * (6.2831853 / 41.0) - t * 1.85 + far + near * 0.6;
        vec2 slope = dirA * cos(a) * 0.95 + dirB * cos(b) * 0.75 + dirC * cos(c) * 0.38;
        vec2 light = vec2(-0.55, -0.83);
        // Short chop breaks the crests up, lit by how it falls towards the light
        vec2 along = vec2(dot(seen, wDir), dot(seen, side));
        vec2 chopAt = along / vec2(21.0, 33.0) - vec2(t * 0.45, 0.0) + near * 0.25;
        float towards = dot(wDir, light) < 0.0 ? -0.4 : 0.4;
        float chop = vnoise(chopAt) - vnoise(chopAt + vec2(towards, 0.15));
        float ridge = smoothstep(0.2, 0.75, vnoise(chopAt * 0.47 + 8.1)); // where the swell stands high
        // A river is calm, the shallows calmer than the open sea, and gusts leave quiet patches
        float rough = mix(0.32, 1.0, cadence) * mix(0.42, 1.0, smoothstep(0.0, 0.5, rawDepth))
                    * mix(0.55, 1.15, broad) * mix(0.8, 1.15, clamp(uWindSpeed, 0.0, 1.0));
        rough *= 1.0 - oil * 0.45; // oil smooths the water
        float lit = dot(slope, light) * mix(0.35, 1.15, ridge) + chop * 1.1;
        col = lit > 0.0
            ? mix(col, uCrestColor, clamp(lit * 0.30 * rough, 0.0, 0.6))
            : col * (1.0 + clamp(lit * 0.17 * rough, -0.3, 0.0));
        // Bright edges where chop meets the back of a swell
        float crest = smoothstep(0.9, 2.0, lit);
        col = mix(col, mix(uCrestColor, uFoamColor, 0.35), crest * 0.5 * rough);

        if (oil > 0.01) {
            // The film shows colours where it is thin and the light falls on a wave
            float thin = oil * (1.0 - oil) * 4.0;
            vec3 film = 0.5 + 0.5 * cos(6.2831853 * (oil * 1.7 + bend * 0.9) + vec3(0.0, 2.1, 4.2));
            col += film * thin * (0.035 + 0.06 * clamp(lit, 0.0, 1.0));
            // Now and then a bubble rises and bursts into a ring
            vec2 cell = floor(oilAt / 26.0);
            float beat = uTime * 0.35 + hash21(cell + 3.3) * 7.0;
            float turn = fract(beat);
            vec2 spot = (cell + 0.3 + 0.4 * vec2(hash21(cell + floor(beat)), hash21(cell - floor(beat)))) * 26.0;
            float far2 = length((oilAt - spot) * vec2(1.0, 1.25));
            float wide = 1.5 + turn * 7.0;
            float ring = (1.0 - smoothstep(0.6, 1.8, abs(far2 - wide))) * (1.0 - turn) * smoothstep(0.0, 0.1, turn);
            float rises = step(0.55, hash21(cell + floor(beat) * 1.7)) * smoothstep(0.55, 0.9, oil);
            col = mix(col, uCrestColor, ring * rises * 0.55);
        }

        // Organic broken shore foam: soft lapping wash (slower & calmer on rivers, livelier surf on seas)
        float foamSpeed = mix(0.38, 1.0, cadence);
        float froth = vnoise(vWorldPos / vec2(27.0, 23.0) + vec2(uTime * 0.12 * foamSpeed, -uTime * 0.08 * foamSpeed));
        float warpShore = shoreProx + (froth - 0.5) * 0.22 + (broad - 0.5) * 0.12;
        float lapWave = sin(uTime * foamSpeed * 1.15 + phaseOff * 1.6 + froth * 2.4 + (1.0 - warpShore) * 7.2);
        float surfWash = smoothstep(0.45, 0.92, warpShore)
                       * smoothstep(0.12, 0.85, lapWave * 0.5 + 0.5)
                       * smoothstep(0.28, 0.78, froth);
        float bankLip = smoothstep(0.78, 0.99, warpShore) * (0.38 + 0.42 * froth);
        float foam = clamp(surfWash * 0.58 + bankLip * 0.52, 0.0, 1.0);
        // Subtle foam brightness difference between river and sea
        col = mix(col, uFoamColor, foam * mix(0.26, 0.46, cadence));

        // Premultiplied output multiplied by mesh tint (day/night cycle)
        // Half a step of noise that stays on the screen, so that no band is left in a dark slope
        float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
        finalColor = vec4(col * vColor.rgb + grain / 255.0, 1.0) * vColor.a;
    }
`;

/** As many seeps as the water draws at once, as in the shader. */
const MAX_SEEPS = 8;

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
    const rows = versions + 1; // row 0..versions-1 = water-shore masks; last row = solid erase, then the banks below rock
    sample.width = cols * WATER_TILE_PX;
    sample.height = rows * WATER_TILE_PX;
    ctx.clearRect(0, 0, sample.width, sample.height);

    // Draw each exact inverse water-shore mask matching scripts/art/terrainTiles.js
    const drawCut = (ox, oy, alphaAt) => {
        for (let cy = 0; cy < WATER_MACRO_GRID; cy++) {
            for (let cx = 0; cx < WATER_MACRO_GRID; cx++) {
                const alpha = alphaAt((cx + 0.5) / WATER_MACRO_GRID, (cy + 0.5) / WATER_MACRO_GRID);
                if (alpha <= 0.002) continue;
                ctx.fillStyle = `rgba(0,0,0,${alpha.toFixed(4)})`;
                ctx.fillRect(ox + cx * WATER_MACRO_PX, oy + cy * WATER_MACRO_PX, WATER_MACRO_PX, WATER_MACRO_PX);
            }
        }
    };
    for (let v = 0; v < versions; v++) {
        for (let mask = 0; mask < 16; mask++) {
            drawCut(mask * WATER_TILE_PX, v * WATER_TILE_PX, (tu, tv) => computeWaterShoreEraseAlpha(tu, tv, mask, v));
        }
    }
    BANK_MASKS.forEach((mask, i) => {
        drawCut((i + 1) * WATER_TILE_PX, versions * WATER_TILE_PX, (tu, tv) => computeBankEraseAlpha(tu, tv, mask));
    });

    // Solid black tile on the last row col 0 for full water erasure
    const solidX = 0;
    const solidY = versions * WATER_TILE_PX;
    ctx.fillStyle = "rgba(0,0,0,1)";
    ctx.fillRect(solidX, solidY, WATER_TILE_PX, WATER_TILE_PX);

    const source = new PIXI.CanvasSource({ resource: sample, scaleMode: "nearest" });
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
    const banks = new Map(BANK_MASKS.map((mask, i) => [mask, new PIXI.Texture({
        source,
        frame: new PIXI.Rectangle((i + 1) * WATER_TILE_PX, solidY, WATER_TILE_PX, WATER_TILE_PX)
    })]));
    const entry = { source, solid, shoreFrames, banks, versions };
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
            uWindSpeed: { value: 0.35, type: "f32" },
            uSeeps: { value: new Float32Array(MAX_SEEPS * 4), type: "vec4<f32>", size: MAX_SEEPS }
        });

        this._uploadShoreTexture();

        const noise = buildNoisePicture();
        this.noiseSource = new PIXI.BufferImageSource({
            resource: noise.data, width: noise.size, height: noise.size, format: "rgba8unorm", scaleMode: "linear", addressMode: "repeat"
        });
        this.shader = PIXI.Shader.from({
            gl: { vertex: WATER_VERT, fragment: WATER_FRAG },
            resources: {
                waterUniforms: this.uniforms,
                uShoreField: this.shoreSource,
                uSampler: this.shoreSource.style,
                uNoise: this.noiseSource,
                uNoiseSampler: this.noiseSource.style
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

    /** Hand the seeps in sight to the shader (M110). */
    _showSeeps(viewport) {
        const seeps = this.uniforms?.uniforms.uSeeps;
        if (!seeps) return;
        const size = this.grid.tileSize;
        seeps.fill(0);
        let used = 0;
        for (const { x, y, width = 4, height = 4 } of this.grid.marineOilSeeps || []) {
            const [halfX, halfY] = [(width * size) / 2, (height * size) / 2];
            const [midX, midY] = [x * size + halfX, y * size + halfY];
            if (used === MAX_SEEPS || Math.abs(midX - viewport.x - viewport.width / 2) > viewport.width / 2 + halfX * 2
                || Math.abs(midY - viewport.y - viewport.height / 2) > viewport.height / 2 + halfY * 2) continue;
            seeps.set([midX, midY, halfX * 1.1, halfY * 1.1], used++ * 4);
        }
        this.uniforms.update?.();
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
        this._showSeeps(viewport);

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
        this.noiseSource?.destroy?.();
        this.container?.destroy?.({ children: true });
        this.mesh = null;
        this.shader = null;
        this.geometry = null;
        this.uniforms = null;
        this.shoreSource = null;
        this.noiseSource = null;
        this.container = null;
        this.grid = null;
        this.shoreField = null;
    }
}
