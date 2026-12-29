/**
 * "Report a problem": the player writes what went wrong and gets one HTML file
 * to send. It opens in any browser and shows the text, the pictures and the
 * errors; the saved match is inside it, packed, for whoever looks into it.
 */
import { button, el, panel } from "./kit/controls.js";
import { BUILD_VERSION } from "../utils/buildInfo.js";
import { secureErrorHandler } from "../utils/SecureErrorHandler.js";
import { log } from "../utils/logger.js";

export const REPORT_FORMAT_VERSION = 1;
const REPORT_DATA_ID = "report-data";
const MAX_PICTURE_BYTES = 10 * 1024 * 1024;

const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" })[c]);

/** SecureErrorHandler keeps its texts escaped for HTML. */
const unescapeError = (text) => String(text ?? "").replace(/&#x2F;/g, "/").replace(/&#x27;/g, "'").replace(/&quot;/g, "\"").replace(/&gt;/g, ">").replace(/&lt;/g, "<").replace(/&amp;/g, "&");

export function reportFileName(date) {
    return `game-report-${date.toISOString().slice(0, 16).replace("T", "-").replace(":", "")}.html`;
}

/** The report as one HTML page. Pictures are data: addresses; anything else is left out. */
export function reportHtml(report) {
    const { text, version, date, scene, browser, screen, pictures = [], errors = [] } = report;
    const facts = [["Version", version], ["When", date], ["Where in the game", scene], ["Screen", screen], ["Browser", browser]];
    const shown = pictures.filter((src) => /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(src));
    // "<" can't appear raw inside the script element, or the text could end it
    const data = JSON.stringify({ format: REPORT_FORMAT_VERSION, ...report, pictures: shown.length }).replace(/</g, "\\u003c");
    return `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'">
<title>Game report ${escapeHtml(date)}</title>
<style>body{font:16px/1.5 sans-serif;max-width:60rem;margin:2rem auto;padding:0 1rem}img{max-width:100%}pre{white-space:pre-wrap;background:#eee;padding:.5rem}td{padding-right:1rem;vertical-align:top}</style></head>
<body><h1>Game report</h1>
<p style="white-space:pre-wrap">${escapeHtml(text)}</p>
<table>${facts.map(([name, value]) => `<tr><td>${name}</td><td>${escapeHtml(value)}</td></tr>`).join("")}</table>
${shown.map((src) => `<p><img alt="Picture from the game" src="${src}"></p>`).join("\n")}
<h2>Errors (${errors.length})</h2>
${errors.map((e) => `<pre>${escapeHtml(`${e.time} ${e.source}: ${e.message}\n${e.stack}`)}</pre>`).join("\n")}
<script type="application/json" id="${REPORT_DATA_ID}">${data}</script>
</body></html>`;
}

const toDataUrl = (blob) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
});

/** Text as gzip in base64: a saved match shrinks to a small part of its size. */
async function pack(text) {
    const stream = new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"));
    const url = await toDataUrl(await new Response(stream).blob());
    return url.slice(url.indexOf(",") + 1);
}

/** What the game shows now, without the menus that lie over it. */
function takePicture(application) {
    try {
        application.render(); // the picture is only there right after drawing
        return application.view.toDataURL("image/jpeg", 0.85);
    } catch (error) {
        log.warn("No picture for the report:", error);
        return null;
    }
}

function download(name, html) {
    const url = URL.createObjectURL(new Blob([html], { type: "text/html" }));
    el("a", { href: url, download: name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
}

/**
 * Download the same single-file HTML report as "Report a problem" (R05)
 * directly from a match crash screen without requiring the match to run (E12).
 */
export async function downloadCrashReport({
    error,
    info = {},
    sentence = "",
    application = null,
    sceneName = "game",
    savePayload = null
} = {}) {
    const source = info?.phase === "render" ? "render_crash" : "step_crash";
    try {
        if (error) secureErrorHandler.captureError(error, source);
    } catch {
        // Never fail report creation if error handler rejects.
    }
    const picture = application ? takePicture(application) : null;
    const date = new Date();
    const errors = secureErrorHandler.getErrors().map((e) => ({
        time: e.timestamp,
        source: unescapeError(e.source),
        message: unescapeError(e.message),
        stack: unescapeError(e.stack)
    }));
    const rawMsg = error?.message || String(error || "Unknown error");
    if (!errors.some((e) => e.message.includes(rawMsg))) {
        errors.unshift({
            time: date.toISOString(),
            source,
            message: rawMsg,
            stack: String(error?.stack || "")
        });
    }
    let packedSave = null;
    if (savePayload) {
        try {
            packedSave = await pack(typeof savePayload === "string" ? savePayload : JSON.stringify(savePayload));
        } catch {
            packedSave = null;
        }
    }
    const win = typeof window !== "undefined" ? window : null;
    const nav = typeof navigator !== "undefined" ? navigator : null;
    const html = reportHtml({
        text: sentence || `Match stopped by an error: ${rawMsg}`,
        version: BUILD_VERSION,
        date: date.toISOString(),
        scene: sceneName || "game",
        screen: win ? `${win.innerWidth} x ${win.innerHeight}, ${win.devicePixelRatio || 1}x` : "unknown",
        browser: nav?.userAgent || "unknown",
        pictures: [picture].filter(Boolean),
        errors,
        save: packedSave
    });
    const fileName = reportFileName(date);
    try {
        if (typeof document !== "undefined" && typeof URL !== "undefined" && typeof URL.createObjectURL === "function") {
            download(fileName, html);
        }
    } catch (dlError) {
        log.warn("Could not trigger crash report download:", dlError);
    }
    return { fileName, html };
}

let open = null;

/** Opens the dialog. `getScene()` gives `{ name, scene }`. A running match stands still meanwhile. */
export function openProblemReport({ application, getScene, doc = document }) {
    if (open) return;
    const { name, scene } = getScene();
    const inMatch = typeof scene?.saveMatch === "function" && Boolean(scene.match);
    const picture = takePicture(application);
    let save = null;
    if (inMatch) {
        try {
            save = scene.saveMatch();
        } catch (error) {
            log.error("No saved match for the report:", error);
            secureErrorHandler.captureError(error, "problem_report");
        }
    }
    const paused = inMatch && scene.isSinglePlayerMatch() && !scene.match.paused && scene.togglePause();

    const added = [];
    const text = el("textarea", { rows: 6, maxlength: 4000, "aria-label": "What happened?", style: "width:100%;box-sizing:border-box;font:inherit" });
    const note = el("p", { role: "status" });
    const say = (message) => { note.textContent = message; };
    const addPictures = async (files) => {
        for (const file of files) {
            if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > MAX_PICTURE_BYTES) {
                say("That file was not added. Use a PNG, JPEG or WebP picture of at most 10 MB.");
                continue;
            }
            added.push(await toDataUrl(file));
            say(`${added.length} of your pictures added.`);
        }
    };
    const files = el("input", { type: "file", accept: "image/png,image/jpeg,image/webp", multiple: true, "aria-label": "Add your own screenshots", onchange: () => addPictures([...files.files]) });

    const close = () => {
        open?.remove();
        open = null;
        if (paused && scene.match?.paused) scene.togglePause();
    };
    const saveReport = async () => {
        if (!text.value.trim()) {
            say("Please write what happened first.");
            text.focus();
            return;
        }
        const date = new Date();
        try {
            const html = reportHtml({
                text: text.value.trim(),
                version: BUILD_VERSION,
                date: date.toISOString(),
                scene: name || "start",
                screen: `${window.innerWidth} x ${window.innerHeight}, ${window.devicePixelRatio || 1}x`,
                browser: navigator.userAgent,
                pictures: [picture, ...added].filter(Boolean),
                errors: secureErrorHandler.getErrors().map((e) => ({ time: e.timestamp, source: unescapeError(e.source), message: unescapeError(e.message), stack: unescapeError(e.stack) })),
                save: save && await pack(typeof save === "string" ? save : JSON.stringify(save))
            });
            download(reportFileName(date), html);
            say(`Saved as ${reportFileName(date)} in your downloads. Please send that file to the person who gave you the game.`);
        } catch (error) {
            log.error("The report could not be made:", error);
            say("The report could not be made. Please send a screenshot instead.");
        }
    };

    const card = panel(
        "Report a problem",
        el("p", {}, "What happened, and what did you expect?"),
        text,
        el("p", {}, "The file gets a picture of the map, the errors, your browser's name and the match so far. For a problem in a menu, add your own screenshot or paste it here:"),
        files,
        note,
        el("footer", { style: "display:flex;gap:8px;justify-content:flex-end" },
            button({ label: "Close", onClick: close }),
            button({ label: "Save report", kind: "primary", onClick: saveReport }))
    );
    card.style.cssText = "width:min(34rem,calc(100vw - 2rem));padding:var(--space-4);display:flex;flex-direction:column;gap:var(--space-3)";
    open = el("div", {
        id: "problem-report",
        class: "ui",
        role: "dialog",
        "aria-modal": "true",
        "aria-label": "Report a problem",
        style: "position:fixed;inset:0;z-index:3000;display:flex;align-items:center;justify-content:center;background:var(--color-scrim)",
        // The game's own keys must not hear what is typed here
        onkeydown: (event) => {
            event.stopPropagation();
            if (event.key === "Escape") close();
        },
        onpaste: (event) => {
            const pasted = [...(event.clipboardData?.files || [])];
            if (pasted.length > 0) addPictures(pasted);
        }
    }, card);
    doc.body.appendChild(open);
    text.focus();
}
