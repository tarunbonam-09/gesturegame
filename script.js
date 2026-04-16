/**
 * PROJECT AURA — Complete Game Script v5.0
 * ==========================================
 * Engine: PoseLandmarker, No Timer, 1-Player allowed.
 * Gestures:
 *  - SHIELD: Covering face (nose not visible or hands over face)
 *  - SPECIAL: Hands above head (y-axis)
 *  - PUNCH: Arm swing (wrist extending horizontally away from body center)
 */

// Grab AI classes from the Global Bridge (index.html)
let PoseLandmarker, FilesetResolver, DrawingUtils;
const THREE = window.THREE;

// ── IMMEDIATE FEEDBACK: PROVE SCRIPT IS RUNNING ──
(function(){
  const el = document.getElementById('loading-txt');
  if(el) el.textContent = "Establishing Neural Link...";
})();

// ─────────────────────────────────────────────────────────────
// ELEMENTS
// ─────────────────────────────────────────────────────────────
const EL = {
  fire:     { color:'#ff4500', hex:0xff4500, emoji:'🔥', label:'FIRE VICTORY'  },
  water:    { color:'#00b4ff', hex:0x00b4ff, emoji:'🌊', label:'WATER VICTORY' },
  electric: { color:'#c8ff00', hex:0xc8ff00, emoji:'⚡', label:'STORM VICTORY' },
  earth:    { color:'#00e87f', hex:0x00e87f, emoji:'🪨', label:'EARTH VICTORY' },
  wind:     { color:'#c77dff', hex:0xc77dff, emoji:'🌪',  label:'WIND VICTORY' },
};
const EL_INFO = {
  fire:     { title:'VOLATILE', desc:'Passive: +20% Damage on every punch.' },
  water:    { title:'VAMPIRE',  desc:'Passive: Heal +3 HP on every successful hit.' },
  electric: { title:'OVERDRIVE', desc:'Passive: Faster punches & 25% faster Ultimate charge.' },
  earth:    { title:'BASTION',  desc:'Passive: +20% Defense & Shield takes 5 hits.' },
  wind:     { title:'DISRUPTOR', desc:'Passive: Drains 15% of Opponent\'s Power on hit.' },
};
const LM = {
  NOSE:0, L_SHOULDER:11, R_SHOULDER:12, L_ELBOW:13, R_ELBOW:14, L_WRIST:15, R_WRIST:16,
};

// ─────────────────────────────────────────────────────────────
// AUDIO
// ─────────────────────────────────────────────────────────────
const AC = new (window.AudioContext || window.webkitAudioContext)();
function beep(f,t,d,v=.35){if(AC.state==='suspended')AC.resume();const o=AC.createOscillator(),g=AC.createGain();o.connect(g);g.connect(AC.destination);o.type=t;o.frequency.value=f;g.gain.setValueAtTime(v,AC.currentTime);g.gain.exponentialRampToValueAtTime(.001,AC.currentTime+d);o.frequency.exponentialRampToValueAtTime(f*.2,AC.currentTime+d);o.start();o.stop(AC.currentTime+d);}
function nz(d,v=.25){if(AC.state==='suspended')AC.resume();const b=AC.createBuffer(1,AC.sampleRate*d,AC.sampleRate),da=b.getChannelData(0);for(let i=0;i<da.length;i++)da[i]=Math.random()*2-1;const s=AC.createBufferSource(),g=AC.createGain();s.buffer=b;s.connect(g);g.connect(AC.destination);g.gain.setValueAtTime(v,AC.currentTime);g.gain.exponentialRampToValueAtTime(.001,AC.currentTime+d);s.start();s.stop(AC.currentTime+d);}
const SFX={punch:()=>{beep(160,'square',.09,.5);nz(.05,.2);},block:()=>{beep(650,'sine',.14,.4);beep(1050,'sine',.1,.22);},shbreak:()=>{beep(280,'square',.06,.6);nz(.22,.5);beep(70,'square',.28,.4);},charge:()=>{for(let i=0;i<8;i++)setTimeout(()=>beep(180+i*55,'sawtooth',.11,.16),i*65);},special:()=>{beep(48,'sawtooth',.65,.9);nz(.12,.55);setTimeout(()=>beep(1350,'sine',.38,.45),110);},ko:()=>{beep(320,'square',.07,.5);nz(.28,.4);setTimeout(()=>beep(65,'square',.48,.5),90);},tick:()=>beep(880,'sine',.06,.2),};
const say=(t,r=1.1,p=.65)=>{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(t);u.rate=r;u.pitch=p;speechSynthesis.speak(u);};

// ─────────────────────────────────────────────────────────────
// THREE.JS FX
// ─────────────────────────────────────────────────────────────
const GFX={ok:false,scene:null,cam:null,rend:null,parts:[],shields:{},auras:{}};
function initGFX(){
  const cv=document.getElementById('three-canvas');
  GFX.rend=new THREE.WebGLRenderer({canvas:cv,alpha:true,antialias:true});
  GFX.rend.setPixelRatio(Math.min(devicePixelRatio,2));
  GFX.rend.setSize(innerWidth,innerHeight);
  GFX.cam=new THREE.PerspectiveCamera(50,innerWidth/innerHeight,.1,2000);
  GFX.cam.position.z=110;
  GFX.scene=new THREE.Scene();
  GFX.scene.add(new THREE.AmbientLight(0xffffff,.5));
  const dl=new THREE.DirectionalLight(0xffffff,.8);dl.position.set(0,30,80);GFX.scene.add(dl);
  GFX.ok=true;
  window.addEventListener('resize',()=>{GFX.rend.setSize(innerWidth,innerHeight);GFX.cam.aspect=innerWidth/innerHeight;GFX.cam.updateProjectionMatrix();});
}
function mat(e,w=false,op=.8){const c=EL[e]?.hex??0xffffff;return w?new THREE.MeshBasicMaterial({color:c,wireframe:true,transparent:true,opacity:op}):new THREE.MeshPhysicalMaterial({color:c,emissive:c,emissiveIntensity:.8,transparent:true,opacity:op,roughness:.1,metalness:.3});}
function showShield3D(pk,e){if(GFX.shields[pk])return;const g=new THREE.Group();g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(15,2),mat(e,false,.28)));g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(15.6,1),mat(e,true,.5)));g.position.set(pk==='p1'?-30:30,0,0);GFX.scene.add(g);GFX.shields[pk]=g;}
function hideShield3D(pk){if(!GFX.shields[pk])return;GFX.scene.remove(GFX.shields[pk]);delete GFX.shields[pk];}
function showAura3D(pk,e){if(GFX.auras[pk])return;const g=new THREE.Group();const cMat=new THREE.MeshBasicMaterial({color:EL[e].hex,transparent:true,opacity:0.9});const core=new THREE.Mesh(new THREE.IcosahedronGeometry(8,2),cMat);g.add(core);const rings=new THREE.Group();for(let i=0;i<3;i++){const rMat=new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:0.6,wireframe:true});const r=new THREE.Mesh(new THREE.TorusGeometry(13+(i*3),0.6,16,64),rMat);r.rotation.set(Math.random()*Math.PI,Math.random()*Math.PI,0);rings.add(r);}g.add(rings);const pCount=150,pGeo=new THREE.BufferGeometry(),pPos=new Float32Array(pCount*3);for(let i=0;i<pCount;i++){pPos[i*3]=(Math.random()-0.5)*30;pPos[i*3+1]=(Math.random()-0.5)*40;pPos[i*3+2]=(Math.random()-0.5)*30;}pGeo.setAttribute('position',new THREE.BufferAttribute(pPos,3));const pMat=new THREE.PointsMaterial({color:EL[e].hex,size:2,transparent:true,opacity:0.8});const sparks=new THREE.Points(pGeo,pMat);g.add(sparks);g.position.set(pk==='p1'?-30:30,-10,0);g.userData={core,rings,sparks};GFX.scene.add(g);GFX.auras[pk]=g;}
function hideAura3D(pk){if(!GFX.auras[pk])return;GFX.scene.remove(GFX.auras[pk]);delete GFX.auras[pk];}
function tickGFX(){if(!GFX.ok)return;const now=Date.now();for(const k of Object.keys(GFX.shields)){GFX.shields[k].rotation.y+=0.024;GFX.shields[k].rotation.x+=0.014;}for(const k of Object.keys(GFX.auras)){const u=GFX.auras[k].userData;const s=1+Math.sin(now/60)*0.18;u.core.scale.set(s,s,s);u.rings.children.forEach((c,i)=>{c.rotation.x+=0.05+(i*0.01);c.rotation.y+=0.06-(i*0.015);});const pos=u.sparks.geometry.attributes.position.array;for(let i=1;i<pos.length;i+=3){pos[i]+=1.2;if(pos[i]>40)pos[i]=-20;}u.sparks.geometry.attributes.position.needsUpdate=true;}GFX.rend.render(GFX.scene,GFX.cam);}

// ─────────────────────────────────────────────────────────────
// GAME STATE
// ─────────────────────────────────────────────────────────────
let inputMode = 'gesture';
let skelVisible = true; // explicitly default to ON as requested

function mkP(name, elem) {
  return {
    name, elem, hp:100, power:0,
    blocking:false, chargingSpecial:false,
    cooldown:0, shieldHits:0,
    punchCooldown:0
  };
}

const G = {
  running:false, state:'IDLE', matchStart:0,
  p1: mkP('SHADOW WOLF','fire'),
  p2: mkP('IRON HAWK','water'),
};

const $ = id => document.getElementById(id);
function showScreen(n){document.querySelectorAll('.screen').forEach(s=>s.classList.remove('active'));$(`screen-${n}`)?.classList.add('active');}

// ─────────────────────────────────────────────────────────────
// MEDIAPIPE (POSE LANDMARKER)
// ─────────────────────────────────────────────────────────────
let poser = null, drawUtil = null, lastVT = -1;

async function initPose() {
  const txt = $('loading-txt');
  let attempts = 0;
  
  // Wait for the Module Bridge in index.html to finish importing
  while(!window.PoseLandmarker && attempts < 60) {
    if(txt) txt.textContent = `Syncing AI Buffers (${attempts})...`;
    await new Promise(r => setTimeout(r, 150));
    attempts++;
  }

  if(!window.PoseLandmarker) {
    console.warn("Global Bridge Failed — Tracker Offline");
    if(txt) txt.textContent = "Neural Link Failed — Keyboard Only";
    $('start-btn').disabled = false;
    return;
  }

  // Bind classes
  PoseLandmarker = window.PoseLandmarker;
  FilesetResolver = window.FilesetResolver;
  DrawingUtils = window.DrawingUtils;

  if(txt) txt.textContent = "Calibrating Sensors...";
  
  try {
    const vis = await FilesetResolver.forVisionTasks("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.3/wasm");
    poser = await PoseLandmarker.createFromOptions(vis, {
      baseOptions: {
        modelAssetPath: "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task",
        delegate: "GPU"
      },
      runningMode: "VIDEO",
      numPoses: 2,
      minPoseDetectionConfidence: 0.5,
      minPosePresenceConfidence: 0.5,
      minTrackingConfidence: 0.45
    });
    $('loading-row').style.opacity='0';
    setTimeout(()=>$('loading-row').style.display='none', 500);
    $('start-btn').disabled=false;
    console.log('✅ Pose AI Ready');
  } catch(e) {
    clearTimeout(safety);
    console.error('Pose AI failed, retrying on CPU...', e);
    // Fallback attempt on CPU
    try {
      const vis = await FilesetResolver.forVisionTasks("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.3/wasm");
      poser = await PoseLandmarker.createFromOptions(vis, {
        baseOptions: {
          modelAssetPath: "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task",
          delegate: "CPU"
        },
        runningMode: "VIDEO",
        numPoses: 2
      });
      $('loading-row').style.opacity='0.4';
      $('start-btn').disabled=false;
    } catch(e2) {
      $('loading-row').innerHTML='⚠ Tracking Error — Keyboard Only';
      $('start-btn').disabled=false;
    }
  }
}

async function startCamera() {
  if ($('webcam').srcObject) return;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video:{width:{ideal:1280},height:{ideal:720},facingMode:'user'}
    });
    const wc=$('webcam'); wc.srcObject=stream; await wc.play();
    wc.addEventListener('loadedmetadata',()=>{
      const W=wc.videoWidth, H=wc.videoHeight;
      $('skeleton-canvas').width=W; $('skeleton-canvas').height=H;
      const sc=$('skeleton-canvas');
      drawUtil = new DrawingUtils(sc.getContext('2d'));
      console.log(`✅ Camera ${W}×${H} | DrawingUtils ready`);
    });
    requestAnimationFrame(loop);
  } catch(e) {
    console.error('Camera error:',e);
  }
}

// ─────────────────────────────────────────────────────────────
// GAME FLOW
// ─────────────────────────────────────────────────────────────
async function startGame(){
  if(AC.state==='suspended')AC.resume();
  G.p1=mkP($('p1-name').value||'SHADOW WOLF', getElem('1'));
  G.p2=mkP($('p2-name').value||'IRON HAWK',   getElem('2'));
  G.matchStart=Date.now(); G.running=false;
  
  // Timer removed as requested. Update UI.
  $('timer-val').textContent = '∞';
  
  $('gdbg').className='gdbg'+(inputMode!=='keyboard'?' on':'');
  refreshHUD(); showScreen('game');

  if(inputMode!=='keyboard') {
    await startCamera();
  }

  if(inputMode==='keyboard' || true) { // Force instant start for testing solo
    G.state='FIGHT'; G.running=true; say('Fight!');
  } else {
    G.state='WAITING';
    const wt=document.createElement('div'); wt.id='wait-ov'; wt.className='slmo-txt';
    wt.innerHTML='READY TO TRACK<br><span style="font-size:0.4em;color:rgba(255,255,255,0.7)">Waiting for player movement...</span>';
    wt.style.textAlign='center';
    $('screen-game').appendChild(wt);
  }
}

function getElem(p){return document.querySelector(`.eb.active[data-p="${p}"]`)?.dataset.e??(p==='1'?'fire':'water');}

function endMatch(why){
  G.running=false; G.state='ENDED';
  ['p1','p2'].forEach(k=>{if(G[k].blocking)setBlock(k,false);hideShield3D(k);hideAura3D(k);G[k].chargingSpecial=false;});
  $('slowmo-ov').classList.remove('on');
  document.querySelectorAll('.chg-txt,.slmo-txt,#wait-ov').forEach(e=>e.remove());
  let w=null, l=null;
  if(G.p1.hp<=0){w=G.p2; l=G.p1;} else if(G.p2.hp<=0){w=G.p1; l=G.p2;}
  SFX.ko();say(w?`${w.name} wins!`:'Match Over!');
  const el=Math.floor((Date.now()-G.matchStart)/1000),m=Math.floor(el/60),s=el%60;
  setTimeout(()=>{
    $('ko-title').innerHTML='MATCH OVER';
    $('ko-p1-name').textContent=G.p1.name;
    $('ko-p2-name').textContent=G.p2.name;
    
    if(w===G.p1) {
       $('ko-p1-icon').textContent='👑'; $('ko-p1-status').textContent='WON'; $('ko-p1-box').className='ko-p winner';
       $('ko-p2-icon').textContent='😭'; $('ko-p2-status').textContent='LOST'; $('ko-p2-box').className='ko-p loser';
    } else if(w===G.p2) {
       $('ko-p2-icon').textContent='👑'; $('ko-p2-status').textContent='WON'; $('ko-p2-box').className='ko-p winner';
       $('ko-p1-icon').textContent='😭'; $('ko-p1-status').textContent='LOST'; $('ko-p1-box').className='ko-p loser';
    } else {
       $('ko-p1-icon').textContent='😐'; $('ko-p1-status').textContent='DRAW'; $('ko-p1-box').className='ko-p';
       $('ko-p2-icon').textContent='😐'; $('ko-p2-status').textContent='DRAW'; $('ko-p2-box').className='ko-p';
    }
    
    $('ko-hp').textContent=w?Math.ceil(w.hp):'—';
    $('ko-time').textContent=`${m}:${String(s).padStart(2,'0')}`;
    showScreen('ko');
  },700);
}

// ─────────────────────────────────────────────────────────────
// COMBAT ACTIONS
// ─────────────────────────────────────────────────────────────
function doPunch(atk,def){
  if(G[atk].cooldown>0||G[atk].chargingSpecial)return;
  let cd = G[atk].elem === 'electric' ? 5 : 8;
  G[atk].cooldown=cd; G[atk].punchCooldown=cd; SFX.punch();
  if(G[def].blocking){
    G[def].shieldHits++;refreshShDots(def);
    let breakLim = G[def].elem === 'earth' ? 5 : 3;
    if(G[def].shieldHits > breakLim){G[def].hp=Math.max(0,G[def].hp-8);setBlock(def,false);hideShield3D(def);SFX.shbreak();showSBText();}
    else{G[atk].hp=Math.max(0,G[atk].hp-1);flash(def,'flash-block');}
  }else{
    let dmg=10;
    if(G[atk].elem==='fire') dmg=12;
    if(G[def].elem==='earth') dmg=8;
    
    G[def].hp=Math.max(0,G[def].hp-dmg);
    G[atk].power=Math.min(100,G[atk].power+12);
    G[def].power=Math.min(100,G[def].power+6);
    
    // Elemental Passives on Hit
    if(G[atk].elem==='water') G[atk].hp = Math.min(100, G[atk].hp + 3);
    if(G[atk].elem==='wind') G[def].power = Math.max(0, G[def].power - 15);
    
    flash(def,`flash-atk-${G[atk].elem}`);shakeScreen();
  }
  setStat(atk,`✊ ${G[atk].elem.toUpperCase()} PUNCH!`);refreshHUD();checkKO();
}

function setBlock(pk,on){
  if(G[pk].blocking===on)return;G[pk].blocking=on;const fx=$(`fx-${pk}`);
  if(on){if(G[pk].shieldHits>3)return;SFX.block();fx.className=`fx-layer shield-fx-${G[pk].elem}`;showShield3D(pk,G[pk].elem);setStat(pk,'🛡 SHIELDING');addKF(`🛡 ${G[pk].name} raised shield`);}
  else{fx.className='fx-layer';hideShield3D(pk);}
}

function doSpecial(atk,def){
  if(G[atk].cooldown>0||G[atk].power<100||G[atk].chargingSpecial)return;
  G[atk].chargingSpecial=true;SFX.charge();
  const cw=$(`cw-${atk}`),cf=$(`cf-${atk}`);cw.classList.remove('hidden');cf.style.width='0%';
  const fx=$(`fx-${atk}`); fx.classList.add('upward-charge', `aura-${G[atk].elem}`);
  showAura3D(atk, G[atk].elem);
  let step = G[atk].elem === 'electric' ? 3.5 : 2.75;
  let pct=0;const ci=setInterval(()=>{
    pct=Math.min(100,pct+step);cf.style.width=`${pct}%`;
  },33);
  setTimeout(()=>{
    clearInterval(ci);cw.classList.add('hidden');cf.style.width='0%';
    fx.classList.remove('upward-charge', `aura-${G[atk].elem}`);
    hideAura3D(atk);
    if(!G.running||G[atk].hp<=0){G[atk].chargingSpecial=false;return;}
    G[atk].chargingSpecial=false;G[atk].cooldown=55;G[atk].power=0;
    SFX.special();
    
    // Instant Hit!
    let dmg=45;if(G[def].blocking){G[def].shieldHits+=3;refreshShDots(def);if(G[def].shieldHits>3){setBlock(def,false);hideShield3D(def);SFX.shbreak();showSBText();}else dmg=20;}
    G[def].hp=Math.max(0,G[def].hp-dmg);flash(atk,'flash-special');flash(def,`flash-atk-${G[atk].elem}`);shakeScreen();
    refreshHUD();checkKO();
  },1200);
}

function refreshShDots(pk){
  const box = $(`sh-${pk}`); if(!box) return;
  const lim = G[pk].elem === 'earth' ? 5 : 3;
  let html = '';
  for(let i=0; i<lim; i++){
    html += `<span class="sh-d${i<G[pk].shieldHits?' hit':''}"></span>`;
  }
  html += `<span class="sh-lbl">SHIELD</span>`;
  box.innerHTML = html;
}
function regenTick(){['p1','p2'].forEach(pk=>{if(G[pk].blocking&&G.running){G[pk].hp=Math.min(100,G[pk].hp+.07);G[pk].power=Math.min(100,G[pk].power+.18);}});}

// ─────────────────────────────────────────────────────────────
// HUD
// ─────────────────────────────────────────────────────────────
function refreshHUD(){
  ['p1','p2'].forEach(pk=>{
    const p=G[pk],ec=EL[p.elem].color;
    $(`hname-${pk}`).textContent=p.name;
    $(`etag-${pk}`).textContent=EL[p.elem].emoji;
    $(`dot-${pk}`).style.background=ec;
    $(`dot-${pk}`).style.boxShadow=`0 0 9px ${ec}`;
    const hp=Math.max(0,p.hp);
    $(`hpbar-${pk}`).style.width=`${hp}%`;
    $(`hpval-${pk}`).textContent=Math.ceil(hp);
    $(`hpbar-${pk}`).style.background=hp>50?'linear-gradient(90deg,#00ff88,#00ffaa)':hp>25?'linear-gradient(90deg,#ffcc00,#ffee55)':'linear-gradient(90deg,#ff3344,#ff6677)';
    const pw=Math.min(100,p.power);
    $(`pwbar-${pk}`).style.width=`${pw}%`;
    $(`pwval-${pk}`).textContent=`${Math.floor(pw)}%`;
    pw>=100?$(`pwbar-${pk}`).classList.add('full'):$(`pwbar-${pk}`).classList.remove('full');
    refreshShDots(pk);
  });
}
function checkKO(){if(!G.running)return;if(G.p1.hp<=0||G.p2.hp<=0)endMatch('ko');}
function regenTick(){['p1','p2'].forEach(pk=>{if(G[pk].blocking&&G.running){G[pk].hp=Math.min(100,G[pk].hp+.07);G[pk].power=Math.min(100,G[pk].power+.18);}});}
function setStat(pk,t){const el=$(`stat-${pk}`);if(el)el.textContent=t;}

// ─────────────────────────────────────────────────────────────
// VISUAL HELPERS
// ─────────────────────────────────────────────────────────────
function flash(pk,cls,ms=300){const el=$(`fx-${pk}`);el.classList.add(cls);setTimeout(()=>el.classList.remove(cls),ms);}
function shakeScreen(){const g=$('screen-game');g.classList.add('screen-shake');setTimeout(()=>g.classList.remove('screen-shake'),380);}
function showSBText(){/* no-op layout request */}
function addKF(txt){/* no-op layout request */}
function log(t){console.log(t);}

// ─────────────────────────────────────────────────────────────
// GESTURE ENGINE v5 (POSE LANDMARKER)
// ─────────────────────────────────────────────────────────────
function drawSkeleton(results) {
  const cv=$('skeleton-canvas');
  if(!cv||!cv.width||!cv.height) return;
  const ctx=cv.getContext('2d');
  ctx.clearRect(0,0,cv.width,cv.height);
  if(!skelVisible||!drawUtil||!results?.landmarks?.length) return;
  results.landmarks.forEach((pose,i)=>{
    drawUtil.drawConnectors(pose, PoseLandmarker.POSE_CONNECTIONS,
      {color:i===0?'rgba(255,140,0,.75)':'rgba(0,180,255,.75)', lineWidth:3});
    drawUtil.drawLandmarks(pose,
      {color:i===0?'#ff6600':'#00aaff', fillColor:i===0?'#ff6600':'#00aaff', radius:5, lineWidth:1});
  });
}

function sortPoses(results) {
  if(!results?.landmarks?.length) return [];
  // Sort players by horizontal position. P1 is left (x > 0.5), P2 is right (x < 0.5)
  // We use nose or shoulder as central point
  return results.landmarks.map(pose => {
    let center = pose[LM.NOSE]?.x;
    if (center === undefined) center = pose[LM.L_SHOULDER]?.x;
    return { pose, center };
  }).sort((a,b) => b.center - a.center);
}

function processPoses(results) {
  drawSkeleton(results);     // always attempt to draw skeleton
  if(inputMode==='keyboard') return;

  const sorted = sortPoses(results);

  if(!sorted.length) {
    if(G.running){
      ['p1','p2'].forEach(pk=>{if(G[pk].blocking)setBlock(pk,false);});
    }
    $('gd1').textContent = 'P1: No player visible';
    $('gd2').textContent = 'P2: No player visible';
    return;
  }

  // Instant start if waiting and 1+ players found
  if(G.state === 'WAITING' && sorted.length >= 1) {
    G.state = 'STARTING';
    const ov = $('wait-ov');
    if (ov) { ov.innerHTML = 'FIGHT!'; ov.style.color = '#c8ff00'; ov.style.fontSize = '4.5rem'; }
    SFX.ko(); say('Fight!');
    setTimeout(()=>{
      if($('wait-ov')) $('wait-ov').remove();
      G.running = true;
    }, 800);
  }

  sorted.forEach(({pose, center}, i) => {
    if(i>1) return;
    // Determine player side based on center coordinate
    // Since camera is scaledX(-1), smaller X on camera feed matches right screen visual (P2). larger matches P1.
    const pk = center > 0.5 ? 'p1' : 'p2';
    const ok = pk === 'p1' ? 'p2' : 'p1';
    
    analyzePlayerPose(pk, ok, pose);
  });

  if(G.running){
    if(G.p1.cooldown>0) G.p1.cooldown--;
    if(G.p1.punchCooldown>0) G.p1.punchCooldown--;
    if(G.p2.cooldown>0) G.p2.cooldown--;
    if(G.p2.punchCooldown>0) G.p2.punchCooldown--;
  }
}

// ─────────────────────────────────────────────────────────────
// STATE & HELPERS FOR PRECISE GESTURES
// ─────────────────────────────────────────────────────────────
const dist2D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function analyzePlayerPose(pk, ok, pose) {
  const p = G[pk];
  const dbEl = $(pk==='p1'?'gd1':'gd2');

  const nose = pose[LM.NOSE];
  const lS = pose[LM.L_SHOULDER];
  const rS = pose[LM.R_SHOULDER];
  const lW = pose[LM.L_WRIST];
  const rW = pose[LM.R_WRIST];

  // core check
  const isCoreVisible = nose || lS || rS;
  if (!isCoreVisible || (!lW && !rW)) {
    if(p.blocking) setBlock(pk, false);
    return;
  }

  let isShielding = false;
  let isSpecial = false;
  let isPunching = false;

  // 1. SIMPLE SHIELD: Hands together covering the face
  if (nose && lW && rW) {
    if (lW.y < nose.y + 0.15 && rW.y < nose.y + 0.15) {
      if (dist2D(lW, rW) < 0.22) { // 0.22 allows arms crossed tightly
        if (Math.abs(lW.x - nose.x) < 0.2 && Math.abs(rW.x - nose.x) < 0.2) {
          isShielding = true;
        }
      }
    }
  }

  // 2. SIMPLE SPECIAL: Both wrists high above nose
  if (nose && lW && rW && !isShielding) {
    // MediaPipe Y=0 is top. Both wrists higher than nose.
    if (lW.y < nose.y - 0.05 && rW.y < nose.y - 0.05) {
      isSpecial = true;
    }
  }

  // 3. SIMPLE PUNCH: Wrist is elevated and significantly extended outward
  if (!isShielding && !isSpecial && lS && rS && lW && rW) {
    const cx = (lS.x + rS.x)/2;
    const lExtX = Math.abs(lW.x - cx);
    const rExtX = Math.abs(rW.x - cx);
    
    const shoulderWidth = Math.max(0.1, dist2D(lS, rS));
    
    // Must be elevated above waist level and extended horizontally
    const lPunching = (lW.y < lS.y + 0.3) && (lExtX > shoulderWidth * 1.5);
    const rPunching = (rW.y < rS.y + 0.3) && (rExtX > shoulderWidth * 1.5);

    if ((lPunching || rPunching) && p.punchCooldown === 0) {
      isPunching = true;
    }
  }

  if(dbEl) dbEl.textContent = `${pk.toUpperCase()} | Sh: ${isShielding} | Sp: ${isSpecial} | Pu: ${isPunching}`;

  if(!G.running && G.state!=='WAITING') return;

  // ── EXECUTE STATE CHANGES ──
  if (isShielding && p.shieldHits <= 3) {
    if (!p.blocking) setBlock(pk, true);
  } else {
    // Smoother drop
    if (p.blocking) setBlock(pk, false);
  }

  if (isSpecial) {
    doSpecial(pk, ok);
  }

  if (isPunching && p.punchCooldown === 0) {
    doPunch(pk, ok);
  }

  if (!isPunching && !isShielding && !isSpecial) {
    setStat(pk, 'READY');
  }
}

// ─────────────────────────────────────────────────────────────
// KEYBOARD INPUT
// ─────────────────────────────────────────────────────────────
window.addEventListener('keydown', e=>{
  if(!G.running) return;
  if(inputMode==='gesture') return;
  const k=e.key.toLowerCase();
  if(k==='a') doPunch('p1','p2'); if(k==='s') setBlock('p1',true);  if(k==='d') doSpecial('p1','p2');
  if(k==='j') doPunch('p2','p1'); if(k==='k') setBlock('p2',true);  if(k==='l') doSpecial('p2','p1');
});
window.addEventListener('keydown', e=>{
  if(!G.running||inputMode!=='both') return;
  const k=e.key.toLowerCase();
  if(k==='a') doPunch('p1','p2'); if(k==='s') setBlock('p1',true);  if(k==='d') doSpecial('p1','p2');
  if(k==='j') doPunch('p2','p1'); if(k==='k') setBlock('p2',true);  if(k==='l') doSpecial('p2','p1');
});
window.addEventListener('keyup', e=>{
  const k=e.key.toLowerCase();
  if(k==='s') setBlock('p1',false); if(k==='k') setBlock('p2',false);
});

// ─────────────────────────────────────────────────────────────
// MASTER LOOP
// ─────────────────────────────────────────────────────────────
function loop(){
  requestAnimationFrame(loop);
  regenTick(); tickGFX();
  if(G.running) refreshHUD();
  if(poser && $('webcam').currentTime!==lastVT && inputMode!=='keyboard'){
    lastVT=$('webcam').currentTime;
    const res=poser.detectForVideo($('webcam'),performance.now());
    processPoses(res);
  }
}

// ─────────────────────────────────────────────────────────────
// UI CONTROLS
// ─────────────────────────────────────────────────────────────
window.__setMode = function(m){
  inputMode=m;
  ['gesture','keyboard','both'].forEach(x=>$(`mode-${x}`)?.classList.toggle('active',x===m));
  ['p1','p2'].forEach(p=>{
    $(`ghints-${p}`)?.classList.toggle('hidden', m==='keyboard');
    $(`khints-${p}`)?.classList.toggle('hidden', m!=='keyboard');
  });
  $('gdbg').className='gdbg'+(m!=='keyboard'?' on':'');
  
  // If keyboard mode, we don't need to wait for AI
  if(m === 'keyboard') {
     $('start-btn').disabled = false;
     $('loading-row').style.opacity = '0.3';
  } else if(!poser) {
     $('start-btn').disabled = true;
     $('loading-row').style.opacity = '1';
  }
};

window.__toggleSkeleton = function(){
  skelVisible=!skelVisible;
  $('skeleton-canvas').classList.toggle('hidden',!skelVisible);
  $('skel-btn').classList.toggle('active',skelVisible);
  addKF(skelVisible?'🦴 Skeleton ON — see AI tracking':'Skeleton OFF');
};

window.__exit = function(){
  G.running=false; G.state='IDLE';
  ['p1','p2'].forEach(k=>{if(G[k].blocking) setBlock(k,false);hideShield3D(k);G[k].chargingSpecial=false;});
  $('slowmo-ov').classList.remove('on');
  document.querySelectorAll('.chg-txt,.slmo-txt,#wait-ov').forEach(e=>e.remove());
  
  const wc=$('webcam');
  if(wc.srcObject){
    wc.srcObject.getTracks().forEach(t=>t.stop());
    wc.srcObject=null;
  }
  
  showScreen('intro');
};

function refreshElemInfo(pk, elem) {
  const box = $(`einfo-${pk}`); if(!box) return;
  const info = EL_INFO[elem];
  box.className = `elem-info info-${elem}`;
  box.innerHTML = `<span class="stat-title">${info.title}</span><span class="stat-desc">${info.desc}</span>`;
}

// Element buttons
document.querySelectorAll('.eb').forEach(btn=>{
  btn.addEventListener('click',()=>{
    const p=btn.dataset.p, e=btn.dataset.e;
    document.querySelectorAll(`.eb[data-p="${p}"]`).forEach(b=>b.classList.remove('active'));
    btn.classList.add('active');
    refreshElemInfo(`p${p}`, e);
  });
});

$('start-btn').addEventListener('click',startGame);
$('rematch-btn').addEventListener('click',startGame);
$('menubtn').addEventListener('click',()=>{G.running=false;showScreen('intro');});

// ── Intro floating particles ──
(function spawnP(){
  const f=$('pfield');if(!f)return;
  const d=document.createElement('div'),sz=2+Math.random()*4;
  const cols=['#c8ff00','#00b4ff','#c77dff','#ff4500','#00e87f'];
  d.className='fp';d.style.cssText=`width:${sz}px;height:${sz}px;background:${cols[Math.floor(Math.random()*5)]};left:${Math.random()*100}%;top:100%;opacity:${.3+Math.random()*.5};animation-duration:${5+Math.random()*9}s`;
  f.appendChild(d);setTimeout(()=>d.remove(),14000);setTimeout(spawnP,340);
})();

// ─────────────────────────────────────────────────────────────
// BOOT
// ─────────────────────────────────────────────────────────────
(async function boot(){
  initGFX();
  await initPose();
  refreshElemInfo('p1', 'fire');
  refreshElemInfo('p2', 'water');
  console.log('✅ Project Aura fully online');
})();
