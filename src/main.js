/* Стрелка Васильевского острова — 3D сцена на Three.js
   Текстуры: кропы со свободных фото локации + процедурные материалы. */
import * as THREE from 'three';
import { OrbitControls } from '../vendor/OrbitControls.js';

/* ------------------------------------------------------------------ базовое */
const app = document.getElementById('app');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const FOG_COLOR = new THREE.Color(0xdfe9f2);
scene.fog = new THREE.FogExp2(FOG_COLOR, 0.00115);

const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.5, 9000);
camera.position.set(-245, 44, 275);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(8, 8, -75);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.minDistance = 45;
controls.maxDistance = 1700;
controls.maxPolarAngle = 1.53;
controls.autoRotate = true;
controls.autoRotateSpeed = 0.22;
controls.addEventListener('start', () => { controls.autoRotate = false; });

/* ------------------------------------------------------------------ свет */
const SUN_DIR = new THREE.Vector3(-0.55, 0.5, 0.35).normalize();
const sun = new THREE.DirectionalLight(0xfff2e0, 2.6);
sun.position.set(-420, 460, 300);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -450; sun.shadow.camera.right = 450;
sun.shadow.camera.top = 450;  sun.shadow.camera.bottom = -450;
sun.shadow.camera.near = 40;  sun.shadow.camera.far = 1400;
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.6;
scene.add(sun, sun.target);
sun.target.position.set(0, 0, -80);

scene.add(new THREE.HemisphereLight(0xbfd9f2, 0xcfc4b0, 0.85));
scene.add(new THREE.AmbientLight(0xffffff, 0.12));

/* ------------------------------------------------------------------ текстуры */
const manager = new THREE.LoadingManager();
const loader = new THREE.TextureLoader(manager);
const MAX_ANISO = renderer.capabilities.getMaxAnisotropy();

function tx(name, repX = 1, repY = 1) {
  const t = loader.load('textures/' + name);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repX, repY);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = MAX_ANISO;
  return t;
}
function std(tex, opts = {}) {
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.88, metalness: 0.02, ...opts });
}
const rand = (a, b) => a + Math.random() * (b - a);
const pick = arr => arr[(Math.random() * arr.length) | 0];

/* ------------------------------------------------------------------ небо */
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: { sunDir: { value: SUN_DIR } },
  vertexShader: `
    varying vec3 vDir;
    void main(){ vDir = normalize(position);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `
    uniform vec3 sunDir; varying vec3 vDir;
    void main(){
      vec3 d = normalize(vDir);
      float h = d.y;
      vec3 hor = vec3(0.878,0.918,0.949);
      vec3 mid = vec3(0.545,0.714,0.867);
      vec3 top = vec3(0.216,0.447,0.733);
      vec3 col = mix(hor, mid, smoothstep(0.0,0.16,h));
      col = mix(col, top, smoothstep(0.16,0.62,h));
      if(h < 0.0) col = mix(hor, vec3(0.62,0.70,0.76), smoothstep(0.0,-0.25,h));
      float s = max(dot(d, sunDir), 0.0);
      col += vec3(1.0,0.95,0.84) * pow(s, 700.0) * 1.4;
      col += vec3(1.0,0.90,0.74) * pow(s, 16.0) * 0.16;
      gl_FragColor = vec4(col, 1.0);
    }`
});
scene.add(new THREE.Mesh(new THREE.SphereGeometry(4500, 32, 16), skyMat));

/* ------------------------------------------------------------------ вода */
const waterMat = new THREE.ShaderMaterial({
  fog: false,
  uniforms: {
    time: { value: 0 },
    sunDir: { value: SUN_DIR },
    deep: { value: new THREE.Color(0x14304a) },
    shallow: { value: new THREE.Color(0x2c5f78) },
    skyRef: { value: new THREE.Color(0xa8c6de) },
    fogColor: { value: FOG_COLOR },
    fogDensity: { value: scene.fog.density },
  },
  vertexShader: `
    uniform float time;
    varying vec3 vWorld; varying vec3 vN;
    void main(){
      vec3 p = position;
      float t = time;
      float w  = sin(p.x*0.11 + t*1.1)*0.22 + sin(p.y*0.09 - t*1.4)*0.18
               + sin((p.x+p.y)*0.05 + t*0.6)*0.30;
      p.z += w;
      float dx = cos(p.x*0.11 + t*1.1)*0.0242
               + cos((p.x+p.y)*0.05 + t*0.6)*0.015;
      float dy = -cos(p.y*0.09 - t*1.4)*0.0162
               + cos((p.x+p.y)*0.05 + t*0.6)*0.015;
      vN = normalize(vec3(-dx, 1.0, -dy));
      vec4 wp = modelMatrix * vec4(p,1.0);
      vWorld = wp.xyz;
      gl_Position = projectionMatrix * viewMatrix * wp;
    }`,
  fragmentShader: `
    uniform float time, fogDensity;
    uniform vec3 sunDir, deep, shallow, skyRef, fogColor;
    varying vec3 vWorld; varying vec3 vN;
    void main(){
      vec3 N = normalize(vN);
      vec3 V = normalize(cameraPosition - vWorld);
      float fres = pow(1.0 - max(dot(N,V), 0.0), 3.0);
      vec3 col = mix(deep, shallow, clamp(0.35 + N.x*2.0 + N.z*2.0, 0.0, 1.0));
      col = mix(col, skyRef, clamp(fres*1.5, 0.0, 0.86));
      vec3 R = reflect(-sunDir, N);
      float spec = pow(max(dot(R, V), 0.0), 150.0);
      col += vec3(1.0,0.93,0.8) * spec * 1.7;
      float sp = sin(vWorld.x*1.9 + time*2.0) * sin(vWorld.z*1.6 - time*1.7);
      col += sp * 0.016;
      float d = length(vWorld - cameraPosition);
      float f = 1.0 - exp(-fogDensity*fogDensity*d*d);
      col = mix(col, fogColor, clamp(f, 0.0, 1.0));
      gl_FragColor = vec4(col, 1.0);
    }`
});
const water = new THREE.Mesh(new THREE.PlaneGeometry(22000, 22000, 320, 320), waterMat);
water.rotation.x = -Math.PI / 2;
water.position.y = -1.3;
scene.add(water);

/* ------------------------------------------------------------------ земля */
// Контур острова: остриё (0,0), западный берег к северо-западу, восточный к северо-востоку
const islandPts = [
  [-1600, -3000], [1600, -3000],
  [1600, -420], [1100, -520], [700, -380], [430, -215], [280, -110], [140, -42],
  [0, 0],
  [-160, -45], [-320, -105], [-520, -180], [-900, -330], [-1300, -470], [-1600, -560],
];
// береговая линия (для гранитной стенки)
const shoreWest = [[-900, -330], [-520, -180], [-320, -105], [-160, -45], [0, 0]];
const shoreEast = [[0, 0], [140, -42], [280, -110], [430, -215], [700, -380], [1100, -520]];

function flatShape(pts, material, y = 0) {
  const shape = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], -p[1])));
  const geo = new THREE.ShapeGeometry(shape);
  geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, material);
  m.position.y = y;
  m.receiveShadow = true;
  return m;
}

const pavingTex = tx('paving.jpg', 1 / 8, 1 / 8);
const landMat = std(pavingTex, { color: 0xb9b6ae });
scene.add(flatShape(islandPts, landMat));

// земля правого (дворцового) берега
scene.add(flatShape([[-1800, 520], [1800, 520], [1800, 3200], [-1800, 3200]], std(tx('paving.jpg', 1 / 8, 1 / 8), { color: 0xa9aca4 }), 0));

/* ------------------------------------------------------- гранитная набережная */
function shoreWall(pts, { yTop = 0.55, yBot = -2.6, capW = 2.0 } = {}) {
  const g = new THREE.Group();
  const pos = [], uv = [], idx = [];
  let dist = 0;
  const capPos = [], capUV = [], capIdx = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, z0] = pts[i], [x1, z1] = pts[i + 1];
    const seg = Math.hypot(x1 - x0, z1 - z0);
    // внутренняя нормаль (в сторону суши): выбираем по знаку z (суша — север)
    let tx0 = (x1 - x0) / seg, tz0 = (z1 - z0) / seg;
    let nx = tz0, nz = -tx0;               // перпендикуляр
    if (nz > 0) { nx = -nx; nz = -nz; }    // нормаль должна смотреть на север (в сушу)
    const b = i * 4;
    // вертикальная грёзь (4 вершины)
    pos.push(x0, yTop, z0, x0, yBot, z0, x1, yTop, z1, x1, yBot, z1);
    uv.push(dist, yTop, dist, yBot, dist + seg, yTop, dist + seg, yBot);
    idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
    // верхняя площадка
    const c = i * 4;
    capPos.push(x0, yTop, z0, x0 + nx * capW, yTop, z0 + nz * capW,
                x1, yTop, z1, x1 + nx * capW, yTop, z1 + nz * capW);
    capUV.push(0, dist, capW, dist, 0, dist + seg, capW, dist + seg);
    capIdx.push(c, c + 2, c + 1, c + 1, c + 2, c + 3);
    dist += seg;
  }
  const wallGeo = new THREE.BufferGeometry();
  wallGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  wallGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  wallGeo.setIndex(idx); wallGeo.computeVertexNormals();
  const wall = new THREE.Mesh(wallGeo, std(tx('granite.jpg', 1 / 12, 1 / 3.4), { roughness: 0.95 }));
  wall.material.side = THREE.DoubleSide;
  wall.receiveShadow = true; wall.castShadow = true;

  const capGeo = new THREE.BufferGeometry();
  capGeo.setAttribute('position', new THREE.Float32BufferAttribute(capPos, 3));
  capGeo.setAttribute('uv', new THREE.Float32BufferAttribute(capUV, 2));
  capGeo.setIndex(capIdx); capGeo.computeVertexNormals();
  const cap = new THREE.Mesh(capGeo, std(tx('granite_blocks.jpg', 1 / 3, 1 / 3), { roughness: 0.95 }));
  cap.material.side = THREE.DoubleSide;
  cap.receiveShadow = true;

  g.add(wall, cap);
  return g;
}
scene.add(shoreWall(shoreWest));
scene.add(shoreWall(shoreEast));
scene.add(shoreWall([[-1800, 520], [1800, 520]], { capW: 2.5 }));

/* ------------------------------------------------------------------ дорога */
function ribbon(pts, width, y, material) {
  const pos = [], uv = [], idx = [];
  let dist = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x, z] = pts[i];
    let dx, dz;
    if (i === 0) { dx = pts[1][0] - x; dz = pts[1][1] - z; }
    else if (i === pts.length - 1) { dx = x - pts[i - 1][0]; dz = z - pts[i - 1][1]; }
    else { dx = pts[i + 1][0] - pts[i - 1][0]; dz = pts[i + 1][1] - pts[i - 1][1]; }
    const L = Math.hypot(dx, dz); dx /= L; dz /= L;
    const nx = -dz, nz = dx, hw = width / 2;
    if (i > 0) dist += Math.hypot(x - pts[i - 1][0], z - pts[i - 1][1]);
    pos.push(x + nx * hw, y, z + nz * hw, x - nx * hw, y, z - nz * hw);
    uv.push(hw, dist, -hw, dist);
    if (i > 0) {
      const b = (i - 1) * 2;
      idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, material);
  m.material.side = THREE.DoubleSide;
  m.receiveShadow = true;
  return m;
}

// проезжая часть: огибает остриё, отстоит от берега ~48–60 м
const roadPts = [
  [-1300, -540], [-900, -395], [-560, -235], [-360, -158], [-220, -116],
  [-120, -93], [-40, -80], [40, -77], [120, -84], [210, -110],
  [320, -168], [460, -262], [700, -420], [1100, -560],
];
scene.add(ribbon(roadPts, 15, 0.07, std(tx('asphalt.jpg', 1 / 6, 1 / 6), { roughness: 0.95, color: 0x9a9a9e })));

// дорожка вдоль берега (променад) уже — мощение земли; центральная дорожка через газон
scene.add(ribbon([[4, -6], [4, -30], [3, -55], [2, -80]], 5, 0.09,
  std(tx('paving.jpg', 1 / 6, 1 / 6), { color: 0xc4c1b8 })));

/* ------------------------------------------------------------------ газон */
const lawnPts = [
  [-165, -104], [0, -58], [150, -103], [150, -73], [0, -28], [-165, -74],
];
scene.add(flatShape(lawnPts, std(tx('grass.jpg', 1 / 10, 1 / 10), { roughness: 1.0, color: 0x9fbf8a }), 0.05));

/* ------------------------------------------------------------------ деревья */
function makeTrees() {
  const spots = [];
  // вдоль северного края газона
  for (let x = -155; x <= 145; x += 21) {
    const zIn = x < 0 ? 0.28 * x - 64 : -0.3 * x - 64;
    spots.push([x + rand(-3, 3), zIn + rand(-3, 3)]);
  }
  // вдоль берегового края газона
  for (let x = -140; x <= 130; x += 24) {
    const zSh = x < 0 ? 0.28 * x - 34 : -0.3 * x - 34;
    spots.push([x + rand(-3, 3), zSh + rand(-3, 3)]);
  }
  // западный променад
  for (let x = -210; x >= -430; x -= 30) {
    spots.push([x, 0.28 * x - 42 + rand(-4, 4)]);
  }
  const n = spots.length;
  const trunkGeo = new THREE.CylinderGeometry(0.2, 0.26, 2.4, 6);
  const crownGeo = new THREE.BoxGeometry(3.8, 4.6, 3.8);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5a4632, roughness: 1 });
  const crownMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 });
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, n);
  const crowns = new THREE.InstancedMesh(crownGeo, crownMat, n);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3();
  const col = new THREE.Color();
  spots.forEach(([x, z], i) => {
    const s = rand(0.85, 1.25);
    Q.setFromEuler(new THREE.Euler(0, rand(0, Math.PI), 0));
    M.compose(P.set(x, 1.2 * s, z), Q, S.set(s, s, s));
    trunks.setMatrixAt(i, M);
    M.compose(P.set(x, (2.4 + 2.3) * s, z), Q, S.set(s * rand(0.9, 1.1), s, s * rand(0.9, 1.1)));
    crowns.setMatrixAt(i, M);
    col.setHSL(rand(0.26, 0.33), rand(0.4, 0.55), rand(0.24, 0.34));
    crowns.setColorAt(i, col);
  });
  trunks.castShadow = crowns.castShadow = true;
  trunks.receiveShadow = crowns.receiveShadow = true;
  scene.add(trunks, crowns);
}
makeTrees();

/* --------------------------------------------------- фонари, флаги, люди, авто */
function makeLamps() {
  const g = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x2f3438, roughness: 0.7, metalness: 0.5 });
  const bulbMat = new THREE.MeshStandardMaterial({ color: 0xfff4d8, emissive: 0xffe9a8, emissiveIntensity: 0.55, roughness: 0.4 });
  const poleGeo = new THREE.CylinderGeometry(0.11, 0.16, 7, 6);
  const bulbGeo = new THREE.SphereGeometry(0.42, 10, 8);
  const place = (x, z) => {
    const p = new THREE.Mesh(poleGeo, poleMat); p.position.set(x, 3.5, z); p.castShadow = true;
    const b = new THREE.Mesh(bulbGeo, bulbMat); b.position.set(x, 7.2, z);
    g.add(p, b);
  };
  // вдоль дороги
  for (let i = 4; i < roadPts.length - 3; i += 2) {
    const [x, z] = roadPts[i];
    place(x + 9, z + 5);
  }
  // у набережной
  [[-60, -26], [0, -20], [60, -28], [-120, -40], [120, -44]].forEach(p => place(p[0], p[1]));
  scene.add(g);
}
makeLamps();

function makeFlags() {
  const g = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x3a3f44, roughness: 0.6, metalness: 0.6 });
  const flagMat = new THREE.MeshStandardMaterial({ color: 0xc4332a, roughness: 0.9, side: THREE.DoubleSide });
  const poleGeo = new THREE.CylinderGeometry(0.09, 0.12, 9, 6);
  const flagGeo = new THREE.PlaneGeometry(2.7, 1.5);
  const spots = [[-150, -52], [-115, -42], [-80, -33], [-45, -25], [-12, -17],
                 [22, -22], [55, -31], [88, -40], [120, -50], [148, -62],
                 [-30, -95], [10, -93], [50, -93]];
  spots.forEach(([x, z], i) => {
    const p = new THREE.Mesh(poleGeo, poleMat); p.position.set(x, 4.5, z); p.castShadow = true;
    const f = new THREE.Mesh(flagGeo, flagMat);
    f.position.set(x + 1.4, 8.1, z);
    f.rotation.y = 0.45 + Math.sin(i) * 0.3;
    g.add(p, f);
  });
  scene.add(g);
}
makeFlags();

function makePeople() {
  const n = 70;
  const geo = new THREE.CapsuleGeometry(0.26, 0.85, 3, 8);
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 });
  const mesh = new THREE.InstancedMesh(geo, mat, n);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3();
  const col = new THREE.Color();
  const palette = [0x2b2f36, 0x4a3a30, 0x1f3350, 0x5c2f2f, 0x35402f, 0x746a5c, 0x8f3a35, 0x274a44];
  for (let i = 0; i < n; i++) {
    let x, z;
    const r = Math.random();
    if (r < 0.45) { x = rand(-150, 150); z = x < 0 ? 0.28 * x - rand(8, 26) : -0.3 * x - rand(8, 26); }
    else if (r < 0.7) { x = rand(-40, 55); z = rand(-100, -82); }
    else if (r < 0.9) { x = rand(-160, 160); z = rand(-70, -40); }
    else { x = rand(-250, -60); z = rand(-140, -60); }
    Q.setFromEuler(new THREE.Euler(0, rand(0, Math.PI * 2), 0));
    const s = rand(0.92, 1.12);
    M.compose(P.set(x, 0.9 * s, z), Q, S.set(s, s, s));
    mesh.setMatrixAt(i, M);
    col.set(pick(palette));
    mesh.setColorAt(i, col);
  }
  mesh.castShadow = true;
  scene.add(mesh);
}
makePeople();

function makeCars() {
  const g = new THREE.Group();
  const bodyGeo = new THREE.BoxGeometry(4.4, 1.35, 1.95);
  const cabinGeo = new THREE.BoxGeometry(2.3, 0.72, 1.8);
  const colors = [0xdfe3e6, 0x1c1e22, 0x9aa2a8, 0x8f2f2b, 0x27405e, 0x2f4a35, 0xc9c4bb];
  const put = (x, z, yaw, c) => {
    const gr = new THREE.Group();
    const b = new THREE.Mesh(bodyGeo, new THREE.MeshStandardMaterial({ color: c, roughness: 0.45, metalness: 0.35 }));
    b.position.y = 0.85; b.castShadow = true;
    const c2 = new THREE.Mesh(cabinGeo, new THREE.MeshStandardMaterial({ color: 0x222a30, roughness: 0.25, metalness: 0.5 }));
    c2.position.set(-0.2, 1.7, 0); c2.castShadow = true;
    gr.add(b, c2);
    gr.position.set(x, 0, z); gr.rotation.y = yaw;
    g.add(gr);
  };
  // движение по дороге (вдоль касательной)
  const onRoad = [6, 7, 8, 10, 11, 13];
  onRoad.forEach((i, k) => {
    const [x, z] = roadPts[i];
    const [x2, z2] = roadPts[Math.min(i + 1, roadPts.length - 1)];
    const yaw = Math.atan2(-(z2 - z), x2 - x);
    put(x + rand(-3, 3), z + (k % 2 ? 3.5 : -3.5), yaw + (k % 2 ? Math.PI : 0), pick(colors));
  });
  // парковка у Биржи
  for (let k = 0; k < 7; k++) put(60 + k * 6.5, -102 + rand(-1, 1), Math.PI / 2 + rand(-0.05, 0.05), pick(colors));
  scene.add(g);
}
makeCars();

/* ============================================================ ЗДАНИЕ БИРЖИ */
function buildExchange() {
  const g = new THREE.Group();
  const add = (geo, mat, x, y, z) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    g.add(m); return m;
  };
  const granite = std(tx('granite_blocks.jpg', 1 / 4, 1 / 2), { color: 0xbdb6ad, roughness: 0.95 });
  const wall = std(tx('exchange_wall.jpg', 1, 1), { color: 0xf3eee1, roughness: 0.85 });
  const white = new THREE.MeshStandardMaterial({ color: 0xf4f1e8, roughness: 0.8 });
  const roofMat = std(tx('roof_metal.jpg', 1 / 6, 1 / 6), { color: 0xb9bcbe, roughness: 0.75, metalness: 0.25 });

  // стилобат и ступени
  add(new THREE.BoxGeometry(66, 3.5, 42), granite, 0, 1.75, 0);
  add(new THREE.BoxGeometry(46, 1.17, 9), granite, 0, 0.58, 25.5);
  add(new THREE.BoxGeometry(44, 1.17, 6), granite, 0, 1.75, 24.2);
  add(new THREE.BoxGeometry(42, 1.17, 4), granite, 0, 2.92, 23.0);

  // корпус (стены: сайдинг-текстура с арочными окнами)
  wall.map.repeat.set(1, 1);
  add(new THREE.BoxGeometry(60, 15, 36), wall, 0, 11, 0);

  // главный фасад — фото-текстура (колоннада + энтабль)
  const bandTex = tx('exchange_facade.jpg');
  const band = new THREE.Mesh(new THREE.PlaneGeometry(60, 15.5),
    new THREE.MeshStandardMaterial({ map: bandTex, roughness: 0.85 }));
  band.position.set(0, 11.25, 18.07);
  band.receiveShadow = true;
  g.add(band);

  // энтабль по бокам и сзади
  const ent = (w, d, x, z) => add(new THREE.BoxGeometry(w, 1.7, d), white, x, 17.75, z);
  ent(1.5, 37, -30.4, 0); ent(1.5, 37, 30.4, 0); ent(61.5, 1.5, 0, -18.4);

  // колоннада по бокам и заднему фасаду
  const colGeo = new THREE.CylinderGeometry(0.78, 0.95, 13.4, 14);
  const capGeo = new THREE.CylinderGeometry(1.12, 1.12, 0.55, 14);
  const baseGeo = new THREE.CylinderGeometry(1.08, 1.15, 0.5, 14);
  const put = (x, z) => {
    const c = new THREE.Mesh(colGeo, white); c.position.set(x, 10.2, z); c.castShadow = true;
    const cp = new THREE.Mesh(capGeo, white); cp.position.set(x, 16.6, z); cp.castShadow = true;
    const bs = new THREE.Mesh(baseGeo, white); bs.position.set(x, 3.75, z);
    g.add(c, cp, bs);
  };
  for (let i = -2; i <= 2; i++) { put(-31.1, i * 7); put(31.1, i * 7); }
  for (let i = -4; i <= 4; i++) put(i * 6.4, -19.1);
  // передние крайние колонны (по краям фотофасада продолжают ритм)
  put(-27.5, 19.0); put(27.5, 19.0);

  // крыша
  add(new THREE.BoxGeometry(60, 1.6, 36), roofMat, 0, 19.3, 0);
  add(new THREE.BoxGeometry(14, 1.0, 10), roofMat, 0, 20.4, -4);

  // фронтон (призма) + скульптурная группа Нептуна
  const shape = new THREE.Shape([new THREE.Vector2(-17, 0), new THREE.Vector2(17, 0), new THREE.Vector2(0, 7.5)]);
  const ped = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 2.4, bevelEnabled: false }), white);
  ped.position.set(0, 18.5, 16.0);
  ped.castShadow = true;
  g.add(ped);
  const scMat = new THREE.MeshStandardMaterial({ color: 0xb9b4a9, roughness: 0.9 });
  const sc = new THREE.Group();
  const blob = (r, x, y, z, sx = 1, sy = 1, sz = 1) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), scMat);
    m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = true; sc.add(m);
  };
  blob(1.5, 0, 1.6, 0, 1, 1.5, 0.8);       // Нептун
  blob(0.7, 0, 3.4, 0);                    // голова
  blob(1.1, -3.4, 0.9, 0, 1.4, 0.8, 0.7);  // лежащие фигуры
  blob(1.1, 3.4, 0.9, 0, 1.4, 0.8, 0.7);
  blob(0.8, -5.4, 0.6, 0, 1.3, 0.7, 0.7);
  blob(0.8, 5.4, 0.6, 0, 1.3, 0.7, 0.7);
  sc.position.set(0, 19.4, 17.4);
  g.add(sc);

  g.position.set(15, 0, -125);
  g.rotation.y = -0.18;
  return g;
}
scene.add(buildExchange());

/* ======================================================= РОСТРАЛЬНЫЕ КОЛОННЫ */
function buildRostral(x, z) {
  const g = new THREE.Group();
  const add = (geo, mat, px, py, pz) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(px, py, pz);
    m.castShadow = m.receiveShadow = true;
    g.add(m); return m;
  };
  const granite = std(tx('granite_blocks.jpg', 1 / 3, 1 / 2), { color: 0xb8b1a8, roughness: 0.95 });
  const bronze = std(tx('bronze.jpg', 2, 2), { color: 0x51705a, roughness: 0.6, metalness: 0.55 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x272c2b, roughness: 0.6, metalness: 0.5 });
  const marble = new THREE.MeshStandardMaterial({ color: 0xe9e6de, roughness: 0.9 });

  add(new THREE.BoxGeometry(9, 4.5, 9), granite, 0, 2.25, 0);
  add(new THREE.BoxGeometry(6.6, 1.6, 6.6), granite, 0, 5.3, 0);

  // аллегорическая фигура у подножия (стилизация)
  add(new THREE.BoxGeometry(2.1, 1.0, 1.5), marble, 0, 6.3, 3.3);
  const torso = add(new THREE.CapsuleGeometry(0.7, 1.1, 4, 10), marble, 0, 7.4, 3.4);
  torso.rotation.x = 0.25;
  add(new THREE.SphereGeometry(0.45, 10, 8), marble, 0, 8.6, 3.55);
  // носовые части у углов постамента
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + i * Math.PI / 2;
    const pw = new THREE.Mesh(new THREE.BoxGeometry(3.0, 1.1, 1.0), bronze);
    pw.position.set(Math.cos(a) * 4.4, 1.1, Math.sin(a) * 4.4);
    pw.rotation.y = -a;
    pw.castShadow = true;
    g.add(pw);
  }

  // валун-стержень с фото-текстурой (носовые части и якорь — из кадра)
  const shaftTex = tx('rostral_shaft.jpg', 4, 1);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.6, 26, 32, 1, false),
    new THREE.MeshStandardMaterial({ map: shaftTex, roughness: 0.9 }));
  shaft.position.y = 19;
  shaft.castShadow = shaft.receiveShadow = true;
  g.add(shaft);

  // площадка с перилами и жаровней
  add(new THREE.CylinderGeometry(3.5, 3.5, 1.1, 28), dark, 0, 32.55, 0);
  const rail = new THREE.Mesh(new THREE.CylinderGeometry(3.42, 3.42, 1.4, 28, 1, true),
    new THREE.MeshStandardMaterial({ color: 0x22262a, roughness: 0.7, metalness: 0.6, side: THREE.DoubleSide }));
  rail.position.y = 33.8;
  g.add(rail);
  add(new THREE.CylinderGeometry(1.5, 1.1, 1.5, 12), dark, 0, 34.9, 0);
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.75, 2.2, 10),
    new THREE.MeshStandardMaterial({ color: 0xff8c2e, emissive: 0xff7a1a, emissiveIntensity: 1.6, roughness: 0.5 }));
  flame.position.y = 36.7;
  g.add(flame);

  g.position.set(x, 0, z);
  return g;
}
scene.add(buildRostral(-88, -42));
scene.add(buildRostral(95, -34));

/* ==================================================== ЗДАНИЕ ДВЕНАДЦАТИ КОЛЛЕГИЙ */
function buildCollegia() {
  const g = new THREE.Group();
  const redMat = new THREE.MeshStandardMaterial({ color: 0xa8442e, roughness: 0.9 });
  const bayTex = tx('collegia_wall.jpg', 12, 1);
  const bayMat = new THREE.MeshStandardMaterial({ map: bayTex, roughness: 0.9 });
  const endTex = tx('collegia_end.jpg');
  const endMat = new THREE.MeshStandardMaterial({ map: endTex, roughness: 0.9 });
  const roofMat = std(tx('roof_metal.jpg', 1 / 5, 1 / 5), { color: 0x9aa09a, roughness: 0.75, metalness: 0.25 });

  // корпус: [+x, -x, +y, -y, +z, -z]
  const wallBox = new THREE.Mesh(new THREE.BoxGeometry(22, 15, 400),
    [bayMat, bayMat, roofMat, redMat, redMat, redMat]);
  wallBox.position.set(-95, 7.5, -305);
  wallBox.castShadow = wallBox.receiveShadow = true;
  g.add(wallBox);

  // южный торец — фото (фигурный фронтон), слегка уже корпуса, чтобы не растягивать
  const end = new THREE.Mesh(new THREE.PlaneGeometry(10, 19), endMat);
  end.position.set(-95, 9.5, -104.9);
  end.castShadow = true;
  g.add(end);

  // двускатная кровля длиной 400 м
  const tri = new THREE.Shape([new THREE.Vector2(-11, 0), new THREE.Vector2(11, 0), new THREE.Vector2(0, 4.4)]);
  const roof = new THREE.Mesh(new THREE.ExtrudeGeometry(tri, { depth: 400, bevelEnabled: false }), roofMat);
  roof.position.set(-95, 15, -505);
  roof.castShadow = true;
  g.add(roof);

  // белые угловые лопатки южного торца
  const white = new THREE.MeshStandardMaterial({ color: 0xf0ead9, roughness: 0.85 });
  [[-105.6, -104.6], [-84.4, -104.6]].forEach(([px, pz]) => {
    const p = new THREE.Mesh(new THREE.BoxGeometry(1.1, 15, 1.1), white);
    p.position.set(px, 7.5, pz); p.castShadow = true; g.add(p);
  });
  return g;
}
scene.add(buildCollegia());

/* ================================================================ КУНСТКАМЕРА */
function buildKunstkamera() {
  const g = new THREE.Group();
  const wallTex = tx('kunstkamera_wall.jpg', 1.25, 1);
  const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.9 });
  const white = new THREE.MeshStandardMaterial({ color: 0xf3efe2, roughness: 0.85 });
  const roofMat = std(tx('roof_metal.jpg', 1 / 5, 1 / 5), { color: 0x8fa0a6, roughness: 0.7, metalness: 0.3 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(46, 14, 26), wallMat);
  body.position.y = 7; body.castShadow = body.receiveShadow = true;
  g.add(body);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(47, 1.5, 27), roofMat);
  roof.position.y = 14.75; roof.castShadow = true;
  g.add(roof);

  // башня со шаром
  const tower = new THREE.Mesh(new THREE.BoxGeometry(7, 17, 7), wallMat);
  tower.position.set(-16, 8.5, -6); tower.castShadow = true;
  g.add(tower);
  const t2 = new THREE.Mesh(new THREE.BoxGeometry(5.4, 5, 5.4), white);
  t2.position.set(-16, 19.5, -6); t2.castShadow = true;
  g.add(t2);
  const globe = new THREE.Mesh(new THREE.SphereGeometry(2.5, 18, 14),
    new THREE.MeshStandardMaterial({ color: 0xc9b678, roughness: 0.35, metalness: 0.65 }));
  globe.position.set(-16, 23.6, -6); globe.castShadow = true;
  g.add(globe);
  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.35, 2.4, 8),
    new THREE.MeshStandardMaterial({ color: 0x8a8f93, metalness: 0.7, roughness: 0.4 }));
  spire.position.set(-16, 26.6, -6);
  g.add(spire);

  g.position.set(-442, 0, -155);
  g.rotation.y = -0.27;
  return g;
}
scene.add(buildKunstkamera());

/* ====================================================== ЗИМНИЙ ДВОРЕЦ / ИСААКИЙ */
function buildPalaceSide() {
  const g = new THREE.Group();
  const herm = std(tx('hermitage_wall.jpg', 3, 1), { color: 0xffffff, roughness: 0.85 });
  const green = new THREE.MeshStandardMaterial({ color: 0x9dc3ad, roughness: 0.9 });
  const roofMat = std(tx('roof_metal.jpg', 1 / 6, 1 / 6), { color: 0xa9aeb0, roughness: 0.7, metalness: 0.25 });

  const main = new THREE.Mesh(new THREE.BoxGeometry(520, 22, 40), [herm, herm, roofMat, green, herm, herm]);
  main.position.set(0, 11, 0);
  g.add(main);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(524, 2, 44), roofMat);
  roof.position.y = 23;
  g.add(roof);
  const mid = new THREE.Mesh(new THREE.BoxGeometry(72, 26, 46), [herm, herm, roofMat, green, herm, herm]);
  mid.position.set(0, 13, 2);
  g.add(mid);
  [-235, 235].forEach(x => {
    const p = new THREE.Mesh(new THREE.BoxGeometry(54, 25, 44), [herm, herm, roofMat, green, herm, herm]);
    p.position.set(x, 12.5, 2);
    g.add(p);
  });
  g.position.set(-80, 0, 565);
  scene.add(g);

  // Исаакиевский собор (силуэт на горизонте)
  const isa = new THREE.Group();
  const cream = new THREE.MeshStandardMaterial({ color: 0xe8dfc8, roughness: 0.9 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xd0a63c, roughness: 0.32, metalness: 0.75 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(29, 30, 3, 28), cream);
  base.position.y = 1.5; isa.add(base);
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const c = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.5, 12, 8), cream);
    c.position.set(Math.cos(a) * 25, 9, Math.sin(a) * 25);
    isa.add(c);
  }
  const ent = new THREE.Mesh(new THREE.CylinderGeometry(28, 28, 3, 28), cream);
  ent.position.y = 16; isa.add(ent);
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(15, 16, 13, 24), cream);
  drum.position.y = 23.5; isa.add(drum);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(17, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), gold);
  dome.position.y = 30; isa.add(dome);
  const lan = new THREE.Mesh(new THREE.CylinderGeometry(2, 2.6, 5, 10), cream);
  lan.position.y = 48.5; isa.add(lan);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.8, 6, 8), gold);
  tip.position.y = 54; isa.add(tip);
  isa.position.set(545, 0, 545);
  scene.add(isa);
}
buildPalaceSide();

/* ================================================================ МОСТ */
function buildBridge() {
  const g = new THREE.Group();
  const x1 = 200, z1 = -62, x2 = 470, z2 = 440;
  const len = Math.hypot(x2 - x1, z2 - z1);
  const yaw = Math.atan2(-(z2 - z1), x2 - x1);
  const deckMat = std(tx('asphalt.jpg', 1 / 6, 1 / 6), { color: 0xa8abae, roughness: 0.9 });
  const stone = new THREE.MeshStandardMaterial({ color: 0x9b978f, roughness: 0.95 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x565d61, roughness: 0.6, metalness: 0.5 });

  const deck = new THREE.Mesh(new THREE.BoxGeometry(len, 1.8, 22), deckMat);
  deck.castShadow = deck.receiveShadow = true;
  g.add(deck);
  [-10.8, 10.8].forEach(o => {
    const r = new THREE.Mesh(new THREE.BoxGeometry(len, 1.2, 0.4), metal);
    r.position.set(0, 1.5, o);
    g.add(r);
  });
  // опоры
  const nP = 6;
  for (let i = 1; i <= nP; i++) {
    const t = i / (nP + 1);
    const p = new THREE.Mesh(new THREE.BoxGeometry(7, 11, 17), stone);
    p.position.set(-len / 2 + t * len, -4.6, 0);
    p.castShadow = true;
    g.add(p);
    // фонари на мосту
    if (i % 2 === 0) {
      const lp = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 6, 6), metal);
      lp.position.set(-len / 2 + t * len, 4.4, 9.5);
      g.add(lp);
    }
  }
  // устои
  const ab = new THREE.Mesh(new THREE.BoxGeometry(34, 8, 30), stone);
  ab.position.set(-len / 2 + 4, -1.5, 0);
  g.add(ab);

  g.position.set((x1 + x2) / 2, 6.4, (z1 + z2) / 2);
  g.rotation.y = yaw;
  scene.add(g);
}
buildBridge();

/* ==================================================== дальняя застройка */
function cityStrip(z0, x0, x1, count, dz = 140) {
  const palette = [0xd8cfc0, 0xc9b8a8, 0xbcc5d0, 0xd5c9b0, 0xc5cec4, 0xd0c0b5, 0xcdb9a0, 0xc3c9cf];
  const roofPal = [0x8f5a4c, 0x6f757a, 0x7a6a5c, 0x966b58];
  const g = new THREE.Group();
  for (let i = 0; i < count; i++) {
    const w = rand(50, 130), h = rand(13, 27), d = rand(40, 70);
    const x = x0 + (i + rand(0, 0.8)) * (x1 - x0) / count;
    const z = z0 + rand(-dz / 2, dz / 2);
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d),
      new THREE.MeshStandardMaterial({ color: pick(palette), roughness: 0.95 }));
    b.position.set(x, h / 2, z);
    g.add(b);
    const r = new THREE.Mesh(new THREE.BoxGeometry(w + 1.5, 2, d + 1.5),
      new THREE.MeshStandardMaterial({ color: pick(roofPal), roughness: 0.9 }));
    r.position.set(x, h + 1, z);
    g.add(r);
  }
  scene.add(g);
}
cityStrip(-680, -1200, 1000, 16, 160);   // за Коллегиями (север)
cityStrip(700, -1500, 1500, 20, 180);    // Дворцовый берег
cityStrip(-430, 480, 1150, 8, 160);      // восточная часть острова

/* ================================================================= облака */
function makeClouds() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 256;
  const c = cv.getContext('2d');
  for (let i = 0; i < 7; i++) {
    const x = rand(40, 216), y = rand(90, 170), r = rand(34, 74);
    const gr = c.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, 'rgba(255,255,255,0.95)');
    gr.addColorStop(0.6, 'rgba(255,255,255,0.55)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = gr;
    c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const group = new THREE.Group();
  const clouds = [];
  for (let i = 0; i < 14; i++) {
    const m = new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: rand(0.55, 0.9), fog: false, depthWrite: false });
    const s = new THREE.Sprite(m);
    const a = rand(0, Math.PI * 2), r = rand(700, 2600);
    s.position.set(Math.cos(a) * r, rand(320, 780), Math.sin(a) * r);
    s.scale.set(rand(450, 1050), rand(130, 250), 1);
    s.userData.speed = rand(1.5, 5);
    clouds.push(s);
    group.add(s);
  }
  scene.add(group);
  return clouds;
}
const clouds = makeClouds();

/* ================================================================= цикл */
const clock = new THREE.Clock();
let firstFrame = true;

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;
  waterMat.uniforms.time.value = t;
  clouds.forEach(c => {
    c.position.x += c.userData.speed * dt;
    if (c.position.x > 3000) c.position.x = -3000;
  });
  controls.update();
  renderer.render(scene, camera);
  if (firstFrame) {
    firstFrame = false;
    const l = document.getElementById('loader');
    if (l) l.classList.add('done');
    setTimeout(() => l && l.remove(), 900);
  }
}
animate();

manager.onLoad = () => { /* все текстуры загружены */ };
setTimeout(() => {
  const l = document.getElementById('loader');
  if (l && !l.classList.contains('done')) { l.classList.add('done'); setTimeout(() => l.remove(), 900); }
}, 8000);

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});
