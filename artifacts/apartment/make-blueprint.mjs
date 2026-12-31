// The blueprint behind the Map button (landing/rooms/house-map.ts): the plan the rooms were built from, drawn without
// lettering (the page sets the names, so they can be clicked). Feet: x north, y east; 20 units a foot, plan at 140,330.
//   node artifacts/apartment/make-blueprint.mjs
import { writeFileSync } from 'node:fs';

const F=20,X=x=>140+x*F,Y=y=>330+y*F,W='#f2f7ff';let o='';
const add=s=>o+=s;
const line=(a,b,c,d,w=1.5,e='')=>add(`<line x1="${X(a)}" y1="${Y(b)}" x2="${X(c)}" y2="${Y(d)}" stroke="${W}" stroke-width="${w}" ${e}/>`);
const box=(a,b,c,d,r=2,e='')=>add(`<rect x="${X(a)}" y="${Y(b)}" width="${(c-a)*F}" height="${(d-b)*F}" rx="${r}" fill="#1d4f9f" stroke="${W}" stroke-width="1.4" ${e}/>`);
const cir=(a,b,r,e='')=>add(`<circle cx="${X(a)}" cy="${Y(b)}" r="${r*F}" fill="#1d4f9f" stroke="${W}" stroke-width="1.4" ${e}/>`);
const txt=()=>{};
const room=()=>{};
// door: hinge, closed end, open end
const door=(hx,hy,cx,cy,ox,oy)=>{const r=Math.hypot(cx-hx,cy-hy)*F,s=((cx-hx)*(oy-hy)-(cy-hy)*(ox-hx))>0?1:0;line(hx,hy,ox,oy,2.5);add(`<path d="M${X(cx)} ${Y(cy)}A${r} ${r} 0 0 ${s} ${X(ox)} ${Y(oy)}" fill="none" stroke="${W}" stroke-dasharray="4 4"/>`)};
const win=(a,b,c,d,posts=[])=>{const v=a===c,q=.2;if(v){line(a-q,b,a-q,d);line(a+q,b,a+q,d);line(a,b,a,d,1)}else{line(a,b-q,c,b-q);line(a,b+q,c,b+q);line(a,b,c,b,1)}posts.forEach(p=>v?line(a-q,p,a+q,p,6):line(p,b-q,p,b+q,6))};
// paper grid
for(let i=0;i<=60;i++)add(`<path d="M${i*20} 0V1070M0 ${i*20-10}H1200" stroke="#fff" stroke-opacity="${i%5?.045:.1}"/>`);
// ocean and coast
const shore='M1200 150C1000 128 820 150 620 172C450 192 330 190 230 158C130 124 90 70 40 0';
add(`<path d="${shore}H1200Z" fill="#2f6fc4" fill-opacity=".6"/><path d="${shore}" fill="none" stroke="${W}" stroke-width="2.5"/>`);
add(`<g fill="none" stroke="${W}"><path d="M1200 138C1000 116 820 138 620 160C455 179 340 176 245 146C155 116 112 66 66 0" stroke-opacity=".7"/><path d="M1200 120C1000 98 820 120 620 141C470 158 360 154 275 128C195 102 145 56 104 0" stroke-opacity=".4"/><path d="M1200 172C1000 150 820 172 620 194C440 214 320 214 215 180C110 144 60 90 0 20" stroke-dasharray="3 6"/></g>`);
add(`<g font-size="23" fill="${W}"></g>`);
[[22,125],[44,150],[16,160],[70,172]].forEach(([x,y])=>add(`<rect x="${x}" y="${y}" width="13" height="10" fill="none" stroke="${W}"/>`));
const palm=(x,y,r)=>{let d='';for(let i=0;i<9;i++){const t=i*.698,c=Math.cos(t),s=Math.sin(t),k=t+.35;d+=`M${X(x)} ${Y(y)}Q${X(x)+c*r*.6} ${Y(y)+s*r*.6} ${X(x)+Math.cos(k)*r} ${Y(y)+Math.sin(k)*r}`}add(`<path d="${d}" fill="none" stroke="${W}" stroke-width="2"/><circle cx="${X(x)}" cy="${Y(y)}" r="3" fill="${W}"/>`)};
palm(8.8,-4.6,17);palm(10.5,-5.2,17);palm(12,-5.6,17);
// floor, office highlighted
add(`<path d="M${X(0)} ${Y(0)}H${X(46)}V${Y(24)}H${X(31)}V${Y(32)}H${X(0)}Z" fill="#123a7c"/>`);
// loggia boards
for(let y=.8;y<5;y+=.8)line(13,y,31,y,.6,'stroke-opacity=".5"');
// exterior walls
[[0,0,.7,0],[12.7,0,13,0],[13,0,13,5],[31,0,31,5],[31,0,33,0],[44,0,46,0],[0,0,0,15.5],[0,21,0,25],[0,26.5,0,32],[46,0,46,18],[46,20,46,24],[31,24,46,24],[31,24,31,32],[17,32,31,32],[0,32,14,32],[13,5,13.6,5],[30.4,5,31,5]].forEach(a=>line(...a,10,'stroke-linecap="square"'));
// inner walls
[[0,13,13,13],[13,5,13,8.5],[13,11.5,13,15],[13,18,13,24.5],[13,27,13,29],[13,31,13,32],[0,23,13,23],[0,28,13,28],[31,5,31,9.5],[31,12.5,31,24],[31,15,31.7,15],[33.9,15,43.2,15],[45.7,15,46,15],[38,15,38,24],[18,22.5,18,32]].forEach(a=>line(...a,6));
win(.7,0,12.7,0,[.7,4.7,8.7,12.7]);win(33,0,44,0,[36.7,40.3]);win(0,15.5,0,21,[18.2]);win(0,25,0,26.5);win(46,18,46,20);win(13.6,5,30.4,5,[17.8,22,26.2]);
line(13.2,.15,30.8,.15,2);line(13.2,-.1,30.8,-.1,2);
door(13,11.5,13,8.5,10,11.5);door(13,18,13,15,10,18);door(13,27,13,24.5,10.5,27);door(13,31,13,29,11,31);door(31,12.5,31,9.5,34,12.5);door(31.7,15,33.9,15,31.7,17.2);door(45.7,15,43.2,15,45.7,17.5);door(14,32,17,32,14,29);
// office
add(`<path d="M${X(.8)} ${Y(.55)}q6 9 12 0t12 0t12 0t12 0" fill="none" stroke="${W}" stroke-width="2"/>`);
box(2.3,1,9.7,3.9,3);box(4.9,1.45,7.1,1.75);box(5.1,2.5,6.9,3.05);box(3.2,1.4,4.6,2);cir(2.75,2,.3);box(3.4,2.3,4.1,2.5);box(3.3,2.9,4.1,3.6,0,`transform="rotate(-12 ${X(3.7)} ${Y(3.2)})"`);box(7.4,1.7,8.5,2.4);cir(9.1,2,.23);box(7.4,2.9,7.75,3.6);box(8.1,2.8,9.1,3.6);
cir(6,5.2,.95);add(`<path d="M${X(5)} ${Y(5.5)}A22 22 0 0 0 ${X(7)} ${Y(5.5)}" fill="none" stroke="${W}" stroke-width="4"/>`);
box(1,11.6,8.6,12.7);for(let x=1.4;x<8.5;x+=.4)line(x,11.6,x,12.7,1);
box(.7,8.6,2.9,10.8,8);box(.7,8.6,1.2,10.8,4);
room(6.3,8.3,'Office',"13' × 13'");
// loggia + living
cir(27.5,2.6,.8);box(25,1.7,26.3,3.4,6);box(28.7,1.7,30,3.4,6);room(19.5,2.6,'Loggia',"18' × 5'");
box(17,9.6,27,15,2,'stroke-dasharray="5 4"');box(18,14.2,26,17,8);box(18,16.3,26,17,5);line(20.7,14.2,20.7,16.3);line(23.3,14.2,23.3,16.3);box(20,12,24,13.6,6);
box(26.6,6.3,29,8.6,8);cir(28.8,16,1.15);cir(28.8,14.3,.45);cir(28.8,17.7,.45);
room(21.5,8,'Living room',"18' × 14'");
// kitchen
box(18.4,29.7,30.7,31.7);box(28.7,25,30.7,29.7);box(20.3,21.6,27.7,24.2,3);[21.4,23.1,24.8,26.5].forEach(x=>cir(x,20.8,.5));
box(25.7,30.2,27.5,31.3,6);cir(26.6,31.45,.12);box(22.1,29.6,24.3,31.6);[22.7,23.7].forEach(x=>[30.2,31.1].forEach(y=>cir(x,y,.3)));box(18.4,29,21,31.7);
txt(24,23.2,'Island',15);txt(19.7,30.7,'Fridge',14);room(23.7,26.6,'Kitchen',"13' × 13'");
// hall
box(17,24,17.7,28);room(15.4,21.2,'Entry');txt(15.5,33.4,'Front door',16);
// bedroom
box(35.5,8,41.5,14.7,5);box(35.9,12.7,38.3,14.3,6);box(38.7,12.7,41.1,14.3,6);line(35.5,11.9,41.5,11.9);box(34.1,13.2,35.2,14.6);box(41.8,13.2,42.9,14.6);box(44.3,4,45.7,10);room(38.5,4.2,'Bedroom',"15' × 15'");
line(31.6,22.3,37.6,22.3);for(let x=32;x<37.6;x+=.5)line(x,22.5,x+.15,23.6,2);room(34.8,19.6,'Closet');
box(38.4,15.5,40,19.3);cir(39.2,16.5,.5);cir(39.2,18.3,.5);box(42,20.2,45.6,23.6);line(42,20.2,45.6,23.6,.8);line(45.6,20.2,42,23.6,.8);box(39,22.8,40.6,23.6);cir(39.8,22,.65);room(42.3,18.6,'Bath');
// music room
box(.3,15.75,2.4,20.65);for(let y=16.1;y<20.5;y+=.3)line(1.6,y,2.4,y,.8);box(3.1,17.1,4.2,19.3,4);
box(3,13.3,10.2,16,6);line(3,13.95,10.2,13.95,.8);for(let x=5.4;x<10;x+=2.4)line(x,13.95,x,16,.8);box(2.5,21.35,10.9,22.7);for(let x=4.18;x<10.8;x+=1.68)line(x,21.35,x,22.7,.8);cir(6.62,22,.45);
room(7.3,18.6,'Music room',"13' × 10'");
// bath, laundry
box(.5,23.5,3.2,27.6,4);box(.8,23.8,2.9,27.3,14);box(4.4,23.3,5.9,24);cir(5.15,24.7,.6);box(7,23.3,10.4,24.7);cir(8.7,24,.45);room(6.8,27,'Guest bath');
box(.5,28.5,2.9,30.9);cir(1.7,29.7,.85);box(3.1,28.5,5.5,30.9);cir(4.3,29.7,.85);room(8.2,30.4,'Laundry');
// shared stair
for(let i=0;i<9;i++)line(35+i,25.2,35+i,29,1);line(35,25.2,43,25.2);line(35,29,43,29);txt(39,30.4,'Shared stairs',16);

// north arrow (north is right)
add(`<g transform="translate(1040 245)" stroke="${W}" fill="none" stroke-width="2"><circle r="27"/><path d="M-38 0H42M42 0l-14-7v14z" fill="${W}"/></g>`);


writeFileSync(new URL('../../code/public/rooms/blueprint.svg', import.meta.url),
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 120 1200 890"><rect y="120" width="1200" height="890" fill="#17458f"/>' + o.replace(/(\d+\.\d{2})\d+/g, '$1') + '</svg>');
