import fs from "fs";
import path from "path";
import { SECTION_IDS } from "../../src/dev/gallery/sectionIds.js";
import { fixLinks, htmlName, placePreviews, readMenu, renderPage } from "../../scripts/docs-site/pages.js";

const dir = path.join(__dirname, "../../docs/design-system");
const files = Object.fromEntries(fs.readdirSync(dir).filter((n) => n.endsWith(".md")).map((n) => [n, fs.readFileSync(path.join(dir, n), "utf8")]));

describe("design system docs site", () => {
    test("every page is in the README table", () => {
        const menu = readMenu(files);
        expect(menu.filter((page) => !page.row)).toEqual([]);
        expect(menu.map((page) => page.row)).toEqual([...menu.map((page) => page.row)].sort());
        expect(menu.length).toBe(Object.keys(files).length - 1);
    });

    test("every page builds, with its previews", () => {
        for (const file of Object.keys(files)) {
            const html = renderPage(file, files, { toHtml: (md) => md, css: "", script: "/x.js" });
            expect(html).toContain("aria-current=\"page\"");
        }
        expect(placePreviews(files["hud-layout.md"], "hud-layout.md")).toContain("data-preview=\"hud\"");
    });

    test("a page the table misses still gets a menu entry", () => {
        const menu = readMenu({ "README.md": "| DS01 | [One](one.md) | Approved |", "one.md": "# One", "two.md": "# Two" });
        expect(menu.map((page) => page.title)).toEqual(["One", "Two"]);
    });

    test("unknown previews and dead links stop the build", () => {
        expect(() => placePreviews("<!-- preview: nothing -->", "a.md")).toThrow("nothing");
        expect(() => fixLinks("<a href=\"gone.md\">x</a>", "a.md", {})).toThrow("gone.md");
        expect(fixLinks("<a href=\"a.md#top\">x</a>", "a.md", { "a.md": "x" })).toBe("<a href=\"a.html#top\">x</a>");
        expect(htmlName("README.md")).toBe("index.html");
    });

    test("the preview list matches the gallery's sections", () => {
        const gallery = path.join(__dirname, "../../src/dev/gallery");
        const source = fs.readdirSync(gallery).filter((n) => n.endsWith(".js"))
            .map((n) => (/export const sections = \{([\s\S]*?)\n?\};/.exec(fs.readFileSync(path.join(gallery, n), "utf8")) || [])[1] || "").join("\n");
        const ids = [...source.matchAll(/(\w+): \{ title:/g)].map((m) => m[1]);
        expect(ids.sort()).toEqual([...SECTION_IDS].sort());
    });
});
