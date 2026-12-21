import assert from 'node:assert/strict';

export function validate(base, head, original, candidate) {
  assert.deepEqual(head.parents.map(p => p.sha), [base.sha], 'wrong parent');
  for (const [commit, listing] of [[base, original], [head, candidate]]) {
    assert.equal(listing.truncated, false, 'incomplete tree');
    assert.equal(listing.sha, commit.tree.sha);
    assert.ok(listing.tree.some(e => e.path === '.github' && e.type === 'tree' && e.mode === '040000'));
  }
  const entries = (list) => list.map(({path, mode, type, sha}) => [path, mode, type, sha]);
  // Only the manifest is untrusted in this disposable npm lifecycle experiment.
  const other = t => entries(t.tree.filter(e => e.path !== 'package.json'));
  assert.deepEqual(other(candidate), other(original), 'protected tree changed');
  const manifest = listing => {
    const files = listing.tree.filter(e => e.path === 'package.json');
    assert.equal(files.length, 1);
    const [file] = files;
    assert.equal(file.type,'blob');
    assert.equal(file.mode,'100644');
    assert.ok(file.size > 0 && file.size <= 262144);
    return file.sha;
  };
  assert.notEqual(manifest(original), manifest(candidate));
  return head.tree.sha;
}

export function checkTarget(expected, actual) {
  assert.equal(actual, expected, 'target moved before PR creation');
}
