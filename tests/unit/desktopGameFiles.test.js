/** @jest-environment node */
import fs from "fs";
import os from "os";
import path from "path";
import { answer } from "../../desktop/gameFiles.cjs";

describe("files of the installed game", () => {
    let root;
    beforeAll(() => {
        const top = fs.mkdtempSync(path.join(os.tmpdir(), "game-files-"));
        root = path.join(top, "game");
        fs.mkdirSync(root);
        fs.writeFileSync(path.join(root, "index.html"), "page");
        fs.writeFileSync(path.join(root, "a.webm"), "0123456789");
        fs.writeFileSync(path.join(top, "secret.txt"), "secret");
        fs.mkdirSync(path.join(top, "game-other"));
        fs.writeFileSync(path.join(top, "game-other/x.txt"), "secret");
    });
    afterAll(() => fs.rmSync(path.dirname(root), { recursive: true }));
    const ask = (url, headers = {}) => answer(root, new Request(url, { headers }));

    test("the page and its type", async () => {
        const page = await ask("http://game/?seed=1");
        expect([page.status, page.headers.get("Content-Type"), await page.text()]).toEqual([200, "text/html; charset=utf-8", "page"]);
    });

    test.each([["bytes=2-4", 206, "234", "bytes 2-4/10"], ["bytes=7-", 206, "789", "bytes 7-9/10"], ["bytes=-2", 206, "89", "bytes 8-9/10"], ["bytes=20-", 416, "", "bytes */10"]])("part %s", async (range, status, text, content) => {
        const part = await ask("http://game/a.webm", { Range: range });
        expect([part.status, await part.text(), part.headers.get("Content-Range")]).toEqual([status, text, content]);
    });

    test.each(["/missing.png", "/", "/%2e%2e/secret.txt", "/..%2fsecret.txt", "/..%2fgame-other%2fx.txt", "/%"].filter((p) => p !== "/"))("nothing at %s", async (at) => {
        expect((await ask(`http://game${at}`)).status).toBe(404);
    });
});
