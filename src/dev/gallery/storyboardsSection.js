/**
 * Storyboard I (The First Cherenkovite War, 1947-1956) gallery viewer (GV10 / GV127).
 * Open with: ?debug=ui&section=storyboards
 * Single panel inspector: ?debug=ui&section=storyboards&panel=4.2
 * Compare painted plates vs GV10 vectors: &mode=painted|vector
 */
import "./storyboards.css";
import { GameAudio } from "../../audio/GameAudio.js";
import { getStoryboardPanelAudio } from "../../audio/chronicleCatalog.js";
import { BASE_URL } from "../../utils/buildInfo.js";
import { button, el, toggle } from "../../ui/kit/controls.js";

const STORY_BASE = `${BASE_URL}assets/story/storyboard-1/`;

const MOTIF_SHORT = {
    "empty-chair": "Empty chair",
    "three-chairs-occupied": "3 chairs occupied",
    "white-coat": "White coat",
    "tea-glass": "Tea glass",
    "theater-map": "Theater map",
    "compass": "Compass",
    "newsreel-frontpage": "Front page",
    "newsreel-viewfinder": "Viewfinder"
};

function readStoryQuery() {
    const query = new URLSearchParams(window.location.search);
    return {
        panelId: query.get("panel") || null,
        act: query.get("act") || "ALL",
        motif: query.get("motif") || "ALL",
        showOverlay: query.get("overlay") !== "0",
        showCaptions: query.get("captions") !== "0",
        mode: query.get("mode") === "vector" ? "vector" : "painted"
    };
}

function makeChips(panel) {
    const chips = [];
    const seen = new Set();
    const pushChip = (text, cls) => {
        const key = text.toLowerCase();
        if (seen.has(key)) return;
        seen.add(key);
        chips.push(el("span", { class: cls }, text));
    };
    if (panel.overlayKind && panel.overlayKind !== "newsreel") {
        pushChip(panel.overlayKind.replace("-", " "), "sb-chip sb-chip--overlay");
    }
    for (const m of panel.motifs || []) {
        const cls = m === "three-chairs-occupied" ? "sb-chip sb-chip--occupied" : "sb-chip sb-chip--motif";
        pushChip(MOTIF_SHORT[m] || m, cls);
    }
    return el("div", { class: "sb-chips" }, ...chips);
}

function makeFrame(panel, { showOverlay, reducedMotion, mode = "painted" }) {
    const usePainted = mode === "painted" && Boolean(panel.plate);
    const src = `${STORY_BASE}${usePainted ? panel.plate : panel.file}`;
    const frame = el("div", {
        class: "sb-frame",
        "data-panel-mode": usePainted ? "painted" : "vector",
        "data-panel-src": usePainted ? panel.plate : panel.file
    },
    el("img", {
        class: "sb-layer sb-layer--plate",
        src,
        alt: `Panel ${panel.id}: ${panel.title}`,
        loading: "eager",
        decoding: "sync"
    }));
    if (showOverlay && panel.overlay && !reducedMotion) {
        frame.append(el("img", {
            class: "sb-layer sb-layer--overlay",
            src: `${STORY_BASE}${panel.overlay}`,
            alt: "",
            "aria-hidden": "true",
            loading: "eager",
            decoding: "sync"
        }));
    }
    return frame;
}

function storyboards(body, view = {}) {
    const state = readStoryQuery();
    const root = el("div", { class: "sb-root", "data-storyboard": "storyboard-1" });
    const status = el("p", { role: "status", class: "sb-empty" }, "Loading Storyboard I (28 panels)...");
    root.append(status);
    body.append(root);

    let manifest = null;
    let audio = null;
    let disposed = false;

    const wakeAudio = async (onSubtitle) => {
        if (!audio) {
            audio = new GameAudio();
            audio.engine.unlock();
            audio.ready = audio.start(body);
        }
        if (audio.chronicle) audio.chronicle.onSubtitle = onSubtitle;
        await audio.context?.resume();
        return audio.chronicle;
    };

    const renderView = () => {
        if (disposed || !manifest) return;
        const reducedMotion = Boolean(view.reducedMotion);

        const modeButtons = [
            ["painted", "Painted (GV127)"],
            ["vector", "Vector (GV10)"]
        ].map(([id, label]) => button({
            label,
            pressed: state.mode === id,
            onClick: () => { state.mode = id; renderView(); }
        }));

        if (state.panelId) {
            const idx = manifest.panels.findIndex((p) => p.id === state.panelId);
            const panel = idx >= 0 ? manifest.panels[idx] : manifest.panels[0];
            const prev = manifest.panels[(idx > 0 ? idx : manifest.panels.length) - 1];
            const next = manifest.panels[(idx + 1) % manifest.panels.length];
            const panelAudio = getStoryboardPanelAudio("storyboard-1", panel.id);
            const subtitleBar = el(
                "div",
                {
                    id: "storyboard-live-subtitle",
                    role: "status",
                    style: "padding:0.45rem 0.75rem;border:1px solid rgba(255,255,255,0.16);border-radius:4px;background:rgba(0,0,0,0.28);font-size:0.88em;min-height:1.9rem"
                },
                panelAudio
                    ? `Audio ready (${panelAudio.voiceId ? `voice [${panelAudio.filter}]` : "silent beat"}${panelAudio.foleyIds.length ? ` + ${panelAudio.foleyIds.length} foley` : ""}).`
                    : "No audio entry mapped."
            );
            const onSubtitle = (cue) => {
                if (disposed) return;
                subtitleBar.textContent = cue
                    ? `${cue.speaker} (${cue.startSec.toFixed(1)}–${cue.endSec.toFixed(1)} s): "${cue.text}"`
                    : "Stopped.";
            };

            const toolbar = el("div", { class: "sb-toolbar" },
                el("div", { class: "sb-toolbar__group" },
                    button({ label: "All 28 panels", onClick: () => { audio?.chronicle?.stop(); state.panelId = null; renderView(); } }),
                    button({ label: `← ${prev.id}`, onClick: () => { audio?.chronicle?.stop(); state.panelId = prev.id; renderView(); } }),
                    button({ label: `${next.id} →`, onClick: () => { audio?.chronicle?.stop(); state.panelId = next.id; renderView(); } })),
                el("div", { class: "sb-toolbar__group", role: "group", "aria-label": "Artwork style" }, ...modeButtons),
                panelAudio ? el("div", { class: "sb-toolbar__group" },
                    button({
                        label: "Play panel VO + foley",
                        onClick: async () => {
                            const chronicle = await wakeAudio(onSubtitle);
                            if (!chronicle || disposed) return;
                            await chronicle.playEntry(panelAudio, { includeFoley: true });
                        }
                    }),
                    panelAudio.foleyIds.length ? button({
                        label: "Foley only",
                        onClick: async () => {
                            const chronicle = await wakeAudio(onSubtitle);
                            if (!chronicle || disposed) return;
                            chronicle.stop();
                            chronicle.playFoley(panelAudio.foleyIds[0], { volume: 0.85 });
                            subtitleBar.textContent = `Playing foley: ${panelAudio.foleyIds[0]} [ui bus]`;
                        }
                    }) : null,
                    button({
                        label: "Stop",
                        onClick: () => audio?.chronicle?.stop()
                    })) : null,
                el("div", { class: "sb-toolbar__group" },
                    toggle({
                        label: "Animated overlay",
                        on: state.showOverlay,
                        onChange: (on) => { state.showOverlay = on; renderView(); }
                    }),
                    toggle({
                        label: "Dialogue & notes",
                        on: state.showCaptions,
                        onChange: (on) => { state.showCaptions = on; renderView(); }
                    })));

            const stage = makeFrame(panel, { showOverlay: state.showOverlay, reducedMotion, mode: state.mode });
            stage.className = "sb-inspector__stage";

            const caption = state.showCaptions ? el("div", { class: "sb-inspector__caption" },
                el("div", { class: "sb-inspector__title-row" },
                    el("span", { class: "sb-card__id" }, `PANEL ${panel.id}`),
                    el("h3", {}, panel.title),
                    el("span", { class: "sb-card__date" }, `${panel.date} · ${panel.location}`),
                    el("span", { class: "sb-chip sb-chip--overlay" }, panel.framing)),
                el("p", { class: "sb-inspector__body" }, panel.caption),
                el("blockquote", { class: "sb-inspector__dialogue" }, panel.dialogue),
                makeChips(panel)) : null;

            root.replaceChildren(el("div", { class: "sb-inspector" }, toolbar, subtitleBar, stage, caption));
            root.dataset.plateMode = state.mode;
            root.dataset.storyboardsReady = "true";
            return;
        }

        const filtered = manifest.panels.filter((p) => {
            if (state.act !== "ALL" && p.act !== state.act) return false;
            if (state.motif !== "ALL" && !(p.motifs || []).includes(state.motif)) return false;
            return true;
        });

        const actButtons = [
            ["ALL", `All (${manifest.panels.length})`],
            ...manifest.acts.map((a) => [a.id, `${a.roman} (${a.count})`])
        ].map(([id, label]) => button({
            label,
            pressed: state.act === id,
            onClick: () => { state.act = id; renderView(); }
        }));

        const motifButtons = [
            ["ALL", "All motifs"],
            ["empty-chair", "Empty chair (6)"],
            ["three-chairs-occupied", "3 occupied (1)"],
            ["white-coat", "White coat (3)"],
            ["tea-glass", "Tea glass (4)"],
            ["theater-map", "Theater map (5)"]
        ].map(([id, label]) => button({
            label,
            pressed: state.motif === id,
            onClick: () => { state.motif = id; renderView(); }
        }));

        const toolbar = el("div", { class: "sb-toolbar" },
            el("div", { class: "sb-toolbar__group", role: "group", "aria-label": "Act filter" }, ...actButtons),
            el("div", { class: "sb-toolbar__group", role: "group", "aria-label": "Motif filter" }, ...motifButtons),
            el("div", { class: "sb-toolbar__group", role: "group", "aria-label": "Artwork style" }, ...modeButtons),
            el("div", { class: "sb-toolbar__group" },
                toggle({
                    label: "Overlays",
                    on: state.showOverlay,
                    onChange: (on) => { state.showOverlay = on; renderView(); }
                })));

        const actSections = manifest.acts
            .filter((act) => state.act === "ALL" || act.id === state.act)
            .map((act) => {
                const panels = filtered.filter((p) => p.act === act.id);
                if (panels.length === 0) return null;
                const cards = panels.map((panel) => {
                    const card = el("button", {
                        type: "button",
                        class: "sb-card",
                        "data-panel-card": panel.id,
                        onClick: () => { state.panelId = panel.id; renderView(); }
                    },
                    makeFrame(panel, { showOverlay: state.showOverlay, reducedMotion, mode: state.mode }),
                    el("div", { class: "sb-card__meta" },
                        el("div", { class: "sb-card__top" },
                            el("span", { class: "sb-card__id" }, panel.id),
                            el("span", { class: "sb-card__title" }, panel.title)),
                        el("span", { class: "sb-card__date" }, panel.date),
                        makeChips(panel)));
                    return card;
                });
                return el("div", { class: "sb-act", "data-act-group": act.id },
                    el("div", { class: "sb-act__header" },
                        el("h3", { class: "font-heading" }, `${act.roman}: ${act.title}`),
                        el("span", { class: "sb-act__years" }, act.years),
                        el("span", { class: "sb-act__count" }, `${panels.length} panel${panels.length === 1 ? "" : "s"}`)),
                    el("div", { class: "sb-grid" }, ...cards));
            })
            .filter(Boolean);

        root.replaceChildren(
            toolbar,
            ...(actSections.length ? actSections : [el("p", { class: "sb-empty" }, "No panels match the selected filters.")])
        );
        root.dataset.plateMode = state.mode;
        root.dataset.storyboardsReady = "true";
    };

    fetch(`${STORY_BASE}manifest.json`)
        .then((res) => {
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            return res.json();
        })
        .then((data) => {
            manifest = data;
            renderView();
        })
        .catch((err) => {
            if (disposed) return;
            status.textContent = `Could not load Storyboard I manifest (${err.message}).`;
        });

    return () => {
        disposed = true;
        audio?.destroy();
    };
}

export const sections = { storyboards: { title: "Storyboards", row: "GV10 / GV127", render: storyboards } };
