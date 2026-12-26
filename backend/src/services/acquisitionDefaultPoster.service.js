import { randomInt } from "node:crypto";

const ROTATION_ID = 1;
const MAX_RECENT_POSTERS = 3;

export async function assignAcquisitionDefaultPoster(tx) {
  const active = await tx.acquisitionDefaultPoster.findMany({
    where: { active: true },
    select: { id: true, imageUrl: true, lastUsedRound: true }
  });
  if (!active.length) return null;

  const where = { id: ROTATION_ID };
  const rotation = await tx.acquisitionPosterRotation.findUniqueOrThrow({ where });
  const unused = active.filter((poster) => poster.lastUsedRound < rotation.round);
  const round = unused.length ? rotation.round : rotation.round + 1;
  const available = unused.length ? unused : active;
  const recentCount = Math.min(MAX_RECENT_POSTERS, Math.floor(active.length / 2));
  const activeIds = new Set(active.map(({ id }) => id));
  const deferred = unused.length
    ? rotation.deferredPosterIds
    : rotation.recentPosterIds.filter((id) => activeIds.has(id)).slice(0, recentCount);
  const preferred = available.filter(({ id }) => !deferred.includes(id));
  const poster = preferred.length
    ? preferred[randomInt(preferred.length)]
    : available.sort((a, b) => deferred.indexOf(b.id) - deferred.indexOf(a.id))[0];

  // This shared row makes simultaneous assignments conflict and retry the
  // publication transaction, even when the two events belong to different houses.
  await tx.acquisitionPosterRotation.update({
    where,
    data: {
      round,
      deferredPosterIds: deferred,
      recentPosterIds: [poster.id, ...rotation.recentPosterIds.filter((id) => id !== poster.id)].slice(0, MAX_RECENT_POSTERS)
    }
  });
  await tx.acquisitionDefaultPoster.update({ where: { id: poster.id }, data: { lastUsedRound: round } });
  return poster;
}
