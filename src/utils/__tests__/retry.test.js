import { fetchWithRetries, withRetries } from "../retry.js";

const answers = (...statuses) => {
    global.fetch = jest.fn(async () => {
        const status = statuses.shift();
        if (!status) throw new TypeError("Failed to fetch");
        return { status, ok: status === 200 };
    });
};

describe("downloads that fail for a moment", () => {
    const realFetch = global.fetch;
    afterEach(() => { global.fetch = realFetch; });

    test("withRetries tries again after each delay, then throws the last failure", async () => {
        const load = jest.fn().mockRejectedValueOnce(new Error("503")).mockResolvedValue("page");
        await expect(withRetries(load, [0, 0])).resolves.toBe("page");
        expect(load).toHaveBeenCalledTimes(2);

        const broken = jest.fn().mockRejectedValue(new Error("gone"));
        await expect(withRetries(broken, [0, 0])).rejects.toThrow("gone");
        expect(broken).toHaveBeenCalledTimes(3);
    });

    test("a busy server or a dropped connection is asked again", async () => {
        answers(503, null, 200);
        expect((await fetchWithRetries("a.json", {}, [0, 0])).status).toBe(200);
        expect(global.fetch).toHaveBeenCalledTimes(3);
    });

    test("a missing file is not asked for again, and a server that stays busy gives its answer", async () => {
        answers(404, 200);
        expect((await fetchWithRetries("a.json", {}, [0])).status).toBe(404);
        expect(global.fetch).toHaveBeenCalledTimes(1);

        answers(503, 503);
        expect((await fetchWithRetries("a.json", {}, [0])).status).toBe(503);
    });
});
