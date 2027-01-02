/**
 * The places where a model can answer (LC03, LL01, docs/gameplay/ai-commands.md): Ollama on this computer, or an
 * online service with the player's own key. Each takes the same question and gives back the JSON text of an answer.
 *
 * Plain `fetch`, since the game talks to four services and needs one call of each. A key goes only into the header
 * of a request to the service that it belongs to: never into an error text, a log, a save or the settings file.
 */

export const DEFAULT_OLLAMA = "http://localhost:11434";
const MOST_ANSWER_TOKENS = 2000; // models that think first need room for it
const MOST_MODELS = 300;

/** What went wrong, in a word that the texts of the game know (`public/locales/<lang>/groupTasks.json`, "model"). */
export class ModelError extends Error {
    constructor(reason, detail = "") {
        super(detail ? `${reason}: ${detail}` : reason);
        this.name = "ModelError";
        this.reason = reason;
    }
}

const messagesOf = ({ system, user }) => [{ role: "system", content: system }, { role: "user", content: user }];
const withShortTexts = (schema, longest = {}, name = "") => {
    if (schema.type === "string" && !schema.enum) return { ...schema, maxLength: longest[name] ?? 140 };
    if (schema.type === "array") return { ...schema, items: withShortTexts(schema.items, longest) };
    if (schema.type !== "object") return schema;
    return { ...schema, properties: Object.fromEntries(Object.entries(schema.properties).map(([key, of]) => [key, withShortTexts(of, longest, key)])) };
};
const bearer = (key) => ({ authorization: `Bearer ${key}` });
const chatFormat = (schema) => ({ type: "json_schema", json_schema: { name: "group_command", strict: true, schema } });

function chatAnswer(data) {
    const choice = data?.choices?.[0];
    if (choice?.message?.refusal) throw new ModelError("refused");
    if (choice?.finish_reason === "length") throw new ModelError("bad_answer");
    return choice?.message?.content;
}

export const MODEL_SERVICES = Object.freeze({
    ollama: Object.freeze({
        needsKey: false,
        defaultModel: "qwen3.5:9b",
        timeoutMs: 60000, // the first question also loads the model
        ask: ({ endpoint, model, schema, ...question }) => ({
            url: `${endpoint}/api/chat`, // only Ollama holds texts to a length
            // No thinking aloud, and the model stays loaded between two questions of a match
            body: { model, messages: messagesOf(question), stream: false, think: false, format: withShortTexts(schema, question.longest), keep_alive: "30m", options: { temperature: 0, num_ctx: 8192, num_predict: 400 } }
        }),
        read: (data) => data?.message?.content,
        list: ({ endpoint }) => ({ url: `${endpoint}/api/tags` }),
        names: (data) => data?.models?.map(({ name }) => name)
    }),
    anthropic: Object.freeze({
        needsKey: true,
        defaultModel: "claude-opus-5-6",
        timeoutMs: 30000,
        headers: (key) => ({ "x-api-key": key, "anthropic-version": "2026-10-21", "anthropic-dangerous-direct-browser-access": "true" }),
        ask: ({ model, schema, system, user }) => ({
            url: "https://api.anthropic.com/v1/messages",
            body: { model, max_tokens: MOST_ANSWER_TOKENS, system, messages: [{ role: "user", content: user }], output_config: { effort: "low", format: { type: "json_schema", schema } } }
        }),
        read(data) {
            if (data?.stop_reason === "refusal") throw new ModelError("refused");
            if (data?.stop_reason !== "end_turn") throw new ModelError("bad_answer", String(data?.stop_reason));
            return data.content?.find(({ type }) => type === "text")?.text;
        },
        list: () => ({ url: "https://api.anthropic.com/v1/models?limit=100" }),
        names: (data) => data?.data?.map(({ id }) => id)
    }),
    openai: Object.freeze({
        needsKey: true,
        defaultModel: "", // the player picks one from the list, which "Test" fills
        timeoutMs: 30000,
        headers: bearer,
        ask: ({ model, schema, ...question }) => ({
            url: "https://api.openai.com/v1/chat/completions",
            body: { model, messages: messagesOf(question), max_completion_tokens: MOST_ANSWER_TOKENS, response_format: chatFormat(schema) }
        }),
        read: chatAnswer,
        list: () => ({ url: "https://api.openai.com/v1/models" }),
        names: (data) => data?.data?.map(({ id }) => id)
    }),
    openrouter: Object.freeze({
        needsKey: true,
        defaultModel: "",
        timeoutMs: 30000,
        headers: bearer,
        ask: ({ model, schema, ...question }) => ({
            url: "https://openrouter.ai/api/v1/chat/completions",
            // Only providers that keep to the form of the answer
            body: { model, messages: messagesOf(question), max_tokens: MOST_ANSWER_TOKENS, response_format: chatFormat(schema), provider: { require_parameters: true } }
        }),
        read: chatAnswer,
        list: () => ({ url: "https://openrouter.ai/api/v1/models?supported_parameters=structured_outputs" }),
        names: (data) => data?.data?.map(({ id }) => id)
    })
});

export const SERVICE_IDS = Object.freeze(Object.keys(MODEL_SERVICES));

/** The address of an Ollama without a slash at its end, or null when it is none. */
export function cleanEndpoint(address) {
    try {
        const url = new URL(String(address).trim());
        if (!/^https?:$/.test(url.protocol) || url.username || url.password) return null;
        return `${url.origin}${url.pathname}`.replace(/\/+$/, "");
    } catch {
        return null;
    }
}

/** The security rules of the page (index.html) let an Ollama answer on this computer, or on another at its usual port. */
export function isReachableEndpoint(endpoint) {
    const url = new URL(endpoint);
    return ["localhost", "127.0.0.1"].includes(url.hostname) ? url.protocol === "http:" : url.protocol === "http:" && url.port === "11434";
}

function reasonOf(status) {
    if (status === 401 || status === 403) return "key";
    if (status === 404) return "no_model";
    if (status === 402 || status === 429) return "limit";
    return status >= 500 ? "busy" : "bad_request";
}

async function call(service, { url, body }, { key, timeoutMs, signal, fetch: send = globalThis.fetch }) {
    const stop = new AbortController();
    const abort = () => stop.abort();
    const timer = setTimeout(abort, timeoutMs);
    signal?.addEventListener("abort", abort, { once: true });
    if (signal?.aborted) abort();
    try {
        const response = await send(url, {
            method: body ? "POST" : "GET",
            headers: { ...(body && { "content-type": "application/json" }), ...(service.needsKey && service.headers(key)) },
            ...(body && { body: JSON.stringify(body) }),
            signal: stop.signal, credentials: "omit", referrerPolicy: "no-referrer"
        });
        // Only the number: the text of an error can hold a part of the key
        if (!response.ok) throw new ModelError(reasonOf(response.status), String(response.status));
        return await response.json();
    } catch (error) {
        if (error instanceof ModelError) throw error;
        if (signal?.aborted) throw new ModelError("stopped");
        if (stop.signal.aborted) throw new ModelError("too_slow");
        throw new ModelError(error instanceof SyntaxError ? "bad_answer" : "no_answer");
    } finally {
        clearTimeout(timer);
        signal?.removeEventListener("abort", abort);
    }
}

function setUp({ service: id, endpoint, model, key }) {
    const service = MODEL_SERVICES[id];
    if (!service) throw new ModelError("off");
    if (service.needsKey && !key) throw new ModelError("key");
    const address = id === "ollama" ? cleanEndpoint(endpoint || DEFAULT_OLLAMA) : null;
    if (id === "ollama" && (!address || !isReachableEndpoint(address))) throw new ModelError("address");
    return { service, endpoint: address, model: model || service.defaultModel };
}

/**
 * Ask the model once. Resolves with the text of its answer, or rejects with a ModelError.
 * @param {{service: string, endpoint?: string, model?: string, key?: string}} choice - from the settings
 * @param {{system: string, user: string, schema: object}} question
 */
export async function askModel(choice, question, { signal, fetch, timeoutMs } = {}) {
    const { service, endpoint, model } = setUp(choice);
    if (!model) throw new ModelError("no_model");
    const data = await call(service, service.ask({ endpoint, model, ...question }), { key: choice.key, timeoutMs: timeoutMs ?? service.timeoutMs, signal, fetch });
    const text = service.read(data);
    if (typeof text !== "string" || !text) throw new ModelError("bad_answer");
    return text;
}

/** The names of the models that this service offers, sorted. */
export async function listModels(choice, { signal, fetch } = {}) {
    const { service, endpoint } = setUp(choice);
    const data = await call(service, service.list({ endpoint }), { key: choice.key, timeoutMs: 10000, signal, fetch });
    return (service.names(data) ?? []).filter((name) => typeof name === "string").sort().slice(0, MOST_MODELS);
}
