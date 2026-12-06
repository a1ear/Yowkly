import 'server-only';
import { publicEnv } from '@/lib/env';

export const OAUTH_PROVIDERS = ['github', 'google'] as const;
export type OAuthProvider = (typeof OAUTH_PROVIDERS)[number];

/**
 * Which social sign-ins are switched on in Supabase (Auth → Providers). Supabase's
 * public settings endpoint says so; we only show those buttons, so nobody lands on
 * Supabase's raw "provider is not enabled" error. Cached for 5 minutes. Returns null
 * when Supabase can't be reached: the answer is unknown, not "none".
 */
export async function enabledOAuthProviders(): Promise<OAuthProvider[] | null> {
  try {
    const res = await fetch(`${publicEnv.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/settings`, {
      headers: { apikey: publicEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY },
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { external?: Record<string, boolean> };
    return OAUTH_PROVIDERS.filter((p) => body.external?.[p] === true);
  } catch {
    return null;
  }
}
