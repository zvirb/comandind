/**
 * @jest-environment node
 *
 * E11: saves are packed with gzip behind a header that is checked before anything is unpacked.
 */
import { hashSimState } from "../fixedPoint.js";
import { formatUserRefusal } from "../formatEnvelope.js";
import { HealthComponent, TransformComponent, UnitComponent } from "../../ecs/Component.js";
import { World } from "../../ecs/World.js";
import { TileMap } from "../../map/TileMap.js";
import { SAVE_FORMAT_VERSION, captureFastCheckpoint, deserializeMatch, serializeMatch } from "../SaveLoad.js";
import { packInBackground } from "../packInBackground.js";
import { SAVE_PACK_MAGIC, packSave, readPackedHeader, unpackSave } from "../savePack.js";

function makeMatch(size) {
    const world = new World(42);
    world.tick = 900;
    for (let i = 0; i < 60; i++) {
        const entity = world.createEntity();
        entity.addComponent(new TransformComponent(i * 48, 480));
        entity.addComponent(new HealthComponent(200));
        entity.addComponent(new UnitComponent("main-tank", i % 2 ? "factionA" : "factionB"));
        world.refreshEntity(entity);
    }
    const tileMap = new TileMap({ width: size, height: size });
    for (let i = 0; i < tileMap.terrain.length; i += 257) {
        tileMap.terrain[i] = 3;
        tileMap.terrainHeight[i] = 1;
    }
    return { world, tileMap, seed: 7, meta: { params: { mapName: "Delta" } } };
}

const textOf = (bytes) => new TextDecoder().decode(bytes);
const withHeader = (bytes, change) => {
    const { start, ...header } = readPackedHeader(bytes);
    const head = new TextEncoder().encode(`${SAVE_PACK_MAGIC}${JSON.stringify({ ...header, ...change })}\n`);
    const out = new Uint8Array(head.length + bytes.length - start);
    out.set(head);
    out.set(bytes.subarray(start), head.length);
    return out;
};
const refusal = async (save) => {
    try {
        await unpackSave(save);
    } catch (error) {
        return { code: error.code, message: formatUserRefusal(error) };
    }
    return null;
};

describe("Small saves (E11)", () => {
    test.each([256, 1024, 2048])("a match on a %i map comes back the same from a much smaller save", async (size) => {
        const match = makeMatch(size);
        const plain = serializeMatch(match);
        const packed = await packInBackground(captureFastCheckpoint(match));
        expect(packed).toBeInstanceOf(Uint8Array);
        expect(packed.length).toBeLessThan(plain.length / 10);

        const text = await unpackSave(packed);
        expect(text === plain).toBe(true);
        const world = new World(1);
        const loaded = deserializeMatch(text, { world });
        expect(hashSimState(world)).toBe(hashSimState(match.world));
        expect(loaded.tileMap.hash()).toBe(match.tileMap.hash());
    }, 60000);

    test("the save is the match of the moment it was taken, whatever happens while it is packed", async () => {
        const match = makeMatch(64);
        const before = serializeMatch(match);
        const packing = packInBackground(captureFastCheckpoint(match));
        match.tileMap.terrain.fill(5);
        for (const entity of match.world.entities) entity.getComponent(TransformComponent).x += 100;
        match.world.tick += 50;
        expect(await unpackSave(await packing)).toBe(before);
    });

    test("an old, plain save still loads", async () => {
        const match = makeMatch(64);
        const plain = serializeMatch(match);
        expect(await unpackSave(plain)).toBe(plain);
        const world = new World(1);
        deserializeMatch(await unpackSave(plain), { world });
        expect(hashSimState(world)).toBe(hashSimState(match.world));
    });

    test("version and checksum can be read without unpacking", async () => {
        const packed = await packSave(serializeMatch(makeMatch(32)));
        const header = readPackedHeader(packed);
        expect(header).toMatchObject({ formatVersion: SAVE_FORMAT_VERSION, packedLength: packed.length - header.start });
        expect(header.checksum).toMatch(/^[0-9a-f]{16}$/);
        expect(textOf(packed.subarray(0, SAVE_PACK_MAGIC.length))).toBe(SAVE_PACK_MAGIC);
    });

    test("a cut-off save says so, wherever it was cut", async () => {
        const packed = await packSave(serializeMatch(makeMatch(32)));
        for (const length of [0, 4, 30, packed.length >> 1, packed.length - 1]) {
            expect(await refusal(packed.slice(0, length))).toEqual({
                code: "CORRUPT_JSON",
                message: "This saved game is cut off: part of it is missing, so it cannot be loaded."
            });
        }
    });

    test("changed bytes, a newer game's save and other files are refused before unpacking", async () => {
        const packed = await packSave(serializeMatch(makeMatch(32)));
        const changed = packed.slice();
        changed[changed.length - 20] ^= 1;
        expect(await refusal(changed)).toMatchObject({ code: "CHECKSUM_MISMATCH", message: expect.stringMatching(/integrity check/) });
        expect(await refusal(withHeader(packed, { formatVersion: 99 }))).toMatchObject({ code: "UNSUPPORTED_VERSION", message: expect.stringMatching(/newer version/) });
        expect(await refusal(new TextEncoder().encode("PK something else entirely"))).toMatchObject({ code: "INVALID_PAYLOAD" });
    });

    test("without CompressionStream a save stays plain text", async () => {
        const { CompressionStream } = globalThis;
        delete globalThis.CompressionStream;
        try {
            expect(await packSave("{}")).toBe("{}");
        } finally {
            globalThis.CompressionStream = CompressionStream;
        }
    });
});
