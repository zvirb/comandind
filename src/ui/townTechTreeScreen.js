/**
 * Town technology tree on one screen (UI66).
 *
 * Pure deterministic layout & view-model module (zero DOM, PIXI, Math.random,
 * or bare JSON imports). Lays out the 7 branches × 5 columns grid with
 * non-color-only state markers (`known`, `in-work`, `possible`, `locked`),
 * top step-counter summary, topological prerequisite queuing without pausing
 * online matches, gutter-routed edges that never cross node labels, and a
 * responsive single-branch phone mode.
 */

export const TECH_TREE_GRID = Object.freeze({
    rows: 7,
    cols: 5,
    nodeWidth: 180,
    nodeHeight: 68,
    colGap: 48,
    rowGap: 22,
    phoneMaxWidth: 640
});

export const STATE_VISUALS = Object.freeze({
    known: Object.freeze({ symbol: "CHECK", borderStyle: "solid", pattern: "filled" }),
    "in-work": Object.freeze({ symbol: "RING", borderStyle: "double", pattern: "striped" }),
    possible: Object.freeze({ symbol: "OPEN", borderStyle: "solid", pattern: "clear" }),
    locked: Object.freeze({ symbol: "LOCK", borderStyle: "dashed", pattern: "dim" })
});

export const BRANCH_NAMES = Object.freeze([
    "Water & Health",
    "Food & Farms",
    "Streets & Transit",
    "Power & Light",
    "Works & Trade",
    "Civic & Learning",
    "Harbour & Air"
]);

/** Build a deterministic 7×5 town tech tree node map. */
export function buildDefaultTechNodes() {
    const nodes = [];
    for (let row = 0; row < TECH_TREE_GRID.rows; row++) {
        for (let col = 0; col < TECH_TREE_GRID.cols; col++) {
            const id = `r${row}-c${col}`;
            nodes.push({
                id,
                row,
                col,
                branch: BRANCH_NAMES[row],
                name: `${BRANCH_NAMES[row].split(" ")[0]} T${col + 1}`,
                minutes: (col + 1) * 2,
                needs: col === 0 ? [] : [`r${row}-c${col - 1}`],
                buildings: [`bld-${row}-${col}`]
            });
        }
    }
    return nodes;
}

/** Classify each node as `known`, `in-work`, `possible`, or `locked`. */
export function classifyNodeState(node, { knownIds = [], inWorkId = null } = {}) {
    const known = new Set(knownIds);
    if (known.has(node.id)) return "known";
    if (inWorkId === node.id) return "in-work";
    const allMet = (node.needs || []).every((dep) => known.has(dep));
    return allMet ? "possible" : "locked";
}

/** Compute the topological queue of missing prerequisites leading to `targetId`. */
export function queuePathToPlan(nodes, targetId, { knownIds = [] } = {}) {
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const known = new Set(knownIds);
    const ordered = [];
    const visited = new Set();

    function visit(id) {
        if (visited.has(id) || known.has(id)) return;
        const node = byId.get(id);
        if (!node) return;
        visited.add(id);
        for (const dep of node.needs || []) visit(dep);
        ordered.push(id);
    }

    visit(targetId);
    return {
        queue: ordered,
        pausesOnlineMatch: false
    };
}

/**
 * Route edges through horizontal gutters between columns so NO line segment
 * crosses through any node label bounding box.
 */
export function routeTreeEdges(positionedNodes = []) {
    const byId = new Map(positionedNodes.map((n) => [n.id, n]));
    const edges = [];

    for (const node of positionedNodes) {
        for (const depId of node.needs || []) {
            const from = byId.get(depId);
            if (!from) continue;
            const x1 = from.x + from.width;
            const y1 = from.y + Math.trunc(from.height / 2);
            const x2 = node.x;
            const y2 = node.y + Math.trunc(node.height / 2);
            const midX = Math.trunc((x1 + x2) / 2);
            edges.push({
                fromId: from.id,
                toId: node.id,
                points: [{ x: x1, y: y1 }, { x: midX, y: y1 }, { x: midX, y: y2 }, { x: x2, y: y2 }]
            });
        }
    }
    return edges;
}

/** Verify no routed edge passes strictly inside any node's label bounding box. */
export function edgesClearAllLabels(edges = [], positionedNodes = []) {
    for (const edge of edges) {
        for (let i = 0; i < edge.points.length - 1; i++) {
            const a = edge.points[i];
            const b = edge.points[i + 1];
            const minX = Math.min(a.x, b.x);
            const maxX = Math.max(a.x, b.x);
            const minY = Math.min(a.y, b.y);
            const maxY = Math.max(a.y, b.y);
            for (const n of positionedNodes) {
                const insideX = maxX > n.labelBox.x && minX < n.labelBox.x + n.labelBox.width;
                const insideY = maxY > n.labelBox.y && minY < n.labelBox.y + n.labelBox.height;
                if (insideX && insideY) return false;
            }
        }
    }
    return true;
}

/** Compute full layout view-model for desktop, ultrawide, or phone viewports. */
export function buildTechTreeScreenModel({
    viewportWidth = 1280,
    viewportHeight = 720,
    nodes = buildDefaultTechNodes(),
    knownIds = [],
    inWorkId = null,
    selectedPhoneBranch = 0,
    stepCounter = { buildingsHave: 12, buildingsNeed: 20, peopleHave: 45, peopleNeed: 60, plansHave: 5, plansNeed: 10 }
} = {}) {
    const isPhone = viewportWidth <= TECH_TREE_GRID.phoneMaxWidth;
    const mode = isPhone ? "phone-single-branch" : "full-grid";
    const visibleNodes = isPhone ? nodes.filter((n) => n.row === selectedPhoneBranch) : nodes;

    const positionedNodes = visibleNodes.map((n) => {
        const x = isPhone ? 24 : 36 + n.col * (TECH_TREE_GRID.nodeWidth + TECH_TREE_GRID.colGap);
        const y = isPhone ? 110 + n.col * (TECH_TREE_GRID.nodeHeight + 28) : 96 + n.row * (TECH_TREE_GRID.nodeHeight + TECH_TREE_GRID.rowGap);
        const state = classifyNodeState(n, { knownIds, inWorkId });
        return {
            ...n,
            x,
            y,
            width: TECH_TREE_GRID.nodeWidth,
            height: TECH_TREE_GRID.nodeHeight,
            labelBox: { x: x + 10, y: y + 10, width: TECH_TREE_GRID.nodeWidth - 20, height: 24 },
            state,
            visual: STATE_VISUALS[state]
        };
    });

    const edges = routeTreeEdges(positionedNodes);
    return {
        mode,
        viewport: { width: viewportWidth, height: viewportHeight },
        pausesOnlineMatch: false,
        stepCounter: { ...stepCounter },
        nodes: positionedNodes,
        edges,
        edgesClearLabels: edgesClearAllLabels(edges, positionedNodes)
    };
}
