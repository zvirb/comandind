import {
    ALL_CLEAR_SEC,
    CHEER_FEAR_RELIEF,
    CHEER_PRIDE_BOOST,
    CHEER_TRUST_BOOST,
    FULL_RETURN_SEC,
    findCoveringCorner,
    initTownReaction,
    isCoveredFromShooter,
    restoreTownReaction,
    serializeTownReaction,
    stepTownReactions
} from "../townReactions.js";
import { initTownResidents } from "../townspeople.js";
import { restoreNeutralTowns, serializeNeutralTowns } from "../neutralTowns.js";

function makeTownFixture(id = "town-1") {
    const town = {
        id,
        x: 20,
        y: 20,
        radius: 8,
        food: 100,
        lit: true,
        trust: { factionA: 60, factionB: 25, factionC: 50 },
        stationPad: { x: 18, y: 20 },
        substationPad: { x: 22, y: 20 },
        buildingIds: [],
        layout: {
            buildings: [
                { x: 18, y: 18, w: 3, h: 3, category: "homes" },
                { x: 23, y: 18, w: 3, h: 3, category: "civic" },
                { x: 18, y: 23, w: 3, h: 3, category: "shops" }
            ]
        }
    };
    initTownResidents(town, { seed: 42 });
    // Guarantee an adult with a chore and a child paired to it
    town.residents.people[0].x = 19.5;
    town.residents.people[0].y = 17.2;
    town.residents.people[0].role = "home";
    town.residents.people[0].chore = "mow-lawn";
    town.residents.people[1].x = 19.8;
    town.residents.people[1].y = 17.2;
    town.residents.people[1].role = "school";
    town.residents.people[1].isChild = true;
    town.residents.people[1].parentId = town.residents.people[0].id;
    town.residents.people[2].x = 24.5;
    town.residents.people[2].y = 17.5;
    town.residents.people[2].role = "work";
    town.residents.people[2].chore = "paint-fence";
    town.residents.people[5].x = 21.6;
    town.residents.people[5].y = 20.5;
    town.residents.people[5].role = "shop";
    town.residents.people[5].chore = "sweep";
    initTownReaction(town);
    return town;
}

describe("TW03 town war and hazard reactions", () => {
    test("cover geometry blocks shooter LOS, adults drop chores, parents take children, peeking cycles, shutters close", () => {
        const town = makeTownFixture();
        const shooter = { x: 19.5, y: 10 };
        const buildings = town.layout.buildings;

        // Spot behind building (18..21, 18..21) is covered; spot in front is exposed
        expect(isCoveredFromShooter({ x: 19.5, y: 22.0 }, shooter, buildings)).toBe(true);
        expect(isCoveredFromShooter({ x: 19.5, y: 16.0 }, shooter, buildings)).toBe(false);

        const corner = findCoveringCorner({ x: 19.5, y: 17.2 }, shooter, buildings);
        expect(corner.covered).toBe(true);

        const match = { neutralTowns: [town] };
        // Step through danger so everyone arrives at shelter
        for (let t = 0; t < 10; t++) {
            stepTownReactions(match, 0.5, {
                dangerEvents: [{ townId: town.id, raidId: "raid-1", shooterX: shooter.x, shooterY: shooter.y, attackerSide: "factionB" }]
            });
        }

        const rs = town.reactionState;
        expect(rs.mode).toBe("danger");
        expect(rs.shuttersClosed).toBe(true);
        expect(rs.windowsDark).toBe(true);
        expect(town.residents.people[0].droppedItem).toBe(true);
        expect(town.residents.people[0].chore).toBeNull();

        // Child followed parent to the same shelter target
        const parentRec = rs.people[town.residents.people[0].id];
        const childRec = rs.people[town.residents.people[1].id];
        expect(childRec.targetX).toBe(parentRec.targetX);
        expect(childRec.targetY).toBe(parentRec.targetY);
        expect(childRec.covered).toBe(true);

        // At least one corner-sheltered resident peeks and pulls back across time
        const states = new Set();
        for (let t = 0; t < 10; t++) {
            stepTownReactions(match, 0.5, {
                dangerEvents: [{ townId: town.id, raidId: "raid-1", shooterX: shooter.x, shooterY: shooter.y, attackerSide: "factionB" }]
            });
            for (const p of town.residents.people) states.add(p.state);
        }
        expect(states.has("peeking")).toBe(true);
        expect(states.has("hiding")).toBe(true);
    });

    test("passing tanks make trusting towns stare with children running along, distrusting towns turn away and close shutters", () => {
        const town = makeTownFixture();
        const match = { neutralTowns: [town] };

        // Neutral/trusting side (trust 60 >= 40)
        stepTownReactions(match, 0.5, {
            passingUnits: [{ side: "factionA", x: 20, y: 21, firing: false }]
        });
        expect(town.reactionState.shuttersClosed).toBe(false);
        expect(town.residents.people[0].state).toBe("staring");
        expect(town.residents.people[1].state).toBe("running-along");

        // Distrusting side (trust 25 < 40)
        stepTownReactions(match, 0.5, {
            passingUnits: [{ side: "factionB", x: 20, y: 21, firing: false }]
        });
        expect(town.reactionState.shuttersClosed).toBe(true);
        expect(town.residents.people[0].state).toBe("turning-away");
        expect(town.residents.people[1].state).toBe("turning-away");
    });

    test("all-clear emerges cautiously at 20s, cheers rescuer once per raid with pride and trust boost, never cheers attacker", () => {
        const town = makeTownFixture();
        const match = { neutralTowns: [town] };
        const initialTrustA = town.trust.factionA;
        const initialTrustB = town.trust.factionB;
        const soldierA = { id: 101, side: "factionA", x: 21, y: 20, emotion: { pride: 200, fear: 300 } };
        const soldierB = { id: 202, side: "factionB", x: 21, y: 20, emotion: { pride: 200, fear: 300 } };

        // Raid by factionB
        stepTownReactions(match, 1, {
            dangerEvents: [{ townId: town.id, raidId: "raid-alpha", shooterX: 10, y: 20, shooterY: 20, attackerSide: "factionB" }]
        });

        // Wait 19s with only attacker nearby — still hiding
        stepTownReactions(match, ALL_CLEAR_SEC - 1, { defenders: [soldierB] });
        expect(town.reactionState.mode).toBe("danger");

        // Cross 20s with only attacker nearby — cautious peek, NO cheering for attacker
        stepTownReactions(match, 2, { defenders: [soldierB] });
        expect(town.reactionState.mode).toBe("cautious");
        expect(town.residents.people[0].state).toBe("cautious-peek");
        expect(town.trust.factionB).toBe(initialTrustB);
        expect(soldierB.emotion.pride).toBe(200);

        // Now rescuer factionA arrives — cheers ONCE, boosts pride/steadiness & trust
        stepTownReactions(match, 1, { defenders: [soldierA], simTimeMs: 50000 });
        expect(town.reactionState.mode).toBe("cheering");
        expect(town.reactionState.flagSide).toBe("factionA");
        expect(town.reactionState.bellsRinging).toBe(true);
        expect(town.reactionState.breadBrought).toBe(true);
        expect(town.trust.factionA).toBe(initialTrustA + CHEER_TRUST_BOOST);
        expect(soldierA.emotion.pride).toBe(200 + CHEER_PRIDE_BOOST);
        expect(soldierA.emotion.fear).toBe(300 - CHEER_FEAR_RELIEF);
        expect(soldierA.emotion.cheeredUntilMs).toBe(50000 + 180000);

        // End cheer timer and ensure the SAME raid does not cheer a second time
        stepTownReactions(match, FULL_RETURN_SEC + 10, { defenders: [soldierA], simTimeMs: 90000 });
        expect(town.reactionState.mode).toBe("normal");
        expect(town.trust.factionA).toBe(initialTrustA + CHEER_TRUST_BOOST);
        expect(soldierA.emotion.pride).toBe(200 + CHEER_PRIDE_BOOST);

        // A town previously shelled by factionC never cheers factionC even on a later raid
        stepTownReactions(match, 1, {
            dangerEvents: [{ townId: town.id, raidId: "raid-beta", shooterX: 12, shooterY: 12, attackerSide: "factionC" }]
        });
        const soldierC = { id: 303, side: "factionC", x: 20, y: 20, emotion: { pride: 200, fear: 100 } };
        stepTownReactions(match, ALL_CLEAR_SEC + 1, { defenders: [soldierC], simTimeMs: 120000 });
        expect(town.reactionState.mode).not.toBe("cheering");
        expect(soldierC.emotion.pride).toBe(200);
    });

    test("gas flees across wind, fire flees away from flames, save/load and replay match identically", () => {
        const makeMatch = () => ({ neutralTowns: [makeTownFixture()] });
        const m1 = makeMatch();
        const m2 = makeMatch();

        // Gas with east wind (1, 0) -> people flee north/south (fleeDirX === 0, |fleeDirY| === 1)
        const gasStep = { hazards: [{ type: "gas", x: 20, y: 20, radius: 8, windX: 1, windY: 0 }] };
        stepTownReactions(m1, 1, gasStep);
        stepTownReactions(m2, 1, gasStep);
        const pGas = m1.neutralTowns[0].residents.people[0];
        expect(pGas.state).toBe("fleeing-gas");
        expect(Math.abs(pGas.fleeDirX)).toBeCloseTo(0, 2);
        expect(Math.abs(pGas.fleeDirY)).toBeCloseTo(1, 2);

        // Save/load round-trip midway through m1
        const saved = serializeNeutralTowns(m1);
        const mRestored = {};
        restoreNeutralTowns(mRestored, saved);
        expect(serializeTownReaction(mRestored.neutralTowns[0])).toEqual(serializeTownReaction(m1.neutralTowns[0]));

        // Fire at (19.5, 20) -> person at (19.5, 17.2) flees north (fleeDirY < 0)
        const fireStep = { hazards: [{ type: "fire", x: 19.5, y: 20, radius: 8 }] };
        stepTownReactions(mRestored, 1, fireStep);
        stepTownReactions(m2, 1, fireStep);
        expect(mRestored.neutralTowns[0].residents.people[0].state).toBe("fleeing-fire");
        expect(mRestored.neutralTowns[0].residents.people[0].fleeDirY).toBeLessThan(0);

        // Restore helper directly + deterministic equality with uninterrupted m2
        restoreTownReaction(mRestored.neutralTowns[0], serializeTownReaction(mRestored.neutralTowns[0]));
        expect(mRestored.neutralTowns[0].reactionState).toEqual(m2.neutralTowns[0].reactionState);
    });
});
