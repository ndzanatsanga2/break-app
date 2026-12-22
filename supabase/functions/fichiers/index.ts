// Fichiers sur Cloudflare R2. Les clés restent ici ; le navigateur ne reçoit que des adresses temporaires.
// Chemin : <discussion | canal | moi>/<expéditeur>/<fichier>.<ext> ; l'aperçu d'une vidéo ajoute « .jpg ».
import { AwsClient } from 'npm:aws4fetch@1.0.20';
import { createClient } from 'npm:@supabase/supabase-js@2.121.0';

const env = (k: string) => (Deno.env.get(k) ?? '').trim();
const BUCKET = 'break-fichiers', PART = 8 * 1024 * 1024, THUMB_MAX = 2 * 1024 * 1024;
const BASE = env('R2_ENDPOINT').replace(/\/+$/, '').replace(new RegExp(`/${BUCKET}$`), '') + '/' + BUCKET + '/';
const r2 = new AwsClient({ accessKeyId: env('R2_ACCESS_KEY_ID'), secretAccessKey: env('R2_SECRET_ACCESS_KEY'), service: 's3', region: 'auto', retries: 2 });
const PATH = /^([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\/([0-9a-f-]{36})\/[0-9a-f-]{36}(\.[a-z0-9]{1,8}){0,2}$/;
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Max-Age': '86400' };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
class Refus extends Error { constructor(m: string, public status = 400) { super(m); } }

// Adresse signée ; les en-têtes donnés (taille, type) sont imposés par la signature.
async function presign(method: string, path: string, q: Record<string, string>, ttl: number, headers: Record<string, string> = {}) {
  const u = new URL(BASE + path);
  for (const [k, v] of Object.entries({ ...q, 'X-Amz-Expires': String(ttl) })) u.searchParams.set(k, v);
  return (await r2.sign(u.href, { method, headers, aws: { signQuery: true, allHeaders: true } })).url;
}
async function call(method: string, path: string, q = '', init: { body?: string; headers?: Record<string, string> } = {}) {
  const r = await r2.fetch(BASE + path + q, { method, ...init });
  return { ok: r.ok, status: r.status, size: Number(r.headers.get('content-length')), text: method === 'HEAD' ? '' : await r.text() };
}
async function erase(path: string) {
  for (const p of [path, path + '.jpg']) { const r = await call('DELETE', p); if (!r.ok && r.status !== 404) throw new Error('delete ' + r.status); }
}
// Ménage horaire. Sans connexion : la base seule décide de ce qui est périmé, l'appelant n'a aucun choix.
async function sweep() {
  const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
  const { data, error } = await db.rpc('expired_files'); if (error) throw error;
  const done: string[] = [];
  for (const p of (data ?? []) as string[]) if (PATH.test(p)) try { await erase(p); done.push(p); } catch (e) { console.error('menage', (e as Error).message); }
  if (done.length) { const { error } = await db.rpc('files_removed', { p_paths: done }); if (error) throw error; }
  return json({ ok: true });
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  try {
    const b = await req.json();
    if (b.action === 'sweep') return await sweep();
    const auth = req.headers.get('Authorization') ?? '';
    const db = createClient(env('SUPABASE_URL'), env('SUPABASE_ANON_KEY'), { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
    const { data: { user } } = await db.auth.getUser(auth.replace(/^Bearer /i, ''));
    if (!user) throw new Refus('Connexion requise', 401);
    const uploadId = () => { if (!/^[\w.~+/=-]{8,2000}$/.test(b.uploadId ?? '')) throw new Refus('Envoi inconnu'); return encodeURIComponent(b.uploadId); };

    // Lecture : la base dit quels fichiers cette personne peut ouvrir.
    if (b.action === 'get') {
      const { data, error } = await db.rpc('readable_files', { p_paths: [...new Set<string>(b.paths ?? [])].slice(0, 200) }); if (error) throw error;
      const urls: Record<string, string> = {};
      const q: Record<string, string> = b.name ? { 'response-content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(String(b.name).slice(0, 255)).replace(/['()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase())}` } : {};
      for (const p of data as string[]) urls[p] = await presign('GET', p, q, 4 * 3600);
      return json({ urls });
    }

    // Écriture : seulement son propre dossier ; start_upload vérifie la discussion ou le canal.
    const path = String(b.path ?? ''), m = path.match(PATH);
    if (!m || m[2] !== user.id) throw new Refus('Fichier refusé', 403);
    if (b.action === 'start') {
      const { error } = await db.rpc('start_upload', { p_path: path, p_size: b.size, p_type: b.type });
      if (error) throw error.code === '22023' ? new Refus(error.message) : error.code === '42501' ? new Refus('Fichier refusé', 403) : error;
    }
    const { data: up, error } = await db.from('uploads').select('size,type').eq('path', path).is('ended_at', null).maybeSingle();
    if (error) throw error; if (!up) throw new Refus('Envoi inconnu', 404);
    const size = Number(up.size), count = Math.ceil(size / PART);

    if (b.action === 'start') {
      let thumb: string | undefined;
      if (b.thumb) { if (!Number.isInteger(b.thumb) || b.thumb < 1 || b.thumb > THUMB_MAX) throw new Refus('Aperçu refusé'); thumb = await presign('PUT', path + '.jpg', {}, 3600, { 'content-type': 'image/jpeg', 'content-length': String(b.thumb) }); }
      if (count === 1) return json({ thumb, url: await presign('PUT', path, {}, 3600, { 'content-type': up.type, 'content-length': String(size) }) });
      if (b.uploadId) return json({ thumb, part: PART, uploadId: b.uploadId });
      const r = await call('POST', path, '?uploads=', { headers: { 'content-type': up.type } }), id = r.text.match(/<UploadId>([^<]+)</)?.[1];
      if (!r.ok || !id) throw new Error('create ' + r.status + ' ' + r.text.slice(0, 300));
      return json({ thumb, part: PART, uploadId: id });
    }
    if (b.action === 'parts') {
      uploadId(); const from = Number(b.from); if (!Number.isInteger(from) || from < 0 || from >= count) throw new Refus('Partie inconnue');
      const urls = []; for (let i = from; i < Math.min(count, from + 40); i++) urls.push(await presign('PUT', path, { partNumber: String(i + 1), uploadId: b.uploadId }, 3600, { 'content-length': String(Math.min(PART, size - i * PART)) }));
      return json({ urls });
    }
    if (b.action === 'complete') {
      const tags: string[] = b.etags; if (!Array.isArray(tags) || tags.length !== count || !tags.every(t => /^"?[\w-]{8,80}"?$/.test(t))) throw new Refus('Envoi incomplet');
      const r = await call('POST', path, '?uploadId=' + uploadId(), { headers: { 'content-type': 'application/xml' }, body: '<CompleteMultipartUpload>' + tags.map((t, i) => `<Part><PartNumber>${i + 1}</PartNumber><ETag>"${t.replace(/"/g, '')}"</ETag></Part>`).join('') + '</CompleteMultipartUpload>' });
      // Une réponse perdue puis redemandée : le fichier est peut-être déjà là.
      if (!r.ok || r.text.includes('<Error>')) { const h = await call('HEAD', path); if (!h.ok || h.size !== size) throw new Error('complete ' + r.status + ' ' + r.text.slice(0, 300)); }
      return json({ ok: true });
    }
    if (b.action === 'remove') {
      if (b.uploadId) await call('DELETE', path, '?uploadId=' + uploadId());
      await erase(path);
      const { error } = await db.rpc('end_upload', { p_path: path }); if (error) throw error;
      return json({ ok: true });
    }
    throw new Refus('Action inconnue');
  } catch (e) {
    if (e instanceof Refus) return json({ message: e.message }, e.status);
    console.error('fichiers', (e as Error)?.message ?? e); return json({ message: 'Erreur du stockage' }, 500);
  }
});
