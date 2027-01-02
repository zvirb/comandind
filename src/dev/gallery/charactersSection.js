/**
 * GV31 — 1950s First War Campaign Characters dossier & 4-state radio badge gallery.
 * Open with: ?debug=ui&section=characters
 * Optional inspector: ?debug=ui&section=characters&char=C50-16
 */
import "./characters.css";
import { BASE_URL } from "../../utils/buildInfo.js";
import { button, el } from "../../ui/kit/controls.js";

const CHAR_BASE = `${BASE_URL}assets/story/characters/`;
const FACTION_ORDER = ["UNCC", "NALF", "GEC", "CIVIC"];

function readQuery() {
    const q = new URLSearchParams(window.location.search);
    return {
        faction: q.get("charFaction") || "ALL",
        radioState: q.get("state") || "calm",
        selectedId: q.get("char") || null
    };
}

function characters(body, view = {}) {
    const state = readQuery();
    const variantChoices = new Map();
    const root = el("div", { class: "ch-root", "data-characters-gallery": "characters-1950" });
    const status = el("p", { role: "status", class: "ch-empty" }, "Loading 34 First War character dossiers...");
    root.append(status);
    body.append(root);

    let manifest = null;
    let disposed = false;

    const renderView = () => {
        if (disposed || !manifest) return;
        const reduced = Boolean(view.reducedMotion);

        if (state.selectedId) {
            const c = manifest.characters.find((x) => x.id === state.selectedId || x.slug === state.selectedId);
            if (c) {
                const chosenVar = variantChoices.get(c.id);
                const activeVar = c.variants?.find((v) => v.id === chosenVar) || null;
                const portraitFile = activeVar ? activeVar.file : c.portrait;

                const toolbar = el("div", { class: "ch-toolbar" },
                    el("div", { class: "ch-toolbar__group" },
                        button({ label: "← All 34 Characters", onClick: () => { state.selectedId = null; renderView(); } })),
                    el("div", { class: "ch-toolbar__group" },
                        el("span", { class: "ch-rule-pill" }, "Pale-Blue Med · Zero Red Cross"),
                        el("span", { class: "ch-rule-pill ch-rule-pill--motion" }, reduced ? "Reduced Motion: ON" : "Reduced Motion: Ready")));

                const varRow = c.variants?.length ? el("div", { class: "ch-variants" },
                    button({
                        label: "Default",
                        pressed: !activeVar,
                        onClick: () => { variantChoices.delete(c.id); renderView(); }
                    }),
                    ...c.variants.map((v) => button({
                        label: v.label,
                        pressed: activeVar?.id === v.id,
                        onClick: () => { variantChoices.set(c.id, v.id); renderView(); }
                    }))) : null;

                const badgeGrid = el("div", { class: "ch-inspector__badges" },
                    manifest.radioStates.map((st) => el("div", { class: "ch-inspector__badge-card" },
                        el("img", {
                            src: `${CHAR_BASE}${c.badges[st.id]}`,
                            alt: `${c.name} radio badge ${st.label}`,
                            loading: "eager",
                            decoding: "sync"
                        }),
                        el("span", {}, `${st.symbol} ${st.label}`))));

                const kv = el("dl", { class: "ch-kv" },
                    el("dt", {}, "ID / Callsign"), el("dd", {}, `${c.id} · ${c.callsign} (${c.faction})`),
                    el("dt", {}, "Role"), el("dd", {}, activeVar ? `${activeVar.label} — ${activeVar.subtitle}` : c.role),
                    el("dt", {}, "Missions"), el("dd", {}, c.missions),
                    el("dt", {}, "Landmark"), el("dd", {}, c.landmark),
                    el("dt", {}, "Signature Prop"), el("dd", {}, c.propSummary),
                    el("dt", {}, "Voice & Filter"), el("dd", {}, c.voiceNote),
                    el("dt", {}, "3D Sprites"), el("dd", {}, c.sprites.length ? c.sprites.join(", ") : "Studio voice only (Public Wave)"));

                root.replaceChildren(toolbar, el("div", { class: "ch-inspector" },
                    el("div", { class: "ch-portrait-wrap" },
                        el("img", {
                            class: "ch-portrait",
                            src: `${CHAR_BASE}${portraitFile}`,
                            alt: `${c.name} dossier portrait`,
                            loading: "eager",
                            decoding: "sync"
                        })),
                    el("div", { class: "ch-inspector__details" },
                        el("h3", { class: "font-display-lg", style: "margin:0" }, c.name),
                        varRow,
                        el("blockquote", { class: "ch-inspector__quote" }, `"${c.quote}"`),
                        kv,
                        badgeGrid)));
                root.dataset.charactersReady = "true";
                return;
            }
        }

        const factionButtons = [
            ["ALL", `All (${manifest.characterCount})`],
            ...FACTION_ORDER.map((fid) => [fid, `${fid} (${manifest.countsByFaction[fid]})`])
        ].map(([fid, label]) => button({
            label,
            pressed: state.faction === fid,
            onClick: () => { state.faction = fid; renderView(); }
        }));

        const stateButtons = manifest.radioStates.map((st) => button({
            label: `${st.symbol} ${st.code}`,
            pressed: state.radioState === st.id,
            onClick: () => { state.radioState = st.id; renderView(); }
        }));

        const toolbar = el("div", { class: "ch-toolbar" },
            el("div", { class: "ch-toolbar__group", role: "group", "aria-label": "Faction filter" }, ...factionButtons),
            el("div", { class: "ch-toolbar__group", role: "group", "aria-label": "Highlight radio state" }, ...stateButtons),
            el("div", { class: "ch-toolbar__group" },
                el("span", { class: "ch-rule-pill" }, "0 Red Cross · Pale-Blue Med"),
                el("span", { class: "ch-rule-pill ch-rule-pill--motion" }, reduced ? "DS22 Still: ON" : "DS22 Safe")));

        const sections = FACTION_ORDER
            .filter((fid) => state.faction === "ALL" || state.faction === fid)
            .map((fid) => {
                const chars = manifest.characters.filter((c) => c.faction === fid);
                const fMeta = manifest.factions[fid];
                const cards = chars.map((c) => {
                    const thumbStrip = el("div", { class: "ch-badges-strip" },
                        manifest.radioStates.map((st) => el("img", {
                            class: `ch-badge-thumb${state.radioState === st.id ? " ch-badge-thumb--active" : ""}`,
                            src: `${CHAR_BASE}${c.badges[st.id]}`,
                            alt: `${c.shortName} ${st.code}`,
                            title: `${c.name} — ${st.label}`,
                            loading: "eager",
                            decoding: "sync"
                        })));

                    return el("button", {
                        type: "button",
                        class: `ch-card ch-card--${fid}`,
                        "data-character-card": c.id,
                        onClick: () => { state.selectedId = c.id; renderView(); }
                    },
                    el("div", { class: "ch-portrait-wrap" },
                        el("img", {
                            class: "ch-portrait",
                            src: `${CHAR_BASE}${c.portrait}`,
                            alt: `${c.name} (${c.id})`,
                            loading: "eager",
                            decoding: "sync"
                        })),
                    thumbStrip,
                    el("div", { class: "ch-card__meta" },
                        el("span", { class: "ch-card__name" }, c.shortName + (c.variants?.length ? ` (${c.variants.length})` : "")),
                        el("span", { class: "ch-card__sub" }, `${c.id} · ${c.callsign}`)));
                });

                return el("div", { class: "ch-group", "data-faction-group": fid },
                    el("div", { class: "ch-group__header" },
                        el("h3", { class: "font-heading" }, fMeta.label),
                        el("span", { class: "ch-group__meta" }, `${chars.length} dossiers · ${chars.length * 4} radio states`)),
                    el("div", { class: "ch-grid" }, ...cards));
            });

        root.replaceChildren(toolbar, ...sections);
        root.dataset.charactersReady = "true";
    };

    fetch(`${CHAR_BASE}manifest.json`)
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
            status.textContent = `Could not load character manifest (${err.message}).`;
        });

    return () => { disposed = true; };
}

export const sections = { characters: { title: "Characters (1950s)", row: "GV31", render: characters } };
