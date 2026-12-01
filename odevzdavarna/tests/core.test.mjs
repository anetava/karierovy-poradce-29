import test from 'node:test';
import assert from 'node:assert/strict';
import {parseBackup,submissionName,submissionInfo,createDelivery,MAX_BYTES} from '../src/core.js';
const sample=()=>JSON.stringify({app:'pravni-audit-ai',version:2,records:{0:{ai:'Modelová odpověď'},1:{},2:{advice:'Doporučení'}}});
test('imports current backup, preserves text, skips empty cases',()=>{const p=parseBackup(sample());assert.equal(p.count,2);assert.equal(p.records[0].ai,'Modelová odpověď');assert.equal(p.records[0].complete,false);assert.equal(p.complete,0);});
test('rejects other files, unknown cases, empty backups and malformed records',()=>{
 for(const text of ['TXT',JSON.stringify({app:'other',version:2,records:{}}),JSON.stringify({app:'pravni-audit-ai',version:2,records:{10:{ai:'x'}}}),JSON.stringify({app:'pravni-audit-ai',version:2,records:{0:{}}}),JSON.stringify({app:'pravni-audit-ai',version:2,records:{0:{ai:12}}}),JSON.stringify({app:'pravni-audit-ai',version:2,records:{0:{ai:'x',complete:true}}})])assert.throws(()=>parseBackup(text));
 assert.throws(()=>parseBackup(' '.repeat(MAX_BYTES+1)));
});
test('untrusted HTML is preserved as text and unknown record fields are rejected',()=>{assert.equal(parseBackup(JSON.stringify({app:'pravni-audit-ai',version:2,records:{0:{ai:'<img src=x onerror=alert(1)>'}}})).records[0].ai,'<img src=x onerror=alert(1)>');assert.throws(()=>parseBackup('{"app":"pravni-audit-ai","version":2,"records":{"0":{"__proto__":{},"ai":"a"}}}'));});
test('names fit existing rules; progress is count of server-confirmed records',()=>{assert.equal(submissionName(' Nováková ',2),'Odevzdání [2] · Nováková');assert.throws(()=>submissionName('x',1));assert.ok(submissionName('a'.repeat(60),10).length<=80);assert.equal(submissionInfo({displayName:'Modelový test Alfa'}),null);const s={displayName:submissionName('Nováková',2),caseSummaries:{0:{hasContent:true,savedAt:'2026-11-24T10:00:00Z'}}};assert.equal(submissionInfo(s).complete,false);s.caseSummaries[2]={hasContent:true,savedAt:'2026-11-24T10:00:00Z'};assert.equal(submissionInfo(s).complete,true);});
test('retry reuses mutation after lost acknowledgement and skips previously confirmed case',async()=>{
 const saved=[],ops=[],payload=parseBackup(sample()), records={};let starts=0,failed=false;
 const store={async start(){starts++;return {studentId:'uid'};}, async resume(){return {displayName:submissionName('Nováková',2),records};},async save(uid,id,op){ops.push([id,op.mutationId]);if(!saved.includes(id))saved.push(id);records[id]={record:op.record,savedAt:'2026-11-24T10:00:00Z'};if(id==='2'&&!failed){failed=true;throw Error('Lost response');}return {savedAt:'2026-11-24T10:00:00Z',revision:1};}};
 let n=0;const d=createDelivery(store,payload,'Nováková',()=>String(++n));await assert.rejects(d.send());assert.equal(d.received,1);const receipt=await d.send();assert.equal(receipt.count,2);assert.equal(starts,1);assert.deepEqual(ops,[['0','1'],['2','2'],['2','2']]);await d.send();assert.equal(ops.length,3);
});
test('double-submit cannot run concurrent deliveries',async()=>{let finish;const pending=new Promise(resolve=>finish=resolve);const records={};const d=createDelivery({start:()=>pending,save:async(uid,id,op)=>{return records[id]={record:op.record,savedAt:'2026-11-24T10:00:00Z'};},async resume(){return {displayName:submissionName('Nováková',2),records};}},parseBackup(sample()),'Nováková',()=> 'id');const first=d.send();await assert.rejects(d.send(),/probíhá/);finish({studentId:'uid'});await first;});

test('all ten cases survive transient failures after 3 and 6 accepted cases', async () => {
  const payload = parseBackup(JSON.stringify({ app:'pravni-audit-ai',version:2,
    records:Object.fromEntries(Array.from({length:10}, (_,id)=>[id,{ai:`Modelový případ ${id+1}`}])),
  }));
  const records = {};
  const rejected = new Set(['3','6']);
  const writes = new Map(), progress = [];
  let checked = 0;
  const store = {
    async start() { return { studentId:'ten', records:{} }; },
    async save(uid, id, operation) {
      writes.set(id, (writes.get(id) ?? 0) + 1);
      const ack = records[id] ||= {record:operation.record, savedAt:'2026-12-01T10:00:00Z', mutationId:operation.mutationId};
      assert.equal(ack.mutationId, operation.mutationId);
      if (rejected.delete(id)) throw Object.assign(new Error('Lost acknowledgement'), {code:'STORAGE_UNAVAILABLE'});
      return ack;
    },
    async resume() {
      checked++;
      return {displayName:submissionName('Test',10), records};
    },
  };
  const delivery = createDelivery(store,payload,'Test',()=> 'test_mutation',async()=>{});
  const receipt = await delivery.send((count,total)=>progress.push([count,total]));
  assert.equal(receipt.count,10);
  assert.equal(checked,1);
  assert.equal(writes.get('3'),2);
  assert.equal(writes.get('6'),2);
  assert.deepEqual(progress, Array.from({length:11}, (_,count)=>[count,10]));
  assert.deepEqual(await delivery.send(),receipt);
});

test('same-tab reload resumes a server-verified subset, writes the remaining cases only', async () => {
  const payload = parseBackup(JSON.stringify({ app:'pravni-audit-ai',version:2,
    records:Object.fromEntries(Array.from({length:10}, (_,id)=>[id,{ai:`Odpověď ${id+1}`}])),
  }));
  for (const prefix of [3,6]) {
    const savedAt = '2026-12-01T10:00:00Z';
    const records = Object.fromEntries(Object.entries(payload.records).slice(0,prefix).map(([id, record])=>[id,{record, savedAt}]));
    const writes = [];
    const store = {
      async start() { return { studentId:'resume', records:{...records} }; },
      async save(uid,id,op) {
        writes.push(id);
        return records[id] = { record:op.record, savedAt };
      },
      async resume() { return {displayName:submissionName('Test',10),records}; },
    };
    const delivery = createDelivery(store,payload,'Test',()=> 'same_mutation');
    assert.equal((await delivery.send()).count,10);
    assert.deepEqual(writes, Array.from({length:10-prefix},(_,i)=>String(i+prefix)));
  }
});

test('does not confirm a case until every record was read back from the server', async () => {
  const payload=parseBackup(sample());
  const store={
    async start(){return {studentId:'missing',records:{}};},
    async save(){return {savedAt:'2026-12-01T10:00:00Z'};},
    async resume(){return {displayName:submissionName('Test',2),records:{}};},
  };
  await assert.rejects(createDelivery(store,payload,'Test',()=> 'id',async()=>{}).send(),{code:'STORAGE_UNAVAILABLE'});
});

test('validates completed URLs with the database URL shape before sending any cases', () => {
  const complete={ tool:'Model', checkedAt:'2026-12-01', ai:'AI text', law:'§ 1', effective:'2026-11-01',
    source:' https://example.com/a ', quote:'Citace', meaning:'Výklad', verdict:'Správná', assessment:'Závěr',
    advice:'Rada', readConfirmed:true, complete:true, completedAt:'2026-12-01T10:00:00Z' };
  const make=source=>JSON.stringify({app:'pravni-audit-ai',version:2,records:{0:{ai:'První'},6:{...complete,source}}});
  assert.equal(parseBackup(make(complete.source)).records[6].source,'https://example.com/a');
  assert.throws(()=>parseBackup(make('https://example.com/a b')), /Případ 7/);
  assert.throws(()=>parseBackup(make('https:example.com')), /Případ 7/);
});
