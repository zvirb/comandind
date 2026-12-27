/**
 * Shows what HerdSystem runs: the wheat round each farm as it ripens, the
 * pasture with its fence and gate, and the animals as they walk and graze.
 * It only reads the simulation.
 */

import * as PIXI from "pixi.js";
import { SpriteComponent } from "../ecs/Component.js";
import { AnimalComponent } from "../ecs/ResourceComponents.js";
import { System } from "../ecs/System.js";

/** Under the lines and rubble on the ground (-1 and -0.5). */
const FIELD_Z = -2;
/** Wheat frames: 0 to 4 grow, 5 is just cut. */
const CUT = 5;
const CUT_SHARE = 0.12;
const TURF = { temperate: [0x5d8641, 0x7eb34d], desert: [0xae9563, 0x9c9b4d], winter: [0xcfd9df, 0x8da18f] };
const [POST, RAIL, OUTLINE] = [0x7a5230, 0xa4784b, 0x141418];
const RAIL_HEIGHTS = [-10, -5];

export class FarmLookSystem extends System {
    constructor(world, { application, textures, herds, tileMap, biome }) {
        super(world);
        this.requiredComponents = [AnimalComponent, SpriteComponent];
        this.priority = 9.5; // before RenderingSystem
        Object.assign(this, { application, textures, herds, tileMap, turf: TURF[biome] ?? TURF.temperate });
        this.fields = new Map(); // farm id -> { key, container, wheat, frame }
    }

    render() {
        super.render();
        if (this.destroyed) return;
        for (const entity of this.entities) this.showAnimal(entity);
        for (const id of [...this.fields.keys()]) if (!this.herds.farms.has(id)) this.clear(id);
        for (const [id, laid] of this.herds.farms) this.showFields(id, laid);
    }

    showAnimal(entity) {
        const { sprite } = entity.getComponent(SpriteComponent);
        const { species, path } = entity.getComponent(AnimalComponent);
        const animation = `${species}-${path.length > 0 ? "walk" : "graze"}`;
        if (sprite?.setAnimation && sprite.animation !== animation) sprite.setAnimation(animation);
    }

    clear(id) {
        this.fields.get(id)?.container.destroy({ children: true });
        this.fields.delete(id);
    }

    showFields(id, { farm, wheat, pen }) {
        const key = JSON.stringify([this.tileMap.width, wheat, pen]);
        if (this.fields.get(id)?.key !== key) {
            this.clear(id);
            this.fields.set(id, this.drawFields(key, wheat, pen));
        }
        const field = this.fields.get(id);
        const frame = farm.ripe < CUT_SHARE ? CUT : Math.floor(((farm.ripe - CUT_SHARE) / (1 - CUT_SHARE)) * CUT);
        if (frame === field.frame) return;
        field.frame = frame;
        const texture = this.textures?.getFrameTexture("farm-resources", "wheat", frame);
        if (texture) for (const sprite of field.wheat) sprite.texture = texture;
    }

    drawFields(key, tiles, pen) {
        const container = new PIXI.Container();
        container.eventMode = "none";
        container.zIndex = FIELD_Z;
        if (pen) container.addChild(this.drawPen(pen));
        const { tileSize, width } = this.tileMap;
        const wheat = tiles.map((tile) => {
            const sprite = container.addChild(new PIXI.Sprite());
            // The plot on the picture has its middle a little under that of the picture
            sprite.anchor.set(0.5, 0.57);
            sprite.position.set((tile % width + 0.5) * tileSize, (Math.floor(tile / width) + 0.5) * tileSize);
            sprite.scale.set(1.16, 1.5);
            return sprite;
        });
        this.application.addToLayer(container, "buildings");
        return { key, container, wheat, frame: null };
    }

    drawPen({ tiles, gate }) {
        const { tileSize: t, width } = this.tileMap;
        const inside = new Set(tiles);
        const g = new PIXI.Graphics();
        const [turf, tuft] = this.turf;
        for (const tile of tiles) g.rect(tile % width * t, Math.floor(tile / width) * t, t, t);
        g.fill(turf);
        for (const tile of tiles) {
            const [x, y] = [tile % width * t, Math.floor(tile / width) * t];
            for (let i = 0; i < 4; i++) {
                // Scattered, but the same each time it is drawn
                const [tx, ty] = [x + 6 + (tile * 13 + i * 17) % (t - 12), y + 8 + (tile * 7 + i * 23) % (t - 12)];
                g.moveTo(tx - 2, ty - 4).lineTo(tx, ty).lineTo(tx + 2, ty - 4);
            }
        }
        g.stroke({ width: 1.5, color: tuft });

        const posts = new Map();
        const rails = [];
        for (const tile of tiles) {
            const [tx, ty] = [tile % width, Math.floor(tile / width)];
            for (const [dx, dy, x1, y1, x2, y2] of [[0, -1, 0, 0, 1, 0], [0, 1, 0, 1, 1, 1], [-1, 0, 0, 0, 0, 1], [1, 0, 1, 0, 1, 1]]) {
                const next = tile + dx + dy * width;
                if (inside.has(next)) continue;
                const [a, b] = [{ x: (tx + x1) * t, y: (ty + y1) * t }, { x: (tx + x2) * t, y: (ty + y2) * t }];
                for (const post of [a, b]) posts.set(`${post.x},${post.y}`, post);
                // The gate stands open
                if (gate?.inside !== tile || gate.outside !== next) rails.push([a, b]);
            }
        }
        for (const [w, color] of [[4, OUTLINE], [2.2, RAIL]]) {
            for (const [a, b] of rails) for (const h of RAIL_HEIGHTS) g.moveTo(a.x, a.y + h).lineTo(b.x, b.y + h);
            g.stroke({ width: w, color });
        }
        for (const { x, y } of [...posts.values()].sort((a, b) => a.y - b.y)) g.rect(x - 2.5, y - 13, 5, 15);
        g.fill(POST).stroke({ width: 1, color: OUTLINE });
        return g;
    }

    destroy() {
        for (const id of [...this.fields.keys()]) this.clear(id);
        super.destroy();
    }
}
