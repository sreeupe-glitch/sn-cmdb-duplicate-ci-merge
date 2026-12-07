/**
 * Fix Script: Merge duplicate computer CIs (dry run by default)
 * Representative portfolio code for a personal developer instance. Run in a sub-production
 * instance first, review the logged plan, take a backup, then set DRY_RUN = false.
 *
 * Retired duplicates are set to install_status = 7 (Retired) rather than deleted, so the
 * merge can be audited and reversed.
 */
var DRY_RUN = true;
var BATCH_LIMIT = 5000;

var cis = [];
var ci = new GlideRecord('cmdb_ci_computer');
ci.addQuery('install_status', '!=', 7);
ci.setLimit(BATCH_LIMIT);
ci.query();
while (ci.next()) {
    cis.push({ sys_id: ci.getUniqueValue(), name: ci.getValue('name'), serial_number: ci.getValue('serial_number'),
        last_discovered: ci.getValue('last_discovered'), sys_created_on: ci.getValue('sys_created_on') });
}

var ids = cis.map(function (c) { return c.sys_id; }).join(',');
var rels = [];
var rel = new GlideRecord('cmdb_rel_ci');
rel.addEncodedQuery('parentIN' + ids + '^ORchildIN' + ids);
rel.query();
while (rel.next()) {
    rels.push({ sys_id: rel.getUniqueValue(), parent: rel.getValue('parent'), child: rel.getValue('child'), type: rel.getValue('type') });
}

var plan = DuplicateCiMerger.plan(cis, rels);
gs.info('[CI merge] sets=' + plan.merges.length + ' relUpdates=' + plan.relationshipUpdates.length +
    ' relDeletes=' + plan.relationshipDeletes.length + ' retire=' + plan.retire.length + ' dryRun=' + DRY_RUN);

if (!DRY_RUN) {
    plan.relationshipUpdates.forEach(function (u) {
        var r = new GlideRecord('cmdb_rel_ci');
        if (r.get(u.sys_id)) { r.setValue('parent', u.parent); r.setValue('child', u.child); r.update(); }
    });
    plan.relationshipDeletes.forEach(function (id) {
        var r = new GlideRecord('cmdb_rel_ci');
        if (r.get(id)) { r.deleteRecord(); }
    });
    plan.retire.forEach(function (id) {
        var c = new GlideRecord('cmdb_ci_computer');
        if (c.get(id)) {
            c.setValue('install_status', 7);
            c.setValue('comments', 'Retired as duplicate by CI merge fix script');
            c.update();
        }
    });
}
