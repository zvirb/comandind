import * as PIXI from "pixi.js";
import { AtlasSprite } from "./AtlasSprite.js";
import { BASE_GAME_ART } from "../data/gameData.js";
import { ATLAS_BASE_PATH, ATLAS_MANIFEST_VERSION, spriteFrameIndexes, spritePages } from "./atlasManifest.js";

/**
 * Loads the atlases packed by `npm run atlas` and creates sprites from them by
 * sprite id (`a-main-tank`, see spriteIdFor). A sprite with no art, or whose
 * page failed to load, is simply not available: callers draw the labelled
 * placeholder from GameDataLoader instead.
 */
export class TextureAtlasManager {
    /**
     * @param {object} [options]
     * @param {typeof fetch} [options.fetchFn]
     * @param {(url: string) => Promise<PIXI.Texture>} [options.loadTexture]
     */
    constructor({ fetchFn = (...args) => fetch(...args), loadTexture = (url) => PIXI.Assets.load(url) } = {}) {
        this.fetchFn = fetchFn;
        this.loadTexture = loadTexture;
        this.manifest = null;
        this.pages = new Map(); // page index -> Promise<PIXI.Texture>
        this.sprites = new Map(); // sprite id -> Map(frame index -> PIXI.Texture)
    }

    /** Read the manifest. Without one the game still runs, on placeholders. */
    async initialize() {
        try {
            const response = await this.fetchFn(`${ATLAS_BASE_PATH}/manifest.json`, { cache: "no-cache" });
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const manifest = await response.json();
            if (manifest.version !== ATLAS_MANIFEST_VERSION) {
                throw new Error(`manifest version ${manifest.version}, expected ${ATLAS_MANIFEST_VERSION}`);
            }
            this.manifest = manifest;
        } catch (error) {
            console.warn(`No sprite atlases (run \`npm run atlas\`), using placeholders: ${error.message}`);
        }
    }

    /** Ids that have packed art, loaded or not. */
    getSpriteIds() {
        return this.manifest ? Object.keys(this.manifest.sprites) : [];
    }

    /** The sprites a match draws: a 2050 drawing is left out once its unit has a 1950s one, to save texture memory. */
    getMatchSpriteIds() {
        const ids = this.getSpriteIds();
        const replaced = new Set(ids.filter((id) => id.includes(`-${BASE_GAME_ART}-`)).map((id) => id.replace(`-${BASE_GAME_ART}-`, "-")));
        return ids.filter((id) => !replaced.has(id));
    }

    /** Load the pages these sprites need (all that a match draws by default). Never rejects. */
    async loadSprites(ids = this.getMatchSpriteIds()) {
        await Promise.all(ids.map((id) => this.loadSprite(id)));
    }

    async loadSprite(id) {
        const sprite = this.manifest && this.manifest.sprites[id];
        if (!sprite || this.sprites.has(id)) return;
        try {
            const needed = spritePages(this.manifest, sprite);
            const loaded = await Promise.all(needed.map((index) => this.loadPage(index)));
            const pages = new Map(needed.map((index, i) => [index, loaded[i]]));
            const textures = new Map();
            for (const index of spriteFrameIndexes(sprite)) {
                textures.set(index, this.createFrameTexture(this.manifest.frames[index], sprite.size, pages));
            }
            if (!this.sprites.has(id)) this.sprites.set(id, textures);
        } catch (error) {
            console.error(`Could not load sprite '${id}', using its placeholder:`, error);
        }
    }

    loadPage(index) {
        if (!this.pages.has(index)) {
            const page = this.loadTexture(`${ATLAS_BASE_PATH}/${this.manifest.pages[index].image}`);
            this.pages.set(index, page);
            // Let a later match retry a page that failed.
            page.catch(() => this.pages.delete(index));
        }
        return this.pages.get(index);
    }

    createFrameTexture([page, x, y, width, height, offsetX, offsetY], [fullWidth, fullHeight], pages) {
        return new PIXI.Texture({
            source: pages.get(page).source,
            frame: new PIXI.Rectangle(x, y, width, height),
            orig: new PIXI.Rectangle(0, 0, fullWidth, fullHeight),
            trim: new PIXI.Rectangle(offsetX, offsetY, width, height)
        });
    }

    /** Manifest entry for a sprite that is loaded and ready to draw, or null. */
    getSpriteConfig(id) {
        return this.sprites.has(id) ? this.manifest.sprites[id] : null;
    }

    /** One picture of a loaded sprite, or null. */
    getFrameTexture(id, animation, frame = 0) {
        const index = this.getSpriteConfig(id)?.animations[animation]?.frames[0][frame];
        return index === undefined ? null : this.sprites.get(id).get(index);
    }

    /**
     * @param {string} id sprite id
     * @param {string} animation falls back to idle if the sprite lacks it
     * @param {{teamColor?: number}} [options]
     * @returns {AtlasSprite|null} null when there is no loaded art for the id
     */
    createAnimatedSprite(id, animation = "idle", { teamColor } = {}) {
        const config = this.getSpriteConfig(id);
        return config ? new AtlasSprite(config, this.sprites.get(id), { animation, teamColor }) : null;
    }
}
