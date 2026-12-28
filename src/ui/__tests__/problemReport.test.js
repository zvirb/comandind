import { reportFileName, reportHtml } from "../problemReport.js";

const report = (extra = {}) => ({
    text: "The tank stopped", version: "2026-12-28 c02e184", date: "2026-12-28T05:06:07.000Z",
    scene: "game", browser: "Test", screen: "100 x 100, 1x", save: "H4sI", ...extra
});
const read = (html) => new DOMParser().parseFromString(html, "text/html");

describe("problem report", () => {
    test("the file name holds the time", () => {
        expect(reportFileName(new Date("2026-12-28T05:06:07Z"))).toBe("game-report-2026-12-28-0506.html");
    });

    test("shows the text and the errors, and holds everything as data", () => {
        const doc = read(reportHtml(report({ errors: [{ time: "05:06", source: "map", message: "a < b", stack: "at x" }] })));
        expect(doc.body.textContent).toContain("The tank stopped");
        expect(doc.querySelector("pre").textContent).toContain("map: a < b");
        const data = JSON.parse(doc.getElementById("report-data").textContent);
        expect(data).toMatchObject({ format: 1, version: "2026-12-28 c02e184", save: "H4sI", scene: "game" });
    });

    test("what a player writes never becomes part of the page", () => {
        const text = "</script><script>alert(1)</script><img src=x onerror=alert(1)>";
        const doc = read(reportHtml(report({ text })));
        expect(doc.querySelectorAll("script")).toHaveLength(1);
        expect(doc.querySelectorAll("img")).toHaveLength(0);
        expect(JSON.parse(doc.getElementById("report-data").textContent).text).toBe(text);
    });

    test("only pictures inside the file are shown", () => {
        const doc = read(reportHtml(report({ pictures: ["data:image/png;base64,AAAA", "https://example.com/a.png", "data:image/svg+xml;base64,AAAA"] })));
        expect(doc.querySelectorAll("img")).toHaveLength(1);
    });
});
