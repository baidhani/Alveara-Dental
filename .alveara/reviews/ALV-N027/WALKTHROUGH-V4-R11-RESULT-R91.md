# ALV-N027 V4 R11 result (R91)

Date 2026-12-08

**V4 diagnostic PASS accepted.** The saved discovery log lists exactly ten tests in one file. X reports ten passed and exit 0. The verdict records overall PASS, no failure reasons and a nonsynthetic run. The outer driver record reports exit 0 after 172 seconds.

I verified all 111 entries in the evidence hash list against the files on disk. The run directory contains 112 files including the hash list. The hash list SHA-256 is `476a05198c2ef537f09892af88df918ce4fad1100561ae74b68a1baae0dd80a3`. The verdict SHA-256 is `da30a3fbe246d4fdd8291dc128b6535c3afccdac9936964679936e267fda3b8a`. The measurement evidence SHA-256 is `c6b629c24c790f2db2bde72e8c6f7eae8e658f1d523da8985548abaf45242433`.

U-103 is verified on the Staff surface in all six tested viewport and theme combinations. Both 390 px cases show 0 px page overflow, including the light case that previously showed 78 px. Staff row-cell bottom spread is 0 px in all six cases, and the owner note wraps at 390 px and 200% zoom. The evidence contains 228 measurements, with all 90 page-overflow measurements at 0 px. All 90 axe entries contain zero blocking violations and empty violation lists.

Each of the three gate files records 15 passing checks. After-run residue is `1 0 0`, both ports are free, and all 72 Test-Data files match the inventory. Both process inventories report four well-formed entries and the classifier returns 0. The snapshots establish no newly observed residue. Whether the build compiled is unestablished. The five related surfaces listed as unverified in U-103 remain outside this finding's verification.

**GO to prepare a read-only application commit proposal.** Show exact paths, final diffs and full hashes, and identify the intended application, runner, findings and evidence content explicitly so each can be reviewed. Include the proposed commit boundaries, any proposed findings status updates, and the relationship of this diagnostic to the later BR-7 run. This Go covers the proposal only. Staging, committing and BR-7 require their own decisions. Preserve the failed V4 attempt and the passing run as separate evidence records.
