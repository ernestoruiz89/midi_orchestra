import * as THREE from 'three';

// Procedural grain in millimetres, with a soft lacquer reflection under stage lights.
export function varnish(color, grain = 1, burst = 0) {
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.28 });
  mat.onBeforeCompile = shader => {
    shader.uniforms.fibre = { value: grain };
    shader.uniforms.burst = { value: burst };
    shader.vertexShader = 'varying vec3 vBoard;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvBoard = position;');
    shader.fragmentShader = 'varying vec3 vBoard; uniform float fibre, burst;\n' + shader.fragmentShader.replace(
      '#include <opaque_fragment>', `
      vec3 r = inverseTransformDirection(reflect(-normalize(vViewPosition), normal), viewMatrix);
      float edge = pow(1. - clamp(dot(normal,normalize(vViewPosition)),0.,1.), 3.0);
      float x = vBoard.x + 0.6*sin(0.031*vBoard.y) + 1.7*sin(vBoard.y*0.011 + vBoard.x*0.035);
      float grain = (sin(x*1.03 + sin(x*0.24)) + 0.6*sin(x*2.45)) * (1.-smoothstep(0.34,2.2,fwidth(x)));
      float flame = sin(vBoard.y*0.19 + sin(x*0.031)*1.4 + abs(x)*0.038);
      float tint = 1. + fibre*(0.106*grain + 0.079*sin(x*0.22)) + 0.038*flame;
      float rim = smoothstep(0.61,1.10,length(vec2(vBoard.x/184., (vBoard.y-73.)/255.)));
      vec3 lacquer = diffuseColor.rgb * tint * (1. - burst*rim);
      float strip = 1. - smoothstep(0.0,0.16,abs(r.y+0.52*r.x-0.35));
      float lights = 1. - smoothstep(0.01,0.11,abs(abs(r.x)-0.74));
      outgoingLight = lacquer*(0.58 + 0.42*smoothstep(-0.7,0.94,r.y)) + 0.057*outgoingLight;
      outgoingLight += vec3(0.65,0.81,1.)*(0.10*strip + 0.17*lights + 0.24*edge);
      #include <opaque_fragment>`);
  };
  return mat;
}
