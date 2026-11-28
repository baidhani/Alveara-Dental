# ALV-N027 Slice 2: real-browser visual matrix (fixed before the slice's code)

Each page is checked in a real browser in **both themes**, at **1280 px**, **390 px** and **200 % zoom** (1280 px window at 2x zoom), with axe and measured
contrast for the named elements. The list is fixed by this first slice-2 commit; it is not changed to fit the results.

| # | Page | Slice 2 items checked there |
|---|---|---|
| 1 | Sign-in | S2-01 controls and buttons; S2-12 narrow width |
| 2 | Setup page after setup ("already set up") | S2-03 "Go to sign in" link contrast (U-044) |
| 3 | Dashboard, with the Practice Owner notice and an urgent notification banner | S2-02 banner tokens (F-168); S2-03 notice link (U-044); S2-12 menu (F-161) |
| 4 | Notifications | S2-02 toggles and buttons (F-139, F-167) |
| 5 | Practice Configuration: Practice tab, then Locations with Add location | S2-08 read-only fields (F-019); S2-09 scroll and focus (F-020) |
| 6 | Import a patient | S2-04 file input (U-028); S2-05 empty boxes and message, existing-patient link (U-035) |
| 7 | Patient workspace with the export buttons | S2-10 tab pattern (D-02); S2-05 export status (U-035); S2-01 controls |
| 8 | Billing: Record a payment with "Choose which charges this pays", and a receipt replacement form | S2-06 money boxes (U-014) and `alv-dx__field` (U-013); S2-07 busy pattern |
| 9 | Permission matrix | S2-11 sticky header, caption, non-default marks (F-213, F-215) |
| 10 | Security Administration: Users list and User details | S2-01 buttons and selects; S2-07 busy pattern |

F-162 and F-163 (S2-13) are re-checked on pages 1, 3 and 7 at 390 px and 200 %; they are fixed only if they reproduce.
