import { EmuFlock } from "./emuFlock.js";
import { EmuView, drawExclamation, drawFeather } from "./emuArt.js";

const FEATHERS_PER_SCARE = 9;
const GRAVITY = 160;

/**
 * The present-stealing emus. The Christmas round calls update(dt) once per
 * world step, render() once per frame, and scareAll() when a boomerang goes
 * off. Behaviour lives in emuFlock.js and the drawing in emuArt.js.
 */
export function createEmus(mode) {
    const flock = new EmuFlock(mode);
    const views = new Map(); // emu id -> EmuView
    const particles = []; // { sprite, vx, vy, spin, gravity, life, maxLife }

    const addParticle = (sprite, x, y, motion) => {
        sprite.position.set(x, y);
        mode.layers.actors.addChild(sprite);
        particles.push({ sprite, vx: 0, vy: 0, spin: 0, gravity: 0, ...motion, maxLife: motion.life });
    };

    const showEvent = ({ type, x, y }) => {
        if (type === "scare") {
            for (let i = 0; i < FEATHERS_PER_SCARE; i++) {
                addParticle(drawFeather(), x, y - 35, {
                    vx: (mode.random() - 0.5) * 190,
                    vy: -40 - mode.random() * 110,
                    spin: (mode.random() - 0.5) * 9,
                    gravity: GRAVITY,
                    life: 0.9 + mode.random() * 0.6
                });
            }
        }
        if (type === "scare" || type === "shrug") {
            addParticle(drawExclamation(), x, y - 80, { vy: -25, life: 0.8 });
        }
    };

    const updateParticles = (dt) => {
        for (let i = particles.length - 1; i >= 0; i--) {
            const p = particles[i];
            p.life -= dt;
            if (p.life <= 0) {
                p.sprite.destroy();
                particles.splice(i, 1);
                continue;
            }
            p.vy += p.gravity * dt;
            p.sprite.x += p.vx * dt;
            p.sprite.y += p.vy * dt;
            p.sprite.rotation += p.spin * dt;
            p.sprite.alpha = Math.min(1, (p.life / p.maxLife) * 2);
        }
    };

    return {
        flock,

        update(dt) {
            flock.update(dt);
            flock.events.splice(0).forEach(showEvent);
            updateParticles(dt);
        },

        render() {
            const present = new Set();
            for (const emu of flock.emus) {
                present.add(emu.id);
                let view = views.get(emu.id);
                if (!view) {
                    view = new EmuView(emu.kind);
                    views.set(emu.id, view);
                    mode.layers.actors.addChild(view.container);
                }
                const { presents } = mode.art; // the same wrapping the present had on the ground
                view.draw(emu, flock.elapsed, emu.crateId === null ? null : presents[emu.crateId % presents.length]);
            }
            for (const [id, view] of views) {
                if (present.has(id)) continue;
                view.destroy();
                views.delete(id);
            }
        },

        scareAll() {
            flock.scareAll();
        },

        destroy() {
            for (const view of views.values()) view.destroy();
            views.clear();
            for (const { sprite } of particles) if (!sprite.destroyed) sprite.destroy();
            particles.length = 0;
            flock.emus = [];
        }
    };
}
