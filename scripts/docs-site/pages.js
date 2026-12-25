/** Turns docs/design-system/*.md into web pages (DS26). No file access here, so it is easy to test. */
import { SECTION_IDS } from "../../src/dev/gallery/sectionIds.js";

const PREVIEW = /^<!-- preview: ([\w-]+) -->$/gm;
const escapeHtml = (text) => text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[c]));

export const htmlName = (file) => (file === "README.md" ? "index.html" : file.replace(/\.md$/, ".html"));

/** Pages in README table order, then any page the table doesn't list yet. */
export function readMenu(files) {
    const listed = [...(files["README.md"] || "").matchAll(/^\|\s*(DS\d+)\s*\|\s*\[([^\]]+)\]\(([\w-]+\.md)\)\s*\|\s*([^|]*?)\s*\|/gm)]
        .map(([, row, title, file, status]) => ({ row, title, file, status }));
    const known = new Set(["README.md", ...listed.map((page) => page.file)]);
    const rest = Object.keys(files).filter((file) => !known.has(file)).sort()
        .map((file) => ({ row: "", title: (/^# (.+)$/m.exec(files[file]) || [])[1] || file, file, status: "" }));
    return [...listed, ...rest];
}

/** Swap preview marks for the empty boxes that embed.js fills in the browser. */
export function placePreviews(markdown, file) {
    return markdown.replace(PREVIEW, (_, id) => {
        if (!SECTION_IDS.includes(id)) throw new Error(`docs site: ${file} asks for the preview "${id}", which is not a gallery section`);
        return `<div class="preview" data-preview="${id}"></div>\n<p class="preview-link"><a href="/?debug=ui&amp;section=${id}">Open this preview in the gallery</a></p>`;
    });
}

/** Point links between pages at the built pages. A link to a page that isn't there stops the build. */
export function fixLinks(html, file, files) {
    return html.replace(/href="([^"#:]+\.md)(#[^"]*)?"/g, (_, target, hash = "") => {
        if (target.includes("/")) return `href="https://github.com/zvirb/comandind/blob/master/docs/${target.replace(/^\.\.\//, "")}${hash}"`;
        if (!files[target]) throw new Error(`docs site: ${file} links to ${target}, which does not exist`);
        return `href="${htmlName(target)}${hash}"`;
    });
}

/** One finished page. `toHtml` is the Markdown converter. */
export function renderPage(file, files, { toHtml, css, script }) {
    const menu = readMenu(files);
    const title = (/^# (.+)$/m.exec(files[file]) || [])[1] || file;
    const body = fixLinks(toHtml(placePreviews(files[file], file)), file, files)
        .replace(/<table>/g, "<div class=\"wide\"><table>").replace(/<\/table>/g, "</table></div>");
    const link = (page) => `<a href="${htmlName(page.file)}"${page.file === file ? " aria-current=\"page\"" : ""}><code>${page.row}</code> ${escapeHtml(page.title)}${/^draft/i.test(page.status) ? " <small>draft</small>" : ""}</a>`;
    return `<!DOCTYPE html>
<html lang="en" data-faction="factionA">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' ws: wss:; font-src 'self'; object-src 'none'; base-uri 'self'">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${escapeHtml(title)}</title>
<link rel="icon" href="data:,">
<style id="theme-tokens">${css}</style>
</head>
<body>
<nav aria-label="Design system"><a class="home" href="index.html"${file === "README.md" ? " aria-current=\"page\"" : ""}>Design system</a>${menu.map(link).join("")}</nav>
<main>
${body}
</main>
<script type="module" src="${script}"></script>
</body>
</html>
`;
}
