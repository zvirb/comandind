/**
 * Teams on the card of the selected units (U49, docs/gameplay/teams-and-parade.md): make one, and for the units of one
 * team its name, number, shape and who is in it. Every button only asks for a command.
 */
import { UnitComponent } from "../ecs/Component.js";
import { sideOf } from "../ecs/combat/targeting.js";
import { TEAM_NAME_LENGTH, canJoinTeam, cleanTeamName, membersOf, teamMates, teamOfUnit } from "../ecs/teams/teams.js";
import { button, el } from "./kit/controls.js";
import { openDialog } from "./kit/dialog.js";

export const SHAPE_WORDS = Object.freeze({
    auto: { label: "Auto", text: "A loose group, or a column over a long way." },
    box: { label: "Box", text: "Rows behind each other." },
    line: { label: "Line", text: "Side by side." },
    wedge: { label: "Wedge", text: "One in front, the others behind it to both sides." },
    column: { label: "Column", text: "One behind the other." },
    echelon: { label: "Echelon", text: "A slanting line." }
});

/** What the card has to say about teams, as plain data, or null when nothing can be done. */
export function describeTeam(units, { world, match }) {
    if (!match || units.length === 0) return null;
    const team = teamOfUnit(match, units[0]);
    const isOne = team && units.every((unit) => unit.getComponent(UnitComponent)?.teamId === team.id);
    if (isOne) {
        const members = membersOf(world, team.id);
        const places = Object.values(team.kinds).reduce((sum, count) => sum + count, 0);
        return {
            kind: "team", id: team.id, name: team.name, number: team.number, shape: team.shape ?? "auto", fillUp: team.fillUp,
            members: members.length, places: Math.max(places, members.length), picked: units.length,
            aboard: members.filter(({ active }) => !active).length
        };
    }
    const canMake = teamMates(units).length > 0;
    const canJoin = (match.teams?.list ?? []).some(({ side }) => side === sideOf(units[0])) && units.some(canJoinTeam);
    return canMake || canJoin ? { kind: "loose", canMake, canJoin } : null;
}

/**
 * @param {object} info - of describeTeam
 * @param {object} actions
 * @param {(payload: object) => void} actions.order - gives a command about the team, or about the units
 * @param {() => void} actions.make
 * @param {() => void} actions.join
 * @param {boolean} [actions.joining]
 * @param {KeyMap} actions.keyMap
 */
export function teamNodes(info, { order, make, join, joining = false, keyMap }) {
    const control = (id, title, options) => Object.assign(button(options), { id, title });
    if (info.kind === "loose") {
        const nodes = [];
        if (info.canMake) nodes.push(control("team-make", keyMap.hint("They belong together until you split them up", "makeTeam"), { label: "Make team", onClick: make }));
        if (info.canJoin) nodes.push(control("team-join", "Then choose a member of the team", { label: "Join team", pressed: joining, onClick: join }));
        return [el("div", { class: "base-panel__row", id: "unit-team", role: "group", "aria-label": "Team" }, ...nodes)];
    }
    const { id, name, number, shape, fillUp, members, places, picked, aboard } = info;
    const notes = [`${members} of ${places}`];
    if (picked < members - aboard) notes.push(`${picked} picked`);
    if (aboard > 0) notes.push(`${aboard} on board`);
    const shapes = Object.entries(SHAPE_WORDS).map(([key, { label, text }]) => {
        const node = control(`team-shape-${key}`, text, { label, pressed: shape === key, onClick: () => order({ action: "shape", teamId: id, shape: key === "auto" ? null : key }) });
        node.dataset.teamShape = key;
        return node;
    });
    return [
        el("div", { class: "unit-card__team", id: "unit-team" },
            el("strong", { id: "team-name" }, number ? `${number} · ${name}` : name),
            control("team-rename", "Give the team another name", { label: "Rename", onClick: () => askForName(name, (next) => order({ action: "name", teamId: id, name: next })) })),
        el("p", { class: "unit-card__team-note", id: "team-members", role: "status" }, notes.join(", ")),
        el("div", { class: "unit-card__team-row", role: "group", "aria-label": "Team" },
            control("team-fill", "New units of the kinds that were lost drive to the team by themselves, if they know a safe way", { label: "Fill up", pressed: fillUp, onClick: () => order({ action: "fill", teamId: id, enabled: !fillUp }) }),
            control("team-leave", "The picked units leave the team", { label: picked === 1 ? "Leave team" : `${picked} leave`, onClick: () => order({ action: "leave" }) }),
            control("team-split", keyMap.hint("The team is no more, its units stay", "splitTeam"), { label: "Split up", onClick: () => order({ action: "split", teamId: id }) })),
        el("div", { class: "unit-card__team-row", id: "team-shapes", role: "group", "aria-label": "Shape in which the team moves" }, ...shapes)
    ];
}

/** A window of its own, since the card is built anew with every shot that hits. */
export function askForName(name, use, doc = document) {
    const input = el("input", { type: "text", id: "team-name-input", class: "ui-input", maxlength: TEAM_NAME_LENGTH, value: name, "aria-label": "Name of the team", autocomplete: "off" });
    const save = () => {
        const next = cleanTeamName(input.value);
        dialog.close("save");
        if (next && next !== name) use(next);
    };
    const dialog = openDialog({
        id: "team-name-dialog", title: "Name of the team", body: input, initialFocusSelector: "#team-name-input", doc,
        actions: [{ label: "Cancel", onClick: () => dialog.close("cancel") }, { id: "team-name-save", label: "Save", kind: "primary", onClick: save }]
    });
    input.select?.();
    input.addEventListener("keydown", (event) => {
        if (event.key === "Enter") save();
    });
    return dialog;
}
