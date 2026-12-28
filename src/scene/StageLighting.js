import * as THREE from 'three';

// A separable soft shadow uses weights [1-f, 1, 1, f] in each dimension.
// The GPU's bilinear depth comparison combines each pair, so four reads
// cover the original 4x4 footprint without rotating a kernel per fragment.
const stageShadow = /* glsl */ `
#if defined( USE_SHADOWMAP ) && defined( SHADOWMAP_TYPE_PCF )
float stageShadow( sampler2DShadow map, vec2 size, float intensity, float bias, float radius, vec4 coord ) {
  vec3 p = coord.xyz / coord.w;
  p.z += bias;
  if (p.x < 0.0 || p.y < 0.0 || p.x > 1.0 || p.y > 1.0 || p.z > 1.0) return 1.0;
  vec2 f = fract(p.xy * size + 0.5);
  vec2 lo = 2.0 - f;
  vec2 hi = 1.0 + f;
  vec2 base = p.xy - f / size;
  vec2 a = base - (1.0 - f) / (lo * size);
  vec2 b = base + (1.0 + f / hi) / size;
  float value = lo.y * (lo.x * texture(map, vec3(a, p.z)) + hi.x * texture(map, vec3(b.x, a.y, p.z)))
              + hi.y * (lo.x * texture(map, vec3(a.x, b.y, p.z)) + hi.x * texture(map, vec3(b, p.z)));
  return mix(1.0, value / 9.0, intensity);
}
#else
#define stageShadow getShadow
#endif
`;

// Keep the original single-scatter GGX stage finish. Skip the BRDF outside
// each light's reach, where the incoming radiance is already zero.
const finish = THREE.ShaderChunk.lights_physical_pars_fragment
  .replace('irradiance * BRDF_GGX_Multiscatter(', 'irradiance * BRDF_GGX(');
const lights = THREE.ShaderChunk.lights_fragment_begin
  .replaceAll('getShadow( ', 'stageShadow( ')
  .replaceAll('RE_Direct( directLight,', 'if ( directLight.visible ) RE_Direct( directLight,');

function stageSurface(shader) {
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <lights_physical_pars_fragment>', finish)
    .replace('#include <shadowmap_pars_fragment>', '#include <shadowmap_pars_fragment>\n' + stageShadow)
    .replace('#include <lights_fragment_begin>', lights);
}

// With unmapped spotlights, only shadow receivers need the per-light
// projection matrices. Keep casting independent of receiving.
function nonReceiver(shader) {
  shader.vertexShader = shader.vertexShader
    .replace('#include <shadowmap_pars_vertex>', '')
    .replace('#include <shadowmap_vertex>', '');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <lights_physical_pars_fragment>', finish)
    .replace('#include <shadowmap_pars_fragment>', '#undef USE_SHADOWMAP')
    .replace('#include <lights_fragment_begin>', lights);
}

export function configureStageLighting(group, shadowDepth) {
  const surfaces = new Map();
  group.traverse(mesh => {
    if (!mesh.isMesh) return;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of materials) {
      if (material.isMeshStandardMaterial) {
        surfaces.set(material, mesh.receiveShadow || surfaces.get(material) || material.onBeforeCompile === stageSurface);
      }
    }
    if (mesh.castShadow && !mesh.customDepthMaterial &&
        materials.every(m => !m.alphaTest && !m.displacementMap && !m.alphaToCoverage)) {
      mesh.customDepthMaterial = shadowDepth;
    }
  });
  for (const [material, receives] of surfaces) {
    // Leave custom material shaders (e.g. carved tonewood) intact.
    if (material.onBeforeCompile === THREE.Material.prototype.onBeforeCompile ||
        material.onBeforeCompile === nonReceiver || material.onBeforeCompile === stageSurface) {
      material.onBeforeCompile = receives ? stageSurface : nonReceiver;
    }
  }
}
