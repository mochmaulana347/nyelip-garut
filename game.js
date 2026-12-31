import * as THREE from 'three';

// ---------- Konstanta ----------
const LANES = [-4.8, -1.6, 1.6, 4.8];       // 4 lajur searah
const ROAD_W = 16;                            // termasuk bahu jalan
const ROADS = ['Jl. Ahmad Yani','Jl. Ciledug','Alun-Alun Garut','Jl. Siliwangi','Jl. Sudirman','Jl. Papandayan','Jl. Bratayudha','Jl. Guntur','Jl. Bank','Jl. Mandalagiri'];
const SEG = 600;                              // meter per segmen jalan
const CAR_COLORS = [0xd64545,0x3f7fbf,0xf2f2f2,0x2b2f36,0xf5a623,0x37a06b,0x8e5bb5,0xc0c6cc,0x274156,0xe8e3d5];

// ---------- Renderer / Scene ----------
const LOWFX = new URLSearchParams(location.search).has('lowfx');
const renderer = new THREE.WebGLRenderer({ antialias:!LOWFX, powerPreference:'high-performance' });
renderer.setPixelRatio(LOWFX ? 1 : Math.min(devicePixelRatio, 1.75));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = !LOWFX;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
document.getElementById('game').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xf2a56b, 70, 300);

// langit sore gradasi
(function sky(){
  const c = document.createElement('canvas'); c.width = 4; c.height = 512;
  const g = c.getContext('2d'); const gr = g.createLinearGradient(0,0,0,512);
  gr.addColorStop(0,'#2e3a67'); gr.addColorStop(.45,'#7a4a7e'); gr.addColorStop(.72,'#e2703a'); gr.addColorStop(1,'#f7b267');
  g.fillStyle = gr; g.fillRect(0,0,4,512);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  scene.background = tex;
})();

const camera = new THREE.PerspectiveCamera(62, innerWidth/innerHeight, .1, 600);
camera.position.set(0, 3.4, 8);

scene.add(new THREE.HemisphereLight(0xffd9b0, 0x33415e, .95));
const sun = new THREE.DirectionalLight(0xffb36b, 2.1);
sun.position.set(-40, 34, -60);
sun.castShadow = !LOWFX;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = -30; sun.shadow.camera.right = 30;
sun.shadow.camera.top = 40; sun.shadow.camera.bottom = -40;
sun.shadow.camera.far = 180;
scene.add(sun); scene.add(sun.target);

// matahari rendah
const sunBall = new THREE.Mesh(new THREE.CircleGeometry(14, 32),
  new THREE.MeshBasicMaterial({ color:0xffd98a, fog:false }));
sunBall.position.set(-58, 30, -310); scene.add(sunBall);

// gunung Garut di kejauhan (siluet)
const mtnMat = new THREE.MeshBasicMaterial({ color:0x574a72, fog:false });
[[-150,44,150],[-70,58,180],[95,50,165],[175,40,135]].forEach(([x,h,r])=>{
  const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), mtnMat);
  m.position.set(x, h/2 - 4, -320); m.scale.z = .45; scene.add(m);
});

// ---------- Tekstur prosedural ----------
function canvasTex(w, h, draw){
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
const asphaltTex = canvasTex(512, 512, (g,w,h)=>{
  g.fillStyle = '#45484f'; g.fillRect(0,0,w,h);
  for(let i=0;i<5200;i++){ g.fillStyle = `rgba(${140+Math.random()*80|0},${140+Math.random()*80|0},${150+Math.random()*80|0},${Math.random()*.16})`;
    g.fillRect(Math.random()*w, Math.random()*h, 2, 2); }
  // garis tepi bahu jalan
  g.fillStyle = '#e8e8e8';
  const edge = (1.6/ROAD_W)*w;
  g.fillRect(edge-3, 0, 6, h); g.fillRect(w-edge-3, 0, 6, h);
  // marka putus-putus antar lajur
  g.fillStyle = '#f5f5f0';
  for(let k=1;k<4;k++){
    const x = ((1.6 + 3.2*k)/ROAD_W)*w;
    g.fillRect(x-3, 20, 6, 150); g.fillRect(x-3, 320, 6, 150);
  }
});
asphaltTex.wrapS = asphaltTex.wrapT = THREE.RepeatWrapping;
asphaltTex.repeat.set(1, 40);

const sidewalkTex = canvasTex(128,128,(g,w,h)=>{
  g.fillStyle='#8d8578'; g.fillRect(0,0,w,h);
  g.strokeStyle='rgba(0,0,0,.35)'; g.lineWidth=3;
  g.strokeRect(0,0,w,h); g.beginPath(); g.moveTo(0,h/2); g.lineTo(w,h/2); g.stroke();
  for(let i=0;i<500;i++){ g.fillStyle=`rgba(60,55,45,${Math.random()*.25})`; g.fillRect(Math.random()*w,Math.random()*h,2,2); }
});
sidewalkTex.wrapS = sidewalkTex.wrapT = THREE.RepeatWrapping; sidewalkTex.repeat.set(1,90);

function facadeTex(base, sign, signColor){
  return canvasTex(256, 384, (g,w,h)=>{
    g.fillStyle = base; g.fillRect(0,0,w,h);
    for(let i=0;i<900;i++){ g.fillStyle=`rgba(0,0,0,${Math.random()*.08})`; g.fillRect(Math.random()*w,Math.random()*h,3,3); }
    // jendela lantai atas
    for(let r=0;r<3;r++) for(let col=0;col<4;col++){
      const lit = Math.random() < .45;
      g.fillStyle = lit ? '#ffd98a' : '#26303e';
      g.fillRect(18+col*58, 26+r*64, 40, 46);
      g.strokeStyle='rgba(0,0,0,.5)'; g.strokeRect(18+col*58, 26+r*64, 40, 46);
    }
    // papan nama toko
    g.fillStyle = signColor; g.fillRect(6, 228, w-12, 44);
    g.fillStyle = '#fff'; g.font = 'bold 25px sans-serif'; g.textAlign='center'; g.textBaseline='middle';
    g.fillText(sign, w/2, 251);
    // etalase + pintu rolling door
    g.fillStyle = '#1d2733'; g.fillRect(14, 284, 130, 92);
    g.fillStyle = 'rgba(255,217,138,.75)'; g.fillRect(20, 292, 118, 60);
    g.fillStyle = '#9aa3ab'; g.fillRect(158, 284, 84, 92);
    g.strokeStyle='rgba(0,0,0,.45)';
    for(let y=292;y<376;y+=9){ g.beginPath(); g.moveTo(158,y); g.lineTo(242,y); g.stroke(); }
  });
}
const SHOPS = [
  ['#c96f4a','TOKO BERKAH','#14532d'],['#7d8ca3','DODOL GARUT','#7c2d12'],['#b8a88a','WARUNG NASI','#991b1b'],
  ['#5f7a61','APOTEK SEHAT','#065f46'],['#a35d7a','BATIK GARUTAN','#581c87'],['#8892a0','BENGKEL MOTOR','#1e3a8a'],
  ['#c2a15c','KERUPUK DOROKDOK','#92400e'],['#6b7f8e','FOTO COPY','#0f766e'],['#b0715a','SATE MARANGGI','#7f1d1d'],
  ['#7a8b6f','TOKO BANGUNAN','#374151'],['#9a7b9f','SALON CANTIK','#9d174d'],['#5d7a8a','KULIT GARUT','#78350f'],
];
const facadeMats = SHOPS.map(([b,s,c]) => new THREE.MeshLambertMaterial({ map: facadeTex(b,s,c) }));
const roofMat = new THREE.MeshLambertMaterial({ color:0x4a3b33 });
const sideMat = new THREE.MeshLambertMaterial({ color:0x9c9186 });

// ---------- Jalan & lingkungan ----------
const road = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_W, 420),
  new THREE.MeshStandardMaterial({ map:asphaltTex, roughness:.94 }));
road.rotation.x = -Math.PI/2; road.position.set(0, 0, -180); road.receiveShadow = true; scene.add(road);

// jalan arah berlawanan (visual)
const oppTex = asphaltTex.clone(); oppTex.needsUpdate = true;
const oppRoad = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_W, 420),
  new THREE.MeshStandardMaterial({ map:oppTex, roughness:.94 }));
oppRoad.rotation.x = -Math.PI/2; oppRoad.position.set(-19.5, -.01, -180); oppRoad.receiveShadow = true; scene.add(oppRoad);

// median + trotoar
function strip(x, w, mat, y=0.02){
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 420), mat);
  m.rotation.x = -Math.PI/2; m.position.set(x, y, -180); m.receiveShadow = true; scene.add(m); return m;
}
strip(9.4, 2.8, new THREE.MeshStandardMaterial({ map:sidewalkTex, roughness:1 }));
strip(-9.4, 2.8, new THREE.MeshStandardMaterial({ map:sidewalkTex, roughness:1 }));
strip(-30.9, 2.8, new THREE.MeshStandardMaterial({ map:sidewalkTex, roughness:1 }));
const median = new THREE.Mesh(new THREE.BoxGeometry(1.1, .55, 420),
  new THREE.MeshLambertMaterial({ color:0x5d6b52 }));
median.position.set(-9.9, .27, -180); scene.add(median);
// tanah dasar jauh
const ground = new THREE.Mesh(new THREE.PlaneGeometry(700, 500),
  new THREE.MeshLambertMaterial({ color:0x55604c }));
ground.rotation.x = -Math.PI/2; ground.position.set(0,-.06,-200); scene.add(ground);

// ruko kiri-kanan, didaur ulang
const buildings = [];
const bGeo = new THREE.BoxGeometry(9, 11, 10);
for(let i=0;i<44;i++){
  const side = i % 2 === 0 ? 1 : -1;
  const hScale = .8 + Math.random()*.9;
  const mats = [sideMat, sideMat, roofMat, roofMat, facadeMats[i % facadeMats.length], sideMat];
  const b = new THREE.Mesh(bGeo, mats);
  b.scale.y = hScale;
  const x = side > 0 ? 15.6 : -35.6;
  b.position.set(x, 5.5*hScale, 20 - Math.floor(i/2)*17);
  b.rotation.y = side > 0 ? -Math.PI/2 : Math.PI/2;
  b.receiveShadow = true;
  scene.add(b); buildings.push(b);
}
// pohon + lampu jalan
const trunkMat = new THREE.MeshLambertMaterial({ color:0x5a4230 });
const leafMat = new THREE.MeshLambertMaterial({ color:0x3f6b35 });
const poleMat = new THREE.MeshLambertMaterial({ color:0x3a3f46 });
const lampMat = new THREE.MeshBasicMaterial({ color:0xffe2a0 });
const props = [];
for(let i=0;i<36;i++){
  const g = new THREE.Group();
  const side = i % 2 === 0 ? 1 : -1;
  if(i % 3 === 2){ // lampu
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(.07,.09,6.4,6), poleMat);
    pole.position.y = 3.2; g.add(pole);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.7,.09,.09), poleMat);
    arm.position.set(-side*.8, 6.35, 0); g.add(arm);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(.17,10,8), lampMat);
    bulb.position.set(-side*1.55, 6.22, 0); g.add(bulb);
  } else { // pohon
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(.13,.2,2.4,6), trunkMat);
    trunk.position.y = 1.2; trunk.castShadow = true; g.add(trunk);
    for(let k=0;k<3;k++){
      const blob = new THREE.Mesh(new THREE.IcosahedronGeometry(1.15-k*.22, 1), leafMat);
      blob.position.set((Math.random()-.5)*.7, 3+k*.75, (Math.random()-.5)*.7);
      blob.castShadow = true; g.add(blob);
    }
  }
  g.position.set(side > 0 ? 9.6 : -9.6, 0, 16 - Math.floor(i/2)*21);
  scene.add(g); props.push(g);
}

// papan nama jalan (gantry) yang mendekat tiap segmen
const gantry = new THREE.Group();
const gantryTexC = document.createElement('canvas'); gantryTexC.width = 1024; gantryTexC.height = 160;
const gantryTex = new THREE.CanvasTexture(gantryTexC); gantryTex.colorSpace = THREE.SRGBColorSpace;
function drawGantry(name){
  const g = gantryTexC.getContext('2d');
  g.fillStyle = '#0a5c2e'; g.fillRect(0,0,1024,160);
  g.strokeStyle = '#fff'; g.lineWidth = 8; g.strokeRect(8,8,1008,144);
  g.fillStyle = '#fff'; g.font = 'bold 76px sans-serif'; g.textAlign='center'; g.textBaseline='middle';
  g.fillText(name.toUpperCase(), 512, 84);
  gantryTex.needsUpdate = true;
}
{
  const board = new THREE.Mesh(new THREE.BoxGeometry(13.5, 2.1, .18),
    [poleMat,poleMat,poleMat,poleMat,new THREE.MeshBasicMaterial({ map:gantryTex }),poleMat]);
  board.position.y = 6.6; gantry.add(board);
  [-8.3, 8.3].forEach(x=>{
    const post = new THREE.Mesh(new THREE.CylinderGeometry(.14,.14,6.6,8), poleMat);
    post.position.set(x, 3.3, 0); post.castShadow = true; gantry.add(post);
  });
  scene.add(gantry);
}

// ---------- Kendaraan ----------
const glassMat = new THREE.MeshStandardMaterial({ color:0x18222e, roughness:.15, metalness:.6 });
const tyreMat = new THREE.MeshLambertMaterial({ color:0x15171a });
const hubMat = new THREE.MeshStandardMaterial({ color:0xc8ccd2, roughness:.35, metalness:.7 });
const headMat = new THREE.MeshBasicMaterial({ color:0xfff3c4 });
function wheel(r=.34, w=.24){
  const g = new THREE.Group();
  const t = new THREE.Mesh(new THREE.CylinderGeometry(r,r,w,18), tyreMat);
  t.rotation.z = Math.PI/2; t.castShadow = true; g.add(t);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(r*.55,r*.55,w+.02,12), hubMat);
  hub.rotation.z = Math.PI/2; g.add(hub);
  return g;
}
function box(w,h,d,mat,x=0,y=0,z=0){
  const m = new THREE.Mesh(new THREE.BoxGeometry(w,h,d), mat);
  m.position.set(x,y,z); m.castShadow = true; return m;
}
function makeCar(color){
  const g = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color, roughness:.32, metalness:.45 });
  g.add(box(1.86,.62,4.3,paint,0,.62,0));                    // bodi bawah
  g.add(box(1.7,.55,2.15,glassMat,0,1.18,.12));              // kabin kaca
  g.add(box(1.74,.09,2.3,paint,0,1.5,.12));                  // atap
  g.add(box(1.9,.28,.3,new THREE.MeshLambertMaterial({color:0x22262c}),0,.38,2.12));  // bemper belakang
  g.add(box(1.9,.28,.3,new THREE.MeshLambertMaterial({color:0x22262c}),0,.38,-2.12));
  const tailMat = new THREE.MeshBasicMaterial({ color:0xff2a1e });
  [-.62,.62].forEach(x=>{
    g.add(box(.44,.17,.06,tailMat,x,.78,2.16));
    g.add(box(.44,.17,.06,headMat,x,.78,-2.16));
    const mir = box(.1,.16,.22,paint,x*1.62,1.12,-.85); g.add(mir);
  });
  g.add(box(.62,.17,.04,new THREE.MeshBasicMaterial({color:0xf5f5f5}),0,.5,2.28)); // plat
  [[-.82,1.42],[.82,1.42],[-.82,-1.42],[.82,-1.42]].forEach(([x,z])=>{
    const w = wheel(); w.position.set(x,.34,z); g.add(w);
  });
  g.userData.tailMat = tailMat; g.userData.len = 4.3; g.userData.wid = 1.9;
  return g;
}
function makeAngkot(){
  const g = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color:0x2e8b6e, roughness:.4, metalness:.3 });
  g.add(box(1.95,1.55,4.5,paint,0,1.15,0));
  g.add(box(1.97,.5,4.52,glassMat,0,1.55,0));                // pita kaca
  g.add(box(1.99,.34,4.52,new THREE.MeshLambertMaterial({color:0xf7c948}),0,.72,0)); // strip kuning
  g.add(box(2,.1,4.6,new THREE.MeshLambertMaterial({color:0xe8e8e8}),0,1.98,0));
  g.add(box(.9,.3,.08,new THREE.MeshBasicMaterial({color:0xff8c1a}),0,2.2,-1.6)); // papan trayek
  const tailMat = new THREE.MeshBasicMaterial({ color:0xff2a1e });
  [-.68,.68].forEach(x=>{
    g.add(box(.36,.3,.06,tailMat,x,.95,2.27));
    g.add(box(.4,.3,.06,headMat,x,.95,-2.27));
  });
  [[-.85,1.5],[.85,1.5],[-.85,-1.5],[.85,-1.5]].forEach(([x,z])=>{
    const w = wheel(.36); w.position.set(x,.36,z); g.add(w);
  });
  g.userData.tailMat = tailMat; g.userData.len = 4.5; g.userData.wid = 2.0;
  return g;
}
function makeTruck(){
  const g = new THREE.Group();
  const cab = new THREE.MeshStandardMaterial({ color:0x37506b, roughness:.4, metalness:.35 });
  g.add(box(2.1,1.7,1.7,cab,0,1.25,-2.5));
  g.add(box(1.95,.7,.08,glassMat,0,1.62,-3.36));
  const cargoTex = canvasTex(256,256,(c,w,h)=>{
    c.fillStyle='#e6e1d4'; c.fillRect(0,0,w,h);
    c.fillStyle='#14532d'; c.font='bold 44px sans-serif'; c.textAlign='center';
    c.fillText('GARUT', w/2, 110); c.font='bold 30px sans-serif'; c.fillStyle='#b3541e';
    c.fillText('DODOL • KULIT', w/2, 160);
  });
  const cargoSide = new THREE.MeshLambertMaterial({ map:cargoTex });
  const cargoPlain = new THREE.MeshLambertMaterial({ color:0xd9d2c2 });
  const cargo = new THREE.Mesh(new THREE.BoxGeometry(2.25,2.3,4.6),
    [cargoSide,cargoSide,cargoPlain,cargoPlain,cargoPlain,cargoPlain]);
  cargo.position.set(0,1.7,.75); cargo.castShadow = true; g.add(cargo);
  const tailMat = new THREE.MeshBasicMaterial({ color:0xff2a1e });
  [-.85,.85].forEach(x=>{
    g.add(box(.3,.36,.06,tailMat,x,.75,3.07));
    g.add(box(.42,.3,.06,headMat,x,.85,-3.37));
  });
  [[-.92,2.2],[.92,2.2],[-.92,.9],[.92,.9],[-.92,-2.6],[.92,-2.6]].forEach(([x,z])=>{
    const w = wheel(.44,.3); w.position.set(x,.44,z); g.add(w);
  });
  g.userData.tailMat = tailMat; g.userData.len = 6.9; g.userData.wid = 2.25;
  return g;
}
function makeBikeNPC(color){
  const g = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color, roughness:.35, metalness:.4 });
  const w1 = wheel(.31,.1); w1.position.set(0,.31,-.72); g.add(w1);
  const w2 = wheel(.31,.1); w2.position.set(0,.31,.72); g.add(w2);
  g.add(box(.34,.42,1.25,paint,0,.62,.05));
  g.add(box(.4,.16,.62,new THREE.MeshLambertMaterial({color:0x1c1e22}),0,.88,.32)); // jok
  const jacket = new THREE.MeshLambertMaterial({ color:[0x374151,0x7c2d12,0x14532d,0x1e3a8a][Math.random()*4|0] });
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(.24,.5,4,10), jacket);
  torso.position.set(0,1.28,.18); torso.rotation.x = .28; torso.castShadow = true; g.add(torso);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(.21,16,12),
    new THREE.MeshStandardMaterial({ color, roughness:.25, metalness:.3 }));
  helmet.position.set(0,1.78,-.02); helmet.castShadow = true; g.add(helmet);
  [-1,1].forEach(s=>{
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(.075,.42,3,8), jacket);
    arm.position.set(s*.3,1.22,-.28); arm.rotation.set(.9,0,s*.5); g.add(arm);
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(.09,.4,3,8),
      new THREE.MeshLambertMaterial({ color:0x2b3442 }));
    leg.position.set(s*.22,.62,.05); leg.rotation.x = 1.15; g.add(leg);
  });
  const tailMat = new THREE.MeshBasicMaterial({ color:0xff2a1e });
  g.add(box(.2,.1,.05,tailMat,0,.78,.86));
  g.userData.tailMat = tailMat; g.userData.len = 1.9; g.userData.wid = .7;
  return g;
}

// motor pemain (lebih detail, dilihat dari belakang)
const player = new THREE.Group();
let playerTail;
{
  const paint = new THREE.MeshStandardMaterial({ color:0xd7263d, roughness:.25, metalness:.5 });
  const dark = new THREE.MeshLambertMaterial({ color:0x1c1e22 });
  const w1 = wheel(.33,.12); w1.position.set(0,.33,-.78); player.add(w1);
  const w2 = wheel(.33,.15); w2.position.set(0,.33,.78); player.add(w2);
  player.add(box(.4,.5,1.5,paint,0,.66,.02));                       // bodi
  const nose = box(.44,.55,.5,paint,0,.82,-.72); nose.rotation.x = -.35; player.add(nose);
  player.add(box(.46,.15,.75,dark,0,.95,.38));                      // jok
  player.add(box(.5,.34,.1,dark,0,1.12,-.66));                      // windshield
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(.035,.035,.78,8), hubMat);
  bar.rotation.z = Math.PI/2; bar.position.set(0,1.12,-.58); player.add(bar);
  [-1,1].forEach(s=>{
    player.add(box(.06,.2,.06,dark,s*.36,1.28,-.6));
    player.add(box(.2,.13,.04,glassMat,s*.4,1.42,-.6));             // spion
    const exh = new THREE.Mesh(new THREE.CylinderGeometry(.07,.09,.62,10), hubMat);
    exh.rotation.x = Math.PI/2; exh.position.set(s*.3,.42,.62); player.add(exh);
  });
  playerTail = new THREE.MeshBasicMaterial({ color:0xff2a1e });
  player.add(box(.3,.12,.06,playerTail,0,.82,.92));
  const plateTex = canvasTex(256,96,(g,w,h)=>{
    g.fillStyle='#111'; g.fillRect(0,0,w,h); g.fillStyle='#fff';
    g.font='bold 52px sans-serif'; g.textAlign='center'; g.textBaseline='middle';
    g.fillText('Z 1234 GA', w/2, h/2+2);
  });
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(.52,.2),
    new THREE.MeshBasicMaterial({ map:plateTex }));
  plate.position.set(0,.58,.94); player.add(plate);
  // pengendara
  const jacket = new THREE.MeshStandardMaterial({ color:0x16324f, roughness:.7 });
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(.27,.55,4,12), jacket);
  torso.position.set(0,1.42,.2); torso.rotation.x = .3; torso.castShadow = true; player.add(torso);
  const stripe = box(.56,.12,.06,new THREE.MeshBasicMaterial({color:0xffd23f}),0,1.5,.52);
  stripe.rotation.x = .3; player.add(stripe);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(.235,20,14),
    new THREE.MeshStandardMaterial({ color:0xf5f5f5, roughness:.18, metalness:.25 }));
  helmet.position.set(0,1.98,-.02); helmet.castShadow = true; player.add(helmet);
  const visor = box(.34,.13,.05,glassMat,0,2.0,-.22); player.add(visor);
  [-1,1].forEach(s=>{
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(.085,.46,3,8), jacket);
    arm.position.set(s*.34,1.38,-.3); arm.rotation.set(.95,0,s*.45); arm.castShadow = true; player.add(arm);
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(.1,.44,3,8),
      new THREE.MeshLambertMaterial({ color:0x27324a }));
    leg.position.set(s*.25,.72,.08); leg.rotation.x = 1.2; player.add(leg);
    player.add(box(.14,.1,.34,dark,s*.27,.38,-.18));                // sepatu
  });
  player.position.set(0,0,0);
  scene.add(player);
}

// ---------- Audio sederhana ----------
let audioCtx = null, engineOsc = null, engineGain = null, muted = false;
function initAudio(){
  if(audioCtx) return;
  try{
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    engineOsc = audioCtx.createOscillator(); engineOsc.type = 'sawtooth';
    const filt = audioCtx.createBiquadFilter(); filt.type='lowpass'; filt.frequency.value = 420;
    engineGain = audioCtx.createGain(); engineGain.gain.value = 0;
    engineOsc.connect(filt).connect(engineGain).connect(audioCtx.destination);
    engineOsc.start();
  }catch(e){ /* tanpa audio */ }
}
function beep(freq, dur=.14, type='square', vol=.12){
  if(!audioCtx || muted) return;
  const o = audioCtx.createOscillator(), g = audioCtx.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(vol, audioCtx.currentTime);
  g.gain.exponentialRampToValueAtTime(.001, audioCtx.currentTime + dur);
  o.connect(g).connect(audioCtx.destination); o.start(); o.stop(audioCtx.currentTime + dur);
}
function honk(){ beep(392,.22,'square',.14); beep(494,.22,'square',.1); }
document.getElementById('mute').addEventListener('click', e=>{
  muted = !muted; e.currentTarget.textContent = muted ? '🔇' : '🔊';
  if(engineGain) engineGain.gain.value = 0;
});

// ---------- State game ----------
const $ = id => document.getElementById(id);
const G = {
  state:'menu', score:0, combo:0, comboTimer:0, lives:3,
  speed:0, dist:0, x:0, vx:0, invuln:0, shake:0, time:0,
  best: +(localStorage.getItem('nyelip-garut-best') || 0),
  nearMisses:0, topCombo:0,
};
let traffic = [];       // {mesh,lane,x,z,speed,target,len,wid,passed}
let oppTraffic = [];
const keys = {};
let touchGas = false, touchRem = false, steerTarget = null;

function roadName(){ return ROADS[Math.floor(G.dist/SEG) % ROADS.length]; }
function showBest(){
  $('menu-best').textContent = G.best ? `Skor terbaik: ${G.best.toLocaleString('id-ID')}` : '';
}
showBest();

function spawnVehicle(zForce){
  const lane = Math.random()*4|0;
  const z = zForce !== undefined ? zForce : -230 - Math.random()*40;
  for(const v of traffic) if(v.lane === lane && Math.abs(v.z - z) < 16) return null;
  const r = Math.random();
  let mesh, target;
  // gelombang macet: sebagian platoon pelan, sebagian mengalir
  const wave = Math.sin((G.dist - z) / 260) > .25;
  if(r < .52){ mesh = makeCar(CAR_COLORS[Math.random()*CAR_COLORS.length|0]); target = wave ? 6+Math.random()*3.5 : 11+Math.random()*5; }
  else if(r < .68){ mesh = makeAngkot(); target = wave ? 5+Math.random()*3 : 9+Math.random()*3.5; }
  else if(r < .78){ mesh = makeTruck(); target = wave ? 5.5+Math.random()*2.5 : 9.5+Math.random()*3; }
  else { mesh = makeBikeNPC(CAR_COLORS[Math.random()*CAR_COLORS.length|0]); target = wave ? 8+Math.random()*4 : 13+Math.random()*6; }
  const x = LANES[lane] + (mesh.userData.wid < 1 ? (Math.random()-.5)*1.4 : (Math.random()-.5)*.3);
  mesh.position.set(x, 0, z);
  scene.add(mesh);
  const v = { mesh, lane, x, z, speed:target, target, len:mesh.userData.len, wid:mesh.userData.wid, passed:false, honked:false };
  traffic.push(v);
  return v;
}
function spawnOpp(){
  const laneX = [-24.3,-21.1,-17.9,-14.7][Math.random()*4|0];
  const mesh = Math.random() < .8 ? makeCar(CAR_COLORS[Math.random()*CAR_COLORS.length|0]) : makeAngkot();
  mesh.rotation.y = Math.PI;
  mesh.position.set(laneX, 0, -260 - Math.random()*60);
  scene.add(mesh);
  oppTraffic.push({ mesh, speed: 11 + Math.random()*7 });
}
function clearTraffic(){
  traffic.forEach(v => scene.remove(v.mesh)); traffic = [];
  oppTraffic.forEach(v => scene.remove(v.mesh)); oppTraffic = [];
}

function popup(text, color='#ffd23f'){
  const el = $('popup'); el.textContent = text; el.style.color = color; el.style.opacity = 1;
  clearTimeout(popup._t); popup._t = setTimeout(()=> el.style.opacity = 0, 850);
}
let lastRoad = '';
function bannerRoad(name){
  const el = $('roadbanner'); el.textContent = '📍 ' + name; el.style.opacity = 1;
  clearTimeout(bannerRoad._t); bannerRoad._t = setTimeout(()=> el.style.opacity = 0, 2200);
}

function startGame(){
  initAudio(); if(audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  clearTraffic();
  Object.assign(G, { state:'playing', score:0, combo:0, comboTimer:0, lives:3,
    speed:11, dist:0, x:0, vx:0, invuln:0, shake:0, nearMisses:0, topCombo:0 });
  lastRoad = roadName(); drawGantry(ROADS[1]);
  // lalu lintas awal supaya langsung terasa macetnya
  for(let z=-40; z>-245; z-=12+Math.random()*9){ spawnVehicle(z - Math.random()*5); if(Math.random()<.55) spawnVehicle(z - Math.random()*5); }
  for(let i=0;i<7;i++) spawnOpp();
  $('menu').style.display = 'none'; $('gameover').style.display = 'none';
  bannerRoad(roadName());
}
function gameOver(){
  G.state = 'over';
  if(G.score > G.best){ G.best = G.score; localStorage.setItem('nyelip-garut-best', G.best); }
  $('finalscore').textContent = G.score.toLocaleString('id-ID');
  $('finaldetail').innerHTML = `Jarak ${(G.dist/1000).toFixed(2)} km • ${G.nearMisses} kali nyalip mepet • kombo tertinggi x${Math.max(1,G.topCombo)}<br>Sampai di <b>${roadName()}</b>`;
  $('over-best').textContent = `Skor terbaik: ${G.best.toLocaleString('id-ID')}`;
  $('gameover').style.display = 'flex';
  if(engineGain) engineGain.gain.value = 0;
}
$('btn-start').addEventListener('click', startGame);
$('btn-restart').addEventListener('click', startGame);

// ---------- Input ----------
addEventListener('keydown', e=>{
  keys[e.code] = true;
  if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code)) e.preventDefault();
  if(e.code === 'KeyH' && G.state === 'playing') honk();
  if((e.code === 'Enter' || e.code === 'Space') && G.state !== 'playing') startGame();
});
addEventListener('keyup', e=> keys[e.code] = false);

let touchStartX = null, touchStartPlayerX = 0;
addEventListener('touchstart', e=>{
  document.body.classList.add('touch');
  for(const t of e.changedTouches){
    if(t.target.closest('.touchbtn,button,.overlay')) continue;
    touchStartX = t.clientX; touchStartPlayerX = G.x;
  }
}, { passive:true });
addEventListener('touchmove', e=>{
  if(touchStartX === null) return;
  for(const t of e.changedTouches){
    const dx = (t.clientX - touchStartX) / innerWidth;   // geser layar -> pindah lajur
    steerTarget = THREE.MathUtils.clamp(touchStartPlayerX + dx * 13, -6.1, 6.1);
  }
  e.preventDefault();
}, { passive:false });
addEventListener('touchend', ()=>{ touchStartX = null; steerTarget = null; });
function bindBtn(id, set){
  const el = $(id);
  const on = e=>{ e.preventDefault(); set(true); el.classList.add('on'); };
  const off = e=>{ e.preventDefault(); set(false); el.classList.remove('on'); };
  el.addEventListener('touchstart', on, { passive:false });
  el.addEventListener('touchend', off, { passive:false });
  el.addEventListener('mousedown', on); el.addEventListener('mouseup', off); el.addEventListener('mouseleave', off);
}
bindBtn('btn-gas', v => touchGas = v);
bindBtn('btn-rem', v => touchRem = v);
addEventListener('resize', ()=>{
  camera.aspect = innerWidth/innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

// ---------- Simulasi ----------
function step(dt){
  G.time += dt;
  const playing = G.state === 'playing';

  // kecepatan pemain
  if(playing){
    const gas = keys.ArrowUp || keys.KeyW || touchGas;
    const rem = keys.ArrowDown || keys.KeyS || touchRem;
    if(gas) G.speed += 9.5*dt;
    else if(rem) G.speed -= 16*dt;
    else G.speed += (13.5 - G.speed) * .35*dt;          // gas santai otomatis
    G.speed = THREE.MathUtils.clamp(G.speed, 0, 33);
    G.dist += G.speed*dt;
    G.score += G.speed*dt*1.2;
  } else {
    G.speed += ((G.state==='menu' ? 9 : 0) - G.speed) * dt;  // menu: jalan pelan di latar
    G.dist += G.speed*dt;
  }

  // kemudi halus + miring
  let steer = 0;
  if(playing){
    if(keys.ArrowLeft || keys.KeyA) steer -= 1;
    if(keys.ArrowRight || keys.KeyD) steer += 1;
  }
  const latSpeed = 7.5 + G.speed*.16;
  if(steerTarget !== null && playing){
    const want = THREE.MathUtils.clamp((steerTarget - G.x) * 6, -latSpeed, latSpeed);
    G.vx += (want - G.vx) * Math.min(1, dt*10);
  } else {
    G.vx += (steer*latSpeed - G.vx) * Math.min(1, dt*7);
  }
  G.x = THREE.MathUtils.clamp(G.x + G.vx*dt, -6.15, 6.15);
  player.position.x = G.x;
  player.rotation.z = THREE.MathUtils.lerp(player.rotation.z, -G.vx*.045, Math.min(1,dt*8));
  player.rotation.y = -G.vx*.02;
  player.position.y = Math.abs(Math.sin(G.time*22))*.012*(G.speed/20);
  player.visible = !(G.invuln > 0 && (G.time*10|0) % 2 === 0);
  if(G.invuln > 0) G.invuln -= dt;
  playerTail.color.setHex((keys.ArrowDown || keys.KeyS || touchRem) ? 0xff6a5e : 0xc2140a);

  // kombo kedaluwarsa
  if(G.comboTimer > 0){ G.comboTimer -= dt; if(G.comboTimer <= 0) G.combo = 0; }

  // lalu lintas searah
  const density = 19 + Math.min(9, G.dist/900);
  if(traffic.length < density && Math.random() < dt*3.2) spawnVehicle();
  for(let i=traffic.length-1;i>=0;i--){
    const v = traffic[i];
    // jaga jarak ke kendaraan di depan (z lebih kecil = di depan)
    let want = v.target;
    for(const o of traffic){
      if(o === v || o.lane !== v.lane) continue;
      const gap = v.z - o.z;
      if(gap > 0 && gap < (v.len+o.len)/2 + 7) want = Math.min(want, Math.max(0, o.speed - (7-gap)*.4));
    }
    const braking = want < v.speed - .4;
    v.speed += THREE.MathUtils.clamp(want - v.speed, -7*dt, 2.2*dt);
    v.mesh.userData.tailMat.color.setHex(braking ? 0xff5a4e : 0xb01008);
    const prevZ = v.z;
    v.z += (G.speed - v.speed) * dt;
    v.mesh.position.z = v.z;
    v.mesh.position.x = v.x + Math.sin(G.time*.7 + i)*.03;

    if(playing){
      const dx = Math.abs(v.x - G.x);
      // tabrakan
      if(G.invuln <= 0 && Math.abs(v.z) < v.len/2 + .85 && dx < v.wid/2 + .34){
        G.lives--; G.combo = 0; G.comboTimer = 0; G.invuln = 2.2; G.shake = .55;
        G.speed = Math.max(4, v.speed - 2);
        beep(90,.35,'sawtooth',.22); honk();
        popup(G.lives > 0 ? '💥 NYENGGOL!' : '💥 TABRAKAN!', '#ff6a5e');
        if(G.lives <= 0){ gameOver(); }
      }
      // nyalip mepet: kendaraan baru saja lewat di samping pemain
      if(!v.passed && prevZ < 0 && v.z >= 0){
        v.passed = true;
        const rel = G.speed - v.speed;
        if(dx > v.wid/2 + .34 && dx < v.wid/2 + 2.4 && rel > 3.5 && G.speed > 11){
          G.combo++; G.comboTimer = 4; G.nearMisses++;
          G.topCombo = Math.max(G.topCombo, G.combo);
          const mepet = 1.6 - Math.min(1.1, (dx - v.wid/2 - .34) * .55);
          const pts = Math.round((60 + rel*9) * mepet * Math.min(8, G.combo));
          G.score += pts;
          popup(`NYELIP! +${pts}${G.combo>1 ? '  x'+G.combo : ''}`);
          beep(660 + Math.min(8,G.combo)*70, .12, 'triangle', .13);
          if(Math.random() < .3) setTimeout(honk, 120);
        }
      }
    }
    if(v.z > 30 || v.z < -330){ scene.remove(v.mesh); traffic.splice(i,1); }
  }
  // arah berlawanan (visual saja)
  if(oppTraffic.length < 9 && Math.random() < dt*1.4) spawnOpp();
  for(let i=oppTraffic.length-1;i>=0;i--){
    const v = oppTraffic[i];
    v.mesh.position.z += (G.speed + v.speed) * dt;
    if(v.mesh.position.z > 35){ scene.remove(v.mesh); oppTraffic.splice(i,1); }
  }

  // dunia bergeser: marka jalan, ruko, pohon/lampu
  asphaltTex.offset.y = (G.dist/10.5) % 1;
  oppTex.offset.y = (-(G.dist)/10.5) % 1;
  sidewalkTex.offset.y = (G.dist/4.67) % 1;
  const dz = G.speed*dt;
  for(const b of buildings){ b.position.z += dz; if(b.position.z > 34) b.position.z -= 22*17; }
  for(const p of props){ p.position.z += dz; if(p.position.z > 30) p.position.z -= 18*21; }

  // papan nama jalan berikutnya
  const nextGantry = 140 + Math.ceil(Math.max(0, G.dist-140)/SEG)*SEG;
  gantry.position.z = -(nextGantry - G.dist);
  const nextName = ROADS[(Math.floor(nextGantry/SEG)) % ROADS.length];
  if(gantry.userData.name !== nextName){ gantry.userData.name = nextName; drawGantry(nextName); }
  if(playing && roadName() !== lastRoad){ lastRoad = roadName(); bannerRoad(lastRoad); }

  // kamera mengikuti dengan redaman, tanpa stutter
  G.shake = Math.max(0, G.shake - dt*1.4);
  const shX = (Math.random()-.5)*G.shake*.5, shY = (Math.random()-.5)*G.shake*.4;
  camera.position.x = THREE.MathUtils.lerp(camera.position.x, G.x*.55 + shX, Math.min(1,dt*5));
  camera.position.y = THREE.MathUtils.lerp(camera.position.y, 3.35 + G.speed*.012 + shY, Math.min(1,dt*4));
  camera.position.z = camera.aspect < .8 ? 11 : 8.2;
  camera.lookAt(G.x*.82, 1.25, -12);
  const targetFov = (camera.aspect < .8 ? 76 : 62) + Math.max(0, G.speed-16)*.55;
  if(Math.abs(camera.fov - targetFov) > .05){ camera.fov += (targetFov-camera.fov)*dt*3; camera.updateProjectionMatrix(); }
  sun.target.position.set(G.x, 0, -25);

  // suara mesin
  if(engineOsc && !muted){
    engineOsc.frequency.value = 55 + G.speed*4.6;
    engineGain.gain.value = playing ? .028 + G.speed*.0011 : 0;
  }

  // HUD
  $('score').textContent = Math.floor(G.score).toLocaleString('id-ID');
  $('combo').textContent = G.combo > 1 ? `🔥 KOMBO x${G.combo}` : (G.combo === 1 ? '🔥 KOMBO x1' : '');
  $('lives').textContent = '❤️'.repeat(Math.max(0,G.lives)) + '🖤'.repeat(3-Math.max(0,G.lives));
  $('speed').innerHTML = `${Math.round(G.speed*3.6)} <small>km/j</small>`;
  $('dist').textContent = G.dist < 1000 ? `${Math.floor(G.dist)} m` : `${(G.dist/1000).toFixed(2)} km`;
  $('road').textContent = roadName();
}

// loop timestep tetap + interpolasi sederhana (dt dijepit)
let last = performance.now(), acc = 0;
const STEP = 1/60;
let slowFrames = 0, degraded = LOWFX;
function frame(now){
  requestAnimationFrame(frame);
  if(!degraded && now-last > 27){ if(++slowFrames > 110){ degraded = true; sun.castShadow = false; renderer.setPixelRatio(1); } }
  else if(slowFrames > 0) slowFrames--;
  let dt = Math.min(.2, (now-last)/1000); last = now;
  acc += dt;
  while(acc >= STEP){ step(STEP); acc -= STEP; }
  renderer.render(scene, camera);
}
requestAnimationFrame(frame);

// hook untuk playtest otomatis
window.__game = { G, startGame, spawnVehicle,
  get traffic(){ return traffic; },
  testSpawn(lane, z, target){
    const v = spawnVehicle(z); if(!v) return null;
    v.lane = lane; v.x = LANES[lane]; v.target = target; v.speed = target;
    v.mesh.position.set(v.x, 0, z); return v;
  } };
