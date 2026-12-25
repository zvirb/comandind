/** Vite plugin: serves /design-system/ while developing and builds it into dist (DS26). */
import fs from "fs";
import path from "path";
import { marked } from "marked";
import { themeCss } from "../../src/theme/css.js";
import { htmlName, renderPage } from "./pages.js";

const EMBED = "src/dev/gallery/embed.js";
const BASE = "/design-system/";

export function docsSite(root) {
    const docsDir = path.join(root, "docs/design-system");
    const readPages = () => Object.fromEntries(fs.readdirSync(docsDir).filter((name) => name.endsWith(".md"))
        .map((name) => [name, fs.readFileSync(path.join(docsDir, name), "utf8")]));
    const css = () => themeCss() + fs.readFileSync(path.join(root, "scripts/docs-site/site.css"), "utf8");
    const toHtml = (markdown) => marked.parse(markdown);
    let embed;
    let building = false;

    return {
        name: "design-system-docs",
        configResolved(config) {
            building = config.command === "build";
        },
        configureServer(server) {
            server.middlewares.use((request, response, next) => {
                const { pathname } = new URL(request.url, "http://localhost");
                if (pathname === BASE.slice(0, -1)) {
                    response.writeHead(302, { Location: BASE });
                    response.end();
                    return;
                }
                if (!pathname.startsWith(BASE)) return next();
                const files = readPages();
                const file = Object.keys(files).find((name) => htmlName(name) === (pathname.slice(BASE.length) || "index.html"));
                if (!file) return next();
                try {
                    response.setHeader("Content-Type", "text/html");
                    response.end(renderPage(file, files, { toHtml, css: css(), script: `/${EMBED}` }));
                } catch (error) {
                    next(error);
                }
            });
        },
        buildStart() {
            if (building) embed = this.emitFile({ type: "chunk", id: path.join(root, EMBED), name: "design-system" });
        },
        generateBundle() {
            const files = readPages();
            const options = { toHtml, css: css(), script: `/${this.getFileName(embed)}` };
            for (const file of Object.keys(files)) {
                this.emitFile({ type: "asset", fileName: `design-system/${htmlName(file)}`, source: renderPage(file, files, options) });
            }
        }
    };
}
