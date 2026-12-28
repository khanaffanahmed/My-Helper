import { FEATURES } from '../public/features/config.js';
import { handleAccount, requireSession } from './auth.js';
import { HttpError, json, notFound } from './lib.js';

/** sw.js gets the deployed version (so phones pick up updates) and the enabled features (so they are cached). */
async function serviceWorker(request, env) {
  const asset = await env.ASSETS.fetch(new URL('/sw.js', request.url));
  const source = (await asset.text())
    .replace('__VERSION__', env.CF_VERSION_METADATA.id)
    .replace('__FEATURES__', JSON.stringify(FEATURES));
  return new Response(source, {
    headers: { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-cache' },
  });
}

async function api(request, env, url) {
  const origin = request.headers.get('Origin');
  if (origin && origin !== url.origin) throw new HttpError(403, 'Request not allowed.');

  const [section, ...path] = url.pathname.slice('/api/'.length).split('/').filter(Boolean);
  if (section === 'account') return handleAccount(request, env, path);
  if (!FEATURES.includes(section)) throw notFound();

  const { userId } = await requireSession(request, env);
  const { default: handle } = await import(`../public/features/${section}/routes.js`);
  return handle({ request, url, db: env.DB, userId, path });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/sw.js') return serviceWorker(request, env);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);

    try {
      return await api(request, env, url);
    } catch (error) {
      if (error instanceof HttpError) return json({ error: error.message }, error.status);
      console.error(error);
      return json({ error: 'Something went wrong. Please try again.' }, 500);
    }
  },
};
