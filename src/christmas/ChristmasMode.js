import * as PIXI from "pixi.js";
import {
    TransformComponent, VelocityComponent, SpriteComponent, MovementComponent, SelectableComponent
} from "../ecs/Component.js";
import { AtlasSprite } from "../rendering/AtlasSprite.js";
import {
    FIELD, START_UTES, MAX_UTES, createChristmasState, stepChristmas, takeCrate, dropCrate, loseCrate, addCheer,
    clampToField, uteSpeed, rankFor, fitZoom, cameraBounds
} from "./christmasRules.js";
import { createChristmasArt, destroyChristmasArt, BULBS, GROUND_COLOR, ROO_FRAMES } from "./christmasArt.js";
import { ChristmasHud } from "./ChristmasHud.js";
import { ChristmasSound } from "./christmasSound.js";
import { createEmus } from "./emus.js";

const UTE_UNIT = "harvester"; // unarmed, and "collect things" is its whole job
const ROO_PAIRS = 3;
const SLEIGH_LIFT = 165; // how high the team is drawn above its shadow
const FLOAT_SECONDS = 1.6;
const CLICK_RADIUS = 45; // how close to a present a click still means "get that one"

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const nearestTo = (point, items) =>
    items.reduce((best, item) => (best && distance(point, best) <= distance(point, item) ? best : item), null);

/** True when the page was opened with `?xmas=1`, which switches the mode on in Skirmish Setup. */
export function isChristmasLink(search = typeof window !== "undefined" ? window.location.search : "") {
    return new URLSearchParams(search).get("xmas") === "1";
}

/**
 * The Aussie Christmas mode: draws and drives the rules in christmasRules.js
 * inside a running GameScene. The scene calls update() after every world
 * step, render() after the world is drawn, and destroy() when it exits.
 */
export class ChristmasMode {
    constructor(scene) {
        const { application, camera } = scene.services;
        this.scene = scene;
        this.camera = camera;
        this.random = Math.random;
        this.state = createChristmasState();
        this.clock = 0;
        this.art = createChristmasArt();
        this.sound = new ChristmasSound();
        this.hud = new ChristmasHud();
        this.crateSprites = new Map();
        this.hats = new Map();
        this.floats = [];

        this.layers = {
            ground: new PIXI.Container(),
            actors: new PIXI.Container(),
            sky: new PIXI.Container()
        };
        application.layers.terrain.addChild(this.layers.ground);
        application.layers.effects.addChild(this.layers.actors, this.layers.sky);

        this.drawField();
        this.team = this.createTeam();

        this.fitCamera();
        this.utes = [];
        for (let i = 0; i < START_UTES; i++) this.addUte(FIELD.width / 2 + (i - 1) * 110, FIELD.height / 2);
        scene.pathfindingSystem.groupSpacing = 90;
        this.trackUtes();

        this.emus = createEmus(this);
        this.say("G'day, Commander. Christmas truce is on. Grab the presents!");
    }

    // --- For the emus -----------------------------------------------------

    takeCrate(id) { return takeCrate(this.state, id); }
    dropCrate(id, x, y) { return dropCrate(this.state, id, x, y); }
    loseCrate(id) { return loseCrate(this.state, id); }
    addCheer(amount) { return addCheer(this.state, amount); }

    /** Show and speak an announcer line. */
    say(line) {
        this.hud.say(line);
        this.sound.speak(line);
    }

    // --- Setup ------------------------------------------------------------

    drawField() {
        // The same dirt runs on past the field for windows of another shape
        const outback = new PIXI.Graphics();
        outback.rect(-FIELD.width, -FIELD.height * 2, FIELD.width * 3, FIELD.height * 5).fill(GROUND_COLOR);
        this.layers.ground.addChild(outback, new PIXI.Sprite(this.art.ground));

        this.bulbs = BULBS.map(({ x, y, color }) => {
            const bulb = new PIXI.Graphics();
            bulb.circle(0, 0, 9).fill({ color, alpha: 0.3 });
            bulb.circle(0, 0, 4.5).fill(color);
            bulb.position.set(x, y);
            this.layers.ground.addChild(bulb);
            return bulb;
        });
    }

    /** Santa's team, built facing right; the whole container is mirrored to fly left. */
    createTeam() {
        const team = new PIXI.Container();
        team.visible = false;
        const add = (texture, x, y) => {
            const sprite = new PIXI.Sprite(texture);
            sprite.anchor.set(0.5);
            sprite.position.set(x, y);
            team.addChild(sprite);
            return sprite;
        };
        for (let i = 0; i <= ROO_PAIRS; i++) add(this.art.shadow, 20 + i * 100, SLEIGH_LIFT);
        this.reins = new PIXI.Graphics();
        team.addChild(this.reins);
        this.roos = [];
        for (let pair = 0; pair < ROO_PAIRS; pair++) {
            for (const near of [false, true]) {
                const leader = near && pair === ROO_PAIRS - 1;
                const frames = leader ? this.art.leaders : this.art.roos;
                const roo = {
                    sprite: add(frames[0], 0, 0),
                    frames,
                    x: 135 + pair * 100 + (near ? 14 : 0),
                    y: near ? 16 : -14,
                    phase: pair * 0.9 + (near ? 0.5 : 0)
                };
                roo.sprite.x = roo.x;
                this.roos.push(roo);
            }
        }
        this.sleighSprite = add(this.art.sleigh, 0, 0);
        this.layers.sky.addChild(team);
        return team;
    }

    addUte(x, y) {
        const entity = this.scene.entityFactory.createPlayerUnit(UTE_UNIT, x, y);
        if (!entity) return;
        const { sprite } = entity.getComponent(SpriteComponent);
        // Real harvester art, when it lands, keeps its own look under the hat
        if (!(sprite instanceof AtlasSprite)) sprite.texture = this.art.ute;
        entity.getComponent(SelectableComponent).selectableRadius = 42;

        const hat = new PIXI.Sprite(this.art.hat);
        hat.anchor.set(0.4, 0.85);
        hat.scale.set(1.35);
        this.layers.actors.addChild(hat);
        this.hats.set(entity, hat);
        this.utes.push(entity);
    }

    fitCamera() {
        const { camera } = this;
        camera.zoom(fitZoom(camera.screenWidth, camera.screenHeight));
        this.updateBounds();
        camera.setPosition(
            (FIELD.width - camera.screenWidth / camera.scale) / 2,
            (FIELD.height - camera.screenHeight / camera.scale) / 2
        );
    }

    updateBounds() {
        const { camera } = this;
        const { x, y, width, height } = cameraBounds(camera.screenWidth, camera.screenHeight, camera.scale);
        camera.setBounds(x, y, width, height);
    }

    // --- Every world step -------------------------------------------------

    /** Keep the utes on the field at the current speed, and tell the rules where they are. */
    trackUtes() {
        const speed = uteSpeed(this.state);
        this.utes = this.utes.filter((entity) => {
            if (entity.active) return true;
            this.hats.get(entity)?.destroy();
            this.hats.delete(entity);
            return false;
        });
        for (const entity of this.utes) {
            const movement = entity.getComponent(MovementComponent);
            movement.speed = speed;
            entity.getComponent(VelocityComponent).maxSpeed = speed;
            for (const point of movement.path) Object.assign(point, clampToField(point.x, point.y));
        }
        this.state.utes = this.utes.map((entity) => {
            const { x, y } = entity.getComponent(TransformComponent);
            return { id: entity.id, x, y };
        });
    }

    update(dt) {
        this.clock += dt;
        this.updateBounds();
        this.trackUtes();
        this.emus.update(dt);
        for (const event of stepChristmas(this.state, dt, this.random)) this.handle(event);

        for (const float of this.floats) {
            float.age += dt;
            float.text.y -= 34 * dt;
            float.text.alpha = Math.min(1, 2 * (1 - float.age / FLOAT_SECONDS));
            if (float.age >= FLOAT_SECONDS) float.text.destroy(true);
        }
        this.floats = this.floats.filter((float) => float.age < FLOAT_SECONDS);
    }

    handle(event) {
        switch (event.type) {
        case "sleigh":
            this.sound.jingle();
            if (this.state.passes === 2) this.say("Santa's back. The roos had a smoko.");
            break;
        case "landed":
            this.sound.thud();
            break;
        case "surprise":
            this.open(event);
            break;
        case "over":
            this.scene.endMatch("Merry Chrissie!");
            break;
        }
    }

    open({ surprise, x, y }) {
        this.sound.collect();
        this.floatText(`${surprise.label}  +${surprise.cheer}`, x, y - 30);
        let line = surprise.line;
        if (surprise.effect === "ute") {
            if (this.utes.length < MAX_UTES) this.addUte(x, y);
            else line = "Another ute? The driveway is full, mate.";
        }
        if (surprise.effect === "boomerang") this.emus.scareAll();
        this.say(line);
    }

    floatText(message, x, y) {
        const text = new PIXI.Text({
            text: message,
            style: {
                fontFamily: "Trebuchet MS, Verdana, sans-serif", fontSize: 26, fontWeight: "bold",
                fill: 0xffe27a, stroke: { color: 0x4a1c0a, width: 5 }
            }
        });
        text.anchor.set(0.5);
        text.position.set(x, y);
        this.layers.sky.addChild(text);
        this.floats.push({ text, age: 0 });
    }

    // --- Every drawn frame ------------------------------------------------

    render() {
        this.renderTeam();
        this.renderCrates();
        for (const [entity, hat] of this.hats) {
            const sprite = entity.active && entity.getComponent(SpriteComponent)?.sprite;
            hat.visible = Boolean(sprite);
            if (sprite) hat.position.set(sprite.x, sprite.y);
        }
        this.bulbs.forEach((bulb, i) => { bulb.alpha = 0.6 + 0.4 * Math.sin(this.clock * 4 + i * 1.7); });
        this.emus.render();
        this.hud.update(this.state);
    }

    renderTeam() {
        const { sleigh } = this.state;
        this.team.visible = Boolean(sleigh);
        if (!sleigh) return;
        const bob = 6 * Math.sin(this.clock * 3);
        this.team.position.set(sleigh.x, sleigh.y - SLEIGH_LIFT);
        this.team.scale.x = sleigh.dir;
        this.sleighSprite.y = bob;

        this.reins.clear();
        for (const roo of this.roos) {
            const hop = Math.abs(Math.sin(this.clock * 5 + roo.phase));
            roo.sprite.texture = roo.frames[Math.round(hop * (ROO_FRAMES - 1))];
            roo.sprite.y = roo.y - 26 * hop;
            this.reins.moveTo(56, bob + 6).lineTo(roo.x + 8, roo.sprite.y - 2);
        }
        this.reins.stroke({ width: 2.5, color: 0x5a1a12 });
    }

    renderCrates() {
        const seen = new Set();
        for (const crate of this.state.crates) {
            seen.add(crate.id);
            let view = this.crateSprites.get(crate.id);
            if (!view) {
                view = this.createCrateView(crate.id);
                this.crateSprites.set(crate.id, view);
            }
            const falling = crate.status === "falling";
            view.visible = crate.status !== "carried";
            view.position.set(crate.x, crate.y);
            view.present.y = -crate.height - (falling ? 0 : 3 * Math.abs(Math.sin(this.clock * 3 + crate.id)));
            view.present.rotation = falling ? 0.16 * Math.sin(this.clock * 2.5 + crate.id) : 0;
            view.parachute.visible = view.shadow.visible = falling;
        }
        for (const [id, view] of this.crateSprites) {
            if (seen.has(id)) continue;
            view.destroy({ children: true });
            this.crateSprites.delete(id);
        }
    }

    createCrateView(id) {
        const view = new PIXI.Container();
        view.shadow = new PIXI.Sprite(this.art.shadow);
        view.shadow.anchor.set(0.5);
        view.shadow.scale.set(0.5);
        view.shadow.y = 18;
        view.present = new PIXI.Container();
        view.parachute = new PIXI.Sprite(this.art.parachute);
        view.parachute.anchor.set(0.5, 1);
        view.parachute.y = -8;
        const box = new PIXI.Sprite(this.art.presents[id % this.art.presents.length]);
        box.anchor.set(0.5);
        view.present.addChild(view.parachute, box);
        view.addChild(view.shadow, view.present);
        this.layers.actors.addChild(view);
        return view;
    }

    // --- Scene hooks ------------------------------------------------------

    toggleMute() {
        this.hud.say(this.sound.toggleMute() ? "Sound off. Peace on earth." : "Sound on. Sorry, neighbours.");
    }

    showKeys(keyMap) {
        this.hud.showKeys(keyMap);
    }

    /**
     * After a move order on a present, send the nearest selected ute right to
     * it: group orders spread the utes around the clicked point, not onto it.
     */
    onOrder(event) {
        const { selectionSystem, services } = this.scene;
        const point = this.camera.screenToWorld(event.clientX, event.clientY, services.application.view);
        const crate = nearestTo(point, this.state.crates.filter((c) => c.status !== "carried"));
        if (!crate || distance(point, crate) > CLICK_RADIUS) return;
        const selected = this.utes.filter((entity) => selectionSystem.selectedEntities.has(entity));
        const ids = new Set(selected.map((entity) => entity.id));
        const ute = nearestTo(crate, this.state.utes.filter(({ id }) => ids.has(id)));
        if (!ute) return;
        selected.find((entity) => entity.id === ute.id).getComponent(MovementComponent).setTarget(crate.x, crate.y);
    }

    /** What the results screen says about this round. */
    results() {
        const { cheer, opened } = this.state;
        return {
            title: "Merry Chrissie!",
            subtitle: `${opened} presents opened, ${cheer} cheer. Your rank: ${rankFor(cheer)}`
        };
    }

    destroy() {
        this.emus.destroy();
        this.hud.destroy();
        this.sound.destroy();
        this.camera.clearBounds();
        for (const layer of Object.values(this.layers)) layer.destroy({ children: true });
        destroyChristmasArt(this.art);
        this.crateSprites.clear();
        this.hats.clear();
        this.floats = [];
        this.utes = [];
    }
}
