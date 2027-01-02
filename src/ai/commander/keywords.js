/**
 * Commands from plain English words without any model (LC05, LL05): for phones, for a model that does not answer,
 * and for those who don't want one. It looks for known words, so it understands orders, not conversation.
 */

import { MOST_MINUTES } from "../../ecs/orders/groupTasks/taskList.js";
import { withPointed } from "./answer.js";

const HURT = "(?:harr?ass?|raid|annoy|disrupt|attack|hit|hurt|kill|destroy|hunt|bother|keep busy|pick off|disturb|burn)";
const INCOME = "(?:harvest\\w*|miners?|mines?|mining|resources?|resource collection|econom\\w*|income|collect\\w*|metal trucks?|ore|trucks? busy)";
const THEIRS = "(?:their|his|her|enem(?:y|ies)|the other side)";

const MINE = "(?:my|our|own)";
const FEW = (count) => `(?:[^\\s,.]+ ){0,${count}}`;
const KIND = "(?:artillery|guns?|tanks?|armou?r|soldiers?|infantry|men|aircraft|planes?|helicopters?|ships?|boats?)";
const WAY = "(?:way|road|path|route)";
const LEAVING = "(?:retreat\\w*|withdraw\\w*|escap\\w*|pull(?:s|ing)? (?:back|out)|get away|leave)";

/** The first line that fits wins, so what is more special comes first. */
const WORDS = [
    ["none", "^(?:stop|cancel|never mind|stand down|give (?:them|it) back)(?: (?:it|that|them|now|please))*[.!]*$"],
    ["air_cover", `air cover|anti ?-?air|air defen[cs]e|air raids?|shoot down|watch the sky|(?:against|from|away from) ${FEW(2)}(?:planes?|aircraft|helicopters?|air)\\b|(?:planes|aircraft|helicopters) away`],
    ["cover_retreat", `(?:cover|screen|shield|protect) ${FEW(4)}${LEAVING}|rear ?guard|(?:while|let|as) ${FEW(2)}(?:others?|army|units|they) ${FEW(1)}${LEAVING}|leave last`],
    ["fall_back", `fall(?:ing)? back|(?:^|then |fighting )(?:retreat|withdraw)|withdrawal|pull (?:back|out)|come home|go home|run away|get out of (?:here|there)|(?:get|leapfrog) back to`],
    ["ambush", "ambush|lie in wait|trap\\b|hide (?:near |beside |and|then|until)|surpris|wait silently"],
    ["feint", `feint|distract|decoy|diversion|lure|bait|pretend|fake|make them think|draw ${FEW(4)}(?:away|out)`],
    ["hit_and_run", `hit ?-?and ?-?run|(?:strike|hit|sting|jab|shoot|attack)\\b.{0,30}\\b(?:and|,) ?(?:then )?(?:leave|go|run|get out|back off|drive off|retreat|come back)|in and out|quick strikes?`],
    ["capture", `engineers?\\b.{0,12}\\binto|with ${FEW(1)}engineers|captur\\w* (?!the (?:ground|hill|area))|take over|seize (?!${FEW(2)}(?:ground|hill|area))|steal|make \\S+ ours|occupy the (?:building|factory|refinery)`],
    ["clear_way", `(?:clear|open|sweep|secure|clean)\\w* ${FEW(4)}(?:${WAY}|mines?)|make ${FEW(1)}${WAY} ${FEW(2)}safe|(?:along|beside) the ${WAY}|sweep`],
    ["guard_harvest", `(?:protect|guard|defend|watch|look after|cover|secure|keep|stand by|make sure)\\W+(?:\\w+\\W+){0,3}${MINE} (?:\\w+ ){0,2}${INCOME}|(?:protect|guard|defend|secure) ${INCOME}|(?:raid|attack\\w*|hurt\\w*) ${MINE} ${INCOME}|${MINE} (?:\\w+ )?trucks can work`],
    ["escort", "escort|go with|travel (?:with|alongside)|stay with|accompany|bodyguard|while it drives|follow my"],
    ["cut_supply", `(?:cut|break|sever|destroy|attack|hit|sabotage|blow up|take out|stop|isolate)\\W+(?:\\w+\\W+){0,4}(?:suppl\\w*|power ?lines?|pylons?|substations?|power|rails?|railways?|pipe\\w*|cables?|logistics)`],
    ["rescue", `rescue|save|help (?:out|them|us|the|my|our|who)|relieve|reinforce|in trouble|under (?:fire|attack)`],
    ["hunt", `(?:hunt|look(?:ing)? for|search(?: for)?|find and (?:kill|destroy)|search and destroy|seek out|track down|only go for)\\W+(?:\\w+\\W+){0,4}${KIND}|${KIND}\\b.{0,20}\\b(?:look for them|ignore (?:the rest|all|every))|every (?:plane|tank|ship|soldier)`],
    ["harass_harvest", `${HURT}\\W+(?:\\w+\\W+){0,4}${INCOME}|starve|go after ${FEW(1)}${INCOME}|${THEIRS} (?:\\w+ ){0,2}(?:econom\\w*|income|harvest\\w*|resource\\w*|trucks)`],
    ["probe", `probe|(?:test|try) ${FEW(2)}(?:defen[cs]\\w*|lines)|weak(?:est)? (?:spot|point|side)|feel out|how strong|(?:base|it) is open|break into|find a gap`],
    ["harass_base", `harr?ass?|raid|annoy|pester|bother|nibble|poke|small attacks|keep ${FEW(3)}busy|no rest`],
    ["flank", "flank|from (?:behind|the (?:side|rear|back))|in the back|round the back|(?:go|circle) (?:a)?round"],
    ["siege", "siege|besiege|bombard|shell|pound|(?:from|with|at) (?:\\w+ ){0,2}(?:afar|far away|a distance|(?:long|maximum) range|artillery)"],
    ["shadow", "shadow|follow|tail\\b|stalk|trail|keep an eye on (?!my|our)|track|(?:edge|out) of sight|where (?:\\w+ ){0,2}army"],
    ["block_way", "block|(?:close|seal|shut)(?: off)? the|plug|barricade|so nothing passes|let (?:anyone|nobody|no one|them) through"],
    ["scout", "scout|explor|recon\\w*|look around|have a look|find (?:out|the enemy|their)|where is|uncover|see what|tell me what"],
    ["patrol_base", `patrol|(?:guard|protect|defend|watch|secure|circle|eye on|round(?:s of)?|into)\\W+(?:\\w+\\W+){0,2}(?:(?:${MINE}|the) (?:\\w+ )?(?:base|buildings)|home)|defend (?:us|me|home)`],
    ["take_ground", "(?:take|conquer|secure|win|grab|seize|capture|occupy)\\W+(?:\\w+\\W+){0,3}(?:ground|hill|place|area|position|it|this|that|bridge|village|town|point|field|crossroads)|dig in|assault .*(?:occupy|hold|stay)|(?:push|drive) them (?:off|out)"],
    ["hold_place", "hold|defend|guard|protect|stand|stay (?:here|there|at)|keep (?:this|that|the) (?:place|position|area|village)|don'?t give up"],
    ["harass_base", "attack|destroy|kill|fight|assault|storm"]
].map(([task, pattern]) => [task, new RegExp(pattern, "i")]);

const KINDS = [["artillery", /artillery|\bguns?\b|howitzer|mortar|rocket/i], ["infantry", /soldier|infantry|\bmen\b|troops/i], ["air", /aircraft|plane|helicopter|\bair\b/i], ["ship", /ship|boat|navy/i], ["truck", /truck|harvest|supply/i], ["tank", /tank|armou?r|vehicle/i]];
const CAREFUL = /careful|don'?t (?:lose|risk|die)|no losses|without (?:losing|losses)|safely|gently|few losses/i;
const ALL_IN = /all[- ]in|at (?:all|any) costs?|whatever it (?:takes|costs)|no retreat|to the (?:last|death)|everything you (?:have|'ve got)|losses don'?t matter/i;
const ONCE = /\bonce\b|one (?:time|go)|single|then (?:come|return|go) (?:back|home)/i;
const MINUTES = /(\d+)\s*(?:min|minutes?)\b/i;

const TILE = /\b(\d{1,3}) ?, ?(\d{1,3})\b/;

/** "At 30,20", or "in the north-east" as a place: the middle of that ninth of the map. */
function placeIn(words, { width, height }, tileSize) {
    const [, x, y] = (words.match(TILE) ?? []).map(Number);
    if (x < width && y < height) return { x: (x + 0.5) * tileSize, y: (y + 0.5) * tileSize };
    const [north, south, west, east] = ["north", "south", "west", "east"].map((way) => new RegExp(way, "i").test(words));
    const middle = /\b(?:middle|centre|center)\b/i.test(words);
    if (north === south && west === east && !middle) return null;
    const part = (low, high, size) => (Math.floor(size * (low === high ? 0.5 : low ? 1 / 6 : 5 / 6)) + 0.5) * tileSize;
    return { x: part(west, east, width), y: part(north, south, height) };
}

/**
 * @param {string} words
 * @param {{size: {width: number, height: number}, tileSize: number}} map
 * @returns {{order: object|null, problem: string|null}} as from `readAnswer`
 */
export function commandFromWords(words, { size, tileSize }, { pointed = null } = {}) {
    const found = WORDS.find(([, pattern]) => pattern.test(words));
    if (!found) return { order: null, problem: "unclear" };
    const [task] = found;
    if (task === "none") return { order: { task }, problem: null };
    const minutes = Number(words.match(MINUTES)?.[1] ?? 0);
    const order = {
        task, by: "player",
        bold: CAREFUL.test(words) ? "careful" : ALL_IN.test(words) ? "all_in" : "normal",
        until: minutes > 0 ? Math.min(MOST_MINUTES, minutes) : ONCE.test(words) ? "once" : "told"
    };
    if (task === "hunt") order.kind = KINDS.find(([, pattern]) => pattern.test(words))?.[0];
    if (order.kind === undefined) delete order.kind;
    const takesPlace = !["patrol_base", "guard_harvest", "rescue", "cover_retreat", "escort", "shadow", "capture", "hunt", "fall_back"].includes(task);
    const place = takesPlace && !pointed ? placeIn(words, size, tileSize) : null;
    return withPointed({ ...order, ...place }, pointed);
}
