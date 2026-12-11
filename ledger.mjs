export const FORMAT = "doorlist-relay/v1";
export const GATES = ["EAST", "WEST"];
export const PASSES = ["DL-1042", "DL-1081", "DL-1104", "DL-1199", "DL-1250", "DL-1283", "DL-1316", "DL-1340"];
const BEGIN = "0".repeat(64);
const ZERO_TIME = Date.UTC(2026, 11, 11, 19, 0, 0);
const MAX_ROWS = 1000;
export const blank = () => ({format:FORMAT, session:"fixture-night-01", ledgers:{EAST:[],WEST:[]}});
function validData(row) {
  if (!PASSES.includes(row.pass) || !Number.isSafeInteger(row.time) ||
      row.time < 0 || row.time > 4102444800000 || !Number.isInteger(row.error) ||
      row.error < 0 || row.error > 300) throw new Error("Unknown demo pass, invalid timestamp, or invalid clock tolerance.");
}
async function digest(gate,row) {
  const bytes = new TextEncoder().encode(JSON.stringify([FORMAT,"fixture-night-01",gate,row.seq,row.pass,row.time,row.error,row.prev]));
  const output = new Uint8Array(await crypto.subtle.digest("SHA-256",bytes));
  return Array.from(output,b=>b.toString(16).padStart(2,"0")).join("");
}
async function pushRow(state,gate,input) {
  if (!GATES.includes(gate)) throw new Error("Unknown desk.");
  validData(input);
  const list=state.ledgers[gate];
  if (list.length >= MAX_ROWS) throw new Error("This desk already has the maximum 1,000 observations.");
  const row={seq:list.length+1,pass:input.pass,time:input.time,error:input.error,prev:list.at(-1)?.hash ?? BEGIN};
  row.hash=await digest(gate,row); list.push(row);
}
export async function append(state,gate,pass,time,error) {
  const result=structuredClone(state);
  await pushRow(result,gate,{pass,time,error});
  return result;
}
export async function fixture(gate) {
  const result=blank();
  const inputs=gate==="EAST"?
    [["DL-1042",10,5],["DL-1081",65,5],["DL-1104",130,4],["DL-1250",160,4]]:
    [["DL-1042",50,2],["DL-1081",59,7],["DL-1199",145,3],["DL-1283",175,4]];
  for(const [pass,second,error] of inputs) await pushRow(result,gate,{pass,time:ZERO_TIME+second*1000,error});
  return result;
}
export async function verify(packet) {
  if (!packet || packet.format !== FORMAT || packet.session !== "fixture-night-01" || !packet.ledgers ||
      Object.keys(packet.ledgers).sort().join()!=="EAST,WEST") throw new Error("Expected a Doorlist Relay fixture-night-01 pack with both desk keys.");
  const clean=blank();
  for (const gate of GATES) {
    const list=packet.ledgers[gate];
    if(!Array.isArray(list)||list.length>MAX_ROWS)throw new Error("Invalid ledger size.");
    for(const row of list) {
      if(!row || typeof row!=="object")throw new Error("Invalid observation.");
      const target=clean.ledgers[gate];
      if(row.seq!==target.length+1||row.prev!==(target.at(-1)?.hash??BEGIN))throw new Error(`${gate}: broken sequence or previous hash.`);
      await pushRow(clean,gate,row);
      if(target.at(-1).hash!==row.hash)throw new Error(`${gate} record ${row.seq}: observation hash mismatch.`);
    }
  }
  return clean;
}
export async function merge(state,input) {
  const valid=await verify(input);
  const next=structuredClone(state); let added=0;
  for(const gate of GATES) {
    const here=next.ledgers[gate], there=valid.ledgers[gate], shared=Math.min(here.length,there.length);
    for(let i=0;i<shared;i++) if(here[i].hash!==there[i].hash)throw new Error(`${gate} has competing records at sequence ${i+1}. No changes applied.`);
    for(const row of there.slice(shared)) {here.push(row);added++;}
  }
  return {next,added};
}
export function reconcile(state) {
  const byPass=new Map();
  const inconsistent=new Set();
  for(const gate of GATES){
    let earliest=-Infinity;
    for(const row of state.ledgers[gate]){
      const low=row.time-1000*row.error,high=row.time+1000*row.error;
      earliest=Math.max(earliest,low);
      if(earliest>high)inconsistent.add(gate);
      if(!byPass.has(row.pass))byPass.set(row.pass,[]);
      byPass.get(row.pass).push({...row,gate});
    }
  }
  return Array.from(byPass,([pass,rows])=>{
    const firsts=GATES.map(g=>rows.find(r=>r.gate===g)).filter(Boolean);
    let first=firsts[0].gate,review=false;
    const clockConflict=firsts.length===2&&firsts.some(r=>inconsistent.has(r.gate));
    if(clockConflict){first=null;review=true;}
    else if(firsts.length===2){
      const [a,b]=firsts, low=r=>r.time-1000*r.error,high=r=>r.time+1000*r.error;
      if(high(a)<low(b))first=a.gate;
      else if(high(b)<low(a)) first=b.gate;
      else {first=null;review=true;}
    }
    return {pass,rows,first,review,clockConflict};
  }).sort((a,b)=>Number(b.review)-Number(a.review)||b.rows.length-a.rows.length||a.pass.localeCompare(b.pass));
}
