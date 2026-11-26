# S53 publish check (dotnet publish src/Alveara.Api -c Release, commit 23435be)

- `QRCoder.dll`: present
- `System.Drawing.Common.dll`: present
- `Microsoft.Win32.SystemEvents.dll`: present
- `zxing.dll`: absent

Any zxing file in the published output: 0

## System.Drawing usage in src/Alveara.Api (19.1c)

`grep -rn 'System.Drawing' src/Alveara.Api --include=*.cs`: 0 matches


## Published output compared with base `e9718ba` (same command, `src` and `build` exported with `git archive`)

- files before: 70, after: 76
- new files: `Microsoft.Win32.SystemEvents.dll`, `QRCoder.dll`, `System.Drawing.Common.dll`, `runtimes/unix/lib/net6.0/System.Drawing.Common.dll`, `runtimes/win/lib/net6.0/Microsoft.Win32.SystemEvents.dll`, `runtimes/win/lib/net6.0/System.Drawing.Common.dll`, `wwwroot/assets/dentalkeep-logo-DnEABs3P.svg`, `wwwroot/assets/index-Ccb2MwhM.css`, `wwwroot/assets/index-MRhr7sEH.js`
- removed files: wwwroot/assets/dentalkeep-logo-CBF1_Ovq.svg, wwwroot/assets/index-BeiWcCtE.js, wwwroot/assets/index-DrAdzzu9.css
- **only new files are the three approved DLLs: False**

### Classification of every difference (the automated line above is literal; read it with this)

| Difference | What it is | Verified by |
|---|---|---|
| `QRCoder.dll`, `System.Drawing.Common.dll`, `Microsoft.Win32.SystemEvents.dll` | the three approved DLLs | present (above) |
| `runtimes/unix/lib/net6.0/System.Drawing.Common.dll`, `runtimes/win/lib/net6.0/System.Drawing.Common.dll`, `runtimes/win/lib/net6.0/Microsoft.Win32.SystemEvents.dll` | runtime-specific assets of the **same two approved packages**, copied by the publish from their `runtimes/` folders; no new package | `cmp` byte-identical with the same paths in the NuGet cache (`system.drawing.common/6.0.0`, `microsoft.win32.systemevents/6.0.0`) |
| `wwwroot/assets/index-*.js`, `index-*.css` (new names; the old names removed) | the client bundle, renamed by content hash because the client changed (slices 2 and 3) | expected Vite behaviour |
| `wwwroot/assets/dentalkeep-logo-*.svg` (new name; old removed) | same logo; the base copy came from `git archive` with CRLF line endings, so its content hash differs | identical after removing `\r` |

No `zxing` file, and no other new DLL, is in the published output.

**Disclosure:** S53 (R13 text) says the published build's only new files are the three DLLs. Read literally, the three `runtimes/` copies are additional files. They belong to the two approved transitive packages and are byte-identical with those packages' own files, so the four-package boundary holds. The literal wording did not foresee them.
