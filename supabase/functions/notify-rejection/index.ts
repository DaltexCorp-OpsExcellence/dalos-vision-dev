// notify-rejection — emails for the Vision rejection flow (phase 2, 2026-12-02).
// Called only by the DB (trigger on inspection_decision_log, daily purge cron) with header x-rejection-key.
// verify_jwt = false; auth = shared key from Vault (rf_notify_key, service_role only).
// Emails carry the notes (Tarek 2026-12-02) but NO photos — recipients sign in to see the evidence.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

// 'all' since prod promotion 2026-12-06 (Tarek). 'dummy_only' = real-season events are logged as skipped, never mailed.
const NOTIFY_MODE: 'dummy_only' | 'all' = 'all'
const BUCKET = 'inspection-rejection-evidence'
const PROD_URL = 'https://daloshq.com/vision/'
const STAGING_URL = 'https://daloshq.com/dalos-vision-dev/'
const FROM = 'DalOS Vision <vision@daltexcorp.com>'
// Dummy-season (test) events are mailed ONLY to these users; the real resolved list is logged as would_send.
const TEST_RECIPIENT_IDS = ['f3d7ce1d-60db-42ae-8f74-14089c680812']

const json = (o: unknown, s = 200) =>
  new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json' } })
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!))
const fmt = (iso?: string) => iso
  ? new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Cairo' }).format(new Date(iso))
  : ''

const EXC: Record<string, string> = {
  client: 'Client agreed', resorted: 'Re-sorted and re-checked', minor: 'Minor defect within tolerance', other: 'Other',
}
const EVENT: Record<string, { title: string; ar: string; tone: string; line: string }> = {
  rejected:      { title: 'Inspection rejected', ar: 'اتّرفض فحص', tone: '#b03030', line: 'An export inspection was rejected and is waiting for QC manager review.' },
  qc_confirmed:  { title: 'Rejection confirmed', ar: 'اتأكّد الرفض', tone: '#b04010', line: 'The QC manager confirmed the rejection. The lot stays rejected.' },
  qc_exception:  { title: 'Exception granted', ar: 'اتمنح استثناء', tone: '#1e6b3a', line: 'The QC manager granted an exception. The lot can go ahead.' },
  sent_to_board: { title: 'Sent to the Senior Board', ar: 'اتبعت لمجلس الإدارة', tone: '#2a50c0', line: 'The QC manager sent this rejection to the Senior Board for a Special Accept or Special Reject.' },
}

const note = (t?: string) => t && String(t).trim()
  ? `<div style="white-space:pre-wrap;background:#f0ede6;border-radius:6px;padding:6px 8px">${esc(t)}</div>`
  : '<span style="color:#7a7668">—</span>'

function html(ctx: any, ev: string, link: string) {
  const e = EVENT[ev], i = ctx.inspection, r = ctx.rejection
  const rows: [string, string][] = [
    ['Inspection', `<span style="font-family:monospace">${esc(i.id)}</span>`],
    ...(i.lot_number ? [['Lot No', `<span style="font-family:monospace">${esc(i.lot_number)}</span>`] as [string, string]] : []),
    ...(i.container_number ? [['Container', `<span style="font-family:monospace">${esc(i.container_number)}</span>`] as [string, string]] : []),
    ...(i.client ? [['Client', esc(i.client)] as [string, string]] : []),
    ['Product', esc([i.product, i.variety].filter(Boolean).join(' · '))],
    ['Packhouse', esc(i.packhouse || i.packhouse_id)],
    ['Reason', `<b>${esc(r.reason_en || r.reason_key || '—')}</b>`],
    ['Inspector’s note', note(r.note)],
    ['Evidence', `${r.files} file${r.files === 1 ? '' : 's'}`],
    ['Rejected by', esc([r.by, fmt(r.at)].filter(Boolean).join(' · '))],
  ]
  if (ev !== 'rejected') {
    rows.push(['Decision', `<b style="color:${e.tone}">${esc(e.title)}</b>`])
    if (ev === 'qc_exception' && ctx.log.exception_reason) rows.push(['Exception reason', esc(EXC[ctx.log.exception_reason] || ctx.log.exception_reason)])
    rows.push([ev === 'sent_to_board' ? 'Note for the board' : 'QC manager’s note', note(ctx.log.note)])
    rows.push(['Decided by', esc([ctx.log.actor, fmt(ctx.log.created_at)].filter(Boolean).join(' · '))])
  }
  const test = i.is_dummy ? '<div style="background:#fdf3e0;color:#7a4a10;font-size:12px;padding:6px 10px;border-radius:6px;margin-bottom:12px">TEST — dummy season data</div>' : ''
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f0ede6;padding:24px 10px"><tr><td align="center">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#ffffff;border:1px solid #d0cbbe;border-radius:10px;overflow:hidden">
<tr><td style="background:#1e2d22;padding:16px 22px;font-family:Georgia,serif;color:#fff;font-size:20px">
<div style="font:11px Arial,sans-serif;letter-spacing:1.5px;color:#c8d4c0;margin-bottom:4px">DALOS VISION · EXPORT INSPECTION</div>${esc(e.title)}
<div style="font:13px Arial,sans-serif;color:#c8d4c0;margin-top:2px" dir="rtl">${esc(e.ar)}</div></td></tr>
<tr><td style="padding:18px 22px;font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#4a4840">${test}
<p style="margin:0 0 10px">${esc(e.line)}</p>
<table width="100%" cellpadding="0" cellspacing="0" style="font-size:13px;border-collapse:collapse">
${rows.map(([k, v]) => `<tr><td style="padding:6px 0;border-bottom:1px solid #e8e4da;color:#7a7668;width:38%">${k}</td><td style="padding:6px 0;border-bottom:1px solid #e8e4da">${v}</td></tr>`).join('')}
</table>
<p style="text-align:center;margin:20px 0 8px"><a href="${link}" style="display:inline-block;background:#2b5c3f;color:#fff;text-decoration:none;padding:10px 20px;border-radius:8px;font-weight:bold">Open inspection</a></p>
<div style="background:#fdf3e0;border:1px solid #e8c87a;color:#7a4a10;border-radius:6px;padding:8px 10px;font-size:12px">For security, this email has no photos. Sign in to see the evidence.<br><span dir="rtl">للأمان، الإيميل ده مفيهوش صور. سجّل دخول عشان تشوف الإثبات.</span></div>
</td></tr>
<tr><td style="background:#f0ede6;padding:10px 22px;font:11px Arial,sans-serif;color:#7a7668">You get this because you are on the rejection notify list for ${esc(i.product || i.product_id)} · ${esc(i.packhouse || i.packhouse_id)}, or you are the inspector of this lot.</td></tr>
</table></td></tr></table>`
}

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') return json({ error: 'POST only' }, 405)
    const admin = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
      { auth: { autoRefreshToken: false, persistSession: false } })

    const { data: key, error: kErr } = await admin.rpc('rf_notify_key')
    const got = req.headers.get('x-rejection-key') ?? ''
    if (kErr || !key || got.length !== String(key).length || got !== key) return json({ error: 'unauthorized' }, 401)

    const body = await req.json().catch(() => ({}))

    // ---- daily purge of evidence that was uploaded but never submitted ----
    if (body.action === 'purge') {
      const { data: names, error } = await admin.rpc('rf_unreferenced_evidence', { p_days: 7 })
      if (error) return json({ error: error.message }, 500)
      const list = (names ?? []).map((x: any) => (typeof x === 'string' ? x : x.rf_unreferenced_evidence)).filter(Boolean)
      if (!list.length) return json({ status: 'purged', count: 0 })
      const { error: rmErr } = await admin.storage.from(BUCKET).remove(list)
      console.log('purge', list.length, rmErr?.message ?? 'ok')
      return json({ status: rmErr ? 'purge_failed' : 'purged', count: list.length, error: rmErr?.message }, rmErr ? 500 : 200)
    }

    if (body.action !== 'notify' || !body.log_id) return json({ error: 'bad request' }, 400)
    const { data: ctx, error: cErr } = await admin.rpc('rf_notify_context', { p_log_id: body.log_id })
    if (cErr) return json({ error: cErr.message }, 500)
    if (ctx?.error) return json({ status: 'skipped', reason: ctx.error })
    const ev = ctx.log.event as string
    if (!EVENT[ev] || ctx.log.source !== 'app') return json({ status: 'skipped', reason: 'event' })
    if (ctx.already_sent) return json({ status: 'skipped', reason: 'already_sent' })

    const i = ctx.inspection
    const logEvent = ev === 'rejected' ? 'notified' : 'outcome_emailed'
    const recipients: any[] = ctx.recipients ?? []
    const writeLog = (meta: Record<string, unknown>) =>
      admin.from('inspection_decision_log').insert({ inspection_id: i.id, event: logEvent, source: 'system',
        meta: { for_log_id: ctx.log.id, mode: NOTIFY_MODE, ...meta } })

    if (NOTIFY_MODE === 'dummy_only' && !i.is_dummy) {
      await writeLog({ skipped: 'test_mode', count: 0, recipients: recipients.map((r) => ({ user_id: r.user_id, via: r.via })) })
      return json({ status: 'skipped', reason: 'test_mode' })
    }
    const wouldSend = recipients.map((p) => ({ user_id: p.user_id, name: p.name, via: p.via }))
    let sendTo = recipients
    if (i.is_dummy) {
      const { data: t } = await admin.from('users').select('id,email,full_name').in('id', TEST_RECIPIENT_IDS)
      sendTo = (t ?? []).map((u: any) => ({ user_id: u.id, email: u.email, name: u.full_name, via: 'test' }))
    }
    if (!sendTo.length) {
      await writeLog({ count: 0, recipients: [], would_send: wouldSend })
      return json({ status: 'no_recipients' })
    }

    const link = (i.is_dummy ? STAGING_URL : PROD_URL) + '?insp=' + encodeURIComponent(i.id)
    const subject = (i.is_dummy ? '[TEST] ' : '') + `${EVENT[ev].title}: ${i.id}${i.lot_number ? ' · LOT ' + i.lot_number : ''}${i.container_number ? ' · ' + i.container_number : ''} (${[i.client, i.product, i.variety].filter(Boolean).join(' · ')})`
    const page = html(ctx, ev, link)
    const resendKey = Deno.env.get('RESEND_API_KEY') ?? ''

    // one email per person (nobody sees the other recipients)
    const r = await fetch('https://api.resend.com/emails/batch', {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + resendKey, 'Content-Type': 'application/json' },
      body: JSON.stringify(sendTo.map((p) => ({ from: FROM, to: [p.email], subject, html: page }))),
    })
    const rb = await r.json().catch(() => ({}))
    const ok = r.status >= 200 && r.status < 300
    console.log('notify', ev, i.id, 'sent', sendTo.length, 'resolved', recipients.length, 'resend', r.status)

    const now = new Date().toISOString()
    await admin.from('notifications').insert(sendTo.map((p) => ({
      type: ev === 'rejected' ? 'inspection_rejected' : 'rejection_' + ev,
      recipient_id: p.user_id, inspection_id: i.id, season_id: i.season_id,
      subject, body: `${EVENT[ev].title} · ${i.id} · via ${p.via}`,
      sent_via: 'email', sent_at: ok ? now : null, delivered: ok,
      error_message: ok ? null : JSON.stringify(rb).slice(0, 500),
    })))
    await writeLog({ count: sendTo.length, delivered: ok,
      recipients: sendTo.map((p) => ({ user_id: p.user_id, name: p.name, via: p.via })),
      ...(i.is_dummy ? { would_send: wouldSend } : {}),
      ...(ok ? {} : { error: JSON.stringify(rb).slice(0, 300) }) })

    return json({ status: ok ? 'sent' : 'send_failed', count: sendTo.length, resolved: recipients.length }, ok ? 200 : 502)
  } catch (e) {
    console.log('Error:', (e as Error).message)
    return json({ error: (e as Error).message }, 500)
  }
})
