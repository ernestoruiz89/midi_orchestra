import { organMaterials } from './OrganMaterials.js';
import { buildOrganCase } from './OrganCase.js';
import { OrganConsole, expressionShoe, manualBed, manual, pedalboard } from './OrganConsole.js';

function division(name) {
  const words = name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replaceAll('_', ' ');
  if (/\b(pedals?|pedalier|pedalera|pedalwerk|ped|bass|basso|bajo|basses?)\b/.test(words)) return 'pedal';
  if (/\b(swell|recit|schwellwerk|manual\s*(iii|3))\b/.test(words)) return 'swell';
  if (/\b(great|hauptwerk|grand[ -]?orgue|organo mayor|manual\s*(ii|2))\b/.test(words)) return 'great';
  if (/\b(choir|positivo?|positiv|positif|manual\s*(i|1))\b/.test(words)) return 'choir';
}

export class PipeOrgan3D extends OrganConsole {
  constructor(scene) {
    super(scene, 'pipeOrgan', ['choir', 'great', 'swell'], division, ['great', 'swell', 'choir']);
    const materials = organMaterials();
    buildOrganCase(this.group, materials);
    const bed = manualBed(this.group, materials.ivory, 3 * 61);
    this.manuals = this.divisions.map((_, level) => manual(bed, -0.432, 0.8 + level * 0.09, 0.36 - level * 0.125));
    this.pedals = pedalboard(this.group, materials, {
      count: 32, span: 1.038, arc: 0.035, spread: 0.145, length: 0.647, heel: 0.813
    });
    this.shoe = expressionShoe(this.group, materials, 0, 0.374, 0.198);
    this.initMechanism();
  }

  manualForPitch(pitch) {
    return pitch < 60 ? 0 : pitch < 72 ? 1 : 2;
  }
}
