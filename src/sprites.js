const SIZE = 32;
const HEIGHT = 40;
const palettes = {
  player: {skin:"#e7bd91",hair:"#49352b",cloth:"#356d91",trim:"#d7b56c",boots:"#49372c",shadow:"#243c4c"},
  npc: {skin:"#e7bd91",hair:"#65452f",cloth:"#8d7047",trim:"#d6c28b",boots:"#4c3b2d",shadow:"#57472f"},
  healer: {skin:"#d9ad86",hair:"#b7b9a5",cloth:"#668f82",trim:"#d8d6b7",boots:"#43534b",shadow:"#3f6e67"},
  slime: {body:"#8bc46f",dark:"#477a45",light:"#c3e78a"},
  wolf: {body:"#9da9a4",dark:"#596864",light:"#d7ded2"},
  boar: {body:"#b77b53",dark:"#704632",light:"#dfa477"}
};
const sheets = new Map();
const directions = ["down","left","up","right"];
const actions = {idle:2,walk:4,attack:3};
function rect(c,x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h)}
function human(c,p,dir,frame,action){
  const bob=action==="walk"?(frame%2?1:0):0, leg=action==="walk"?(frame%2?2:0):0;
  const facing=dir==="up",side=dir==="left"||dir==="right",flip=dir==="left";
  c.save();if(flip){c.translate(SIZE,0);c.scale(-1,1)}
  const skin=p.skin, outline="#292a27";
  // Sombra, botas e pernas em blocos de pixel.
  rect(c,8,34,17,3,"#17201c66");
  rect(c,10-leg,29+bob,5,7,p.boots);rect(c,19+leg,29+bob,5,7,p.boots);
  rect(c,10-leg,27+bob,5,3,p.shadow);rect(c,19+leg,27+bob,5,3,p.shadow);
  // Tronco, ombreiras e cinto.
  rect(c,8,16+bob,17,13,p.shadow);rect(c,9,16+bob,15,12,p.cloth);
  rect(c,9,23+bob,15,3,p.trim);rect(c,14,23+bob,5,3,"#765333");
  rect(c,6,18+bob,4,9,p.cloth);rect(c,23,18+bob,4,9,p.cloth);
  rect(c,7,25+bob,4,3,skin);rect(c,23,25+bob,4,3,skin);
  // Cabeça e cabelo variam com a direção.
  rect(c,10,5+bob,13,12,outline);rect(c,11,6+bob,11,10,skin);
  if(facing){rect(c,10,5+bob,14,5,p.hair);rect(c,11,9+bob,12,2,p.hair)}
  else {rect(c,10,5+bob,13,4,p.hair);rect(c,11,4+bob,11,3,p.hair)}
  if(!facing){rect(c,13,11+bob,2,2,action==="idle"&&frame===1?"#e7bd91":"#302b27");rect(c,19,11+bob,2,2,action==="idle"&&frame===1?"#e7bd91":"#302b27")}
  if(side){rect(c,20,10+bob,2,2,"#302b27")}
  // Arma e braço: postura muda no golpe.
  if(action==="attack"){
    rect(c,24,15+bob,4,5,skin);rect(c,25,7+bob,3,13,"#aab4b5");rect(c,24,5+bob,5,4,"#e3d7ad");
    rect(c,23,17+bob,4,3,p.trim);
  }else{
    rect(c,24,19+bob,4,7,skin);rect(c,24,25+bob,4,3,p.trim);
    if(!facing){rect(c,4,19+bob,4,7,skin)}
  }
  c.restore();
}
function creature(c,type,frame,action){
  const p=palettes[type],bob=action==="walk"?(frame%2?1:0):0,step=action==="walk"?(frame%2?2:0):0;
  if(type==="slime"){
    const squash=action==="attack"?-2:action==="walk"?(frame%2?1:-1):action==="idle"&&frame===1?-1:0;
    rect(c,7,31,19,3,"#17201c66");
    rect(c,6,21+bob,21,10+squash,p.dark);rect(c,8,17+bob,17,13+squash,p.body);
    rect(c,11,14+bob,11,5,p.body);rect(c,12,17+bob,5,3,p.light);
    rect(c,12,22+bob,3,3,"#25322a");rect(c,21,22+bob,3,3,"#25322a");
    rect(c,13,27+bob,9,2,p.dark);
  }else{
    const isBoar=type==="boar";
    rect(c,6,32,22,3,"#17201c66");
    rect(c,8-step,25+bob,5,8,p.dark);rect(c,21+step,25+bob,5,8,p.dark);
    rect(c,6,17+bob,22,13,p.dark);rect(c,8,16+bob,18,12,p.body);
    rect(c,9,13+bob,14,8,p.body);rect(c,10,14+bob,10,3,p.light);
    if(isBoar){rect(c,20,19+bob,10,7,p.body);rect(c,27,21+bob,4,4,"#e6c5a1");rect(c,23,24+bob,3,4,"#eee0bb");rect(c,12,20+bob,3,2,"#332923")}
    else{rect(c,7,13+bob,5,8,p.dark);rect(c,8,9+bob,4,7,p.body);rect(c,21,13+bob,5,8,p.dark);rect(c,21,9+bob,4,7,p.body);rect(c,12,19+bob,3,2,"#272b29");rect(c,21,19+bob,3,2,"#272b29");rect(c,16,23+bob,3,2,"#3b3430")}
  }
}
function makeFrame(type,dir,action,frame){
  const canvas=document.createElement("canvas");canvas.width=SIZE;canvas.height=HEIGHT;
  const c=canvas.getContext("2d");c.imageSmoothingEnabled=false;
  if(type==="player"||type==="npc"||type==="healer")human(c,palettes[type],dir,frame,action);
  else creature(c,type,frame,action);
  return canvas;
}
for(const type of Object.keys(palettes)){
  const sheet={};
  for(const dir of directions)for(const action of Object.keys(actions)){
    sheet[dir+":"+action]=Array.from({length:actions[action]},(_,frame)=>makeFrame(type,dir,action,frame));
  }
  sheets.set(type,sheet);
}
export function drawSprite(ctx,type,x,y,dir="down",action="idle",time=0,scale=1){
  const sheet=sheets.get(type)||sheets.get("slime");
  const frames=sheet[dir+":"+action]||sheet["down:idle"];
  const speed=action==="attack"?11:action==="walk"?8:2.2;
  const index=action==="idle"?Math.floor(time*speed)%frames.length:Math.floor(time*speed)%frames.length;
  const sprite=frames[index];
  ctx.imageSmoothingEnabled=false;
  ctx.drawImage(sprite,Math.round(x-SIZE*scale/2),Math.round(y-HEIGHT*scale+7*scale),SIZE*scale,HEIGHT*scale);
}
