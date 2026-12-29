// Notifications : la base signale un message ou un appel, cette fonction prévient les appareils concernés.
// Le contenu est chiffré pour chaque appareil ; le service du navigateur (Google, Apple, Mozilla) ne le lit pas.
import webpush from 'npm:web-push@3.6.7';
import { createClient } from 'npm:@supabase/supabase-js@2.121.0';

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void };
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
// Jeton glissé dans la notification chiffrée : autorise cet appareil à répondre dans cette discussion pendant 24 heures.
const enc = new TextEncoder(), b64 = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const mac = async (hook: string, text: string) => b64(await crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', enc.encode('reponse:' + hook), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), enc.encode(text)));
const seal = async (hook: string, user: string, conv: string) => { const t = `${user}.${conv}.${Math.floor(Date.now() / 1000) + 86400}`; return t + '.' + await mac(hook, t); };
async function unseal(hook: string, token: unknown) {
  const [user, conv, exp, sig, more] = String(token ?? '').split('.'); if (!sig || more !== undefined || Number(exp) < Date.now() / 1000) return null;
  const good = await mac(hook, `${user}.${conv}.${exp}`); let d = good.length ^ sig.length; for (let i = 0; i < good.length; i++) d |= good.charCodeAt(i) ^ (sig.charCodeAt(i) || 0);
  return d === 0 ? { user, conv } : null;
}
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

// Envoie une notification à chaque appareil concerné ; renvoie le nombre d'appareils encore à prévenir.
async function send(c: Config, kind: string, id: string, after = ''): Promise<{ sent: number; gone: number }> {
  const { data, error } = kind === 'pause' ? await db.rpc('pause_targets', { p_id: id, p_after: after }) : kind === 'order' ? await db.rpc('order_targets', { p_id: id }) : await db.rpc('push_targets', { p_kind: kind, p_id: id }); if (error) throw error;
  const gone: string[] = []; let sent = 0;
  await Promise.all((data ?? []).map(async (t: Record<string, string>) => {
    try {
      const d = webpush.generateRequestDetails({ endpoint: t.endpoint, keys: { p256dh: t.p256dh, auth: t.auth } },
        JSON.stringify({ ...(t.ek && t.wrapped ? { pre: t.pre, mid: t.mid, conv: t.conversation_id, from: t.sender_id, ek: t.ek, wrapped: t.wrapped, by: t.by_device, by_pub: t.by_pub, ...((t.enc ?? '').length <= 2200 && t.enc ? { enc: t.enc } : {}) } : {}), kind, title: t.title, body: t.body, tag: t.tag, url: t.url, icon: t.icon, ...(kind === 'missed' || kind === 'pause' || kind === 'order' ? {} : { token: await seal(c.hook, t.user_id, t.conversation_id) }) }),
        { vapidDetails: { subject: 'https://break-app-vert.vercel.app', publicKey: c.public_key, privateKey: c.private_key }, TTL: kind === 'call' ? 15 : kind === 'pause' ? 21600 : 86400, urgency: 'high' });
      const r = await fetch(d.endpoint, { method: 'POST', headers: d.headers as HeadersInit, body: d.body, redirect: 'error', signal: AbortSignal.timeout(10000) });
      if (r.ok) sent++; else { if (r.status === 404 || r.status === 410) gone.push(t.endpoint); console.error('envoi', r.status, new URL(t.endpoint).host, (await r.text()).slice(0, 200)); }
    } catch (e) { console.error('envoi', (e as Error).message); }
  }));
  if (gone.length) await db.rpc('forget_push', { p_endpoints: gone });
  // La pause concerne tout le monde : on avance par lots de 500 appareils.
  if (kind === 'pause' && (data ?? []).length === 500) { const more = await send(c, kind, id, data![499].endpoint); return { sent: sent + more.sent, gone: gone.length + more.gone }; }
  return { sent, gone: gone.length };
}
// Un appel sonne plusieurs fois, tant que personne n'a répondu, refusé ou raccroché.
async function ring(c: Config, id: string) { for (let k = 0; k < 4; k++) { await new Promise(ok => setTimeout(ok, 9000)); if (!(await send(c, 'call', id)).sent) return; } }

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  try {
    const c = await load(), b = await req.json().catch(() => ({}));
    if (b.action === 'key') return json({ key: c.public_key });
    if (['reply', 'read', 'decline'].includes(b.action)) {
      const t = await unseal(c.hook, b.token); if (!t) return json({ message: 'Notification expirée' }, 403);
      if (b.action === 'decline') { if (!UUID.test(b.call ?? '')) return json({ message: 'Appel inconnu' }, 400); const { error } = await db.rpc('decline_push', { p_user: t.user, p_call: b.call }); if (error) throw error; return json({ ok: true }); }
      // Discussion chiffrée : l'appareil envoie le texte déjà chiffré (enc) et la clé utilisée (ek).
      const enc = b.action === 'reply' && /^[A-Za-z0-9_-]{20,45000}$/.test(b.enc ?? '') && UUID.test(b.ek ?? '') ? b.enc : null, text = b.action === 'reply' && !enc ? String(b.text ?? '').trim() : '';
      if (b.action === 'reply' && ((!text && !enc) || text.length > 8000 || !UUID.test(b.id ?? ''))) return json({ message: 'Réponse refusée' }, 400);
      const { error } = await db.rpc('answer_push', { p_user: t.user, p_conversation: t.conv, p_message: text || enc ? b.id : null, p_body: text || null, p_enc: enc, p_ek: enc ? b.ek : null });
      if (error) { if (error.code === '22023') return json({ message: error.message }, 400); throw error; } return json({ ok: true });
    }
    if (req.headers.get('x-hook') !== c.hook) return json({ message: 'Refusé' }, 403);
    if (b.kind === 'pause') { EdgeRuntime.waitUntil(send(c, 'pause', b.id).catch(e => console.error('pause', (e as Error).message))); return json({ ok: true }); }
    const r = await send(c, b.kind, b.id);
    if (b.kind === 'call' && r.sent) EdgeRuntime.waitUntil(ring(c, b.id).catch(e => console.error('sonnerie', (e as Error).message)));
    return json(r);
  } catch (e) { console.error('notifier', (e as Error)?.message ?? e); return json({ message: 'Erreur des notifications' }, 500); }
});
