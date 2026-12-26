/**
 * The drawn terrain tiles of each biome (`terrain-<biome>`), read from the
 * game's sprite atlases for ChunkedTerrainRenderer. A biome shows its tiles as
 * soon as its art is packed; until then the renderer paints plain colours.
 */
export class TerrainTileAtlas {
    constructor(textureAtlasManager) {
        this.atlases = textureAtlasManager;
    }

    hasBiome(biome) {
        return Boolean(this.atlases?.getSpriteConfig(`terrain-${biome}`));
    }

    getTexture(biome, animation, frame) {
        return this.atlases.getFrameTexture(`terrain-${biome}`, animation, frame);
    }
}
