// rr-evidence — opens the evidence photos of a Rejection Review v2 case. DRAFT, NOT DEPLOYED.
// Called by the app with the person's own sign-in (verify_jwt = true). Body: { case_id }.
// Access is decided by rr_case, run AS THE PERSON: no access to the case, no links.
// Only the files saved on that rejection are signed. File paths in the request are never used.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const BUCKET = 'inspection-rejection-evidence'
const TTL = 600 // seconds, same as today's viewer
const HEAD = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (o: unknown, s = 200) =>
  new Response(JSON.stringify(o), { status: s, headers: { ...HEAD, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: HEAD })
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405)
  try {
    const auth = req.headers.get('Authorization') ?? ''
    if (!/^Bearer .+/.test(auth)) return json({ error: 'Sign in first' }, 401)
    const body = await req.json().catch(() => null)
    const caseId = body?.case_id
    if (typeof caseId !== 'string' || !UUID.test(caseId)) return json({ error: 'case_id is required' }, 400)

    const url = Deno.env.get('SUPABASE_URL') ?? ''
    const opts = { auth: { autoRefreshToken: false, persistSession: false } }
    const person = createClient(url, Deno.env.get('SUPABASE_ANON_KEY') ?? '', { ...opts, global: { headers: { Authorization: auth } } })
    const { data, error } = await person.rpc('rr_case', { p_case_id: caseId })
    if (error) {
      if (error.code === '42501') return json({ error: 'You cannot open this lot' }, 403)
      console.log('rr_case failed', error.code, error.message)
      return json({ error: 'Could not check access' }, 500)
    }
    if (!data) return json({ error: 'Case not found' }, 404)

    const files = (data.rejection?.files ?? []).filter((f: any) => typeof f?.path === 'string' && f.path)
    if (!files.length) return json({ files: [], expires_in: TTL })
    const service = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '', opts)
    const { data: signed, error: sErr } = await service.storage.from(BUCKET).createSignedUrls(files.map((f: any) => f.path), TTL)
    if (sErr) {
      console.log('sign failed', sErr.message)
      return json({ error: 'Could not open the photos' }, 500)
    }
    const urls = new Map((signed ?? []).map((x: any) => [x.path, x.signedUrl]))
    // url is null when a file is missing, so the page can say so for that photo only
    return json({ files: files.map((f: any) => ({ ...f, url: urls.get(f.path) ?? null })), expires_in: TTL })
  } catch (e) {
    console.log('Error:', (e as Error).message)
    return json({ error: 'Could not open the photos' }, 500)
  }
})
