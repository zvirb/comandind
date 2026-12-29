import { buildTownServiceBuilding } from "/hd/civilian-town-services.mjs";

export function buildBuilding(THREE, materials) {
    return buildTownServiceBuilding(THREE, materials, { id: "n-1950-telephone-exchange-desert" });
}
