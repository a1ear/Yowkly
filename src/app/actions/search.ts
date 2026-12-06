'use server';
import { headers } from 'next/headers';
import { userClient } from '@/lib/supabase/clients';
import { rateLimit } from '@/lib/rate-limit';
import { quickSearchTemplates, searchCreators, type QuickTemplate } from '@/lib/data/public';

export type QuickResults = {
  templates: QuickTemplate[];
  creators: { username: string; display_name: string; avatar_path: string | null }[];
};

/** Live results for the header search panel. Public data only, read fresh (not cached) and rate-limited. */
export async function quickSearch(q: string): Promise<QuickResults> {
  const term = typeof q === 'string' ? q.trim().slice(0, 80) : '';
  const none: QuickResults = { templates: [], creators: [] };
  if (term.replace(/^@/, '').length < 2) return none;
  // Throttled per person (or per IP when signed out); over the limit the panel just shows no results.
  const { data } = await (await userClient()).auth.getClaims();
  const h = await headers();
  const key = data?.claims?.sub ?? `ip:${h.get('x-forwarded-for')?.split(',')[0]?.trim() || h.get('x-real-ip') || 'unknown'}`;
  if (!(await rateLimit('search', key)).ok) return none;
  const [templates, creators] = await Promise.all([
    quickSearchTemplates(term, 5).catch(() => []),
    searchCreators(term, 4, 0).catch(() => []),
  ]);
  return { templates, creators: creators.map(({ username, display_name, avatar_path }) => ({ username, display_name, avatar_path })) };
}
