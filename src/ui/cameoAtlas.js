/**
 * Resolves and draws pre-packed `144×108` cameo thumbnails from the single
 * cameo atlas (`cameos-*.png`) loaded via `manifest.json` (UI23 / DS10).
 */

import { matchSpriteIds } from "../data/gameData.js";
import { ATLAS_BASE_PATH } from "../rendering/atlasManifest.js";

/**
 * Resolve the cameo sprite id for `itemId` belonging to `faction`.
 * Checks faction/1950s sprite candidates first, then `cameo-${itemId}`.
 */
export function resolveCameoId(faction, itemId, def = null, availableIds = new Set()) {
    const has = (id) => (availableIds instanceof Set ? availableIds.has(id) : Boolean(availableIds?.[id]));
    for (const spriteId of matchSpriteIds(faction, itemId, def)) {
        const candidate = `cameo-${spriteId}`;
        if (has(candidate)) return candidate;
    }
    const direct = `cameo-${itemId}`;
    if (has(direct)) return direct;
    return null;
}

function teamHex(teamColor) {
    if (typeof teamColor === "string") return teamColor;
    if (typeof teamColor === "number" && Number.isFinite(teamColor)) {
        return `#${(teamColor & 0xffffff).toString(16).padStart(6, "0")}`;
    }
    return "#3b82f6";
}

export class CameoSheet {
    constructor({ manifest = null, baseUrl = ATLAS_BASE_PATH, onLoad = () => {} } = {}) {
        this.manifest = manifest;
        this.baseUrl = baseUrl;
        this.onLoad = onLoad;
        this.images = new Map(); // pageIndex -> HTMLImageElement | null
        this.tinted = new Map(); // `${frameIndex}:${color}` -> HTMLCanvasElement
        this.availableIds = new Set(
            Object.entries(manifest?.sprites || {})
                .filter(([, meta]) => meta?.group === "cameos")
                .map(([id]) => id)
        );
        this.destroyed = false;
    }

    /** Load all cameo atlas pages once in the background. Safe in Node/jsdom. */
    preload() {
        if (!this.manifest || typeof Image === "undefined") return;
        const pageSet = new Set();
        for (const id of this.availableIds) {
            const sprite = this.manifest.sprites[id];
            const baseIdx = sprite?.animations?.idle?.frames?.[0]?.[0];
            const teamIdx = sprite?.animations?.idle?.team?.[0]?.[0];
            if (typeof baseIdx === "number" && this.manifest.frames[baseIdx]) {
                pageSet.add(this.manifest.frames[baseIdx][0]);
            }
            if (typeof teamIdx === "number" && this.manifest.frames[teamIdx]) {
                pageSet.add(this.manifest.frames[teamIdx][0]);
            }
        }
        for (const pageIndex of pageSet) {
            if (this.images.has(pageIndex)) continue;
            const page = this.manifest.pages[pageIndex];
            if (!page?.image) continue;
            const img = new Image();
            img.decoding = "async";
            img.onload = () => {
                if (!this.destroyed) this.onLoad();
            };
            img.onerror = () => {
                // Leave unloaded cleanly; tiles keep their fallback silhouette/label.
            };
            img.src = `${this.baseUrl}/${page.image}`;
            this.images.set(pageIndex, img);
        }
    }

    resolve(faction, itemId, def = null) {
        return resolveCameoId(faction, itemId, def, this.availableIds);
    }

    /** Draw a cameo into `ctx` centered inside `width × height` with team colour tint. */
    draw(ctx, width, height, cameoId, teamColor = "#3b82f6") {
        if (!ctx || !this.manifest || !cameoId) return false;
        const sprite = this.manifest.sprites[cameoId];
        if (!sprite) return false;
        const baseIdx = sprite.animations?.idle?.frames?.[0]?.[0];
        const baseFrame = typeof baseIdx === "number" ? this.manifest.frames[baseIdx] : null;
        if (!baseFrame) return false;

        const [pageIdx, sx, sy, sw, sh, ox, oy] = baseFrame;
        const img = this.images.get(pageIdx);
        if (!img || !img.complete || img.naturalWidth === 0) return false;

        const [fw, fh] = sprite.size || [144, 108];
        const scale = Math.min(width / fw, height / fh);
        const dx = (width - fw * scale) / 2;
        const dy = (height - fh * scale) / 2;

        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(img, sx, sy, sw, sh, dx + ox * scale, dy + oy * scale, sw * scale, sh * scale);

        const teamIdx = sprite.animations?.idle?.team?.[0]?.[0];
        const teamFrame = typeof teamIdx === "number" ? this.manifest.frames[teamIdx] : null;
        if (teamFrame) {
            const [tPageIdx, tx, ty, tw, th, tox, toy] = teamFrame;
            const tImg = this.images.get(tPageIdx);
            if (tImg && tImg.complete && tImg.naturalWidth > 0 && typeof document !== "undefined") {
                const color = teamHex(teamColor);
                const key = `${teamIdx}:${color}`;
                let off = this.tinted.get(key);
                if (!off) {
                    off = document.createElement("canvas");
                    off.width = Math.max(1, tw);
                    off.height = Math.max(1, th);
                    const octx = off.getContext?.("2d");
                    if (octx) {
                        octx.drawImage(tImg, tx, ty, tw, th, 0, 0, tw, th);
                        octx.globalCompositeOperation = "source-atop";
                        octx.fillStyle = color;
                        octx.fillRect(0, 0, tw, th);
                    }
                    this.tinted.set(key, off);
                }
                ctx.drawImage(off, 0, 0, tw, th, dx + tox * scale, dy + toy * scale, tw * scale, th * scale);
            }
        }
        // Uniform studio ground & backlight lift so dark 1950s cameo backdrops read cleanly on dark panels (UI54)
        if (typeof ctx.createLinearGradient === "function" && typeof ctx.save === "function") {
            ctx.save();
            ctx.globalCompositeOperation = "screen";
            const lift = ctx.createLinearGradient(0, 0, 0, height);
            lift.addColorStop(0, "rgba(130, 148, 168, 0.16)");
            lift.addColorStop(0.62, "rgba(92, 108, 126, 0.08)");
            lift.addColorStop(1, "rgba(124, 142, 162, 0.22)");
            ctx.fillStyle = lift;
            ctx.fillRect(0, 0, width, height);
            ctx.restore();
        }
        return true;
    }

    destroy() {
        this.destroyed = true;
        this.tinted.clear();
        this.images.clear();
    }
}
