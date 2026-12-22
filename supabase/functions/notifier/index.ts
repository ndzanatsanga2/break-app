// Notifications : la base signale un message ou un appel, cette fonction prévient les appareils concernés.
// Le contenu est chiffré pour chaque appareil ; le service du navigateur (Google, Apple, Mozilla) ne le lit pas.
import webpush from 'npm:web-push@3.6.7';
import { createClient } from 'npm:@supabase/supabase-js@2.121.0';

const env = (k: string) => (Deno.env.get(k) ?? '').trim();
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Max-Age': '86400' };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
type Config = { public_key: string; private_key: string; hook: string };
let config: Config | null = null;
async function load(): Promise<Config> {
  if (config) return config;
  let { data, error } = await db.rpc('push_config').single(); if (error) throw error;
  if (!(data as Config).public_key) { // premier lancement : la base garde les premières clés reçues
    const k = webpush.generateVAPIDKeys();
    ({ data, error } = await db.rpc('push_config', { p_public: k.publicKey, p_private: k.privateKey }).single()); if (error) throw error;
  }
  return config = data as Config;
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  try {
    const c = await load(), b = await req.json().catch(() => ({}));
    if (b.action === 'key') return json({ key: c.public_key });
    if (req.headers.get('x-hook') !== c.hook) return json({ message: 'Refusé' }, 403);
    const { data, error } = await db.rpc('push_targets', { p_kind: b.kind, p_id: b.id }); if (error) throw error;
    const gone: string[] = [], call = b.kind === 'call'; let sent = 0;
    await Promise.all((data ?? []).map(async (t: Record<string, string>) => {
      try {
        const d = webpush.generateRequestDetails({ endpoint: t.endpoint, keys: { p256dh: t.p256dh, auth: t.auth } },
          JSON.stringify({ kind: b.kind, title: t.title, body: t.body, tag: t.tag, url: t.url, icon: t.icon }),
          { vapidDetails: { subject: 'https://break-app-vert.vercel.app', publicKey: c.public_key, privateKey: c.private_key }, TTL: call ? 40 : 86400, urgency: 'high' });
        const r = await fetch(d.endpoint, { method: 'POST', headers: d.headers as HeadersInit, body: d.body, redirect: 'error', signal: AbortSignal.timeout(10000) });
        if (r.ok) sent++; else { if (r.status === 404 || r.status === 410) gone.push(t.endpoint); console.error('envoi', r.status, new URL(t.endpoint).host, (await r.text()).slice(0, 200)); }
      } catch (e) { console.error('envoi', (e as Error).message); }
    }));
    if (gone.length) await db.rpc('forget_push', { p_endpoints: gone });
    return json({ sent, gone: gone.length });
  } catch (e) { console.error('notifier', (e as Error)?.message ?? e); return json({ message: 'Erreur des notifications' }, 500); }
});
