(() => {
const canvas=document.getElementById('game'),ctx=canvas.getContext('2d');
const W=960,H=600,keys=new Set();
const $=id=>document.getElementById(id);
let running=false,won=false,score=0,roses=0,daylight=100,last=0,toastTimer=0;
const player={x:105,y:495,speed:205,dir:1,frame:0};
const roseSpots=[{x:210,y:425},{x:390,y:155},{x:545,y:440},{x:700,y:190},{x:820,y:390}];
let rosesTaken=[],cars=[],rain=[];
const landmarks=[
 {x:105,y:500,name:'Hosur Town',sub:'START',type:'town'},
 {x:310,y:295,name:'Hosur Bus Stand',sub:'BUS STAND',type:'bus'},
 {x:505,y:115,name:'Chandira Choodeswarar Temple',sub:'TEMPLE',type:'temple'},
 {x:690,y:490,name:'Flower Farms',sub:'ROSE GARDEN',type:'farm'},
 {x:825,y:145,name:'Kelavarapalli Dam',sub:'DAM VIEW',type:'dam'},
 {x:865,y:500,name:'Flower Market',sub:'DELIVERY',type:'market'}
];
let currentLandmark=0;
function rounded(x,y,w,h,r,color){ctx.fillStyle=color;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill()}
function text(t,x,y,size=12,color='#244638',align='center',weight='800'){ctx.fillStyle=color;ctx.font=`${weight} ${size}px Nunito, sans-serif`;ctx.textAlign=align;ctx.fillText(t,x,y)}
function drawTree(x,y,s=1){ctx.fillStyle='#765b3e';ctx.fillRect(x-3*s,y,6*s,15*s);ctx.fillStyle='#367b4c';ctx.beginPath();ctx.arc(x,y-5*s,14*s,0,Math.PI*2);ctx.fill();ctx.fillStyle='#5b9958';ctx.beginPath();ctx.arc(x-7*s,y-11*s,8*s,0,Math.PI*2);ctx.fill()}
function building(x,y,w,h,wall,roof,label){ctx.fillStyle='#00000018';ctx.fillRect(x+4,y+h-3,w,h?5:0);ctx.fillStyle=wall;ctx.fillRect(x,y,w,h);ctx.fillStyle=roof;ctx.fillRect(x-4,y-7,w+8,9);ctx.fillStyle='#f6d89b';for(let xx=x+9;xx<x+w-7;xx+=23)ctx.fillRect(xx,y+15,10,12);text(label,x+w/2,y+h+13,10,'#31523e')}
function drawRoad(){ctx.fillStyle='#b7d69b';ctx.fillRect(0,0,W,H);
 // fields and neighbourhood blocks
 ctx.fillStyle='#a5cb88';ctx.fillRect(0,0,W,600);
 for(let i=0;i<12;i++){ctx.fillStyle=i%2?'#acd18e':'#9fc783';ctx.fillRect(i*85,0,42,600)}
 // roads
 ctx.fillStyle='#777e78';ctx.fillRect(0,265,W,90);ctx.fillRect(120,0,75,600);ctx.fillRect(600,0,72,600);
 ctx.fillStyle='#e8e3c8';for(let x=0;x<W;x+=65)ctx.fillRect(x,308,34,4);for(let y=0;y<H;y+=58){ctx.fillRect(154,y,4,29);ctx.fillRect(634,y,4,29)}
 // sidewalks
 ctx.fillStyle='#d5cdb0';ctx.fillRect(0,258,W,7);ctx.fillRect(0,355,W,7);ctx.fillRect(113,0,7,H);ctx.fillRect(202,0,7,H);
 // water at dam
 ctx.fillStyle='#80c3c2';ctx.beginPath();ctx.moveTo(735,0);ctx.lineTo(960,0);ctx.lineTo(960,95);ctx.lineTo(900,115);ctx.lineTo(840,98);ctx.lineTo(735,125);ctx.closePath();ctx.fill();
 ctx.strokeStyle='#d5f0dc';ctx.lineWidth=3;for(let i=0;i<4;i++){ctx.beginPath();ctx.moveTo(760+i*48,25+i*13);ctx.lineTo(940,25+i*13);ctx.stroke()}
 // neighbourhood buildings
 building(20,45,76,65,'#e8b77c','#bd704c','TEA SHOP');building(225,35,100,70,'#f0d19a','#b45f4d','HOSUR');building(355,35,100,75,'#e4b68c','#a85f4d','BAKERY');
 building(235,390,95,70,'#e9c58b','#b76c4e','MARKET RD');building(390,390,90,70,'#d9ae82','#8c5549','AUTO');building(700,380,85,70,'#eccb91','#b76c4e','FLOWERS');
 // bus stand
 rounded(245,225,130,32,6,'#e9e3ca');text('HOSUR BUS STAND',310,245,11,'#345540');
 rounded(258,260,104,25,4,'#e0b46c');text('BUS BAY',310,277,9);
 // temple grounds
 rounded(430,28,150,105,7,'#e9d7a8');ctx.fillStyle='#d17d43';ctx.fillRect(475,54,60,70);ctx.fillStyle='#f5e0ae';ctx.fillRect(482,65,46,59);
 ctx.fillStyle='#d17d43';for(let i=0;i<5;i++){ctx.fillRect(480+i*11,42-i*7,49-i*22,9)}
 ctx.fillStyle='#9c4d3c';ctx.fillRect(495,90,20,34);text('CHANDIRA CHOOD',505,145,9,'#5b513c');
 // dam wall
 ctx.fillStyle='#b9aa8a';ctx.fillRect(748,115,190,14);for(let x=755;x<930;x+=20)ctx.fillRect(x,108,4,7);
 text('KELAVARAPALLI DAM',845,151,11,'#285d58');
 // flower market
 rounded(805,450,130,90,7,'#f0d8a3');ctx.fillStyle='#c76d4c';ctx.fillRect(812,443,116,13);text('FLOWER MARKET',870,475,11,'#71452d');
 for(let i=0;i<5;i++){ctx.fillStyle=['#df6783','#e8ad43','#b55b83'][i%3];ctx.beginPath();ctx.arc(825+i*22,500,7,0,7);ctx.fill()}
 // trees
 [[35,180],[70,390],[285,180],[400,210],[555,220],[560,500],[730,300],[930,300],[740,550],[35,550],[350,550]].forEach(p=>drawTree(...p,.9));
}
function drawRose(x,y){text('🌹',x,y+6,23)}
function drawCar(car){ctx.save();ctx.translate(car.x,car.y);if(car.vx<0)ctx.scale(-1,1);rounded(-22,-10,44,20,6,car.color);rounded(-10,-8,19,16,4,'#b8dce0');ctx.fillStyle='#263b36';ctx.fillRect(-15,7,8,5);ctx.fillRect(9,7,8,5);ctx.fillStyle='#f8e4a6';ctx.fillRect(19,-5,3,5);ctx.restore()}
function drawPlayer(){ctx.save();ctx.translate(player.x,player.y);if(player.dir<0)ctx.scale(-1,1);
 // bicycle wheels
 ctx.strokeStyle='#263d36';ctx.lineWidth=3;ctx.beginPath();ctx.arc(-13,7,10,0,Math.PI*2);ctx.arc(15,7,10,0,Math.PI*2);ctx.stroke();
 ctx.strokeStyle='#e8a044';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(-13,7);ctx.lineTo(-2,-7);ctx.lineTo(15,7);ctx.lineTo(-13,7);ctx.moveTo(-2,-7);ctx.lineTo(1,7);ctx.stroke();
 // rider
 ctx.strokeStyle='#294b3b';ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(-2,-10);ctx.lineTo(2,-22);ctx.lineTo(12,-12);ctx.stroke();
 ctx.fillStyle='#d58b5e';ctx.beginPath();ctx.arc(2,-29,7,0,Math.PI*2);ctx.fill();
 ctx.fillStyle='#254e3b';ctx.beginPath();ctx.arc(2,-33,8,Math.PI,Math.PI*2);ctx.fill();
 ctx.fillStyle='#e98b3d';ctx.fillRect(-5,-21,13,12);
 ctx.restore()}
function draw(){drawRoad();landmarks.forEach((l,i)=>{if(i===0||i===5){text(i===0?'🚩':'🏁',l.x,l.y-26,24)}});
 roseSpots.forEach((r,i)=>{if(!rosesTaken[i]){drawRose(r.x,r.y);}});
 cars.forEach(drawCar);drawPlayer();
 // subtle route guide
 ctx.strokeStyle='#f7f0d2';ctx.lineWidth=3;ctx.setLineDash([7,8]);ctx.beginPath();ctx.moveTo(105,495);ctx.lineTo(105,310);ctx.lineTo(310,310);ctx.lineTo(505,160);ctx.lineTo(690,310);ctx.lineTo(845,160);ctx.lineTo(870,490);ctx.stroke();ctx.setLineDash([]);
 // landmark callouts
 landmarks.forEach((l,i)=>{if(i===0||i===5||Math.abs(player.x-l.x)<75&&Math.abs(player.y-l.y)<75){rounded(l.x-65,l.y+24,130,21,7,'#fff9e8e8');text(l.name,l.x,l.y+38,9,'#345540')}});
 if(daylight<35){ctx.fillStyle=`rgba(31,42,62,${(35-daylight)/100})`;ctx.fillRect(0,0,W,H)}
}
function setToast(msg){$('toast').textContent=msg;$('toast').style.opacity=1;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').style.opacity=0,2200)}
function updateHud(){$('roseCount').textContent=`🌹 ${roses} / 5`;$('score').textContent=String(score).padStart(4,'0');$('daylight').textContent=`☀️ ${Math.max(0,Math.ceil(daylight))}%`;if(roses===5){$('mission').textContent='Reach Flower Market';$('missionDetail').textContent='All roses collected! Ride to the Flower Market near the bottom-right.'}else{$('mission').textContent=`Collect ${5-roses} more roses`}}
function spawnCars(){cars=[{x:30,y:286,vx:95,color:'#d85e4e'},{x:800,y:334,vx:-115,color:'#e8b34f'},{x:430,y:286,vx:80,color:'#5a8fb5'},{x:570,y:334,vx:-90,color:'#956ca8'}]}
function start(){document.querySelector('.canvas-wrap').classList.add('playing');running=true;won=false;score=0;roses=0;daylight=100;player.x=105;player.y=495;rosesTaken=[];currentLandmark=0;spawnCars();$('startScreen').classList.add('hidden');$('endScreen').classList.add('hidden');updateHud();setToast('Let’s ride! Collect all five roses 🌹');last=performance.now();requestAnimationFrame(loop)}
function finish(success){running=false;document.querySelector('.canvas-wrap').classList.remove('playing');won=success;const best=Math.max(Number(localStorage.getItem('hosurHustleBest')||0),score);localStorage.setItem('hosurHustleBest',best);$('endEmoji').textContent=success?'🏆':'🌇';$('endEyebrow').textContent=success?'MISSION COMPLETE':'SUNSET!';$('endTitle').textContent=success?'Hosur’s flower hero!':'The sun has set!';$('endText').textContent=success?'Five roses delivered. The flower market is ready for business!':`You collected ${roses} roses. Try another ride and beat your score.`;$('finalScore').textContent=String(score).padStart(4,'0')+`  ·  BEST ${best}`;$('endScreen').classList.remove('hidden')}
function move(dt){let dx=0,dy=0;if(keys.has('ArrowLeft')||keys.has('a'))dx--;if(keys.has('ArrowRight')||keys.has('d'))dx++;if(keys.has('ArrowUp')||keys.has('w'))dy--;if(keys.has('ArrowDown')||keys.has('s'))dy++;if(dx||dy){const n=Math.hypot(dx,dy);player.x+=dx/n*player.speed*dt;player.y+=dy/n*player.speed*dt;if(dx)player.dir=dx>0?1:-1;player.frame+=dt*12}
 player.x=Math.max(22,Math.min(W-22,player.x));player.y=Math.max(40,Math.min(H-25,player.y));
 // collisions with roses
 roseSpots.forEach((r,i)=>{if(!rosesTaken[i]&&Math.hypot(player.x-r.x,player.y-r.y)<29){rosesTaken[i]=true;roses++;score+=100;setToast(`Rose collected! ${roses}/5 🌹`);updateHud()}});
 // traffic movement and collision
 cars.forEach(c=>{c.x+=c.vx*dt;if(c.x>W+40)c.x=-40;if(c.x<-40)c.x=W+40;if(Math.abs(player.y-c.y)<22&&Math.abs(player.x-c.x)<28){score=Math.max(0,score-25);player.x+=c.vx>0?-30:30;player.y+=player.y<c.y?-22:22;setToast('Careful! Traffic ahead 🚗')}});
 // location labels
 let nearest=landmarks.reduce((a,b)=>Math.hypot(player.x-b.x,player.y-b.y)<Math.hypot(player.x-a.x,player.y-a.y)?b:a,landmarks[0]);$('location').textContent=nearest.name;
 if(roses===5&&player.x>800&&player.y>430){score+=500;updateHud();finish(true);return}
 daylight-=dt*1.05;if(daylight<=0)finish(false);
}
function loop(now){if(!running)return;const dt=Math.min((now-last)/1000,.04);last=now;move(dt);draw();updateHud();if(running)requestAnimationFrame(loop)}
window.addEventListener('keydown',e=>{const k=e.key.length===1?e.key.toLowerCase():e.key;if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(k))e.preventDefault();keys.add(k)});
window.addEventListener('keyup',e=>keys.delete(e.key.length===1?e.key.toLowerCase():e.key));
window.addEventListener('blur',()=>keys.clear());
document.querySelectorAll('[data-dir]').forEach(btn=>{const dir=btn.dataset.dir,map={up:'ArrowUp',down:'ArrowDown',left:'ArrowLeft',right:'ArrowRight'},k=map[dir];const on=ev=>{ev.preventDefault();keys.add(k);btn.classList.add('pressed')},off=ev=>{ev.preventDefault();keys.delete(k);btn.classList.remove('pressed')};btn.addEventListener('pointerdown',on);btn.addEventListener('pointerup',off);btn.addEventListener('pointerleave',off);btn.addEventListener('pointercancel',off)});
$('startBtn').addEventListener('click',start);$('againBtn').addEventListener('click',start);
draw();updateHud();
})();