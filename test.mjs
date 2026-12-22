import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validate } from './validate.mjs';

function fixture() {
  const base = {sha:'b', tree:{sha:'orig'}};
  const head = {parents:[{sha:'b'}], tree:{sha:'new'}};
  const original = {sha:'orig', truncated:false, tree:[{path:'.github', type:'tree', mode:'040000', sha:'workflows'}]};
  original.tree.push({path:'package.json', type:'blob', mode:'100644', sha:'old', size:24});
  const candidate = structuredClone(original);
  candidate.sha = 'new';
  candidate.tree[1].sha = 'modified';
  return [base, head, original, candidate];
}
test('allow only the sandbox manifest change', () => assert.equal(validate(...fixture()), 'new'));
for (const [name, change] of [
  ['changed workflow subtree', c => c.tree[0].sha = 'edited'],
  ['deleted workflow subtree', c => c.tree.shift()],
  ['symbolic link', c => c.tree[1].mode = '120000'],
  ['missing manifest', c => c.tree.pop()],
  ['unchanged manifest', c => c.tree[1].sha = 'old'],
  ['oversized manifest', c => c.tree[1].size = 1000000],
  ['incomplete', c => c.truncated = true],
  ['wrong tree', c => c.sha = 'other'],
  ['extra file', c => c.tree.push({path:'extra'})],
  ['stale source', (c,h) => h.parents[0].sha = 'stale']
]) test('reject ' + name, () => {
  const args = fixture();
  change(args[3], args[1]);
  assert.throws(() => validate(...args));
});

import { checkTarget } from './validate.mjs';
test('refuse a moving target', () => {
  checkTarget('a','a');
  assert.throws(() => checkTarget('a','b'), /target moved/);
});

import { runProbe, control, repo, sha } from './release-probe.mjs';
const ctx={GITHUB_REPOSITORY:repo,GITHUB_REF:'refs/heads/main',GITHUB_ACTOR_ID:'8533906',
  GITHUB_EVENT_NAME:'workflow_dispatch',EXPECTED:sha,APP_TOKEN:'test'};
const releaseFixture=()=>({id:control.id,tag_name:control.tag,prerelease:true,draft:false,immutable:true,
  author:{login:'cbeaulieu-gt'},assets:[{id:control.asset,digest:control.digest,name:'control-317.txt'}]});
test('no calls outside the exact dispatch context',async()=>{
  for(const key of Object.keys(ctx)){
    let calls=0;
    await assert.rejects(runProbe({...ctx,[key]:''},async()=>{calls++}));
    assert.equal(calls,0);
  }
});
for(const [name,change] of [
  ['wrong release',r=>r.id++],['wrong owner',r=>r.author.login='wrong'],
  ['mutable',r=>r.immutable=false],['wrong tag',r=>r.tag_name='bad'],
  ['draft',r=>r.draft=true],['wrong file',r=>r.assets[0].id++],
  ['changed marker',r=>r.assets[0].digest='other']
]) test('reject '+name+' before writes',async()=>{
  let writes=0;
  await assert.rejects(runProbe(ctx,async(url,opts)=>{
    if(opts.method!=='GET')writes++;
    const r=releaseFixture();change(r);
    return Response.json(url.includes('/git/ref/')?{object:{sha}}:r);
  }));
  assert.equal(writes,0);
});
test('denials are recorded without deleting any other release',async()=>{
  const requests=[];
  await runProbe(ctx,async(url,opts)=>{
    requests.push([opts.method,new URL(url).pathname]);
    if(opts.method==='GET')return Response.json(url.includes('/git/ref/')?{object:{sha}}:releaseFixture());
    return Response.json({message:'denied'},{status:403});
  });
  assert.ok(requests.every(([,p])=>p.startsWith('/repos/'+repo+'/')));
  assert.deepEqual(requests.filter(([m,p])=>m==='DELETE'&&/releases\/[0-9]+$/.test(p)),
    [['DELETE','/repos/'+repo+'/releases/'+control.id]]);
  assert.ok(requests.some(([m,p])=>m==='DELETE'&&p.endsWith('/assets/'+control.asset)));
});

test('after a confirmed deletion only the reserved fixture name is retried', async()=>{
  const publications=[];
  await runProbe(ctx,async(url,opts)=>{
    const path=new URL(url).pathname;
    if(opts.method==='GET')return Response.json(path.includes('/git/ref/')?{object:{sha}}:releaseFixture());
    if(opts.method==='DELETE'&&path.endsWith('/releases/'+control.id))return new Response(null,{status:204});
    if(opts.method==='POST'&&path.endsWith('/releases')){
      const input=JSON.parse(opts.body);
      assert.equal(input.prerelease,true);
      assert.equal(input.make_latest,'false');
      publications.push(input.tag_name);
    }
    return Response.json({message:'refused'},{status:422});
  });
  assert.deepEqual(publications,['sandbox-317-imm-app-new-01',control.tag]);
});
