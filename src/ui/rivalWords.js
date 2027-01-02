/** Texts about opponents that learn or that an AI model leads (LC10, LL06), and what the setup says about them. */
import RIVAL_COPY from "../../public/locales/en/rivals.json";
import { traitsOf } from "../ai/rivals/habits.js";
import { formatTaskCopy } from "./matchTask.js";

export { RIVAL_COPY };

const joined = (words) => (words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`);

export const traitWords = (habits) => joined(traitsOf(habits).map((trait) => RIVAL_COPY.traits[trait]));

/** One line for the setup about what the opponents know. */
export function knownLine(habits) {
    const { setup } = RIVAL_COPY;
    if (!habits || habits.matches < 2) return setup.nothingYet;
    const traits = traitWords(habits);
    return traits ? `${formatTaskCopy(setup.knows, { count: habits.matches, traits })} ${setup.easy}` : formatTaskCopy(setup.nothingSpecial, { count: habits.matches });
}
