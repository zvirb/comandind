export const DEFAULT_SERVER_URL = "ws://localhost:2567";

export const LOBBY_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const LOBBY_CODE_LENGTH = 6;

export const NET_MSG = Object.freeze({
    LOBBY_STATE: "lobby:state",
    LOBBY_UPDATE_PLAYER: "lobby:update_player",
    LOBBY_UPDATE_SETTINGS: "lobby:update_settings",
    LOBBY_CHAT: "lobby:chat",
    LOBBY_START: "lobby:start",
    LOBBY_MATCH_STARTED: "lobby:match_started",
    LOBBY_ERROR: "lobby:error",
    MATCH_STATE: "match:state",
    LOCKSTEP_TURN: "lockstep:turn",
    LOCKSTEP_STEP: "lockstep:step",
    LOCKSTEP_DESYNC: "lockstep:desync",
    MATCH_CHAT: "match:chat",
    MATCH_PAUSE: "match:pause",
    MATCH_RESIGN: "match:resign",
    MATCH_SYNC_REQUEST: "match:sync_request",
    MATCH_PLAYER_LEFT: "match:player_left",
    MATCH_ENDED: "match:ended"
});

export function normalizeLobbyCode(code) {
    if (typeof code !== "string") return "";
    return code.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function isValidLobbyCode(code) {
    const normalized = normalizeLobbyCode(code);
    if (normalized.length !== LOBBY_CODE_LENGTH) return false;
    for (let i = 0; i < normalized.length; i += 1) {
        if (!LOBBY_CODE_ALPHABET.includes(normalized[i])) return false;
    }
    return true;
}

export function formatLobbyCode(code) {
    const normalized = normalizeLobbyCode(code);
    if (normalized.length !== LOBBY_CODE_LENGTH) return normalized;
    return `${normalized.slice(0, 3)}-${normalized.slice(3)}`;
}
