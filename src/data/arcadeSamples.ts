import type { PublishedProject } from '@/types';

const NEON_VOID_DODGER_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width,initial-scale=1.0" />
<title>Neon Void Dodger</title>
<style>
  *{box-sizing:border-box;margin:0;padding:0}
  body{background:#070b19;color:#e2e8f0;font-family:system-ui,-apple-system,sans-serif;overflow:hidden;user-select:none}
  canvas{display:block;width:100vw;height:100vh}
  .hud{position:fixed;top:14px;left:16px;right:16px;display:flex;justify-content:space-between;align-items:center;pointer-events:none;font-variant-numeric:tabular-nums}
  .pill{background:rgba(15,23,42,.78);border:1px solid rgba(56,189,248,.35);padding:8px 14px;border-radius:12px;font-size:13px;font-weight:700;backdrop-filter:blur(6px)}
  .overlay{position:fixed;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;background:rgba(7,11,25,.78);backdrop-filter:blur(6px);text-align:center;padding:24px}
  .card{background:rgba(15,23,42,.92);border:1px solid rgba(99,102,241,.4);border-radius:20px;padding:28px 32px;max-width:360px;box-shadow:0 24px 60px rgba(0,0,0,.45)}
  h1{font-size:24px;font-weight:800;background:linear-gradient(90deg,#38bdf8,#a855f7);-webkit-background-clip:text;color:transparent;margin-bottom:8px}
  p{font-size:13px;color:#94a3b8;line-height:1.5;margin-bottom:18px}
  button{background:linear-gradient(90deg,#4f46e5,#06b6d4);color:#fff;border:0;border-radius:12px;padding:11px 22px;font-size:14px;font-weight:700;cursor:pointer}
  button:hover{filter:brightness(1.1)}
</style>
</head>
<body>
<canvas id="c"></canvas>
<div class="hud">
  <div class="pill">SCORE <span id="score">0</span> &nbsp;•&nbsp; COMBO <span id="combo">x1</span></div>
  <div class="pill">BEST <span id="best">0</span></div>
</div>
<div id="ov" class="overlay">
  <div class="card">
    <h1 id="ovTitle">Neon Void Dodger</h1>
    <p id="ovSub">Move with Mouse, WASD, or Arrow keys. Collect cyan cores for combo points and dodge crimson meteors!</p>
    <button id="startBtn">Launch Ship</button>
  </div>
</div>
<script>
const c=document.getElementById('c'),ctx=c.getContext('2d');
const scoreEl=document.getElementById('score'),comboEl=document.getElementById('combo'),bestEl=document.getElementById('best');
const ov=document.getElementById('ov'),ovTitle=document.getElementById('ovTitle'),ovSub=document.getElementById('ovSub'),startBtn=document.getElementById('startBtn');
let W=0,H=0;function resize(){W=c.width=innerWidth;H=c.height=innerHeight}addEventListener('resize',resize);resize();
let best=+localStorage.getItem('nvd_best')||0;bestEl.textContent=best;
let audioCtx=null;function beep(f,d,t='sine',v=.08){try{if(!audioCtx)audioCtx=new(AudioContext||webkitAudioContext)();const o=audioCtx.createOscillator(),g=audioCtx.createGain();o.type=t;o.frequency.value=f;g.gain.setValueAtTime(v,audioCtx.currentTime);g.gain.exponentialRampToValueAtTime(.001,audioCtx.currentTime+d);o.connect(g);g.connect(audioCtx.destination);o.start();o.stop(audioCtx.currentTime+d)}catch(e){}}
const keys={};addEventListener('keydown',e=>keys[e.key.toLowerCase()]=true);addEventListener('keyup',e=>keys[e.key.toLowerCase()]=false);
let mouseTarget=null;c.addEventListener('mousemove',e=>{mouseTarget={x:e.clientX,y:e.clientY}});c.addEventListener('touchmove',e=>{if(e.touches[0])mouseTarget={x:e.touches[0].clientX,y:e.touches[0].clientY}},{passive:true});
let running=false,score=0,combo=1,comboTimer=0,player,meteors=[],cores=[],parts=[],stars=[],last=0,spawnT=0,coreT=0;
for(let i=0;i<70;i++)stars.push({x:Math.random(),y:Math.random(),s:Math.random()*2+.5,sp:Math.random()*40+20});
function burst(x,y,col,n=16){for(let i=0;i<n;i++){const a=Math.random()*6.283,sp=Math.random()*180+40;parts.push({x,y,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp,life:1,col})}}
function start(){score=0;combo=1;comboTimer=0;player={x:W/2,y:H*.78,r:14};meteors=[];cores=[];parts=[];running=true;ov.style.display='none';scoreEl.textContent='0';comboEl.textContent='x1';beep(440,.12,'triangle');last=performance.now()}
startBtn.onclick=start;
function loop(now){
  requestAnimationFrame(loop);
  const dt=Math.min(.04,(now-last)/1000||.016);last=now;
  ctx.fillStyle='#070b19';ctx.fillRect(0,0,W,H);
  for(const s of stars){s.y=(s.y+s.sp*dt/H)%1;ctx.fillStyle='rgba(148,163,184,.45)';ctx.fillRect(s.x*W,s.y*H,s.s,s.s)}
  if(running){
    const spd=340;
    let dx=0,dy=0;
    if(keys['a']||keys['arrowleft'])dx-=1;if(keys['d']||keys['arrowright'])dx+=1;
    if(keys['w']||keys['arrowup'])dy-=1;if(keys['s']||keys['arrowdown'])dy+=1;
    if(dx||dy){mouseTarget=null;const l=Math.hypot(dx,dy);player.x+=dx/l*spd*dt;player.y+=dy/l*spd*dt}
    else if(mouseTarget){player.x+=(mouseTarget.x-player.x)*Math.min(1,dt*12);player.y+=(mouseTarget.y-player.y)*Math.min(1,dt*12)}
    player.x=Math.max(20,Math.min(W-20,player.x));player.y=Math.max(20,Math.min(H-20,player.y));
    score+=dt*10;scoreEl.textContent=Math.floor(score);
    if(comboTimer>0){comboTimer-=dt;if(comboTimer<=0){combo=1;comboEl.textContent='x1'}}
    spawnT-=dt;if(spawnT<=0){spawnT=Math.max(.18,.62-score/2200);meteors.push({x:Math.random()*(W-40)+20,y:-24,vx:(Math.random()-.5)*70,vy:170+Math.min(280,score*.25)+Math.random()*90,r:13+Math.random()*14})}
    coreT-=dt;if(coreT<=0){coreT=1.4;cores.push({x:Math.random()*(W-60)+30,y:-20,vy:140,r:10})}
    for(let i=cores.length-1;i>=0;i--){
      const k=cores[i];k.y+=k.vy*dt;
      ctx.save();ctx.shadowBlur=16;ctx.shadowColor='#22d3ee';ctx.fillStyle='#22d3ee';ctx.beginPath();ctx.arc(k.x,k.y,k.r,0,6.283);ctx.fill();ctx.restore();
      if(Math.hypot(k.x-player.x,k.y-player.y)<k.r+player.r){cores.splice(i,1);combo=Math.min(8,combo+1);comboTimer=4;score+=25*combo;comboEl.textContent='x'+combo;burst(k.x,k.y,'#22d3ee',14);beep(660+combo*55,.09,'sine');continue}
      if(k.y>H+30)cores.splice(i,1);
    }
    for(let i=meteors.length-1;i>=0;i--){
      const m=meteors[i];m.x+=m.vx*dt;m.y+=m.vy*dt;
      ctx.save();ctx.shadowBlur=18;ctx.shadowColor='#f43f5e';ctx.fillStyle='#fb7185';ctx.beginPath();ctx.arc(m.x,m.y,m.r,0,6.283);ctx.fill();ctx.restore();
      if(Math.hypot(m.x-player.x,m.y-player.y)<m.r+player.r-3){
        running=false;burst(player.x,player.y,'#fb7185',28);beep(140,.35,'sawtooth',.12);
        const fs=Math.floor(score);if(fs>best){best=fs;localStorage.setItem('nvd_best',best);bestEl.textContent=best}
        ovTitle.textContent='Ship Wrecked!';ovSub.textContent='Final Score: '+fs+' • Best: '+best;startBtn.textContent='Play Again';ov.style.display='flex';break;
      }
      if(m.y>H+40)meteors.splice(i,1);
    }
    ctx.save();ctx.shadowBlur=20;ctx.shadowColor='#6366f1';ctx.fillStyle='#e0e7ff';ctx.beginPath();ctx.moveTo(player.x,player.y-16);ctx.lineTo(player.x+13,player.y+13);ctx.lineTo(player.x,player.y+7);ctx.lineTo(player.x-13,player.y+13);ctx.closePath();ctx.fill();ctx.restore();
  }
  for(let i=parts.length-1;i>=0;i--){
    const p=parts[i];p.x+=p.vx*dt;p.y+=p.vy*dt;p.life-=dt*1.9;
    if(p.life<=0){parts.splice(i,1);continue}
    ctx.globalAlpha=p.life;ctx.fillStyle=p.col;ctx.fillRect(p.x-2,p.y-2,4,4);ctx.globalAlpha=1;
  }
}
requestAnimationFrame(loop);
</script>
</body>
</html>`;

const CYBER_BREAKER_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width,initial-scale=1.0" />
<title>Cyber Brick Breaker</title>
<style>
  *{box-sizing:border-box;margin:0;padding:0}
  body{background:#090d16;color:#f8fafc;font-family:system-ui,-apple-system,sans-serif;overflow:hidden;user-select:none}
  canvas{display:block;width:100vw;height:100vh}
  .hud{position:fixed;top:12px;left:16px;right:16px;display:flex;justify-content:space-between;pointer-events:none;font-size:13px;font-weight:700;font-variant-numeric:tabular-nums}
  .pill{background:rgba(15,23,42,.82);border:1px solid rgba(16,185,129,.35);padding:7px 14px;border-radius:10px}
  .overlay{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(9,13,22,.78);backdrop-filter:blur(6px)}
  .card{background:#0f172a;border:1px solid rgba(56,189,248,.35);border-radius:18px;padding:26px 30px;text-align:center;max-width:340px}
  h1{font-size:22px;font-weight:800;color:#34d399;margin-bottom:8px}
  p{font-size:13px;color:#94a3b8;margin-bottom:18px;line-height:1.5}
  button{background:linear-gradient(90deg,#10b981,#06b6d4);color:#042f2e;border:0;border-radius:10px;padding:10px 22px;font-weight:800;font-size:14px;cursor:pointer}
</style>
</head>
<body>
<canvas id="c"></canvas>
<div class="hud"><div class="pill">SCORE <span id="sc">0</span></div><div class="pill">LIVES <span id="lv">3</span> &nbsp;•&nbsp; BEST <span id="bs">0</span></div></div>
<div id="ov" class="overlay"><div class="card"><h1 id="ot">Cyber Brick Breaker</h1><p id="os">Steer the neon paddle with your Mouse or Arrow / A-D keys. Clear every energy row!</p><button id="btn">Start Arcade</button></div></div>
<script>
const c=document.getElementById('c'),ctx=c.getContext('2d');
const scEl=document.getElementById('sc'),lvEl=document.getElementById('lv'),bsEl=document.getElementById('bs');
const ov=document.getElementById('ov'),ot=document.getElementById('ot'),os=document.getElementById('os'),btn=document.getElementById('btn');
let W=0,H=0;function rs(){W=c.width=innerWidth;H=c.height=innerHeight}addEventListener('resize',rs);rs();
let best=+localStorage.getItem('cbb_best')||0;bsEl.textContent=best;
let ac=null;function sfx(f,d){try{if(!ac)ac=new(AudioContext||webkitAudioContext)();const o=ac.createOscillator(),g=ac.createGain();o.type='triangle';o.frequency.value=f;g.gain.setValueAtTime(.08,ac.currentTime);g.gain.exponentialRampToValueAtTime(.001,ac.currentTime+d);o.connect(g);g.connect(ac.destination);o.start();o.stop(ac.currentTime+d)}catch(e){}}
const keys={};addEventListener('keydown',e=>keys[e.key.toLowerCase()]=true);addEventListener('keyup',e=>keys[e.key.toLowerCase()]=false);
let padX=W/2,score=0,lives=3,running=false,bricks=[],balls=[],parts=[],last=0;
c.addEventListener('mousemove',e=>{padX=e.clientX});c.addEventListener('touchmove',e=>{if(e.touches[0])padX=e.touches[0].clientX},{passive:true});
const cols=['#38bdf8','#a855f7','#34d399','#f59e0b','#fb7185'];
function buildLevel(){bricks=[];const rows=5,colsN=Math.max(6,Math.floor((W-80)/92)),bw=(W-64-(colsN-1)*8)/colsN,bh=22;for(let r=0;r<rows;r++)for(let k=0;k<colsN;k++)bricks.push({x:32+k*(bw+8),y:68+r*(bh+8),w:bw,h:bh,c:cols[r%cols.length],alive:true})}
function resetBall(){balls=[{x:padX,y:H-64,vx:220*(Math.random()>.5?1:-1),vy:-280,r:8}]}
function start(){score=0;lives=3;scEl.textContent=0;lvEl.textContent=3;padX=W/2;buildLevel();resetBall();parts=[];running=true;ov.style.display='none';sfx(520,.1);last=performance.now()}
btn.onclick=start;
function loop(now){
  requestAnimationFrame(loop);
  const dt=Math.min(.04,(now-last)/1000||.016);last=now;
  ctx.fillStyle='#090d16';ctx.fillRect(0,0,W,H);
  const pw=Math.min(130,W*.22),ph=14,py=H-42;
  if(running){
    if(keys['arrowleft']||keys['a'])padX-=520*dt;if(keys['arrowright']||keys['d'])padX+=520*dt;
    padX=Math.max(pw/2+12,Math.min(W-pw/2-12,padX));
    for(const b of balls){
      b.x+=b.vx*dt;b.y+=b.vy*dt;
      if(b.x<b.r){b.x=b.r;b.vx*=-1;sfx(320,.05)}if(b.x>W-b.r){b.x=W-b.r;b.vx*=-1;sfx(320,.05)}
      if(b.y<b.r){b.y=b.r;b.vy*=-1;sfx(360,.05)}
      if(b.vy>0&&b.y+b.r>=py&&b.y-b.r<=py+ph&&b.x>=padX-pw/2-6&&b.x<=padX+pw/2+6){
        const hit=(b.x-padX)/(pw/2);b.vx=hit*340;b.vy=-Math.abs(b.vy)*1.02;b.y=py-b.r;sfx(480,.07);
      }
      for(const br of bricks){
        if(!br.alive)continue;
        if(b.x+b.r>br.x&&b.x-b.r<br.x+br.w&&b.y+b.r>br.y&&b.y-b.r<br.y+br.h){
          br.alive=false;b.vy*=-1;score+=20;scEl.textContent=score;sfx(680,.06);
          for(let i=0;i<10;i++)parts.push({x:br.x+br.w/2,y:br.y+br.h/2,vx:(Math.random()-.5)*220,vy:(Math.random()-.5)*220,l:1,c:br.c});
          break;
        }
      }
    }
    if(balls.every(b=>b.y>H+20)){
      lives--;lvEl.textContent=lives;sfx(180,.22);
      if(lives<=0){running=false;if(score>best){best=score;localStorage.setItem('cbb_best',best);bsEl.textContent=best}ot.textContent='Game Over';os.textContent='Score: '+score+' • Best: '+best;btn.textContent='Play Again';ov.style.display='flex'}
      else resetBall();
    }
    if(bricks.every(br=>!br.alive)){score+=200;scEl.textContent=score;buildLevel();resetBall();sfx(820,.18)}
  }
  for(const br of bricks){if(!br.alive)continue;ctx.save();ctx.shadowBlur=12;ctx.shadowColor=br.c;ctx.fillStyle=br.c;ctx.fillRect(br.x,br.y,br.w,br.h);ctx.restore()}
  ctx.save();ctx.shadowBlur=16;ctx.shadowColor='#34d399';ctx.fillStyle='#e2e8f0';ctx.fillRect(padX-pw/2,py,pw,ph);ctx.restore();
  for(const b of balls){ctx.save();ctx.shadowBlur=16;ctx.shadowColor='#38bdf8';ctx.fillStyle='#ffffff';ctx.beginPath();ctx.arc(b.x,b.y,b.r,0,6.283);ctx.fill();ctx.restore()}
  for(let i=parts.length-1;i>=0;i--){const p=parts[i];p.x+=p.vx*dt;p.y+=p.vy*dt;p.l-=dt*2;if(p.l<=0){parts.splice(i,1);continue}ctx.globalAlpha=p.l;ctx.fillStyle=p.c;ctx.fillRect(p.x-2,p.y-2,4,4);ctx.globalAlpha=1}
}
requestAnimationFrame(loop);
</script>
</body>
</html>`;

const ORBIT_DASH_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width,initial-scale=1.0" />
<title>Orbit Dash Runner</title>
<style>
  *{box-sizing:border-box;margin:0;padding:0}
  body{background:#0b0718;color:#f8fafc;font-family:system-ui,-apple-system,sans-serif;overflow:hidden;user-select:none}
  canvas{display:block;width:100vw;height:100vh}
  .hud{position:fixed;top:14px;left:16px;right:16px;display:flex;justify-content:space-between;pointer-events:none;font-size:13px;font-weight:700;font-variant-numeric:tabular-nums}
  .pill{background:rgba(15,23,42,.82);border:1px solid rgba(168,85,247,.4);padding:8px 14px;border-radius:12px}
  .ov{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(11,7,24,.78);backdrop-filter:blur(6px)}
  .card{background:#13102b;border:1px solid rgba(168,85,247,.4);border-radius:20px;padding:28px 32px;text-align:center;max-width:340px}
  h1{font-size:23px;font-weight:800;color:#c084fc;margin-bottom:8px}
  p{font-size:13px;color:#cbd5e1;margin-bottom:18px;line-height:1.5}
  button{background:linear-gradient(90deg,#9333ea,#4f46e5);color:#fff;border:0;border-radius:12px;padding:11px 22px;font-weight:700;font-size:14px;cursor:pointer}
</style>
</head>
<body>
<canvas id="c"></canvas>
<div class="hud"><div class="pill">DISTANCE <span id="sc">0</span>m</div><div class="pill">BEST <span id="bs">0</span>m</div></div>
<div id="ov" class="ov"><div class="card"><h1 id="ot">Orbit Dash Runner</h1><p id="os">Press Space, Up Arrow, W, or Click to flip gravity between the ceiling and floor!</p><button id="btn">Start Run</button></div></div>
<script>
const c=document.getElementById('c'),ctx=c.getContext('2d');
const scEl=document.getElementById('sc'),bsEl=document.getElementById('bs'),ov=document.getElementById('ov'),ot=document.getElementById('ot'),os=document.getElementById('os'),btn=document.getElementById('btn');
let W=0,H=0;function rs(){W=c.width=innerWidth;H=c.height=innerHeight}addEventListener('resize',rs);rs();
let best=+localStorage.getItem('odr_best')||0;bsEl.textContent=best;
let ac=null;function tone(f,d){try{if(!ac)ac=new(AudioContext||webkitAudioContext)();const o=ac.createOscillator(),g=ac.createGain();o.type='sine';o.frequency.value=f;g.gain.setValueAtTime(.08,ac.currentTime);g.gain.exponentialRampToValueAtTime(.001,ac.currentTime+d);o.connect(g);g.connect(ac.destination);o.start();o.stop(ac.currentTime+d)}catch(e){}}
let running=false,score=0,speed=320,grav=1,py=0,vy=0,obs=[],parts=[],spawnT=0,last=0;
function flip(){if(!running)return;grav*=-1;vy=grav*140;tone(grav>0?380:540,.08);for(let i=0;i<8;i++)parts.push({x:110,y:py,vx:-80-Math.random()*90,vy:(Math.random()-.5)*140,l:1})}
addEventListener('keydown',e=>{if(e.code==='Space'||e.key==='ArrowUp'||e.key.toLowerCase()==='w'){e.preventDefault();if(running)flip()}});
c.addEventListener('mousedown',()=>{if(running)flip()});
function start(){score=0;speed=320;grav=1;py=H/2;vy=0;obs=[];parts=[];spawnT=.6;running=true;ov.style.display='none';tone(480,.1);last=performance.now()}
btn.onclick=start;
function loop(now){
  requestAnimationFrame(loop);
  const dt=Math.min(.04,(now-last)/1000||.016);last=now;
  ctx.fillStyle='#0b0718';ctx.fillRect(0,0,W,H);
  const topY=72,botY=H-72;
  ctx.strokeStyle='rgba(168,85,247,.35)';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(0,topY);ctx.lineTo(W,topY);ctx.moveTo(0,botY);ctx.lineTo(W,botY);ctx.stroke();
  if(running){
    score+=dt*18;speed=320+Math.min(260,score*1.1);scEl.textContent=Math.floor(score);
    vy+=grav*2100*dt;py+=vy*dt;
    if(py<topY+16){py=topY+16;vy=0}if(py>botY-16){py=botY-16;vy=0}
    spawnT-=dt;if(spawnT<=0){spawnT=.75+Math.random()*.55;const top=Math.random()>.5,h=65+Math.random()*((botY-topY)*.34);obs.push({x:W+40,y:top?topY:botY-h,w:26,h})}
    for(let i=obs.length-1;i>=0;i--){
      const o=obs[i];o.x-=speed*dt;
      ctx.save();ctx.shadowBlur=14;ctx.shadowColor='#ec4899';ctx.fillStyle='#f43f5e';ctx.fillRect(o.x,o.y,o.w,o.h);ctx.restore();
      if(110+12>o.x&&110-12<o.x+o.w&&py+12>o.y&&py-12<o.y+o.h){
        running=false;tone(130,.3);const fs=Math.floor(score);if(fs>best){best=fs;localStorage.setItem('odr_best',best);bsEl.textContent=best}
        ot.textContent='Crashed!';os.textContent='Distance: '+fs+'m • Best: '+best+'m';btn.textContent='Run Again';ov.style.display='flex';break;
      }
      if(o.x+o.w<-40)obs.splice(i,1);
    }
    ctx.save();ctx.shadowBlur=18;ctx.shadowColor='#a855f7';ctx.fillStyle='#e9d5ff';ctx.beginPath();ctx.arc(110,py,14,0,6.283);ctx.fill();ctx.restore();
  }
  for(let i=parts.length-1;i>=0;i--){const p=parts[i];p.x+=p.vx*dt;p.y+=p.vy*dt;p.l-=dt*2.4;if(p.l<=0){parts.splice(i,1);continue}ctx.globalAlpha=p.l;ctx.fillStyle='#c084fc';ctx.fillRect(p.x,p.y,4,4);ctx.globalAlpha=1}
}
requestAnimationFrame(loop);
</script>
</body>
</html>`;

export const FEATURED_ARCADE_SAMPLES: PublishedProject[] = [
  {
    id: 'arcade-sample-void-dodger',
    title: 'Neon Void Dodger',
    creator: 'NovaArcade',
    desc: '60fps space survival arcade with glowing cores, combo multipliers, and Web Audio synth SFX.',
    code: NEON_VOID_DODGER_HTML,
    creationType: 'game',
    likes: 128,
    dislikes: 3,
    views: 940,
    shares: 42,
    comments: [
      {
        id: 'sample-c1',
        author: 'PixelAce',
        text: 'Super smooth controls — hit x8 combo right before a meteor wave!',
        createdAt: Date.now() - 3_600_000,
      },
    ],
    createdAt: Date.now() - 86_400_000 * 2,
    gradient: 'from-cyan-500/25 via-indigo-500/20 to-violet-500/25',
    userCreated: false,
  },
  {
    id: 'arcade-sample-cyber-breaker',
    title: 'Cyber Brick Breaker',
    creator: 'PixelForge',
    desc: 'Classic neon arcade brick smasher with mouse/keyboard steering, particles, and escalating waves.',
    code: CYBER_BREAKER_HTML,
    creationType: 'game',
    likes: 96,
    dislikes: 2,
    views: 710,
    shares: 29,
    comments: [],
    createdAt: Date.now() - 86_400_000 * 3,
    gradient: 'from-emerald-500/25 via-teal-500/20 to-cyan-500/25',
    userCreated: false,
  },
  {
    id: 'arcade-sample-orbit-dash',
    title: 'Orbit Dash Runner',
    creator: 'VortexLab',
    desc: 'High-speed gravity-flip runner with instant ceiling/floor polarity swaps and endless scaling.',
    code: ORBIT_DASH_HTML,
    creationType: 'game',
    likes: 112,
    dislikes: 4,
    views: 830,
    shares: 35,
    comments: [],
    createdAt: Date.now() - 86_400_000 * 4,
    gradient: 'from-purple-500/25 via-fuchsia-500/20 to-indigo-500/25',
    userCreated: false,
  },
];
