# Troop carriers let their soldiers out by themselves

Row U48. Code: `src/ecs/transport/CarrierDismountSystem.js`.

A carrier on patrol, or as an escort of something else, lets its soldiers out when they are of more use outside, and picks them up again. It holds for every carrier on wheels, tracks or half-tracks, of every side. Landing craft and helicopters keep their own rules.

| Step | What happens |
|---|---|
| When | An enemy within its soldiers' range that they can hurt; one in the woods, or a gun building, ahead within 8 tiles; an anti-tank weapon that aims at it; health at a third or less and still shot at; an enemy wall across the patrol's way |
| When not | It is the one that is guarded; a single scout farther than half the soldiers' range; aircraft; artillery far off; fire, gas or no room where they would step; a carrier with firing slits against rifles and machine guns only |
| Who | Only soldiers with a weapon. The others keep their seats, and the carrier stays about 4 tiles behind. With nobody armed on board it drives back 6 tiles and calls guards near by |
| How | Cover within 4 tiles if there is any, front to the enemy, everybody out at the back in about 3 seconds, to both sides in turn. From an anti-tank weapon that aims at it the carrier drives out of reach |
| Afterwards | 5 seconds without an enemy in sight: back in, wounded ones first, for at most 20 seconds. Late ones follow on foot. The others of the patrol wait, and a guarded truck stays behind the carrier. At least 10 seconds until the next time |
| Carrier lost | Its soldiers go on with the patrol or the escort on foot |
| The player | `Unload when needed` (the start), `Stay inside` and `Unload now` on the card. Any order ends what it does by itself, and nobody is called back then |

## Twenty staged ambushes

One carrier full of riflemen and some rocket soldiers drives along a road past a wood with two to four enemies in it. Soldiers alive after two and a half minutes (`stagedAmbushes.test.js`):

| | Carrier | Ambush | Stay inside | Unload when needed |
|---|---|---|---|---|
| 1 | apc | rifle, rifle, rocket | 5 / 5 | 5 / 5, ambush beaten, drove on |
| 2 | troop-truck | rocket, rocket | 0 / 8, carrier lost | 8 / 8, ambush beaten, drove on |
| 3 | troop-carrier | machine-gunner, rifle, rocket | 0 / 6, carrier lost | 6 / 6, ambush beaten, drove on |
| 4 | road-car | rifle, rifle, rifle, rocket | 0 / 4, carrier lost | 2 / 4, ambush beaten, drove on |
| 5 | pickup-truck | rifle, rifle, rocket | 0 / 6, carrier lost | 6 / 6, ambush beaten, drove on |
| 6 | apc | rocket, rocket | 5 / 5 | 5 / 5, ambush beaten, drove on |
| 7 | troop-truck | machine-gunner, rifle, rocket | 0 / 8, carrier lost | 7 / 8, ambush beaten, drove on |
| 8 | troop-carrier | rifle, rifle, rifle, rocket | 0 / 6, carrier lost | 6 / 6, ambush beaten, drove on |
| 9 | road-car | rifle, rifle, rocket | 0 / 4, carrier lost | 4 / 4, ambush beaten, drove on |
| 10 | pickup-truck | rocket, rocket | 0 / 6, carrier lost | 6 / 6, ambush beaten, drove on |
| 11 | apc | machine-gunner, rifle, rocket | 0 / 5, carrier lost | 4 / 5, ambush beaten, drove on |
| 12 | troop-truck | rifle, rifle, rifle, rocket | 0 / 8, carrier lost | 7 / 8, ambush beaten, drove on |
| 13 | troop-carrier | rifle, rifle, rocket | 0 / 6, carrier lost | 6 / 6, ambush beaten, drove on |
| 14 | road-car | rocket, rocket | 0 / 4, carrier lost | 4 / 4, ambush beaten, drove on |
| 15 | pickup-truck | machine-gunner, rifle, rocket | 0 / 6, carrier lost | 5 / 6, carrier lost, ambush beaten |
| 16 | apc | rifle, rifle, rifle, rocket | 0 / 5, carrier lost | 5 / 5, ambush beaten, drove on |
| 17 | troop-truck | rifle, rifle, rocket | 0 / 8, carrier lost | 8 / 8, ambush beaten, drove on |
| 18 | troop-carrier | rocket, rocket | 6 / 6 | 6 / 6, ambush beaten, drove on |
| 19 | road-car | machine-gunner, rifle, rocket | 0 / 4, carrier lost | 3 / 4, carrier lost, ambush beaten |
| 20 | pickup-truck | rifle, rifle, rifle, rocket | 0 / 6, carrier lost | 4 / 6, ambush beaten, drove on |
| **All** | | | **16 / 116** | **107 / 116** |
