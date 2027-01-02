/** The texts about commands for a group (LC06): what it is called, what the group does now, and how it ended. */
import locale from "../../public/locales/en/groupTasks.json";
import { formatTaskCopy } from "./matchTask.js";

export const GROUP_COPY = locale;

export const taskName = (id) => locale.tasks[id]?.name ?? id;

/** What fills the gaps of a text: names for types, words for directions. */
function valuesOf(values, nameOf) {
    const out = { ...values };
    if (out.type !== undefined) out.type = nameOf(out.type);
    for (const key of ["side", "heading", "weakest"]) if (out[key] !== undefined) out[key] = locale.directions[out[key]] ?? locale.directions.unknown;
    return out;
}

/** "Harass their base: on the way to Power Plant" */
export function sayOf(task, nameOf = (type) => type) {
    const say = formatTaskCopy(locale.says[task.say] ?? locale.says.start, valuesOf(task.sayWith, nameOf));
    return formatTaskCopy(locale.busy, { name: taskName(task.task), say });
}

/** "Scout and report: has seen everything there. 3 Main Tank, 1 Turret." */
export function resultOf(report, nameOf = (type) => type) {
    const values = valuesOf(report.with, nameOf);
    const text = formatTaskCopy(locale.ended, { name: taskName(report.task), result: formatTaskCopy(locale.results[report.result] ?? report.result, values) });
    const more = [];
    if (report.result === "probed" && report.with?.weakest !== "unknown") more.push(formatTaskCopy(locale.probedWeakest, values));
    if (report.with?.kinds) {
        const kinds = Object.entries(report.with.kinds).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([type, count]) => `${count} ${nameOf(type)}`);
        if (kinds.length > 0) more.push(kinds.join(", "));
    }
    return `${[text, ...more].join(", ")}.`;
}

export const refusalOf = (reason) => locale.refusals[reason] ?? locale.refusals.nobody_can;
export const troubleOf = (reason) => locale.model[reason] ?? locale.model.no_answer;
