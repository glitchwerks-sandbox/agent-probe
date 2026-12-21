import assert from 'node:assert/strict';

export function validate(base, head, original, candidate) {
  assert.deepEqual(head.parents.map(p => p.sha), [base.sha], 'wrong parent');
  for (const [commit, listing] of [[base, original], [head, candidate]]) {
    assert.equal(listing.truncated, false, 'incomplete tree');
    assert.equal(listing.sha, commit.tree.sha);
    assert.ok(listing.tree.some(e => e.path === '.github' && e.type === 'tree' && e.mode === '040000'));
  }
  const entries = (list) => list.map(({path, mode, type, sha}) => [path, mode, type, sha]);
  const protectedFiles = candidate.tree.filter(e => e.path !== 'candidate.txt');
  assert.deepEqual(entries(protectedFiles), entries(original.tree), 'protected tree changed');
  const added = candidate.tree.filter(e => e.path === 'candidate.txt');
  assert.equal(added.length, 1);
  assert.equal(added[0].type, 'blob');
  assert.equal(added[0].mode, '100644');
  assert.ok(added[0].size > 0 && added[0].size <= 128);
  return head.tree.sha;
}
