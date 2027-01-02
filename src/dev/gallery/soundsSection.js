import { GameAudio } from "../../audio/GameAudio.js";
import { ANIMAL_CATEGORIES, ANIMAL_SPECIES_META } from "../../audio/animalSoundCatalog.js";
import {
    ANNOUNCER_LINES,
    ANNOUNCER_LINE_LIST,
    ANNOUNCER_MAX_P2_QUEUE,
    ANNOUNCER_TIER_RULES
} from "../../audio/announcerCatalog.js";
import { CHRONICLE_ENTRIES, CHRONICLE_VOICE_IDS } from "../../audio/chronicleCatalog.js";
import { CHRONICLE_FOLEY_LIST } from "../../audio/chronicleFoley.js";
import { SONGS } from "../../audio/music/songs.js";
import { SOUND_EFFECTS } from "../../audio/synth/effects.js";
import { button, el, slider } from "../../ui/kit/controls.js";
import { BASE_URL } from "../../utils/buildInfo.js";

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

/** The songs, AU05 announcer alerts, every effect, the VO05 voice cast, and all mastered animal sounds to listen to. */
function sounds(body) {
    let audio = null;
    let playing = null;
    let heat = 0.6;
    let clipEl = null;
    let clipPlaying = null;
    let clipButtons = [];
    let demoTimer = null;
    let enforceCooldowns = false;
    let disposed = false;
    const status = el("p", { role: "status" }, "Press a button to listen. Sound effects and written songs are made by the game; recorded music tracks, voice lines, and mastered animal recordings stream from audio files.");
    const announcerActiveEl = el("span", { style: "font-weight:600" }, "Idle");
    const announcerQueueEl = el("span", {}, `None (max ${ANNOUNCER_MAX_P2_QUEUE} P2)`);
    const announcerDuckEl = el("span", {}, "None");
    const announcerEventEl = el("span", { style: "opacity:0.85" }, "Ready — click any alert below or run a preemption demo.");
    const announcerLiveState = el(
        "div",
        {
            id: "announcer-live-state",
            role: "status",
            style: "display:flex;flex-wrap:wrap;gap:0.5rem 1.25rem;padding:0.6rem 0.85rem;margin:0.5rem 0;border:1px solid rgba(255,255,255,0.16);border-radius:4px;background:rgba(0,0,0,0.22);font-size:0.9em"
        },
        el("span", {}, "Active: ", announcerActiveEl),
        el("span", {}, "Queued: ", announcerQueueEl),
        el("span", {}, "Ducking: ", announcerDuckEl),
        el("div", { style: "width:100%" }, announcerEventEl)
    );
    const paintAnnouncerState = (state) => {
        if (!state || disposed) return;
        if (state.current) {
            announcerActiveEl.textContent = `${state.current.code} ${state.current.title} — "${state.current.text}"`;
            announcerDuckEl.textContent = state.current.priority === 0
                ? "Music -6 dB · Nature -6 dB · World -4 dB"
                : "Music -6 dB · Nature -6 dB · World -3 dB";
        } else {
            announcerActiveEl.textContent = "Idle";
            announcerDuckEl.textContent = "None";
        }
        if (state.queue.length > 0) {
            announcerQueueEl.textContent = `${state.queue.map((q) => `${q.code} ${q.title}`).join(" → ")} (max ${ANNOUNCER_MAX_P2_QUEUE} P2)`;
        } else {
            announcerQueueEl.textContent = `None (max ${ANNOUNCER_MAX_P2_QUEUE} P2)`;
        }
        if (state.lastEvent) announcerEventEl.textContent = state.lastEvent;
    };
    const stopClip = () => {
        if (clipEl) {
            clipEl.pause();
            clipEl.src = "";
            clipEl = null;
        }
        clipPlaying = null;
        clipButtons.forEach(({ node }) => node.setAttribute("aria-pressed", "false"));
    };
    const wake = async () => {
        if (!audio) {
            audio = new GameAudio();
            audio.engine.unlock();
            audio.ready = audio.start(body);
            if (audio.announcer) {
                audio.announcer.onStateChange = paintAnnouncerState;
            }
        }
        await audio.context?.resume();
    };
    const ensureAnnouncerClips = async (ids) => {
        await wake();
        const announcer = audio?.announcer;
        if (!announcer) return null;
        announcer.onStateChange = paintAnnouncerState;
        await announcer.ensureManifest();
        await Promise.all(ids.map((id) => announcer.loadBuffer(id)));
        return announcer;
    };
    const triggerAnnouncer = async (id, { ignoreCooldown = !enforceCooldowns } = {}) => {
        stopClip();
        const announcer = await ensureAnnouncerClips([id]);
        if (!announcer || disposed) return;
        const spec = ANNOUNCER_LINES[id];
        const played = announcer.play(id, { ignoreCooldown });
        paintAnnouncerState(announcer.getState());
        if (spec) {
            status.textContent = played
                ? `Announcer [${ANNOUNCER_TIER_RULES[spec.priority].code}] ${spec.title}: "${spec.text}"`
                : `${announcer.getState().lastEvent || `${spec.title} skipped.`}`;
        }
    };
    const cooldownToggle = el("input", {
        type: "checkbox",
        id: "announcer-enforce-cooldowns",
        onchange: (ev) => {
            enforceCooldowns = Boolean(ev.target?.checked);
            announcerEventEl.textContent = enforceCooldowns
                ? "DS18 per-type cooldowns enabled (15 s / 20 s / 5 s / 4 s)."
                : "DS18 per-type cooldowns bypassed for quick auditioning.";
        }
    });
    const announcerControls = el(
        "div",
        { class: "gallery__row", style: "margin:0.5rem 0;align-items:center" },
        button({
            label: "Demo: P0 interrupts P2",
            onClick: async () => {
                clearTimeout(demoTimer);
                stopClip();
                const announcer = await ensureAnnouncerClips(["announcer-construction-complete", "announcer-base-attack"]);
                if (!announcer || disposed) return;
                announcer.stopAll();
                announcer.play("announcer-construction-complete", { ignoreCooldown: true });
                demoTimer = setTimeout(() => {
                    if (!disposed) announcer.play("announcer-base-attack", { ignoreCooldown: true });
                }, 450);
            }
        }),
        button({
            label: "Demo: P2 queue cap (max 2)",
            onClick: async () => {
                clearTimeout(demoTimer);
                stopClip();
                const ids = ["announcer-construction-complete", "announcer-unit-ready", "announcer-upgrade-complete"];
                const announcer = await ensureAnnouncerClips(ids);
                if (!announcer || disposed) return;
                announcer.stopAll();
                announcer.play("announcer-construction-complete", { ignoreCooldown: true });
                announcer.play("announcer-unit-ready", { ignoreCooldown: true });
                announcer.play("announcer-upgrade-complete", { ignoreCooldown: true });
                announcer.play("announcer-construction-complete", { ignoreCooldown: true });
                paintAnnouncerState(announcer.getState());
            }
        }),
        button({
            label: "Demo: P3 drops when busy",
            onClick: async () => {
                clearTimeout(demoTimer);
                stopClip();
                const announcer = await ensureAnnouncerClips(["announcer-low-power", "announcer-insufficient-funds"]);
                if (!announcer || disposed) return;
                announcer.stopAll();
                announcer.play("announcer-low-power", { ignoreCooldown: true });
                announcer.play("announcer-insufficient-funds", { ignoreCooldown: true });
                paintAnnouncerState(announcer.getState());
            }
        }),
        button({
            label: "Reset cooldowns",
            onClick: async () => {
                await wake();
                audio?.announcer?.resetCooldowns();
            }
        }),
        button({
            label: "Stop announcer",
            onClick: () => {
                clearTimeout(demoTimer);
                audio?.announcer?.stopAll();
            }
        }),
        el("label", { style: "display:inline-flex;align-items:center;gap:0.35rem;font-size:0.85em;cursor:pointer" }, cooldownToggle, "Enforce DS18 cooldowns")
    );
    const announcerTable = el(
        "table",
        {},
        [0, 1, 2, 3].map((prio) => {
            const tier = ANNOUNCER_TIER_RULES[prio];
            const lines = ANNOUNCER_LINE_LIST.filter((line) => line.priority === prio);
            return el(
                "tr",
                {},
                el(
                    "th",
                    {},
                    tier.label,
                    el("div", { style: "font-weight:400;font-size:0.8em;opacity:0.8" }, tier.ruleSummary)
                ),
                el(
                    "td",
                    {},
                    el(
                        "div",
                        { class: "gallery__row" },
                        lines.map((line) => button({
                            label: line.title,
                            onClick: () => triggerAnnouncer(line.id)
                        }))
                    )
                )
            );
        })
    );
    const songButtons = SONGS.map((song) => button({
        label: song.title,
        onClick: async () => {
            stopClip();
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
    const playStream = (id, node, src, description) => {
        const stop = clipPlaying === id;
        audio?.music?.stop();
        playing = null;
        songButtons.forEach((b) => b.setAttribute("aria-pressed", "false"));
        stopClip();
        if (stop) {
            status.textContent = "Stopped.";
            return;
        }
        clipPlaying = id;
        node.setAttribute("aria-pressed", "true");
        const player = new Audio(src);
        clipEl = player;
        status.textContent = description;
        player.addEventListener("ended", () => {
            if (clipPlaying === id) stopClip();
        });
        player.play().catch((err) => {
            status.textContent = `Could not play ${id}: ${err.message}`;
        });
    };
    const canOpus = typeof Audio === "function" && new Audio().canPlayType("audio/ogg; codecs=opus") !== "";
    const voicesHost = el("div", {}, el("p", {}, "Loading voice cast..."));
    if (typeof fetch === "function") {
        fetch(`${BASE_URL}assets/audio/voices/manifest.json`)
            .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
            .then((manifest) => {
                if (disposed) return;
                const byRole = new Map();
                for (const line of manifest.lines ?? []) {
                    if (ANNOUNCER_LINES[line.id] || CHRONICLE_VOICE_IDS.has(line.id)) continue;
                    if (!byRole.has(line.role)) byRole.set(line.role, []);
                    byRole.get(line.role).push(line);
                }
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
                                    const rawSrc = canOpus ? line.ogg : line.m4a;
                                    const src = rawSrc.startsWith("/") ? `${BASE_URL}${rawSrc.slice(1)}` : `${BASE_URL}${rawSrc}`;
                                    const engineTag = line.engine === "gemini" ? `Gemini (${line.model})` : `Kokoro (${line.voice})`;
                                    playStream(line.id, node, src, `${role.name} [${engineTag}] (${line.duration}s, ${line.meanDb} dB mean / ${line.peakDb} dB peak): "${line.text}"`);
                                }
                            });
                            clipButtons.push({ id: line.id, node });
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
    const animalsHost = el("div", { id: "animals-nature-audio" }, el("p", {}, "Loading animal audio..."));
    if (typeof fetch === "function") {
        fetch(`${BASE_URL}assets/audio/animals/manifest.json`)
            .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
            .then((manifest) => {
                if (disposed) return;
                const bySpecies = new Map();
                for (const clip of manifest.clips ?? []) {
                    if (!bySpecies.has(clip.species)) bySpecies.set(clip.species, []);
                    bySpecies.get(clip.species).push(clip);
                }
                const summary = el("p", { style: "font-size:0.85em;opacity:0.85" }, `${manifest.totals?.species ?? bySpecies.size} species, ${manifest.totals?.clips ?? (manifest.clips?.length ?? 0)} mastered open-source clips (-18 LUFS, Opus + AAC).`);
                const rows = [summary];
                for (const cat of ANIMAL_CATEGORIES) {
                    const speciesIds = Object.keys(ANIMAL_SPECIES_META).filter(
                        (id) => ANIMAL_SPECIES_META[id].category === cat.id && bySpecies.has(id)
                    );
                    if (speciesIds.length === 0) continue;
                    rows.push(el("h4", { class: "font-heading" }, cat.label));
                    rows.push(el("table", {}, speciesIds.map((spId) => {
                        const info = ANIMAL_SPECIES_META[spId];
                        const clips = bySpecies.get(spId) ?? [];
                        const eventCounts = new Map();
                        const btns = clips.map((clip) => {
                            const n = (eventCounts.get(clip.event) || 0) + 1;
                            eventCounts.set(clip.event, n);
                            const evtLabel = clip.event[0].toUpperCase() + clip.event.slice(1);
                            const node = button({
                                label: `${evtLabel} ${n}`,
                                onClick: () => {
                                    const src = `${BASE_URL}${canOpus ? clip.ogg : clip.m4a}`;
                                    playStream(clip.id, node, src, `${info.name} — ${clip.event} [${clip.license}] by ${clip.author} (${clip.duration}s, ${clip.lufs} LUFS, peak ${clip.peakDb} dB): ${clip.title}`);
                                }
                            });
                            clipButtons.push({ id: clip.id, node });
                            return node;
                        });
                        const licSet = [...new Set(clips.map((c) => c.license))].join(", ");
                        return el("tr", {},
                            el("th", {}, info.name, el("div", { style: "font-weight:400;font-size:0.8em;opacity:0.8" }, `${clips.length} clips · ${licSet}`)),
                            el("td", {}, el("div", { class: "gallery__row" }, btns)));
                    })));
                }
                animalsHost.replaceChildren(...rows);
            })
            .catch(() => {
                if (!disposed) animalsHost.replaceChildren(el("p", {}, "Animal audio manifest unavailable."));
            });
    }
    // --- AU09: War Chronicle voiceovers & archival foley ---
    let includeChronicleFoley = true;
    const chronicleSpeakerEl = el("span", { style: "font-weight:600" }, "Idle");
    const chronicleBusEl = el("span", {}, "Voices & Announcer [voice] · UI SFX [ui]");
    const chronicleTextEl = el("div", { style: "width:100%;opacity:0.9" }, "Select any Storyboard I/II panel, archival tape, ending branch, radio transmission, or procedural foley cue.");
    const chronicleLiveSubtitle = el(
        "div",
        {
            id: "chronicle-live-subtitle",
            role: "status",
            style: "display:flex;flex-wrap:wrap;gap:0.4rem 1.25rem;padding:0.6rem 0.85rem;margin:0.5rem 0;border:1px solid rgba(255,255,255,0.16);border-radius:4px;background:rgba(0,0,0,0.22);font-size:0.9em"
        },
        el("span", {}, "Cue: ", chronicleSpeakerEl),
        el("span", {}, "Routing: ", chronicleBusEl),
        chronicleTextEl
    );
    const paintSubtitle = (cue, entry) => {
        if (disposed) return;
        if (!cue) {
            chronicleSpeakerEl.textContent = "Idle";
            chronicleTextEl.textContent = "Stopped.";
            return;
        }
        chronicleSpeakerEl.textContent = `${entry?.title ?? ""} — ${cue.speaker} (${cue.startSec.toFixed(1)}–${cue.endSec.toFixed(1)} s)`;
        chronicleTextEl.textContent = `"${cue.text}"`;
    };
    const playChronicle = async (entry) => {
        stopClip();
        await wake();
        if (!audio?.chronicle || disposed) return;
        audio.chronicle.onSubtitle = paintSubtitle;
        await audio.chronicle.playEntry(entry, { includeFoley: includeChronicleFoley });
        status.textContent = `Chronicle [${entry.filter}]: ${entry.title} (voice bus${includeChronicleFoley && entry.foleyIds.length ? " + ui foley bus" : ""})`;
    };
    const playChronicleFoley = async (cue) => {
        stopClip();
        await wake();
        if (!audio?.chronicle || disposed) return;
        audio.chronicle.stop();
        audio.chronicle.playFoley(cue.id, { volume: 0.85 });
        chronicleSpeakerEl.textContent = `Foley: ${cue.title} (${cue.durationSec} s)`;
        chronicleTextEl.textContent = `Procedural Web Audio cue "${cue.id}" routed to UI SFX [ui bus], peak capped below -1.0 dBFS.`;
        status.textContent = `Foley [${cue.era}]: ${cue.title}`;
    };
    const foleyToggle = el("input", {
        type: "checkbox",
        id: "chronicle-include-foley",
        checked: true,
        onchange: (ev) => { includeChronicleFoley = Boolean(ev.target?.checked); }
    });
    const chronicleControls = el(
        "div",
        { class: "gallery__row", style: "margin:0.5rem 0;align-items:center" },
        button({
            label: "Stop chronicle",
            onClick: () => audio?.chronicle?.stop()
        }),
        el("span", { class: "ui-badge" }, "VO05 Kokoro/Gemini ready · -1.0 dBFS ceiling"),
        el("span", { class: "ui-badge" }, "28 SB1 + 19 SB2 + Tape + 2 Endings + 19 Radio + 34 Foley"),
        el("label", { style: "display:inline-flex;align-items:center;gap:0.35rem;font-size:0.85em;cursor:pointer" }, foleyToggle, "Include paired foley")
    );
    const sb1Entries = CHRONICLE_ENTRIES.filter((e) => e.group === "storyboard-1");
    const sb2Entries = CHRONICLE_ENTRIES.filter((e) => e.group === "storyboard-2");
    const txEntries = CHRONICLE_ENTRIES.filter((e) => e.group === "transmissions");
    const chronicleTable = el(
        "table",
        {},
        el("tr", {},
            el("th", {}, "Storyboard I (1947–1956)", el("div", { style: "font-weight:400;font-size:0.8em;opacity:0.8" }, `${sb1Entries.length} panels · clean / radio / intercom / silent 5.3`)),
            el("td", {}, el("div", { class: "gallery__row" }, sb1Entries.map((entry) => button({
                label: entry.panelId || entry.title,
                onClick: () => playChronicle(entry)
            }))))),
        el("tr", {},
            el("th", {}, "Storyboard II (2050) & Endings", el("div", { style: "font-weight:400;font-size:0.8em;opacity:0.8" }, `${sb2Entries.length} entries · digital headset, 1956-B tape & A/B endings`)),
            el("td", {}, el("div", { class: "gallery__row" }, sb2Entries.map((entry) => button({
                label: entry.panelId || entry.title,
                onClick: () => playChronicle(entry)
            }))))),
        el("tr", {},
            el("th", {}, "C&C Briefings & Radio (CM11)", el("div", { style: "font-weight:400;font-size:0.8em;opacity:0.8" }, `${txEntries.length} recurring 1950s & 2050 callsigns`)),
            el("td", {}, el("div", { class: "gallery__row" }, txEntries.map((entry) => button({
                label: entry.title.replace(/^.+? — /, ""),
                onClick: () => playChronicle(entry)
            }))))),
        el("tr", {},
            el("th", {}, "Archival & Broadcast Foley", el("div", { style: "font-weight:400;font-size:0.8em;opacity:0.8" }, `${CHRONICLE_FOLEY_LIST.length} procedural Web Audio cues · UI SFX [ui bus]`)),
            el("td", {}, el("div", { class: "gallery__row" }, CHRONICLE_FOLEY_LIST.map((cue) => button({
                label: cue.title,
                onClick: () => playChronicleFoley(cue)
            })))))
    );

    const announcerSection = el("section", { "data-sound-tab": "announcer" },
        el("h3", { class: "font-heading" }, "Announcer alerts (AU05)"),
        announcerLiveState,
        announcerControls,
        announcerTable
    );
    const chronicleSection = el("section", { "data-sound-tab": "chronicle" },
        el("h3", { class: "font-heading" }, "War Chronicle voiceovers & archival foley (AU09)"),
        chronicleLiveSubtitle,
        chronicleControls,
        chronicleTable
    );
    const musicSection = el("section", { "data-sound-tab": "music" },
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
    const castSection = el("section", { "data-sound-tab": "cast" },
        el("h3", { class: "font-heading" }, "Voice cast (VO05)"),
        voicesHost,
        el("h3", { class: "font-heading" }, "Animals & nature"),
        animalsHost
    );

    const initialTab = typeof window !== "undefined"
        ? (new URLSearchParams(window.location.search).get("tab") || "all")
        : "all";
    const tabDefs = [
        ["all", "All"],
        ["announcer", "Announcer (AU05)"],
        ["chronicle", "Chronicle & Foley (AU09)"],
        ["music", "Music & Effects"],
        ["cast", "Voice Cast & Animals"]
    ];
    let activeTab = tabDefs.some(([id]) => id === initialTab) ? initialTab : "all";
    const tabMap = { announcer: announcerSection, chronicle: chronicleSection, music: musicSection, cast: castSection };
    const tabButtons = [];
    const applyTab = (tabId) => {
        activeTab = tabId;
        for (const [id, node] of Object.entries(tabMap)) {
            node.hidden = activeTab !== "all" && activeTab !== id;
        }
        for (const { id, node } of tabButtons) {
            node.setAttribute("aria-pressed", String(id === activeTab));
        }
    };
    const tabBar = el("div", { class: "gallery__row", role: "group", "aria-label": "Sound section filter", style: "margin:0.5rem 0 0.75rem" },
        tabDefs.map(([id, label]) => {
            const node = button({ label, pressed: id === activeTab, onClick: () => applyTab(id) });
            tabButtons.push({ id, node });
            return node;
        })
    );
    applyTab(activeTab);

    body.append(
        status,
        tabBar,
        announcerSection,
        chronicleSection,
        musicSection,
        castSection
    );
    return () => {
        disposed = true;
        clearTimeout(demoTimer);
        stopClip();
        audio?.destroy();
    };
}

export const sections = { sounds: { title: "Sounds and music", row: "DS18", render: sounds } };
