/**
 * Proof of who is asking, for the service's paid endpoints.
 *
 * The stores are not components, so they cannot call Clerk's `useAuth`
 * themselves. The root layout hands the token getter over here instead.
 */

type TokenGetter = () => Promise<string | null>;

let getter: TokenGetter | undefined;

export function setTokenGetter(next: TokenGetter): void {
  getter = next;
}

/** The `Authorization` header, or nothing when there is no session. */
export async function authHeaders(): Promise<Record<string, string>> {
  const token = await getter?.();
  return token ? { Authorization: `Bearer ${token}` } : {};
}
