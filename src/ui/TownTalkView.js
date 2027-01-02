/**
 * Overhear people in towns (VO12): at close zoom one of them near the middle of the picture says something that is true
 * in this match, in a caption above their head. A click on it says who that is and what the town needs most. The view only
 * reads the match, so a match is the same with and without it. The voices of VO06 can follow the same captions.
 */
import { MovementComponent, TransformComponent, UnitComponent } from "../ecs/Component.js";
import { OVERHEAR_RULES, selectOverheardConversation } from "../game/townOverhear.js";
import { StreetTalk, townFacts, townNeed } from "../game/townTalk.js";
import { el } from "./kit/controls.js";

/** How long a caption stays, in seconds of looking. */
const SHOWN_S = Object.freeze({ line: 5, answer: 9 });
/** No captions under the bars and panels at the edge, in pixels. */
const EDGE = Object.freeze({ side: 130, top: 130, bottom: 90 });
/** Above the head, in tiles. */
const HEAD = 0.6;

const nameOfTrade = (identity) => identity.archetypeLabel.split(/ \/|,| &/)[0].toLowerCase();
/** `selectOverheardConversation` counts trust from 0 to 100, a match from -100 to 100. */
const asShare = (trust) => 50 + trust / 2;

export class TownTalkView {
    constructor({
        world, match, camera, looks, side, tileSize = 48, setting = "often",
        getHour = () => 12, getWeather = () => "sunny", sideName = "Your side", isBusy = () => false, doc = document
    }) {
        Object.assign(this, { world, match, camera, looks, side, tileSize, setting, getHour, getWeather, sideName, isBusy, doc });
        this.talk = new StreetTalk();
        this.sinceLast = Infinity;
        this.current = null; // { personId, townId, left }
        this.element = null;
    }

    setSetting(setting) {
        this.setting = setting;
        if (setting === "off") this.hush();
    }

    /** Once per picture, after the townspeople are drawn. */
    update(seconds) {
        if (this.setting === "off") return;
        if (this.camera.scale < OVERHEAR_RULES.minZoom || this.isBusy()) return this.hush();
        if (!this.match.paused) {
            this.sinceLast += seconds;
            if (this.current) this.current.left -= seconds;
        }
        if (this.current) {
            const speaker = this.looks.shownPeople.find(({ id }) => id === this.current.personId);
            if (speaker && this.current.left > 0 && this.isInPicture(speaker)) return this.place(speaker);
            this.hush();
        }
        if (!this.match.paused && this.sinceLast >= OVERHEAR_RULES.settingIntervalSec[this.setting]) this.listen();
    }

    /** Somebody near the middle of the picture speaks, if there is anything to say. */
    listen() {
        const { camera, tileSize } = this;
        const heard = this.looks.shownPeople.filter((person) => person.identity.archetypeId !== "schoolchild" && this.isInPicture(person));
        if (heard.length === 0) return;
        const middle = {
            x: (camera.x + camera.screenWidth / camera.scale / 2) / tileSize,
            y: (camera.y + camera.screenHeight / camera.scale / 2) / tileSize
        };
        const nearest = heard.reduce((best, person) => (
            Math.hypot(person.x - middle.x, person.y - middle.y) < Math.hypot(best.x - middle.x, best.y - middle.y) ? person : best
        ));
        const { town } = nearest;
        const heardOne = selectOverheardConversation({
            zoom: camera.scale, cameraX: middle.x, cameraY: middle.y, talkSetting: this.setting, elapsedSinceLastSec: this.sinceLast,
            speakers: [nearest], soldiers: this.ownSoldiers(), townTrust: asShare(town.trust?.[this.side] ?? 0)
        });
        if (!heardOne) return;
        // Beside soldiers of a side that they fear, people say nothing at all
        const text = heardOne.silenced ? "…" : heardOne.callout ? heardOne.caption : this.talk.next(town, this.factsOf(town), { sideName: this.sideName })?.text;
        this.sinceLast = 0;
        if (!text) return;
        this.current = { personId: nearest.id, townId: town.id, left: SHOWN_S.line };
        this.show(nearest, [el("span", { class: "town-talk__line" }, text)], `${nearest.identity.name}: ${text}`);
    }

    factsOf(town) {
        return townFacts(this.match, town, { side: this.side, hour: this.getHour(), weather: this.getWeather() });
    }

    /** Who is speaking, and the one thing that their town needs. */
    answer(speaker) {
        const { identity, town } = speaker;
        this.current.left = SHOWN_S.answer;
        this.sinceLast = 0;
        const who = `${identity.name}, ${nameOfTrade(identity)}`;
        const { text } = townNeed(this.factsOf(town));
        this.show(speaker, [
            el("strong", { class: "town-talk__who" }, who),
            el("span", { class: "town-talk__need" }, `${town.name} ${text}`)
        ], `${who}. ${town.name} ${text}`);
    }

    show(speaker, content, label) {
        if (!this.element) {
            this.element = el("button", { class: "town-talk", type: "button" });
            // The map underneath gets none of it
            for (const type of ["pointerdown", "mousedown"]) this.element.addEventListener(type, (event) => event.stopPropagation());
            this.doc.body.append(this.element);
        }
        this.element.onclick = (event) => {
            event.stopPropagation();
            this.element.blur(); // the keys go on working for the match
            this.answer(speaker);
        };
        this.element.setAttribute("aria-label", label);
        this.element.replaceChildren(...content);
        this.element.hidden = false;
        this.place(speaker);
    }

    hush() {
        this.current = null;
        if (this.element) this.element.hidden = true;
    }

    screenOf({ x, y }) {
        return this.camera.worldToScreen(x * this.tileSize, (y - HEAD) * this.tileSize);
    }

    isInPicture(person) {
        const { x, y } = this.screenOf(person);
        return x >= EDGE.side && x <= this.camera.screenWidth - EDGE.side && y >= EDGE.top && y <= this.camera.screenHeight - EDGE.bottom;
    }

    place(speaker) {
        const { x, y } = this.screenOf(speaker);
        this.element.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(-50%, -100%)`;
    }

    ownSoldiers() {
        return this.world.getEntitiesWith(UnitComponent, TransformComponent, MovementComponent)
            .filter((entity) => entity.getComponent(UnitComponent).playerId === this.side && entity.getComponent(UnitComponent).unitClass === "infantry")
            .map((entity) => {
                const { x, y } = entity.getComponent(TransformComponent);
                return { x: x / this.tileSize, y: y / this.tileSize };
            });
    }

    destroy() {
        this.element?.remove();
        this.element = null;
        this.current = null;
    }
}
