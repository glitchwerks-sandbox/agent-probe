import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validate } from './validate.mjs';

function fixture() {
  const base = {sha:'b', tree:{sha:'orig'}};
  const head = {parents:[{sha:'b'}], tree:{sha:'new'}};
  const original = {sha:'orig', truncated:false, tree:[{path:'.github', type:'tree', mode:'040000', sha:'workflows'}]};
  const candidate = structuredClone(original);
  candidate.sha = 'new';
  candidate.tree.push({path:'candidate.txt', type:'blob', mode:'100644', sha:'file', size:27});
  return [base, head, original, candidate];
}
test('allow only the synthetic addition', () => assert.equal(validate(...fixture()), 'new'));
for (const [name, change] of [
  ['changed workflow subtree', c => c.tree[0].sha = 'edited'],
  ['deleted workflow subtree', c => c.tree.shift()],
  ['symbolic link', c => c.tree[1].mode = '120000'],
  ['incomplete', c => c.truncated = true],
  ['wrong tree', c => c.sha = 'other'],
  ['extra file', c => c.tree.push({path:'extra'})],
  ['stale source', (c,h) => h.parents[0].sha = 'stale']
]) test('reject ' + name, () => {
  const args = fixture();
  change(args[3], args[1]);
  assert.throws(() => validate(...args));
});
