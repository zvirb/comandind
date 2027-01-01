/**
 * Small saves (E11): a save is packed with gzip behind a short header that can be read without unpacking.
 *
 *   CITSAVE1\n{"formatVersion":2,"checksum":"…","packedLength":…}\n<gzip bytes>
 *
 * The header says which version wrote the save and carries the checksum of the packed bytes, so a save from a
 * newer game, one that is cut off and one with changed bytes are refused before anything is unpacked. Saves from
 * before this are plain JSON text and still load as they are.
 *
 * Pure module: it runs in the save worker too.
 */
import {
    FORMAT_ERROR_CODES,
    FormatDurabilityError,
    buildEnvelope
} from "./formatEnvelope.js";

export const SAVE_FORMAT_VERSION = 2;
export const SAVE_PACK_MAGIC = "CITSAVE1\n";
const MAX_HEADER_BYTES = 1024;
const NEWLINE = 10;

/** Whether this browser can pack; without it a save stays plain text. */
export const canPackSaves = () => typeof CompressionStream === "function" && typeof DecompressionStream === "function";

const refuse = (code, message, userMessage, version = null) => new FormatDurabilityError(code, message, { kind: "save", version, userMessage });
const cutOff = (message) => refuse(FORMAT_ERROR_CODES.CORRUPT_JSON, message, "This saved game is cut off: part of it is missing, so it cannot be loaded.");

/** FNV-1a over the packed bytes, in the same 16 characters as the checksum of a payload. */
export function checksumBytes(bytes) {
    let h1 = 0x811c9dc5;
    let h2 = 0x01000193;
    for (let i = 0; i < bytes.length; i++) {
        h1 = Math.imul(h1 ^ bytes[i], 0x01000193);
        h2 = Math.imul(h2 ^ bytes[i] ^ (i & 0xff), 0x85ebca6b);
    }
    return `${(h1 >>> 0).toString(16).padStart(8, "0")}${(h2 >>> 0).toString(16).padStart(8, "0")}`;
}

async function through(stream, bytes) {
    const writer = stream.writable.getWriter();
    // Errors come out of the reading side; without a catch here they would also count as unhandled
    writer.write(bytes).catch(() => {});
    writer.close().catch(() => {});
    const reader = stream.readable.getReader();
    const parts = [];
    let length = 0;
    for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        parts.push(value);
        length += value.length;
    }
    const out = new Uint8Array(length);
    let at = 0;
    for (const part of parts) {
        out.set(part, at);
        at += part.length;
    }
    return out;
}

/** Packs the JSON text of a save. Gives the text back where the browser has no `CompressionStream`. */
export async function packSave(json) {
    if (typeof json !== "string" || !canPackSaves()) return json;
    const packed = await through(new CompressionStream("gzip"), new TextEncoder().encode(json));
    const header = new TextEncoder().encode(`${SAVE_PACK_MAGIC}${JSON.stringify({
        formatVersion: SAVE_FORMAT_VERSION,
        checksum: checksumBytes(packed),
        packedLength: packed.length
    })}\n`);
    const bytes = new Uint8Array(header.length + packed.length);
    bytes.set(header);
    bytes.set(packed, header.length);
    return bytes;
}

/** Reads and checks the header: `{ formatVersion, checksum, packedLength, start }`. Nothing is unpacked. */
export function readPackedHeader(bytes) {
    const head = new TextDecoder().decode(bytes.subarray(0, SAVE_PACK_MAGIC.length));
    if (head !== SAVE_PACK_MAGIC) {
        if (SAVE_PACK_MAGIC.startsWith(head)) throw cutOff("Packed save ends inside its header");
        throw refuse(FORMAT_ERROR_CODES.INVALID_PAYLOAD, "Not a packed save", "This is not a saved game of Command & Independence.");
    }
    const end = bytes.subarray(0, MAX_HEADER_BYTES).indexOf(NEWLINE, SAVE_PACK_MAGIC.length);
    if (end < 0) throw cutOff("Packed save ends inside its header");
    let header;
    try {
        header = JSON.parse(new TextDecoder().decode(bytes.subarray(SAVE_PACK_MAGIC.length, end)));
    } catch {
        throw refuse(FORMAT_ERROR_CODES.CORRUPT_JSON, "Packed save has an unreadable header", "This saved game is damaged and cannot be loaded.");
    }
    const { formatVersion } = header;
    if (!Number.isInteger(formatVersion) || formatVersion < 1 || formatVersion > SAVE_FORMAT_VERSION) {
        throw refuse(
            FORMAT_ERROR_CODES.UNSUPPORTED_VERSION,
            `Unsupported save format version: ${String(formatVersion)}`,
            formatVersion > SAVE_FORMAT_VERSION
                ? `This save file was created by a newer version of the game (format v${formatVersion}; supported up to v${SAVE_FORMAT_VERSION}).`
                : `Unsupported save format version: ${String(formatVersion)}.`,
            formatVersion ?? null
        );
    }
    return { ...header, start: end + 1 };
}

/** The JSON text of a save, packed or plain. Refuses a cut-off or changed one in words a player understands. */
export async function unpackSave(save) {
    if (typeof save === "string" || save === null || save === undefined) return save ?? null;
    const bytes = save instanceof ArrayBuffer ? new Uint8Array(save) : save;
    const { checksum, packedLength, start } = readPackedHeader(bytes);
    const packed = bytes.subarray(start);
    if (packed.length < packedLength) throw cutOff(`Packed save has ${packed.length} of ${packedLength} bytes`);
    const actual = checksumBytes(packed);
    if (actual !== checksum) {
        throw refuse(
            FORMAT_ERROR_CODES.CHECKSUM_MISMATCH,
            `save checksum mismatch: expected ${checksum}, got ${actual}`,
            "This saved game failed its integrity check (checksum mismatch) and may have been modified or corrupted."
        );
    }
    if (!canPackSaves()) {
        throw refuse(FORMAT_ERROR_CODES.UNSUPPORTED_ENCODING, "No DecompressionStream", "This browser cannot unpack saved games. Update it and try again.");
    }
    return new TextDecoder().decode(await through(new DecompressionStream("gzip"), packed));
}

/** What the checksum of a save covers: everything but the envelope, in a fixed order. */
export function extractSavePayload(data) {
    return {
        seed: data.seed ?? null,
        world: data.world,
        match: data.match ?? null,
        commandQueue: data.commandQueue ?? [],
        tileMap: data.tileMap ?? null,
        groundState: data.groundState ?? null,
        stripMines: data.stripMines ?? [],
        dieselSeeps: data.dieselSeeps ?? [],
        marineOilSeeps: data.marineOilSeeps ?? [],
        bolideCraters: data.bolideCraters ?? [],
        meta: data.meta ?? null,
        ...(data.pathfinding ? { pathfinding: data.pathfinding } : {}),
        ...(data.navalRepairs ? { navalRepairs: data.navalRepairs } : {})
    };
}

const plainLayers = (tileMap) => tileMap && Object.fromEntries(
    Object.entries(tileMap).map(([key, value]) => [key, ArrayBuffer.isView(value) ? Array.from(value) : value])
);

/**
 * The JSON text of a captured match (`captureFastCheckpoint`). This is the slow part of saving: it writes out every
 * tile and works out the checksum, so the game leaves it to a worker.
 */
export function materializeCheckpoint(checkpoint) {
    if (!checkpoint || !checkpoint.world) {
        throw new Error("materializeCheckpoint requires a valid checkpoint");
    }
    const { envelope, ...state } = checkpoint;
    const payload = { ...state, tileMap: plainLayers(state.tileMap) };
    payload.envelope = buildEnvelope({
        kind: "save",
        formatVersion: SAVE_FORMAT_VERSION,
        ...envelope,
        payload: extractSavePayload(payload)
    });
    return JSON.stringify(payload);
}
