/**
 * DuplicateCiMerger
 *
 * Representative portfolio project (clean-room, synthetic data). Not production code from any employer or client.
 *
 * Finds duplicate computer CIs (same serial number, or same normalized name when serial is
 * missing), picks a survivor, and produces a merge plan that re-points relationships so no
 * relationship is lost. The plan is data: a fix script applies it only when dryRun = false.
 *
 * ES5 for use as a ServiceNow Script Include and in Node tests.
 */
var DuplicateCiMerger = (function () {
    'use strict';

    var JUNK_SERIALS = ['', 'none', 'n/a', 'na', 'unknown', 'to be filled by o.e.m.', 'default string', '0', '00000000'];

    function normSerial(s) {
        var v = String(s || '').trim().toLowerCase();
        return JUNK_SERIALS.indexOf(v) === -1 ? v : '';
    }
    function normName(n) {
        return String(n || '').trim().toLowerCase().split('.')[0];
    }

    /** Group CIs into duplicate sets. Serial match wins; name match only for CIs without a usable serial. */
    function findDuplicateSets(cis) {
        var bySerial = {}, byName = {}, sets = [], k;
        cis.forEach(function (ci) {
            var s = normSerial(ci.serial_number);
            if (s) { (bySerial[s] = bySerial[s] || []).push(ci); }
            else { (byName[normName(ci.name)] = byName[normName(ci.name)] || []).push(ci); }
        });
        for (k in bySerial) { if (bySerial[k].length > 1) { sets.push({ key: 'serial:' + k, cis: bySerial[k] }); } }
        for (k in byName) { if (k && byName[k].length > 1) { sets.push({ key: 'name:' + k, cis: byName[k] }); } }
        return sets;
    }

    /**
     * Survivor = record with the most relationships, then most recently discovered,
     * then oldest created (stable tie-break).
     */
    function pickSurvivor(set, relCount) {
        return set.cis.slice().sort(function (a, b) {
            var ra = relCount[a.sys_id] || 0, rb = relCount[b.sys_id] || 0;
            if (rb !== ra) { return rb - ra; }
            var da = Date.parse(a.last_discovered || 0) || 0, db = Date.parse(b.last_discovered || 0) || 0;
            if (db !== da) { return db - da; }
            return (Date.parse(a.sys_created_on) || 0) - (Date.parse(b.sys_created_on) || 0);
        })[0];
    }

    /**
     * @param {Array} cis computer CIs {sys_id,name,serial_number,last_discovered,sys_created_on}
     * @param {Array} rels relationships {sys_id,parent,child,type}
     * @returns {{merges:Array, relationshipUpdates:Array, relationshipDeletes:Array, retire:Array}}
     */
    function plan(cis, rels) {
        var relCount = {};
        rels.forEach(function (r) {
            relCount[r.parent] = (relCount[r.parent] || 0) + 1;
            relCount[r.child] = (relCount[r.child] || 0) + 1;
        });
        var out = { merges: [], relationshipUpdates: [], relationshipDeletes: [], retire: [] };
        var existing = {};
        rels.forEach(function (r) { existing[r.parent + '|' + r.child + '|' + r.type] = true; });

        findDuplicateSets(cis).forEach(function (set) {
            var survivor = pickSurvivor(set, relCount);
            var losers = set.cis.filter(function (c) { return c.sys_id !== survivor.sys_id; });
            out.merges.push({ key: set.key, survivor: survivor.sys_id, duplicates: losers.map(function (c) { return c.sys_id; }) });
            losers.forEach(function (loser) {
                rels.forEach(function (r) {
                    if (r.parent !== loser.sys_id && r.child !== loser.sys_id) { return; }
                    var p = r.parent === loser.sys_id ? survivor.sys_id : r.parent;
                    var c = r.child === loser.sys_id ? survivor.sys_id : r.child;
                    var sig = p + '|' + c + '|' + r.type;
                    if (p === c || existing[sig]) {
                        out.relationshipDeletes.push(r.sys_id); // would duplicate or self-reference
                    } else {
                        existing[sig] = true;
                        out.relationshipUpdates.push({ sys_id: r.sys_id, parent: p, child: c });
                    }
                });
                out.retire.push(loser.sys_id);
            });
        });
        return out;
    }

    return { plan: plan, findDuplicateSets: findDuplicateSets, pickSurvivor: pickSurvivor, normSerial: normSerial };
})();

if (typeof module !== 'undefined' && module.exports) { module.exports = DuplicateCiMerger; }
