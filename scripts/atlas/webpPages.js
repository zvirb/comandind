import crypto from "crypto";
import fs from "fs";
import os from "os";
import path from "path";
import sharp from "sharp";

/**
 * How a page is packed for players. Side by side at 400%, quality 90 showed nothing but a few
 * faint dots on dark outlines; `smartSubsample` keeps thin coloured lines from bleeding.
 * The see-through part (alpha) stays exact, so outlines and team colour masks keep their shape.
 */
export const WEBP_OPTIONS = Object.freeze({ quality: 90, alphaQuality: 100, smartSubsample: true, effort: 4 });

/**
 * Replaces the PNG pages of one picture set by WebP ones and names them in its manifest.
 * The drawings and the local build stay PNG; only what friends download is packed this way.
 * A page that is missing (left out of the build) keeps its name in the manifest.
 * @param {string} folder folder with `manifest.json` and its pages
 * @returns {Promise<{pages: number, before: number, after: number}>} bytes before and after
 */
export async function convertPagesToWebp(folder, { jobs = os.availableParallelism() } = {}) {
    const file = path.join(folder, "manifest.json");
    const manifest = JSON.parse(fs.readFileSync(file, "utf8"));
    const todo = manifest.pages.filter(({ image }) => image.endsWith(".png") && fs.existsSync(path.join(folder, image)));
    const result = { pages: todo.length, before: 0, after: 0 };
    // One thread per page and several pages at once is quicker than the other way round
    sharp.concurrency(1);
    const next = todo[Symbol.iterator]();
    const work = async () => {
        for (const page of next) {
            const source = path.join(folder, page.image);
            const png = await fs.promises.readFile(source);
            const webp = await sharp(png).webp(WEBP_OPTIONS).toBuffer();
            // The hash in the name is of what the browser gets: a cached page never stands in for another one
            const hash = crypto.createHash("sha256").update(webp).digest("hex").slice(0, 8);
            const image = page.image.replace(/(-[0-9a-f]{8})?\.png$/, `-${hash}.webp`);
            await fs.promises.writeFile(path.join(folder, image), webp);
            await fs.promises.rm(source);
            page.image = image;
            result.before += png.length;
            result.after += webp.length;
        }
    };
    await Promise.all(Array.from({ length: Math.max(1, jobs) }, work));
    fs.writeFileSync(file, JSON.stringify(manifest));
    return result;
}
