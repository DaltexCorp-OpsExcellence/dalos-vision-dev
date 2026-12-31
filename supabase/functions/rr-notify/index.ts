// rr-notify — emails for Rejection Review v2. Test stage deployed 2026-12-22; cutover version 2026-12-23;
// Product Manager step + Commercial 2026-12-24 (works before and after script 8). New-note emails 2026-12-27 (script 15).
// Copies of every email for the 'copy' list 2026-12-27 (script 17). Earlier decision shown when a lot is rejected again 2026-12-31 (script 19).
// Rejected goods inspected again, and "different goods" with the same traceability code (body { repeat_id }) 2026-12-31 (script 20).
// Called only by the DB (trigger on rr_events) with header x-rejection-key. verify_jwt = false; same Vault key as
// notify-rejection (rf_notify_key, service_role only). Body: { event_id }.
// Dummy season lots: only TEST_RECIPIENT_IDS get mail, and the real people are saved as would_send.
// Real lots: mailed to the real people, only when the case was opened after the cutover (ctx.applies, set by the DB).
// Emails carry the notes, Lot, Container and Client, and NO photos: recipients sign in to see them.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const TEST_RECIPIENT_IDS = ['f3d7ce1d-60db-42ae-8f74-14089c680812']
const PROD_URL = 'https://daloshq.com/vision/'
const STAGING_URL = 'https://daloshq.com/dalos-vision-dev/'
const FROM = 'DalOS Vision <vision@daltexcorp.com>'

const json = (o: unknown, s = 200) =>
  new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json' } })
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!))
const fmt = (iso?: string) => iso
  ? new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Cairo' }).format(new Date(iso))
  : ''
const pct = (n: unknown) => n === null || n === undefined ? '' : `${Number(n)}%`

const EXC: Record<string, string> = {
  client: 'Client agreed', resorted: 'Re-sorted and re-checked', minor: 'Minor defect within tolerance', other: 'Other',
}
// kind: action = has a task to do; view = for information; told = Commercial, may add notes; outcome = the case is closed; copy = copied on everything; alert = Admin, step is late
type Msg = { title: string; ar: string; tone: string; line: string; button: string }
const ago = (h: number) => h < 48 ? '1 day' : `${Math.floor(h / 24)} days`
function message(event: string, kind: string, outcome?: string, wait?: any, to?: string): Msg | null {
  if (kind === 'copy' && ['rr_opened', 'rr_escalated', 'rr_sent_to_board', 'rr_reminder'].includes(event)) {
    const blue = '#2a50c0', button = 'View lot'
    if (event === 'rr_opened') return { title: 'Inspection rejected', ar: 'فحص مرفوض', tone: '#b03030', button, line: 'A lot was rejected and is waiting for the reviewers.' }
    if (event === 'rr_escalated') return { title: 'Escalated', ar: 'تم تصعيد فحص مرفوض', tone: blue, button, line: `A reviewer escalated this lot. ${to === 'decide' ? 'The Product Manager' : 'The board'} will decide.` }
    if (event === 'rr_sent_to_board') return { title: 'Now with the board', ar: 'الفحص لدى مجلس الإدارة', tone: blue, button, line: 'The Product Manager sent this lot to the board, who will make the final decision.' }
    return wait ? { title: `Reminder sent: no decision for ${ago(Number(wait.hours))}`, ar: 'تذكير: لم يصدر قرار بعد', tone: '#b07010', button,
      line: `This lot is still waiting for ${WAIT[wait.step] ?? 'a decision'}, so a reminder was sent.` } : null
  }
  if (event === 'rr_reminder' && wait) {
    const t = ago(Number(wait.hours)), who = wait.step === 'board' ? 'the board' : wait.step === 'decide' ? 'the Product Manager' : 'the reviewers'
    return kind === 'alert'
      ? { title: `Overdue: no decision for ${t}`, ar: 'متأخر: لسه مفيش قرار', tone: '#b03030', button: 'Open case',
          line: `This lot has been waiting for ${who} for ${t}. As an Admin, please follow up with them.` }
      : { title: `Reminder: waiting ${t} for a decision`, ar: 'تذكير: فحص مستني قرارك', tone: '#b07010', button: 'Open and decide',
          line: `Nobody has decided on this lot yet. It has been waiting for ${t}.${wait.step === 'review' ? ' The first person to act decides.' : ''}` }
  }
  if (event === 'note') return { title: 'New note on a rejected lot', ar: 'ملاحظة جديدة على فحص مرفوض', tone: '#2a50c0',
    button: kind === 'action' ? 'Open and decide' : 'Open the lot', line: '' }
  if (event === 'rr_opened') return kind === 'action'
    ? { title: 'Action needed: rejection', ar: 'محتاج قرارك: فحص مرفوض', tone: '#b03030', button: 'Open and decide',
        line: 'A lot was rejected and needs your review. The first reviewer to act decides for the group.' }
    : { title: 'Inspection rejected', ar: 'فحص مرفوض', tone: '#b03030', button: 'View lot',
        line: 'A lot was rejected. This is for your information; the reviewers will decide.' }
  if (event === 'rr_escalated' && kind === 'told') return { title: 'Escalated: your opinion is welcome', ar: 'فحص مرفوض اتصعّد: رأيك يهمنا', tone: '#2a50c0', button: 'View lot',
    line: 'A claim is possible on this lot. The Product Manager will decide. Open it to add your opinion as a note.' }
  if (event === 'rr_escalated' && to === 'decide') return { title: 'Your decision needed', ar: 'محتاج قرارك: فحص اتصعّد', tone: '#2a50c0', button: 'Open and decide',
    line: 'A reviewer escalated this lot to you. Grant an exception, reject it, or send it to the board if you are not sure.' }
  if (event === 'rr_sent_to_board' && kind === 'told') return { title: 'Now with the board', ar: 'الفحص عند مجلس الإدارة', tone: '#2a50c0', button: 'View lot',
    line: 'The Product Manager sent this lot to the board, who will make the final decision. You can still add a note.' }
  if (event === 'rr_sent_to_board') return { title: 'Board decision needed', ar: 'محتاج قرار مجلس الإدارة', tone: '#2a50c0', button: 'Open and decide',
    line: 'The Product Manager sent this lot to the board. The board’s decision is final.' }
  if (event === 'rr_decided') return outcome === 'pm_exception'
    ? { title: 'Exception granted', ar: 'اتمنح استثناء', tone: '#1e6b3a', button: 'View lot', line: 'The Product Manager allowed this lot. The case is closed.' }
    : { title: 'Rejected', ar: 'اترفض', tone: '#b03030', button: 'View lot', line: 'The Product Manager decided that this lot stays rejected. The case is closed.' }
  if (event === 'rr_escalated') return { title: 'Board decision needed', ar: 'محتاج قرار مجلس الإدارة', tone: '#2a50c0', button: 'Open and decide',
    line: 'A reviewer sent this lot to the board. The board’s decision is final.' }
  if (event === 'rr_approved') return { title: 'Rejection approved', ar: 'اتأكّد الرفض', tone: '#b04010', button: 'View lot',
    line: 'The rejection stands and the case is closed.' }
  if (event === 'rr_exception') return { title: 'Exception granted', ar: 'اتمنح استثناء', tone: '#1e6b3a', button: 'View lot',
    line: 'The lot can go ahead and the case is closed.' }
  if (event === 'rr_board_decided') return outcome === 'board_exception'
    ? { title: 'Board: exception granted', ar: 'مجلس الإدارة: اتمنح استثناء', tone: '#1e6b3a', button: 'View lot', line: 'The board allowed this lot. The case is closed.' }
    : { title: 'Board: rejected', ar: 'مجلس الإدارة: مرفوض', tone: '#b03030', button: 'View lot', line: 'The board rejected this lot. The case is closed.' }
  return null
}

const box = (t?: string) => t && String(t).trim()
  ? `<div dir="auto" style="white-space:pre-wrap;background:#f0ede6;border-radius:6px;padding:6px 8px">${esc(t)}</div>`
  : '<span style="color:#7a7668">—</span>'
const mono = (t: unknown) => `<span style="font-family:monospace">${esc(t)}</span>`

const ROLE: Record<string, string> = { qc_manager: 'QC Manager', qc_supervisor: 'QC Supervisor', ph_manager: 'Packhouse Manager', admin: 'Admin',
  power_user: 'Power User', commercial: 'Commercial / Export', executive: 'Executive', board: 'Senior Board', inspector: 'Inspector', client_qc: 'Client QC' }
const role = (r?: string) => ROLE[r ?? ''] ?? String(r ?? '').replace(/_/g, ' ')
const WAIT: Record<string, string> = { review: 'the reviewers', decide: 'the Product Manager', board: 'the board' }
const LABEL: Record<string, string> = { rr_escalated: 'Escalated', rr_sent_to_board: 'Sent to the board' }

// a plain note: the note first, then whose turn it is, the earlier notes and the lot
function noteBody(ctx: any, m: Msg, kind: string, link: string) {
  const l = ctx.lot, ev = ctx.event, c = ctx.case, old = (ctx.thread ?? []) as any[]
  const rows: [string, string][] = [['Inspection', mono(c.inspection_id)]]
  if (l.lot_number) rows.push(['Lot No', mono(l.lot_number)])
  if (l.container_number) rows.push(['Container', mono(l.container_number)])
  if (l.client) rows.push(['Client', esc(l.client)])
  rows.push(['Product', esc([l.product, l.variety].filter(Boolean).join(' · '))], ['Packhouse', esc(l.packhouse)],
    ['Reason', `<b>${esc(ctx.rejection.reason_en || ctx.rejection.reason_key || '—')}</b>`])
  if (c.expected_claim_pct !== null && c.expected_claim_pct !== undefined) rows.push(['Expected claim', `<b>${pct(c.expected_claim_pct)}</b>`])
  const turn = ctx.now === 'closed' ? 'This case has been closed since the note was written.'
    : kind === 'action' ? '<b>This lot is waiting for your decision.</b>' : `This lot is waiting for ${WAIT[ctx.now] ?? 'a decision'}. You can reply by adding a note.`
  return `<div style="background:#fdf3e0;border-left:4px solid #e8c87a;border-radius:6px;padding:12px 14px"><div style="font-size:13px;color:#6b5a30;margin-bottom:5px"><b style="color:#1a1a17">${esc(ev.actor)}</b> · ${esc([ev.part || role(ev.actor_role), fmt(ev.at)].filter(Boolean).join(' · '))}</div><div dir="auto" style="white-space:pre-wrap;word-break:break-word;font-size:16px;line-height:1.5;color:#1a1a17">${esc(ev.note)}</div></div>
<p style="margin:14px 0 0">${turn}</p>
<p style="text-align:center;margin:16px 0"><a href="${esc(link)}" style="display:inline-block;background:#2b5c3f;color:#fff;text-decoration:none;padding:11px 20px;border-radius:8px;font-weight:bold">${esc(m.button)}</a></p>
${old.length ? `<p style="margin:16px 0 6px;font-weight:bold">Earlier notes (${old.length})</p>` + old.map((n) =>
    `<div style="border-left:3px solid #d0cbbe;padding:2px 0 2px 10px;margin:0 0 9px"><div style="font-size:12px;color:#6b675a">${esc([n.by, n.part || role(n.role), fmt(n.at)].filter(Boolean).join(' · '))}${LABEL[n.event] ? ` · <b>${LABEL[n.event]}</b>` : ''}</div><div dir="auto" style="white-space:pre-wrap;word-break:break-word">${esc(n.note)}</div></div>`).join('') : ''}
<p style="margin:16px 0 4px;font-weight:bold">The lot</p>
<table width="100%" cellpadding="0" cellspacing="0" style="font-size:13px;border-collapse:collapse">${rows.map(([k, v]) => `<tr><td style="padding:6px 0;border-bottom:1px solid #e8e4da;color:#6b675a;width:38%">${k}</td><td style="padding:6px 0;border-bottom:1px solid #e8e4da">${v}</td></tr>`).join('')}</table>`
}

// a lot rejected again: what was decided last time, before the details
const WAS: Record<string, string> = { approved: 'Rejection approved', exception: 'Exception granted', pm_exception: 'Exception granted', pm_rejected: 'Rejected',
  board_exception: 'Exception granted by the board', board_rejected: 'Rejected by the board' }
function again(ctx: any, m: Msg): Msg {
  if (!ctx.previous || ctx.event.event !== 'rr_opened') return m
  const act = m.title.startsWith('Action needed'), t = `ejected again (round ${ctx.case.round})`
  return { ...m, title: act ? 'Action needed: r' + t : 'R' + t, ar: (act ? 'مطلوب قرارك: ' : '') + 'تم رفض الفحص مرة أخرى',
    line: m.line.replace('A lot was rejected', 'This lot was rejected again') }
}
function was(ctx: any) {
  const p = ctx.previous; if (!p) return ''
  const part = /^pm_/.test(p.outcome) ? 'Product Manager' : /^board_/.test(p.outcome) ? 'Board' : role(p.role)
  return `<div style="background:#fdf3e0;border-left:4px solid #b87820;border-radius:6px;padding:12px 14px;margin:0 0 14px"><div style="font-weight:bold;color:#1a1a17">Already decided: ${esc(WAS[p.outcome] ?? p.outcome)}${/^board_/.test(p.outcome) ? ' (' + esc(p.by) + ')' : ' by ' + esc(p.by)}</div>
<div style="font-size:12px;color:#6b5a30;margin:2px 0 6px">${esc([part + (p.admin_override ? ' (admin override)' : ''), fmt(p.at), p.expected_claim_pct !== null && p.expected_claim_pct !== undefined ? 'Expected claim ' + pct(p.expected_claim_pct) : ''].filter(Boolean).join(' · '))}</div>
${p.note ? `<div dir="auto" style="white-space:pre-wrap;word-break:break-word;line-height:1.5">${esc(p.note)}</div>` : ''}</div>`
}

// goods that were rejected and inspected a second time (script 20)
const day = (d?: string) => d ? new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(String(d).slice(0, 10) + 'T12:00:00Z')) : ''
const dp = (n: unknown) => n === null || n === undefined ? '' : `${Number(n).toFixed(2)}%`
const WHY: Record<string, string> = { sorted_again: 'Sorted again after the rejection', not_loaded: 'Not loaded for some days', client_asked: 'Client asked', other: 'Other' }
function second(ctx: any, m: Msg, kind: string): Msg {
  const r = ctx.repeat; if (!r) return m
  const e = ctx.event.event, act = kind === 'action', when = day(r.date)
  if (e === 'rr_opened' && !r.held) return { ...m, title: (act ? 'Action needed: r' : 'R') + 'ejected again on the second inspection', ar: (act ? 'مطلوب قرارك: ' : '') + 'تم رفض البضاعة في الفحص الثاني أيضًا',
    line: `These goods were rejected on ${when} and again on the second inspection.${act ? ' The first reviewer to act decides for the group.' : ' This is for your information; the reviewers will decide.'}` }
  if (!r.held) return m
  if (e === 'rr_opened') return act
    ? { ...m, title: 'Action needed: accepted after a rejection', ar: 'مطلوب قرارك: تم قبول بضاعة سبق رفضها', tone: '#b07010',
        line: `These goods were rejected on ${when} and accepted on the second inspection. Approve the new result, or keep the lot rejected. ${r.final_by ? 'It comes to you because the first rejection was yours to decide.' : 'The first reviewer to act decides for the group.'}` }
    : { ...m, title: 'Accepted after a rejection', ar: 'تم قبول بضاعة سبق رفضها', tone: '#b07010', line: `These goods were rejected on ${when} and accepted on the second inspection. The lot counts as rejected until ${WAIT[r.final_by ?? 'review']} approve${r.final_by ? 's' : ''} the new result.` }
  const o = ctx.case.outcome
  if (e === 'rr_exception' || (e === 'rr_decided' && o === 'pm_exception') || (e === 'rr_board_decided' && o === 'board_exception'))
    return { ...m, title: 'New result approved', ar: 'تم اعتماد نتيجة الفحص الثاني', line: 'The second inspection counts, so the lot is accepted. The case is closed.' }
  if (e === 'rr_approved' || e === 'rr_decided' || e === 'rr_board_decided')
    return { ...m, title: 'The lot stays rejected', ar: 'البضاعة ما زالت مرفوضة', line: 'The new result was not approved, so the lot stays rejected. The case is closed.' }
  return { ...m, line: m.line + ' These goods were rejected before and accepted on the second inspection.' }
}
function firstBox(ctx: any) {
  const r = ctx.repeat; if (!r) return ''
  const line = (a: string, b: string) => `<div style="margin-top:3px"><b>${a}:</b> ${b}</div>`
  return `<div style="background:#fdf3e0;border-left:4px solid #b87820;border-radius:6px;padding:12px 14px;margin:0 0 14px;color:#1a1a17">${line('First inspection', `${mono(r.first_id)}, rejected ${esc([day(r.date), dp(r.total)].filter(Boolean).join(', '))}`)}
${line('Second inspection', `${mono(ctx.case.inspection_id)}, ${r.held ? 'accepted' : 'rejected'}${r.new_total !== null && r.new_total !== undefined ? ', ' + dp(r.new_total) : ''}`)}
${line('Why again', esc((WHY[r.reason_key] ?? r.reason_key ?? '—') + (r.note ? ': ' + r.note : '')))}</div>`
}

// this lot number was rejected before and then allowed: the reviewers should know
function allowedBox(ctx: any) {
  const a = ctx.allowed; if (!a) return ''
  const part = a.part === 'board' ? ' (board)' : a.part === 'decide' ? ' (Product Manager)' : ''
  return `<div style="background:#fdf3e0;border-left:4px solid #b87820;border-radius:6px;padding:12px 14px;margin:0 0 14px;color:#1a1a17"><div style="font-weight:bold">This lot number was allowed ${a.part === 'board' ? 'by the board' : 'by exception'} before</div>
<div style="font-size:13px;margin-top:3px">${mono(a.id)}, ${esc([day(a.date), dp(a.total)].filter(Boolean).join(', '))}. The traceability code is ${a.same_trace ? 'the same' : 'different, so these may be other goods'}.</div>
${a.by ? `<div style="font-size:12px;color:#6b5a30;margin-top:3px">${esc([a.by + part, fmt(a.at)].filter(Boolean).join(' · '))}</div>` : ''}${a.note ? `<div dir="auto" style="white-space:pre-wrap;word-break:break-word;line-height:1.5;margin-top:5px">${esc(a.note)}</div>` : ''}</div>`
}

function html(ctx: any, m: Msg, kind: string, link: string, wouldGo: string, sentTo = '') {
  const l = ctx.lot, r = ctx.rejection, ev = ctx.event, c = ctx.case
  const rows: [string, string][] = [['Inspection', mono(c.inspection_id)]]
  if (l.lot_number) rows.push(['Lot No', mono(l.lot_number)])
  if (l.container_number) rows.push(['Container', mono(l.container_number)])
  if (l.client) rows.push(['Client', esc(l.client)])
  const held = ctx.repeat?.held === true
  rows.push(['Product', esc([l.product, l.variety].filter(Boolean).join(' · '))], ['Packhouse', esc(l.packhouse)])
  if (held) rows.push(['First rejected for', `<b>${esc(ctx.repeat.reason_en || '—')}</b>`], ['Note on the first', box(ctx.repeat.first_note)], ['Accepted by', esc([r.by, fmt(r.at)].filter(Boolean).join(' · '))])
  else rows.push(['Reason', `<b>${esc(r.reason_en || r.reason_key || '—')}</b>`],
    ['Inspector’s note', box(r.note)],
    ['Evidence', `${r.files} file${r.files === 1 ? '' : 's'}`],
    ['Rejected by', esc([r.by, fmt(r.at)].filter(Boolean).join(' · '))])
  if (ev.event !== 'rr_opened' && c.expected_claim_pct !== null && c.expected_claim_pct !== undefined) rows.push(['Expected claim', `<b>${pct(c.expected_claim_pct)}</b>`])
  const sent = (e: any, label: string) => { if (e) rows.push([label, esc([e.by, fmt(e.at)].filter(Boolean).join(' · '))], ['Their note', box(e.note)]) }
  if (ev.event === 'rr_escalated') sent({ by: ev.actor, at: ev.at, note: ev.note }, 'Escalated by')
  else if (ev.event === 'rr_sent_to_board') {
    sent(ctx.escalation, 'Escalated by'); sent({ by: ev.actor, at: ev.at, note: ev.note }, 'Sent to the board by')
  } else if (ev.event === 'rr_reminder') {
    if (ctx.waiting?.step !== 'review') { sent(ctx.escalation, 'Escalated by'); sent(ctx.to_board, 'Sent to the board by') }
    rows.push(['Waiting since', `<b style="color:${m.tone}">${esc(fmt(ctx.waiting?.since))}</b>`], ['Waiting for', esc((ctx.waiting?.on ?? []).join(', '))])
  } else if (ev.event !== 'rr_opened') {
    rows.push(['Decision', `<b style="color:${m.tone}">${esc(m.title)}</b>`])
    if (ev.exception_reason) rows.push(['Exception reason', esc(EXC[ev.exception_reason] || ev.exception_reason)])
    if (c.final_claim_pct !== null && c.final_claim_pct !== undefined) rows.push(['Final claim', `<b>${pct(c.final_claim_pct)}</b>`])
    rows.push(['Decision note', box(ev.note)],
      ['Decided by', esc([ev.actor + (ev.admin_override ? ' (admin override)' : ''), fmt(ev.at)].filter(Boolean).join(' · '))])
  }
  const notes = (ctx.notes ?? []) as any[]
  const thread = notes.length ? `<p style="margin:16px 0 6px;font-weight:bold">Notes on this lot (${notes.length})</p>` + notes.map((n) =>
    `<div style="border-left:3px solid #d0cbbe;padding:2px 0 2px 10px;margin:0 0 8px"><div style="font-size:12px;color:#7a7668">${esc([n.by, fmt(n.at)].filter(Boolean).join(' · '))}</div><div style="white-space:pre-wrap">${esc(n.note)}</div></div>`).join('') : ''
  const isNote = ev.event === 'note'
  const why = kind === 'copy' ? 'You get this because you are copied on every Rejection Review email. You have nothing to decide here.' : isNote ? `You get this because ${kind === 'action' && ctx.now !== 'closed' ? 'this lot is waiting for your decision' : 'you are involved in this case'}. Please don’t reply to this email: add a note in Vision instead.`
    : kind === 'action' ? 'You get this because this lot is waiting for your decision.'
    : kind === 'alert' ? 'You get this because you are an Admin and this lot has waited more than 72 hours.'
    : kind === 'told' ? 'You get this because you are on the Commercial list for escalated lots.'
    : kind === 'view' ? 'You get this because you are on the rejection notify list.' : 'You get this because you took part in this case or were told about it.'
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f0ede6;padding:24px 10px"><tr><td align="center">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#ffffff;border:1px solid #d0cbbe;border-radius:10px;overflow:hidden">
<tr><td style="background:#1e2d22;padding:16px 22px;font-family:Georgia,serif;color:#fff;font-size:20px">
<div style="font:11px Arial,sans-serif;letter-spacing:1.5px;color:#c8d4c0;margin-bottom:4px">DALOS VISION · REJECTION REVIEW</div>${esc(m.title)}
<div style="font:13px Arial,sans-serif;color:#c8d4c0;margin-top:2px" dir="rtl">${esc(m.ar)}</div></td></tr>
<tr><td style="padding:18px 22px;font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#4a4840">
${wouldGo ? `<div style="background:#fdf3e0;color:#7a4a10;font-size:12px;padding:6px 10px;border-radius:6px;margin-bottom:12px"><b>TEST</b> — Rejection Review v2, dummy season. For real this would go to: ${esc(wouldGo)}</div>` : ''}
${kind === 'copy' ? `<div style="background:#eaf0fb;color:#24408f;font-size:12px;padding:6px 10px;border-radius:6px;margin-bottom:12px"><b>Copy for you.</b> ${sentTo ? 'Sent to: ' + esc(sentTo) : 'Nobody else was emailed.'}</div>` : ''}${isNote ? noteBody(ctx, m, kind, link) : `<p style="margin:0 0 10px">${esc(m.line)}</p>${was(ctx)}${firstBox(ctx)}${allowedBox(ctx)}
<table width="100%" cellpadding="0" cellspacing="0" style="font-size:13px;border-collapse:collapse">
${rows.map(([k, v]) => `<tr><td style="padding:6px 0;border-bottom:1px solid #e8e4da;color:#7a7668;width:38%">${k}</td><td style="padding:6px 0;border-bottom:1px solid #e8e4da">${v}</td></tr>`).join('')}
</table>${thread}
<p style="text-align:center;margin:20px 0 8px"><a href="${esc(link)}" style="display:inline-block;background:#2b5c3f;color:#fff;text-decoration:none;padding:10px 20px;border-radius:8px;font-weight:bold">${esc(m.button)}</a></p>
<div style="background:#fdf3e0;border:1px solid #e8c87a;color:#7a4a10;border-radius:6px;padding:8px 10px;font-size:12px">For security, this email has no photos. Sign in to see the evidence.<br><span dir="rtl">للأمان، الإيميل ده مفيهوش صور. سجّل دخول عشان تشوف الإثبات.</span></div>`}
</td></tr>
<tr><td style="background:#f0ede6;padding:10px 22px;font:11px Arial,sans-serif;color:#7a7668">${why}</td></tr>
</table></td></tr></table>`
}

// "different goods" although the traceability code is the same: one email to the reviewers, nothing to decide
async function differentGoods(db: any, id: string) {
  const { data: c, error } = await db.rpc('lot_repeat_email_context', { p_id: id })
  if (error) { console.log('repeat context failed', error.message); return json({ error: error.message }, 500) }
  if (!c) return json({ status: 'skipped', reason: 'event' })
  if (!c.is_dummy && !c.live) return json({ status: 'skipped', reason: 'not_live' })
  if (c.already_sent) return json({ status: 'skipped', reason: 'already_sent' })
  let to = (c.recipients ?? []).map((p: any) => ({ ...p })), would = ''
  if (c.is_dummy) {
    would = to.map((p: any) => p.name).join(', ')
    const { data: t, error: tErr } = await db.from('users').select('id,email,full_name').in('id', TEST_RECIPIENT_IDS).eq('active', true)
    if (tErr) return json({ error: tErr.message }, 500)
    to = (t ?? []).filter((x: any) => x.email).map((x: any) => ({ user_id: x.id, name: x.full_name, email: x.email }))
  }
  const copies = c.is_dummy ? [] : (c.copies ?? []).filter((x: any) => !to.some((t: any) => t.user_id === x.user_id))
  if (!to.length && !copies.length) { await db.rpc('lot_repeat_email_log', { p_id: id, p_meta: { count: 0 } }); return json({ status: 'no_recipients' }) }
  const link = `${c.is_dummy ? STAGING_URL : PROD_URL}?insp=${encodeURIComponent(c.inspection_id)}`
  const rows: [string, string][] = [['This inspection', `${mono(c.inspection_id)}, ${esc([day(c.date), dp(c.total), String(c.status ?? '').toLowerCase()].filter(Boolean).join(', '))}`],
    ['Rejected before', `${mono(c.first_id)}, ${esc([day(c.first_date), dp(c.first_total)].filter(Boolean).join(', '))}`], ['Traceability code', mono((c.traces ?? []).join(', '))],
    ['Client', esc(c.client || '—')], ['Product', esc([c.product, c.variety].filter(Boolean).join(' · '))], ['Packhouse', esc(c.packhouse)], ['Entered by', esc([c.by, fmt(c.at)].filter(Boolean).join(' · '))]]
  const page = (copy: boolean) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f0ede6;padding:24px 10px"><tr><td align="center">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#ffffff;border:1px solid #d0cbbe;border-radius:10px;overflow:hidden">
<tr><td style="background:#1e2d22;padding:16px 22px;font-family:Georgia,serif;color:#fff;font-size:20px"><div style="font:11px Arial,sans-serif;letter-spacing:1.5px;color:#c8d4c0;margin-bottom:4px">DALOS VISION · REJECTION REVIEW</div>Please check: rejected lot number used again
<div style="font:13px Arial,sans-serif;color:#c8d4c0;margin-top:2px" dir="rtl">برجاء المراجعة: تم استخدام رقم لوط مرفوض مرة أخرى</div></td></tr>
<tr><td style="padding:18px 22px;font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#4a4840">
${would ? `<div style="background:#fdf3e0;color:#7a4a10;font-size:12px;padding:6px 10px;border-radius:6px;margin-bottom:12px"><b>TEST</b>, dummy season. For real this would go to: ${esc(would)}</div>` : ''}${copy ? `<div style="background:#eaf0fb;color:#24408f;font-size:12px;padding:6px 10px;border-radius:6px;margin-bottom:12px"><b>Copy for you.</b> ${to.length ? 'Sent to: ' + esc(to.map((t: any) => t.name).join(', ')) : 'Nobody else was emailed.'}</div>` : ''}
<p style="margin:0 0 10px">Lot ${esc(c.lot_number)} was rejected before. The inspector says these are different goods, but the traceability code is the same.</p>
<div dir="auto" style="white-space:pre-wrap;word-break:break-word;background:#fdf3e0;border-left:4px solid #b87820;border-radius:6px;padding:12px 14px;margin:0 0 14px;color:#1a1a17"><b>Reason:</b> ${esc(c.note)}</div>
<table width="100%" cellpadding="0" cellspacing="0" style="font-size:13px;border-collapse:collapse">${rows.map(([k, v]) => `<tr><td style="padding:6px 0;border-bottom:1px solid #e8e4da;color:#6b675a;width:38%">${k}</td><td style="padding:6px 0;border-bottom:1px solid #e8e4da">${v}</td></tr>`).join('')}</table>
<p style="margin:14px 0 0">The lot is not held and there is nothing to decide in Vision. If these are the same goods, tell the packhouse before the lot is loaded.</p>
<p style="text-align:center;margin:16px 0 0"><a href="${esc(link)}" style="display:inline-block;background:#2b5c3f;color:#fff;text-decoration:none;padding:11px 20px;border-radius:8px;font-weight:bold">Open the inspection</a></p></td></tr>
<tr><td style="background:#f0ede6;padding:10px 22px;font:11px Arial,sans-serif;color:#6b675a">You get this because you ${copy ? 'are copied on every Rejection Review email' : 'review rejections for this packhouse'}.</td></tr></table></td></tr></table>`
  const subject = `${c.is_dummy ? '[TEST v2] ' : ''}Please check: rejected lot number used again: ${c.inspection_id} · LOT ${c.lot_number}`.replace(/[\r\n]+/g, ' ')
  const mails = [...to.map((t: any) => ({ from: FROM, to: [t.email], subject, html: page(false) })), ...copies.map((t: any) => ({ from: FROM, to: [t.email], subject: '[Copy] ' + subject, html: page(true) }))]
  const r = await fetch('https://api.resend.com/emails/batch', { method: 'POST',
    headers: { 'Authorization': 'Bearer ' + (Deno.env.get('RESEND_API_KEY') ?? ''), 'Content-Type': 'application/json', 'Idempotency-Key': 'lot-repeat-' + id }, body: JSON.stringify(mails) })
  const ok = r.status >= 200 && r.status < 300
  if (ok) await db.rpc('lot_repeat_email_log', { p_id: id, p_meta: { count: mails.length, recipients: [...to, ...copies].map((t: any) => t.name) } })
  console.log('rr-notify different goods', c.inspection_id, 'sent', mails.length, 'resend', r.status)
  return json({ status: ok ? 'sent' : 'send_failed', mails: mails.length }, ok ? 200 : 502)
}

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') return json({ error: 'POST only' }, 405)
    const db = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
      { auth: { autoRefreshToken: false, persistSession: false } })
    const { data: key, error: kErr } = await db.rpc('rf_notify_key')
    if (kErr || !key || (req.headers.get('x-rejection-key') ?? '') !== key) return json({ error: 'unauthorized' }, 401)

    const body = await req.json().catch(() => ({}))
    if (typeof body?.repeat_id === 'string') return await differentGoods(db, body.repeat_id)
    if (typeof body?.event_id !== 'string') return json({ error: 'bad request' }, 400)
    const { data: ctx, error: cErr } = await db.rpc('rr_email_context', { p_event_id: body.event_id })
    if (cErr) { console.log('context failed', cErr.message); return json({ error: cErr.message }, 500) }
    if (!ctx) return json({ status: 'skipped', reason: 'event' })
    const dummy = ctx.is_dummy === true
    if (!dummy && !(ctx.is_dummy === false && ctx.applies === true)) return json({ status: 'skipped', reason: 'not_live' })
    if (ctx.already_sent) return json({ status: 'skipped', reason: 'already_sent' })

    // rejected before: show that decision while this round is still open. If it cannot be read the email goes out as usual
    if (Number(ctx.case.round) > 1 && ['rr_opened', 'rr_escalated', 'rr_sent_to_board', 'rr_reminder'].includes(ctx.event.event)) {
      const { data: prev, error: pErr } = await db.rpc('rr_email_previous', { p_event_id: body.event_id })
      if (pErr) console.log('earlier decision failed', pErr.message)
      ctx.previous = prev ?? null
    }
    // goods inspected a second time after a rejection. If it cannot be read the email goes out as usual
    if (ctx.event.event !== 'note') {
      const { data: rep, error: rErr } = await db.rpc('rr_email_repeat', { p_event_id: body.event_id })
      if (rErr) console.log('first inspection failed', rErr.message)
      ctx.repeat = rep?.first_id ? rep : null; ctx.allowed = rep?.allowed ?? null
    }
    const people: any[] = ctx.recipients ?? []
    const kinds = [...new Set(people.map((p) => p.kind))].filter((k) => message(ctx.event.event, k, ctx.case.outcome, ctx.waiting, ctx.event.to))
    const real = people.filter((p) => kinds.includes(p.kind) && p.email)
    const log = async (meta: Record<string, unknown>) => {
      const { error } = await db.rpc('rr_email_log', { p_event_id: body.event_id, p_meta: {
        ...meta, ...(dummy ? { would_send: people.map((p) => ({ user_id: p.user_id, name: p.name, via: p.via, kind: p.kind })) } : {}) } })
      if (error) console.log('log failed', error.message)
    }
    let to: any[] = real.map((p) => ({ id: p.user_id, name: p.name, email: p.email, via: p.via, kind: p.kind }))
    if (dummy) {
      const { data: testers, error: tErr } = await db.from('users').select('id,email,full_name').in('id', TEST_RECIPIENT_IDS).eq('active', true)
      if (tErr) return json({ error: tErr.message }, 500)
      to = (testers ?? []).filter((t: any) => t.email).map((t: any) => ({ id: t.id, name: t.full_name, email: t.email, via: 'test' }))
    }
    // people copied on everything: one separate email each, unless they already get this one. Never for dummy lots
    const { data: cp, error: cpErr } = dummy ? { data: [], error: null } : await db.rpc('rr_email_copy', { p_event_id: body.event_id })
    if (cpErr) console.log('copy list failed', cpErr.message)   // the normal emails still go out
    const cm0 = message(ctx.event.event, 'copy', ctx.case.outcome, ctx.waiting, ctx.event.to), cm = cm0 && second(ctx, again(ctx, cm0), 'copy')
    const copies: any[] = cm ? (cp ?? []).filter((x: any) => !to.some((t) => t.id === x.user_id)).map((x: any) => ({ id: x.user_id, name: x.name, email: x.email, via: 'copy', kind: 'copy' })) : []
    if (!copies.length && (!kinds.length || !to.length)) {
      await log({ count: 0, delivered: false, recipients: [] })
      return json({ status: 'no_recipients' })
    }

    // one email per person for real; in testing, one per kind so each version can be checked
    const link = `${dummy ? STAGING_URL : PROD_URL}?insp=${encodeURIComponent(ctx.case.inspection_id)}&rr=${encodeURIComponent(ctx.case.id)}`
    const l = ctx.lot
    const subj = (m: Msg) => `${dummy ? '[TEST v2] ' : ''}${ctx.event.event === 'note' ? 'New note from ' + ctx.event.actor : m.title}: ${ctx.case.inspection_id}${l.lot_number ? ' · LOT ' + l.lot_number : ''}${l.container_number ? ' · ' + l.container_number : ''} (${[l.client, l.product, l.variety].filter(Boolean).join(' · ')})`
      .replace(/[\r\n]+/g, ' ')
    const mails = kinds.flatMap((kind) => {
      const m = second(ctx, again(ctx, message(ctx.event.event, kind, ctx.case.outcome, ctx.waiting, ctx.event.to)!), kind)
      const names = people.filter((p) => p.kind === kind).map((p) => p.name).join(', ')
      const subject = subj(m)
      const page = html(ctx, m, kind, link, dummy ? names : '')
      return to.filter((t: any) => dummy || t.kind === kind).map((t: any) => ({ from: FROM, to: [t.email], subject, html: page }))
    })
    if (copies.length) {
      const page = html(ctx, cm!, 'copy', link, '', to.map((t) => t.name).join(', '))
      mails.push(...copies.map((t) => ({ from: FROM, to: [t.email], subject: '[Copy] ' + subj(cm!), html: page })))
    }
    const all = [...to, ...copies]
    const r = await fetch('https://api.resend.com/emails/batch', {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + (Deno.env.get('RESEND_API_KEY') ?? ''), 'Content-Type': 'application/json',
        'Idempotency-Key': 'rr-' + body.event_id }, // a repeated call for the same event is not mailed twice
      body: JSON.stringify(mails),
    })
    const rb = await r.json().catch(() => ({}))
    const ok = r.status >= 200 && r.status < 300
    console.log('rr-notify', ctx.event.event, ctx.case.inspection_id, 'sent', mails.length, dummy ? 'would go to' : 'people', people.length, 'resend', r.status)
    await log({ count: all.length, delivered: ok, recipients: all.map((t: any) => ({ user_id: t.id, name: t.name, via: t.via, ...(t.kind ? { kind: t.kind } : {}) })),
      ...(ok ? {} : { error: JSON.stringify(rb).slice(0, 300) }) })
    return json({ status: ok ? 'sent' : 'send_failed', mails: mails.length, people: people.length }, ok ? 200 : 502)
  } catch (e) {
    console.log('Error:', (e as Error).message)
    return json({ error: (e as Error).message }, 500)
  }
})
