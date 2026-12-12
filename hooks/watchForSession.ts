import type { useClerk } from "@clerk/expo";

const EVERY_MS = 3000;
const MAX_CHECKS = 60;

let timer: ReturnType<typeof setInterval> | undefined;

/**
 * Sign the app in as soon as Clerk holds a session, however the browser ends.
 *
 * In Expo Go on Android (SDK 58) the Google browser does not always report
 * back: the sign-in completes on Clerk's side, the SSO call never resolves, and
 * only a restart showed it. So ask Clerk directly. A module-level timer, so it
 * outlives the sign-in screen that started it.
 */
export function watchForSession(clerk: ReturnType<typeof useClerk>): void {
  clearInterval(timer);
  let checks = 0;
  let asking = false;

  timer = setInterval(async () => {
    if (clerk.session || ++checks > MAX_CHECKS) return clearInterval(timer);
    if (asking) return;
    asking = true;

    try {
      await clerk.client?.reload();
      const session = clerk.client?.sessions.find((candidate) => candidate.status === "active");
      if (session) {
        clearInterval(timer);
        await clerk.setActive({ session: session.id });
      }
    } catch (error) {
      console.warn("[stylist] could not check for a session:", error);
    } finally {
      asking = false;
    }
  }, EVERY_MS);
}
