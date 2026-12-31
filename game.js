import * as THREE from 'three';
const LANES=[-4.8,-1.6,1.6,4.8], ROAD_W=16;
const ROADS=['Jl. Ahmad Yani','Jl. Ciledug','Alun-Alun Garut','Jl. Siliwangi','Jl. Sudirman','Jl. Papandayan','Jl. Bratayudha','Jl. Guntur','Jl. Bank','Jl. Mandalagiri'];
const SEG=600, LOWFX=new URLSearchParams(location.search).has('lowfx');
const renderer=new THREE.WebGLRenderer({antialias:!LOWFX,powerPreference:'high-performance'});
renderer.setPixelRatio(LOWFX?1:Math.min(devicePixelRatio,1.75));
renderer.setSize(innerWidth,innerHeight);
renderer.toneMapping=THREE.ACESFilmicToneMapping; renderer.toneMappingExposure=1.15;
document.getElementById('game').appendChild(renderer.domElement);
const scene=new THREE.Scene(); scene.fog=new THREE.Fog(0xe8935c,65,290);
const camera=new THREE.PerspectiveCamera(62,innerWidth/innerHeight,.1,700);
camera.position.set(0,3.4,8.2);
scene.add(new THREE.HemisphereLight(0xffd9b0,0x33415e,1.1));
const sun=new THREE.DirectionalLight(0xffb36b,1.6); sun.position.set(-40,34,-60); scene.add(sun);

const TL=new THREE.TextureLoader();
function tex(url,srgb=true){const t=TL.load(url); if(srgb)t.colorSpace=THREE.SRGBColorSpace; t.anisotropy=4; return t;}
// langit sore + siluet gunung Garut (gambar generate)
const sky=new THREE.Mesh(new THREE.PlaneGeometry(760,300),new THREE.MeshBasicMaterial({map:tex('assets/sky.webp'),fog:false}));
sky.position.set(0,72,-330); scene.add(sky);

// aspal generate + marka terpisah
const asphaltTex=tex('assets/asphalt.webp');
asphaltTex.wrapS=asphaltTex.wrapT=THREE.RepeatWrapping; asphaltTex.repeat.set(2,42);
const road=new THREE.Mesh(new THREE.PlaneGeometry(ROAD_W,440),new THREE.MeshBasicMaterial({map:asphaltTex,color:0x8e8a88}));
road.rotation.x=-Math.PI/2; road.position.set(0,0,-190); scene.add(road);
const oppTex=tex('assets/asphalt.webp'); oppTex.wrapS=oppTex.wrapT=THREE.RepeatWrapping; oppTex.repeat.set(2,42);
const oppRoad=new THREE.Mesh(new THREE.PlaneGeometry(ROAD_W,440),new THREE.MeshBasicMaterial({map:oppTex,color:0x7e7a78}));
oppRoad.rotation.x=-Math.PI/2; oppRoad.position.set(-19.5,-.01,-190); scene.add(oppRoad);
function strip(x,w,color,y=.015,op=1){const m=new THREE.Mesh(new THREE.PlaneGeometry(w,440),new THREE.MeshBasicMaterial({color,transparent:op<1,opacity:op}));m.rotation.x=-Math.PI/2;m.position.set(x,y,-190);scene.add(m);return m;}
strip(9.5,3,0x8d8578); strip(-9.5,3,0x8d8578); strip(-30.8,3,0x7d7568);
strip(7.55,.22,0xf2f2ea,.02); strip(-7.55,.22,0xf2f2ea,.02);
const median=new THREE.Mesh(new THREE.BoxGeometry(1.1,.55,440),new THREE.MeshLambertMaterial({color:0x5d6b52}));
median.position.set(-10,.27,-190); scene.add(median);
const ground=new THREE.Mesh(new THREE.PlaneGeometry(760,520),new THREE.MeshLambertMaterial({color:0x4c5545}));
ground.rotation.x=-Math.PI/2; ground.position.set(0,-.07,-210); scene.add(ground);
// marka putus-putus daur ulang
const marks=[];
const markMat=new THREE.MeshBasicMaterial({color:0xf7f3df});
for(let i=0;i<90;i++){const lane=[-3.2,0,3.2][i%3];const m=new THREE.Mesh(new THREE.PlaneGeometry(.22,3.4),markMat);
 m.rotation.x=-Math.PI/2;m.position.set(lane,.025,18-Math.floor(i/3)*14);scene.add(m);marks.push(m);}

// fasad ruko Garut generate sebagai dinding jalan 2,5D
const rukoTex=tex('assets/ruko.webp');
const buildings=[];
function buildingRow(x,rotY,count,step,z0){
 for(let i=0;i<count;i++){
  const t=tex('assets/ruko.webp'); t.wrapS=THREE.RepeatWrapping;
  t.repeat.x=.55+Math.random()*.25; t.offset.x=Math.random();
  const h=9.5+Math.random()*2.5;
  const m=new THREE.Mesh(new THREE.PlaneGeometry(step+.4,h),new THREE.MeshBasicMaterial({map:t}));
  m.position.set(x,h/2-.2,z0-i*step); m.rotation.y=rotY; scene.add(m); buildings.push({m,step,count});
 }
}
buildingRow(13.8,-Math.PI/2,16,26,24);
buildingRow(-34.5,Math.PI/2,16,26,24);
// pohon + lampu menyala
const props=[],trunkMat=new THREE.MeshLambertMaterial({color:0x4a3828}),leafMat=new THREE.MeshLambertMaterial({color:0x35592e}),poleMat=new THREE.MeshLambertMaterial({color:0x33383f});
function glowTex(inner,outer){const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d');
 const gr=g.createRadialGradient(64,64,2,64,64,64);gr.addColorStop(0,inner);gr.addColorStop(1,outer);g.fillStyle=gr;g.fillRect(0,0,128,128);
 const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;}
const lampGlow=glowTex('rgba(255,226,160,1)','rgba(255,180,80,0)');
const brakeGlow=glowTex('rgba(255,60,40,.95)','rgba(255,30,20,0)');
const shadowTex=glowTex('rgba(0,0,0,.55)','rgba(0,0,0,0)');
for(let i=0;i<34;i++){
 const g=new THREE.Group(),side=i%2? -1:1;
 if(i%3===2){const pole=new THREE.Mesh(new THREE.CylinderGeometry(.07,.09,6.6,6),poleMat);pole.position.y=3.3;g.add(pole);
  const arm=new THREE.Mesh(new THREE.BoxGeometry(1.8,.09,.09),poleMat);arm.position.set(-side*.85,6.55,0);g.add(arm);
  const s=new THREE.Sprite(new THREE.SpriteMaterial({map:lampGlow,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));
  s.scale.set(2.6,2.6,1);s.position.set(-side*1.7,6.4,0);g.add(s);
 }else{const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.14,.22,2.6,6),trunkMat);trunk.position.y=1.3;g.add(trunk);
  for(let k=0;k<3;k++){const b=new THREE.Mesh(new THREE.IcosahedronGeometry(1.25-k*.24,1),leafMat);
   b.position.set((Math.random()-.5)*.8,3.2+k*.8,(Math.random()-.5)*.8);g.add(b);}}
 g.position.set(side>0?10.2:-10.2,0,18-Math.floor(i/2)*22);scene.add(g);props.push(g);
}
// papan nama jalan
const gantry=new THREE.Group(),gCan=document.createElement('canvas');gCan.width=1024;gCan.height=160;
const gTex=new THREE.CanvasTexture(gCan);gTex.colorSpace=THREE.SRGBColorSpace;
function drawGantry(name){const g=gCan.getContext('2d');g.fillStyle='#0a5c2e';g.fillRect(0,0,1024,160);
 g.strokeStyle='#fff';g.lineWidth=8;g.strokeRect(8,8,1008,144);g.fillStyle='#fff';
 g.font='bold 76px sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText(name.toUpperCase(),512,84);gTex.needsUpdate=true;}
{const board=new THREE.Mesh(new THREE.BoxGeometry(13.5,2.1,.18),[poleMat,poleMat,poleMat,poleMat,new THREE.MeshBasicMaterial({map:gTex}),poleMat]);
 board.position.y=6.6;gantry.add(board);
 [-8.3,8.3].forEach(x=>{const p=new THREE.Mesh(new THREE.CylinderGeometry(.14,.14,6.6,8),poleMat);p.position.set(x,3.3,0);gantry.add(p);});
 scene.add(gantry);}

// sprite kendaraan generate (2,5D billboard)
const VEHICLES=[
 {img:'car-silver',w:2.0,h:1.46,len:4.3,wid:1.9},
 {img:'suv-white',w:2.05,h:1.5,len:4.5,wid:1.95},
 {img:'angkot',w:2.05,h:1.7,len:4.5,wid:2.0},
 {img:'truck-red',w:2.3,h:2.05,len:6.2,wid:2.25},
 {img:'car-blue',w:2.0,h:1.2,len:4.4,wid:1.9},
 {img:'pickup-orange',w:2.1,h:1.4,len:5.0,wid:2.0},
 {img:'player',w:.85,h:1.48,len:1.9,wid:.7,bike:true},
];
VEHICLES.forEach(v=>v.texture=tex(`assets/${v.img}.webp`));
const playerTex=tex('assets/player.webp');
function makeSprite(texture,w,h,tint=0xffffff){
 const g=new THREE.Group();
 const sh=new THREE.Mesh(new THREE.PlaneGeometry(w*1.25,1.5),new THREE.MeshBasicMaterial({map:shadowTex,transparent:true,depthWrite:false}));
 sh.rotation.x=-Math.PI/2;sh.position.y=.02;g.add(sh);
 const streak=new THREE.Mesh(new THREE.PlaneGeometry(w*.85,3.2),new THREE.MeshBasicMaterial({map:brakeGlow,transparent:true,opacity:.2,depthWrite:false,blending:THREE.AdditiveBlending}));
 streak.rotation.x=-Math.PI/2;streak.position.set(0,.03,1.7);g.add(streak);
 const mat=new THREE.SpriteMaterial({map:texture,transparent:true,color:tint});
 const s=new THREE.Sprite(mat);s.scale.set(w,h,1);s.position.y=h/2;g.add(s);
 const glow=new THREE.Sprite(new THREE.SpriteMaterial({map:brakeGlow,transparent:true,opacity:.38,depthWrite:false,blending:THREE.AdditiveBlending}));
 glow.scale.set(w*.72,h*.3,1);glow.position.set(0,h*.3,.12);g.add(glow);
 g.userData={sprite:s,mat,glow,streak};
 return g;
}
const player=makeSprite(playerTex,1.18,2.06);scene.add(player);

// audio
let audioCtx=null,engineOsc=null,engineGain=null,muted=false;
function initAudio(){if(audioCtx)return;try{audioCtx=new(window.AudioContext||window.webkitAudioContext)();
 engineOsc=audioCtx.createOscillator();engineOsc.type='sawtooth';
 const f=audioCtx.createBiquadFilter();f.type='lowpass';f.frequency.value=420;
 engineGain=audioCtx.createGain();engineGain.gain.value=0;
 engineOsc.connect(f).connect(engineGain).connect(audioCtx.destination);engineOsc.start();}catch(e){}}
function beep(fr,d=.14,type='square',vol=.12){if(!audioCtx||muted)return;const o=audioCtx.createOscillator(),g=audioCtx.createGain();
 o.type=type;o.frequency.value=fr;g.gain.setValueAtTime(vol,audioCtx.currentTime);
 g.gain.exponentialRampToValueAtTime(.001,audioCtx.currentTime+d);o.connect(g).connect(audioCtx.destination);o.start();o.stop(audioCtx.currentTime+d);}
function honk(){beep(392,.22,'square',.14);beep(494,.22,'square',.1);}
document.getElementById('mute').addEventListener('click',e=>{muted=!muted;e.currentTarget.textContent=muted?'🔇':'🔊';if(engineGain)engineGain.gain.value=0;});

// state
const $=id=>document.getElementById(id);
const G={state:'menu',score:0,combo:0,comboTimer:0,lives:3,speed:0,dist:0,x:0,vx:0,invuln:0,shake:0,time:0,
 best:+(localStorage.getItem('nyelip-garut-best')||0),nearMisses:0,topCombo:0};
let traffic=[],oppTraffic=[];const keys={};let touchGas=false,touchRem=false,steerTarget=null;
const roadName=()=>ROADS[Math.floor(G.dist/SEG)%ROADS.length];
function showBest(){$('menu-best').textContent=G.best?`Skor terbaik: ${G.best.toLocaleString('id-ID')}`:'';}showBest();
function spawnVehicle(zForce){
 const lane=Math.random()*4|0,z=zForce!==undefined?zForce:-235-Math.random()*40;
 for(const v of traffic)if(v.lane===lane&&Math.abs(v.z-z)<16)return null;
 const wave=Math.sin((G.dist-z)/260)>.25;
 const def=VEHICLES[Math.random()<.22?6:(Math.random()*6|0)];
 const target=def.bike?(wave?8+Math.random()*4:13+Math.random()*6):(wave?5.5+Math.random()*3.5:10.5+Math.random()*5);
 const tints=[0xffffff,0xf2e8ff,0xffe9d6,0xdfeaff];
 const mesh=makeSprite(def.texture,def.w,def.h,def.bike?tints[Math.random()*4|0]:0xffffff);
 const x=LANES[lane]+(def.bike?(Math.random()-.5)*1.5:(Math.random()-.5)*.3);
 mesh.position.set(x,0,z);scene.add(mesh);
 const v={mesh,lane,x,z,speed:target,target,len:def.len,wid:def.wid,passed:false};
 traffic.push(v);return v;
}
function spawnOpp(){const def=VEHICLES[Math.random()*6|0];const mesh=makeSprite(def.texture,def.w,def.h,0xcfd8ff);
 mesh.position.set([-24.3,-21.1,-17.9,-14.7][Math.random()*4|0],0,-260-Math.random()*60);scene.add(mesh);
 oppTraffic.push({mesh,speed:11+Math.random()*7});}
function clearTraffic(){traffic.forEach(v=>scene.remove(v.mesh));traffic=[];oppTraffic.forEach(v=>scene.remove(v.mesh));oppTraffic=[];}
function popup(text,color='#ffd23f'){const el=$('popup');el.textContent=text;el.style.color=color;el.style.opacity=1;
 clearTimeout(popup._t);popup._t=setTimeout(()=>el.style.opacity=0,850);}
let lastRoad='';
function bannerRoad(name){const el=$('roadbanner');el.textContent='📍 '+name;el.style.opacity=1;
 clearTimeout(bannerRoad._t);bannerRoad._t=setTimeout(()=>el.style.opacity=0,2200);}
function startGame(){initAudio();if(audioCtx&&audioCtx.state==='suspended')audioCtx.resume();clearTraffic();
 Object.assign(G,{state:'playing',score:0,combo:0,comboTimer:0,lives:3,speed:11,dist:0,x:0,vx:0,invuln:0,shake:0,nearMisses:0,topCombo:0});
 lastRoad=roadName();drawGantry(ROADS[1]);
 for(let z=-26;z>-250;z-=10+Math.random()*8){spawnVehicle(z-Math.random()*5);if(Math.random()<.6)spawnVehicle(z-Math.random()*5);}
 for(let i=0;i<7;i++)spawnOpp();
 $('menu').style.display='none';$('gameover').style.display='none';bannerRoad(roadName());}
function gameOver(){G.state='over';if(G.score>G.best){G.best=Math.floor(G.score);localStorage.setItem('nyelip-garut-best',G.best);}
 $('finalscore').textContent=Math.floor(G.score).toLocaleString('id-ID');
 $('finaldetail').innerHTML=`Jarak ${(G.dist/1000).toFixed(2)} km • ${G.nearMisses} kali nyalip mepet • kombo tertinggi x${Math.max(1,G.topCombo)}<br>Sampai di <b>${roadName()}</b>`;
 $('over-best').textContent=`Skor terbaik: ${G.best.toLocaleString('id-ID')}`;$('gameover').style.display='flex';
 if(engineGain)engineGain.gain.value=0;}
$('btn-start').addEventListener('click',startGame);$('btn-restart').addEventListener('click',startGame);

// input
addEventListener('keydown',e=>{keys[e.code]=true;
 if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code))e.preventDefault();
 if(e.code==='KeyH'&&G.state==='playing')honk();
 if((e.code==='Enter'||e.code==='Space')&&G.state!=='playing')startGame();});
addEventListener('keyup',e=>keys[e.code]=false);
let touchStartX=null,touchStartPlayerX=0;
addEventListener('touchstart',e=>{document.body.classList.add('touch');
 for(const t of e.changedTouches){if(t.target.closest('.touchbtn,button,.overlay'))continue;touchStartX=t.clientX;touchStartPlayerX=G.x;}},{passive:true});
addEventListener('touchmove',e=>{if(touchStartX===null)return;
 for(const t of e.changedTouches)steerTarget=THREE.MathUtils.clamp(touchStartPlayerX+(t.clientX-touchStartX)/innerWidth*13,-6.1,6.1);
 e.preventDefault();},{passive:false});
addEventListener('touchend',()=>{touchStartX=null;steerTarget=null;});
function bindBtn(id,set){const el=$(id);const on=e=>{e.preventDefault();set(true);el.classList.add('on');};
 const off=e=>{e.preventDefault();set(false);el.classList.remove('on');};
 el.addEventListener('touchstart',on,{passive:false});el.addEventListener('touchend',off,{passive:false});
 el.addEventListener('mousedown',on);el.addEventListener('mouseup',off);el.addEventListener('mouseleave',off);}
bindBtn('btn-gas',v=>touchGas=v);bindBtn('btn-rem',v=>touchRem=v);
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);});

// garis kecepatan
const speedLines=[];
for(let i=0;i<26;i++){const m=new THREE.Mesh(new THREE.PlaneGeometry(.02,1.7),
 new THREE.MeshBasicMaterial({color:0xfff2d8,transparent:true,opacity:0}));
 m.position.set((Math.random()-.5)*15,1+Math.random()*3.4,-Math.random()*60);scene.add(m);speedLines.push(m);}

function step(dt){
 G.time+=dt;const playing=G.state==='playing';
 if(playing){const gas=keys.ArrowUp||keys.KeyW||touchGas,rem=keys.ArrowDown||keys.KeyS||touchRem;
  if(gas)G.speed+=9.5*dt;else if(rem)G.speed-=16*dt;else G.speed+=(13.5-G.speed)*.35*dt;
  G.speed=THREE.MathUtils.clamp(G.speed,0,33);G.dist+=G.speed*dt;G.score+=G.speed*dt*1.2;
 }else{G.speed+=((G.state==='menu'?9:0)-G.speed)*dt;G.dist+=G.speed*dt;}
 let steer=0;if(playing){if(keys.ArrowLeft||keys.KeyA)steer-=1;if(keys.ArrowRight||keys.KeyD)steer+=1;}
 const lat=7.5+G.speed*.16;
 if(steerTarget!==null&&playing){const want=THREE.MathUtils.clamp((steerTarget-G.x)*6,-lat,lat);G.vx+=(want-G.vx)*Math.min(1,dt*10);}
 else G.vx+=(steer*lat-G.vx)*Math.min(1,dt*7);
 G.x=THREE.MathUtils.clamp(G.x+G.vx*dt,-6.15,6.15);
 player.position.x=G.x;
 player.position.y=Math.abs(Math.sin(G.time*22))*.014*(G.speed/20);
 player.userData.mat.rotation=THREE.MathUtils.lerp(player.userData.mat.rotation,-G.vx*.05,Math.min(1,dt*8));
 const braking=keys.ArrowDown||keys.KeyS||touchRem;
 player.userData.glow.material.opacity=braking?.8:.35;
 player.userData.streak.material.opacity=braking?.55:.3;
 player.visible=!(G.invuln>0&&(G.time*10|0)%2===0);
 if(G.invuln>0)G.invuln-=dt;
 if(G.comboTimer>0){G.comboTimer-=dt;if(G.comboTimer<=0)G.combo=0;}

 const density=(LOWFX?15:19)+Math.min(9,G.dist/900);
 if(traffic.length<density&&Math.random()<dt*3.2)spawnVehicle();
 for(let i=traffic.length-1;i>=0;i--){const v=traffic[i];let want=v.target;
  for(const o of traffic){if(o===v||o.lane!==v.lane)continue;const gap=v.z-o.z;
   if(gap>0&&gap<(v.len+o.len)/2+7)want=Math.min(want,Math.max(0,o.speed-(7-gap)*.4));}
  const brk=want<v.speed-.4;
  v.speed+=THREE.MathUtils.clamp(want-v.speed,-7*dt,2.2*dt);
  v.mesh.userData.glow.material.opacity=brk?.8:.35;
  v.mesh.userData.streak.material.opacity=brk?.55:.28;
  const prevZ=v.z;v.z+=(G.speed-v.speed)*dt;
  v.mesh.position.z=v.z;v.mesh.position.x=v.x+Math.sin(G.time*.7+i)*.03;
  if(playing){const dx=Math.abs(v.x-G.x);
   if(G.invuln<=0&&Math.abs(v.z)<v.len/2+.85&&dx<v.wid/2+.34){
    G.lives--;G.combo=0;G.comboTimer=0;G.invuln=2.2;G.shake=.55;G.speed=Math.max(4,v.speed-2);
    beep(90,.35,'sawtooth',.22);honk();popup(G.lives>0?'💥 NYENGGOL!':'💥 TABRAKAN!','#ff6a5e');
    if(G.lives<=0)gameOver();}
   if(!v.passed&&prevZ<0&&v.z>=0){v.passed=true;const rel=G.speed-v.speed;
    if(dx>v.wid/2+.34&&dx<v.wid/2+2.4&&rel>2.5&&G.speed*3.6>25){
     G.combo++;G.comboTimer=3;G.nearMisses++;G.topCombo=Math.max(G.topCombo,Math.min(5,G.combo));
     const mepet=1.6-Math.min(1.1,(dx-v.wid/2-.34)*.55);
     const pts=Math.round((60+rel*9)*mepet*Math.min(5,G.combo));G.score+=pts;
     popup(`NYELIP! +${pts}${G.combo>1?'  x'+Math.min(5,G.combo):''}`);
     beep(660+Math.min(5,G.combo)*80,.12,'triangle',.13);
     if(Math.random()<.3)setTimeout(honk,120);}}}
  if(v.z>30||v.z<-330){scene.remove(v.mesh);traffic.splice(i,1);}}
 if(oppTraffic.length<9&&Math.random()<dt*1.4)spawnOpp();
 for(let i=oppTraffic.length-1;i>=0;i--){const v=oppTraffic[i];v.mesh.position.z+=(G.speed+v.speed)*dt;
  if(v.mesh.position.z>35){scene.remove(v.mesh);oppTraffic.splice(i,1);}}

 asphaltTex.offset.y=(G.dist/10.5)%1;oppTex.offset.y=(-G.dist/10.5)%1;
 const dz=G.speed*dt;
 for(const m of marks){m.position.z+=dz;if(m.position.z>24)m.position.z-=30*14;}
 for(const b of buildings){b.m.position.z+=dz;if(b.m.position.z>50)b.m.position.z-=b.step*b.count;}
 for(const p of props){p.position.z+=dz;if(p.position.z>30)p.position.z-=17*22;}
 for(const s of speedLines){s.position.z+=dz*2.6;s.material.opacity=THREE.MathUtils.clamp((G.speed-22)/90,0,.13);
  if(s.position.z>6){s.position.z=-55-Math.random()*20;s.position.x=(Math.random()-.5)*15;}}

 const nextG=140+Math.ceil(Math.max(0,G.dist-140)/SEG)*SEG;
 gantry.position.z=-(nextG-G.dist);
 const nextName=ROADS[Math.floor(nextG/SEG)%ROADS.length];
 if(gantry.userData.name!==nextName){gantry.userData.name=nextName;drawGantry(nextName);}
 if(playing&&roadName()!==lastRoad){lastRoad=roadName();bannerRoad(lastRoad);}

 G.shake=Math.max(0,G.shake-dt*1.4);
 camera.position.x=THREE.MathUtils.lerp(camera.position.x,G.x*.55+(Math.random()-.5)*G.shake*.5,Math.min(1,dt*5));
 camera.position.y=THREE.MathUtils.lerp(camera.position.y,3.3+G.speed*.012+(Math.random()-.5)*G.shake*.4,Math.min(1,dt*4));
 camera.position.z=camera.aspect<.8?11:8.2;
 camera.lookAt(G.x*.82,1.25,-12);
 const tf=(camera.aspect<.8?76:62)+Math.max(0,G.speed-16)*.55;
 if(Math.abs(camera.fov-tf)>.05){camera.fov+=(tf-camera.fov)*dt*3;camera.updateProjectionMatrix();}
 if(engineOsc&&!muted){engineOsc.frequency.value=55+G.speed*4.6;engineGain.gain.value=playing?.028+G.speed*.0011:0;}
 $('score').textContent=Math.floor(G.score).toLocaleString('id-ID');
 $('combo').textContent=G.combo>=1?`🔥 KOMBO x${Math.min(5,G.combo)}`:'';
 $('lives').textContent='❤️'.repeat(Math.max(0,G.lives))+'🖤'.repeat(3-Math.max(0,G.lives));
 $('speed').innerHTML=`${Math.round(G.speed*3.6)} <small>km/j</small>`;
 $('dist').textContent=G.dist<1000?`${Math.floor(G.dist)} m`:`${(G.dist/1000).toFixed(2)} km`;
 $('road').textContent=roadName();
}
let last=performance.now(),acc=0;const STEP=1/60;let slow=0,degraded=LOWFX;
function frame(now){requestAnimationFrame(frame);
 if(!degraded&&now-last>27){if(++slow>110){degraded=true;renderer.setPixelRatio(1);}}else if(slow>0)slow--;
 acc+=Math.min(.2,(now-last)/1000);last=now;
 while(acc>=STEP){step(STEP);acc-=STEP;}
 renderer.render(scene,camera);}
requestAnimationFrame(frame);
window.__game={G,startGame,spawnVehicle,get traffic(){return traffic;},
 testSpawn(lane,z,target){let v=null;for(let k=0;k<30&&!v;k++)v=spawnVehicle(z-k*20);if(!v)return null;v.z=z;v.lane=lane;v.x=LANES[lane];v.target=target;v.speed=target;v.mesh.position.set(v.x,0,z);return v;}};
