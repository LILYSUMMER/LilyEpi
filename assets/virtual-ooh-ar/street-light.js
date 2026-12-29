import * as THREE from 'three';

// Light caught by the pavement. Draw only the footprint, not a mirror pass
// through every piece of the product. The contact core is much sharper than
// the projected shadow, and rotates with the object when viewed from the side.
export function pavement(kind, physical) {
  if (kind === 'woongdee' || (kind === 'zest' && !physical)) return null;
  const mat = new THREE.ShaderMaterial({
    defines: { [kind.toUpperCase()]: 1 },
    uniforms: { time: {value: 0}, turn: {value: 0} },
    transparent: true, depthWrite: false,
    vertexShader: `
      varying vec2 p;
      void main(){
        p = position.xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec2 p;
      uniform float time, turn;
      float gaussian(vec2 q) { return exp(-dot(q,q)); }
      void main() {
        float a = turn;
        #ifdef BLOOM
          a += .16 * sin(time * .59 + .78);
        #endif
        vec2 q = mat2(cos(a), -sin(a), sin(a), cos(a)) * p;
        vec3 ink = vec3(.007,.003,.009);
        float shade;
        #ifdef BLOOM
          // Fan of light refracted through the facets of the flacon.
          float core = gaussian(q / vec2(.45,.29));
          shade = .91*core + .46*gaussian((p-vec2(-.27,.17))/vec2(.85,.48));
          float u = atan(q.x, q.y + .001);
          float caustic = pow(.5 + .5*cos(19.*u + .55*sin(5.*u+time)), 6.);
          float band = gaussian((p-vec2(.14,.57))/vec2(.83,.48));
          float spill = band * (.23 + .35*caustic) * smoothstep(.23,.54,length(q));
          ink = mix(ink, vec3(1.,.37,.09), smoothstep(.04,.45,spill));
          shade += .63 * spill;
        #elif defined(RUNWAY)
          vec2 d = max(abs(q)-vec2(.66,.13),vec2(0.));
          shade = .69*gaussian(d/vec2(.28,.19)) + .41*gaussian(p/vec2(1.18,.61));
          float lane = smoothstep(2.08,3.95,time) * smoothstep(-.83,-.18,cos(turn));
          float width = .13 + .24 * q.y;
          float carpet = (1.-smoothstep(width,width+.16,abs(q.x))) *
            smoothstep(.4,.98,q.y) * (1.-smoothstep(2.25*lane,2.43*lane+.01,q.y));
          shade += .35 * carpet;
          ink.r += .16 * smoothstep(.1,.67,q.y) * lane;
        #else
          shade = .48 * gaussian(p / vec2(.55,.43));
        #endif
        gl_FragColor = vec4(ink, min(shade,.86)*smoothstep(0.,.76,time));
        #include <colorspace_fragment>
      }`,
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(5, 6).rotateX(-Math.PI / 2), mat);
  floor.position.y = kind === 'runway' ? -1.034 : -1.002;
  floor.renderOrder = -5;
  return {root: floor, update(t, yaw) {
    mat.uniforms.time.value = t;
    mat.uniforms.turn.value = yaw;
  }};
}

// The filmed plate and the live camera need different receivers for the
// same light. On the plate the right tower also writes depth: the whale
// crosses its edge on the way out of the avenue. Never occlude a live view
// with invented buildings. Instead let the light fall off in a 3D volume.
export function waterLight(plate, ocean) {
  const root = new THREE.Group();
  const uniforms = {
    time: {value: 0}, ocean: {value: ocean},
    crop: {value: new THREE.Vector2()}, depth: {value: 0},
  };
  const vertex = `
    varying vec2 uvStreet;
    uniform vec2 crop;
    uniform float depth;
    void main(){
      uvStreet = uv;
      #ifdef PLATE
        vec4 clip = projectionMatrix * vec4(0.,0.,-depth,1.);
        gl_Position = vec4(position.xy * crop, clip.z/clip.w, 1.);
      #else
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      #endif
    }`;
  const light = new THREE.ShaderMaterial({
    defines: plate ? {PLATE:1} : {}, uniforms,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
    vertexShader: vertex,
    fragmentShader: `
      varying vec2 uvStreet;
      uniform sampler2D ocean;
      uniform float time;
      void main() {
        vec2 p = uvStreet;
        float t = time;
        float approach = smoothstep(.1,2.65,t);
        float center = mix(.65,.43,approach) + .059 * sin(.72*t);
        float x = p.x - center;
        // The projected pattern tightens towards the vanishing point.
        float street = abs(p.x-.42);
        vec2 wall = vec2(log(.12+street)*.79, (p.y-.12)/(.32+street));
        vec2 flow = texture2D(ocean, wall*.66 + vec2(.014,-.053)*t).rg;
        vec2 wave = texture2D(ocean, wall*.91 + vec2(.043,.017)*t + .028*flow).rg;
        float net = (flow.x + .56*wave.x) * (.21+.79*wave.y);
        float reach = exp(-8.*x*x - 6.*pow(abs(p.y-.59),2.));
        float facade = smoothstep(.05,.17,street);
        float s = (p.x-.47) / (.41+1.-p.y);
        float rays = texture2D(ocean, vec2(.7*s+.013*t,.45+.032*t)).g;
        rays *= rays * smoothstep(.14,.85,p.y) * exp(-9.*s*s);
        float road = 1.-smoothstep(.07,.11,p.y);
        float glint = texture2D(ocean, vec2(1.9*p.x,31.*p.y+.09*t)).g;
        float reflection = exp(-45.*x*x) * glint*glint * road;
        float alpha = (.13+.63*net*facade)*reach + .51*rays + .81*reflection;
        alpha *= smoothstep(0.,.8,t) * (.48+.52*approach);
        #ifndef PLATE
          vec2 boundary = min(p,1.-p);
          alpha *= smoothstep(0.,.22,min(boundary.x,boundary.y));
        #endif
        gl_FragColor = vec4(mix(vec3(.0,.23,.69),vec3(.17,.98,1.),min(1.,net+rays+reflection)),min(.75,alpha));
        #include <colorspace_fragment>
      }`,
  });
  if (plate) {
    const surface = new THREE.PlaneGeometry(2, 2);
    const tower = new THREE.Mesh(surface, new THREE.ShaderMaterial({
      uniforms, defines: {PLATE:1}, vertexShader: vertex, colorWrite: false,
      fragmentShader: `
        varying vec2 uvStreet;
        void main() {
          if (uvStreet.x < .5625 || uvStreet.y < .105) discard;
          gl_FragColor = vec4(0.);
        }`,
    }));
    tower.renderOrder = -9;
    tower.frustumCulled = false;
    const spill = new THREE.Mesh(surface, light);
    spill.frustumCulled = false;
    spill.renderOrder = -8;
    root.add(tower, spill);
  } else {
    // Curl the field of refracted light around the swim path.
    const arc = new THREE.PlaneGeometry(1, 1, 36, 1);
    const pos = arc.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const u = pos.getX(i) * 3.7;
      pos.setXYZ(i, 4.5*Math.sin(u), pos.getY(i)*5.4+.7, -3.3*Math.cos(u));
    }
    const spill = new THREE.Mesh(arc, light);
    spill.renderOrder = -8;
    root.add(spill);
  }
  const eye = new THREE.Vector3();
  return {root, update(t, yaw, camera) {
    uniforms.time.value = t;
    if (!plate) return;
    const ratio = camera.aspect * 9 / 16;
    uniforms.crop.value.set(Math.max(1,1/ratio), Math.max(1,ratio));
    root.getWorldPosition(eye);
    const distance = eye.distanceTo(camera.position);
    uniforms.depth.value = distance + 3.2 * root.getWorldScale(eye).x;
    root.children[0].visible = t < 2.75;
  }};
}
