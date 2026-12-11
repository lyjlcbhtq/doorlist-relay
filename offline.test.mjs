import {readFile} from "node:fs/promises";
import vm from "node:vm";
import {test} from "node:test";
import assert from "node:assert/strict";

// Exercise the actual service worker handlers without starting a browser.
test("installed shell serves an isolated station and its modules offline",async()=>{
  const base="https://example.test/doorlist-relay/", saved=new Map(), events={};
  let claimed=false;
  const cache={
    async addAll(paths){
      for(const path of paths){
        const local=path==="./"?"index.html":path.substring(2);
        saved.set(new URL(path,base).href,await readFile(new URL(local,import.meta.url),"utf8"));
      }
    },
    async match(request){return saved.get(typeof request==="string"?request:request.url);}
  };
  const context={URL,self:{location:new URL(base),registration:{scope:base},addEventListener:(name,fn)=>events[name]=fn,
    skipWaiting:async()=>{},clients:{claim:async()=>{claimed=true;}}},
    caches:{open:async()=>cache},fetch:async()=>{throw new Error("Offline");}};
  vm.runInNewContext(await readFile(new URL("sw.js",import.meta.url),"utf8"),context);
  for(const stage of ["install","activate"]){
    let done;events[stage]({waitUntil:p=>{done=p;}});await done;
  }
  assert.equal(claimed,true);
  async function request(path,mode){let result;events.fetch({request:{method:"GET",url:new URL(path,base).href,mode},
    respondWith:p=>{result=p;}});return result;}
  assert.match(await request("?desk=WEST","navigate"),/Doorlist Relay/);
  assert.match(await request("ledger.mjs","cors"),/export function reconcile/);
  assert.match(await request("ui.mjs","cors"),/serviceWorker/);
  assert.match(await request("styles.css","cors"),/\.pass-list/);
});
