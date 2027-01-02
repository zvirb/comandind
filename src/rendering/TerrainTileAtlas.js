/**
 * The drawn terrain tiles of each biome (`terrain-<biome>`), read from the
 * game's sprite atlases for ChunkedTerrainRenderer. A biome shows its tiles as
 * soon as its art is packed; until then the renderer paints plain colours.
 */
export class TerrainTileAtlas {
    constructor(textureAtlasManager) {
        this.atlases = textureAtlasManager;
    }

    /** Id of `<sprite>-<biome>`. Rocks, cliffs, pits and ruins that a climate has no pictures of come from temperate land. */
    _id(sprite, biome) {
        const own = `${sprite}-${biome}`;
        return sprite === "terrain" || this.atlases?.getSpriteConfig(own) ? own : `${sprite}-temperate`;
    }

    hasBiome(biome) {
        return Boolean(this.atlases?.getSpriteConfig(`terrain-${biome}`));
    }

    getTexture(biome, animation, frame) {
        return this.atlases.getFrameTexture(`terrain-${biome}`, animation, frame);
    }

    /** How many pictures there are of an animation, 0 when the sprite is missing. `sprite` is `terrain`, `n-trees` or `n-ground`. */
    frameCount(biome, animation, sprite = "terrain") {
        return this.atlases?.getSpriteConfig(this._id(sprite, biome))?.animations[animation]?.frames[0]?.length ?? 0;
    }

    /** `sprite` is `n-trees` or `n-ground`. */
    hasPlants(sprite, biome) {
        return Boolean(this.atlases?.getSpriteConfig(this._id(sprite, biome)));
    }

    /** Whether `<sprite>-<biome>` exists in the loaded atlas manifest. */
    hasSprite(sprite, biome) {
        return Boolean(this.atlases?.getSpriteConfig(this._id(sprite, biome)));
    }

    /** Texture for `<sprite>-<biome>` animation frame, or null when missing. */
    getSpriteTexture(sprite, biome, animation, frame) {
        return this.atlases?.getFrameTexture(this._id(sprite, biome), animation, frame) ?? null;
    }

    /** Whether a climate-independent shared sprite (e.g. `ground-tracks`) exists in the atlas manifest. */
    hasSharedSprite(id) {
        return Boolean(this.atlases?.getSpriteConfig(id));
    }

    /** Texture for a climate-independent shared sprite animation frame, or null when missing. */
    getSharedSpriteTexture(id, animation, frame) {
        return this.atlases?.getFrameTexture(id, animation, frame) ?? null;
    }

    /** Size, anchor, and animation metadata for a shared sprite, or null when missing. */
    getSharedSpriteMeta(id) {
        const cfg = this.atlases?.getSpriteConfig(id);
        if (!cfg) return null;
        return {
            size: cfg.size ?? [48, 48],
            anchor: cfg.anchor ?? [0.5, 0.5],
            animations: cfg.animations ?? {}
        };
    }

    /** Frame count for a shared sprite animation, or 0 when missing. */
    sharedFrameCount(id, animation) {
        return this.atlases?.getSpriteConfig(id)?.animations?.[animation]?.frames?.[0]?.length ?? 0;
    }

    /** Size and anchor metadata for `<sprite>-<biome>`, defaulting to `[48, 48]` and `[0, 0]`. */
    getSpriteMeta(sprite, biome) {
        const cfg = this.atlases?.getSpriteConfig(this._id(sprite, biome));
        return {
            size: cfg?.size ?? [48, 48],
            anchor: cfg?.anchor ?? [0, 0]
        };
    }

    /** Trees and ground details: a picture with its anchor, or null without art. `pick` in [0, 1) chooses the version. */
    getPlant(sprite, biome, animation, pick) {
        const id = this._id(sprite, biome);
        const texture = this.atlases?.getFrameTexture(id, animation, Math.floor(pick * this.frameCount(biome, animation, sprite)));
        return texture ? { texture, anchor: this.atlases.getSpriteConfig(id).anchor } : null;
    }
}
