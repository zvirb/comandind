import { Matrix } from "pixi.js";
import { SpriteComponent, TransformComponent, UnitComponent, BuildingComponent } from "../ecs/Component.js";

// The atlas packs trimmed rectangles. Restore each part's offset in the
// untrimmed image before applying its anchor and the parent's display scale.
export function spriteLayers(sprite, layers = [], px = 0, py = 0, parentScale = 1, bend = null) {
    if (!sprite.visible) return layers;
    const x = px + sprite.x * parentScale, y = py + sprite.y * parentScale;
    const scale = parentScale * sprite.scale.x;
    // A vehicle bent onto a slope or a soldier leaning (U44): skew and a height unlike the width, about its place
    const skewX = sprite.skew?.x || 0, skewY = sprite.skew?.y || 0;
    const depth = sprite.scale.x ? sprite.scale.y / sprite.scale.x : 1;
    if (!bend && (skewX || skewY || Math.abs(depth - 1) > 1e-6)) {
        bend = { ox: x, oy: y, a: Math.cos(skewY), b: Math.sin(skewY), c: Math.sin(skewX) * depth, d: Math.cos(skewX) * depth };
    }
    const { source, frame, trim, orig } = sprite.texture;
    if (source?.resource && frame.width && frame.height) {
        layers.push({
            image: source.resource, frame, tint: sprite.tint ?? 0xffffff,
            width: frame.width * scale, height: frame.height * scale,
            x: x + ((trim?.x || 0) - orig.width * sprite.anchor.x) * scale,
            y: y + ((trim?.y || 0) - orig.height * sprite.anchor.y) * scale,
            bend
        });
    }
    if (sprite.teamLayer) spriteLayers(sprite.teamLayer, layers, x, y, scale, bend);
    for (const gun of sprite.turretSprites || []) spriteLayers(gun, layers, x, y, scale, bend);
    return layers;
}

const sameBend = (a, b) => a === b || (Boolean(a) && Boolean(b)
    && a.ox === b.ox && a.oy === b.oy && a.a === b.a && a.b === b.b && a.c === b.c && a.d === b.d);

function paintLayer(ctx, layer, view) {
    const { bend } = layer;
    if (bend) {
        ctx.save();
        ctx.transform(bend.a, bend.b, bend.c, bend.d, bend.ox - bend.a * bend.ox - bend.c * bend.oy, bend.oy - bend.b * bend.ox - bend.d * bend.oy);
        paintFlat(ctx, layer, view);
        ctx.restore();
        return;
    }
    paintFlat(ctx, layer, view);
}

function paintFlat(ctx, layer, view) {
    const f = layer.frame;
    if (layer.tint === 0xffffff) {
        ctx.drawImage(layer.image, f.x, f.y, f.width, f.height, layer.x, layer.y, layer.width, layer.height);
        return;
    }
    // Bound the tint cache so long matches never keep an entire atlas in RAM twice.
    const cache = view.tints ??= new Map();
    let tinted = cache.get(f);
    if (tinted?.color !== layer.tint) {
        const mask = document.createElement("canvas");
        mask.width = f.width;
        mask.height = f.height;
        const brush = mask.getContext("2d");
        brush.drawImage(layer.image, f.x, f.y, f.width, f.height, 0, 0, f.width, f.height);
        brush.globalCompositeOperation = "multiply";
        brush.fillStyle = "#" + layer.tint.toString(16).padStart(6, "0");
        brush.fillRect(0, 0, f.width, f.height);
        brush.globalCompositeOperation = "destination-in";
        brush.drawImage(layer.image, f.x, f.y, f.width, f.height, 0, 0, f.width, f.height);
        tinted = { color: layer.tint, mask };
        if (cache.size >= 64) cache.delete(cache.keys().next().value);
        cache.set(f, tinted);
    }
    ctx.drawImage(tinted.mask, layer.x, layer.y, layer.width, layer.height);
}

// Take only the visible atlas frames. No ECS objects or commands go to the popup.
export function visibleFrames(scene, views = []) {
    const frames = [];
    const sight = scene.getLocalSightMode?.();
    for (const entity of scene.world.entities) {
        if (!entity.active || !scene.contacts?.shows(entity, sight)) continue;
        const art = entity.getComponent(SpriteComponent);
        const sprite = art?.sprite;
        const pos = entity.getComponent(TransformComponent);
        if (!pos || !art?.visible || !sprite?.visible) continue;
        if (!views.some(({ camera }) => {
            const dx = sprite.x - camera.x, dy = sprite.y - camera.y;
            return dx > -300 && dy > -300 && dx < camera.screenWidth / camera.scale + 300
                && dy < camera.screenHeight / camera.scale + 300;
        })) continue;
        const owner = entity.getComponent(UnitComponent) ?? entity.getComponent(BuildingComponent);
        const own = (owner?.playerId ?? owner?.faction) === scene.playerId;
        frames.push({
            x: sprite.x, y: sprite.y, own,
            selected: scene.selectionSystem.selectedEntities.has(entity),
            layers: spriteLayers(sprite)
        });
    }
    return frames.sort((a, b) => a.y - b.y);
}

// Reuse the host GPU and its bounded chunk cache. The main viewport is restored
// by GameScene immediately afterwards, before the normal stage is rendered.
export function prepareTerrain(scene, view) {
    const { application } = scene.services;
    const { camera, ground } = view;
    const { x, y, scale, screenWidth: w, screenHeight: h } = camera;
    const now = performance.now();
    const key = [x, y, scale, w, h, scene.terrainRenderer.treeVersion].join("/");
    if (key === view.key && now - view.stamp < 2500) return;
    const terrain = scene.terrainRenderer;
    terrain.updateViewport({ x, y, width: w / scale, height: h / scale });
    const sx = scale * application.renderer.screen.width / w;
    const sy = scale * application.renderer.screen.height / h;
    application.renderer.render({
        container: terrain.container, clear: true,
        transform: new Matrix(sx, 0, 0, sy, -x * sx, -y * sy)
    });
    if (ground.width !== w) ground.width = w;
    if (ground.height !== h) ground.height = h;
    ground.getContext("2d").drawImage(application.view, 0, 0, w, h);
    view.key = key;
    view.stamp = now;
}

function sameFrames(frames, previous) {
    return frames.length === previous.length && frames.every((item, i) => {
        const prior = previous[i];
        return item.x === prior.x && item.y === prior.y && item.selected === prior.selected
            && item.own === prior.own && item.layers.length === prior.layers.length
            && item.layers.every((layer, j) => {
                const old = prior.layers[j];
                return layer.frame === old.frame && layer.image === old.image && layer.tint === old.tint
                    && layer.x === old.x && layer.y === old.y && layer.width === old.width && layer.height === old.height
                    && sameBend(layer.bend, old.bend);
            });
    });
}

export function drawView(scene, view, frames) {
    const { canvas, camera, ground } = view;
    const ctx = canvas.getContext("2d");
    const { x, y, scale } = camera;
    const grid = scene.dayNight?.visibilityGrid ?? scene.contacts.grid;
    const { wholeMap, viewerSides } = scene.getLocalSightMode();
    const tile = scene.terrainRenderer.grid.tileSize;
    const right = x + canvas.width / scale;
    const bottom = y + canvas.height / scale;
    const visible = frames.filter(item => item.x >= x - 300 && item.x <= right + 300
        && item.y >= y - 300 && item.y <= bottom + 300);
    const fog = wholeMap ? "all" : viewerSides.map(id => id + "/" + grid?.layers?.get(String(id))?.version).join(",");
    // Do not composite a stationary front again until something it can see changes.
    const last = view.painted;
    if (last && !view.drag && last.stamp === view.stamp && last.grid === grid && last.fog === fog
        && sameFrames(visible, last.visible)) return;
    view.painted = view.drag ? null : { stamp: view.stamp, grid, fog, visible };
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(ground, 0, 0);
    ctx.setTransform(scale, 0, 0, scale, -x * scale, -y * scale);
    if (grid && !wholeMap) {
        for (let j = Math.floor(y / tile); j * tile < bottom; j++) {
            for (let i = Math.floor(x / tile); i * tile < right; i++) {
                if (grid.isVisibleToTeam(viewerSides, i, j)) continue;
                ctx.fillStyle = grid.isExploredByTeam(viewerSides, i, j) ? "#090e1688" : "#090e16";
                ctx.fillRect(i * tile, j * tile, tile + 0.5, tile + 0.5);
            }
        }
    }
    for (const item of visible) {
        for (const layer of item.layers) paintLayer(ctx, layer, view);
        if (!item.selected && item.layers.length) continue;
        ctx.strokeStyle = item.selected ? "#91ff96" : item.own ? "#73cfff" : "#ffc165";
        ctx.lineWidth = 2 / scale;
        ctx.beginPath();
        ctx.ellipse(item.x, item.y, 18, 11, 0, 0, Math.PI * (item.selected ? 2 : 0.65));
        ctx.stroke();
    }
    if (view.drag) {
        const { start, end } = view.drag;
        ctx.strokeStyle = "#91ff96";
        ctx.strokeRect(start.x, start.y, end.x - start.x, end.y - start.y);
    }
}
