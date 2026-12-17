import { expect } from "@playwright/test";
import type { Page, Request } from "@playwright/test";

/**
 * ALV-N028 R9: the walkthroughs run the dev client under React StrictMode, which mounts a page's load effect twice, so its data is
 * requested twice before either answer arrives and the second answer resets anything typed after the first (Window 1 R8; the
 * production build requests once). Runs `navigate` (which must end on something the loaded page shows) while watching the GET
 * requests to `pathname`, then returns only when at least one such request has started, every one it saw start has finished or
 * failed, and the page has rendered twice since. It never types, retries or changes a timeout: callers type and assert after it.
 *
 * ALV-N028 R15: requests are tracked as individual objects. A request that began before the listeners were installed (an earlier
 * page's load finishing, or being cancelled by the navigation) is ignored; only a request seen starting can hold readiness back,
 * and it does until it ends. (R14 Window 1: aggregate counters read "3 of 2 finished" when such an earlier request ended.)
 */
export async function afterLoadsSettle(target: Page, pathname: string, navigate: () => Promise<unknown>) {
  const pending = new Set<Request>();
  let seen = 0;
  const isLoad = (r: Request) => r.method() === "GET" && new URL(r.url()).pathname === pathname;
  const onStart = (r: Request) => { if (isLoad(r)) { pending.add(r); seen++; } };
  const onEnd = (r: Request) => { pending.delete(r); };   // a request not seen starting is not in the set: deleting it changes nothing
  target.on("request", onStart);
  target.on("requestfinished", onEnd);
  target.on("requestfailed", onEnd);
  try {
    await navigate();
    await expect.poll(() => (seen === 0 ? "no load started" : pending.size === 0 ? "settled" : `${pending.size} of ${seen} still loading`), { message: `loads of ${pathname}` }).toBe("settled");
    await target.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
  } finally {
    target.off("request", onStart);
    target.off("requestfinished", onEnd);
    target.off("requestfailed", onEnd);
  }
}
