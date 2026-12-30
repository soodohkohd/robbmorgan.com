// What the desk scene really shows at its right edge (its sky and sea are live layers, not the photo): six pictures over a
// few seconds per time, at the middle of each scene's hours (no hour's light). Dev server must be running.
//   node artifacts/apartment/live-edge.cjs   -> artifacts/apartment/edge/<time>-<n>.png  (the last 300 px of 1670 x 941)
const pw=require(__dirname+'/../../code/node_modules/playwright');setTimeout(()=>{console.log('timeout');process.exit(1)},55000);
(async()=>{const b=await pw.chromium.launch({channel:'chromium',headless:true,args:['--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist']});
await Promise.all(Object.entries({morning:'07:30',afternoon:'13:30',evening:'19:00',night:'01:00'}).map(async([t,at])=>{const p=await b.newPage({viewport:{width:1670,height:941}});
await p.addInitScript(()=>sessionStorage.setItem('rm-scene-picks',JSON.stringify({weather:'clear',season:'none'})));
await p.goto('http://localhost:4200/?time='+at);await p.waitForSelector('.scene-veil.is-hidden',{state:'attached'});await p.addStyleTag({content:'app-rooms,.coffee-steam,.bird-flight-area,app-seagull,app-sailboat,app-sky-plane{display:none!important}.scene::after{opacity:0!important}'});await p.waitForTimeout(2500);
for(let i=0;i<6;i++){await p.screenshot({path:`${__dirname}/edge/${t}-${i}.png`,clip:{x:1370,y:0,width:300,height:941}});await p.waitForTimeout(1300)}await p.close()}));await b.close();process.exit(0)})()
