// Stage coordinates in metres. Keep the front edge behind the monitors.
export const DECK = { minX: -9.35, maxX: 9.35, minZ: -5.55, maxZ: 2.20 };
export const INSTRUMENT_GAP = 0.2;
export const REAR_POSTS = [[-8.5, -4.5], [8.5, -4.5]];
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

function padded(box, gap) {
  return { minX: box.minX-gap, maxX: box.maxX+gap, minZ: box.minZ-gap, maxZ: box.maxZ+gap };
}

function at(item, { x, z } = item) {
  const b = item.bounds;
  return { minX: x+b.minX, maxX: x+b.maxX, minZ: z+b.minZ, maxZ: z+b.maxZ };
}

function intersects(a, b) {
  return a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
}

function contains(a, b) {
  return a.minX <= b.minX && a.maxX >= b.maxX && a.minZ <= b.minZ && a.maxZ >= b.maxZ;
}

// Keep maximal empty rectangles. The strips may overlap each other, so
// subtract each new reservation from every strip that it touches.
function reserve(spaces, box) {
  const next = [];
  for (const s of spaces) {
    if (!intersects(s, box)) {
      next.push(s);
      continue;
    }
    if (s.minX < box.minX) next.push({ ...s, maxX: box.minX });
    if (s.maxX > box.maxX) next.push({ ...s, minX: box.maxX });
    if (s.minZ < box.minZ) next.push({ ...s, maxZ: box.minZ });
    if (s.maxZ > box.maxZ) next.push({ ...s, minZ: box.maxZ });
  }
  // Drop contained strips and retain just the first copy of any duplicates.
  return next.filter((s, i) => !next.some((t, j) =>
    i !== j && contains(t, s) && (j < i || !contains(s, t))));
}

function nearest(item, spaces) {
  const b = item.bounds;
  let best, cost = Infinity;
  for (const s of spaces) {
    const left = s.minX-b.minX, right = s.maxX-b.maxX;
    const back = s.minZ-b.minZ, front = s.maxZ-b.maxZ;
    if (left > right || back > front) continue;
    const x = clamp(item.x, left, right), z = clamp(item.z, back, front);
    const score = (x-item.x)**2 + (z-item.z)**2;
    if (score < cost) {
      cost = score;
      best = { x, z };
    }
  }
  return best;
}

function area(b) {
  return (b.maxX-b.minX)*(b.maxZ-b.minZ);
}

const usableDeck = REAR_POSTS.reduce((spaces, [x, z]) =>
  reserve(spaces, padded({ minX: x, maxX: x, minZ: z, maxZ: z }, 0.28)), [DECK]);

// Family layouts supply preferred positions. Reserve complete units, including
// all tiers of a keyboard stand, only after rotation and stage limits are known.
export function fitStageLayout(items, riser) {
  const ordered = items.map(item => ({ ...item })).sort((a, b) => a.rank - b.rank);
  const floor = riser ? reserve(usableDeck, padded(riser, 0.12)) : usableDeck;
  const platform = riser ? [padded(riser,-0.12)] : [];
  const targets = new Map();

  // A wing that hits the edge must not become a wall in front of the band.
  // Move it upstage if its constrained position would cover a player.
  const backdrops = ordered.filter(item => item.backdrop);
  const stagger = backdrops.some(item => {
    const pos = nearest(item, floor);
    if (!pos) return false;
    const wing = padded(at(item, pos), 0.18);
    return items.some(other => !other.backdrop && !other.onRiser && intersects(wing, at(other)));
  });
  if (stagger) {
    for (const item of backdrops) item.z = DECK.minZ - item.bounds.minZ;
  }

  for (const gap of [INSTRUMENT_GAP, 0.08, 0.02]) {
    // On a crowded stage, retry largest first within each priority class.
    if (gap < INSTRUMENT_GAP) ordered.sort((a, b) => a.rank - b.rank || area(b.bounds) - area(a.bounds));
    targets.clear();
    let deck = floor, raised = platform, openLanes = floor;
    const wings = [];
    for (const item of ordered) {
      let pos = item.onRiser && nearest(item,raised);
      const onRiser = !!pos;
      if (!pos) {
        // Spread displaced players across the open front of the stage
        // before trying narrow spaces between the curtains.
        const anchor = !item.backdrop && wings.length && nearest(item, [DECK]);
        const blocked = anchor && wings.some(wing => intersects(wing, at(item, anchor)));
        const preferred = blocked ? { ...item, z: Math.max(item.z, 0.5) } : item;
        if (blocked) pos = nearest(preferred, openLanes);
        if (!pos) pos = nearest(preferred, deck);
      }
      if (!pos && gap > 0.02) break;
      if (!pos) {
        // Over capacity: prefer the largest remaining gap over stacking
        // multiple overflow parts at the same stage corner.
        const largest = deck.reduce((a, b) => !a || area(b) > area(a) ? b : a, null);
        const fallback = largest ? { ...item, x:(largest.minX+largest.maxX)/2,
          z:(largest.minZ+largest.maxZ)/2 } : item;
        pos = nearest(fallback,floor) || nearest(fallback,[DECK]) || { x:0, z:0 };
      }
      const box = at(item,pos);
      targets.set(item.id, { ...pos, onRiser, box });
      if (onRiser) {
        raised = reserve(raised, padded(box, Math.min(gap, 0.10)));
      } else {
        const occupied = padded(box, gap);
        if (item.backdrop) {
          // Even a physically empty space behind a curtain is hidden.
          occupied.minZ = DECK.minZ;
          wings.push(occupied);
        }
        deck = reserve(deck, occupied);
        openLanes = item.backdrop ? deck : reserve(openLanes, {
          ...occupied, minZ: DECK.minZ, maxZ: DECK.maxZ
        });
      }
    }
    if (targets.size === items.length) break;
  }
  return targets;
}

export function clearPath(id, targets, from) {
  const target = targets.get(id);
  const dx = from.x-target.x, dz = from.z-target.z;
  const swept = { minX:target.box.minX+Math.min(0,dx), maxX:target.box.maxX+Math.max(0,dx),
    minZ:target.box.minZ+Math.min(0,dz), maxZ:target.box.maxZ+Math.max(0,dz) };
  for (const [other, {box}] of targets) {
    if (other !== id && intersects(swept,box)) return false;
  }
  return true;
}
