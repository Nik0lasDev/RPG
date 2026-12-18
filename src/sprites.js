const W=32,H=40,dirs=["down","left","up","right"],actions={idle:4,walk:6,attack:4};
const P={
 player:{skin:"#e8b98d",shade:"#b8795c",hair:"#38251f",hair2:"#69452f",cloth:"#326a91",light:"#5794b4",dark:"#23445f",trim:"#e0b85e",boots:"#49352b",metal:"#b9c4bd"},
 npc:{skin:"#e9bd94",shade:"#bd8465",hair:"#573728",hair2:"#825438",cloth:"#9a7445",light:"#c49a5c",dark:"#64492f",trim:"#e6d39a",boots:"#51402e",metal:"#a5a58c"},
 healer:{skin:"#dcae86",shade:"#a8755c",hair:"#c2c3a9",hair2:"#e2ddc1",cloth:"#477f78",light:"#78aaa0",dark:"#315a58",trim:"#e6dfbd",boots:"#3c4842",metal:"#b9c7bd"},
 slime:{body:"#80c85e",light:"#b5ed83",dark:"#3d8047",shade:"#28553b",eye:"#273b30"},
 wolf:{body:"#929f9a",light:"#d5ddd0",dark:"#596b68",shade:"#394947",eye:"#d8bd75"},
 boar:{body:"#b8784f",light:"#dfa274",dark:"#754833",shade:"#4d342a",eye:"#322720"}
};
const C={grass:["#426b3d","#568447","#709d54","#315633","#a3b76b"],flower:["#426b3d","#568447","#d9b75f","#d98682","#eee0a4"],water:["#245565","#2f7180","#438b91","#194451","#8bc1b5"],stone:["#66685e","#858579","#a7a28c","#484d49","#c4b99d"],tree:["#294b37","#356b43","#4b8750","#1c382e","#78965a"]};
const sheets=new Map(),tiles=new Map();
function rect(c,x,y,w,h,col){c.fillStyle=col;c.fillRect(x,y,w,h)}
function make(w=32,h=40){const a=document.createElement("canvas");a.width=w;a.height=h;return[a,a.getContext("2d")]}
function person(c,p,dir,n,act){
 const bob=act==="walk"?(n%3===1?1:0):act==="idle"&&n===1?-1:0,step=act==="walk"?[0,1,2,1,0,-1][n%6]:0;
 c.save();if(dir==="left"){c.translate(32,0);c.scale(-1,1)}
 rect(c,7,35,19,3,"#18221d");rect(c,10-step,29+bob,5,7,p.boots);rect(c,19+step,29+bob,5,7,p.boots);
 rect(c,9,18+bob,15,12,p.dark);rect(c,10,17+bob,13,12,p.cloth);rect(c,11,18+bob,3,8,p.light);rect(c,10,25+bob,14,2,p.trim);rect(c,14,24+bob,4,4,"#755039");
 rect(c,6,19+bob,4,8,p.dark);rect(c,7,22+bob,3,5,p.skin);rect(c,23,18+bob,4,9,p.cloth);rect(c,24,24+bob,3,4,p.skin);
 rect(c,10,5+bob,13,13,"#292923");rect(c,11,6+bob,11,11,p.skin);rect(c,11,5+bob,11,4,p.hair);rect(c,10,7+bob,3,6,p.hair);rect(c,20,7+bob,3,5,p.hair2);rect(c,12,4+bob,7,2,p.hair2);
 if(dir==="up"){rect(c,10,7+bob,13,8,p.hair);rect(c,12,13+bob,9,3,p.hair2)}else{rect(c,13,12+bob,2,2,"#302720");rect(c,19,12+bob,2,2,"#302720");rect(c,12,15+bob,8,1,p.shade)}
 rect(c,9,23+bob,3,3,p.trim);rect(c,22,18+bob,3,3,p.trim);
 rect(c,24,20+bob,4,6,p.skin);c.save();c.translate(26,22+bob);const swing=act==="attack"?[-1.05,-.25,.65,1.2][n%4]:.28;c.rotate(swing);rect(c,-2,-21,4,15,"#aebfbd");rect(c,-1,-20,1,12,"#edf3df");rect(c,-2,-23,4,3,"#dce7df");rect(c,-7,-7,14,3,"#d9b45e");rect(c,-5,-6,10,1,"#f4df91");rect(c,-2,-4,4,8,"#795039");rect(c,-2,-3,1,6,"#b88651");rect(c,-3,4,6,3,"#d9b45e");c.restore();
 c.restore();
}
function beast(c,t,n,act,dir){
 const p=P[t],bob=act==="walk"?(n%2):act==="idle"&&n===1?-1:0,step=act==="walk"?[0,1,2,1,0,-1][n%6]:0;
 if(t==="slime"){const squash=act==="attack"?-3:act==="walk"?(n%2?2:-1):0;rect(c,5,33,23,3,"#17211b");rect(c,5,23+bob,22,9+squash,p.shade);rect(c,7,19+bob,18,11+squash,p.dark);rect(c,10,15+bob,12,8,p.body);rect(c,12,13+bob,8,4,p.body);rect(c,9,20+bob,5,4,p.light);rect(c,11,18+bob,4,2,"#d9f3a4");rect(c,12,24+bob,3,3,p.eye);rect(c,21,24+bob,3,3,p.eye);rect(c,15,29+bob,7,1,p.shade)}
 else if(t==="wolf"){rect(c,5,33,24,3,"#17211b");rect(c,8-step,26+bob,5,7,p.shade);rect(c,21+step,26+bob,5,7,p.shade);rect(c,7,19+bob,20,12,p.dark);rect(c,9,17+bob,16,12,p.body);rect(c,11,14+bob,12,8,p.light);rect(c,9,11+bob,5,8,p.dark);rect(c,20,11+bob,5,8,p.dark);rect(c,10,8+bob,4,7,p.body);rect(c,21,8+bob,4,7,p.body);if(dir!=="up"){rect(c,12,20+bob,3,2,p.eye);rect(c,21,20+bob,3,2,p.eye);rect(c,16,24+bob,4,2,p.shade)}else rect(c,12,10+bob,9,5,p.dark)}
 else{rect(c,5,33,24,3,"#17211b");rect(c,8-step,26+bob,6,7,p.shade);rect(c,20+step,26+bob,6,7,p.shade);rect(c,6,19+bob,23,12,p.dark);rect(c,8,17+bob,19,12,p.body);rect(c,10,14+bob,14,9,p.light);rect(c,21,19+bob,10,7,p.body);rect(c,28,21+bob,3,4,"#e9c8a1");rect(c,23,25+bob,4,3,"#f0e1c4");rect(c,8,13+bob,5,5,p.dark);rect(c,10,12+bob,3,4,p.body);if(dir!=="up"){rect(c,13,21+bob,2,2,p.eye);rect(c,22,21+bob,2,2,p.eye)}}
}
function buildFrame(t,d,a,n){const[img,c]=make();if(P[t].skin)person(c,P[t],d,n,a);else beast(c,t,n,a,d);return img}
for(const t of Object.keys(P))for(const d of dirs)for(const a of Object.keys(actions))sheets.set(t+":"+d+":"+a,Array.from({length:actions[a]},(_,i)=>buildFrame(t,d,a,i)));
function tile(t){const[img,c]=make(32,32),p=C[t]||C.grass;rect(c,0,0,32,32,p[0]);
 if(t==="grass"||t==="flower"){for(let y=3;y<32;y+=7)for(let x=2+(y%3)*3;x<32;x+=9){rect(c,x,y,2,2,p[1]);rect(c,x+2,y+2,2,1,p[3])}rect(c,5,6,2,2,p[2]);if(t==="flower"){rect(c,14,13,3,5,p[2]);rect(c,11,15,3,3,p[3]);rect(c,17,15,3,3,p[3]);rect(c,14,11,3,3,p[4]);rect(c,15,18,2,7,p[3])}}
 if(t==="water"){for(let y=4;y<32;y+=8){rect(c,(y*3)%19+2,y,9,2,p[2]);rect(c,(y*5)%20+8,y+3,5,1,p[4])}}
 if(t==="stone"){rect(c,3,5,12,8,p[1]);rect(c,5,7,8,2,p[2]);rect(c,18,17,11,10,p[1]);rect(c,20,18,7,2,p[2]);rect(c,14,14,3,3,p[3])}
 if(t==="tree"){rect(c,13,18,7,14,"#735238");rect(c,14,19,3,11,"#a17a4c");rect(c,4,5,24,19,p[1]);rect(c,7,2,18,20,p[2]);rect(c,10,7,12,12,p[1]);rect(c,5,12,8,8,p[2]);rect(c,20,11,7,9,p[3]);rect(c,12,4,6,4,p[4])}return img}
for(const t of Object.keys(C))tiles.set(t,tile(t));
export function drawSprite(ctx,type,x,y,dir="down",action="idle",time=0,scale=1){const f=sheets.get(type+":"+dir+":"+action)||sheets.get("slime:down:idle"),speed=action==="attack"?12:action==="walk"?8:.9;ctx.imageSmoothingEnabled=false;ctx.drawImage(f[Math.floor(time*speed)%f.length],Math.round(x-16*scale),Math.round(y-33*scale),32*scale,40*scale)}
export function drawTile(ctx,type,x,y){ctx.imageSmoothingEnabled=false;ctx.drawImage(tiles.get(type)||tiles.get("grass"),Math.round(x),Math.round(y))}
export function drawHouse(ctx,x,y,roof="#94734e"){const[img,c]=make(136,104);rect(c,5,91,126,8,"#17201c");rect(c,17,35,102,58,"#4d392b");rect(c,20,38,96,52,"#c5ae83");rect(c,23,41,90,45,"#d6c49b");rect(c,22,38,8,52,"#78563a");rect(c,108,38,8,52,"#78563a");rect(c,8,32,120,12,"#382c27");rect(c,18,20,100,15,roof);rect(c,31,12,74,12,roof);rect(c,45,5,46,10,roof);for(let r=0;r<3;r++)for(let col=0;col<8;col++)rect(c,20+col*12+(r%2)*5,22+r*5,7,2,r%2?"#d29b60":"#61483a");rect(c,65,59,20,34,"#493329");rect(c,69,63,12,30,"#7a5135");rect(c,77,77,2,2,"#e6c779");rect(c,31,52,19,17,"#584738");rect(c,34,55,13,11,"#79a8a0");rect(c,92,52,19,17,"#584738");rect(c,95,55,13,11,"#79a8a0");ctx.imageSmoothingEnabled=false;ctx.drawImage(img,Math.round(x),Math.round(y))}
export function drawEffect(ctx,x,y,type,time){const f=time%1;ctx.save();ctx.globalAlpha=1-f;if(type==="attack"){ctx.strokeStyle="#f2dc9b";ctx.lineWidth=3;ctx.beginPath();ctx.arc(x,y,10+f*20,-.9+f*2,1.2+f*2);ctx.stroke()}else{ctx.fillStyle="#9fe5ce";for(let i=0;i<5;i++){const a=i*Math.PI*2/5;ctx.fillRect(x+Math.cos(a)*(5+f*15),y+Math.sin(a)*(5+f*15),3,3)}}ctx.restore()}

export function drawIcon(ctx,type){
 const palette={sword:["#d6e0dc","#82948e","#e1bf68"],potion:["#c95e65","#f0a2a0","#d7e4dc"],magic:["#77c8d2","#b4f0e7","#e5d68a"],portrait:["#326a91","#e8b98d","#38251f"]}[type]||["#aab5a9","#d7bd7b","#536b58"];
 ctx.imageSmoothingEnabled=false;ctx.clearRect(0,0,32,32);
 const r=(x,y,w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(x,y,w,h)};
 if(type==="sword"){r(14,2,4,17,palette[0]);r(15,3,1,13,"#f4f1dc");r(13,1,6,3,"#e7eee5");r(8,17,16,3,palette[2]);r(10,18,12,1,"#f4df91");r(14,20,4,8,"#795239");r(15,21,1,6,"#b88651");r(12,27,8,3,palette[2]);r(14,29,4,2,"#f4df91")}
 else if(type==="potion"){r(12,3,8,5,"#d9c6a0");r(13,8,6,4,palette[0]);r(9,12,14,15,"#6b3940");r(11,14,10,11,palette[0]);r(12,15,3,5,palette[1]);r(14,2,4,2,palette[2])}
 else if(type==="magic"){r(14,3,4,26,palette[0]);r(8,12,16,8,palette[1]);r(11,8,10,15,palette[0]);r(14,13,4,6,palette[2]);r(4,4,3,3,palette[2]);r(25,24,3,3,palette[2])}
 else{r(7,5,18,22,"#292923");r(9,7,14,18,palette[1]);r(8,5,16,7,palette[2]);r(11,17,3,3,"#302720");r(19,17,3,3,"#302720");r(9,26,14,5,palette[0])}
}
