import * as PIXI from "pixi.js";
import { facingForRotation, headingOfFacing, resolveAnimation } from "./atlasManifest.js";

/** How far past the edge between two facings a sprite must turn before it changes, so it doesn't flicker (DS19). */
const FACING_HOLD = 3 * Math.PI / 180;
/** Keeps separate ground shadows (GV138 / B33) below all standing units, buildings and trees in sortable layers. */
export const SHADOW_Z_BASE = -100000;

/**
 * Animated sprite from a packed atlas, with facings, a team-colour layer,
 * and an optional separate ground-shadow layer (GV138 / B33).
 * The team layer is a child sprite on the same atlas page, tinted with the
 * faction colour and kept on the same frame as the base.
 * The shadow layer is managed as a sibling placed immediately underneath
 * `this` (or at `SHADOW_Z_BASE` in sortable layers) so it always renders
 * below the body and is never tinted by night/team colour.
 */
export class AtlasSprite extends PIXI.AnimatedSprite {
    /**
     * @param {object} sprite manifest entry
     * @param {Map<number, PIXI.Texture>} textures by manifest frame index
     */
    constructor(sprite, textures, { animation = "idle", teamColor = 0xffffff, spriteId = null } = {}) {
        const name = resolveAnimation(sprite, animation);
        super(sprite.animations[name].frames[0].map((index) => textures.get(index)));
        this.roundPixels = true;
        this.spriteId = spriteId;
        this.spriteDef = sprite;
        this.frameTextures = textures;
        this.teamColor = teamColor;
        this.animation = name;
        this.facing = 0;
        this.teamLayer = null;
        this.shadowLayer = null;
        this.shadowAlpha = 1;
        this._managingShadow = false;
        this._onAddedForShadow = (parent) => this._attachShadowToParent(parent);
        this._onRemovedForShadow = () => this._detachShadowFromParent();
        this.onFrameChange = () => {
            this.updateTeamLayer();
            this.updateShadowLayer();
        };
        this.anchor.set(sprite.anchor[0], sprite.anchor[1]);
        this.displayScale = typeof sprite.displayScale === "number" && sprite.displayScale > 0
            ? sprite.displayScale
            : 1;
        if (this.displayScale !== 1) {
            this.scale.set(this.displayScale);
        }
        if (sprite.animations[name].team) {
            this.allowChildren = true;
            this.teamLayer = this.addChild(new PIXI.Sprite({ roundPixels: true }));
            this.teamLayer.anchor.copyFrom(this.anchor);
            this.teamLayer.tint = teamColor;
        }
        if (sprite.animations[name].shadow) {
            this._createShadowLayer(sprite);
        }
        this.on("added", this._onAddedForShadow);
        this.on("removed", this._onRemovedForShadow);
        this.setAnimation(name);
    }

    _createShadowLayer(sprite) {
        if (this.shadowLayer && !this.shadowLayer.destroyed) return this.shadowLayer;
        const layer = new PIXI.Sprite({
            roundPixels: this.roundPixels,
            eventMode: "none",
            label: "sprite-shadow"
        });
        const [sax, say] = sprite.shadowAnchor ?? [0.5, 0.5];
        layer.anchor.set(sax, say);
        layer.onRender = () => this.syncShadowLayer();
        this.shadowLayer = layer;
        if (this.parent) this._attachShadowToParent(this.parent);
        return layer;
    }

    _destroyShadowLayer() {
        const layer = this.shadowLayer;
        if (!layer) return;
        this._detachShadowFromParent();
        this.shadowLayer = null;
        if (!layer.destroyed) layer.destroy();
    }

    _attachShadowToParent(parent) {
        const layer = this.shadowLayer;
        if (!layer || layer.destroyed || !parent || this._managingShadow) return;
        if (layer.parent === parent) {
            this.syncShadowLayer();
            return;
        }
        this._managingShadow = true;
        try {
            if (layer.parent) layer.parent.removeChild(layer);
            if (parent.sortableChildren) layer.zIndex = SHADOW_Z_BASE;
            const idx = typeof parent.getChildIndex === "function" ? parent.getChildIndex(this) : 0;
            if (typeof parent.addChildAt === "function") {
                parent.addChildAt(layer, Math.max(0, idx));
            } else {
                parent.addChild(layer);
            }
            this.syncShadowLayer();
        } finally {
            this._managingShadow = false;
        }
    }

    _detachShadowFromParent() {
        const layer = this.shadowLayer;
        if (!layer || layer.destroyed || !layer.parent || this._managingShadow) return;
        this._managingShadow = true;
        try {
            layer.parent.removeChild(layer);
        } finally {
            this._managingShadow = false;
        }
    }

    /** Start an animation from its first frame, keeping the facing. */
    setAnimation(name) {
        this.animation = resolveAnimation(this.spriteDef, name);
        const { fps, loop } = this.spriteDef.animations[this.animation];
        this.loop = loop;
        this.animationSpeed = fps / 60; // PIXI counts frames per 60 Hz tick
        this.applyFrames();
        this.updateTeamLayer();
        this.updateShadowLayer();
        this.play();
    }

    /** Directly show a discrete facing index (used by 4-facing coastal buildings & parts). */
    setFacingIndex(index) {
        const count = this.spriteDef?.facings || 1;
        if (count <= 1) return;
        const clamped = ((Math.trunc(Number(index) || 0) % count) + count) % count;
        if (clamped === this.facing) return;
        this.facing = clamped;
        const { currentFrame, playing } = this;
        this.applyFrames();
        this.currentFrame = Math.min(currentFrame, Math.max(0, this.textures.length - 1));
        this.updateTeamLayer();
        this.updateShadowLayer();
        if (playing) this.play();
    }

    /** Show the facing nearest to a heading in radians (0 is right, clockwise). */
    setHeading(rotation) {
        const { facings } = this.spriteDef;
        const facing = facingForRotation(rotation, facings);
        if (facing === this.facing) return;
        const off = rotation - headingOfFacing(this.facing, facings);
        if (Math.abs(off - Math.PI * 2 * Math.round(off / (Math.PI * 2))) < Math.PI / facings + FACING_HOLD) return;
        this.facing = facing;
        const { currentFrame, playing } = this;
        this.applyFrames();
        this.currentFrame = currentFrame;
        this.updateTeamLayer();
        this.updateShadowLayer();
        if (playing) this.play();
    }

    /** How many pictures there are of an animation, 0 for none. */
    frameCount(name) {
        return this.spriteDef.animations[name]?.frames[0].length ?? 0;
    }

    /** Hold one picture, for whoever times the animation itself. */
    showFrame(name, frame) {
        if (this.animation !== name) this.setAnimation(name);
        if (this.playing || this.currentFrame !== frame) this.gotoAndStop(frame);
        this.updateShadowLayer();
    }

    /** Glide between pixels. Someone on foot is slow enough for steps of a whole pixel to show. */
    setSmooth() {
        this.roundPixels = false;
        if (this.teamLayer) this.teamLayer.roundPixels = false;
        if (this.shadowLayer && !this.shadowLayer.destroyed) this.shadowLayer.roundPixels = false;
    }

    applyFrames() {
        const frames = this.spriteDef.animations[this.animation].frames;
        let list = frames[this.facing];
        if (!list || list.some((index) => !this.frameTextures.has(index))) {
            list = frames[0] || [];
        }
        this.textures = list.map((index) => this.frameTextures.get(index));
    }

    updateTeamLayer() {
        if (!this.teamLayer) return;
        const team = this.spriteDef.animations[this.animation].team;
        let list = team?.[this.facing];
        if (!list || list.some((index) => !this.frameTextures.has(index))) {
            list = team?.[0] || [];
        }
        this.teamLayer.texture = this.frameTextures.get(list[this.currentFrame]);
    }

    updateShadowLayer() {
        const layer = this.shadowLayer;
        if (!layer || layer.destroyed) return;
        const shadow = this.spriteDef.animations[this.animation]?.shadow;
        if (!shadow) {
            layer.visible = false;
            return;
        }
        let list = shadow[this.facing];
        if (!list || list.some((index) => !this.frameTextures.has(index))) {
            list = shadow[0] || [];
        }
        const tex = this.frameTextures.get(list[this.currentFrame]);
        if (tex) layer.texture = tex;
        this.syncShadowLayer();
    }

    /** Keep sibling shadow sprite locked to body transform, visibility and alpha (also safe for M40 night fading). */
    syncShadowLayer() {
        const layer = this.shadowLayer;
        if (!layer || layer.destroyed) return;
        layer.position.copyFrom(this.position);
        layer.scale.copyFrom(this.scale);
        layer.rotation = this.rotation;
        layer.roundPixels = this.roundPixels;
        layer.alpha = this.alpha * this.shadowAlpha;
        layer.visible = this.visible && Boolean(this.spriteDef.animations[this.animation]?.shadow);
        if (this.parent?.sortableChildren) layer.zIndex = SHADOW_Z_BASE;
    }

    /** Rebind current frame, team-layer and shadow-layer textures after atlas pages reload on WebGL restore (E09). */
    refreshTextures() {
        const { currentFrame, playing } = this;
        this.applyFrames();
        if (this.textures.length > 0) {
            this.currentFrame = Math.min(currentFrame, this.textures.length - 1);
        }
        this.updateTeamLayer();
        this.updateShadowLayer();
        if (playing) this.play();
        this.onViewUpdate();
    }

    /** Rebind sprite definition and frame textures when the active picture set changes (P11). */
    rebindAtlas(atlasManager) {
        if (!this.spriteId || !atlasManager) return false;
        const nextDef = atlasManager.getSpriteConfig?.(this.spriteId);
        const nextTextures = atlasManager.sprites?.get?.(this.spriteId);
        if (!nextDef || !nextTextures) return false;
        const { currentFrame, playing } = this;
        this.spriteDef = nextDef;
        this.frameTextures = nextTextures;
        this.animation = resolveAnimation(nextDef, this.animation);
        this.anchor.set(nextDef.anchor[0], nextDef.anchor[1]);
        this.displayScale = typeof nextDef.displayScale === "number" && nextDef.displayScale > 0
            ? nextDef.displayScale
            : 1;
        this.scale.set(this.displayScale);
        if (this.teamLayer) {
            this.teamLayer.anchor.copyFrom(this.anchor);
            this.teamLayer.tint = this.teamColor;
        }
        if (nextDef.animations[this.animation]?.shadow) {
            const layer = this._createShadowLayer(nextDef);
            const [sax, say] = nextDef.shadowAnchor ?? [0.5, 0.5];
            layer.anchor.set(sax, say);
        } else if (this.shadowLayer) {
            this._destroyShadowLayer();
        }
        this.applyFrames();
        if (this.textures.length > 0) {
            this.currentFrame = Math.min(currentFrame, this.textures.length - 1);
        }
        this.updateTeamLayer();
        this.updateShadowLayer();
        if (playing) this.play();
        this.onViewUpdate();
        return true;
    }

    onViewUpdate() {
        super.onViewUpdate();
        if (this.teamLayer) this.teamLayer.anchor.copyFrom(this.anchor);
        this.syncShadowLayer();
    }

    destroy(options) {
        this.off("added", this._onAddedForShadow);
        this.off("removed", this._onRemovedForShadow);
        this._destroyShadowLayer();
        super.destroy(options);
    }
}
