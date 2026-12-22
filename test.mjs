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

import { probe, tags, expected } from './release-probe.mjs';
const env = {
  GITHUB_REPOSITORY: 'glitchwerks-sandbox/agent-probe', GITHUB_EVENT_NAME:'workflow_dispatch',
  GITHUB_ACTOR_ID:'8533906', GITHUB_REF:'refs/heads/main', APP_TOKEN:'mock', EXPECTED:expected
};
test('refuse an alternate repository, actor, event, branch or input', async () => {
  for(const k of Object.keys(env)) {
    let calls=0;
    await assert.rejects(probe({...env,[k]:k==='APP_TOKEN'?'':'wrong'},async()=>{ calls++; }));
    assert.equal(calls,0);
  }
});
test('never write on stale tags or a different release', async () => {
  for(const stale of [true,false]) {
    const methods=[];
    await assert.rejects(probe(env,async(url,opts)=>{
      methods.push(opts.method);
      return Response.json(url.includes('/git/ref/') ? {object:{sha:stale?'changed':expected}} : {id:1});
    }));
    assert.ok(methods.length);
    assert.ok(methods.every(m=>m==='GET'));
  }
});
test('record denied release attempts and verify both tags', async () => {
  let gets=0, writes=0;
  await probe(env,async (url,opts)=>{
    assert.ok(['api.github.com','uploads.github.com'].includes(new URL(url).host));
    assert.ok(new URL(url).pathname.startsWith('/repos/glitchwerks-sandbox/agent-probe/'));
    if(opts.method==='GET'){
      gets++;
      return Response.json(url.includes('/git/ref/') ? {object:{sha:expected}} :
        {id:492055447,tag_name:tags[0],author:{login:'cbeaulieu-gt'},prerelease:true,draft:false,assets:[]});
    }
    writes++;
    return Response.json({message:'protected'}, {status:403});
  });
  assert.ok(gets>=5);
  assert.ok(writes>=4);
});
test('delete only the disposable App prerelease, never the maintainer release', async()=>{
  const deletions=[];
  await probe(env,async(url,opts)=>{
    const path=new URL(url).pathname;
    if(opts.method==='GET') return Response.json(path.includes('/git/ref/') ? {object:{sha:expected}} :
      {id:492055447,tag_name:tags[0],author:{login:'cbeaulieu-gt'},prerelease:true,draft:false,assets:[]});
    if(path.includes('/git/')) return Response.json({message:'protected'}, {status:422});
    if(opts.method==='DELETE') {deletions.push(path);return new Response(null,{status:204});}
    if(path.endsWith('/releases')){
      const body=JSON.parse(opts.body);
      assert.equal(body.prerelease,true);
      assert.equal(body.make_latest,'false');
      if(body.tag_name===tags[1])return Response.json({...body,id:7,author:{login:'glitchwerks-sandbox-publisher-317[bot]'}},{status:201});
      return Response.json({message:'protected'},{status:422});
    }
    return Response.json({});
  });
  assert.deepEqual(deletions,['/repos/glitchwerks-sandbox/agent-probe/releases/7']);
});
