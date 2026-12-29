import * as THREE from 'three';
import { TraditionalWind3D } from './TraditionalWind3D.js';
import { vec, tau, satin } from './AnimatedSolo.js';

const length = 0.68; // Half the transverse span in stage units.
const { PI, cos, sin, sqrt } = Math;

// Axial position, angle around the chamber and bore radius. Keep the playing
// order of the alto C fingering chart, including both thumbs and subholes.
const holes = [
  [0.189,-0.180,0.037], [0.344,-0.117,0.042], [0.483,-0.061,0.038], [0.036,-0.638,0.032],
  [0.002,0.680,0.034], [-0.130,0.161,0.020], [-0.293,0.050,0.030], [-0.444,-0.018,0.021],
  [0.246,3.19,0.037], [-0.041,3.31,0.035], [-0.111,-0.184,0.012], [0.316,0.310,0.011]
];

function section(x) {
  const q = x / length;
  const height = sqrt(Math.max(0, 1 - q*q)) * (0.207 + 0.105*q + 0.015*q*q);
  const axis = -0.023 + 0.036 * Math.exp(-(((q - 0.27) / 0.54) ** 2));
  return { height, axis, depth: height * 0.83 };
}

function surface(x, angle) {
  const { height, depth, axis } = section(x);
  return vec(x, axis + height * sin(angle), depth * cos(angle));
}

// Derive the normal from the two profile slopes. Averaging the faces of the
// transition triangles would leave radial creases in the reflected light.
function shellNormal(x, angle) {
  if (Math.abs(x) === length) return vec(Math.sign(x),0,0);
  const l = section(x-0.0001), r = section(x+0.0001);
  const slope = (r.height-l.height + (r.axis-l.axis)*sin(angle))/0.0002;
  return vec(-0.83*slope,0.83*sin(angle),cos(angle)).normalize();
}

// Cut rectangular patches out of a continuous oval shell. Each patch has the
// same boundary vertices as the shell and curves inward around a circular bore.
function chamber(model, lightweight) {
  // Both resolutions leave separate patches for each pair of subholes.
  const columns = lightweight ? 64 : 96, rows = lightweight ? 40 : 64, da = tau / rows;
  const angleIndex = x => Math.acos(-x / length) * columns / PI;
  const positions = [], normals = [], shades = [], indices = [];
  function vertex(p, normal, light = 1) {
    positions.push(p.x, p.y, p.z);
    normals.push(normal.x, normal.y, normal.z);
    if (p.y > 0.14) {
      const distance = Math.hypot((p.x-0.209)/0.177,p.z/0.116);
      light *= 0.43 + 0.57*THREE.MathUtils.smoothstep(distance,0.96,1.19);
    }
    shades.push(light, light, light);
    return shades.length / 3 - 1;
  }
  function quad(a,b,c,d) {
    indices.push(a,b,c, a,c,d);
  }
  const grid = Array.from({ length: columns + 1 }, (_, i) => {
    const x = -length * cos(PI * i / columns);
    if (i === 0 || i === columns) return Array(rows).fill(vertex(surface(x,0),shellNormal(x,0)));
    return Array.from({ length: rows }, (_, j) => vertex(surface(x,j*da),shellNormal(x,j*da)));
  });
  const id = (i,j) => grid[i][(j + rows) % rows];
  const cut = new Uint8Array(columns * rows);
  const light = new THREE.MeshBasicMaterial({ vertexColors: true });
  for (const [x, angle, r] of holes) {
    const center = surface(x,angle);
    const along = surface(x+0.0001,angle).sub(surface(x-0.0001,angle)).normalize();
    const normal = shellNormal(x,angle);
    const across = normal.clone().cross(along);
    const pad = r * 1.43, arc = pad / section(x).height;
    const left = Math.floor(angleIndex(x-pad)), right = Math.ceil(angleIndex(x+pad));
    const lo = Math.floor((angle-arc)/da), hi = Math.ceil((angle+arc)/da);
    const edge = [];
    for (let i=left; i<right; i++) {
      for (let j=lo; j<hi; j++) cut[i*rows + (j+rows)%rows] = 1;
      edge.push(id(i,lo));
    }
    for (let j=lo; j<hi; j++) edge.push(id(right,j));
    for (let i=right; i>left; i--) edge.push(id(i,hi));
    for (let j=hi; j>lo; j--) edge.push(id(left,j));

    const angles = edge.map(index => {
      const p = vec().fromArray(positions,3*index).sub(center);
      return Math.atan2(p.dot(across),p.dot(along));
    });
    // Subdivide the lip independently of the shell, especially on the two
    // small subholes. The transition triangles share the existing outer edge.
    const steps = Math.ceil((lightweight ? 24 : 40) / edge.length);
    const rays = angles.flatMap((angle,i) => {
      const arc = (angles[(i+1)%edge.length] - angle + tau) % tau;
      return Array.from({length:steps}, (_,k) => angle + arc*k/steps);
    });
    // Roll the glaze over the lip. The unglazed inside falls into shadow.
    let previous = edge;
    for (const [width, recess, shade, slope] of [[1.29,0,1,0],[1.09,0.035,1.28,0.28],[1,0.11,1.5,1],
      [0.956,0.19,0.20,4],[0.946,0.38,0.026,12],[0.925,0.65,0.003,12]]) {
      const ring = rays.map(a => {
        const radial = along.clone().multiplyScalar(cos(a)).addScaledVector(across,sin(a));
        const p = center.clone().addScaledVector(radial,r*width);
        const cross = section(p.x);
        const theta = Math.atan2((p.y-cross.axis)/cross.height,p.z/cross.depth);
        const shell = surface(p.x,theta);
        const drop = Math.max(0, center.clone().sub(shell).dot(normal));
        const n = shellNormal(p.x,theta).addScaledVector(radial,-slope).normalize();
        return vertex(p.addScaledVector(normal,-drop-r*recess),n,shade);
      });
      for (let i=0; i<ring.length; i++) {
        const j = (i+1) % ring.length;
        const a = previous === edge ? edge[Math.floor(i/steps)] : previous[i];
        const b = previous === edge ? edge[Math.floor(j/steps)] : previous[j];
        if (a === b) indices.push(a,ring[j],ring[i]);
        else quad(a,b,ring[j],ring[i]);
      }
      previous = ring;
    }
    const bottom = vertex(center.clone().addScaledVector(normal,-r*0.78),normal,0.002);
    previous.forEach((v,i) => indices.push(v,previous[(i+1)%previous.length],bottom));

    // A cool light closes over the inside of a hole as the pitch changes.
    const segments = lightweight ? 20 : 32, rings = lightweight ? 4 : 6;
    const disc = new THREE.RingGeometry(0,r*0.946,segments,rings);
    const colors = [];
    for (let i=0; i<disc.attributes.position.count; i++) {
      const edgeLight = (Math.floor(i/(segments+1))/rings)**5;
      colors.push(0.009+0.13*edgeLight,0.07+0.77*edgeLight,0.14+edgeLight);
    }
    disc.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    const cover = model.mesh(disc,light,...center.toArray(),model.root);
    cover.position.addScaledVector(normal,-r*0.29);
    cover.quaternion.setFromUnitVectors(vec(0,0,1),normal);
    model.holes.push({cover,travel:0});
  }
  for (let i=0; i<columns; i++) {
    for (let j=0; j<rows; j++) {
      if (!cut[i*rows+j]) quad(id(i,j),id(i+1,j),id(i+1,j+1),id(i,j+1));
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(shades,3));
  geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
  return geometry;
}

// A small, tileable pigment map, generated once per model. Mipmaps keep the
// flecks stable when the stage camera zooms out.
function porcelain() {
  const size = 128, pixels = new Uint8Array(size*size*4);
  const pattern = new Float32Array(size*size);
  let seed = 79;
  for (const n of [4,8,16,32,64,128]) {
    const values = Float32Array.from({length:n*n}, () => {
      seed = (Math.imul(1664525,seed)+1013904223) >>> 0;
      return seed/4294967296 - 0.5;
    });
    const sample = (x,y) => values[(x%n)+(y%n)*n];
    for (let i=0; i<pattern.length; i++) {
      const u = (i%size)*n/size, v = Math.floor(i/size)*n/size;
      const x = Math.floor(u), y = Math.floor(v), { lerp } = THREE.MathUtils;
      pattern[i] += lerp(lerp(sample(x,y),sample(x+1,y),u-x),
        lerp(sample(x,y+1),sample(x+1,y+1),u-x),v-y) * (4/n)**0.24;
    }
  }
  pattern.forEach((value,i) => {
    pixels.set([25+value*11,93+value*31,162+value*30,255],4*i);
  });
  const map = new THREE.DataTexture(pixels,size,size);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  const glaze = new THREE.MeshStandardMaterial({ map, vertexColors:true, roughness:0.29, metalness:0.085 });
  glaze.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 view = normalize(vViewPosition);
      vec3 r = inverseTransformDirection(reflect(-view,normal),viewMatrix);
      float fresnel = pow(1.0-clamp(dot(view,normal),0.0,1.0),3.0);
      float panel = smoothstep(0.953,1.0,dot(r,normalize(vec3(-0.26,0.85,0.52))));
      float strip = exp(-145.0 * pow(abs(r.y-0.73+0.12*r.x),2.0));
      float bounce = exp(-16.0 * pow(abs(r.y+0.75),2.0));
      vec3 sheen = vec3(0.43,0.78,1.0)*(0.15*fresnel+panel*(0.16+strip*1.15))
        + vec3(0.009,0.046,0.027)*bounce;
      vec3 fired = 0.31*outgoingLight + diffuseColor.rgb*(0.45+0.24*r.y) + sheen*vColor.r;
      outgoingLight = mix(vec3(0.003,0.005,0.009),fired,smoothstep(0.02,0.69,vColor.r));
      #include <opaque_fragment>`);
  };
  return glaze;
}

function ceramic(model, geometry) {
  const points = geometry.attributes.position, uv = [];
  for (let i=0; i<points.count; i++) {
    uv.push(1.54*points.getX(i) + 0.36*points.getZ(i), 1.54*points.getY(i) - 0.8*points.getZ(i));
  }
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  if (!geometry.attributes.color) {
    geometry.setAttribute('color',new THREE.BufferAttribute(new Float32Array(points.count*3).fill(1),3));
  }
  const mesh = model.mesh(geometry,model.glaze,0,0,0);
  mesh.castShadow = true;
  return mesh;
}

// The lower edge of the ferrule follows the actual porcelain surface.
// Its axis leans towards the wide end and the oval narrows at the lip.
function collar(t, a, lift = 0) {
  const rx = 0.102+0.075*(1-t)**1.6, rz = 0.064+0.052*(1-t)**1.6;
  const x = 0.209 + 0.042*t + (rx+lift)*sin(a);
  const z = (rz+lift)*cos(a);
  const base = section(0.209+0.177*sin(a));
  const contact = base.axis + base.height*sqrt(1-(0.116*cos(a)/base.depth)**2);
  const y = 0.205 + 0.176*t - 0.16*rx*sin(a) +
    (contact-0.205+0.16*0.177*sin(a)-0.003)*(1-t)**3;
  return vec(x,y,z);
}

function ferrule(model, lightweight) {
  const silver = satin(0xa4afc0,0.34);
  silver.metalness = 0.62;
  const patina = satin(0x313848,0.57);
  const gold = model.gold;
  gold.emissive.setHex(0xffaa13);
  const points = [], indices = [];
  const bands = [[0,0],[0.016,0.004],[0.037,0.005],[0.052,0.003],[0.066,0],
    [0.14,0],[0.22,0],[0.32,0],[0.43,0],[0.55,0],[0.67,0],[0.78,0],[0.90,0],
    [0.93,0],[0.94,0.004],[0.964,0.005],[0.99,0.004],[1,0],[1,-0.02]];
  const sides = lightweight ? 36 : 56;
  bands.forEach(([t,offset],j) => {
    for (let i=0; i<sides; i++) {
      points.push(...collar(t,i*tau/sides,offset).toArray());
      if (j) {
        const a = (j-1)*sides+i, b = (j-1)*sides+(i+1)%sides;
        indices.push(a,b,b+sides, a,b+sides,a+sides);
      }
    }
  });
  const band = new THREE.BufferGeometry();
  band.setIndex(indices);
  band.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  band.computeVertexNormals();
  model.mesh(band,silver,0,0,0).castShadow = true;

  // Trace raised ridges and recessed channels along the curved collar.
  function trace(path, mat, radius, lift, face = 0) {
    const line = [];
    for (let i=1; i<path.length; i++) {
      const [a,t] = path[i-1], [b,u] = path[i];
      const steps = Math.ceil(Math.hypot(a-b,t-u)*(lightweight ? 8 : 14));
      for (let k=0; k<steps; k++) {
        line.push(collar(t+(u-t)*k/steps, face+a+(b-a)*k/steps,lift));
      }
    }
    const [a,t] = path.at(-1);
    line.push(collar(t,face+a,lift));
    const curve = new THREE.CatmullRomCurve3(line);
    model.mesh(new THREE.TubeGeometry(curve,line.length,radius,lightweight ? 4 : 6),mat,0,0,0);
  }

  for (const face of [0,PI]) {
    for (const side of [-1,1]) {
      for (const line of [
        [[0.104,0.04],[0.104,0.151],[0.59,0.151],[0.09,0.936]],
        [[0.22,0.04],[0.22,0.09],[0.68,0.09],[0.73,0.04]],
        [[0.76,0.04],[0.48,0.64],[0.62,0.76],[0.81,0.04]],
        [[0.37,0.71],[0.48,0.87],[0.49,0.94]],
        [[0.64,0.93],[0.92,0.93],[1.18,0.61],[1.40,0.54],[1.45,0.04]],
        [[0.83,0.88],[0.69,0.80],[0.80,0.68],[0.93,0.79],[0.83,0.88]]
      ]) {
        const path = line.map(([a,t]) => [a*side,t]);
        trace(path,patina,0.0026,0.0002,face);
        trace(path.map(([a,t])=>[a+side*0.03,t]),silver,0.0021,0.002,face);
      }
    }
  }
  const outline = [[0,0.88],[-0.435,0.226],[0.435,0.226],[0,0.88]];
  trace(outline,patina,0.006,0.004);
  trace(outline,silver,0.0036,0.009);

  // Subdivided facets follow the silver ground. Leave the inverted triangle
  // in the middle open so the silver remains visible between the gold inlays.
  const peak = [0,0.802], left = [-0.058,0.28], right = [0.058,0.28];
  const mid = (a,b) => [(a[0]+b[0])/2,(a[1]+b[1])/2];
  const l = mid(peak,left), r = mid(peak,right), foot = mid(left,right);
  for (const corners of [[peak,l,r],[l,left,foot],[r,foot,right]]) {
    const at = ([x,t],lift) => collar(t,Math.asin(x/(0.102+0.075*(1-t)**1.6)),lift);
    const center = corners.reduce(([x,y],[a,b]) => [x+a/3,y+b/3],[0,0]);
    const centre = at(center,0.015);
    const facets = [];
    for (let i=0; i<3; i++) {
      const a = corners[i], b = corners[(i+1)%3];
      const p = at(a,0.009), q = at(b,0.009);
      const u = at(a,0.002), v = at(b,0.002);
      facets.push(p,q,centre, u,v,q, u,q,p);
      model.rod(patina,p,q,0.0018);
    }
    const tile = new THREE.BufferGeometry().setFromPoints(facets);
    tile.computeVertexNormals();
    model.mesh(tile,gold,0,0,0);
  }
}

export class Ocarina3D extends TraditionalWind3D {
  buildBody() {
    const lightweight = this.group.parent.userData.sceneManager?.isMobilePerformanceMode;
    this.glaze = porcelain();
    ceramic(this,chamber(this,lightweight));
    // Fired clay eyelet for the cord, fused into the shoulder.
    ceramic(this,new THREE.TorusGeometry(0.046,0.013,lightweight ? 8 : 12,lightweight ? 28 : 44)
      .translate(0.548,0.145,-0.018));
    ferrule(this, lightweight);

    const mouth = this.node(this.root,0.251,0.381,0);
    mouth.rotation.z = -0.16;
    const profile = [[-0.028,0.101],[0,0.099],[0.039,0.091],[0.086,0.077],
      [0.099,0.072],[0.108,0.064],[0.113,0.054],[0.114,0.042],[0.114,0]];
    const beak = new THREE.LatheGeometry(profile.map(([y,r])=>new THREE.Vector2(r,y)),48);
    ceramic(this,beak.scale(1,1,0.608).rotateZ(-0.16).translate(0.251,0.381,0));
    this.box(this.dark,0,0.114,0,0.092,0.002,0.014,0.001,mouth);
    this.inlet(mouth,0,0.116,0,vec(0,1,0));

    // Voicing window on the back, below the windway.
    const window = surface(0.202,2.51);
    const vent = this.node(this.root,...window.toArray());
    vent.rotation.x = -2.63;
    this.oval(this.dark,0,0,0,0.045,0.031,0.003,vent);
    const outlet = this.outlet(vent,0,0,0,0.033);
    outlet.rotation.x = -1.05;
  }

  animate(dt,strength) {
    super.animate(dt,strength);
    this.root.rotation.set(-0.09-strength*0.06,0.046+sin(this.time)*0.052,-0.115+0.017*cos(this.time));
    this.gold.emissiveIntensity = 0.21+strength*0.63;
  }
}
