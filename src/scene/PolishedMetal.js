import * as THREE from 'three';

// Reflections of the long footlights and overhead light panels in the lacquer.
// Use world directions so reflections glide along the tubing as the camera moves.
// The bell's axial UV measures how far inside the flare we are.
export function polished(color, inside = false) {
  const material = new THREE.MeshStandardMaterial({
    color, metalness: 0.82, roughness: 0.23, side: inside ? THREE.BackSide : THREE.FrontSide
  });
  material.defines = { USE_UV: '', ...(inside ? { BELL_INSIDE: '' } : {}) };
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 r = inverseTransformDirection(reflect(-normalize(vViewPosition), normal), viewMatrix);
      float top = smoothstep(0.16, 0.57, r.y);
      float window = smoothstep(0.22, 0.28, r.z) * (1.0 - smoothstep(0.47, 0.55, r.z));
      float trim = 1.0 - smoothstep(0.006, 0.024, abs(r.y + 0.18));
      float strip = 1.0 - smoothstep(0.015, 0.09, abs(r.y - 0.56));
      float floorStrip = 1.0 - smoothstep(0.015, 0.13, abs(r.y + 0.52));
      float sides = 1.0 - smoothstep(0.018, 0.10, abs(abs(r.x) - 0.78));
      float edge = pow(1.0 - max(dot(normal, normalize(vViewPosition)), 0.0), 3.0);
      vec3 reflected = vec3(0.022 + top * 0.51 + (1.0 - smoothstep(-0.53, -0.16, r.y)) * 0.2);
      reflected += vec3(0.48, 0.74, 0.67) * (0.09 + window * 0.68) + vec3(trim * 0.94);
      reflected += vec3(1.0,0.84,0.65) * (strip * 3.2 + floorStrip * 1.35);
      reflected += vec3(0.85,0.93,1.0) * (sides * 1.68 + edge * 0.87);
      outgoingLight = 0.105 * outgoingLight + diffuseColor.rgb * reflected * 0.83;
      #ifdef BELL_INSIDE
        outgoingLight *= 0.006 + 0.99 * pow(smoothstep(0.44, 1.0, vUv.y), 2.0);
        float band = abs(vUv.y - 0.953);
        outgoingLight *= 1.0 - 0.64 * (1.0 - smoothstep(0.001, 0.005, band));
      #endif
      #include <opaque_fragment>
    `);
  };
  return material;
}
