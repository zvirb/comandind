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

const VOICE_GROUPS = {
    uncc: "UNCC",
    nalf: "NALF",
    gec: "GEC",
    radio: "Radio broadcasts",
    announcer: "Announcer",
    town: "Townspeople"
};

/** The songs, every effect, and the VO05 voice cast to listen to. Nothing is made until the first press. */
function sounds(body) {
    let audio = null;
    let playing = null;
    let heat = 0.6;
    let voiceEl = null;
    let voicePlaying = null;
    let voiceButtons = [];
    let disposed = false;
    const status = el("p", { role: "status" }, "Press a button to listen. Sound effects and written songs are made by the game; recorded music tracks and voice lines stream from audio files.");
    const wake = async () => {
        if (!audio) {
            audio = new GameAudio();
            audio.engine.unlock();
            audio.ready = audio.start(body);
        }
        await audio.context?.resume();
    };
    const stopVoice = () => {
        if (voiceEl) {
            voiceEl.pause();
            voiceEl.src = "";
            voiceEl = null;
        }
        voicePlaying = null;
        voiceButtons.forEach(({ node }) => node.setAttribute("aria-pressed", "false"));
    };
    const songButtons = SONGS.map((song) => button({
        label: song.title,
        onClick: async () => {
            stopVoice();
            await wake();
            if (!audio.music) return;
            const stop = playing === song.id;
            playing = stop ? null : song.id;
            audio.music.stop();
            songButtons.forEach((node, i) => node.setAttribute("aria-pressed", String(SONGS[i].id === playing)));
            status.textContent = stop ? "Stopped." : (song.src ? `Loading ${song.title}...` : `Making ${song.title}...`);
            if (stop) return;
            audio.music.setHeat(heat);
            await audio.music.load(song);
            if (playing !== song.id) return;
            audio.music.request(song);
            status.textContent = song.bpm
                ? `${song.title}: ${song.bpm} beats per minute, ${MOODS[song.mood].toLowerCase()}.`
                : `${song.title}: recorded track, ${MOODS[song.mood].toLowerCase()}.`;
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
    const voicesHost = el("div", {}, el("p", {}, "Loading voice cast..."));
    if (typeof fetch === "function") {
        fetch("/assets/audio/voices/manifest.json")
            .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
            .then((manifest) => {
                if (disposed) return;
                const byRole = new Map();
                for (const line of manifest.lines ?? []) {
                    if (!byRole.has(line.role)) byRole.set(line.role, []);
                    byRole.get(line.role).push(line);
                }
                voiceButtons = [];
                const canOpus = typeof Audio === "function" && new Audio().canPlayType("audio/ogg; codecs=opus") !== "";
                const rows = [];
                for (const [groupKey, groupLabel] of Object.entries(VOICE_GROUPS)) {
                    const groupRoles = (manifest.roles ?? []).filter((r) => r.group === groupKey);
                    if (groupRoles.length === 0) continue;
                    rows.push(el("h4", { class: "font-heading" }, groupLabel));
                    rows.push(el("table", {}, groupRoles.map((role) => {
                        const lines = byRole.get(role.id) ?? [];
                        const btns = lines.map((line, idx) => {
                            const node = button({
                                label: `Line ${idx + 1}`,
                                onClick: () => {
                                    const stop = voicePlaying === line.id;
                                    audio?.music?.stop();
                                    playing = null;
                                    songButtons.forEach((b) => b.setAttribute("aria-pressed", "false"));
                                    stopVoice();
                                    if (stop) {
                                        status.textContent = "Stopped.";
                                        return;
                                    }
                                    voicePlaying = line.id;
                                    node.setAttribute("aria-pressed", "true");
                                    const src = canOpus ? line.ogg : line.m4a;
                                    const player = new Audio(src);
                                    voiceEl = player;
                                    const engineTag = line.engine === "gemini" ? `Gemini (${line.model})` : `Kokoro (${line.voice})`;
                                    status.textContent = `${role.name} [${engineTag}] (${line.duration}s, ${line.meanDb} dB mean / ${line.peakDb} dB peak): "${line.text}"`;
                                    player.addEventListener("ended", () => {
                                        if (voicePlaying === line.id) stopVoice();
                                    });
                                    player.play().catch((err) => {
                                        status.textContent = `Could not play ${line.id}: ${err.message}`;
                                    });
                                }
                            });
                            voiceButtons.push({ id: line.id, node });
                            return node;
                        });
                        const engineBadge = el("span", { class: "ui-badge" }, role.engine === "gemini" ? "Gemini 3.8 TTS" : "Kokoro-82M");
                        return el("tr", {},
                            el("th", {}, role.name, " ", engineBadge, el("div", { style: "font-weight:400;font-size:0.8em;opacity:0.8" }, `${role.accent}, age ${role.age} — ${role.style}`)),
                            el("td", {}, el("div", { class: "gallery__row" }, btns)));
                    })));
                }
                voicesHost.replaceChildren(...rows);
            })
            .catch(() => {
                if (!disposed) voicesHost.replaceChildren(el("p", {}, "Voice cast manifest unavailable."));
            });
    }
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
        ]),
        el("h3", { class: "font-heading" }, "Voice cast (VO05)"),
        voicesHost
    );
    return () => {
        disposed = true;
        stopVoice();
        audio?.destroy();
    };
}

export const sections = { sounds: { title: "Sounds and music", row: "DS18", render: sounds } };
