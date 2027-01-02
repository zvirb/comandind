/** Settings for AI models (LL01, LC03): who reads the player's words, its address or key, the model, and a test. */
import { MODEL_SERVICES, SERVICE_IDS, askModel, cleanEndpoint, listModels } from "../ai/commander/modelServices.js";
import { keepKey, keyOf } from "../ai/commander/modelKeys.js";
import { ANSWER_SCHEMA, SYSTEM_TEXT } from "../ai/commander/answer.js";
import { button, dropdown, el } from "./kit/controls.js";
import { GROUP_COPY, troubleOf } from "./groupTaskWords.js";
import { formatTaskCopy } from "./matchTask.js";
import { MODEL_LIMITS } from "./settingsStore.js";

const COPY = GROUP_COPY.settings;
const TEST_QUESTION = { system: SYSTEM_TEXT, user: "Report:\nMap: 64 by 64 tiles.\n\nThe player's words: \"patrol my base\"", schema: ANSWER_SCHEMA };

/** The list goes beside the field: a player may also type a name that is not in it. */
function modelField(advisor, names, change) {
    const list = el("datalist", { id: "model-names" }, ...names.map((name) => el("option", { value: name })));
    const field = el("input", { type: "text", class: "settings-input", id: "model-name", list: "model-names", value: advisor.model, placeholder: MODEL_SERVICES[advisor.service].defaultModel, "aria-label": COPY.model, autocomplete: "off", spellcheck: "false" });
    field.addEventListener("change", () => change({ model: field.value.trim() }));
    return [field, list];
}

/**
 * @param {object} options
 * @param {object} options.advisor - that part of the settings
 * @param {(changes: object) => void} options.change - keeps changes
 * @param {() => void} options.redraw
 * @param {string[]} [options.names] - models that the last test found
 * @param {(names: string[]) => void} [options.found]
 */
export function modelSettingsNodes({ advisor, change, redraw, names = [], found = () => {}, storage, ask = askModel, list = listModels }) {
    const { service } = advisor;
    const result = el("p", { class: "settings-note", role: "status", id: "model-test-result" });
    const rows = [
        el("span", {}, COPY.service),
        dropdown({
            label: COPY.service, options: ["off", ...SERVICE_IDS].map((id) => ({ id, label: COPY.services[id] })), selected: service,
            onSelect: (id) => {
                change({ service: id, model: "" });
                found([]);
                redraw();
            }
        })
    ];
    const about = el("p", { class: "settings-note" }, COPY.about[service]);
    if (service === "off") return [el("div", { class: "settings-fields" }, ...rows), about];

    if (service === "ollama") {
        const address = el("input", { type: "text", class: "settings-input", value: advisor.endpoint, "aria-label": COPY.address, autocomplete: "off", spellcheck: "false" });
        address.addEventListener("change", () => {
            const clean = cleanEndpoint(address.value);
            if (clean) change({ endpoint: clean });
            result.textContent = clean ? "" : troubleOf("address");
        });
        rows.push(el("span", {}, COPY.address), address);
    } else {
        const key = el("input", { type: "password", class: "settings-input", id: "model-key", placeholder: keyOf(service, storage) ? COPY.keyKept : "", "aria-label": COPY.key, autocomplete: "off" });
        key.addEventListener("change", () => {
            if (!key.value.trim()) return;
            keepKey(service, key.value, storage);
            key.value = "";
            redraw();
        });
        const forget = keyOf(service, storage) ? button({ label: COPY.forgetKey, onClick: () => {
            keepKey(service, "", storage);
            redraw();
        } }) : null;
        rows.push(el("span", {}, COPY.key), el("div", {}, key, forget, el("p", { class: "settings-note" }, COPY.keyHint)));
    }
    const test = button({
        label: COPY.test, kind: "primary",
        onClick: async () => {
            test.disabled = true;
            result.textContent = COPY.testing;
            const choice = { ...advisor, model: advisor.model || MODEL_SERVICES[service].defaultModel, key: keyOf(service, storage) };
            try {
                const offered = await list(choice);
                found(offered);
                result.parentElement?.querySelector("#model-names")?.replaceChildren(...offered.map((name) => el("option", { value: name })));
                if (!choice.model) result.textContent = COPY.chooseModel;
                else {
                    const from = performance.now();
                    await ask(choice, TEST_QUESTION);
                    result.textContent = formatTaskCopy(COPY.works, { model: choice.model, seconds: ((performance.now() - from) / 1000).toFixed(1) });
                }
            } catch (error) {
                const help = service === "ollama" && error.reason === "no_answer" ? ` ${formatTaskCopy(COPY.ollamaHelp, { origin: globalThis.location?.origin ?? "" })}` : "";
                result.textContent = troubleOf(error.reason) + help;
            }
            test.disabled = false;
        }
    });
    test.id = "model-test";
    rows.push(
        el("span", {}, COPY.model), el("div", {}, ...modelField(advisor, names, change)),
        el("span", {}, COPY.limit),
        dropdown({ label: COPY.limit, options: MODEL_LIMITS.map((count) => ({ id: String(count), label: String(count) })), selected: String(advisor.limit), onSelect: (id) => change({ limit: Number(id) }) }),
        el("span", {}), el("div", {}, test)
    );
    return [about, el("div", { class: "settings-fields" }, ...rows), result];
}
