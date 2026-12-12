import {blank,fixture,verify,append,merge,reconcile,GATES,PASSES} from "./ledger.mjs";
const el=id=>document.getElementById(id);
const requested=new URLSearchParams(location.search).get("desk");
const station=GATES.includes(requested)?requested:null;
const merger=requested==="MERGE";
const key="doorlist-relay-v1-"+(station||(merger?"merge":"demo"));
const time=ms=>new Date(ms).toISOString().slice(11,ms%1000?23:19);
const date=ms=>new Date(ms).toISOString().slice(0,10);
let state, selected=null, storageOK=true, readOnly=false, offlineReady=false;
// Serialize requests within a tab as soon as the user acts. Web Locks still
// protect persistent writes across tabs. File reads and exports also take turns.
let pending=Promise.resolve();
function enqueue(action){
  pending=pending.then(action).catch(error=>status(error.message));
  return pending;
}
function showStorage(){
  el("saved").textContent=readOnly?"Saved ledger failed verification":
    !storageOK?"Memory-only session":"Stored on this device"+(offlineReady?" · Offline ready":"");
}
function element(tag,text,className){
  const node=document.createElement(tag);node.textContent=text;
  if(className)node.className=className;return node;
}
async function stored(){
  const raw=localStorage.getItem(key);
  if(raw!==null)return verify(JSON.parse(raw));
  return station||merger?blank():fixture("EAST");
}
function status(text){el("notice").textContent=text;}
async function transaction(operation){
  if(readOnly){status("The saved ledger could not be verified. Export a valid copy from another desk.");return;}
  async function run(){
    const current=storageOK?await stored():state;
    const {next,message,focus}=await operation(current);
    if(storageOK)localStorage.setItem(key,JSON.stringify(next));
    state=next;if(focus)selected=focus;render();status(message);
  }
  try{
    if(storageOK&&!navigator.locks){status("This browser cannot lock shared storage. Open the notebook in a browser with Web Locks for edits.");return;}
    if(storageOK)await navigator.locks.request(key,run);else await run();
  }catch(error){status(error.message);}
}
function render(){
  const items=reconcile(state), rows=items.reduce((n,p)=>n+p.rows.length,0);
  el("n-unique").textContent=items.length;el("n-scans").textContent=rows;
  el("n-repeat").textContent=rows-items.length;el("n-review").textContent=items.filter(p=>p.review).length;
  const hasWest=state.ledgers.WEST.length>0;
  if(merger){
    el("mode").textContent=rows?"MERGED WORKSPACE":"EMPTY RECONCILIATION WORKSPACE";
    el("sync-title").textContent="Reconciliation desk";
    el("sync-note").textContent="Import JSON from the independent East and West stations to assemble a common ledger.";
    el("merge-demo").hidden=true;
  }else if(station){
    el("mode").textContent="ISOLATED OFFLINE STATION";
    el("sync-title").textContent=station+" station";
    el("sync-note").textContent="Each scan appends to this station’s training ledger. Export a file for the reconciliation desk.";
    el("merge-demo").hidden=true;
  }else{
    el("sync-title").textContent=hasWest?"Both desks are in view":"East desk is ready";
    el("sync-note").textContent=hasWest?"Inspect repeated pass IDs below. You can import the West sample again to check idempotence.":"Bring in the West desk’s four fictional observations to compare both ledgers.";
    el("merge-demo").textContent=hasWest?"Re-import West ledger ↗":"Merge West ledger ↗";
  }
  showStorage();
  const filter=el("filter").value;
  const visible=items.filter(p=>filter==="review"?p.review:filter==="repeat"?p.rows.length>1:true);
  if(!visible.some(p=>p.pass===selected))selected=visible[0]?.pass??null;
  const list=el("pass-list");list.replaceChildren();
  for(const p of visible){
    const button=element("button","","row");button.type="button";
    button.setAttribute("aria-pressed",String(p.pass===selected));
    button.append(element("b",p.pass),element("small",p.review?"Order unresolved":p.rows.length===1?"Single scan":"Repeat scan","tag"+(p.review?" review":"")));
    button.addEventListener("click",()=>{selected=p.pass;render();list.querySelector('[aria-pressed="true"]')?.focus();});
    list.append(button);
  }
  if(!visible.length)list.append(element("p","No passes match this view.","empty"));
  const panel=el("evidence");panel.replaceChildren();
  const current=visible.find(p=>p.pass===selected);
  if(!current){panel.append(element("h3","No pass selected"),element("p","Record a sample scan or change the filter."));return;}
  panel.append(element("p","OBSERVATION HISTORY","eyebrow"),element("h3",current.pass));
  const summary=current.clockConflict?"One pass. A desk’s clock windows disagree with its own sequence. Cross-desk order is unresolved.":current.review?"One pass. The clock intervals overlap or touch, so neither door can be named first.":current.rows.length>1?`One pass. ${current.first} has the earliest supported observation.`:`One pass observed at the ${current.first} desk.`;
  panel.append(element("p",summary,"summary"));
  for(const row of current.rows){
    const low=row.time-row.error*1000,high=row.time+row.error*1000;
    const obs=element("div","","obs");
    const range=date(low)===date(high)?`${date(low)} · ${time(low)}–${time(high)} UTC`:`${date(low)} ${time(low)} to ${date(high)} ${time(high)} UTC`;
    obs.append(element("strong",`${row.gate} / ${String(row.seq).padStart(2,"0")} · ${time(row.time)} UTC ± ${row.error}s`),element("small",range),element("code",`SHA-256 ${row.hash.slice(0,16)}… · prev ${row.prev.slice(0,12)}…`));
    panel.append(obs);
  }
}
async function init(){
  try {localStorage.getItem(key);}catch{storageOK=false;}
  try{state=storageOK?await stored():(station||merger)?blank():await fixture("EAST");}
  catch{state=blank();readOnly=true;status("Stored ledger failed integrity checks. Its data has been preserved.");}
  for(const pass of PASSES)el("pass").append(element("option",pass));
  if(merger){el("scan-form").hidden=true;}
  if(station){el("gate").value=station;el("gate").disabled=true;}
  else {el("gate").value="EAST";el("gate").disabled=true;}
  el("filter").addEventListener("change",render);
  el("merge-demo").addEventListener("click",()=>enqueue(()=>transaction(async current=>{
    const {next,added}=await merge(current,await fixture("WEST"));
    return {next,message:`West pack verified. ${added} new observations added.`,focus:"DL-1081"};
  })));
  el("scan-form").addEventListener("submit",event=>{
    event.preventDefault();
    const pass=el("pass").value,gate=station??"EAST";
    const recordedAt=station?Date.now():null,error=Number(el("uncertainty").value);
    return enqueue(()=>transaction(async current=>{
      const when=recordedAt??Math.max(...GATES.flatMap(g=>current.ledgers[g].map(r=>r.time)),Date.UTC(2026,11,11,19))+15000;
      return {next:await append(current,gate,pass,when,error),message:`Recorded ${pass} at ${gate}.`,focus:pass};
    }));
  });
  el("upload").addEventListener("change",event=>{
    const file=event.target.files[0];event.target.value="";if(!file)return;
    return enqueue(async()=>{
      if(file.size>1500000){status("The pack exceeds 1.5 MB.");return;}
      let pack;
      try{pack=JSON.parse(await file.text());}
      catch{status("Could not read the selected JSON file.");return;}
      await transaction(async current=>{
        const {next,added}=await merge(current,pack);
        return {next,message:`Pack verified. ${added} new observations added.`};
      });
    });
  });
  el("export").addEventListener("click",()=>enqueue(()=>{
    if(readOnly){status("Export disabled for an unverified ledger.");return;}
    const url=URL.createObjectURL(new Blob([JSON.stringify(state,null,2)],{type:"application/json"}));
    const link=document.createElement("a");link.href=url;link.download=`doorlist-${station??(merger?"merge":"demo")}.json`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);status("Ledger file prepared for download.");
  }));
  window.addEventListener("storage",event=>{
    if(!storageOK||event.key!==key)return;
    return enqueue(async()=>{
      try {state=await stored();readOnly=false;render();}
      catch{readOnly=true;render();status("A saved change failed verification. Edits are paused.");}
    });
  });
  render();
  if("serviceWorker" in navigator)navigator.serviceWorker.register("./sw.js").then(()=>navigator.serviceWorker.ready).then(()=>{
    offlineReady=true;showStorage();
  }).catch(()=>{});
}
init().catch(()=>status("Unable to initialize the ledger. Use HTTPS or localhost with Web Crypto support."));
