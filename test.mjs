import { test } from "node:test";
import assert from "node:assert/strict";
import {append,blank,fixture,merge,reconcile,verify} from "./ledger.mjs";
const east=await fixture("EAST"),west=await fixture("WEST");
test("eight sample observations become six passes with one unresolved order",async()=>{
  const result=await merge(east,west);assert.equal(result.added,4);
  const table=reconcile(result.next);assert.equal(table.length,6);
  assert.equal(table.reduce((n,r)=>n+r.rows.length,0),8);
  assert.equal(table.filter(x=>x.review).length,1);
  assert.equal(table.find(x=>x.pass==="DL-1042").first,"EAST");
  assert.equal(table.find(x=>x.pass==="DL-1081").first,null);
});
test("replayed, truncated and opposite-order packs converge",async()=>{
  const both=(await merge(east,west)).next;
  assert.deepEqual((await merge(west,east)).next,both);
  assert.equal((await merge(both,west)).added,0);
  const short=structuredClone(east);short.ledgers.EAST.pop();
  assert.equal((await merge(both,short)).added,0);
  assert.deepEqual(await verify(JSON.parse(JSON.stringify(both))),both);
});
test("a modified row, lost row or broken predecessor rejects import",async()=>{
  for(const change of [s=>s[1].time++,s=>s.splice(1,1),s=>s[2].prev="0".repeat(64)]){
    const pack=structuredClone(east);change(pack.ledgers.EAST);
    await assert.rejects(merge(west,pack));assert.equal(west.ledgers.EAST.length,0);
  }
});
test("a valid but divergent west chain cannot partly add east rows",async()=>{
  const fork=await append(east,"WEST","DL-1316",12000,0);
  await assert.rejects(merge(west,fork),/competing/);
  assert.equal(west.ledgers.EAST.length,0);
});
test("touching intervals never break ties and disjoint intervals do",async()=>{
  const a=await append(blank(),"EAST","DL-1042",10000,1);
  const check=async t=>reconcile(await append(a,"WEST","DL-1042",t,1))[0];
  assert.equal((await check(12000)).review,true);
  assert.equal((await check(12001)).first,"EAST");
  assert.equal((await check(7999)).first,"WEST");
});
test("desk rollback outside its tolerance defers cross-desk attribution",async()=>{
  let s=await append(blank(),"EAST","DL-1042",10000,0);
  s=await append(s,"EAST","DL-1104",0,0);
  s=await append(s,"WEST","DL-1042",20000,0);
  const pass=reconcile(s).find(p=>p.pass==="DL-1042");
  assert.equal(pass.clockConflict,true);assert.equal(pass.first,null);
});
test("same-desk repeats preserve sequence and one badge count",async()=>{
  const s=await append(east,"EAST","DL-1042",east.ledgers.EAST.at(-1).time+1000,5);
  const p=reconcile(s).find(x=>x.pass==="DL-1042");
  assert.equal(p.first,"EAST");assert.deepEqual(p.rows.map(r=>r.seq),[1,5]);
});
test("scope and input validation reject malformed or oversized public packs",async()=>{
  for(const p of [null,{}, {...blank(),session:"other"}, {...blank(),ledgers:{EAST:[]}},
    {...blank(),ledgers:{EAST:new Array(1001),WEST:[]}}])await assert.rejects(verify(p));
  for(const [gate,pass,t,e] of [["NORTH","DL-1042",0,3],["WEST","REAL-ID",0,3],["WEST","DL-1042",NaN,3],["WEST","DL-1042",0,301]])await assert.rejects(append(blank(),gate,pass,t,e));
  assert.equal(reconcile(blank()).length,0);
});
