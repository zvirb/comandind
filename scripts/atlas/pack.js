/**
 * Pure helpers for the atlas packer: no canvas or file access, so they can be
 * unit tested directly. See art/README.md for the source format.
 */

export const FRAME_EXTENSIONS = [".png", ".svg"];
export const MAX_ATLAS_PAGE_SIZE = 2048;

/** Source frame path without extension, relative to the sprite folder. */
export function framePath(animation, facing, frame) {
    return `${animation}/${facing}-${frame}`;
}

const isCount = (v) => Number.isInteger(v) && v >= 1;
const isUnit = (v) => typeof v === "number" && v >= 0 && v <= 1;

/**
 * Check a raw sprite.json and fill in defaults.
 * @returns {{config: object, errors: string[]}}
 */
export function normalizeSpriteConfig(raw) {
    const errors = [];
    const src = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
    const { size, anchor = [0.5, 0.5], facings = 1, team = false, shadow = false, placeholder = false, animations } = src;

    if (!Array.isArray(size) || size.length !== 2 || !size.every(isCount)) {
        errors.push("size must be [width, height] in whole pixels");
    }
    if (!Array.isArray(anchor) || anchor.length !== 2 || !anchor.every(isUnit)) {
        errors.push("anchor must be [x, y], each from 0 to 1");
    }
    if (!isCount(facings)) errors.push("facings must be a whole number of 1 or more");
    if (typeof team !== "boolean") errors.push("team must be true or false");
    if (typeof shadow !== "boolean") errors.push("shadow must be true or false");

    const normalized = {};
    const entries = Object.entries(animations && typeof animations === "object" ? animations : {});
    if (entries.length === 0) errors.push("animations must define at least one animation");
    for (const [name, animation] of entries) {
        const { frames = 1, fps = 10, loop = true } = animation || {};
        if (!/^[a-z0-9-]+$/.test(name)) errors.push(`animation name '${name}' must be lower-case letters, digits or -`);
        if (!isCount(frames)) errors.push(`animations.${name}.frames must be a whole number of 1 or more`);
        if (!(typeof fps === "number" && fps > 0)) errors.push(`animations.${name}.fps must be above 0`);
        normalized[name] = { frames, fps, loop: loop !== false };
    }

    const config = { size, anchor, facings, team, placeholder: placeholder === true, animations: normalized };
    if (shadow === true) {
        config.shadow = true;
        if (!Array.isArray(src.shadowSize) || src.shadowSize.length !== 2 || !src.shadowSize.every(isCount)) {
            errors.push("shadowSize must be [width, height] in whole pixels when shadow is true");
        } else {
            config.shadowSize = [...src.shadowSize];
        }
        const shadowAnchor = src.shadowAnchor ?? [0.5, 0.5];
        if (!Array.isArray(shadowAnchor) || shadowAnchor.length !== 2 || !shadowAnchor.every(isUnit)) {
            errors.push("shadowAnchor must be [x, y], each from 0 to 1");
        } else {
            config.shadowAnchor = [...shadowAnchor];
        }
        const shadowScale = src.shadowScale ?? 0.5;
        if (typeof shadowScale !== "number" || !Number.isFinite(shadowScale) || shadowScale <= 0 || shadowScale > 1) {
            errors.push("shadowScale must be a number above 0 and at most 1");
        } else {
            config.shadowScale = shadowScale;
        }
    }
    for (const key of ["density", "displayScale", "sizeFactor"]) {
        if (src[key] !== undefined) {
            if (typeof src[key] === "number" && src[key] > 0) config[key] = src[key];
            else errors.push(`${key} must be a positive number`);
        }
    }
    if (src.turretPivot !== undefined) {
        if (Array.isArray(src.turretPivot) && src.turretPivot.length === 2 && src.turretPivot.every((v) => typeof v === "number" && Number.isFinite(v))) {
            config.turretPivot = [...src.turretPivot];
        } else {
            errors.push("turretPivot must be [rightPx, backPx] finite numbers");
        }
    }
    if (src.bogieSpacingPx !== undefined) {
        if (typeof src.bogieSpacingPx === "number" && Number.isFinite(src.bogieSpacingPx) && src.bogieSpacingPx > 0) {
            config.bogieSpacingPx = src.bogieSpacingPx;
        } else {
            errors.push("bogieSpacingPx must be a positive finite number");
        }
    }
    if (src.couplerPx !== undefined) {
        const validCoupler = (point) => point && typeof point === "object"
            && Number.isFinite(point.x) && Number.isFinite(point.y);
        if (src.couplerPx && validCoupler(src.couplerPx.front) && validCoupler(src.couplerPx.rear)) {
            config.couplerPx = {
                front: { x: src.couplerPx.front.x, y: src.couplerPx.front.y },
                rear: { x: src.couplerPx.rear.x, y: src.couplerPx.rear.y }
            };
        } else {
            errors.push("couplerPx must contain finite front and rear {x, y} offsets");
        }
    }
    if (src.facingIds !== undefined) {
        if (Array.isArray(src.facingIds) && src.facingIds.length === facings && src.facingIds.every((v) => Number.isInteger(v) && v >= 0 && v <= 7)) {
            config.facingIds = [...src.facingIds];
        } else {
            errors.push("facingIds must be an array of integers (0..7) matching facings length");
        }
    }
    if (src.doors !== undefined) {
        const validDoor = (d) => d && typeof d === "object" && Number.isInteger(d.facing) && d.facing >= 0 && d.facing <= 7 && Number.isFinite(d.dx) && Number.isFinite(d.dz);
        if (Array.isArray(src.doors) && src.doors.length === facings && src.doors.every(validDoor)) {
            config.doors = src.doors.map((d) => ({ facing: d.facing, dx: d.dx, dz: d.dz }));
        } else {
            errors.push("doors must be an array of { facing, dx, dz } objects matching facings length");
        }
    }

    return { config, errors };
}

/** Every frame a sprite needs, as {animation, facing, frame}. */
export function expectedFrames(config) {
    const out = [];
    for (const [animation, { frames }] of Object.entries(config.animations)) {
        for (let facing = 0; facing < config.facings; facing++) {
            for (let frame = 0; frame < frames; frame++) out.push({ animation, facing, frame });
        }
    }
    return out;
}

/**
 * Bounding box of the non-transparent pixels in RGBA data. A fully
 * transparent image gives a 1x1 box so every frame still has a texture.
 */
export function trimBounds(data, width, height) {
    let left = width, top = height, right = -1, bottom = -1;
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            if (data[(y * width + x) * 4 + 3] === 0) continue;
            if (x < left) left = x;
            if (x > right) right = x;
            if (y < top) top = y;
            if (y > bottom) bottom = y;
        }
    }
    if (right < 0) return { x: 0, y: 0, width: 1, height: 1 };
    return { x: left, y: top, width: right - left + 1, height: bottom - top + 1 };
}

function shelfPack(rects, order, pageWidth, maxSize, padding) {
    const placements = new Array(rects.length);
    const pages = [];
    let page = null, x = 0, y = 0, shelf = 0;
    const newPage = () => {
        page = { width: 0, height: 0 };
        pages.push(page);
        x = padding;
        y = padding;
        shelf = 0;
    };
    newPage();
    for (const index of order) {
        const { width, height } = rects[index];
        if (x + width + padding > pageWidth) {
            x = padding;
            y += shelf + padding;
            shelf = 0;
        }
        if (y + height + padding > maxSize) newPage();
        placements[index] = { page: pages.length - 1, x, y };
        x += width + padding;
        shelf = Math.max(shelf, height);
        page.width = Math.max(page.width, x);
        page.height = Math.max(page.height, y + height + padding);
    }
    return { placements, pages };
}

/**
 * Place rectangles on as few, as small pages as a shelf packer can.
 * Output order matches input order and the result is deterministic.
 * @param {{width:number,height:number}[]} rects
 * @returns {{placements: {page:number,x:number,y:number}[], pages: {width:number,height:number}[]}}
 */
export function packRects(rects, { maxSize = 2048, padding = 2 } = {}) {
    if (rects.length === 0) return { placements: [], pages: [] };
    let widest = 0;
    for (const { width, height } of rects) {
        if (Math.max(width, height) + 2 * padding > maxSize) {
            throw new Error(`A ${width}x${height} frame does not fit a ${maxSize}px atlas page`);
        }
        widest = Math.max(widest, width + 2 * padding);
    }
    const order = rects.map((_, i) => i)
        .sort((a, b) => rects[b].height - rects[a].height || rects[b].width - rects[a].width || a - b);

    let best = null;
    const area = ({ pages }) => pages.reduce((sum, p) => sum + p.width * p.height, 0);
    for (let width = maxSize; width >= widest; width = Math.floor(width / 2)) {
        const result = shelfPack(rects, order, width, maxSize, padding);
        if (!best || result.pages.length < best.pages.length
            || (result.pages.length === best.pages.length && area(result) < area(best))) best = result;
    }
    return best;
}

/** 1536 -> "1.5 KB". */
export function formatBytes(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / 1048576).toFixed(2)} MB`;
}
