import * as THREE from 'three';
const $=id=>document.getElementById(id);
const params=new URLSearchParams(location.search);
const lowfx=params.has('lowfx');
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const lerp=(a,b,t)=>a+(b-a)*t;
function hash(s){let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return Math.abs(h);}
function rng(seed){let s=(seed%2147483646)+1;return()=>{s=(s*16807)%2147483647;return s/2147483647;};}

// ---------- renderer / scene ----------
const renderer=new THREE.WebGLRenderer({antialias:!lowfx});
renderer.setPixelRatio(Math.min(devicePixelRatio,lowfx?1:1.6));
renderer.setSize(innerWidth,innerHeight);
renderer.shadowMap.enabled=!lowfx;
renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.12;
$('game').appendChild(renderer.domElement);
const scene=new THREE.Scene();
scene.background=new THREE.Color(0x8ec7ec);
scene.fog=new THREE.Fog(0xb9d9f2,lowfx?45:58,lowfx?130:168); // detail padat ~100 m
const camera=new THREE.PerspectiveCamera(66,innerWidth/innerHeight,.1,520);
const sun=new THREE.DirectionalLight(0xfff2dd,2.9);
sun.castShadow=!lowfx;
sun.shadow.mapSize.set(lowfx?512:1024,lowfx?512:1024);
Object.assign(sun.shadow.camera,{left:-75,right:75,top:75,bottom:-75,near:10,far:260});
sun.shadow.bias=-0.0006;
scene.add(sun,sun.target,new THREE.HemisphereLight(0xd6ecff,0x8a7a5f,1.25));
const texLoader=new THREE.TextureLoader();
function loadTex(p){const t=texLoader.load(p);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return t;}
function canvasTex(w,h,draw,repeat=true){const cv=document.createElement('canvas');cv.width=w;cv.height=h;draw(cv.getContext('2d'),w,h);
  const t=new THREE.CanvasTexture(cv);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;
  if(repeat)t.wrapS=t.wrapT=THREE.RepeatWrapping;return t;}

// langit siang Garut: gradien + awan tipis
const skyTex=canvasTex(1024,512,(c,W,H)=>{const g=c.createLinearGradient(0,0,0,H);
  g.addColorStop(0,'#2e7cc2');g.addColorStop(.5,'#6fb2e4');g.addColorStop(.82,'#bfe0f5');g.addColorStop(1,'#e6f3fb');
  c.fillStyle=g;c.fillRect(0,0,W,H);
  const r=rng(42);c.fillStyle='rgba(255,255,255,.3)';
  for(let i=0;i<110;i++){const x=r()*W,y=18+r()*200,rad=2.5+r()*6.5;
    c.beginPath();c.ellipse(x,y,rad*2.1,rad*.5,0,0,7);c.fill();
    c.beginPath();c.ellipse(x+rad,y+rad*.25,rad*1.4,rad*.42,0,0,7);c.fill();}
},false);
const sky=new THREE.Mesh(new THREE.SphereGeometry(400,28,14),
  new THREE.MeshBasicMaterial({map:skyTex,side:THREE.BackSide,fog:false}));
scene.add(sky);

// ---------- data (fallback aman kalau field baru belum ada) ----------
const DATA=await (await fetch('osm-garut.json')).json();
DATA.areas=DATA.areas||[];DATA.signals=DATA.signals||[];DATA.crossings=DATA.crossings||[];
DATA.buildings=DATA.buildings||[];DATA.roads=DATA.roads||[];DATA.pois=DATA.pois||[];
let satMeta=null;
try{const r=await fetch('assets/satellite.json');if(r.ok)satMeta=await r.json();}catch(e){/* belum ada */}
const hasSat=!!(satMeta&&satMeta.bounds);

// tanah dasar jauh + citra satelit dipetakan persis bounds meter
const groundTex=canvasTex(512,512,(c,W,H)=>{c.fillStyle='#a79c7e';c.fillRect(0,0,W,H);const r=rng(29);
  const cols=['#b3a888','#9c9a76','#8f9a6c','#b8ac90','#a2987c','#93a06e'];
  for(let i=0;i<130;i++){c.fillStyle=cols[i%cols.length];c.globalAlpha=.5;
    c.fillRect(r()*W,r()*H,26+r()*110,20+r()*80);}
  c.globalAlpha=1;for(let i=0;i<2400;i++){c.fillStyle=`rgba(80,74,55,${r()*.3})`;
    c.fillRect(r()*W,r()*H,3,3);}});
groundTex.repeat.set(110,110);
const outerGround=new THREE.Mesh(new THREE.PlaneGeometry(3200,3200),
  new THREE.MeshLambertMaterial({map:groundTex}));
outerGround.rotation.x=-Math.PI/2;outerGround.position.y=-.18;outerGround.receiveShadow=true;scene.add(outerGround);
if(hasSat){
  const b=satMeta.bounds,W=b.maxX-b.minX,H=b.maxY-b.minY;
  const satFile=satMeta.file||'satellite.jpg';
  const satTex=loadTex(satFile.includes('/')?satFile:'assets/'+satFile);
  satTex.anisotropy=8;
  const sat=new THREE.Mesh(new THREE.PlaneGeometry(W,H),
    new THREE.MeshLambertMaterial({map:satTex}));
  sat.rotation.x=-Math.PI/2;
  sat.position.set((b.minX+b.maxX)/2,-.04,-(b.minY+b.maxY)/2);
  sat.receiveShadow=true;scene.add(sat);
  $('attrib').textContent='© kontributor OpenStreetMap'+(satMeta.attribution?' · '+satMeta.attribution:'')+' · detail 100 m';
}

// ---------- geometri gabungan per chunk 100 m ----------
const CH=100,chunks=new Map();
function getChunk(x,z){const k=Math.floor(x/CH)+','+Math.floor(z/CH);
  if(!chunks.has(k))chunks.set(k,{cx:(Math.floor(x/CH)+.5)*CH,cz:(Math.floor(z/CH)+.5)*CH,
    wall:{},roof:{},road:new Buf(),walk:new Buf(),line:new Buf(),area:new Buf()});
  return chunks.get(k);}
function Buf(){this.pos=[];this.uv=[];this.col=[];this.idx=[];this.n=0;}
Buf.prototype.quad=function(a,b,c,d,u0,u1,v0,v1,color){
  const n=this.n;[a,b,c,d].forEach(p=>this.pos.push(p[0],p[1],p[2]));
  this.uv.push(u0,v0,u1,v0,u1,v1,u0,v1);
  const col=new THREE.Color(color);for(let i=0;i<4;i++)this.col.push(col.r,col.g,col.b);
  this.idx.push(n,n+1,n+2,n,n+2,n+3);this.n+=4;};
Buf.prototype.tri=function(a,b,c,ua,ub,uc,color){
  const n=this.n;[a,b,c].forEach(p=>this.pos.push(p[0],p[1],p[2]));
  this.uv.push(ua[0],ua[1],ub[0],ub[1],uc[0],uc[1]);
  const col=new THREE.Color(color);for(let i=0;i<3;i++)this.col.push(col.r,col.g,col.b);
  this.idx.push(n,n+1,n+2);this.n+=3;};
// quad datar di tanah, normal ke atas. n = vektor tegak lurus arah jalan.
Buf.prototype.ground=function(ax,az,bx,bz,nx,nz,hw,y,u0,u1,v0,v1,color){
  this.quad([ax-nx*hw,y,az-nz*hw],[ax+nx*hw,y,az+nz*hw],[bx+nx*hw,y,bz+nz*hw],[bx-nx*hw,y,bz-nz*hw],u0,u1,v0,v1,color);};
Buf.prototype.build=function(mat,opt={}){if(!this.n)return null;
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(this.pos,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(this.uv,2));
  g.setAttribute('color',new THREE.Float32BufferAttribute(this.col,3));
  g.setIndex(this.idx);g.computeVertexNormals();
  const m=new THREE.Mesh(g,mat);m.castShadow=!!opt.shadow;m.receiveShadow=true;
  if(opt.order!==undefined)m.renderOrder=opt.order;return m;};

// ---------- tekstur fasad prosedural (original, tanpa logo brand) ----------
function drawWindow(c,x,y,w,h,frame='#f4f1e8',glass='#5d7d8c'){
  c.fillStyle=frame;c.fillRect(x-3,y-3,w+6,h+6);
  const g=c.createLinearGradient(x,y,x+w,y+h);g.addColorStop(0,'#a9c8d4');g.addColorStop(.45,glass);g.addColorStop(1,'#3d5563');
  c.fillStyle=g;c.fillRect(x,y,w,h);
  c.strokeStyle=frame;c.lineWidth=3;c.beginPath();c.moveTo(x+w/2,y);c.lineTo(x+w/2,y+h);c.stroke();
  c.fillStyle='rgba(255,255,255,.35)';c.beginPath();c.moveTo(x+4,y+h);c.lineTo(x+w*.55,y);c.lineTo(x+w*.8,y);c.lineTo(x+w*.3,y+h);c.fill();}
function drawAC(c,x,y,s=1){c.fillStyle='#e8e8e4';c.fillRect(x,y,44*s,34*s);c.strokeStyle='#9a9a94';c.lineWidth=2;c.strokeRect(x,y,44*s,34*s);
  c.strokeStyle='#b5b5ae';for(let i=1;i<4;i++){c.beginPath();c.moveTo(x+4,y+i*8*s);c.lineTo(x+40*s,y+i*8*s);c.stroke();}
  c.beginPath();c.arc(x+32*s,y+17*s,9*s,0,7);c.stroke();}
function stains(c,W,H,r,n=26){for(let i=0;i<n;i++){c.fillStyle=`rgba(90,80,60,${.04+r()*.07})`;
  c.beginPath();c.ellipse(r()*W,H*.35+r()*H*.65,14+r()*60,8+r()*36,0,0,7);c.fill();}}
function signBand(c,W,y,h,bg,text,fg='#fff'){c.fillStyle=bg;c.fillRect(0,y,W,h);
  c.fillStyle='rgba(255,255,255,.85)';c.fillRect(0,y+h-4,W,4);
  c.fillStyle=fg;c.textAlign='center';c.textBaseline='middle';
  let fs=h*.52;c.font=`900 ${fs}px system-ui,sans-serif`;
  while(c.measureText(text).width>W-36&&fs>12){fs-=2;c.font=`900 ${fs}px system-ui,sans-serif`;}
  c.fillText(text,W/2,y+h/2+1);}
function shopfront(c,W,H,r,glassDoor=true){
  // lantai dasar ruko: kaca etalase + pintu / rolling door
  const y=H*.60;
  if(glassDoor){const g=c.createLinearGradient(0,y,0,H);g.addColorStop(0,'#7fa3b0');g.addColorStop(1,'#33505e');
    c.fillStyle=g;c.fillRect(W*.06,y,W*.88,H-y-8);
    c.strokeStyle='#e8e4d8';c.lineWidth=5;c.strokeRect(W*.06,y,W*.88,H-y-8);
    for(let i=1;i<4;i++){c.beginPath();c.moveTo(W*.06+W*.88*i/4,y);c.lineTo(W*.06+W*.88*i/4,H-8);c.stroke();}
    c.fillStyle='rgba(255,240,200,.5)';for(let i=0;i<7;i++)c.fillRect(W*.1+r()*W*.76,y+16+r()*46,26+r()*40,20+r()*30);
    c.fillStyle='rgba(255,255,255,.28)';c.beginPath();c.moveTo(W*.18,H-8);c.lineTo(W*.45,y);c.lineTo(W*.58,y);c.lineTo(W*.34,H-8);c.fill();
  }else{c.fillStyle='#b9bec2';c.fillRect(W*.08,y,W*.84,H-y-8);
    c.strokeStyle='rgba(70,76,82,.55)';c.lineWidth=2;
    for(let yy=y+8;yy<H-12;yy+=11){c.beginPath();c.moveTo(W*.08,yy);c.lineTo(W*.92,yy);c.stroke();}
    c.strokeStyle='#7c838a';c.lineWidth=5;c.strokeRect(W*.08,y,W*.84,H-y-8);}
  c.fillStyle='#6d6558';c.fillRect(0,H-8,W,8);}
const FACADE_DEFS=[
 {id:'ruko',w:10,h:6.8,draw(c,W,H){const r=rng(11);c.fillStyle='#f2e7d3';c.fillRect(0,0,W,H);
   c.fillStyle='#e3d3b4';c.fillRect(0,0,W,H*.08);
   drawWindow(c,W*.12,H*.15,W*.3,H*.2);drawWindow(c,W*.58,H*.15,W*.3,H*.2);drawAC(c,W*.44,H*.2);
   signBand(c,W,H*.42,H*.15,'#1565c0','TOKO SERBA ADA');
   shopfront(c,W,H,r,true);stains(c,W,H,r,14);}},
 {id:'ruko2',w:10,h:6.8,draw(c,W,H){const r=rng(23);c.fillStyle='#f6d9c9';c.fillRect(0,0,W,H);
   drawWindow(c,W*.1,H*.14,W*.32,H*.21,'#fff','#6b7f8c');drawWindow(c,W*.58,H*.14,W*.32,H*.21,'#fff','#6b7f8c');
   c.fillStyle='#c96f4a';c.fillRect(0,H*.38,W,7);
   signBand(c,W,H*.42,H*.15,'#c62828','DODOL GARUT');
   shopfront(c,W,H,r,false);stains(c,W,H,r,14);}},
 {id:'ruko3',w:10,h:6.8,draw(c,W,H){const r=rng(37);c.fillStyle='#dfe9dc';c.fillRect(0,0,W,H);
   drawWindow(c,W*.13,H*.15,W*.28,H*.2);drawWindow(c,W*.59,H*.15,W*.28,H*.2);drawAC(c,W*.05,H*.22,.85);
   signBand(c,W,H*.42,H*.15,'#2e7d32','WARUNG MAKAN');
   shopfront(c,W,H,r,true);stains(c,W,H,r,16);}},
 {id:'rumah',w:9,h:5.6,draw(c,W,H){const r=rng(41);c.fillStyle='#f7ecd4';c.fillRect(0,0,W,H);
   c.fillStyle='#8a4b38';c.fillRect(0,0,W,H*.07);c.fillStyle='rgba(0,0,0,.18)';c.fillRect(0,H*.07,W,9);
   drawWindow(c,W*.09,H*.2,W*.26,H*.3,'#7a5230','#5d7d8c');drawWindow(c,W*.65,H*.2,W*.26,H*.3,'#7a5230','#5d7d8c');
   c.fillStyle='#6d4525';c.fillRect(W*.42,H*.24,W*.16,H*.56);c.fillStyle='#8a5f36';c.fillRect(W*.445,H*.27,W*.11,H*.5);
   c.fillStyle='#ffd54f';c.beginPath();c.arc(W*.555,H*.55,5,0,7);c.fill();
   c.fillStyle='#b7a888';c.fillRect(0,H*.82,W,H*.18);
   c.strokeStyle='rgba(80,70,50,.5)';c.lineWidth=3;for(let x=14;x<W;x+=34){c.beginPath();c.moveTo(x,H*.82);c.lineTo(x,H);c.stroke();}
   c.fillStyle='#5d8a4a';for(let i=0;i<9;i++){c.beginPath();c.arc(r()*W,H*.86+r()*H*.1,12+r()*16,0,7);c.fill();}
   stains(c,W,H,r,10);}},
 {id:'kantor',w:14,h:9,draw(c,W,H){const r=rng(53);c.fillStyle='#e9edf0';c.fillRect(0,0,W,H);
   for(let f=0;f<3;f++)for(let i=0;i<4;i++)drawWindow(c,W*.07+i*W*.235,H*.07+f*H*.24,W*.17,H*.17,'#c8d2d8','#4a6d84');
   signBand(c,W,H*.79,H*.09,'#37474f','KANTOR PELAYANAN');
   c.fillStyle='#2e424e';c.fillRect(W*.34,H*.89,W*.32,H*.11);stains(c,W,H,r,8);}},
 {id:'sekolah',w:16,h:7.5,draw(c,W,H){const r=rng(67);c.fillStyle='#fdf6dd';c.fillRect(0,0,W,H);
   c.fillStyle='#2e7d32';c.fillRect(0,0,W,H*.09);
   for(let i=0;i<5;i++){drawWindow(c,W*.05+i*W*.19,H*.16,W*.13,H*.24,'#8a6d3b','#5d7d8c');
     drawWindow(c,W*.05+i*W*.19,H*.56,W*.13,H*.24,'#8a6d3b','#5d7d8c');}
   c.fillStyle='#43a047';c.fillRect(0,H*.47,W,H*.05);
   c.fillStyle='#6d4525';c.fillRect(W*.46,H*.6,W*.08,H*.4);stains(c,W,H,r,10);}},
 {id:'masjid',w:14,h:8,draw(c,W,H){const r=rng(71);c.fillStyle='#fbfaf4';c.fillRect(0,0,W,H);
   c.fillStyle='#1b7a4d';c.fillRect(0,0,W,H*.08);c.fillRect(0,H*.5,W,H*.045);
   for(let i=0;i<4;i++){const x=W*.08+i*W*.23,y=H*.18,w=W*.15,h=H*.3;
     c.fillStyle='#1b7a4d';c.beginPath();c.moveTo(x,y+h);c.lineTo(x,y+w/2);c.arc(x+w/2,y+w/2,w/2,Math.PI,0);c.lineTo(x+w,y+h);c.fill();
     c.fillStyle='#9fc6b8';c.beginPath();c.moveTo(x+6,y+h);c.lineTo(x+6,y+w/2);c.arc(x+w/2,y+w/2,w/2-6,Math.PI,0);c.lineTo(x+w-6,y+h);c.fill();}
   c.fillStyle='#145c3a';c.fillRect(W*.42,H*.62,W*.16,H*.38);
   c.fillStyle='#c9a227';c.beginPath();c.arc(W/2,H*.56,13,0,7);c.fill();stains(c,W,H,r,6);}},
 {id:'gudang',w:16,h:7,draw(c,W,H){const r=rng(83);c.fillStyle='#c4c9cc';c.fillRect(0,0,W,H);
   c.strokeStyle='rgba(90,98,104,.5)';c.lineWidth=3;for(let x=8;x<W;x+=22){c.beginPath();c.moveTo(x,0);c.lineTo(x,H);c.stroke();}
   c.fillStyle='#8f979c';c.fillRect(W*.3,H*.34,W*.4,H*.66);
   c.strokeStyle='rgba(60,66,70,.6)';for(let yy=H*.4;yy<H;yy+=16){c.beginPath();c.moveTo(W*.3,yy);c.lineTo(W*.7,yy);c.stroke();}
   signBand(c,W,H*.12,H*.14,'#546e7a','GUDANG');
   drawWindow(c,W*.08,H*.42,W*.13,H*.16);drawWindow(c,W*.79,H*.42,W*.13,H*.16);stains(c,W,H,r,20);}},
 {id:'klinik',w:11,h:7,draw(c,W,H){const r=rng(97);c.fillStyle='#f4fbfb';c.fillRect(0,0,W,H);
   drawWindow(c,W*.1,H*.14,W*.3,H*.2,'#bfe3e0','#5d8a94');drawWindow(c,W*.6,H*.14,W*.3,H*.2,'#bfe3e0','#5d8a94');
   c.fillStyle='#0e9594';c.fillRect(W*.455,H*.12,W*.09,H*.27);c.fillRect(W*.395,H*.2,W*.21,H*.09);
   signBand(c,W,H*.43,H*.14,'#0e7c86','KLINIK & APOTEK');
   shopfront(c,W,H,r,true);stains(c,W,H,r,8);}},
 {id:'plaza',w:18,h:10,draw(c,W,H){const r=rng(103);c.fillStyle='#e8e2d4';c.fillRect(0,0,W,H);
   const g=c.createLinearGradient(0,H*.2,0,H);g.addColorStop(0,'#8fb6c4');g.addColorStop(1,'#3d5a68');
   c.fillStyle=g;c.fillRect(W*.04,H*.24,W*.92,H*.76);
   c.strokeStyle='#f2eee2';c.lineWidth=6;for(let i=0;i<=6;i++){c.beginPath();c.moveTo(W*.04+W*.92*i/6,H*.24);c.lineTo(W*.04+W*.92*i/6,H);c.stroke();}
   c.beginPath();c.moveTo(W*.04,H*.6);c.lineTo(W*.96,H*.6);c.stroke();
   c.fillStyle='rgba(255,244,200,.45)';for(let i=0;i<12;i++)c.fillRect(W*.07+r()*W*.84,H*.3+r()*H*.55,30+r()*56,18+r()*34);
   signBand(c,W,H*.05,H*.16,'#37474f','PUSAT BELANJA');stains(c,W,H,r,6);}},
 {id:'samping',w:11,h:6.8,draw(c,W,H){const r=rng(113);c.fillStyle='#efe6d2';c.fillRect(0,0,W,H);
   drawWindow(c,W*.14,H*.15,W*.22,H*.22);drawWindow(c,W*.62,H*.15,W*.22,H*.22);drawAC(c,W*.42,H*.2,.9);
   c.fillStyle='#c96f4a';c.fillRect(0,H*.42,W,8);
   drawWindow(c,W*.12,H*.56,W*.24,H*.26);
   c.fillStyle='#6d4525';c.fillRect(W*.58,H*.54,W*.15,H*.4);
   c.fillStyle='#8a5f36';c.fillRect(W*.6,H*.57,W*.11,H*.34);
   drawAC(c,W*.8,H*.58,.8);
   c.fillStyle='rgba(120,105,80,.35)';c.fillRect(0,H*.92,W,H*.08);stains(c,W,H,r,26);}},
];
const facadeMats={};
for(const d of FACADE_DEFS){
  const t=canvasTex(512,512,d.draw);
  facadeMats[d.id]=new THREE.MeshLambertMaterial({map:t,vertexColors:true});
}
// tekstur atap: genteng / seng / dak beton
const roofMats={
  genteng:new THREE.MeshLambertMaterial({vertexColors:true,map:canvasTex(256,256,(c,W,H)=>{
    c.fillStyle='#a55a40';c.fillRect(0,0,W,H);const r=rng(7);
    for(let y=0;y<H;y+=26){for(let x=0;x<W;x+=30){const off=(y/26%2)*15;
      c.fillStyle=`rgb(${150+r()*45|0},${74+r()*26|0},${50+r()*20|0})`;
      c.beginPath();c.arc(x+off+15,y+24,15,Math.PI,0);c.fill();
      c.strokeStyle='rgba(70,35,22,.55)';c.lineWidth=2;c.stroke();}}
    c.fillStyle='rgba(0,0,0,.16)';for(let y=24;y<H;y+=26)c.fillRect(0,y,W,3);})}),
  seng:new THREE.MeshLambertMaterial({vertexColors:true,map:canvasTex(256,256,(c,W,H)=>{
    c.fillStyle='#aeb6ba';c.fillRect(0,0,W,H);
    for(let x=0;x<W;x+=18){const g=c.createLinearGradient(x,0,x+18,0);
      g.addColorStop(0,'#8d969c');g.addColorStop(.5,'#c7ced2');g.addColorStop(1,'#828c92');
      c.fillStyle=g;c.fillRect(x,0,18,H);}
    const r=rng(9);c.fillStyle='rgba(140,90,55,.25)';
    for(let i=0;i<16;i++){c.beginPath();c.ellipse(r()*W,r()*H,8+r()*26,4+r()*12,0,0,7);c.fill();}})}),
  beton:new THREE.MeshLambertMaterial({vertexColors:true,map:canvasTex(256,256,(c,W,H)=>{
    c.fillStyle='#b9b4a8';c.fillRect(0,0,W,H);const r=rng(13);
    for(let i=0;i<900;i++){c.fillStyle=`rgba(${90+r()*80|0},${85+r()*70|0},${70+r()*60|0},.25)`;
      c.fillRect(r()*W,r()*H,2.5,2.5);}
    c.strokeStyle='rgba(90,85,75,.6)';c.lineWidth=3;
    c.beginPath();c.moveTo(W/2,0);c.lineTo(W/2,H);c.moveTo(0,H/2);c.lineTo(W,H/2);c.stroke();})}),
};
const asphaltTex=canvasTex(256,256,(c,W,H)=>{c.fillStyle='#4b4e52';c.fillRect(0,0,W,H);const r=rng(17);
  for(let i=0;i<2600;i++){const v=55+r()*70|0;c.fillStyle=`rgba(${v},${v},${v+4},.5)`;c.fillRect(r()*W,r()*H,2,2);}
  c.fillStyle='rgba(0,0,0,.07)';for(let i=0;i<8;i++){c.beginPath();c.ellipse(r()*W,r()*H,18+r()*44,8+r()*20,r()*3,0,7);c.fill();}});
const pavingTex=canvasTex(256,256,(c,W,H)=>{c.fillStyle='#c9c0aa';c.fillRect(0,0,W,H);const r=rng(19);
  for(let i=0;i<700;i++){c.fillStyle=`rgba(120,110,90,${r()*.25})`;c.fillRect(r()*W,r()*H,3,3);}
  c.strokeStyle='rgba(105,98,82,.75)';c.lineWidth=3;
  for(let i=0;i<=4;i++){c.beginPath();c.moveTo(i*64,0);c.lineTo(i*64,H);c.stroke();
    c.beginPath();c.moveTo(0,i*64);c.lineTo(W,i*64);c.stroke();}});
const roadMat=new THREE.MeshLambertMaterial({map:asphaltTex,vertexColors:true,
  transparent:false,opacity:1});
const walkMat=new THREE.MeshLambertMaterial({map:pavingTex,vertexColors:true,
  transparent:false,opacity:1});
const lineMat=new THREE.MeshBasicMaterial({vertexColors:true});
const areaMat=new THREE.MeshLambertMaterial({vertexColors:true,
  transparent:true,opacity:hasSat?.16:.96,depthWrite:!hasSat});

// ---------- jalan: segmen terurai ----------
const roadW={primary:12,trunk:12,secondary:10,tertiary:8.5,residential:5.6,unclassified:6,
  service:3.6,footway:1.8,path:1.5,pedestrian:6,living_street:5,track:3,steps:2,cycleway:2};
const MAIN=new Set(['primary','trunk','secondary','tertiary']);
const segments=[]; // {ax,az,bx,bz,len,dx,dz,nx,nz,name,cls,w,ow,lanes,heading}
for(const r of DATA.roads){
  const pts=r.p;if(!pts||pts.length<2)continue;
  const lanes=r.l?parseInt(r.l):0;
  const w=lanes>0?clamp(Math.max((roadW[r.c]||5)*.88,lanes*3.3),3.4,15):(roadW[r.c]||5);
  for(let i=0;i<pts.length-1;i++){
    let ax=pts[i][0],az=-pts[i][1],bx=pts[i+1][0],bz=-pts[i+1][1];
    let len=Math.hypot(bx-ax,bz-az);if(len<.4)continue;
    const steps=Math.max(1,Math.ceil(len/40)); // potong maks 40 m utk chunk/markah
    for(let s=0;s<steps;s++){
      const t0=s/steps,t1=(s+1)/steps;
      const x0=lerp(ax,bx,t0),z0=lerp(az,bz,t0),x1=lerp(ax,bx,t1),z1=lerp(az,bz,t1);
      const dx=x1-x0,dz=z1-z0,L=Math.hypot(dx,dz);
      segments.push({ax:x0,az:z0,bx:x1,bz:z1,len:L,dx:dx/L,dz:dz/L,nx:-dz/L,nz:dx/L,
        name:r.n||'',cls:r.c||'',w,ow:!!r.ow,lanes,heading:Math.atan2(dx,dz),road:r});
    }
  }
}
function nearestSegment(x,z,filter){
  let best=null,bd=1e18,bt=0;
  for(const s of segments){if(filter&&!filter(s))continue;
    const vx=x-s.ax,vz=z-s.az;let t=(vx*s.dx+vz*s.dz)/s.len;t=clamp(t,0,1);
    const px=s.ax+s.dx*s.len*t,pz=s.az+s.dz*s.len*t;
    const d=(x-px)**2+(z-pz)**2;if(d<bd){bd=d;best=s;bt=t;}}
  return{seg:best,dist:Math.sqrt(bd),t:bt};
}

// titik spawn: Jl. Ahmad Yani dekat titik screenshot, menghadap menyusuri jalan (ke timur)
const spawn={x:-70,z:545,heading:Math.PI/2};
{
  const near=nearestSegment(spawn.x,spawn.z,s=>/Ahmad Yani/.test(s.name));
  if(near.seg){const s=near.seg,t=near.t;
    spawn.x=s.ax+s.dx*s.len*t;spawn.z=s.az+s.dz*s.len*t;
    spawn.heading=s.dx>=0?s.heading:s.heading+Math.PI;}
}
const ALUN={x:-786,z:562,heading:0}; // tepi utara alun-alun, hadap selatan ke lapangan
let alunArea=null;
for(const a of DATA.areas){if(/alun/i.test(a.n||'')){alunArea=a;const p=a.p;
  const xs=p.map(q=>q[0]),zs=p.map(q=>-q[1]);
  ALUN.x=(Math.min(...xs)+Math.max(...xs))/2;
  ALUN.z=Math.min(...zs)+5;break;}}
const CILEDUG={x:-282,z:665,heading:0};
{const near=nearestSegment(CILEDUG.x,CILEDUG.z,s=>/Ciledug/.test(s.name));
 if(near.seg){const s=near.seg,t=near.t;CILEDUG.x=s.ax+s.dx*s.len*t;CILEDUG.z=s.az+s.dz*s.len*t;
   CILEDUG.heading=s.dz>=0?s.heading:s.heading+Math.PI;}}

// ---------- area (taman/lapangan/parkir/air) ----------
const areaCols={park:0x6fae52,garden:0x7cb45e,grass:0x86b95f,meadow:0x93bd68,forest:0x4d7d3e,
  wood:0x527f42,pitch:0x5da24e,playground:0x9dbb6a,cemetery:0x7d9b6a,parking:0x8d8d90,
  water:0x3d7ea6,river:0x3d7ea6,lake:0x3d7ea6,school:0xcbb98f,square:0xcac0a4,plaza:0xcac0a4,
  retail:0xc9bda2,commercial:0xc9bda2,residential:0xbdb49a,construction:0xa98a68,brownfield:0xa98a68,
  farmland:0xa9b96a,orchard:0x7fa856,scrub:0x8aa860,recreation_ground:0x7cb45e,common:0x7cb45e,
  grassland:0x93bd68,marketplace:0xc9bda2,leisure:0x7cb45e,amenity:0xcac0a4};
function cleanPoly(p){const out=[];for(const q of p){const pt=[q[0],-q[1]];
  if(!out.length||Math.hypot(pt[0]-out[out.length-1][0],pt[1]-out[out.length-1][1])>.05)out.push(pt);}
  if(out.length>1&&Math.hypot(out[0][0]-out[out.length-1][0],out[0][1]-out[out.length-1][1])<.05)out.pop();
  return out;}
function triangulate(pts){ // pts [[x,z]...] -> daftar [i,j,k] normal ke atas
  try{const contour=pts.map(p=>new THREE.Vector2(p[0],p[1]));
    const faces=THREE.ShapeUtils.triangulateShape(contour,[]);
    return faces.map(f=>{const a=pts[f[0]],b=pts[f[1]],c=pts[f[2]];
      const ny=(b[1]-a[1])*(c[0]-a[0])-(b[0]-a[0])*(c[1]-a[1]);
      return ny<0?[f[0],f[2],f[1]]:f;});
  }catch(e){const f=[];for(let i=1;i<pts.length-1;i++)f.push([0,i,i+1]);return f;}}
for(const a of DATA.areas){
  const pts=cleanPoly(a.p||[]);if(pts.length<3)continue;
  const cx=pts.reduce((s,p)=>s+p[0],0)/pts.length,cz=pts.reduce((s,p)=>s+p[1],0)/pts.length;
  const chunk=getChunk(cx,cz);
  const col=areaCols[a.k]||(/alun/i.test(a.n||'')?0x7cb45e:0xa9a184);
  for(const f of triangulate(pts)){
    const A=pts[f[0]],B=pts[f[1]],C=pts[f[2]];
    chunk.area.tri([A[0],.015,A[1]],[B[0],.015,B[1]],[C[0],.015,C[1]],
      [A[0]/8,A[1]/8],[B[0]/8,B[1]/8],[C[0]/8,C[1]/8],col);}
}

// ---------- bangunan footprint OSM ----------
const buildings=[]; // utk tabrakan + detail depan
const wallTints=[0xffffff,0xf7ead2,0xf3dcc8,0xe4ecd9,0xdfe8f0,0xf9e8e0,0xfff6da,0xe9e2f2];
const gentengCols=[0xffffff,0xe8c4b0,0xd9a184,0xc98a6a,0xf0d8c4];
const sengCols=[0xffffff,0xd8dde0,0xb9c4c9,0xe6d9c9];
const betonCols=[0xffffff,0xe2ddd2,0xcfc9ba];
function parseRoofColour(rc){
  if(!rc)return null;const s=String(rc).trim().toLowerCase();
  if(/tile|genteng|clay/.test(s))return{kind:'genteng',col:0xe8c4b0};
  if(/metal|tin|seng|zinc|steel|aluminium/.test(s))return{kind:'seng',col:0xffffff};
  if(/concrete|beton|asphalt|slate/.test(s))return{kind:'beton',col:0xffffff};
  if(/thatch|grass|straw/.test(s))return{kind:'genteng',col:0xc9a86a};
  if(/^#[0-9a-f]{6}$/.test(s))return new THREE.Color(s);
  if(/^#[0-9a-f]{3}$/.test(s))return new THREE.Color('#'+s[1]+s[1]+s[2]+s[2]+s[3]+s[3]);
  const named={red:0x9c4a38,brown:0x7a4a34,grey:0x8d9296,gray:0x8d9296,black:0x3a3a3c,
    white:0xe8e6de,green:0x4d7d5a,blue:0x4a6d8c,orange:0xc96a3a,silver:0xb9c0c4};
  return named[s]?new THREE.Color(named[s]):null;}
function facadeKind(b,area,distMain){
  const n=(b.n||'').toLowerCase(),t=(b.t||'').toLowerCase();
  if(t==='mosque'||/masjid|musholla|mushola/.test(n))return'masjid';
  if(t==='school'||/sekolah|smp|sma|smk|\bsd\b|madrasah|kampus|universitas/.test(n))return'sekolah';
  if(/klinik|apotek|rumah sakit|\brs\b|puskesmas/.test(n))return'klinik';
  if(t==='retail'||/plaza|toserba|super|mall|cityplaza|yogya|asia/.test(n))return'plaza';
  if(t==='manufacture'||t==='warehouse'||t==='industrial'||/gudang|pabrik/.test(n))return'gudang';
  if(t==='office'||t==='bank'||t==='train_station'||/kantor|bank|stasiun|telkom|pos|bpr|bri|bjb/.test(n))return'kantor';
  if(t==='house'||t==='residential'||t==='detached'||t==='stilt_house')return'rumah';
  if(area>900)return'gudang';
  if(distMain<26)return['ruko','ruko2','ruko3'][hash(b.n||'')%3===0?0:1]; // diganti hash posisi di bawah
  if(distMain<60)return'rumah';
  return area<130?'rumah':'ruko';
}
for(const b of DATA.buildings){
  let pts=cleanPoly(b.p||[]);if(pts.length<3)continue;
  // normalisasi winding: CCW di koordinat data (x timur, y utara) => fasad tidak terbalik cermin
  let signed=0;const raw=b.p;
  for(let i=0;i<raw.length;i++){const a=raw[i],d=raw[(i+1)%raw.length];signed+=a[0]*d[1]-d[0]*a[1];}
  if(signed<0)pts.reverse();
  const cx=pts.reduce((s,p)=>s+p[0],0)/pts.length,cz=pts.reduce((s,p)=>s+p[1],0)/pts.length;
  let area=0;for(let i=0;i<pts.length;i++){const a=pts[i],d=pts[(i+1)%pts.length];area+=a[0]*d[1]-d[0]*a[1];}
  area=Math.abs(area)/2;if(area<4)continue;
  // jarak tiap sisi ke jalan utama terdekat (kandidat segmen sekitar bbox)
  let bbMinx=1e9,bbMaxx=-1e9,bbMinz=1e9,bbMaxz=-1e9;
  for(const p of pts){bbMinx=Math.min(bbMinx,p[0]);bbMaxx=Math.max(bbMaxx,p[0]);
    bbMinz=Math.min(bbMinz,p[1]);bbMaxz=Math.max(bbMaxz,p[1]);}
  const candSegs=segments.filter(sg=>MAIN.has(sg.cls)&&
    Math.max(sg.ax,sg.bx)>bbMinx-48&&Math.min(sg.ax,sg.bx)<bbMaxx+48&&
    Math.max(sg.az,sg.bz)>bbMinz-48&&Math.min(sg.az,sg.bz)<bbMaxz+48);
  const edgeDist=pts.map((a,i)=>{const d=pts[(i+1)%pts.length];
    const mx=(a[0]+d[0])/2,mz=(a[1]+d[1])/2;let bd=1e9;
    for(const sg of candSegs){let t=((mx-sg.ax)*sg.dx+(mz-sg.az)*sg.dz)/sg.len;
      t=clamp(t,0,1);const px=sg.ax+sg.dx*sg.len*t,pz=sg.az+sg.dz*sg.len*t;
      const dd=Math.hypot(mx-px,mz-pz);if(dd<bd)bd=dd;}
    return bd;});
  const distMainEdge=Math.min(...edgeDist);
  const hSeed=hash(Math.round(cx)+','+Math.round(cz));
  let kind=facadeKind(b,area,distMainEdge);
  if(kind==='ruko'||kind==='ruko2'||kind==='ruko3')kind=['ruko','ruko2','ruko3'][hSeed%3];
  let h=b.h||6;
  if(kind==='plaza')h=Math.max(h,10);
  if(kind==='kantor')h=Math.max(h,7.5);
  if(kind==='masjid')h=Math.max(h,7);
  if(h===6)h=5.6+(hSeed%5)*.45; // variasi deterministik 5,6-7,4 m
  let frontI=0,frontScore=1e18;
  for(let i=0;i<pts.length;i++){const a=pts[i],d=pts[(i+1)%pts.length];
    const len=Math.hypot(d[0]-a[0],d[1]-a[1]);
    const score=edgeDist[i]-len*.3;
    if(score<frontScore){frontScore=score;frontI=i;}}
  const chunk=getChunk(cx,cz);
  const tint=wallTints[hSeed%wallTints.length];
  const def=FACADE_DEFS.find(d=>d.id===kind),sideDef=FACADE_DEFS.find(d=>d.id==='samping');
  let per=hSeed%17;
  const frontEdge={};
  for(let i=0;i<pts.length;i++){
    const a=pts[i],d=pts[(i+1)%pts.length];
    const len=Math.hypot(d[0]-a[0],d[1]-a[1]);if(len<.25)continue;
    const isFront=i===frontI||(edgeDist[i]<26&&len>6);
    const useDef=isFront?def:sideDef;
    const key=useDef.id;
    if(!chunk.wall[key])chunk.wall[key]=new Buf();
    const u0=per/useDef.w,u1=(per+len)/useDef.w;
    const v1=clamp(h/useDef.h,.8,1.25);
    chunk.wall[key].quad([a[0],0,a[1]],[d[0],0,d[1]],[d[0],h,d[1]],[a[0],h,a[1]],
      u0,u1,0,v1,isFront?tint:0xe9e2d2);
    if(isFront){const ex=(d[0]-a[0])/len,ez=(d[1]-a[1])/len;
      Object.assign(frontEdge,{ax:a[0],az:a[1],bx:d[0],bz:d[1],len,
        mx:(a[0]+d[0])/2,mz:(a[1]+d[1])/2,ex,ez,nx:-ez,nz:ex});}
    per+=len;
  }
  // atap mengikuti bentuk footprint (flat cap triangulasi shape)
  const rc=parseRoofColour(b.rc);
  let roofKind,roofCol;
  if(rc&&rc.kind){roofKind=rc.kind;roofCol=rc.col;}
  else if(rc){roofKind='beton';roofCol=rc;}
  else if(kind==='rumah'||((kind.startsWith('ruko'))&&area<260)){
    roofKind=hSeed%4===0?'seng':'genteng';
    roofCol=roofKind==='genteng'?gentengCols[hSeed%gentengCols.length]:sengCols[hSeed%sengCols.length];}
  else if(kind==='gudang'){roofKind='seng';roofCol=sengCols[hSeed%sengCols.length];}
  else{roofKind=hSeed%3===0?'seng':'beton';
    roofCol=roofKind==='seng'?sengCols[hSeed%sengCols.length]:betonCols[hSeed%betonCols.length];}
  if(!chunk.roof[roofKind])chunk.roof[roofKind]=new Buf();
  const rb=chunk.roof[roofKind];
  for(const f of triangulate(pts)){
    const A=pts[f[0]],B=pts[f[1]],C=pts[f[2]];
    rb.tri([A[0],h+.03,A[1]],[B[0],h+.03,B[1]],[C[0],h+.03,C[1]],
      [A[0]/5.5,A[1]/5.5],[B[0]/5.5,B[1]/5.5],[C[0]/5.5,C[1]/5.5],roofCol);}
  // parapet tipis keliling atap (ruko/kantor/plaza terbaca dari jalan)
  if(kind!=='rumah'){
    for(let i=0;i<pts.length;i++){const a=pts[i],d=pts[(i+1)%pts.length];
      const len=Math.hypot(d[0]-a[0],d[1]-a[1]);if(len<.4)continue;
      rb.quad([a[0],h-.32,a[1]],[d[0],h-.32,d[1]],[d[0],h+.14,d[1]],[a[0],h+.14,a[1]],
        0,len/5.5,0,.1,0x8a7a68);}}
  let minx=1e9,maxx=-1e9,minz=1e9,maxz=-1e9;
  for(const p of pts){minx=Math.min(minx,p[0]);maxx=Math.max(maxx,p[0]);
    minz=Math.min(minz,p[1]);maxz=Math.max(maxz,p[1]);}
  buildings.push({pts,cx,cz,h,kind,name:b.n||'',area,front:frontEdge,
    distMain:distMainEdge,minx,maxx,minz,maxz,seed:hSeed});
}
// grid tabrakan
const bGrid=new Map();
for(const b of buildings){
  for(let gx=Math.floor(b.minx/50);gx<=Math.floor(b.maxx/50);gx++)
    for(let gz=Math.floor(b.minz/50);gz<=Math.floor(b.maxz/50);gz++){
      const k=gx+','+gz;if(!bGrid.has(k))bGrid.set(k,[]);bGrid.get(k).push(b);}}
function insideBuilding(x,z){
  const list=bGrid.get(Math.floor(x/50)+','+Math.floor(z/50));if(!list)return false;
  for(const b of list){
    if(x<b.minx||x>b.maxx||z<b.minz||z>b.maxz)continue;
    let inside=false;const pts=b.pts;
    for(let i=0,j=pts.length-1;i<pts.length;j=i++){
      const xi=pts[i][0],zi=pts[i][1],xj=pts[j][0],zj=pts[j][1];
      if(((zi>z)!==(zj>z))&&(x<(xj-xi)*(z-zi)/(zj-zi)+xi))inside=!inside;}
    if(inside)return true;}
  return false;
}

// ---------- jalan: aspal terangkat + trotoar + marka ----------
const intersections=[]; // {x,z,arms:[{dx,dz,w,name}]}
{
  const ends=new Map();
  for(const r of DATA.roads){
    if(!MAIN.has(r.c)||!r.p||r.p.length<2)continue;
    const p0=r.p[0],p1=r.p[r.p.length-1];
    const a=r.p[1],b=r.p[r.p.length-2];
    for(const [p,q] of [[p0,a],[p1,b]]){
      const k=p[0]+','+p[1];
      if(!ends.has(k))ends.set(k,{x:p[0],z:-p[1],arms:[]});
      const dx=q[0]-p[0],dz=-(q[1]-p[1]),L=Math.hypot(dx,dz)||1;
      ends.get(k).arms.push({dx:dx/L,dz:dz/L,w:roadW[r.c]||8,name:r.n||''});}}
  for(const e of ends.values()){
    const dirs=[];
    for(const arm of e.arms)if(!dirs.some(d=>Math.abs(d.dx*arm.dz-d.dz*arm.dx)<.35&&d.dx*arm.dx+d.dz*arm.dz>0))dirs.push(arm);
    if(dirs.length>=3)intersections.push({x:e.x,z:e.z,arms:dirs});}
}
const zebraCenters=[];
function addZebra(cx,cz,dx,dz,w){
  if(zebraCenters.some(p=>Math.hypot(p[0]-cx,p[1]-cz)<11))return;
  zebraCenters.push([cx,cz]);
  const nx=-dz,nz=dx,chunk=getChunk(cx,cz);
  const stripes=Math.max(3,Math.floor((w-1.2)/1.35));
  for(let i=0;i<stripes;i++){
    const off=(i-(stripes-1)/2)*1.35;
    const sx=cx+nx*off,sz=cz+nz*off;
    chunk.line.ground(sx-dx*1.7,sz-dz*1.7,sx+dx*1.7,sz+dz*1.7,nx,nz,.34,.1,0,1,0,1,0xf4f4f0);}}
for(const s of segments){
  const mx=(s.ax+s.bx)/2,mz=(s.az+s.bz)/2,chunk=getChunk(mx,mz);
  const isMain=MAIN.has(s.cls),isPath=['footway','path','steps','cycleway'].includes(s.cls);
  if(isMain||s.cls==='pedestrian') // trotoar jalan utama
    chunk.walk.ground(s.ax,s.az,s.bx,s.bz,s.nx,s.nz,s.w/2+1.9,.035,0,(s.w+3.8)/3.2,0,s.len/3.2,0xffffff);
  else if(!isPath)
    chunk.walk.ground(s.ax,s.az,s.bx,s.bz,s.nx,s.nz,s.w/2+.55,.03,0,1,0,s.len/3.2,0xe6ddc9);
  chunk.road.ground(s.ax,s.az,s.bx,s.bz,s.nx,s.nz,s.w/2,.06,0,s.w/7,0,s.len/7,
    isPath?0xd8c9a8:0xffffff);
  if(s.w>=5&&!isPath){
    // marka tepi solid
    for(const sd of[1,-1]){
      const ox=s.nx*(s.w/2-.32)*sd,oz=s.nz*(s.w/2-.32)*sd;
      chunk.line.ground(s.ax+ox,s.az+oz,s.bx+ox,s.bz+oz,s.nx,s.nz,.075,.09,0,1,0,1,0xf2f2ec);}
    // marka tengah putus-putus (kuning bila dua arah, putih bila searah)
    const midCol=s.ow?0xf4f4f0:0xf2e3b3;
    const dash=2.4,gap=4.2;
    for(let d=0;d<s.len-1;d+=dash+gap){
      const t0=d/s.len,t1=Math.min(1,(d+dash)/s.len);
      chunk.line.ground(lerp(s.ax,s.bx,t0),lerp(s.az,s.bz,t0),
        lerp(s.ax,s.bx,t1),lerp(s.az,s.bz,t1),s.nx,s.nz,.07,.09,0,1,0,1,midCol);}
    // garis lajur bila lanes >= 3
    if(s.lanes>=3)for(const sd of[1,-1]){
      const ox=s.nx*s.w/6*sd,oz=s.nz*s.w/6*sd;
      for(let d=1.5;d<s.len-1;d+=6.2){
        const t0=d/s.len,t1=Math.min(1,(d+3)/s.len);
        chunk.line.ground(lerp(s.ax,s.bx,t0)+ox,lerp(s.az,s.bz,t0)+oz,
          lerp(s.ax,s.bx,t1)+ox,lerp(s.az,s.bz,t1)+oz,s.nx,s.nz,.07,.09,0,1,0,1,0xf4f4f0);}}
  }
}
// zebra: crossings dari data + persimpangan utama
for(const cr of DATA.crossings){
  const near=nearestSegment(cr.x,-cr.y,s=>MAIN.has(s.cls));
  if(near.seg)addZebra(cr.x,-cr.y,near.seg.dx,near.seg.dz,near.seg.w);}
for(const it of intersections){
  if(Math.hypot(it.x-spawn.x,it.z-spawn.z)>720)continue;
  for(const arm of it.arms)
    addZebra(it.x+arm.dx*(arm.w/2+3.4),it.z+arm.dz*(arm.w/2+3.4),arm.dx,arm.dz,arm.w);}

// ---------- mesh chunk ----------
const chunkGroups=[];
for(const c of chunks.values()){
  const g=new THREE.Group();
  const area=c.area.build(areaMat,{order:1});if(area)g.add(area);
  const walk=c.walk.build(walkMat,{order:2});if(walk)g.add(walk);
  const road=c.road.build(roadMat,{order:3});if(road)g.add(road);
  const line=c.line.build(lineMat,{order:4});if(line)g.add(line);
  for(const [k,buf] of Object.entries(c.wall)){
    const m=buf.build(facadeMats[k],{shadow:true});if(m)g.add(m);}
  for(const [k,buf] of Object.entries(c.roof)){
    const m=buf.build(roofMats[k],{});if(m)g.add(m);}
  g.userData={cx:c.cx,cz:c.cz};scene.add(g);chunkGroups.push(g);
}

// ---------- papan nama / label canvas ----------
const detailObjs=[],walkers=[],signals=[];
function fitFont(c,text,maxW,base){let fs=base;c.font=`900 ${fs}px system-ui,sans-serif`;
  while(c.measureText(text).width>maxW&&fs>10){fs-=3;c.font=`900 ${fs}px system-ui,sans-serif`;}return fs;}
function signPlane(text,bg,fg='#fff',w=2.4,h=.8){
  const t=canvasTex(512,Math.max(64,Math.round(512*h/w)),(c,W,H)=>{
    c.fillStyle=bg;c.fillRect(0,0,W,H);
    c.strokeStyle='rgba(255,255,255,.92)';c.lineWidth=9;c.strokeRect(7,7,W-14,H-14);
    c.fillStyle=fg;c.textAlign='center';c.textBaseline='middle';
    const words=text.split(' ');
    if(words.length>2&&W<H*2.4){fitFont(c,words.slice(0,2).join(' '),W-36,H*.34);
      c.fillText(words.slice(0,2).join(' '),W/2,H*.28);
      fitFont(c,words.slice(2).join(' '),W-36,H*.34);
      c.fillText(words.slice(2).join(' '),W/2,H*.72);}
    else{fitFont(c,text,W-36,H*.5);c.fillText(text,W/2,H/2+2);}},false);
  const mat=new THREE.MeshBasicMaterial({map:t});
  const g=new THREE.Group();
  const front=new THREE.Mesh(new THREE.PlaneGeometry(w,h),mat);front.position.z=.016;g.add(front);
  const back=new THREE.Mesh(new THREE.PlaneGeometry(w,h),mat);
  back.position.z=-.016;back.rotation.y=Math.PI;g.add(back);
  return g;}
function addDetail(g,x,z,ry=0){g.position.set(x,0,z);if(ry)g.rotation.y=ry;
  scene.add(g);detailObjs.push(g);return g;}
const MAT={
  trunk:new THREE.MeshLambertMaterial({color:0x6b4a2f}),
  leaf:new THREE.MeshLambertMaterial({color:0x3e7d32}),
  leaf2:new THREE.MeshLambertMaterial({color:0x558b2f}),
  leaf3:new THREE.MeshLambertMaterial({color:0x2f6b2a}),
  pole:new THREE.MeshLambertMaterial({color:0x7a7f84}),
  dark:new THREE.MeshLambertMaterial({color:0x2c2f33}),
  white:new THREE.MeshLambertMaterial({color:0xf2f2ee}),
  shadow:new THREE.MeshBasicMaterial({color:0x14200f,transparent:true,opacity:.26,depthWrite:false}),
};
const GEO={
  trunk:new THREE.CylinderGeometry(.14,.22,3.1,7),
  canopy:new THREE.IcosahedronGeometry(1,1),
  pole:new THREE.CylinderGeometry(.08,.11,8.6,7),
  blob:new THREE.CircleGeometry(1,18),
  pot:new THREE.CylinderGeometry(.3,.23,.46,9),
  ac:new THREE.BoxGeometry(.86,.6,.3),
};
function blobShadow(parent,x,z,r,op=.26){const m=new THREE.Mesh(GEO.blob,
  op===.26?MAT.shadow:new THREE.MeshBasicMaterial({color:0x14200f,transparent:true,opacity:op,depthWrite:false}));
  m.rotation.x=-Math.PI/2;m.position.set(x,.09,z);m.scale.set(r,r*.72,1);m.renderOrder=5;parent.add(m);return m;}
function tree(x,z,s=1,seed=1){const r=rng(seed);const g=new THREE.Group();
  const tr=new THREE.Mesh(GEO.trunk,MAT.trunk);tr.position.y=1.55;tr.castShadow=true;g.add(tr);
  const cols=[MAT.leaf,MAT.leaf2,MAT.leaf3];
  for(let i=0;i<2;i++){const c=new THREE.Mesh(GEO.canopy,cols[(seed+i)%3]);
    const rad=1.18+r()*.6;c.scale.set(rad,rad*.78,rad);
    c.position.set((r()-.5)*1.5,3.45+r()*1.05,(r()-.5)*1.5);
    c.castShadow=true;g.add(c);}
  blobShadow(g,.7,.5,2.3,.22);
  g.scale.setScalar(s);return addDetail(g,x,z,r()*6.28);}
function poleLamp(x,z,ry,withLamp){const g=new THREE.Group();
  const p=new THREE.Mesh(GEO.pole,MAT.pole);p.position.y=4.3;g.add(p);
  const cross=new THREE.Mesh(new THREE.BoxGeometry(1.7,.08,.08),MAT.pole);
  cross.position.y=8.15;g.add(cross);
  const cross2=new THREE.Mesh(new THREE.BoxGeometry(1.3,.07,.07),MAT.pole);
  cross2.position.y=7.55;g.add(cross2);
  if(withLamp){const arm=new THREE.Mesh(new THREE.BoxGeometry(.07,.07,1.7),MAT.pole);
    arm.position.set(0,7.0,.8);g.add(arm);
    const lamp=new THREE.Mesh(new THREE.BoxGeometry(.3,.11,.62),MAT.white);
    lamp.position.set(0,6.95,1.6);g.add(lamp);}
  return addDetail(g,x,z,ry);}
function gerobak(x,z,ry,seed){const r=rng(seed);const g=new THREE.Group();
  const cols=[0x2e7d6b,0xc62828,0x1565c0,0xef6c00,0x6a1b9a];
  const box=new THREE.Mesh(new THREE.BoxGeometry(1.75,1.02,.95),
    new THREE.MeshLambertMaterial({color:cols[seed%cols.length]}));
  box.position.y=.95;box.castShadow=true;g.add(box);
  const glass=new THREE.Mesh(new THREE.BoxGeometry(1.62,.56,.86),
    new THREE.MeshLambertMaterial({color:0xbfe3ea,transparent:true,opacity:.5}));
  glass.position.y=1.76;g.add(glass);
  const umbCols=[0xe65100,0x2e7d32,0x1565c0,0xc62828,0xf9a825];
  const umb=new THREE.Mesh(new THREE.ConeGeometry(1.6,.52,10),
    new THREE.MeshLambertMaterial({color:umbCols[seed%umbCols.length],side:THREE.DoubleSide}));
  umb.position.y=2.82;umb.castShadow=true;g.add(umb);
  const stick=new THREE.Mesh(new THREE.CylinderGeometry(.033,.033,1.7,6),MAT.trunk);
  stick.position.y=2.05;g.add(stick);
  for(const sx of[-.66,.66]){const wh=new THREE.Mesh(new THREE.CylinderGeometry(.3,.3,.08,12),MAT.dark);
    wh.rotation.x=Math.PI/2;wh.position.set(sx,.3,.5);g.add(wh);}
  const foods=['BAKSO • MIE AYAM','ES TEH • GORENGAN','SATE • LONTONG','DODOL GARUT','NASI KUNING','SEBLAK • BASRENG'];
  const sign=signPlane(foods[seed%foods.length],'#c62828','#fff',1.72,.4);
  sign.position.set(0,1.02,.5);g.add(sign);
  const stool=new THREE.Mesh(new THREE.BoxGeometry(1.5,.09,.34),MAT.trunk);
  stool.position.set(0,.46,.78);g.add(stool);
  blobShadow(g,0,0,1.5);
  return addDetail(g,x,z,ry);}
function becakGroup(seed){const g=new THREE.Group();
  const cols=[0x1565c0,0x2e7d32,0xc62828,0x6a1b9a];
  const seat=new THREE.Mesh(new THREE.BoxGeometry(1.12,.5,.78),
    new THREE.MeshLambertMaterial({color:cols[seed%cols.length]}));
  seat.position.set(0,.72,.42);seat.castShadow=true;g.add(seat);
  const back=new THREE.Mesh(new THREE.BoxGeometry(1.12,.62,.14),
    new THREE.MeshLambertMaterial({color:0x37474f}));
  back.position.set(0,1.05,.78);g.add(back);
  const hood=new THREE.Mesh(new THREE.CylinderGeometry(.6,.6,1.08,12,1,true,0,Math.PI),
    new THREE.MeshLambertMaterial({color:0x263238,side:THREE.DoubleSide}));
  hood.rotation.z=Math.PI/2;hood.rotation.y=Math.PI/2;hood.position.set(0,1.02,.5);g.add(hood);
  const frame=new THREE.Mesh(new THREE.BoxGeometry(.14,.62,1.2),MAT.dark);
  frame.position.set(0,.62,-.55);g.add(frame);
  const saddle=new THREE.Mesh(new THREE.BoxGeometry(.34,.09,.3),MAT.dark);
  saddle.position.set(0,1.02,-.85);g.add(saddle);
  for(const [wx,wz] of[[-.56,.52],[.56,.52],[0,-1.08]]){
    const wh=new THREE.Mesh(new THREE.TorusGeometry(.31,.04,8,20),MAT.dark);
    wh.position.set(wx,.31,wz);g.add(wh);}
  blobShadow(g,0,0,1.15);
  return g;}
function personGroup(seed){const g=new THREE.Group();const r=rng(seed);
  const cols=[0xc62828,0x1565c0,0x2e7d32,0xef6c00,0x6a1b9a,0x00838f,0xad1457,0x37474f];
  const body=new THREE.Mesh(new THREE.CapsuleGeometry(.2,.6,4,10),
    new THREE.MeshLambertMaterial({color:cols[seed%cols.length]}));
  body.position.y=1.0;body.castShadow=true;g.add(body);
  const legs=new THREE.Mesh(new THREE.CylinderGeometry(.16,.19,.55,8),
    new THREE.MeshLambertMaterial({color:[0x263238,0x4e342e,0x37474f][seed%3]}));
  legs.position.y=.32;g.add(legs);
  const head=new THREE.Mesh(new THREE.SphereGeometry(.165,12,10),
    new THREE.MeshLambertMaterial({color:0xc68863}));
  head.position.y=1.66;g.add(head);
  if(seed%3===0){ // kerudung warna-warni
    const hijab=new THREE.Mesh(new THREE.SphereGeometry(.19,12,10,0,Math.PI*2,0,1.9),
      new THREE.MeshLambertMaterial({color:[0xf8bbd0,0xbbdefb,0xd1c4e9,0xfff9c4][seed%4],side:THREE.DoubleSide}));
    hijab.position.y=1.7;g.add(hijab);
    const drape=new THREE.Mesh(new THREE.ConeGeometry(.27,.5,10,1,true),
      hijab.material);drape.position.y=1.32;g.add(drape);
  }else{const hair=new THREE.Mesh(new THREE.SphereGeometry(.172,12,8,0,Math.PI*2,0,1.25),MAT.dark);
    hair.position.y=1.7;g.add(hair);}
  if(r()<.6){const bag=new THREE.Mesh(new THREE.BoxGeometry(.3,.38,.14),
    new THREE.MeshLambertMaterial({color:cols[(seed+3)%cols.length]}));
    bag.position.set(.3,1.0,0);g.add(bag);}
  blobShadow(g,0,0,.5,.3);
  return g;}
// sprite kendaraan yang sudah ada, sebagai bidang berorientasi arah jalan
const vehicleTex={};
for(const f of['car-silver','suv-white','car-blue','pickup-orange','angkot','truck-red','player'])
  vehicleTex[f]=loadTex('assets/'+f+'.webp');
const vehicleSize={'car-silver':[2.0,1.46],'suv-white':[2.05,1.5],'car-blue':[1.95,1.17],
  'pickup-orange':[2.05,1.36],'angkot':[2.1,1.74],'truck-red':[2.25,2.0],'player':[.98,1.7]};
function vehiclePlane(img){const [w,h]=vehicleSize[img]||[2,1.5];
  const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),
    new THREE.MeshBasicMaterial({map:vehicleTex[img],transparent:true,side:THREE.DoubleSide,alphaTest:.08}));
  m.position.y=h/2;const g=new THREE.Group();g.add(m);blobShadow(g,0,0,w*.62,.3);return g;}

// nama jalan di aspal, diulang tiap ~80 m di jalan bernama
const roadTextCache=new Map();
function roadTextMesh(name){
  if(!roadTextCache.has(name)){
    const label=name.replace(/^Jalan /,'Jl. ');
    const t=canvasTex(1024,192,(c,W,H)=>{c.clearRect(0,0,W,H);
      c.fillStyle='rgba(255,255,255,.94)';c.textAlign='center';c.textBaseline='middle';
      fitFont(c,label,W-30,120);c.fillText(label,W/2,H/2+4);},false);
    roadTextCache.set(name,t);}
  const w=clamp(name.length*.92,10,19);
  const m=new THREE.Mesh(new THREE.PlaneGeometry(w,w*192/1024),
    new THREE.MeshBasicMaterial({map:roadTextCache.get(name),transparent:true,depthWrite:false}));
  m.geometry.rotateX(-Math.PI/2);m.renderOrder=6;return m;}
{
  const placed=new Map(); // nama -> posisi terakhir
  for(const s of segments){
    if(!s.name||s.len<18||!MAIN.has(s.cls)&&s.cls!=='residential')continue;
    const mx=(s.ax+s.bx)/2,mz=(s.az+s.bz)/2;
    const last=placed.get(s.name);
    if(last&&Math.hypot(mx-last[0],mz-last[1])<70)continue;
    placed.set(s.name,[mx,mz]);
    const m=roadTextMesh(s.name);
    m.rotation.y=s.heading+Math.PI; // terbaca dari arah datang
    m.position.set(mx,.115,mz);
    scene.add(m);detailObjs.push(m);}
}
for(const preset of[spawn,CILEDUG]){
  const near=nearestSegment(preset.x,preset.z,sg=>!!sg.name);
  if(near.seg){const m=roadTextMesh(near.seg.name);
    m.rotation.y=preset.heading+Math.PI;
    m.position.set(preset.x+Math.sin(preset.heading)*20,.115,
      preset.z+Math.cos(preset.heading)*20);
    scene.add(m);detailObjs.push(m);}}
// pin POI ala Maps
function poiPin(name){
  const t=canvasTex(512,160,(c,W,H)=>{c.clearRect(0,0,W,H);
    c.fillStyle='rgba(255,255,255,.96)';
    c.beginPath();c.roundRect(56,14,W-70,74,20);c.fill();
    c.strokeStyle='rgba(0,0,0,.18)';c.lineWidth=3;c.stroke();
    c.fillStyle='#d84315';c.beginPath();c.arc(34,42,26,0,7);c.fill();
    c.beginPath();c.moveTo(16,58);c.lineTo(52,58);c.lineTo(34,104);c.closePath();c.fill();
    c.fillStyle='#fff';c.beginPath();c.arc(34,42,11,0,7);c.fill();
    c.fillStyle='#202124';c.textAlign='left';c.textBaseline='middle';
    fitFont(c,name,W-130,44);c.fillText(name,76,52);},false);
  const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:t,transparent:true,depthTest:false}));
  sp.scale.set(7.6,2.38,1);sp.center.set(.07,.12);sp.renderOrder=18;return sp;}
const poiPins=[];
for(const p of DATA.pois){
  const sp=poiPin(p.n);sp.position.set(p.x,6.4,-p.y);
  scene.add(sp);poiPins.push(sp);}
// papan nama bangunan bernama di sisi depan
for(const b of buildings){
  if(!b.name||b.front.len<3.5)continue;
  const w=clamp(b.front.len*.82,3.2,13),h=clamp(w*.16,.75,1.5);
  const cols=['#1565c0','#c62828','#2e7d32','#37474f','#6a1b9a','#0e7c86'];
  const sign=signPlane(b.name.toUpperCase(),cols[b.seed%cols.length],'#fff',w,h);
  const y=Math.min(b.h-1.1,4.6);
  sign.position.set(b.front.mx+b.front.nx*.22,y,b.front.mz+b.front.nz*.22);
  sign.rotation.y=Math.atan2(b.front.nx,b.front.nz);
  scene.add(sign);detailObjs.push(sign);
  if(b.kind==='masjid'){ // kubah + menara kecil
    const dome=new THREE.Mesh(new THREE.SphereGeometry(Math.min(4.5,Math.sqrt(b.area)*.32),18,12,0,Math.PI*2,0,Math.PI/2),
      new THREE.MeshLambertMaterial({color:0x1b7a4d}));
    dome.position.set(b.cx,b.h+.1,b.cz);dome.castShadow=true;addDetail(dome,b.cx,b.cz);
    dome.position.y=b.h+.1;
    const minaret=new THREE.Mesh(new THREE.CylinderGeometry(.55,.75,b.h+7,10),MAT.white);
    minaret.position.set(b.front.ax,b.h/2+3.5,b.front.az);addDetail(minaret,b.front.ax,b.front.az);
    minaret.position.y=(b.h+7)/2;}
}

// ---------- detail padat sepanjang jalan utama inti ----------
const CORE=[spawn,ALUN,CILEDUG];
function nearCore(x,z,r=540){return CORE.some(c=>Math.hypot(x-c.x,z-c.z)<r);}
const polePts=[];
{
  const shopNames=['APOTEK SEHAT','TOKO BERKAH','BATIK GARUTAN','BENGKEL MOTOR','FOTO COPY',
    'TOKO SEMBAKO','KULIT GARUT','SATE MARANGGI','KOPI GARUT','SALON AYU','LAUNDRY KILOAN',
    'TOKO BUKU','OPTIK MATA','JAHIT PAKAIAN','PERCETAKAN','TOKO ELEKTRONIK'];
  const signCols=['#1565c0','#c62828','#2e7d32','#ef6c00','#6a1b9a','#00838f','#ad1457'];
  const carImgs=['car-silver','suv-white','car-blue','pickup-orange','angkot'];
  let seedBase=1000;
  for(const s of segments){
    if(!MAIN.has(s.cls)||s.len<14)continue;
    const mx=(s.ax+s.bx)/2,mz=(s.az+s.bz)/2;
    if(!nearCore(mx,mz))continue;
    const r=rng(hash((s.name||s.cls)+Math.round(s.ax)+','+Math.round(s.az)));
    const step=9.5+r()*3.5;
    for(let d=3;d<s.len-2;d+=step){
     for(const side of[-1,1]){
      seedBase++;
      const t=d/s.len,px=lerp(s.ax,s.bx,t),pz=lerp(s.az,s.bz,t);
      if(intersections.some(it=>Math.hypot(px-it.x,pz-it.z)<12))continue;
      if(r()<.16)continue; // celah kosong sesekali
      const roll=r();
      const edgeX=px+s.nx*(s.w/2+1.55)*side,edgeZ=pz+s.nz*(s.w/2+1.55)*side;
      if(roll<.21){ // pohon trotoar
        if(!insideBuilding(edgeX,edgeZ))tree(edgeX,edgeZ,.85+r()*.55,seedBase);
      }else if(roll<.30){ // tiang listrik + lampu
        const tx=px+s.nx*(s.w/2+2.15)*side,tz=pz+s.nz*(s.w/2+2.15)*side;
        if(!insideBuilding(tx,tz)){poleLamp(tx,tz,s.heading,r()<.55);polePts.push([tx,tz]);}
      }else if(roll<.54){ // mobil parkir serong tepi jalan
        const vx=px+s.nx*(s.w/2-1.25)*side,vz=pz+s.nz*(s.w/2-1.25)*side;
        const g=vehiclePlane(carImgs[seedBase%carImgs.length]);
        // jalan utama inti searah: parkir menghadap arah segmen, serong keluar
        const face=s.ow||MAIN.has(s.cls)?s.heading:(side>0?s.heading:s.heading+Math.PI);
        addDetail(g,vx,vz,face+Math.PI+side*.42);
      }else if(roll<.62){ // motor parkir di trotoar
        const g=vehiclePlane('player');
        addDetail(g,edgeX,edgeZ,s.heading+Math.PI+side*.3);
      }else if(roll<.68){ // gerobak
        if(!insideBuilding(edgeX,edgeZ))gerobak(edgeX,edgeZ,Math.atan2(-s.nx*side,-s.nz*side),seedBase);
      }else if(roll<.72){ // becak menunggu
        const bx=px+s.nx*(s.w/2-1.05)*side,bz=pz+s.nz*(s.w/2-1.05)*side;
        addDetail(becakGroup(seedBase),bx,bz,s.heading);
      }else if(roll<.82){ // papan toko menjorok + AC + pot
        if(insideBuilding(edgeX,edgeZ))continue;
        const bx2=edgeX+s.nx*side*5,bz2=edgeZ+s.nz*side*5;
        const bx3=edgeX+s.nx*side*10,bz3=edgeZ+s.nz*side*10;
        if(!insideBuilding(bx2,bz2)&&!insideBuilding(bx3,bz3))continue;
        const g=new THREE.Group();
        const sg=signPlane(shopNames[seedBase%shopNames.length],
          signCols[seedBase%signCols.length],'#fff',2.5,.78);
        sg.position.y=3.35;sg.rotation.y=Math.PI/2;g.add(sg);
        const arm=new THREE.Mesh(new THREE.BoxGeometry(1.25,.06,.06),MAT.pole);
        arm.position.y=3.82;g.add(arm);
        const ac=new THREE.Mesh(GEO.ac,MAT.white);ac.position.set(.45,2.45,.34);g.add(ac);
        const pot=new THREE.Mesh(GEO.pot,new THREE.MeshLambertMaterial({color:0xa0522d}));
        pot.position.set(-.55,.23,.42);g.add(pot);
        const bush=new THREE.Mesh(GEO.canopy,MAT.leaf2);
        bush.scale.setScalar(.42);bush.position.set(-.55,.74,.42);g.add(bush);
        addDetail(g,edgeX,edgeZ,s.heading);
      }else if(roll<.91&&walkers.length<72){ // pejalan kaki di trotoar
        const g=personGroup(seedBase);scene.add(g);
        walkers.push({g,seg:s,t,side,dir:r()<.5?1:-1,sp:.028+r()*.02,phase:r()*6.28});
      }else{ // pot + semak / tambalan aspal
        if(r()<.5&&!insideBuilding(edgeX,edgeZ)){
          const g=new THREE.Group();
          const pot=new THREE.Mesh(GEO.pot,new THREE.MeshLambertMaterial({color:0x8d5a3b}));
          pot.position.y=.23;pot.scale.setScalar(1.25);g.add(pot);
          const bush=new THREE.Mesh(GEO.canopy,seedBase%2?MAT.leaf:MAT.leaf2);
          bush.scale.set(.55,.48,.55);bush.position.y=.85;g.add(bush);
          addDetail(g,edgeX,edgeZ);
        }else{
          const patch=new THREE.Mesh(GEO.blob,new THREE.MeshBasicMaterial({
            color:r()<.6?0x33363b:0x9fc6e8,transparent:true,opacity:.4,depthWrite:false}));
          patch.rotation.x=-Math.PI/2;patch.renderOrder=5;
          patch.scale.set(.8+r()*1.4,.6+r(),1);
          addDetail(patch,px+s.nx*(r()-.5)*s.w*.7,pz+s.nz*(r()-.5)*s.w*.7);
          patch.position.y=.095;}
      }
     }
    }
    // ritme pasti: pohon / parkir / tiang berkala, tidak ada ruas kosong
    const phase=hash('ritme'+Math.round(s.ax)+','+Math.round(s.az));
    for(let d=7+(phase%9);d<s.len-2;d+=23){
      seedBase++;const t=d/s.len,side=(seedBase%2)?1:-1;
      const px=lerp(s.ax,s.bx,t),pz=lerp(s.az,s.bz,t);
      if(intersections.some(it=>Math.hypot(px-it.x,pz-it.z)<11))continue;
      const ex=px+s.nx*(s.w/2+1.6)*side,ez=pz+s.nz*(s.w/2+1.6)*side;
      if(!insideBuilding(ex,ez))tree(ex,ez,.8+((seedBase*37)%40)/100,seedBase);}
    for(let d=13+(phase%11);d<s.len-2;d+=29){
      seedBase++;const t=d/s.len,side=(seedBase%2)?1:-1;
      const px=lerp(s.ax,s.bx,t),pz=lerp(s.az,s.bz,t);
      if(intersections.some(it=>Math.hypot(px-it.x,pz-it.z)<12))continue;
      const vx=px+s.nx*(s.w/2-1.25)*side,vz=pz+s.nz*(s.w/2-1.25)*side;
      const face=s.ow||MAIN.has(s.cls)?s.heading:(side>0?s.heading:s.heading+Math.PI);
      addDetail(vehiclePlane(carImgs[seedBase%carImgs.length]),vx,vz,face+Math.PI+side*.4);}
    for(let d=19+(phase%13);d<s.len-2;d+=46){
      seedBase++;const t=d/s.len,side=(phase%2)?1:-1;
      const px=lerp(s.ax,s.bx,t),pz=lerp(s.az,s.bz,t);
      const tx=px+s.nx*(s.w/2+2.15)*side,tz=pz+s.nz*(s.w/2+2.15)*side;
      if(!insideBuilding(tx,tz)){poleLamp(tx,tz,s.heading,seedBase%2===0);polePts.push([tx,tz]);}}
  }
  // kabel melengkung antar tiang terdekat (maks 2 per tiang)
  const cableMat=new THREE.LineBasicMaterial({color:0x1e2124,transparent:true,opacity:.8});
  const used=new Set();
  for(let i=0;i<polePts.length;i++){
    const near=[];
    for(let j=0;j<polePts.length;j++){if(i===j)continue;
      const d=Math.hypot(polePts[i][0]-polePts[j][0],polePts[i][1]-polePts[j][1]);
      if(d>10&&d<48)near.push([d,j]);}
    near.sort((a,b)=>a[0]-b[0]);
    for(const [d,j] of near.slice(0,2)){
      const key=Math.min(i,j)+'-'+Math.max(i,j);if(used.has(key))continue;used.add(key);
      for(const hOff of[8.15,7.55]){
        const a=new THREE.Vector3(polePts[i][0],hOff,polePts[i][1]);
        const b=new THREE.Vector3(polePts[j][0],hOff,polePts[j][1]);
        const mid=a.clone().add(b).multiplyScalar(.5);mid.y-=1.15;
        const curve=new THREE.QuadraticBezierCurve3(a,mid,b);
        const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve.getPoints(14)),cableMat);
        line.userData={cx:mid.x,cz:mid.z};
        scene.add(line);detailObjs.push(line);}}
  }
  // kanopi ruko + spanduk + AC di sisi depan bangunan dekat jalan utama
  const bannerTexts=['PROMO HARI INI','BUKA SETIAP HARI','DISKON BESAR','MAMPIR YUK','HARGA BERSAHABAT'];
  const canopyCols=[0xc62828,0x1565c0,0x2e7d32,0xef6c00,0x00838f];
  for(const b of buildings){
    if(b.distMain>24||b.front.len<4||!nearCore(b.cx,b.cz,500))continue;
    if(!['ruko','ruko2','ruko3','klinik','plaza'].includes(b.kind))continue;
    const r=rng(b.seed);
    const f=b.front,ry=Math.atan2(f.nx,f.nz);
    if(r()<.55){ // kanopi miring di atas trotoar
      const wdt=Math.min(f.len*.92,11);
      const canopy=new THREE.Mesh(new THREE.PlaneGeometry(wdt,2.0),
        new THREE.MeshLambertMaterial({color:canopyCols[b.seed%canopyCols.length],side:THREE.DoubleSide}));
      canopy.rotation.order='YXZ';canopy.rotation.y=ry;canopy.rotation.x=-Math.PI/2+.42;
      canopy.position.set(f.mx+f.nx*.95,3.05,f.mz+f.nz*.95);
      canopy.castShadow=true;scene.add(canopy);detailObjs.push(canopy);}
    if(r()<.3){ // spanduk melintang fasad
      const sp=signPlane(bannerTexts[b.seed%bannerTexts.length],
        signCols[b.seed%signCols.length],'#fff',Math.min(f.len*.8,8),.85);
      sp.position.set(f.mx+f.nx*.18,2.55,f.mz+f.nz*.18);sp.rotation.y=ry;
      scene.add(sp);detailObjs.push(sp);}
    if(r()<.65){ // AC nempel dinding depan
      const ac=new THREE.Mesh(GEO.ac,MAT.white);
      const off=(r()-.5)*f.len*.6;
      ac.position.set(f.mx+f.ex*off+f.nx*.22,2.5+r()*1.6,f.mz+f.ez*off+f.nz*.22);
      ac.rotation.y=ry;scene.add(ac);detailObjs.push(ac);}
  }
  // rambu: dilarang berhenti / batas kecepatan / penyeberangan di jalan utama
  function rambu(x,z,ry,kind){
    const g=new THREE.Group();
    const p=new THREE.Mesh(new THREE.CylinderGeometry(.045,.045,2.7,7),MAT.pole);
    p.position.y=1.35;g.add(p);
    const t=canvasTex(256,256,(c,W,H)=>{c.clearRect(0,0,W,H);
      if(kind==='cross'){c.fillStyle='#1565c0';c.beginPath();c.roundRect(18,18,220,220,26);c.fill();
        c.strokeStyle='#fff';c.lineWidth=10;c.stroke();
        c.fillStyle='#fff';for(let i=0;i<4;i++)c.fillRect(48+i*44,168,26,52);
        c.beginPath();c.arc(128,74,17,0,7);c.fill();
        c.fillRect(116,92,24,58);c.save();c.translate(128,150);c.rotate(.6);c.fillRect(-9,0,18,52);c.restore();
        c.save();c.translate(128,150);c.rotate(-.6);c.fillRect(-9,0,18,52);c.restore();
      }else{c.fillStyle='#fff';c.beginPath();c.arc(128,128,118,0,7);c.fill();
        c.strokeStyle='#c62828';c.lineWidth=27;c.stroke();
        if(kind==='stop'){c.fillStyle='#1565c0';c.beginPath();c.arc(128,128,84,0,7);c.fill();
          c.strokeStyle='#c62828';c.lineWidth=20;c.beginPath();c.moveTo(66,190);c.lineTo(190,66);c.stroke();}
        else{c.fillStyle='#202124';c.font='900 104px system-ui';c.textAlign='center';
          c.textBaseline='middle';c.fillText('40',128,134);}}},false);
    const disc=new THREE.Mesh(kind==='cross'?new THREE.PlaneGeometry(.78,.78)
      :new THREE.CircleGeometry(.42,26),
      new THREE.MeshBasicMaterial({map:t,transparent:true,side:THREE.DoubleSide}));
    disc.position.y=2.85;g.add(disc);
    return addDetail(g,x,z,ry);}
  let rambuCount=0;
  for(const s of segments){
    if(!MAIN.has(s.cls)||s.len<30)continue;
    const mx=(s.ax+s.bx)/2,mz=(s.az+s.bz)/2;
    if(!nearCore(mx,mz,480))continue;
    const h=hash('rambu'+Math.round(mx)+','+Math.round(mz));
    if(h%3!==0)continue;
    const side=h%2?1:-1;
    const x=mx+s.nx*(s.w/2+1.5)*side,z=mz+s.nz*(s.w/2+1.5)*side;
    if(insideBuilding(x,z))continue;
    rambu(x,z,s.heading+Math.PI,['stop','speed','cross'][rambuCount++%3]);}
  // papan penunjuk arah hijau di persimpangan bernama
  for(const it of intersections){
    if(Math.hypot(it.x-spawn.x,it.z-spawn.z)>560)continue;
    const named=it.arms.filter(a=>a.name);if(named.length<2)continue;
    const arm=named[0];
    const x=it.x-arm.dz*7.5,z=it.z+arm.dx*7.5;
    if(insideBuilding(x,z))continue;
    const g=new THREE.Group();
    for(const sd of[-1,1]){const p=new THREE.Mesh(new THREE.CylinderGeometry(.06,.06,3.4,7),MAT.pole);
      p.position.set(sd*1.15,1.7,0);g.add(p);}
    const label=named.map(a=>a.name.replace(/^Jalan /,'Jl. ')).slice(0,2).join('  •  ');
    const board=signPlane(label,'#0d6e3f','#fff',3.6,.85);board.position.y=3.15;g.add(board);
    addDetail(g,x,z,Math.atan2(arm.dx,arm.dz)+Math.PI);}
}
// lampu lalu lintas: data signals, fallback persimpangan inti
function trafficLight(x,z,faceHeading,offset){
  const g=new THREE.Group();
  const p=new THREE.Mesh(new THREE.CylinderGeometry(.07,.09,3.6,8),MAT.pole);
  p.position.y=1.8;g.add(p);
  const box=new THREE.Mesh(new THREE.BoxGeometry(.36,1.0,.3),MAT.dark);
  box.position.y=3.55;g.add(box);
  const cols=[0xff2d20,0xffc400,0x00c853];
  const mats=cols.map(col=>new THREE.MeshBasicMaterial({color:0x2a2d30}));
  cols.forEach((col,i)=>{
    const lamp=new THREE.Mesh(new THREE.SphereGeometry(.115,12,10),mats[i]);
    lamp.position.set(0,3.86-i*.31,.17);g.add(lamp);
    const visor=new THREE.Mesh(new THREE.BoxGeometry(.3,.05,.24),MAT.dark);
    visor.position.set(0,3.99-i*.31,.2);visor.rotation.x=.5;g.add(visor);});
  addDetail(g,x,z,faceHeading);
  signals.push({mats,cols,offset});}
if(DATA.signals.length){
  for(const sg of DATA.signals){
    const near=nearestSegment(sg.x,-sg.y,s=>MAIN.has(s.cls));
    const h=near.seg?near.seg.heading+Math.PI:0;
    trafficLight(sg.x,-sg.y,h,hash(sg.x+','+sg.y)%12);}
}else{
  const spots=intersections
    .filter(it=>Math.hypot(it.x-spawn.x,it.z-spawn.z)<620&&it.arms.length>=3)
    .sort((a,b)=>Math.hypot(a.x-spawn.x,a.z-spawn.z)-Math.hypot(b.x-spawn.x,b.z-spawn.z))
    .slice(0,7);
  for(const it of spots)for(const arm of it.arms.slice(0,3)){
    const x=it.x+arm.dx*(arm.w/2+2.6)-arm.dz*(arm.w/2+1.2);
    const z=it.z+arm.dz*(arm.w/2+2.6)+arm.dx*(arm.w/2+1.2);
    if(insideBuilding(x,z))continue;
    trafficLight(x,z,Math.atan2(-arm.dx,-arm.dz),hash(Math.round(it.x)+','+Math.round(it.z))%12);}
}
// baliho melintang GARUT KOTA di depan spawn (desain original)
{
  const fx=Math.sin(spawn.heading),fz=Math.cos(spawn.heading);
  const px=Math.cos(spawn.heading),pz=-Math.sin(spawn.heading);
  const bx=spawn.x+fx*64,bz=spawn.z+fz*64;
  const g=new THREE.Group();
  for(const sd of[-1,1]){const bp=new THREE.Mesh(new THREE.CylinderGeometry(.2,.26,11.4,9),MAT.pole);
    bp.position.set(px*9.3*sd,5.7,pz*9.3*sd);bp.castShadow=true;g.add(bp);}
  const boardTex=canvasTex(1536,384,(c,W,H)=>{
    const gr=c.createLinearGradient(0,0,W,0);
    gr.addColorStop(0,'#0d47a1');gr.addColorStop(.55,'#00838f');gr.addColorStop(1,'#2e7d32');
    c.fillStyle=gr;c.fillRect(0,0,W,H);
    c.fillStyle='#ffd54f';c.beginPath();c.arc(W*.87,H*.4,96,0,7);c.fill();
    c.fillStyle='#17452e';c.beginPath();c.moveTo(W*.6,H);c.lineTo(W*.79,H*.3);c.lineTo(W*.99,H);c.closePath();c.fill();
    c.fillStyle='#1e5c3a';c.beginPath();c.moveTo(W*.44,H);c.lineTo(W*.6,H*.48);c.lineTo(W*.78,H);c.closePath();c.fill();
    c.fillStyle='#fff';c.textAlign='left';c.textBaseline='alphabetic';
    c.font='900 132px system-ui,sans-serif';c.fillText('GARUT KOTA',54,172);
    c.font='700 60px system-ui,sans-serif';c.fillStyle='#ffe082';
    c.fillText('Kota Dodol • Kuliner • Jalan-jalan',58,278);},false);
  const boardMats=[MAT.dark,MAT.dark,MAT.dark,MAT.dark,
    new THREE.MeshBasicMaterial({map:boardTex}),new THREE.MeshBasicMaterial({map:boardTex})];
  const board=new THREE.Mesh(new THREE.BoxGeometry(18.8,4.7,.35),boardMats);
  board.position.y=9.9;board.rotation.y=spawn.heading+Math.PI;board.castShadow=true;g.add(board);
  addDetail(g,bx,bz);
}
// dressing koridor titik screenshot Jl. Ahmad Yani (parkir serong, becak, gerobak)
{
  const fx=Math.sin(spawn.heading),fz=Math.cos(spawn.heading);
  const rx=-Math.cos(spawn.heading),rz=Math.sin(spawn.heading); // kanan arah jalan
  const at=(d,side)=>[spawn.x+fx*d+rx*side,spawn.z+fz*d+rz*side];
  const park=(img,d,side,serong)=>{const [x,z]=at(d,side);
    addDetail(vehiclePlane(img),x,z,spawn.heading+Math.PI+serong);};
  park('suv-white',19,3.6,.42);
  park('car-silver',32,3.7,.38);
  park('car-blue',40,-3.7,-.4);
  park('pickup-orange',52,3.7,.4);
  park('player',11,6.1,.3);
  park('player',47,-6.2,-.3);
  {const [x,z]=at(27,1.0);const g=becakGroup(777);
    const driver=personGroup(778);driver.position.set(0,.28,-.85);
    driver.scale.setScalar(.92);g.add(driver);
    const pass=personGroup(779);pass.position.set(.25,.22,.45);
    pass.scale.setScalar(.88);g.add(pass);
    addDetail(g,x,z,spawn.heading);}
  {const [x,z]=at(23,-6.5);if(!insideBuilding(x,z))gerobak(x,z,0,780);}
  {const [x,z]=at(13,-6.9);if(!insideBuilding(x,z))tree(x,z,1.05,781);}
  {const [x,z]=at(45,6.9);if(!insideBuilding(x,z))tree(x,z,1.15,782);}
  {const [x,z]=at(24,7.3);if(!insideBuilding(x,z))poleLamp(x,z,Math.PI,true);}
  {const [x,z]=at(36,-7.3);if(!insideBuilding(x,z))poleLamp(x,z,0,true);}
  {const [x,z]=at(29,7.5);
    if(!insideBuilding(x,z)){const g=new THREE.Group();
      const sg=signPlane('KLINIK & APOTEK','#0e7c86','#fff',2.7,.85);
      sg.position.y=3.5;sg.rotation.y=Math.PI/2;g.add(sg);
      const arm=new THREE.Mesh(new THREE.BoxGeometry(1.3,.06,.06),MAT.pole);
      arm.position.y=4.0;g.add(arm);
      addDetail(g,x,z,spawn.heading);}}
  for(const [d,side,seed] of [[17,-6.2,790],[37,6.2,791],[55,-6.2,792]]){
    const [x,z]=at(d,side);const pg=personGroup(seed);
    addDetail(pg,x,z,spawn.heading+(side>0?Math.PI:0));}
}
// alun-alun: lapangan, tiang bendera, jalur paving, bangku, gerobak tepi
{
  let minx=ALUN.x-48,maxx=ALUN.x+48,minz=ALUN.z-15,maxz=ALUN.z+77;
  if(alunArea){const xs=alunArea.p.map(q=>q[0]),zs=alunArea.p.map(q=>-q[1]);
    minx=Math.min(...xs);maxx=Math.max(...xs);minz=Math.min(...zs);maxz=Math.max(...zs);}
  const cx=(minx+maxx)/2,cz=(minz+maxz)/2;
  // jalur paving menyilang lapangan
  for(const [wdt,dep,x,z] of [[5,maxz-minz,cx,cz],[maxx-minx,5,cx,cz],
      [maxx-minx,4,cx,minz+3],[maxx-minx,4,cx,maxz-3]]){
    const pTex=pavingTex.clone();pTex.needsUpdate=true;
    pTex.repeat.set(Math.max(1,wdt/3.2),Math.max(1,dep/3.2));
    const path=new THREE.Mesh(new THREE.PlaneGeometry(wdt,dep),
      new THREE.MeshLambertMaterial({map:pTex}));
    path.rotation.x=-Math.PI/2;path.position.set(x,.045,z);
    path.receiveShadow=true;scene.add(path);detailObjs.push(path);}
  // tiang bendera tengah lapangan
  const g=new THREE.Group();
  const pole=new THREE.Mesh(new THREE.CylinderGeometry(.07,.11,16,8),MAT.white);
  pole.position.y=8;g.add(pole);
  const flagTex=canvasTex(256,160,(c,W,H)=>{c.fillStyle='#d32f2f';c.fillRect(0,0,W,H/2);
    c.fillStyle='#fff';c.fillRect(0,H/2,W,H/2);},false);
  const flag=new THREE.Mesh(new THREE.PlaneGeometry(3.1,1.85),
    new THREE.MeshBasicMaterial({map:flagTex,side:THREE.DoubleSide}));
  flag.position.set(1.6,15,0);g.add(flag);
  const base=new THREE.Mesh(new THREE.CylinderGeometry(1.7,2.0,.55,16),
    new THREE.MeshLambertMaterial({color:0xcfc7b2}));
  base.position.y=.27;g.add(base);
  addDetail(g,cx,cz);
  // pohon peneduh keliling + bangku + lampu taman
  const r=rng(555);
  const benchMat=new THREE.MeshLambertMaterial({color:0x7a5230});
  function bench(x,z,ry){const bg=new THREE.Group();
    const seat=new THREE.Mesh(new THREE.BoxGeometry(1.9,.09,.5),benchMat);
    seat.position.y=.48;bg.add(seat);
    const back=new THREE.Mesh(new THREE.BoxGeometry(1.9,.5,.08),benchMat);
    back.position.set(0,.82,-.24);bg.add(back);
    for(const sd of[-.8,.8]){const leg=new THREE.Mesh(new THREE.BoxGeometry(.09,.48,.44),MAT.dark);
      leg.position.set(sd,.24,0);bg.add(leg);}
    blobShadow(bg,0,0,1.1,.22);return addDetail(bg,x,z,ry);}
  function gardenLamp(x,z){const lg=new THREE.Group();
    const p=new THREE.Mesh(new THREE.CylinderGeometry(.05,.07,3.6,7),MAT.dark);
    p.position.y=1.8;lg.add(p);
    const bulb=new THREE.Mesh(new THREE.SphereGeometry(.19,12,10),
      new THREE.MeshBasicMaterial({color:0xfff3c4}));
    bulb.position.y=3.75;lg.add(bulb);
    const cap=new THREE.Mesh(new THREE.ConeGeometry(.34,.24,10),MAT.dark);
    cap.position.y=4.0;lg.add(cap);
    return addDetail(lg,x,z);}
  for(let x=minx+7;x<maxx-4;x+=13+r()*6){
    tree(x,minz+6.5,1.15+r()*.5,9100+x|0);
    tree(x,maxz-6.5,1.15+r()*.5,9200+x|0);
    if(r()<.7)bench(x+4,minz+10.5,0);
    if(r()<.5)gardenLamp(x+7,minz+4.2);}
  for(let z=minz+16;z<maxz-10;z+=15+r()*6){
    tree(minx+6.5,z,1.15+r()*.5,9300+z|0);
    tree(maxx-6.5,z,1.15+r()*.5,9400+z|0);
    if(r()<.6)bench(minx+10.5,z+4,Math.PI/2);}
  // gerobak + orang di tepi utara lapangan
  for(let i=0;i<6;i++){
    const x=minx+12+i*((maxx-minx-24)/5)+(r()-.5)*4;
    if(Math.abs(x-cx)<7)continue;
    gerobak(x,minz+10,Math.PI,9500+i);
    const pg=personGroup(9600+i);addDetail(pg,x+1.6,minz+12.4,r()*6.28);}
  for(let i=0;i<8;i++){const pg=personGroup(9700+i);
    let px2=cx+(r()-.5)*(maxx-minx-24),pz2=cz+(r()-.5)*(maxz-minz-24);
    if(Math.abs(px2-cx)<5)px2+=9;
    addDetail(pg,px2,pz2,r()*6.28);}
}
// kendaraan lalu lintas + becak berjalan di jalan utama
const traffic=[];
{
  const mainRoads=DATA.roads.filter(r=>MAIN.has(r.c)&&r.p&&r.p.length>2);
  const imgs=['car-silver','suv-white','angkot','car-blue','pickup-orange','truck-red'];
  for(let i=0;i<16&&mainRoads.length;i++){
    const r=mainRoads[hash('traffic'+i)%mainRoads.length];
    const g=vehiclePlane(imgs[i%imgs.length]);scene.add(g);
    traffic.push({r,seg:hash('seg'+i)%(r.p.length-1),t:(i*.37)%1,
      speed:5.5+(i%5)*1.1,g,dir:r.ow?1:(i%2?1:-1),becak:false});}
  for(let i=0;i<3&&mainRoads.length;i++){
    const r=mainRoads.find(rr=>/Ahmad Yani/.test(rr.n||''))||mainRoads[0];
    const g=becakGroup(300+i);scene.add(g);
    const driver=personGroup(400+i);driver.position.set(0,.28,-.85);driver.scale.setScalar(.92);g.add(driver);
    traffic.push({r,seg:i*2%(r.p.length-1),t:.2+i*.3,speed:2.2,g,dir:1,becak:true});}
}

// ---------- pemain & mode ----------
const player=new THREE.Sprite(new THREE.SpriteMaterial({map:vehicleTex.player,transparent:true,alphaTest:.05}));
player.scale.set(1.12,1.95,1);player.center.set(.5,0);scene.add(player);
const playerShadow=new THREE.Mesh(GEO.blob,MAT.shadow);
playerShadow.rotation.x=-Math.PI/2;playerShadow.scale.set(.85,.6,1);
playerShadow.position.y=.1;playerShadow.renderOrder=5;scene.add(playerShadow);
const P={x:spawn.x,z:spawn.z,heading:spawn.heading,speed:0};
let mode='walk',started=false;
let camYaw=spawn.heading,walkPitch=-.045,motorPitch=.17,camDist=7.6,walkFov=66;
const PRESETS=[
  {id:'ahmadyani',label:'Jl. Ahmad Yani',...spawn},
  {id:'alun',label:'Alun-Alun',...ALUN},
  {id:'ciledug',label:'Jl. Ciledug',...CILEDUG},
];
let presetIdx=0;
function teleport(x,z,heading){P.x=x;P.z=z;P.heading=heading;P.speed=0;camYaw=heading;refreshHud(true);}
function goPreset(i){presetIdx=((i%PRESETS.length)+PRESETS.length)%PRESETS.length;
  const p=PRESETS[presetIdx];teleport(p.x,p.z,p.heading);
  $('btn-dest').textContent='📍 '+PRESETS[(presetIdx+1)%PRESETS.length].label;}
function setMode(m){
  if(m===mode&&started)return;
  if(m==='motor'){P.heading=camYaw;}
  else{camYaw=P.heading;P.speed=0;}
  mode=m;document.body.classList.toggle('walk',m==='walk');
  document.body.classList.toggle('motor',m==='motor');
  $('btn-mode').textContent=m==='walk'?'🏍 Mode motor':'🚶 Jalan kaki';
  player.visible=m==='motor';playerShadow.visible=m==='motor';
  camera.fov=m==='walk'?walkFov:66;camera.updateProjectionMatrix();}
function start(m){started=true;$('menu').style.display='none';setMode(m);refreshHud(true);}
$('btn-walk').onclick=()=>start('walk');
$('btn-motor').onclick=()=>start('motor');
$('btn-mode').onclick=()=>{if(!started)start(mode==='walk'?'motor':'walk');else setMode(mode==='walk'?'motor':'walk');};
$('btn-dest').onclick=()=>goPreset(presetIdx+1);
$('addr').onclick=()=>goPreset(presetIdx+1);
$('compass').onclick=()=>{camYaw=Math.PI;if(mode==='motor')P.heading=Math.PI;};
if(matchMedia('(pointer:coarse)').matches)document.body.classList.add('touch');

// ---------- kontrol ----------
const keys={};
addEventListener('keydown',e=>{keys[e.code]=true;
  if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code))e.preventDefault();
  if(e.code==='KeyM'&&started)setMode(mode==='walk'?'motor':'walk');});
addEventListener('keyup',e=>keys[e.code]=false);
let dragging=false,lastX=0,lastY=0;
const el=renderer.domElement;
el.addEventListener('pointerdown',e=>{dragging=true;lastX=e.clientX;lastY=e.clientY;
  el.setPointerCapture&&el.setPointerCapture(e.pointerId);});
addEventListener('pointerup',()=>dragging=false);
addEventListener('pointermove',e=>{if(!dragging)return;
  const dx=e.clientX-lastX,dy=e.clientY-lastY;lastX=e.clientX;lastY=e.clientY;
  camYaw-=dx*.0046;
  if(mode==='walk')walkPitch=clamp(walkPitch-dy*.0038,-.58,.66);
  else motorPitch=clamp(motorPitch+dy*.0032,.05,.95);});
el.addEventListener('wheel',e=>{e.preventDefault();zoomStep(e.deltaY<0?1:-1);},{passive:false});
function zoomStep(dir){
  if(mode==='walk'){walkFov=clamp(walkFov-dir*5,44,74);camera.fov=walkFov;camera.updateProjectionMatrix();}
  else camDist=clamp(camDist-dir*1.4,4.2,14);}
$('zoom-in').onclick=()=>zoomStep(1);
$('zoom-out').onclick=()=>zoomStep(-1);
const touch={gas:false,rem:false,left:false,right:false};
for(const [id,k] of[['btn-gas','gas'],['btn-rem','rem'],['btn-left','left'],['btn-right','right']]){
  const b=$(id);
  b.addEventListener('pointerdown',e=>{e.preventDefault();touch[k]=true;b.classList.add('on');});
  const off=()=>{touch[k]=false;b.classList.remove('on');};
  b.addEventListener('pointerup',off);b.addEventListener('pointerleave',off);b.addEventListener('pointercancel',off);}
// joystick virtual
const joy={x:0,y:0,id:null};
{const base=$('joy'),nub=$('joy-nub');
 function setJoy(e){const r=base.getBoundingClientRect();
   let dx=(e.clientX-(r.left+r.width/2))/(r.width/2);
   let dy=(e.clientY-(r.top+r.height/2))/(r.height/2);
   const m=Math.hypot(dx,dy);if(m>1){dx/=m;dy/=m;}
   joy.x=dx;joy.y=dy;nub.style.transform=`translate(${dx*34}px,${dy*34}px)`;}
 base.addEventListener('pointerdown',e=>{e.preventDefault();joy.id=e.pointerId;
   base.setPointerCapture(e.pointerId);setJoy(e);});
 base.addEventListener('pointermove',e=>{if(e.pointerId===joy.id)setJoy(e);});
 const end=e=>{if(e.pointerId!==joy.id)return;joy.id=null;joy.x=joy.y=0;
   nub.style.transform='translate(0,0)';};
 base.addEventListener('pointerup',end);base.addEventListener('pointercancel',end);}

// ---------- alamat + minimap ----------
function nearestRoadName(x,z){
  const near=nearestSegment(x,z,s=>!!s.name);
  return near.seg?near.seg.name.replace(/^Jalan /,'Jl. '):'Garut Kota';}
const mm=$('minimap'),mmx=mm.getContext('2d');
let mmBig=false;mm.onclick=()=>{mmBig=!mmBig;mm.classList.toggle('big',mmBig);drawMinimap();};
function drawMinimap(){
  const S=mm.width,range=mmBig?560:250,sc=S/(range*2);
  const X=wx=>S/2+(wx-P.x)*sc,Y=wz=>S/2+(wz-P.z)*sc;
  mmx.fillStyle='#e9e5d8';mmx.fillRect(0,0,S,S);
  for(const a of DATA.areas){const pts=a.p||[];if(pts.length<3)continue;
    mmx.fillStyle=a.k==='water'?'#a8c8dc':a.k==='parking'?'#c9c9c9':'#b7d69a';
    mmx.beginPath();pts.forEach((p,i)=>{const x=X(p[0]),y=Y(-p[1]);
      i?mmx.lineTo(x,y):mmx.moveTo(x,y);});mmx.closePath();mmx.fill();}
  mmx.fillStyle='#d8d0bd';
  for(const b of buildings){
    if(Math.abs(b.cx-P.x)>range||Math.abs(b.cz-P.z)>range)continue;
    mmx.fillRect(X(b.minx),Y(b.minz),Math.max(1.5,(b.maxx-b.minx)*sc),Math.max(1.5,(b.maxz-b.minz)*sc));}
  mmx.lineCap='round';
  for(const r of DATA.roads){
    mmx.lineWidth=Math.max(1.2,(roadW[r.c]||5)*sc*.85);
    mmx.strokeStyle=MAIN.has(r.c)?'#f5b93f':r.c==='residential'?'#ffffff':'#f2eee2';
    mmx.beginPath();let pen=false;
    for(const p of r.p){const x=X(p[0]),y=Y(-p[1]);
      if(x<-24||x>S+24||y<-24||y>S+24){pen=false;continue;}
      if(!pen){mmx.moveTo(x,y);pen=true;}else mmx.lineTo(x,y);}
    mmx.stroke();}
  if(mmBig){mmx.fillStyle='#5f6368';mmx.font='700 17px system-ui';mmx.textAlign='center';
    const seen=new Set();
    for(const s of segments){if(!s.name||!MAIN.has(s.cls))continue;
      const mx=(s.ax+s.bx)/2,mz=(s.az+s.bz)/2;
      if(Math.abs(mx-P.x)>range*.85||Math.abs(mz-P.z)>range*.85)continue;
      const key=s.name+Math.round(mx/260)+','+Math.round(mz/260);
      if(seen.has(key))continue;seen.add(key);
      mmx.fillText(s.name.replace(/^Jalan /,'Jl. '),X(mx),Y(mz)-6);}}
  for(const p of DATA.pois){const x=X(p.x),y=Y(-p.y);
    if(x<0||x>S||y<0||y>S)continue;
    mmx.fillStyle='#d84315';mmx.beginPath();mmx.arc(x,y,4.5,0,7);mmx.fill();
    mmx.strokeStyle='#fff';mmx.lineWidth=1.6;mmx.stroke();}
  // panah pemain
  const h=mode==='walk'?camYaw:P.heading;
  mmx.save();mmx.translate(S/2,S/2);mmx.rotate(Math.PI-h);
  mmx.fillStyle='#1a73e8';mmx.beginPath();mmx.moveTo(0,-11);mmx.lineTo(7.5,8);mmx.lineTo(-7.5,8);
  mmx.closePath();mmx.fill();mmx.strokeStyle='#fff';mmx.lineWidth=2.2;mmx.stroke();mmx.restore();
  mmx.fillStyle='#c62828';mmx.font='900 17px system-ui';mmx.textAlign='center';
  mmx.fillText('N',S-17,23);
  mmx.fillStyle='rgba(32,33,36,.75)';mmx.font='700 12px system-ui';mmx.textAlign='left';
  mmx.fillText(mmBig?'±560 m':'±250 m',10,S-10);
}
function refreshHud(force){
  const rn=nearestRoadName(P.x,P.z);
  $('addr-road').textContent=rn;
  let sub='Garut, Jawa Barat',bd=110;
  for(const p of DATA.pois){const d=Math.hypot(p.x-P.x,-p.y-P.z);
    if(d<bd){bd=d;sub='dekat '+p.n+' · Garut';}}
  for(const a of DATA.areas){if(!a.n)continue;
    const cx=a.p.reduce((s,q)=>s+q[0],0)/a.p.length;
    const cz=-a.p.reduce((s,q)=>s+q[1],0)/a.p.length;
    const d=Math.hypot(cx-P.x,cz-P.z);
    if(d<bd){bd=d;sub=a.n+' · Garut, Jawa Barat';}}
  $('addr-sub').textContent=sub;
  drawMinimap();
}

// ---------- loop ----------
let last=performance.now(),cullTimer=0,hudTimer=0,distTotal=0,walkSpeedNow=0;
function tryMove(nx,nz){
  if(!insideBuilding(nx,nz)){distTotal+=Math.hypot(nx-P.x,nz-P.z);P.x=nx;P.z=nz;return true;}
  if(!insideBuilding(nx,P.z)){distTotal+=Math.abs(nx-P.x);P.x=nx;return true;}
  if(!insideBuilding(P.x,nz)){distTotal+=Math.abs(nz-P.z);P.z=nz;return true;}
  return false;}
function animate(now){
  requestAnimationFrame(animate);
  const dt=Math.min(.05,(now-last)/1000);last=now;
  const tSec=now/1000;
  if(started&&mode==='walk'){
    let f=(keys.KeyW||keys.ArrowUp?1:0)-(keys.KeyS||keys.ArrowDown?1:0)-joy.y;
    let s=(keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0)+joy.x;
    const m=Math.hypot(f,s);if(m>1){f/=m;s/=m;}
    const run=keys.ShiftLeft||keys.ShiftRight;
    const speed=(run?7.2:4.3);
    walkSpeedNow=m*speed;
    const fx=Math.sin(camYaw),fz=Math.cos(camYaw);
    const rx=-Math.cos(camYaw),rz=Math.sin(camYaw);
    if(m>.02)tryMove(P.x+(fx*f+rx*s)*speed*dt,P.z+(fz*f+rz*s)*speed*dt);
    P.heading=camYaw;
  }else if(started&&mode==='motor'){
    const gas=keys.KeyW||keys.ArrowUp||touch.gas;
    const rem=keys.KeyS||keys.ArrowDown||touch.rem;
    const left=keys.KeyA||keys.ArrowLeft||touch.left;
    const right=keys.KeyD||keys.ArrowRight||touch.right;
    if(gas)P.speed=Math.min(16.5,P.speed+8.5*dt);
    else if(rem)P.speed=Math.max(-3.5,P.speed-13*dt);
    else P.speed*=Math.pow(.42,dt);
    if(Math.abs(P.speed)>.25){
      const steer=(left?1:0)-(right?1:0);
      P.heading+=steer*1.65*dt*Math.sign(P.speed)*Math.min(1,Math.abs(P.speed)/5);}
    const nx=P.x+Math.sin(P.heading)*P.speed*dt;
    const nz=P.z+Math.cos(P.heading)*P.speed*dt;
    if(!tryMove(nx,nz))P.speed*=.35;
    let dy=P.heading-camYaw;
    while(dy>Math.PI)dy-=2*Math.PI;while(dy<-Math.PI)dy+=2*Math.PI;
    if(!dragging)camYaw+=dy*Math.min(1,dt*1.7);
  }
  // kamera
  if(mode==='walk'){
    const bob=walkSpeedNow>.3?Math.sin(distTotal*2.3)*.035:0;
    camera.position.set(P.x,1.7+bob,P.z);
    const cp=Math.cos(walkPitch);
    camera.lookAt(P.x+Math.sin(camYaw)*cp,1.7+bob+Math.sin(walkPitch),
      P.z+Math.cos(camYaw)*cp);
  }else{
    player.position.set(P.x,0,P.z);
    playerShadow.position.set(P.x,.1,P.z);
    camera.position.set(
      P.x-Math.sin(camYaw)*Math.cos(motorPitch)*camDist,
      Math.sin(motorPitch)*camDist+1.55,
      P.z-Math.cos(camYaw)*Math.cos(motorPitch)*camDist);
    camera.lookAt(P.x+Math.sin(camYaw)*7,1.45,P.z+Math.cos(camYaw)*7);
  }
  sky.position.set(P.x,0,P.z);
  if(!hasSat){outerGround.position.set(P.x,-.18,P.z);
    groundTex.offset.set(P.x/(3200/110),-P.z/(3200/110));}
  sun.position.set(P.x-70,95,P.z+45);sun.target.position.set(P.x,0,P.z);
  // culling chunk 100 m + detail
  cullTimer-=dt;
  if(cullTimer<=0){cullTimer=.35;
    for(const g of chunkGroups)
      g.visible=Math.hypot(g.userData.cx-P.x,g.userData.cz-P.z)<200;
    const detailR=lowfx?90:108;
    for(const d of detailObjs){
      const dx=(d.userData.cx!==undefined?d.userData.cx:d.position.x)-P.x;
      const dz=(d.userData.cz!==undefined?d.userData.cz:d.position.z)-P.z;
      d.visible=Math.hypot(dx,dz)<detailR;}
    for(const sp of poiPins){
      const d=Math.hypot(sp.position.x-P.x,sp.position.z-P.z);
      sp.visible=d>14&&d<150;
      const wdt=clamp(d*.105,4.6,11);sp.scale.set(wdt,wdt*.3125,1);}
  }
  // lalu lintas
  for(const t of traffic){
    const pts=t.r.p;let a=pts[t.seg],b=pts[t.seg+1];
    if(!a||!b){t.seg=0;t.t=0;continue;}
    const len=Math.hypot(b[0]-a[0],b[1]-a[1])||1;
    t.t+=t.dir*t.speed*dt/len;
    if(t.t>1){if(t.r.ow){t.seg=0;t.t=0;}else{t.t=1;t.dir=-1;}}
    if(t.t<0){t.t=0;t.dir=1;}
    if(t.t>=1&&t.dir>0&&!t.r.ow){t.seg++;t.t=0;if(t.seg>=pts.length-1){t.seg=pts.length-2;t.dir=-1;t.t=1;}}
    if(t.t<=0&&t.dir<0){t.seg--;t.t=1;if(t.seg<0){t.seg=0;t.dir=1;t.t=0;}}
    a=pts[t.seg];b=pts[t.seg+1];if(!a||!b)continue;
    const x0=a[0]+(b[0]-a[0])*t.t,z0=-(a[1]+(b[1]-a[1])*t.t);
    let hx=(b[0]-a[0])*t.dir,hz=-(b[1]-a[1])*t.dir;
    const hl=Math.hypot(hx,hz)||1;hx/=hl;hz/=hl;
    const heading=Math.atan2(hx,hz);
    const lane=t.becak?3.3:2.3; // lajur kiri
    const x=x0+Math.cos(heading)*lane,z=z0-Math.sin(heading)*lane;
    t.g.position.set(x,0,z);
    t.g.rotation.y=t.becak?heading:heading+Math.PI;
    t.g.visible=Math.hypot(x-P.x,z-P.z)<135;
  }
  // pejalan kaki
  for(const w of walkers){
    w.t+=w.dir*w.sp*dt;
    if(w.t>.97){w.t=.97;w.dir=-1;}if(w.t<.03){w.t=.03;w.dir=1;}
    const s=w.seg;
    const x=lerp(s.ax,s.bx,w.t)+s.nx*(s.w/2+1.55)*w.side;
    const z=lerp(s.az,s.bz,w.t)+s.nz*(s.w/2+1.55)*w.side;
    w.phase+=dt*7;
    w.g.position.set(x,Math.abs(Math.sin(w.phase))*.045,z);
    w.g.rotation.y=w.dir>0?s.heading:s.heading+Math.PI;
    w.g.visible=Math.hypot(x-P.x,z-P.z)<102;
  }
  // lampu lalu lintas berganti
  for(const sg of signals){
    const phase=(tSec+sg.offset)%14;
    const state=phase<6.5?2:phase<7.5?1:0; // hijau, kuning, merah
    sg.mats.forEach((m,i)=>m.color.setHex(i===state?sg.cols[i]:0x2a2d30));}
  // HUD
  hudTimer-=dt;
  if(hudTimer<=0){hudTimer=.55;refreshHud();}
  const kmh=mode==='walk'?walkSpeedNow*3.6:Math.abs(P.speed)*3.6;
  $('speed').innerHTML=Math.round(kmh)+' <small>km/j</small>';
  $('dist').textContent=(distTotal>=1000?(distTotal/1000).toFixed(2)+' km':Math.round(distTotal)+' m')
    +(mode==='walk'?' · jalan kaki':' · motor');
  $('compass-needle').style.transform=
    'rotate('+((camYaw-Math.PI)*180/Math.PI)+'deg)';
  renderer.render(scene,camera);
}
// posisi awal dari query (?at=alun|ciledug|ahmadyani, ?mode=motor, ?auto=1)
{
  const at=params.get('at');
  if(at){const i=PRESETS.findIndex(p=>p.id===at);if(i>=0)goPreset(i);}
  if(params.has('x')&&params.has('z'))
    teleport(parseFloat(params.get('x')),parseFloat(params.get('z')),
      parseFloat(params.get('h')||spawn.heading));
  if(at||params.has('auto')||params.has('x'))
    start(params.get('mode')==='motor'?'motor':'walk');
  else{player.visible=false;playerShadow.visible=false;refreshHud(true);}
}
requestAnimationFrame(animate);
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;
  camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);});
// hook uji
window.__sim={P,DATA,buildings,segments,chunkGroups,detailObjs,signals,walkers,traffic,renderer,scene,camera,
  get mode(){return mode;},get started(){return started;},
  get camYaw(){return camYaw;},set camYaw(v){camYaw=v;},
  start,setMode,teleport,goPreset,nearestRoadName,insideBuilding,refreshHud,
  spawn,ALUN,CILEDUG,hasSat};
window.__ow=window.__sim;
