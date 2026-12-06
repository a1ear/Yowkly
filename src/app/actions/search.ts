'use server';
import { quickSearchTemplates, searchCreators, type QuickTemplate } from '@/lib/data/public';

export type QuickResults = {
  templates: QuickTemplate[];
  creators: { username: string; display_name: string; avatar_path: string | null }[];
};

/** Live results for the header search panel. Public data only, through the cached public client. */
export async function quickSearch(q: string): Promise<QuickResults> {
  const term = typeof q === 'string' ? q.trim().slice(0, 80) : '';
  if (term.replace(/^@/, '').length < 2) return { templates: [], creators: [] };
  const [templates, creators] = await Promise.all([
    quickSearchTemplates(term, 5).catch(() => []),
    searchCreators(term, 4).catch(() => []),
  ]);
  return { templates, creators: creators.map(({ username, display_name, avatar_path }) => ({ username, display_name, avatar_path })) };
}
