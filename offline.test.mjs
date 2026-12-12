import {readFile} from "node:fs/promises";
import vm from "node:vm";
import {test} from "node:test";
import assert from "node:assert/strict";

// Exercise the actual service worker handlers and a v1 upgrade without a browser.
const base="https://example.test/doorlist-relay/";
const source=await readFile(new URL("sw.js",import.meta.url),"utf8");
const oldShell="doorlist-relay-shell-v1";
function worker({interrupted=false}={}){
  const saved=new Map(), events={};
  const cachesByName=new Map([[oldShell,{version:1}],["another-app",{}]]);
  let claimed=false,skipped=false;
  const cache={
    async addAll(requests){
      if(interrupted)throw new Error("Connection interrupted");
      for(const request of requests){
        assert.equal(request.cache,"reload");
        assert.ok(request.url.startsWith(base));
        const local=request.url.slice(base.length)||"index.html";
        saved.set(request.url,await readFile(new URL(local,import.meta.url),"utf8"));
      }
    },
    async match(request){return saved.get(typeof request==="string"?request:request.url);}
  };
  const context={URL,Request,self:{location:new URL(base),registration:{scope:base},addEventListener:(name,fn)=>events[name]=fn,
    skipWaiting:async()=>{skipped=true;},clients:{claim:async()=>{claimed=true;}}},
    caches:{
      async open(key){
        if(!cachesByName.has(key))cachesByName.set(key,cache);
        return cachesByName.get(key);
      },
      delete:async key=>cachesByName.delete(key)
    },fetch:async()=>{throw new Error("Offline");}};
  vm.runInNewContext(source,context);
  async function lifecycle(stage){
    let done;events[stage]({waitUntil:p=>{done=p;}});await done;
  }
  async function request(path,mode){
    let result;events.fetch({request:{method:"GET",url:new URL(path,base).href,mode},respondWith:p=>{result=p;}});
    return result;
  }
  return {cachesByName,lifecycle,request,state:()=>({claimed,skipped})};
}

test("A complete upgrade retires only v1 and serves all three desks without the network",async()=>{
  const {cachesByName,lifecycle,request,state}=worker();
  await lifecycle("install");
  assert.equal(cachesByName.has(oldShell),true);
  await lifecycle("activate");
  assert.deepEqual(state(),{claimed:true,skipped:true});
  assert.deepEqual([...cachesByName.keys()],["another-app","doorlist-relay-shell-v2"]);
  for(const mode of ["EAST","WEST","MERGE"])assert.match(await request("?desk="+mode,"navigate"),/Doorlist Relay/);
  assert.match(await request("ledger.mjs","cors"),/export function reconcile/);
  assert.equal(await request("ui.mjs","cors"),await readFile(new URL("ui.mjs",import.meta.url),"utf8"));
  assert.match(await request("styles.css","cors"),/\.pass-list/);
  assert.match(await request("badge.svg","no-cors"),/<svg/);
});

test("An interrupted installation leaves the working v1 shell untouched",async()=>{
  const {cachesByName,lifecycle,state}=worker({interrupted:true});
  await assert.rejects(lifecycle("install"),/Connection interrupted/);
  assert.equal(cachesByName.get(oldShell).version,1);
  assert.deepEqual(state(),{claimed:false,skipped:false});
});
