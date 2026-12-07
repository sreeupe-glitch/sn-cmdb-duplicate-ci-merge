const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../src/DuplicateCiMerger');
const data = require('../data/sample_cmdb.json');

test('junk serials are ignored', () => {
  for (const s of ['', 'N/A', 'To be filled by O.E.M.', '0']) assert.equal(M.normSerial(s), '');
  assert.equal(M.normSerial(' ABC123 '), 'abc123');
});

test('serial match groups across different names; name match only without serial', () => {
  const sets = M.findDuplicateSets(data.cis).map((s) => s.key).sort();
  assert.deepEqual(sets, ['name:store0042-pos01', 'serial:sn-1001']);
});

test('survivor has most relationships', () => {
  const p = M.plan(data.cis, data.rels);
  const serialSet = p.merges.find((m) => m.key === 'serial:sn-1001');
  assert.equal(serialSet.survivor, 'ci1');
  assert.deepEqual(serialSet.duplicates, ['ci2']);
});

test('relationships are re-pointed, never lost; duplicates and self-links removed', () => {
  const p = M.plan(data.cis, data.rels);
  // r3: ci2 -> app1 duplicates existing r1 (ci1 -> app1) => delete
  assert.ok(p.relationshipDeletes.includes('r3'));
  // r4: ci2 -> app2 is unique => re-pointed to ci1
  assert.deepEqual(p.relationshipUpdates.find((u) => u.sys_id === 'r4'), { sys_id: 'r4', parent: 'ci1', child: 'app2' });
  // every relationship touching a loser is either updated or deleted
  const losers = new Set(p.retire);
  const touched = data.rels.filter((r) => losers.has(r.parent) || losers.has(r.child)).map((r) => r.sys_id).sort();
  const handled = [...p.relationshipUpdates.map((u) => u.sys_id), ...p.relationshipDeletes].sort();
  assert.deepEqual(handled, touched);
});

test('no duplicates means empty plan', () => {
  const p = M.plan([{ sys_id: 'a', name: 'x', serial_number: '1' }, { sys_id: 'b', name: 'y', serial_number: '2' }], []);
  assert.deepEqual(p, { merges: [], relationshipUpdates: [], relationshipDeletes: [], retire: [] });
});
