import * as PIXI from "pixi.js";
import { facingForRotation, resolveAnimation } from "./atlasManifest.js";

/**
 * Animated sprite from a packed atlas, with facings and a team-colour layer.
 * The team layer is a child sprite on the same atlas page, tinted with the
 * faction colour and kept on the same frame as the base.
 */
export class AtlasSprite extends PIXI.AnimatedSprite {
    /**
     * @param {object} sprite manifest entry
     * @param {Map<number, PIXI.Texture>} textures by manifest frame index
     */
    constructor(sprite, textures, { animation = "idle", teamColor = 0xffffff } = {}) {
        const name = resolveAnimation(sprite, animation);
        super(sprite.animations[name].frames[0].map((index) => textures.get(index)));
        this.roundPixels = true;
        this.spriteDef = sprite;
        this.frameTextures = textures;
        this.animation = name;
        this.facing = 0;
        this.teamLayer = null;
        this.onFrameChange = () => this.updateTeamLayer();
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
        this.setAnimation(name);
    }

    /** Start an animation from its first frame, keeping the facing. */
    setAnimation(name) {
        this.animation = resolveAnimation(this.spriteDef, name);
        const { fps, loop } = this.spriteDef.animations[this.animation];
        this.loop = loop;
        this.animationSpeed = fps / 60; // PIXI counts frames per 60 Hz tick
        this.applyFrames();
        this.play();
    }

    /** Show the facing nearest to a heading in radians (0 is right, clockwise). */
    setHeading(rotation) {
        const facing = facingForRotation(rotation, this.spriteDef.facings);
        if (facing === this.facing) return;
        this.facing = facing;
        const { currentFrame, playing } = this;
        this.applyFrames();
        this.currentFrame = currentFrame;
        if (playing) this.play();
    }

    applyFrames() {
        const list = this.spriteDef.animations[this.animation].frames[this.facing];
        this.textures = list.map((index) => this.frameTextures.get(index));
    }

    updateTeamLayer() {
        if (!this.teamLayer) return;
        const list = this.spriteDef.animations[this.animation].team[this.facing];
        this.teamLayer.texture = this.frameTextures.get(list[this.currentFrame]);
    }

    onViewUpdate() {
        super.onViewUpdate();
        if (this.teamLayer) this.teamLayer.anchor.copyFrom(this.anchor);
    }
}
