/** @jest-environment node */
import fs from "fs";
import os from "os";
import path from "path";
import sharp from "sharp";
import { convertPagesToWebp } from "../../scripts/atlas/webpPages.js";

describe("WebP pages for the web build", () => {
    let folder;
    beforeEach(() => { folder = fs.mkdtempSync(path.join(os.tmpdir(), "webp-pages-")); });
    afterEach(() => fs.rmSync(folder, { recursive: true }));

    const manifest = () => JSON.parse(fs.readFileSync(path.join(folder, "manifest.json"), "utf8"));

    test("replaces each page, keeps its outline exact and its colours close", async () => {
        const width = 64, height = 64;
        const pixels = Buffer.alloc(width * height * 4);
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                pixels.set([x * 4, y * 4, 90, x < 8 ? 0 : x < 16 ? 128 : 255], (y * width + x) * 4);
            }
        }
        await sharp(pixels, { raw: { width, height, channels: 4 } }).png().toFile(path.join(folder, "units-a-0-0123abcd.png"));
        fs.writeFileSync(path.join(folder, "manifest.json"), JSON.stringify({
            frames: [[0, 1, 2, 3, 4, 0, 0]],
            pages: [{ image: "units-a-0-0123abcd.png", width, height }, { image: "units-a-unused-0-4567abcd.png", width, height }]
        }));

        const result = await convertPagesToWebp(folder);

        const { pages, frames } = manifest();
        expect(result.pages).toBe(1);
        expect(frames).toEqual([[0, 1, 2, 3, 4, 0, 0]]);
        expect(pages[0]).toEqual({ image: expect.stringMatching(/^units-a-0-[0-9a-f]{8}\.webp$/), width, height });
        expect(pages[1].image).toBe("units-a-unused-0-4567abcd.png");
        expect(fs.readdirSync(folder).sort()).toEqual(["manifest.json", pages[0].image].sort());

        const { data, info } = await sharp(path.join(folder, pages[0].image)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
        expect([info.width, info.height]).toEqual([width, height]);
        let worst = 0;
        for (let i = 0; i < data.length; i += 4) {
            expect(data[i + 3]).toBe(pixels[i + 3]);
            if (data[i + 3] === 255) for (let c = 0; c < 3; c++) worst = Math.max(worst, Math.abs(data[i + c] - pixels[i + c]));
        }
        expect(worst).toBeLessThan(24);
    });
});
