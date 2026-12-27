import { GameAudio } from "../../audio/GameAudio.js";
import { SONGS } from "../../audio/music/songs.js";
import { SOUND_EFFECTS } from "../../audio/synth/effects.js";
import { button, el, slider } from "../../ui/kit/controls.js";

const MOODS = {
    menu: "Menus", calm: "Building up", skirmish: "Fighting", climax: "Great battle", victory: "Won", defeat: "Lost"
};
const GROUPS = {
    Weapons: /^weapon-/, "Hits and explosions": /^(hit|explosion|vehicle)-/,
    "Buildings and work": /^(building|unit|crystal|supply)-/, "Buttons and alerts": /^ui-/
};
/** `weapon-main-cannon` -> `Main cannon` */
const nameOf = (id) => {
    const words = id.replace(/^(weapon|ui|building|hit)-/, "").replaceAll("-", " ");
    return words[0].toUpperCase() + words.slice(1);
};

/** The songs, and every effect, to listen to. Nothing is made until the first press. */
function sounds(body) {
    let audio = null;
    let playing = null;
    let heat = 0.6;
    const status = el("p", { role: "status" }, "Press a button to listen. The game makes these sounds itself: there are no sound files.");
    const wake = async () => {
        if (!audio) {
            audio = new GameAudio();
            audio.engine.unlock();
            audio.ready = audio.start(body);
        }
        await audio.context?.resume();
    };
    const songButtons = SONGS.map((song) => button({
        label: song.title,
        onClick: async () => {
            await wake();
            if (!audio.music) return;
            const stop = playing === song.id;
            playing = stop ? null : song.id;
            audio.music.stop();
            songButtons.forEach((node, i) => node.setAttribute("aria-pressed", String(SONGS[i].id === playing)));
            status.textContent = stop ? "Stopped." : `Making ${song.title}...`;
            if (stop) return;
            audio.music.setHeat(heat);
            await audio.music.load(song);
            if (playing !== song.id) return;
            audio.music.request(song);
            status.textContent = `${song.title}: ${song.bpm} beats per minute, ${MOODS[song.mood].toLowerCase()}.`;
        }
    }));
    const effect = (id) => button({
        label: nameOf(id),
        onClick: async () => {
            await wake();
            await audio.ready;
            audio.freeAt.clear();
            audio.play(id);
        }
    });
    body.append(
        status,
        el("h3", { class: "font-heading" }, "Music"),
        el("table", {}, Object.entries(MOODS).map(([mood, label]) => el("tr", {},
            el("th", {}, label),
            el("td", {}, el("div", { class: "gallery__row" }, songButtons.filter((_, i) => SONGS[i].mood === mood)))))),
        el("div", { style: "width:20rem" }, slider({
            label: "How hot the fighting is", value: heat * 100, onChange: (value) => {
                heat = value / 100;
                audio?.music?.setHeat(heat);
            }
        })),
        ...Object.entries(GROUPS).flatMap(([title, pattern]) => [
            el("h3", { class: "font-heading" }, title),
            el("div", { class: "gallery__row" }, Object.keys(SOUND_EFFECTS).filter((id) => pattern.test(id)).map(effect))
        ])
    );
    return () => audio?.destroy();
}

export const sections = { sounds: { title: "Sounds and music", row: "DS18", render: sounds } };
