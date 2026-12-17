import { defineConfig, devices } from "@playwright/test";

/**
 * ALV-N019: config for the accumulated chain (scripts/Invoke-AccumulatedChain.ps1). The runner starts the real API on its own throw-away database
 * and then runs this config, which starts the Vite dev server (proxying /api to that API). Serial, one worker, because later stages build on earlier ones.
 * CHAIN_OUT is the run's evidence folder; the JSON report there is what scripts/chain/Build-ChainEvidence.mjs turns into the evidence file.
 * U-096 (owner approval 2026-12-13): the dev server listens on IPv4 loopback only and the browser opens exactly that address. With "localhost" the browser tried
 * [::1] and 127.0.0.1 while the server listened on [::1] only, so a rare unanswered IPv6 connect failed the request instead of falling back. A mitigation verified by
 * testing; why that IPv6 connect went unanswered is not established (docs/stabilization/UNASSIGNED_FINDINGS.md, U-096).
 */
const ORIGIN = "http://127.0.0.1:5173";
const out = process.env.CHAIN_OUT ?? "chain-output";

// U-096 Option A (owner decision 2026-12-13, after G9 qualifying run 1 failed on a dev-server module connection timeout): the runner builds the client from the
// committed tree into the run folder (CHAIN_CLIENT_DIST) and the chain is served that build by `vite preview` - a few bundled files instead of ~345 dev modules
// per page load, as deployed. Same address, same /api proxy to the chain API (vite preview uses server.proxy from vite.config.ts). Without CHAIN_CLIENT_DIST
// (an ad-hoc run outside the runner) the dev server is used. CHAIN_CLIENT_MODE tells the specs which client they are looking at.
const dist = process.env.CHAIN_CLIENT_DIST;
process.env.CHAIN_CLIENT_MODE = dist ? "built" : "dev";
const serve = dist
  ? `npx vite preview --port 5173 --strictPort --host 127.0.0.1 --outDir "${dist}"`
  : "npm run dev -- --port 5173 --host 127.0.0.1";

export default defineConfig({
  testDir: "./chain",
  testMatch: "stage-*.spec.ts",
  fullyParallel: false,
  workers: 1,
  reporter: [["list"], ["json", { outputFile: `${out}/playwright-report.json` }]],
  outputDir: `${out}/playwright-artifacts`,
  use: { baseURL: ORIGIN, trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: serve,
    url: ORIGIN,
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
