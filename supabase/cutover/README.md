# Rejection Review v2: the switch

Needs migrations `rr_v2_p1_07_cutover_ready_20261223` and `rr_v2_p2_08_product_manager_20261224`, and the matching `rr-notify`. Until the switch is moved, nothing changes for anyone.
Each step needs Tarek's go-ahead. Staging and prod share the database, so the switch moves both.

| Step | Run as a migration | Effect |
|---|---|---|
| Rehearse | `SELECT fn_rr_set_mode('rehearsal', 'why');` | Dummy lots only, but decisions change the lot. Emails still go to the test user only. |
| Go live | `go_live.sql` | Checks that the Product Manager and Commercial lists have people, turns on the saved lists and sends every new rejection to the new review, with emails to the real people. |
| Switch off | `SELECT fn_rr_set_mode('test', 'why');` | New rejections use the earlier flow. Lots already open in the new review finish there. |

Before going live: the prod page must have `rejection.js`, `rejection_v2.js` and `REJECT_V2_ENABLED=true` (it stays hidden until the switch),
no lot should be mid-save, and `scripts/check-auth-invariants.sh` must pass. Lots already waiting in the earlier flow finish there.
