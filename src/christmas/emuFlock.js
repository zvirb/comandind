/**
 * The emu mob's brain. Pure logic, no PIXI or DOM.
 *
 * Emus dash on in waves, wait under parachutes, pinch presents once they land
 * and leg it for the nearest edge. A ute that gets close scares an emu into dropping its loot. Big Kev,
 * the boss, takes two scares. Everything the flock needs from the round comes
 * through `mode` (see createEmus in emus.js for the calls it uses).
 */

export const FIELD = { width: 1600, height: 900 };
export const SCARE_RADIUS = 70;
export const EMU_SPEED = { dash: 165, loaded: 100, loiter: 60, leave: 120, panic: 280 };

const FIRST_WAVE_AT = 8;
const MAX_EMUS = 16;
const PECK_REACH = 18;
const PECK_TIME = 0.5;
const BORED_AFTER = 9;
const OFF_FIELD = 50; // how far past the edge an emu is gone for good
const DROP_INSET = 40; // dropped presents stay this far inside the field
const WARY_RADIUS = 190; // a loaded emu swerves away from utes this close
const SHRUG_TIME = 1.6; // Big Kev can't be scared again until this passes
const KEV_ARRIVES = [0.4, 0.8]; // share of the round gone
const LINE_GAP = 4;

const LINES = {
    first: ["EMUS! Guard the prezzies!"],
    wave: ["More emus! They've brought mates.", "Incoming beaks!", "The mob is back, and it's peckish."],
    kev: ["Uh oh. It's Big Kev. He takes two scares."],
    shrug: ["Big Kev is unimpressed. Again!"],
    drop: ["Dropped it! Feathers everywhere.", "Oi! Give that back!", "Shoo, ya overgrown chook!"],
    escape: ["An emu legged it with a prezzie!", "Emus {escapes}, Christmas nil.", "That one was probably socks anyway."]
};

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export class EmuFlock {
    constructor(mode, field = FIELD) {
        this.mode = mode;
        this.field = field;
        this.emus = [];
        this.events = []; // { type, x, y } for the view to draw; it empties the list
        this.roundLength = Math.max(1, mode.state.timeLeft);
        this.elapsed = 0;
        this.nextWaveAt = FIRST_WAVE_AT;
        this.waves = 0;
        this.kevsSent = 0;
        this.escapes = 0; // presents lost for good
        this.nextId = 1;
        this.lastLineAt = -Infinity;
    }

    /** 0 at the start of the round, 1 at the end. */
    get progress() {
        return clamp(1 - this.mode.state.timeLeft / this.roundLength, 0, 1);
    }

    update(dt) {
        this.elapsed += dt;
        if (this.mode.state.timeLeft > 0) this.sendWaves();
        for (const emu of this.emus) this.updateEmu(emu, dt);
        this.emus = this.emus.filter((emu) => !emu.gone);
    }

    /** The boomerang: every emu drops what it has and bolts, Big Kev included. */
    scareAll() {
        const running = this.emus.filter((emu) => emu.state !== "panic");
        for (const emu of running) this.panic(emu, null);
    }

    sendWaves() {
        if (this.elapsed >= this.nextWaveAt) {
            const size = Math.round(lerp(3, 7, this.progress));
            const edge = this.randomEdgePoint();
            for (let i = 0; i < size; i++) this.spawn("emu", edge, i);
            this.say(this.waves === 0 ? "first" : "wave", this.waves === 0);
            this.waves++;
            this.nextWaveAt = this.elapsed + lerp(14, 8, this.progress);
        }
        if (this.kevsSent < KEV_ARRIVES.length && this.progress >= KEV_ARRIVES[this.kevsSent]) {
            this.kevsSent++;
            this.spawn("kev", this.randomEdgePoint(), 0);
            this.say("kev", true);
        }
    }

    spawn(kind, at, index = 0) {
        // Big Kev always gets in; the mob waits its turn
        if (kind !== "kev" && this.emus.length >= MAX_EMUS) return null;
        const { random } = this.mode;
        const emu = {
            id: this.nextId++,
            kind,
            x: at.x + (index % 2 ? 1 : -1) * Math.ceil(index / 2) * 34 * at.alongX,
            y: at.y + (index % 2 ? 1 : -1) * Math.ceil(index / 2) * 34 * at.alongY,
            facing: at.x > this.field.width / 2 ? -1 : 1,
            speed: 0,
            pace: lerp(0.9, 1.1, random()),
            stride: random() * Math.PI * 2,
            state: "dash",
            timer: 0,
            targetId: null,
            crateId: null,
            goal: null,
            scaresLeft: kind === "kev" ? 2 : 1,
            shrug: 0,
            gone: false
        };
        this.emus.push(emu);
        return emu;
    }

    randomEdgePoint() {
        const { random } = this.mode;
        const { width, height } = this.field;
        const side = Math.floor(random() * 4) % 4;
        const along = lerp(0.2, 0.8, random());
        if (side === 0) return { x: -30, y: height * along, alongX: 0, alongY: 1 };
        if (side === 1) return { x: width + 30, y: height * along, alongX: 0, alongY: 1 };
        if (side === 2) return { x: width * along, y: -30, alongX: 1, alongY: 0 };
        return { x: width * along, y: height + 30, alongX: 1, alongY: 0 };
    }

    updateEmu(emu, dt) {
        emu.speed = 0;
        emu.shrug = Math.max(0, emu.shrug - dt);
        const scarer = this.nearestUte(emu, SCARE_RADIUS);
        if (scarer && emu.state !== "panic" && emu.shrug === 0) this.scare(emu, scarer);

        switch (emu.state) {
        case "dash":
        case "loiter":
            this.hunt(emu, dt);
            break;
        case "peck":
            this.peck(emu, dt);
            break;
        case "loaded":
            this.run(emu, this.exitHeading(emu), EMU_SPEED.loaded, dt);
            break;
        case "leave":
        case "panic":
            this.run(emu, emu.goal, EMU_SPEED[emu.state], dt);
            break;
        }
        if (this.isOffField(emu) && ["loaded", "leave", "panic"].includes(emu.state)) this.leaveField(emu);
    }

    hunt(emu, dt) {
        let crate = this.wantedCrate(emu.targetId);
        if (!crate) {
            crate = this.pickCrate(emu);
            emu.targetId = crate ? crate.id : null;
        }
        if (!crate) {
            this.loiter(emu, dt);
            return;
        }
        emu.state = "dash";
        emu.timer = 0;
        if (distance(emu, crate) <= PECK_REACH) {
            if (crate.status === "falling") return; // wait underneath, beak open
            emu.state = "peck";
            emu.timer = PECK_TIME;
            return;
        }
        this.moveTo(emu, crate, EMU_SPEED.dash, dt);
    }

    /** Nothing to pinch: mill about looking shifty, then get bored and go. */
    loiter(emu, dt) {
        if (emu.state !== "loiter") {
            emu.state = "loiter";
            emu.timer = BORED_AFTER;
            emu.goal = null;
        }
        emu.timer -= dt;
        if (emu.timer <= 0) {
            emu.state = "leave";
            emu.goal = this.headingToNearestEdge(emu);
            return;
        }
        if (!emu.goal || distance(emu, emu.goal) < 12) {
            const { random } = this.mode;
            emu.goal = {
                x: lerp(0.15, 0.85, random()) * this.field.width,
                y: lerp(0.15, 0.85, random()) * this.field.height
            };
        }
        this.moveTo(emu, emu.goal, EMU_SPEED.loiter, dt);
    }

    peck(emu, dt) {
        if (!this.landedCrate(emu.targetId)) {
            emu.state = "dash"; // a ute beat it to the present
            return;
        }
        emu.timer -= dt;
        if (emu.timer > 0) return;
        const crateId = emu.targetId;
        emu.targetId = null;
        if (this.mode.takeCrate(crateId)) {
            emu.crateId = crateId;
            emu.state = "loaded";
            this.events.push({ type: "grab", x: emu.x, y: emu.y });
        } else {
            emu.state = "dash";
        }
    }

    scare(emu, ute) {
        emu.scaresLeft--;
        if (emu.scaresLeft > 0) {
            emu.shrug = SHRUG_TIME;
            this.events.push({ type: "shrug", x: emu.x, y: emu.y });
            this.say("shrug");
            return;
        }
        const hadLoot = emu.crateId !== null;
        this.panic(emu, ute);
        this.mode.addCheer(emu.kind === "kev" ? 5 : hadLoot ? 2 : 1);
        if (hadLoot) this.say("drop");
    }

    panic(emu, ute) {
        if (emu.crateId !== null) {
            this.mode.dropCrate(
                emu.crateId,
                clamp(emu.x, DROP_INSET, this.field.width - DROP_INSET),
                clamp(emu.y, DROP_INSET, this.field.height - DROP_INSET)
            );
            emu.crateId = null;
        }
        emu.state = "panic";
        emu.targetId = null;
        const gap = ute ? distance(emu, ute) : 0;
        emu.goal = gap > 0
            ? { x: (emu.x - ute.x) / gap, y: (emu.y - ute.y) / gap }
            : this.headingToNearestEdge(emu);
        this.events.push({ type: "scare", x: emu.x, y: emu.y });
    }

    leaveField(emu) {
        emu.gone = true;
        if (emu.crateId === null) return;
        this.mode.loseCrate(emu.crateId);
        emu.crateId = null;
        this.escapes++;
        this.say("escape");
    }

    /** Straight for the nearest edge, swerving round any ute in the way. */
    exitHeading(emu) {
        const heading = this.headingToNearestEdge(emu);
        const ute = this.nearestUte(emu, WARY_RADIUS);
        const gap = ute ? distance(emu, ute) : 0;
        if (!gap) return heading;
        const push = 0.9 * (1 - gap / WARY_RADIUS);
        const x = heading.x + ((emu.x - ute.x) / gap) * push;
        const y = heading.y + ((emu.y - ute.y) / gap) * push;
        const length = Math.hypot(x, y);
        return { x: x / length, y: y / length };
    }

    headingToNearestEdge(emu) {
        const { width, height } = this.field;
        const edges = [
            { gap: emu.x, x: -1, y: 0 },
            { gap: width - emu.x, x: 1, y: 0 },
            { gap: emu.y, x: 0, y: -1 },
            { gap: height - emu.y, x: 0, y: 1 }
        ];
        const { x, y } = edges.reduce((best, edge) => (edge.gap < best.gap ? edge : best));
        return { x, y };
    }

    moveTo(emu, point, speed, dt) {
        const gap = distance(emu, point);
        if (gap === 0) return;
        const heading = { x: (point.x - emu.x) / gap, y: (point.y - emu.y) / gap };
        this.run(emu, heading, Math.min(speed, gap / dt), dt);
    }

    run(emu, heading, speed, dt) {
        emu.speed = speed * emu.pace;
        emu.x += heading.x * emu.speed * dt;
        emu.y += heading.y * emu.speed * dt;
        emu.stride += emu.speed * dt * 0.11;
        if (Math.abs(heading.x) > 0.15) emu.facing = Math.sign(heading.x);
    }

    /** A present worth running for: on the ground, or on its way down. */
    wantedCrate(id) {
        if (id === null) return null;
        return this.mode.state.crates.find((crate) => crate.id === id && crate.status !== "carried") || null;
    }

    landedCrate(id) {
        if (id === null) return null;
        return this.mode.state.crates.find((crate) => crate.id === id && crate.status === "landed") || null;
    }

    /** Nearest present that no other emu has already called dibs on. */
    pickCrate(emu) {
        const taken = new Set(this.emus.filter((other) => other !== emu).map((other) => other.targetId));
        let best = null;
        for (const crate of this.mode.state.crates) {
            if (crate.status === "carried" || taken.has(crate.id)) continue;
            if (!best || distance(emu, crate) < distance(emu, best)) best = crate;
        }
        return best;
    }

    nearestUte(emu, radius) {
        let best = null;
        for (const ute of this.mode.state.utes) {
            const gap = distance(emu, ute);
            if (gap <= radius && (!best || gap < distance(emu, best))) best = ute;
        }
        return best;
    }

    isOffField({ x, y }) {
        return x < -OFF_FIELD || y < -OFF_FIELD || x > this.field.width + OFF_FIELD || y > this.field.height + OFF_FIELD;
    }

    /** One line at a time, so a busy round doesn't turn into a wall of heckling. */
    say(kind, urgent = false) {
        if (!urgent && this.elapsed - this.lastLineAt < LINE_GAP) return;
        this.lastLineAt = this.elapsed;
        const lines = LINES[kind];
        const line = lines[Math.floor(this.mode.random() * lines.length) % lines.length];
        this.mode.say(line.replace("{escapes}", this.escapes));
    }
}
