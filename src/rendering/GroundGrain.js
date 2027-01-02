/**
 * Draws the fine grain of the ground (M107) over the painted ground: one rectangle as big as the view, which looks up what
 * each tile is made of. So it costs the same on every map, no block of ground is painted again, and it is as sharp as the
 * screen. It fades out where a pixel of the grain would be smaller than one of the screen, so nothing flickers.
 */

import * as PIXI from "pixi.js";
import { GRAIN_LOOKS, GRAIN_SIZE, buildGrainPicture, grainMap, grainStrength, hasGrain } from "./grainMath.js";

const VERT = `
    in vec2 aPosition;
    in vec2 aUV;

    uniform mat3 uProjectionMatrix;
    uniform mat3 uWorldTransformMatrix;
    uniform vec4 uWorldColorAlpha;
    uniform mat3 uTransformMatrix;
    uniform vec4 uColor;

    out vec2 vWorldPos;
    out vec4 vColor;

    void main(void) {
        vWorldPos = aPosition;
        vColor = uColor * uWorldColorAlpha;
        gl_Position = vec4((uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(aPosition, 1.0)).xy, 0.0, 1.0);
    }
`;

const FRAG = `
    precision highp float;

    in vec2 vWorldPos;
    in vec4 vColor;

    uniform sampler2D uKinds;
    uniform sampler2D uGrain;
    uniform vec2 uMapSize;
    uniform float uFade;
    uniform vec4 uMix[3];
    uniform vec4 uLight[3]; // the last number is the strength
    uniform vec4 uDark[3];

    out vec4 finalColor;

    void main(void) {
        vec4 kinds = texture(uKinds, vWorldPos / uMapSize);
        if (kinds.r + kinds.g + kinds.b < 0.02) discard;

        // Two looks at the same picture, one turned and larger, that take turns in patches: the eye finds no repeat
        vec2 at = vWorldPos / ${GRAIN_SIZE.toFixed(1)};
        vec2 turned = mat2(0.966, 0.259, -0.259, 0.966) * at * 0.87 + 0.37;
        float patches = sin(vWorldPos.x * 0.0131 + sin(vWorldPos.y * 0.0087) * 2.1) + sin(vWorldPos.y * 0.0113 + sin(vWorldPos.x * 0.0061 + 1.3) * 2.3);
        vec4 grain = mix(texture(uGrain, at), texture(uGrain, turned), smoothstep(-0.35, 0.35, patches)) * 2.0 - 1.0;

        vec4 sum = vec4(0.0);
        for (int i = 0; i < 3; i++) {
            float share = kinds[i];
            if (share < 0.02) continue;
            float lit = dot(grain, uMix[i]);
            // At a border one ground thins out in single blades and crumbs: only the strongest stand there, and more clearly
            float border = 4.0 * share * (1.0 - share);
            float stands = smoothstep(0.0, 0.3, share + abs(lit) * 0.9 - 0.55);
            float a = clamp(abs(lit) * uLight[i].a * mix(1.0, 1.5, border) * stands, 0.0, 0.8);
            vec3 color = lit > 0.0 ? uLight[i].rgb : uDark[i].rgb;
            sum = sum * (1.0 - a) + vec4(color * a, a);
        }
        finalColor = vec4(sum.rgb * vColor.rgb, sum.a) * vColor.a * uFade * smoothstep(0.7, 0.95, kinds.a);
    }
`;

export class GroundGrain {
    constructor() {
        this.container = new PIXI.Container();
        this.container.label = "ground-grain";
        this.container.eventMode = "none";
        this.grid = null;
        this.isStale = false;
        this.biome = "temperate";
        this.isOn = true;
        this.canDraw = typeof PIXI.Mesh === "function" && typeof PIXI.MeshGeometry === "function"
            && typeof PIXI.Shader?.from === "function" && typeof PIXI.UniformGroup === "function"
            && typeof PIXI.BufferImageSource === "function";
    }

    setMap(grid) {
        this.grid = grid?.tiles ? grid : null;
        this.isStale = true;
    }

    /** Some tile is made of something else now. */
    refresh() {
        this.isStale = true;
    }

    setBiome(biome) {
        this.biome = biome in GRAIN_LOOKS ? biome : "temperate";
        this._useLook();
    }

    setQuality(quality) {
        this.isOn = hasGrain(quality);
        if (!this.isOn) this.container.visible = false;
    }

    setTint(tint) {
        this.tint = tint;
        if (this.mesh) this.mesh.tint = tint;
    }

    _useLook() {
        if (!this.uniforms) return;
        const { uMix, uLight, uDark } = this.uniforms.uniforms;
        ["ground", "earth", "shore"].forEach((kind, i) => {
            const { mix, light, dark, strength } = GRAIN_LOOKS[this.biome][kind];
            uMix.set(mix, i * 4);
            uLight.set([...light, strength], i * 4);
            uDark.set([...dark, 1], i * 4);
        });
        this.uniforms.update();
    }

    _build() {
        const picture = buildGrainPicture();
        this.grainSource = new PIXI.BufferImageSource({
            resource: picture.data, width: picture.size, height: picture.size, format: "rgba8unorm", scaleMode: "linear",
            addressMode: "repeat", alphaMode: "no-premultiply-alpha", autoGenerateMipmaps: true
        });
        this.uniforms = new PIXI.UniformGroup({
            uMapSize: { value: new Float32Array(2), type: "vec2<f32>" },
            uFade: { value: 1, type: "f32" },
            uMix: { value: new Float32Array(12), type: "vec4<f32>", size: 3 },
            uLight: { value: new Float32Array(12), type: "vec4<f32>", size: 3 },
            uDark: { value: new Float32Array(12), type: "vec4<f32>", size: 3 }
        });
        this._useLook();
        this._lookAtTiles();
        this.geometry = new PIXI.MeshGeometry({
            positions: new Float32Array(8), uvs: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), indices: new Uint32Array([0, 1, 2, 0, 2, 3])
        });
        this.shader = PIXI.Shader.from({
            gl: { vertex: VERT, fragment: FRAG },
            resources: {
                grainUniforms: this.uniforms,
                uKinds: this.kindSource, uKindsSampler: this.kindSource.style,
                uGrain: this.grainSource, uGrainSampler: this.grainSource.style
            }
        });
        this.mesh = this.container.addChild(new PIXI.Mesh({ geometry: this.geometry, shader: this.shader }));
        this.mesh.tint = this.tint ?? 0xffffff;
    }

    _lookAtTiles() {
        const { grid } = this;
        this.isStale = false;
        const old = this.kindSource;
        if (old && old.pixelWidth === grid.width && old.pixelHeight === grid.height) {
            grainMap(grid, old.resource);
            old.update();
        } else {
            this.kindSource = new PIXI.BufferImageSource({
                resource: grainMap(grid), width: grid.width, height: grid.height, format: "rgba8unorm", scaleMode: "linear",
                addressMode: "clamp-to-edge", alphaMode: "no-premultiply-alpha"
            });
            if (this.shader) {
                this.shader.resources.uKinds = this.kindSource;
                this.shader.resources.uKindsSampler = this.kindSource.style;
            }
            old?.destroy();
        }
        this.uniforms.uniforms.uMapSize.set([grid.width * grid.tileSize, grid.height * grid.tileSize]);
        this.uniforms.update();
    }

    /**
     * Lay the rectangle over what the camera sees.
     * @param {object} viewport - in world pixels
     * @param {number} screenWidth - of the same view, in pixels of the screen
     */
    updateViewport({ x, y, width, height }, screenWidth) {
        const { grid } = this;
        const strength = grainStrength(width / (screenWidth || width));
        this.container.visible = this.canDraw && this.isOn && Boolean(grid) && strength > 0;
        if (!this.container.visible) return;
        if (!this.mesh) this._build();
        else if (this.isStale) this._lookAtTiles();
        if (this.uniforms.uniforms.uFade !== strength) {
            this.uniforms.uniforms.uFade = strength;
            this.uniforms.update();
        }
        const pad = grid.tileSize;
        const [left, top] = [Math.max(0, x - pad), Math.max(0, y - pad)];
        const right = Math.max(left, Math.min(grid.width * grid.tileSize, x + width + pad));
        const bottom = Math.max(top, Math.min(grid.height * grid.tileSize, y + height + pad));
        this.geometry.positions.set([left, top, right, top, right, bottom, left, bottom]);
        this.geometry.getBuffer("aPosition").update();
    }

    destroy() {
        this.mesh?.destroy();
        this.shader?.destroy(false);
        this.geometry?.destroy();
        this.kindSource?.destroy();
        this.grainSource?.destroy();
        this.container.destroy({ children: true });
    }
}
