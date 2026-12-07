// Every named point on the home island, for the map's points view (?points=1): places, buildings, doors, job spots
// and the loose spots the code walks people to.
import { CORVIN, HILL, QUAY, SHORE, WRECK_SIDE } from "../../../engine/instrumental";
import { BOTTLE_AT, CLIFF_BEACONS, DOORS, HOME_SPOT, HOME_STRUCTURES, JOB_SPOTS, PLACES, type Vec2 } from "../../../engine/island";

export type NamedPoint = { name: string; at: Vec2; kind: "place" | "building" | "door" | "job" | "spot" };

export function namedPoints(): NamedPoint[] {
  return [
    ...Object.entries(PLACES).map(([name, at]): NamedPoint => ({ name, at, kind: "place" })),
    ...HOME_STRUCTURES.map((s): NamedPoint => ({ name: `building:${s.key}`, at: s.at, kind: "building" })),
    ...DOORS.map((d): NamedPoint => ({ name: `door:${d.key}`, at: d.at, kind: "door" })),
    ...Object.entries(JOB_SPOTS).map(([name, at]): NamedPoint => ({ name, at, kind: "job" })),
    ...(
      [
        ["home-spot", HOME_SPOT],
        ["bottle", BOTTLE_AT],
        ...CLIFF_BEACONS.map((b, i) => [`beacon-${i + 1}`, b] as const),
        ["shore", SHORE],
        ["hill", HILL],
        ["wreck-side", WRECK_SIDE],
        ["quay", QUAY],
        ["corvin", CORVIN],
      ] as const
    ).map(([name, at]): NamedPoint => ({ name, at: at as Vec2, kind: "spot" })),
  ];
}
