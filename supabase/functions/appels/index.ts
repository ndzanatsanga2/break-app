// Appels : délivre un accès LiveKit de courte durée. La base décide qui peut appeler ou rejoindre.
import { AccessToken, RoomConfiguration } from 'npm:livekit-server-sdk@2.21.0';
import { createClient } from 'npm:@supabase/supabase-js@2.121.0';

const env = (k: string) => (Deno.env.get(k) ?? '').trim();
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Max-Age': '86400' };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  try {
    const auth = req.headers.get('Authorization') ?? '';
    const db = createClient(env('SUPABASE_URL'), env('SUPABASE_ANON_KEY'), { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
    const { data: { user } } = await db.auth.getUser(auth.replace(/^Bearer /i, ''));
    if (!user) return json({ message: 'Connexion requise' }, 401);
    const b = await req.json();
    const { data, error } = UUID.test(b.conversation ?? '') ? await db.rpc('start_call', { p_conversation: b.conversation, p_video: !!b.video })
      : UUID.test(b.call ?? '') ? await db.rpc('join_call', { p_call: b.call }) : { data: null, error: { code: '22023', message: 'Appel inconnu' } };
    if (error) { if (['22023', 'P0002'].includes(error.code)) return json({ message: error.message }, 400); throw error; }
    const call = data ?? b.call, { data: me } = await db.from('profiles').select('name').eq('id', user.id).single();
    const t = new AccessToken(env('LIVEKIT_API_KEY'), env('LIVEKIT_API_SECRET'), { identity: user.id, name: me?.name ?? 'Membre', ttl: '10m' });
    t.addGrant({ room: call, roomJoin: true, canPublish: true, canSubscribe: true, canPublishData: false });
    t.roomConfig = new RoomConfiguration({ emptyTimeout: 60, departureTimeout: 20, maxParticipants: 32 });
    return json({ call, url: env('LIVEKIT_URL'), token: await t.toJwt() });
  } catch (e) { console.error('appels', (e as Error)?.message ?? e); return json({ message: 'Erreur des appels' }, 500); }
});
