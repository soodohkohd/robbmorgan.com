// The seam between the desk and the view to its right, hour by hour, with the hour's light on: both edges as shown on screen.
//   node hours.cjs <out dir> <part 0|1>      then hours.py <out dir>
const pw=require(__dirname+'/../../code/node_modules/playwright');const [,,out,part]=process.argv;setTimeout(()=>{console.log('timeout');process.exit(1)},55000);
const T=['00:30','03:00','04:45','05:15','06:15','07:30','08:45','09:45','10:15','11:30','13:30','15:30','16:45','17:15','18:00','19:00','20:00','20:45','21:15','22:30'].filter((_,i)=>i%2==part);
(async()=>{const b=await pw.chromium.launch({channel:'chromium',headless:true,args:['--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist']});
const one=async p=>{for(;;){const t=T.shift();if(!t)return;for(const v of['desk','side']){await p.goto('http://localhost:4200/?time='+t+(v==='side'?'&look=office-n':''));await p.waitForSelector('.scene-veil.is-hidden',{state:'attached'});
await p.addStyleTag({content:'.turn,.map,.edge,.coffee-steam,.bird-flight-area,app-seagull,app-sailboat,app-sky-plane{display:none!important}.scene::after{opacity:0!important}'});await p.waitForTimeout(1700);
await p.screenshot({path:`${out}/${t.replace(':','')}-${v}.png`,clip:v==='desk'?{x:1370,y:0,width:300,height:941}:{x:0,y:0,width:300,height:941}})}}};
await Promise.all([0,1,2].map(async()=>{const p=await b.newPage({viewport:{width:1670,height:941}});await p.addInitScript(()=>sessionStorage.setItem('rm-scene-picks',JSON.stringify({weather:'clear',season:'none'})));await one(p)}));await b.close();process.exit(0)})()
