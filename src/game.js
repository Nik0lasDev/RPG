import { drawSprite, drawTile as drawPixelTile, drawHouse as drawPixelHouse, drawEffect, drawIcon } from "./sprites.js";

const canvas = document.querySelector("#world");
const ctx = canvas.getContext("2d");
const W = canvas.width, H = canvas.height, TILE = 32, MAP = 72;
const $ = (s) => document.querySelector(s);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (min, max) => Math.random() * (max - min) + min;
const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
const state = {
  player:{x:MAP/2,y:MAP/2,hp:100,maxHp:100,mp:35,maxMp:35,level:1,xp:0,gold:0,attack:8,defense:2,potions:3,kills:0,dir:0,moving:false,animTime:0,actionUntil:0},
  inventory:{'Poção de vida':3,'Carne crua':0,'Pele de lobo':0,'Lodo viscoso':0,'Erva medicinal':0},
  monsters:[],keys:new Set(),target:null,attackCooldown:0,moveCooldown:0,toastTimer:0,quest:{slimes:0,wolves:0,done:false},lastTime:0,world:[],trees:new Set(),camera:{x:0,y:0},talkCooldown:0
};
const terrain = {grass:0,flower:1,tree:2,water:3,stone:4};
function generateWorld(){
  state.trees.clear();
  for(let y=0;y<MAP;y++){state.world[y]=[];for(let x=0;x<MAP;x++){
    const edge=x<2||y<2||x>MAP-3||y>MAP-3;
    let t=edge?'water':'grass';
    if(!edge){const n=Math.sin(x*.23)*Math.cos(y*.19)+Math.sin((x+y)*.11)*.55;
      if(n>1.05){state.trees.add(`${x},${y}`);t='grass'}else if(n<-.95)t='water';else if(Math.random()<.035)t='flower';else if(Math.random()<.025)t='stone';
    }
    if(Math.abs(x-MAP/2)<5&&Math.abs(y-MAP/2)<5)t='grass';
    state.world[y][x]=t;
  }}
  // Área segura da vila: o terreno já era limpo, mas as árvores permaneciam no Set
  // e continuavam bloqueando o spawn e sendo desenhadas sobre a praça.
  for(let y=MAP/2-10;y<=MAP/2+10;y++)for(let x=MAP/2-10;x<=MAP/2+10;x++){
    if(Math.hypot(x-MAP/2,y-MAP/2)<=10)state.trees.delete(`${x},${y}`);
  }
  // Trilha e praça da vila.
  for(let x=MAP/2-7;x<=MAP/2+7;x++)for(let y=MAP/2-2;y<=MAP/2+2;y++)state.world[y][x]='stone';
  for(let y=MAP/2-8;y<=MAP/2+8;y++)state.world[y][MAP/2]='stone';
}
function spawnMonster(type,x,y){
  const data={slime:{name:'Gosma verde',hp:24,maxHp:24,attack:4,xp:12,gold:[2,5],color:'#8bc46f',speed:.7,drop:'Lodo viscoso'},wolf:{name:'Lobo cinzento',hp:42,maxHp:42,attack:7,xp:22,gold:[4,9],color:'#a9b1a7',speed:1.05,drop:'Pele de lobo'},boar:{name:'Javali selvagem',hp:65,maxHp:65,attack:10,xp:34,gold:[6,12],color:'#b77b53',speed:.6,drop:'Carne crua'}};
  const d=data[type];state.monsters.push({id:crypto.randomUUID(),type,x,y,...d,alive:true,hit:0,attackTimer:0,roam:rand(0,6)});
}
function populate(){for(let i=0;i<20;i++){const type=i<11?'slime':i<17?'wolf':'boar';let p=randomGrass();spawnMonster(type,p.x,p.y)}}
function randomGrass(){let x,y;do{x=Math.floor(rand(4,MAP-4));y=Math.floor(rand(4,MAP-4))}while(state.world[y][x]!=='grass'||state.trees.has(`${x},${y}`)||distance({x,y},{x:MAP/2,y:MAP/2})<8);return{x,y}}
function log(message){const p=document.createElement('p');p.textContent='› '+message;$('#game-log').prepend(p);while($('#game-log').children.length>7)$('#game-log').lastChild.remove()}
let toastTimer;
function toast(message){const el=$('#toast');el.textContent=message;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),1900)}
function addItem(name,count=1){state.inventory[name]=(state.inventory[name]||0)+count;log(`Você recebeu ${count}x ${name}.`);renderInventory()}
function gainXp(amount){const p=state.player;p.xp+=amount;while(p.xp>=xpNeeded()){p.xp-=xpNeeded();p.level++;p.maxHp+=12;p.maxMp+=4;p.hp=p.maxHp;p.mp=p.maxMp;p.attack+=2;p.defense+=1;toast('Nível '+p.level+' alcançado!');log('Você subiu para o nível '+p.level+'. Vida e mana restauradas.')}updateHud()}
function xpNeeded(){return 50+(state.player.level-1)*35}
function isBlocked(x,y){const tx=Math.floor(x),ty=Math.floor(y),t=state.world[ty]?.[tx];return !t||t==='water'||state.trees.has(`${tx},${ty}`)}
function beginTileStep(entity,dx,dy,duration){
  if(entity.step)return false;
  const nx=Math.round(entity.x)+dx,ny=Math.round(entity.y)+dy;
  if((!dx&&!dy)||isBlocked(nx,ny))return false;
  entity.step={fromX:Math.round(entity.x),fromY:Math.round(entity.y),toX:nx,toY:ny,elapsed:0,duration};
  entity.moving=true;return true;
}
function updateTileStep(entity,dt){
  if(!entity.step){entity.moving=false;return false}
  const step=entity.step;step.elapsed=Math.min(step.duration,step.elapsed+dt);
  const t=step.elapsed/step.duration;
  entity.x=step.fromX+(step.toX-step.fromX)*t;
  entity.y=step.fromY+(step.toY-step.fromY)*t;
  if(t>=1){entity.x=step.toX;entity.y=step.toY;entity.step=null;entity.moving=false;return true}
  return false;
}
function movePlayer(dx,dy){
  const p=state.player;if(p.step)return false;
  if(Math.abs(dx)>Math.abs(dy))dy=0;else dx=0;
  if(dx)p.dir=dx>0?1:3;else if(dy)p.dir=dy>0?2:0;
  return beginTileStep(p,Math.sign(dx),Math.sign(dy),.18);
}
function nearestMonster(){return state.monsters.filter(m=>m.alive&&distance(m,state.player)<1.65).sort((a,b)=>distance(a,state.player)-distance(b,state.player))[0]}
function attack(){const p=state.player;if(p.hp<=0||state.attackCooldown>0||p.step)return;const dirs=[[0,-1],[1,0],[0,1],[-1,0]],[dx,dy]=dirs[p.dir]||dirs[2],tx=Math.round(p.x)+dx,ty=Math.round(p.y)+dy;p.actionUntil=performance.now()/1000+.34;state.attackCooldown=.48;const target=state.monsters.find(m=>m.alive&&Math.round(m.x)===tx&&Math.round(m.y)===ty);if(!target){toast('Não há alvo no espaço à sua frente.');return}state.target=target;const damage=Math.max(1,p.attack+Math.floor(rand(-2,3)));target.hp-=damage;target.hit=.16;log(`Você atingiu ${target.name} causando ${damage} de dano.`);if(target.hp<=0)killMonster(target)}
function killMonster(m){m.alive=false;const p=state.player;p.kills++;const gold=Math.floor(rand(m.gold[0],m.gold[1]+1));p.gold+=gold;addItem(m.drop,1);gainXp(m.xp);log(`${m.name} foi derrotado. +${gold} ouro e ${m.xp} EXP.`);if(m.type==='slime')state.quest.slimes++;if(m.type==='wolf')state.quest.wolves++;state.target=null;updateHud();renderQuests();setTimeout(()=>{const spot=randomGrass();spawnMonster(m.type,spot.x,spot.y)},9000)}
function usePotion(){const p=state.player;if(p.potions<=0){toast('Você não tem poções.');return}if(p.hp===p.maxHp){toast('Sua vida já está cheia.');return}p.potions--;p.hp=Math.min(p.maxHp,p.hp+45);state.inventory['Poção de vida']=p.potions;log('Você usou uma poção e recuperou vida.');updateHud();renderInventory()}
function interact(){if(state.talkCooldown>0)return;state.talkCooldown=.4;const p=state.player,npc={x:MAP/2+2,y:MAP/2-1};if(distance(p,npc)<2.3){if(state.quest.done){toast('Elda: Avel está em dívida com você. Obrigada!');return}if(state.quest.slimes>=5&&state.quest.wolves>=3){state.quest.done=true;p.gold+=100;gainXp(100);addItem('Erva medicinal',3);log('Missão concluída: Ameaça nos campos.');toast('Elda: Você salvou nossos campos! +100 ouro');renderQuests();updateHud()}else{toast('Elda: Derrote 5 gosmas e 3 lobos nos campos.');log('Elda pediu: 5 gosmas e 3 lobos.')}return}
  if(distance(p,{x:MAP/2-2,y:MAP/2+2})<2.2){if((state.inventory['Erva medicinal']||0)>=3){state.inventory['Erva medicinal']-=3;p.hp=p.maxHp;p.mp=p.maxMp;log('O curandeiro preparou um tônico. Vida e mana restauradas.');renderInventory();updateHud()}else toast('Curandeiro: Traga 3 ervas medicinais para um tônico.');return}
  toast('Não há ninguém próximo para conversar.')}
function updateMonsters(dt){
 const p=state.player;
 for(const m of state.monsters){
  if(!m.alive)continue;
  m.attackTimer=Math.max(0,m.attackTimer-dt);m.hit=Math.max(0,m.hit-dt);
  if(m.step){updateTileStep(m,dt)}
  else{
   const d=distance(m,p);
   if(d<1.05&&m.attackTimer<=0){
    m.attackTimer=1.2;m.actionUntil=performance.now()/1000+.22;
    const dmg=Math.max(1,m.attack-p.defense+Math.floor(rand(0,3)));
    p.hp=Math.max(0,p.hp-dmg);log(`${m.name} atingiu você: -${dmg} vida.`);updateHud();if(p.hp<=0)die();
   }else if(d<8){
    const dx=p.x-m.x,dy=p.y-m.y;
    const sx=Math.abs(dx)>Math.abs(dy)?Math.sign(dx):0,sy=sx?0:Math.sign(dy);
    if(sx||sy)beginTileStep(m,sx,sy,1/Math.max(.5,m.speed));
   }else{
    m.roam-=dt;
    if(m.roam<=0){
     m.roam=rand(2,6);
     const dirs=[[0,-1],[1,0],[0,1],[-1,0],[0,0]],v=dirs[Math.floor(Math.random()*dirs.length)];
     if(v[0]||v[1])beginTileStep(m,v[0],v[1],1/Math.max(.5,m.speed*.45));
    }
   }
  }
 }
}function die(){state.player.hp=0;$('#death-screen').classList.remove('hidden');state.keys.clear();state.player.gold=Math.floor(state.player.gold*.8);updateHud()}
function respawn(){const p=state.player;p.x=MAP/2;p.y=MAP/2;p.hp=p.maxHp;p.mp=p.maxMp;$('#death-screen').classList.add('hidden');toast('Você voltou para Avel.');updateHud()}
function updateHud(){const p=state.player;$('#hp-bar').style.width=(p.hp/p.maxHp*100)+'%';$('#mp-bar').style.width=(p.mp/p.maxMp*100)+'%';$('#xp-bar').style.width=(p.xp/xpNeeded()*100)+'%';$('#hp-text').textContent=Math.ceil(p.hp)+'/'+p.maxHp;$('#mp-text').textContent=Math.ceil(p.mp)+'/'+p.maxMp;$('#xp-text').textContent=p.xp+'/'+xpNeeded();$('#level-label').textContent='Nível '+p.level;$('#gold-label').textContent=p.gold+' ouro';$('#gold-stat').textContent=p.gold;$('#kills-stat').textContent=p.kills;$('#attack-stat').textContent=p.attack;$('#defense-stat').textContent=p.defense;$('#potion-count').textContent=p.potions;$('#coords').textContent='X: '+Math.floor(p.x)+' · Y: '+Math.floor(p.y)}
function renderInventory(){const el=$('#inventory-list');el.replaceChildren();for(const [name,count]of Object.entries(state.inventory)){const row=document.createElement('div');row.className='inventory-item';const label=document.createElement('span');label.textContent=name;const qty=document.createElement('b');qty.textContent='×'+count;row.append(label,qty);el.append(row)}}
function renderQuests(){const q=state.quest;$('#quest-list').innerHTML=`<div class="quest"><strong>${q.done?'✓ ':'◇ '}Ameaça nos campos</strong><p>Ajude Elda a proteger Avel. Derrote 5 gosmas e 3 lobos.</p><progress max="5" value="${Math.min(5,q.slimes)}"></progress><p>Gosmas: ${Math.min(5,q.slimes)}/5</p><progress max="3" value="${Math.min(3,q.wolves)}"></progress><p>Lobos: ${Math.min(3,q.wolves)}/3</p>${q.done?'<p>Recompensa recebida: 100 ouro, 100 EXP e 3 ervas.</p>':''}</div><div class="quest"><strong>◇ O pedido do curandeiro</strong><p>Encontre 3 ervas medicinais. (Próxima etapa da beta)</p></div>`}
function drawTile(x,y,sx,sy){const t=state.world[y]?.[x]||'water';drawPixelTile(ctx,t,sx,sy);if(state.trees.has(`${x},${y}`))drawPixelTile(ctx,'tree',sx-8,sy-16)}
function drawActor(x,y,type,dir,label,action="idle",time=0){
  const sx=(x-state.camera.x)*TILE+W/2,sy=(y-state.camera.y)*TILE+H/2;
  ctx.fillStyle="rgba(0,0,0,.28)";ctx.beginPath();ctx.ellipse(sx,sy+8,11,5,0,0,Math.PI*2);ctx.fill();
  drawSprite(ctx,type,sx,sy,dir,action,time,1);
  if(label){ctx.font="10px Manrope";ctx.textAlign="center";ctx.fillStyle="#fff1c9";ctx.fillText(label,sx,sy-37)}
  return {sx,sy};
}
function render(){ctx.clearRect(0,0,W,H);const p=state.player;state.camera.x=p.x;state.camera.y=p.y;const left=Math.floor(p.x-W/TILE/2)-1,top=Math.floor(p.y-H/TILE/2)-1;for(let y=top;y<top+H/TILE+3;y++)for(let x=left;x<left+W/TILE+3;x++)drawTile(x,y,(x-p.x)*TILE+W/2,(y-p.y)*TILE+H/2);
  // Casas simples da vila.
  drawHouse(MAP/2-5,MAP/2-5,'#94734e');drawHouse(MAP/2+3,MAP/2-5,'#76634e');
  drawActor(MAP/2+2,MAP/2-1,'npc','down','Elda','idle',performance.now()/1000);drawActor(MAP/2-2,MAP/2+2,'healer','down','Curandeiro','idle',performance.now()/1000);
  for(const m of state.monsters){if(!m.alive)continue;const toward=distance(m,state.player)<8?{x:state.player.x-m.x,y:state.player.y-m.y}:{x:m.dx||0,y:m.dy||0},mdx=toward.x,mdy=toward.y,mdir=Math.abs(mdx)>Math.abs(mdy)?(mdx<0?'left':'right'):(mdy<0?'up':'down');const ma=performance.now()/1000<m.actionUntil?'attack':m.moving?'walk':'idle';const a=drawActor(m.x,m.y,m.type,mdir,m.name,ma,performance.now()/1000);if(m.hit>0){ctx.fillStyle='rgba(255,255,255,.22)';ctx.fillRect(a.sx-12,a.sy-31,24,30)}if(state.target===m){ctx.strokeStyle='#f3d47d';ctx.lineWidth=2;ctx.strokeRect(a.sx-12,a.sy-18,24,32)}ctx.fillStyle='#261e1c';ctx.fillRect(a.sx-12,a.sy-23,24,3);ctx.fillStyle='#d96e61';ctx.fillRect(a.sx-12,a.sy-23,24*clamp(m.hp/m.maxHp,0,1),3)}
  const now=performance.now()/1000,pd=['up','right','down','left'][p.dir]||'down',pa=now<p.actionUntil?'attack':p.moving?'walk':'idle';drawActor(p.x,p.y,'player',pd,'Você',pa,p.animTime);if(pa==='attack')drawEffect(ctx,W/2+Math.cos(p.dir*Math.PI/2)*25,H/2+Math.sin(p.dir*Math.PI/2)*25,'attack',(p.actionUntil-now)/.28);drawMinimap();}
function drawHouse(x,y,roof){const sx=(x-state.player.x)*TILE+W/2,sy=(y-state.player.y)*TILE+H/2;drawPixelHouse(ctx,sx,sy,roof)}
function drawMinimap(){const size=105,scale=size/19,x=W-size-12,y=12;ctx.fillStyle='#17221ee8';ctx.fillRect(x-4,y-4,size+8,size+8);for(let my=-9;my<10;my++)for(let mx=-9;mx<10;mx++){const t=state.world[Math.floor(state.player.y)+my]?.[Math.floor(state.player.x)+mx];ctx.fillStyle=t==='water'?'#3b7880':state.trees.has(`${Math.floor(state.player.x)+mx},${Math.floor(state.player.y)+my}`)?'#315d3e':t==='stone'?'#99917b':'#668e58';ctx.fillRect(x+(mx+9)*scale/19,y+(my+9)*scale/19,scale/19+1,scale/19+1)}ctx.fillStyle='#f2d17d';ctx.fillRect(x+size/2-2,y+size/2-2,5,5)}
function frame(time){const dt=Math.min((time-state.lastTime)/1000||0,.05);state.lastTime=time;const p=state.player;if(p.hp>0){updateTileStep(p,dt);let dx=0,dy=0;if(!p.step){if(state.keys.has('w')||state.keys.has('arrowup'))dy--;else if(state.keys.has('s')||state.keys.has('arrowdown'))dy++;else if(state.keys.has('a')||state.keys.has('arrowleft'))dx--;else if(state.keys.has('d')||state.keys.has('arrowright'))dx++;if(dx||dy)movePlayer(dx,dy)}p.animTime+=dt;updateMonsters(dt);state.attackCooldown=Math.max(0,state.attackCooldown-dt);state.talkCooldown=Math.max(0,state.talkCooldown-dt);p.mp=Math.min(p.maxMp,p.mp+dt*.35);updateHud()}render();requestAnimationFrame(frame)}
function save(){const data={player:state.player,inventory:state.inventory,quest:state.quest};localStorage.setItem('rpg-beta-save',JSON.stringify(data));toast('Progresso salvo neste navegador.');log('Jogo salvo.')}
function load(){try{const raw=localStorage.getItem('rpg-beta-save');if(!raw)return;const d=JSON.parse(raw);if(d.player&&Number.isFinite(d.player.level)&&d.inventory){Object.assign(state.player,d.player);Object.assign(state.inventory,d.inventory);if(d.quest)Object.assign(state.quest,d.quest);state.player.hp=clamp(state.player.hp,0,state.player.maxHp);state.player.mp=clamp(state.player.mp,0,state.player.maxMp);log('Progresso anterior carregado.')}}catch{localStorage.removeItem('rpg-beta-save');log('Save inválido removido.')}} 
document.addEventListener('keydown',e=>{const key=e.key.toLowerCase();if([' ','arrowup','arrowdown','arrowleft','arrowright'].includes(key))e.preventDefault();if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'].includes(key))state.keys.add(key);if(key===' '&&!e.repeat)attack();if(key==='e'&&!e.repeat)interact();if(key==='1'&&!e.repeat)usePotion()});
document.addEventListener('keyup',e=>state.keys.delete(e.key.toLowerCase()));window.addEventListener('blur',()=>state.keys.clear());
canvas.addEventListener('click',e=>{const r=canvas.getBoundingClientRect(),x=(e.clientX-r.left)*W/r.width,y=(e.clientY-r.top)*H/r.height;let best=null,bestD=25;for(const m of state.monsters){if(!m.alive)continue;const sx=(m.x-state.player.x)*TILE+W/2,sy=(m.y-state.player.y)*TILE+H/2,d=Math.hypot(sx-x,sy-y);if(d<bestD){best=m;bestD=d}}if(best){state.target=best;toast(best.name+' · '+best.hp+'/'+best.maxHp+' PV')}});
$('#save-button').addEventListener('click',save);$('#respawn-button').addEventListener('click',respawn);
document.querySelectorAll('.tab').forEach(tab=>tab.addEventListener('click',()=>{document.querySelectorAll('.tab').forEach(t=>t.classList.toggle('active',t===tab));document.querySelectorAll('.tab-content').forEach(c=>c.classList.add('hidden'));$('#tab-'+tab.dataset.tab).classList.remove('hidden')}));
document.querySelectorAll('canvas[data-sprite]').forEach(el=>drawIcon(el.getContext('2d'),el.dataset.sprite));generateWorld();populate();load();renderInventory();renderQuests();updateHud();log('Bem-vindo a Avel. Converse com Elda para receber sua primeira missão.');log('Explore os campos e tome cuidado com os lobos.');requestAnimationFrame(frame);
