import * as THREE from 'three';

const TAU = Math.PI * 2;

// Quarter-sawn grain and a small studio reflection map. The stage does not
// supply an environment, so polished pipes would otherwise read as black.
function texture(w, h, sample) {
  const pixels = new Uint8Array(w * h * 4);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const rgb = sample(i / w, j / h);
      const p = (i + j * w) * 4;
      for (let c = 0; c < 3; c++) pixels[p + c] = THREE.MathUtils.clamp(rgb[c], 0, 255);
      pixels[p + 3] = 255;
    }
  }
  const map = new THREE.DataTexture(pixels, w, h);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

export function organMaterials() {
  const grain = texture(512, 256, (x, y) => {
    const v = x * TAU + 0.051 * Math.sin(y * 6 + x * 9) + 0.012 * Math.cos(y * 15 + x * 52);
    const figure = 1.2 * Math.sin(6 * v) + 0.8 * Math.cos(2 * v + y * 4);
    const tone = 175 + 12 * Math.sin(9 * v + figure) + 9 * Math.cos(37 * v + figure) +
      7 * Math.sin(83 * v) + 6 * Math.sin(163 * v + y) + 8 * Math.cos(x * 1379 + y * 1386);
    return [tone, tone, tone];
  });
  // A dark foot, the reflected stage line and soft vertical bands break
  // up the reflections from the distant lights on the rolled tin.
  const rolledTin = texture(256, 128, (u, v) => {
    const edge = Math.min(1, 0.47 + 5 * v, 0.5 + 5 * (1 - v));
    const value = (178 + 54 * Math.sin(u * TAU * 6 - 1.2) + 21 * Math.cos(u * TAU * 13) +
      28 * Math.sin(u * TAU * 3) + 3 * Math.sin(1260 * v)) * edge;
    return [value * 0.92, value * 0.976, value];
  });
  const envMap = texture(512, 256, (u, v) => {
    const strip = (a, b) => Math.exp(-(((u - a) / b) ** 2));
    const cool = 200 * strip(0.28, 0.03) + 210 * strip(0.52, 0.014) + 145 * strip(0.89, 0.045);
    const warm = 235 * strip(0.12, 0.042) + 205 * strip(0.69, 0.063) + 105 * strip(0.8, 0.01);
    const level = 12 + 31 * v + 18 * Math.cos(v * 24) + (v > 0.79 ? 90 : 0);
    return [level + cool * 0.85 + warm, level + cool + warm * 0.82, level + cool * 1.15 + warm * 0.56];
  });
  envMap.mapping = THREE.EquirectangularReflectionMapping;
  const finish = (color, roughness = 0.46, metalness = 0) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, ...(metalness ? { envMap, envMapIntensity: 1.45 } : {}) });
  const wood = color => Object.assign(finish(color, 0.41), { map: grain });
  return {
    walnut: wood(0x70412c), oak: wood(0xa27348), dark: wood(0x41241b),
    gold: finish(0xffc363, 0.245, 0.78), brass: finish(0xba772e, 0.32, 0.62),
    tin: Object.assign(finish(0xc2d4ea, 0.155, 0.93), { map: rolledTin }),
    lip: finish(0x7a899f, 0.34, 0.76),
    shadow: finish(0x140d0b), ebony: finish(0x170f0d, 0.32), felt: finish(0x87192a, 0.95),
    ivory: finish(0xf8e7c1, 0.31), light: new THREE.MeshBasicMaterial({ color: 0xffe6a3 })
  };
}
