import test from "node:test";
import assert from "node:assert/strict";
import {setImmediate as tick} from "node:timers/promises";
import {readFile} from "node:fs/promises";
import {blank, append, verify} from "./ledger.mjs";

// Run the real event handlers against small in-memory stand-ins. Nothing touches
// the user's clipboard, files or browser. SHA-256 is the real Web Crypto API.
async function desk(t,{persistent=false,mode="EAST",saved=null}={}){
  const nodes=new Map(), handlers={}, data=new Map(), downloads=[];
  if(saved)data.set("doorlist-relay-v1-"+mode,saved);
  let ready;
  const initialized=new Promise(resolve=>{ready=resolve;});
  class Element {
    constructor(){this.value=""; this.children=[]; this.events={};}
    setAttribute(){}
    append(...children){this.children.push(...children);}
    replaceChildren(){this.children=[];}
    addEventListener(type,fn){this.events[type]=fn;}
    emit(type){return this.events[type]({target:this,preventDefault(){}});}
    click(){downloads.push({name:this.download,blob:this.href});}
  }
  function el(id){
    if(!nodes.has(id))nodes.set(id,new Element());
    return nodes.get(id);
  }
  t.mock.method(URL,"createObjectURL",blob=>blob);
  t.mock.method(URL,"revokeObjectURL",()=>{});
  t.mock.method(globalThis,"setTimeout",()=>{});
  const globals={
    location:{search:"?desk="+mode},
    document:{getElementById:el,createElement:()=>new Element()},
    window:{addEventListener:(name,fn)=>{handlers[name]=fn;if(name==="storage")ready();}},
    localStorage:{
      getItem(key){if(!persistent)throw Error("Storage disabled");return data.get(key)??null;},
      setItem(key,value){data.set(key,value);}
    },
    navigator:{locks:{request:async(key,run)=>run()},serviceWorker:{register:async()=>{},ready:Promise.resolve()}}
  };
  for(const [key,value] of Object.entries(globals)){
    const previous=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true});
    t.after(()=>previous?Object.defineProperty(globalThis,key,previous):delete globalThis[key]);
  }
  await import("./ui.mjs?test="+encodeURIComponent(t.name));
  await initialized;
  function scan(pass,error){
    el("pass").value=pass;
    el("uncertainty").value=String(error);
    return el("scan-form").emit("submit");
  }
  async function exported(){
    await el("export").emit("click");
    assert.equal(downloads.length,1,el("notice").textContent);
    const {blob,name}=downloads.shift();
    return {state:await verify(JSON.parse(await blob.text())),name};
  }
  return {el,scan,exported,handlers,data,downloads};
}

test("A rapid pair of memory-only scans survives as a single chain",async t=>{
  const {el,scan,exported}=await desk(t);
  await Promise.all([scan("DL-1042",5),scan("DL-1081",12)]);
  assert.equal(Number(el("n-scans").textContent),2);
  const {state}=await exported();
  assert.deepEqual(state.ledgers.EAST.map(r=>[r.seq,r.pass,r.error]),[[1,"DL-1042",5],[2,"DL-1081",12]]);
});

test("An immediate station export includes the pending scan with its original controls and time",async t=>{
  const {el,scan,exported}=await desk(t,{persistent:true});
  let clock=10500;
  t.mock.method(Date,"now",()=>clock);
  scan("DL-1042",0);
  clock=20000;
  el("uncertainty").value="80";
  const {state}=await exported();
  assert.deepEqual(state.ledgers.EAST.map(r=>[r.seq,r.time,r.error]),[[1,10500,0]]);
  assert.match(el("saved").textContent,/Offline ready/);
});

test("An export waits for both file reads in selection order and preserves subsecond evidence",async t=>{
  const {el,exported}=await desk(t,{persistent:true,mode:"MERGE"});
  const upload=el("upload");
  const east=await append(blank(),"EAST","DL-1042",10001,0);
  const west=await append(blank(),"WEST","DL-1042",10002,0);
  let release;
  upload.files=[{size:1000,text:()=>new Promise(resolve=>{release=resolve;})}];
  upload.emit("change");
  upload.files=[{size:1000,text:async()=>JSON.stringify(west)}];
  upload.emit("change");
  const pending=exported();
  await tick();
  release(JSON.stringify(east));
  const {state,name}=await pending;
  assert.equal(state.ledgers.EAST.length,1);
  assert.equal(state.ledgers.WEST.length,1);
  assert.equal(name,"doorlist-merge.json");
  const evidence=el("evidence").children.flatMap(c=>c.children.map(x=>x.textContent)).join(" ");
  assert.match(evidence,/00:00:10\.001/);
  assert.match(evidence,/00:00:10\.002/);
  assert.doesNotMatch(el("mode").textContent,/EMPTY/);
});

test("A v1 station ledger survives an upgrade and an invalid storage update blocks exports",async t=>{
  const saved=await readFile(new URL("samples/east.json",import.meta.url),"utf8");
  const {el,scan,exported,handlers,data,downloads}=await desk(t,{persistent:true,saved});
  const key="doorlist-relay-v1-EAST";
  assert.equal(Number(el("n-scans").textContent),4);
  await scan("DL-1316",5);
  const {state}=await exported();
  assert.deepEqual(state.ledgers.EAST.slice(0,4),JSON.parse(saved).ledgers.EAST);
  assert.equal(state.ledgers.EAST[4].seq,5);
  assert.deepEqual(JSON.parse(data.get(key)),state);
  data.set(key,"invalid JSON");
  await handlers.storage({key});
  await el("export").emit("click");
  assert.equal(downloads.length,0);
  assert.match(el("notice").textContent,/Export disabled/);
});
