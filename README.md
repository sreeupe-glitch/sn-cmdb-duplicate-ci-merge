# sn-cmdb-duplicate-ci-merge

Dry-run-first fix script that merges duplicate computer CIs and re-points relationships so none are lost.

> **Representative portfolio project.** Written independently on a personal developer instance using synthetic data. It is not, and does not contain, code, data, configuration or documents from any employer, client or vendor.

## Business problem
When two discovery sources disagree, the CMDB fills with duplicate computers and relationships split across them, so impact analysis is wrong. This plan finds duplicates by serial number (ignoring junk serials) or normalized name, picks a survivor, re-points every relationship from the duplicates, drops relationships that would become duplicates or self-links, and retires rather than deletes the extra CIs.

## What this demonstrates
CMDB data model, relationship integrity, safe bulk-change practice (dry run, retire not delete), ITOM data-quality thinking.

## Tech stack
ServiceNow (Script Includes, GlideRecord/GlideAggregate, Flow Designer / IntegrationHub, Scripted REST where relevant), JavaScript (ES5 for platform compatibility), Node.js 20+ built-in test runner, GitHub Actions.

## Architecture
```mermaid
flowchart LR
  C[(cmdb_ci_computer)] --> P[DuplicateCiMerger.plan]
  R[(cmdb_rel_ci)] --> P
  P --> M[merge plan]
  M -->|DRY_RUN = true| L[log counts for review]
  M -->|DRY_RUN = false| U[re-point / delete rels,<br/>retire duplicates]
```

## Repository layout
| Path | What it is |
|---|---|
| `src/DuplicateCiMerger.js` | Duplicate detection, survivor selection, merge plan (ES5). |
| `servicenow/fix_merge_duplicate_computers.js` | Fix script; `DRY_RUN = true` by default. |
| `data/sample_cmdb.json` | Synthetic CIs and relationships. |
| `test/merger.test.js` | 5 unit tests, including "no relationship is lost". |

## Run locally
```bash
git clone https://github.com/sreeupe-glitch/sn-cmdb-duplicate-ci-merge.git
cd sn-cmdb-duplicate-ci-merge
npm test        # no dependencies to install
npm run check   # syntax check, including the ServiceNow scripts
```

## Use on a ServiceNow developer instance
1. Create a scoped app (or use Studio) on a personal developer instance.
2. Create a Script Include from the file in `src/`, keeping the same name.
3. Add the script(s) in `servicenow/` as described in each file's header.
4. Try it with the synthetic data in `data/`.

## Sample output
```
[CI merge] sets=2 relUpdates=1 relDeletes=2 retire=2 dryRun=true
```
(plan for `data/sample_cmdb.json`)

## Security considerations
- Dry run by default; duplicates are retired (install_status 7) with a comment, not deleted, so changes can be audited.
- Run in sub-production first and back up `cmdb_rel_ci` before applying.
- The long-term fix is IRE identification rules; this script is for clean-up.

## Limitations and next steps
- Processes up to 5,000 computers per run.
- Does not merge attribute values between records; survivor keeps its own values.
- Next: use CMDB Data Manager / IRE reconciliation rules, and add a CSDM-aware report.

## License
MIT. See [LICENSE](LICENSE).
