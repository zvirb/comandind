import * as PIXI from "pixi.js";
import { AtlasSprite } from "./AtlasSprite.js";
import { fetchWithRetries, withRetries } from "../utils/retry.js";
import { borrowedLandIds, civilianMatchArtIds, matchArtIds, missionArtIds, suitsShared } from "../data/matchArt.js";
import { ATLAS_BASE_PATH, ATLAS_MANIFEST_VERSION, frameGeometry, shadowFrameGeometry, spriteFrameIndexes, spritePages, spritePagesForFacings } from "./atlasManifest.js";
import { FULL_PICTURE_SET, pictureSetFallbacks, pictureSetFolder, resolvePictureSet } from "./pictureSets.js";

/**
 * Loads the atlases packed by `npm run atlas` and creates sprites from them by
 * sprite id (`a-main-tank`, see spriteIdFor). A sprite with no art, or whose
 * page failed to load, is simply not available: callers draw the labelled
 * placeholder from GameDataLoader instead.
 *
 * It reads one picture set (P06, see pictureSets.js): the full-size pictures or
 * one of the smaller copies, all drawn the same size on the map.
 */
export class TextureAtlasManager {
    /**
     * @param {object} [options]
     * @param {typeof fetch} [options.fetchFn]
     * @param {(url: string) => Promise<PIXI.Texture>} [options.loadTexture]
     * @param {(url: string) => Promise<void>} [options.unloadTexture]
     * @param {string} [options.pictureSet] `ultra` (default), `high`, `medium`, `low` or `very-low`
     */
    constructor({
        pictureSet = FULL_PICTURE_SET,
        fetchFn = fetchWithRetries,
        // Over the internet one of the many pages can fail for a moment; without it whole units would be placeholders
        loadTexture = (url) => withRetries(() => PIXI.Assets.load(url)),
        unloadTexture = (url) => PIXI.Assets.unload(url)
    } = {}) {
        this.fetchFn = fetchFn;
        this.loadTexture = loadTexture;
        this.unloadTexture = unloadTexture;
        this.lastSwap = Promise.resolve();
        this.manifest = null;
        this.pictureSet = resolvePictureSet(pictureSet);
        this.basePath = atlasPath(this.pictureSet);
        this.pages = new Map(); // page index -> Promise<PIXI.Texture>
        this.sprites = new Map(); // sprite id -> Map(frame index -> PIXI.Texture)
    }

    /** Read the manifest. Without one the game still runs, on placeholders. */
    async initialize() {
        const wanted = this.pictureSet;
        let firstError = null;
        // A site may leave some sets out to stay small; then the nearest one that is there
        for (const id of pictureSetFallbacks(wanted)) {
            try {
                this.manifest = await this.readManifest(atlasPath(id));
                this.pictureSet = id;
                this.basePath = atlasPath(id);
                if (id !== wanted) console.warn(`No '${wanted}' pictures (${firstError.message}), using '${id}'`);
                return;
            } catch (error) {
                firstError ??= error;
            }
        }
        console.warn(`No sprite atlases (run \`npm run atlas\`), using placeholders: ${firstError.message}`);
    }

    async readManifest(basePath) {
        const response = await this.fetchFn(`${basePath}/manifest.json`, { cache: "no-cache" });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const manifest = await response.json();
        if (manifest.version !== ATLAS_MANIFEST_VERSION) {
            throw new Error(`manifest version ${manifest.version}, expected ${ATLAS_MANIFEST_VERSION}`);
        }
        return manifest;
    }

    /** Ids that have packed art, loaded or not. */
    getSpriteIds() {
        return this.manifest ? Object.keys(this.manifest.sprites) : [];
    }

    /** The sprites a match can draw: shared ones, faction units/buildings, and civilian towns/people (see matchArt.js). */
    getMatchSpriteIds(match) {
        const ids = this.getSpriteIds();
        const shared = ids.filter((id) => this.manifest.sprites[id].group === "shared" && suitsShared(id, match));
        const faction = matchArtIds(ids, match);
        const civilian = civilianMatchArtIds(ids, match);
        const ofMission = missionArtIds(match.mission).filter((id) => this.manifest.sprites[id]);
        return [...new Set([...shared, ...borrowedLandIds(ids, match.climate), ...faction, ...civilian, ...ofMission])];
    }

    _neededPagesForSprite(id, sprite) {
        if (sprite?.group === "buildings" && id.startsWith("n-1950-") && sprite.facings > 1) {
            return spritePagesForFacings(this.manifest, sprite, [0]);
        }
        return spritePages(this.manifest, sprite);
    }

    /** Load the pages these sprites need. Never rejects. */
    async loadSprites(ids = this.getSpriteIds()) {
        await Promise.all(ids.map((id) => this.loadSprite(id)));
    }

    /**
     * Load these sprites and give back the memory of all others. Only while nothing on screen uses them: between matches.
     * One call waits for the one before it, so a player who leaves a loading screen and starts again gets the second match's art.
     */
    loadOnlySprites(ids) {
        const swap = this.lastSwap.then(async () => {
            await this.releaseOthers(ids);
            await this.loadSprites(ids);
        });
        this.lastSwap = swap;
        return swap;
    }

    async releaseOthers(ids) {
        const keep = new Set(ids);
        const pages = new Set(ids.flatMap((id) => {
            const sprite = this.manifest?.sprites[id];
            return sprite ? this._neededPagesForSprite(id, sprite) : [];
        }));
        for (const [id, textures] of this.sprites) {
            if (keep.has(id)) continue;
            textures.forEach((texture) => texture.destroy());
            this.sprites.delete(id);
        }
        const unused = [...this.pages.keys()].filter((index) => !pages.has(index));
        unused.forEach((index) => this.pages.delete(index));
        try {
            await Promise.all(unused.map((index) => this.unloadTexture(this.pageUrl(index))));
        } catch (error) {
            console.warn("Could not free the art of the last match:", error);
        }
    }

    /**
     * Unload and reload every currently active atlas page after WebGL context
     * restoration, rebinding each live frame `PIXI.Texture` source in place so
     * sprites keep valid textures without recreating ECS entities (E09).
     */
    reloadActivePages() {
        if (!this.manifest || this.pages.size === 0) {
            return Promise.resolve({ reloadedPages: 0, updatedSprites: 0, updatedFrames: 0 });
        }
        const swap = this.lastSwap.then(async () => {
            const activePages = [...this.pages.keys()];
            const activeSpriteIds = [...this.sprites.keys()];
            await Promise.all(activePages.map(async (index) => {
                try {
                    await this.unloadTexture(this.pageUrl(index));
                } catch {
                    // Stale textures from a lost context may already be evicted.
                }
            }));
            this.pages.clear();

            const pageMap = new Map();
            await Promise.all(activePages.map(async (index) => {
                try {
                    const texture = await this.loadPage(index);
                    if (texture) pageMap.set(index, texture);
                } catch (error) {
                    console.warn(`Could not reload atlas page ${index} after context restore:`, error);
                }
            }));

            let updatedFrames = 0;
            for (const id of activeSpriteIds) {
                const sprite = this.manifest.sprites[id];
                const textures = this.sprites.get(id);
                if (!sprite || !textures) continue;
                for (const frameIndex of spriteFrameIndexes(sprite)) {
                    const frame = this.manifest.frames[frameIndex];
                    if (!frame) continue;
                    const existing = textures.get(frameIndex);
                    const pageTex = pageMap.get(frame[0]);
                    if (!existing || !pageTex) continue;
                    existing.source = pageTex.source;
                    if (typeof existing.update === "function") existing.update();
                    updatedFrames++;
                }
            }

            return {
                reloadedPages: pageMap.size,
                updatedSprites: activeSpriteIds.length,
                updatedFrames
            };
        });
        this.lastSwap = swap.catch(() => {});
        return swap;
    }

    pageUrl(index) {
        return `${this.basePath}/${this.manifest.pages[index].image}`;
    }

    async loadSprite(id) {
        const sprite = this.manifest && this.manifest.sprites[id];
        if (!sprite || this.sprites.has(id)) return;
        try {
            const needed = this._neededPagesForSprite(id, sprite);
            const loaded = await Promise.all(needed.map((index) => this.loadPage(index)));
            const pages = new Map(needed.map((index, i) => [index, loaded[i]]));
            const shadowIndexes = new Set();
            for (const { shadow = [] } of Object.values(sprite.animations)) {
                for (const list of shadow) list.forEach((index) => shadowIndexes.add(index));
            }
            const textures = new Map();
            for (const index of spriteFrameIndexes(sprite)) {
                const frame = this.manifest.frames[index];
                if (!frame || !pages.has(frame[0])) continue;
                textures.set(
                    index,
                    shadowIndexes.has(index) && sprite.shadowSize
                        ? this.createShadowFrameTexture(frame, sprite, pages)
                        : this.createFrameTexture(frame, sprite.size, pages, sprite.pictureScale)
                );
            }
            if (!this.sprites.has(id)) this.sprites.set(id, textures);
        } catch (error) {
            console.error(`Could not load sprite '${id}', using its placeholder:`, error);
        }
    }

    loadPage(index) {
        if (!this.pages.has(index)) {
            const page = this.loadTexture(this.pageUrl(index));
            this.pages.set(index, page);
            // Let a later match retry a page that failed.
            page.catch(() => this.pages.delete(index));
        }
        return this.pages.get(index);
    }

    createFrameTexture(frame, size, pages, scale = 1) {
        const { page, frame: at, orig, trim } = frameGeometry(frame, size, scale);
        const rect = ({ x, y, width, height }) => new PIXI.Rectangle(x, y, width, height);
        return new PIXI.Texture({ source: pages.get(page).source, frame: rect(at), orig: rect(orig), trim: rect(trim) });
    }

    createShadowFrameTexture(frame, sprite, pages) {
        const { page, frame: at, orig, trim } = shadowFrameGeometry(frame, sprite);
        const rect = ({ x, y, width, height }) => new PIXI.Rectangle(x, y, width, height);
        return new PIXI.Texture({ source: pages.get(page).source, frame: rect(at), orig: rect(orig), trim: rect(trim) });
    }

    /** Manifest entry for a sprite that is loaded and ready to draw, or null. */
    getSpriteConfig(id) {
        return this.sprites.has(id) ? this.manifest.sprites[id] : null;
    }

    /** One picture of a loaded sprite, or null. */
    getFrameTexture(id, animation, frame = 0, facing = 0) {
        const index = this.getSpriteConfig(id)?.animations[animation]?.frames[facing]?.[frame];
        return index === undefined ? null : this.sprites.get(id).get(index);
    }

    /** Estimate RGBA byte usage of currently loaded atlas pages (P11). */
    getLoadedMemoryStats() {
        const pages = this.manifest?.pages || [];
        let rgbaBytes = 0;
        for (const index of this.pages.keys()) {
            const page = pages[index];
            if (page && Number.isFinite(page.width) && Number.isFinite(page.height)) {
                rgbaBytes += page.width * page.height * 4;
            }
        }
        return {
            pictureSet: this.pictureSet,
            loadedPages: this.pages.size,
            totalPages: pages.length,
            rgbaBytes
        };
    }

    /**
     * Switch to a different P06 picture set, unloading the previous set's pages
     * and optionally reloading the currently active sprite ids in place (P11).
     */
    setPictureSet(nextSetId, { reloadActive = false } = {}) {
        const wanted = resolvePictureSet(nextSetId);
        if (this.manifest && wanted === this.pictureSet) {
            return Promise.resolve({ changed: false, pictureSet: this.pictureSet });
        }
        const swap = this.lastSwap.then(async () => {
            if (this.manifest && wanted === this.pictureSet) {
                return { changed: false, pictureSet: this.pictureSet };
            }
            let nextManifest = null;
            let resolvedId = wanted;
            let nextBasePath = atlasPath(wanted);
            for (const id of pictureSetFallbacks(wanted)) {
                try {
                    const candidatePath = atlasPath(id);
                    nextManifest = await this.readManifest(candidatePath);
                    resolvedId = id;
                    nextBasePath = candidatePath;
                    break;
                } catch {
                    // Try the next nearest picture set.
                }
            }
            if (!nextManifest) {
                return { changed: false, pictureSet: this.pictureSet };
            }
            if (this.manifest && resolvedId === this.pictureSet) {
                return { changed: false, pictureSet: this.pictureSet };
            }

            const oldPages = [...this.pages.keys()].map((index) => this.pageUrl(index));
            const next = new TextureAtlasManager({
                pictureSet: resolvedId, fetchFn: this.fetchFn, loadTexture: this.loadTexture, unloadTexture: this.unloadTexture
            });
            next.manifest = nextManifest;
            next.basePath = nextBasePath;
            if (reloadActive) {
                // A match is on the screen: the old pictures stay until every new one is there. Art that it asks for
                // in the meantime comes along too.
                const missing = () => [...this.sprites.keys()].filter((id) => nextManifest.sprites[id] && !next.sprites.has(id));
                for (let ids = missing(); ids.length > 0; ids = missing()) {
                    await next.loadSprites(ids);
                    if (ids.some((id) => !next.sprites.has(id))) {
                        await this.freePages([...next.pages.keys()].map((index) => next.pageUrl(index)));
                        return { changed: false, pictureSet: this.pictureSet };
                    }
                }
                this.pointTexturesAt(next);
            } else {
                for (const textures of this.sprites.values()) textures.forEach((texture) => texture.destroy?.());
            }

            this.manifest = next.manifest;
            this.pictureSet = next.pictureSet;
            this.basePath = next.basePath;
            this.sprites = next.sprites;
            this.pages = next.pages;
            await this.freePages(oldPages);
            return { changed: true, pictureSet: this.pictureSet };
        });
        this.lastSwap = swap.catch(() => {});
        return swap;
    }

    async freePages(urls) {
        await Promise.all(urls.map(async (url) => {
            try {
                await this.unloadTexture(url);
            } catch {
                // Already dropped
            }
        }));
    }

    /**
     * Let every texture that was handed out show the same picture from another set. Anything that holds one
     * (shadows, looks, pooled sprites) can then go on drawing when the old pages are gone.
     */
    pointTexturesAt(next) {
        for (const [id, textures] of this.sprites) {
            const sprite = next.manifest.sprites[id];
            const fresh = next.sprites.get(id);
            const newIndex = new Map();
            for (const [name, animation] of Object.entries(this.manifest.sprites[id].animations)) {
                for (const part of ["frames", "team"]) {
                    (animation[part] ?? []).forEach((facing, f) => facing.forEach((index, i) => {
                        const other = sprite?.animations[name]?.[part]?.[f]?.[i];
                        if (!newIndex.has(index) && fresh?.has(other)) newIndex.set(index, other);
                    }));
                }
            }
            for (const [index, texture] of textures) {
                const other = fresh?.get(newIndex.get(index)) ?? PIXI.Texture.EMPTY;
                texture.source = other.source;
                texture.frame?.copyFrom(other.frame);
                texture.orig?.copyFrom(other.orig);
                if (other.trim) texture.trim = other.trim.clone();
                texture.updateUvs?.();
                texture.update?.();
            }
        }
    }

    /**
     * @param {string} id sprite id
     * @param {string} animation falls back to idle if the sprite lacks it
     * @param {{teamColor?: number}} [options]
     * @returns {AtlasSprite|null} null when there is no loaded art for the id
     */
    createAnimatedSprite(id, animation = "idle", { teamColor } = {}) {
        const config = this.getSpriteConfig(id);
        return config ? new AtlasSprite(config, this.sprites.get(id), { animation, teamColor, spriteId: id }) : null;
    }
}

/** Folder of a picture set's manifest and pages. */
function atlasPath(pictureSet) {
    const folder = pictureSetFolder(pictureSet);
    return folder ? `${ATLAS_BASE_PATH}/${folder}` : ATLAS_BASE_PATH;
}
