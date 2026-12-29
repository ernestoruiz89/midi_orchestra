import * as THREE from 'three';
import { OrchestralSection } from './OrchestralSection.js';
import { BRIDGE, finishes, makeBow, makeInstrument, mount, stringPaths } from './BowedStrings.js';

const { damp, clamp } = THREE.MathUtils;
const INSTRUMENTS = {
  violin: { scale: 1, lowest: 55, interval: 7, tilt: -0.26, elevation: 1.25 },
  viola: { scale: 1.175, lowest: 48, interval: 7, tilt: -0.26, elevation: 1.25 },
  cello: { scale: 2.11, lowest: 36, interval: 7, tilt: -0.15, elevation: 1.0 },
  doubleBass: { scale: 2.68, lowest: 28, interval: 5, tilt: -0.11, elevation: 1.12 }
};

// The visible pitches stay in the instrument's register. Audio always gets
// the original note, including octaves outside the range of the section.
function fingering(pitch, { lowest, interval }) {
  while (pitch < lowest) pitch += 12;
  while (pitch > lowest + 40) pitch -= 12;
  const index = Math.min(3, Math.floor((pitch - lowest) / interval));
  return { index, length: 2 ** (-(pitch - lowest - index * interval) / 12) };
}

function instrument(parent, materials, bodies, bowParts, place, seat, details) {
  const [kind, x, y, z, yaw, roll, tint] = place;
  const { scale, lowest, interval, tilt } = INSTRUMENTS[kind];
  const root = new THREE.Group(), body = new THREE.Group(), bow = new THREE.Group();
  root.name = kind + '-' + (seat + 1);
  root.position.set(x, y, z);
  root.scale.setScalar(0.001);
  body.scale.setScalar(scale);
  bow.name = 'bow';
  if (kind === 'cello') bow.scale.set(0.962, 1.22, 1.15);
  if (kind === 'doubleBass') bow.scale.set(0.946, 1.48, 1.32);
  parent.add(root);
  root.add(body, bow);
  if (!bodies.has(kind)) bodies.set(kind, makeInstrument(kind, details));
  mount(body, bodies.get(kind), materials, tint);
  mount(bow, bowParts, materials);
  const color = new THREE.MeshBasicMaterial({ color: 0xffcf7b, transparent: true, opacity: 0, depthWrite: false });
  const line = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.86, 1, 6).translate(0, 0.5, 0), color);
  body.add(line);
  return {
    root, body, bow, line, seat, kind, scale, y, yaw, roll, phase: seat * 2.39996,
    lowest, interval, tilt,
    paths: stringPaths(kind), direction: 1
  };
}

const up = new THREE.Vector3(0, 1, 0);
const span = new THREE.Vector3();

function bowPose(player, dt, t) {
  const { bow, paths, scale, phase, line } = player;
  // Keep very short notes visible even if both events arrived in one frame.
  const note = player.pizzicato ? null : player.note || player.pulse;
  player.pulse = null;
  const speed = note ? (125 + 156 * note.velocity + 80 / (0.42 + note.duration)) * (1 + 0.055 * Math.sin(phase)) : 0;
  if (player.attack && note) {
    player.direction = Math.abs(player.travel) > 160 ? -Math.sign(player.travel) : -player.direction;
  }
  player.attack = false;
  // Slow the stick into the change of direction before the ferrule or
  // the head reaches the string. Resume from the same spot after a rest.
  const limit = 248 - 9 * Math.cos(phase);
  if (player.direction * player.travel >= limit - 16) player.direction *= -1;
  player.speed = damp(player.speed, player.direction * speed, note ? 26 : 18, dt);
  player.travel = clamp(player.travel + player.speed * dt, -limit, limit);
  const pressure = note ? note.velocity : 0;
  player.contact = damp(player.contact, note ? 1 : 0, note ? 49 : 14, dt);
  player.lane = damp(player.lane, note ? note.index : 1.5, note ? 28 : 3, dt);

  // Roll around the curved bridge. The line z = slope*x + intercept
  // supporting all four strings remains tangent even during a crossing.
  const y = 13 - 11 * pressure + Math.sin(t * 1.7 + phase) * 2.4;
  const outer = paths[3].bridge.x;
  const slope = -(player.lane - 1.5) * (outer / 1.5) / 43;
  let intercept = -Infinity;
  for (const { bridge, nut } of paths) {
    const a = (y - BRIDGE) / (nut.y - BRIDGE);
    const x = bridge.x + a * (nut.x - bridge.x);
    const z = bridge.z + a * (nut.z - bridge.z);
    intercept = Math.max(intercept, z - slope * x);
  }
  const roll = Math.atan(slope);
  const x = Math.cos(roll) * player.travel;
  const lift = (1 - player.contact) * 23;
  const tilt = -0.26 + 0.035 * Math.sin(t * 3.8 + phase);
  const ribbonEdge = -Math.sin(tilt) * 4.85 * bow.scale.y / Math.cos(roll);
  bow.position.set(x, y * scale, (intercept + 0.53) * scale + x * slope + lift + ribbonEdge);
  bow.rotation.set(0, -roll, 0, 'YXZ');
  bow.rotateX(tilt);
  if (note) {
    const { bridge, nut } = paths[note.index];
    // Only the vibrating length between the stopped pitch and bridge lights up.
    span.subVectors(nut, bridge);
    line.position.copy(bridge);
    line.scale.y = span.length() * note.length;
    line.quaternion.setFromUnitVectors(up, span.normalize());
  }
  line.visible = player.contact > 0.015;
  line.material.opacity = player.contact * (0.42 + 0.34 * pressure);
  const sway = Math.sin(t * (1.14 + player.seat * 0.025) + phase);
  const gesture = player.travel / 255 * player.contact;
  player.root.position.y = player.y + 0.009 * sway + 0.004 * gesture;
  player.root.rotation.set(player.tilt + 0.018 * sway,
    player.yaw + 0.027 * gesture + 0.018 * Math.sin(t * 0.82 + phase),
    player.roll - 0.028 * gesture + 0.013 * sway, 'YXZ');
}

// Solos and the ensemble use identical geometry, bridge contact and bow motion.
export class BowedStringGroup extends OrchestralSection {
  constructor(scene, family, places, section = () => [0], details) {
    super(family, section, fingering);
    this.group = new THREE.Group();
    this.group.name = family;
    if (places.length === 1) {
      // Floating soloists share one scale so their relative sizes stay intact.
      this.group.scale.setScalar(1.45);
      this.group.position.y = INSTRUMENTS[family].elevation;
    }
    scene.add(this.group);
    const materials = finishes(), bodies = new Map(), bow = makeBow();
    this.players = places.map((place, i) => instrument(this.group, materials, bodies, bow, place, i, details));
    this.reset();
  }

  reset() {
    this.notes.length = 0;
    for (const p of this.players) {
      p.note = null;
      p.pulse = null;
      p.speed = p.contact = 0;
      p.lane = 1.5;
      p.direction = 1;
      p.pizzicato = false;
      p.attack = false;
      p.travel = Math.sin(p.phase) * 27;
      bowPose(p, 0, this.time);
    }
  }

  update(dt) {
    this.time += dt;
    for (const p of this.players) bowPose(p, dt, this.time);
  }
}
