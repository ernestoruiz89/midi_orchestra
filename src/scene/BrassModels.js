import * as THREE from 'three';
import { polished } from './PolishedMetal.js';
import { mergeStaticMeshes } from './StaticMeshes.js';

// Keep the rim origins in their original coordinate frames. Rigid meshes can
// then be batched without losing the attachment points needed by soloists.
function markOpening(rim, name) {
  const anchor = new THREE.Object3D();
  anchor.name = name;
  anchor.position.copy(rim.position);
  rim.parent.add(anchor);
}

function template(kind, finishes, Type) {
  const model = new Type(finishes);
  const root = model.group;
  markOpening(model.mouthpieceRim, 'mouthpiece-opening');
  markOpening(model.bellRim, 'bell-opening');
  if (kind === 'trumpet') model.valves.reverse(); // first valve nearest the mouthpiece
  model.valves?.forEach(({ group }, i) => { group.name = 'valve-' + i; });
  if (model.slideGroup) model.slideGroup.name = 'slide';

  // Batch each rigid assembly independently, preserving its original hinge.
  const batches = new Map();
  root.traverse(mesh => {
    if (!mesh.isMesh) return;
    if (mesh.name.startsWith('link-')) return;
    let anchor = mesh.parent;
    while (anchor !== root && !/^(valve-|rotor-|slide$)/.test(anchor.name)) anchor = anchor.parent;
    mesh.castShadow = anchor === root && mesh.material === finishes.gold;
    if (!batches.has(anchor)) batches.set(anchor, []);
    batches.get(anchor).push(mesh);
  });
  for (const [anchor, meshes] of batches) mergeStaticMeshes(anchor, meshes);
  return { root, extensions: model.positionExtensions, count: model.valves?.length ?? 0 };
}

// Build only one set of geometry per family, shared by all desks.
export function brassBuilder(types) {
  const finishes = {
    gold: polished(0xffba48), nickel: polished(0xd3dfef), copper: polished(0xf59a52),
    bell: polished(0xffac35, true), silverBell: polished(0xdfe6f6, true)
  };
  const templates = new Map();
  return (kind, finish) => {
    if (!templates.has(kind)) templates.set(kind, template(kind, finishes, types[kind]));
    const body = templates.get(kind);
    const root = body.root.clone();
    if (finish !== 'gold') root.traverse(mesh => {
      if (mesh.material === finishes.gold) mesh.material = finishes[finish];
      if (mesh.material === finishes.bell && finish === 'nickel') mesh.material = finishes.silverBell;
    });
    const valves = Array.from({ length: body.count }, (_, i) => {
      const group = root.getObjectByName('valve-' + i);
      const rotor = root.getObjectByName('rotor-' + i);
      const link = root.getObjectByName('link-' + i);
      return { group, moveRotor: types[kind].moveRotor, baseY: group.position.y, rotor, link, travel: 0 };
    });
    return { root, valves, slide: root.getObjectByName('slide'), extensions: body.extensions };
  };
}
