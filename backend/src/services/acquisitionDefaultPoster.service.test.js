import { describe, expect, it } from "vitest";
import { assignAcquisitionDefaultPoster } from "./acquisitionDefaultPoster.service.js";

function setup(names) {
  const posters = names.map((id) => ({ id, imageUrl: `/posters/${id}.webp`, active: true, lastUsedRound: 0 }));
  const rotation = { round: 1, recentPosterIds: [], deferredPosterIds: [] };
  const tx = {
    acquisitionDefaultPoster: {
      findMany: async ({ where }) => posters.filter((poster) => poster.active === where.active),
      update: async ({ where, data }) => Object.assign(posters.find(({ id }) => id === where.id), data)
    },
    acquisitionPosterRotation: {
      findUniqueOrThrow: async () => rotation,
      update: async ({ data }) => Object.assign(rotation, data)
    }
  };
  const next = async () => (await assignAcquisitionDefaultPoster(tx))?.id;
  return { posters, rotation, next };
}

describe("Garimpeiro poster rotation", () => {
  it("uses each active poster once and saves the most recent for the end of the next round", async () => {
    const names = ["a", "b", "c", "d", "e", "f"];
    const { next, rotation } = setup(names);
    const first = [];
    const second = [];
    for (const _name of names) first.push(await next());
    for (const _name of names) second.push(await next());
    expect([...first].sort()).toEqual(names);
    expect([...second].sort()).toEqual(names);
    expect(second.slice(3)).toEqual(first.slice(3));
    expect(rotation.round).toBe(2);
  });

  it("includes a new poster in the current round and skips one that was disabled", async () => {
    const { posters, rotation, next } = setup(["a", "b"]);
    const used = await next();
    posters.find(({ id }) => id !== used).active = false;
    posters.push({ id: "c", active: true, lastUsedRound: 0 });
    expect(await next()).toBe("c");
    expect(rotation.round).toBe(1);
    expect(await next()).toBe(used);
    expect(rotation.round).toBe(2);
  });

  it("returns no poster for an empty library and reuses a single active poster", async () => {
    const { posters, next } = setup(["a"]);
    posters[0].active = false;
    expect(await next()).toBeUndefined();
    posters[0].active = true;
    expect(await next()).toBe("a");
    expect(await next()).toBe("a");
  });
});
