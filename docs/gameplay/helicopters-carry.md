# Helicopters carry squads and vehicles

Row U23. Code: `src/ecs/air/AirLiftSystem.js`. Who is on board and what they weigh stays with `src/ecs/transport/UnitTransportSystem.js`.

A transport helicopter crosses water, cliffs and walls, but nobody gets in or out while it flies. It needs clear ground.

| Step | What happens |
|---|---|
| Fetch soldiers | Select them and right click the helicopter. It flies to clear ground near them that they can walk to, they wait beside it, it lands, and they get in one after the other. It waits 45 seconds for late ones |
| Let them out | `Unload here` or `Unload at…` on its card. It lands on the clear ground nearest to that place, 5 tiles away at most, and they step out on the same side of a wall or cliff |
| Clear ground | 2 by 2 tiles that a wheeled vehicle can drive on, with no building and nobody on it. Without any the order is refused, and the player is told |
| Taken meanwhile | It picks another place near by, or waits above and lands when there is room |
| Lift a vehicle | Select the helicopter and right click one of your vehicles. It hovers over it for two seconds and takes it up on ropes, without landing |
| Put it down | The same buttons. Here the vehicle needs the room and not the helicopter: as many tiles as its own width |
| Lined up | `Unload at…` while it is still fetching, or with Shift, is done afterwards |
| Any other order | Ends it. Who waited for it needn't any more |
| Fuel | Orders without the fuel for them are refused as for other flights. On the ground it burns none |
| On the ground | Every gun can hit it, also those that can't shoot at aircraft. Destroyed there, it doesn't fall from the sky |
| Shot down | Everybody on board is lost, also the soldiers in a carrier on its hook |

## Landing

Row U83. `Land` on the card of a helicopter, or Shift+F, then a click: it comes down on the nearest clear ground, up to 12 tiles away, and stays there until the next order. Several land side by side.

| When | What happens |
|---|---|
| On the ground | It burns no fuel, every gun can hit it, and a fuel truck or crate beside it fills it up. The card says "landed" |
| The next order | Its rotors need 2 seconds before it leaves the ground |
| Hit, or an enemy to shoot at | It takes off by itself, unless it was told to hold |
| After loading or unloading | It stays on the ground |
| 20 seconds without an order | It lands by itself, unless an enemy is within 10 tiles |
| Sent to an airfield or helipad of yours | It lands and refuels there, whichever it was built at. Is every place taken, it lands beside it |
| Less than 15% fuel and no airfield in reach | It lands where it is |

With a vehicle on its hook it puts the vehicle down instead. Planes need a runway, and an airship a mast.

## In the data

`transport.sling` in `units.json` gives an aircraft a hook: `light` takes one light vehicle, `any` takes one of any weight, also a builder, a harvester or a mobile mine. It carries soldiers or a vehicle, never both.

The UN's Tandem-Rotor Helicopter has `light`. The heavy lifters of 2050 and Geneva's two helicopters aren't in `units.json` yet; they only need `transport` with the right hook when they come.

Computer players don't use it yet.

What helicopters do without an order is in [helicopters-by-themselves.md](helicopters-by-themselves.md) (U38).
