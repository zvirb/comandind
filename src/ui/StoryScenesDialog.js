/** Story scenes the player has seen, to watch again from the main menu (CM18). */

import { CAMPAIGNS_1950 } from "../campaign/campaignCatalog.js";
import { campaignCutscenes } from "../campaign/cutscenes.js";
import { button, el, panel } from "./kit/controls.js";
import { openDialog } from "./kit/dialog.js";

const MOMENTS = { before: "Before mission", won: "After mission", lost: "Defeat in mission" };

/** "Before mission 2", or nothing for an opening or an epilogue, whose title says it all. */
function momentOf({ id }) {
    const [, mission, moment] = /-(\d)-(before|won|lost)$/.exec(id) ?? [];
    return moment ? `${MOMENTS[moment]} ${mission}` : null;
}

/**
 * @param {Set<string>} options.seen ids of the scenes to offer
 * @param {(id: string) => void} options.onWatch
 * @returns {{ close: () => void }}
 */
export function openStoryScenes({ seen, trigger = null, onWatch, onClose = () => {}, doc = document }) {
    const groups = CAMPAIGNS_1950.map(({ id, title }) => {
        const scenes = campaignCutscenes(id).filter((scene) => seen.has(scene.id));
        return scenes.length === 0 ? null : el("section", {},
            el("h3", { class: "font-display-md" }, title),
            el("div", { class: "story-scenes-list" }, scenes.map((scene) => {
                const entry = button({ label: scene.title, wide: true, onClick: () => { close(); onWatch(scene.id); } });
                const moment = momentOf(scene);
                if (moment) entry.append(el("small", {}, moment));
                return entry;
            })));
    });
    const closeButton = button({ label: "Close", onClick: () => close() });
    const card = panel("Story scenes", el("div", { class: "story-scenes" }, groups), closeButton);
    card.classList.add("story-scenes-card");
    const root = el("div", { class: "ui story-scenes-overlay", "aria-label": "Story scenes" }, card);
    doc.body.appendChild(root);
    const release = openDialog(root, { trigger, onClose: () => close() });
    let open = true;
    function close() {
        if (!open) return;
        open = false;
        release();
        root.remove();
        onClose();
    }
    return { close };
}
