import { System } from "../ecs/System.js";
import { WILDLIFE_STEP } from "../game/wildlife.js";

const animations = {
    fly: ["fly", "flap", "glide"], swim: ["swim", "fin", "water"],
    run: ["run", "flee", "walk"], walk: ["walk", "creep"], attack: ["attack", "threaten"],
    dive: ["dive"], idle: ["perch", "idle"]
};

export class WildlifeLook extends System {
    constructor(world, { match, application, textures, tileSize, sight }) {
        super(world);
        Object.assign(this, { match, application, textures, tileSize, sight });
        this.sprites = new Map();
    }

    matchesEntity() { return false; }

    render() {
        const state = this.match.wildlife;
        if (!state || this.destroyed) return;
        const { wholeMap, viewerSides, grid } = this.sight();
        const t = state.elapsed / WILDLIFE_STEP;
        for (const a of state.animals) {
            let sprite = this.sprites.get(a);
            const x = a.prevX + (a.x - a.prevX) * t;
            const y = a.prevY + (a.y - a.prevY) * t;
            if (!wholeMap && !viewerSides.some((side) => grid?.isTileVisible(side, Math.floor(x), Math.floor(y)))) {
                if (sprite) sprite.visible = false;
                continue;
            }
            if (!sprite) {
                sprite = this.textures?.createAnimatedSprite?.(a.sprite, "idle");
                if (!sprite) continue;
                sprite.setSmooth();
                this.application.addToLayer(sprite, a.kind === "bird" ? "effects" : "units");
                this.sprites.set(a, sprite);
            }
            sprite.visible = true;
            const height = a.prevLift + (a.lift - a.prevLift) * t;
            sprite.position.set(x * this.tileSize, (y - height * 0.85) * this.tileSize);
            sprite.zIndex = y * this.tileSize;
            const name = animations[a.action].find((id) => sprite.frameCount(id)) ?? "idle";
            const frames = sprite.frameCount(name);
            if (frames) sprite.showFrame(name, Math.floor((state.tick + t) * (a.action === "idle" ? 1 : 3) + a.home.x) % frames);
            sprite.setHeading(a.heading);
        }
    }

    destroy() {
        for (const sprite of this.sprites.values()) sprite.destroy({ children: true });
        this.sprites.clear();
        super.destroy();
    }
}
