// DalOS Vision — Shipments v2 · live read. READ ONLY. Never writes public.shipments.
// Product: ?product=citrus|grapes|mango|pomegranate|potatoes|other_crops (default citrus). Optional ?season=<uuid> (v6) scopes to one season.
// Auth: verify_jwt=true + in-code getUser (anon key rejected) + _shipments_v2_can_read(product) as the caller (v5/v6, 2026-10-12). Group: (container_number, loading_date).
//
// SOURCE OF TRUTH: this file mirrors the DEPLOYED function. If you change it, deploy it — and
// re-sync here after any dashboard/MCP deploy — so a redeploy from the repo can
// never silently roll back live behaviour (multi-product + potato fields).
// 2026-11-17: + .is('deleted_at', null) (soft delete, fix package 04). Deployed as the next version after v14.
// 2026-11-23 (Vera): + product other_crops (OC DB package oc_01): extra columns crop_code, transport_code,
//   packing_type_code, pallet_qty are selected for that product only; header crop/vessel and line packing are CODES (the UI shows labels).
// 2026-11-26 v17 (Tarek, Potatoes + Other crops form v2): additive fields only — header tmode/truck/pasTot
//   (raw 'Shipment Type' / 'Truck No.' / 'Shipment Pascol'), line ft/pc/pw (raw 'Farm Type' / 'Package Count' / 'Package Weight').
// 2026-12-03 (Tarek, DB pivot_dest_port_20261203): Potatoes + Other crops keep the SHIPPING port in departure_port and the
//   DESTINATION in receiving_port. For those two products hdr.port = shipping port (departure_port, else the old receiving_port)
//   and new hdr.dest = destination; orchards unchanged (hdr.port = receiving_port, hdr.dest null).
// 2026-12-08 (Tarek, Manage list: old Shipments page columns back): additive only — + arrival_date column;
//   header arrival = latest arrival_date on the container (old page's Arrival column), line arr = that line's arrival_date.
//   (Repo copy re-synced to the deployed v21 first: it was behind.)

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SUPABASE_SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!;
const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);
const PRODUCTS = ['citrus', 'grapes', 'mango', 'pomegranate', 'potatoes', 'other_crops'];
const PIVOT = ['potatoes', 'other_crops'];
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info, x-supabase-api-version',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
};
const J = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const COLS = [
  'container_number', 'carta', 'loading_date', 'invoice_no', 'booking_no',
  'vessel', 'shipping_line', 'client', 'subclient', 'receiving_country', 'receiving_port', 'departure_port',
  'pack_house', 'agent', 'shipper', 'etd', 'eta', 'shipping_status',
  'matched_inspection_id', 'variety', 'daltex_class', 'carton_type', 'farm_source', 'size', 'brand',
  'pallet_count', 'carton_count', 'net_weight', 'gross_weight', 'raw_data', 'arrival_date',
].join(',');
// other_crops only (these columns exist once oc_01 is applied)
const OC_COLS = COLS + ',crop_code,transport_code,packing_type_code,pallet_qty';
function num(v: any): number { const n = Number(v); return isNaN(n) ? 0 : n; }
function toDMY(iso: any): string {
  const s = String(iso ?? '');
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : s;
}
const g = (rd: any, k: string) => { const v = rd?.[k]; return v === undefined || v === '' ? null : v; };

async function fetchAll(product: string, season: string | null) {
  const out: any[] = [];
  let from = 0;
  while (true) {
    // .order('id') — stable paging; without it Postgres may skip/duplicate rows across pages
    // 2026-11-17 fixpkg 04: soft-deleted lines (deleted_at set) never appear in the Manage list
    let q = db.from('shipments_v2').select(product === 'other_crops' ? OC_COLS : COLS).eq('product_id', product).is('deleted_at', null);
    if (season) q = q.eq('season_id', season);
    const { data, error } = await q.order('id').range(from, from + 999);
    if (error) throw new Error(error.message);
    const page = data || [];
    out.push(...page);
    if (page.length < 1000) break;
    from += 1000;
  }
  return out;
}
function buildContainers(rows: any[], product: string) {
  const pivot = PIVOT.indexOf(product) >= 0;
  const groups = new Map<string, any>();
  for (const r of rows) {
    const rd = r.raw_data || {};
    const key = `${r.container_number ?? ''}||${r.loading_date ?? ''}`;
    let c = groups.get(key);
    if (!c) {
      c = {
        ref: r.container_number ?? '',
        hdr: {
          carta: r.carta ?? null, invoice: r.invoice_no ?? null, po: g(rd, 'PO Number'),
          vessel: r.vessel ?? r.transport_code ?? null, line: r.shipping_line ?? null, booking: r.booking_no ?? null,
          loaded: r.loading_date ?? null, etd: toDMY(r.etd), eta: toDMY(r.eta),
          arrival: null as string | null,   // 2026-12-08: latest line arrival_date (set below)
          client: r.client ?? null, subclient: r.subclient ?? null,
          // 2026-12-03: pivots — port = shipping port, dest = destination; orchards — port = receiving port
          port: pivot ? (r.departure_port ?? r.receiving_port ?? null) : (r.receiving_port ?? null),
          dest: pivot && r.departure_port != null ? (r.receiving_port ?? null) : null,
          region: r.receiving_country ?? g(rd, 'Region'), pack: r.pack_house ?? null,
          agent: r.agent ?? null, shipper: r.shipper ?? null, source: g(rd, 'Source Type'),
          status: r.shipping_status ?? null,
          qc: (r.matched_inspection_id ?? '') !== '' ? 'Matched' : 'Unmatched',
          // potato header extras (null for orchards)
          station: r.pack_house ?? g(rd, 'Station'), sector: g(rd, 'Sector'), season: g(rd, 'Season'),
          permit: g(rd, 'Permit No'), workOrder: g(rd, 'Work Order'), country2: g(rd, 'Country 2'),
          // other crops: codes (null for other products)
          crop: r.crop_code ?? null,
          // 2026-11-26 form v2 (potatoes + other crops; null elsewhere)
          tmode: g(rd, 'Shipment Type'), truck: g(rd, 'Truck No.'), pasTot: g(rd, 'Shipment Pascol'),
        },
        lines: [],
      };
      groups.set(key, c);
    }
    if ((r.matched_inspection_id ?? '') !== '') c.hdr.qc = 'Matched';
    if (r.arrival_date && (!c.hdr.arrival || String(r.arrival_date) > String(c.hdr.arrival))) c.hdr.arrival = r.arrival_date;
    c.lines.push({
      cat: g(rd, 'Category'), v: r.variety ?? null, lot: g(rd, 'Lot #'),
      dc: r.daltex_class ?? null, cc: g(rd, 'Client Class'), ct: r.carton_type ?? null,
      pk: g(rd, 'Packaging Type'), cal: g(rd, 'Caliber'), cnt: g(rd, 'Count/Size'),
      pal: num(r.pallet_qty ?? r.pallet_count), ctn: num(r.carton_count), net: num(r.net_weight), grs: num(r.gross_weight),
      cnw: g(rd, 'Carton Net Weight'), cgw: g(rd, 'Carton Gross Weight'),
      pas: g(rd, 'Pascol Weight') ?? '—', paspct: g(rd, 'Pascol Weight Actual %'),
      packw: g(rd, 'Packing Weight'), pasnet: g(rd, 'Pascol Net Weight'), vr: g(rd, 'Weight Variance'),
      // potato line extras (null for orchards)
      pivot: g(rd, 'Pivot'), farm: r.farm_source ?? g(rd, 'Farm'), grade: g(rd, 'Grade'),
      size1: g(rd, 'Size 1'), size2: r.size ?? g(rd, 'Size 2'), crop: g(rd, 'Crop Type'),
      jumboN: g(rd, 'Jumbo Count'), sackN: g(rd, 'Sack Count'), op: g(rd, 'Operation Type'),
      cond: g(rd, 'Condition'), brand: r.brand ?? g(rd, 'Brand Name'),
      // other crops line extras (null for other products)
      pt: r.packing_type_code ?? null, cartonsN: g(rd, 'Cartons Count'), benzN: g(rd, 'Benz Count'),
      // 2026-11-26 form v2 (potatoes + other crops; null elsewhere)
      ft: g(rd, 'Farm Type'), pc: g(rd, 'Package Count'), pw: g(rd, 'Package Weight'),
      // 2026-12-08
      arr: r.arrival_date ?? null,
    });
  }
  const containers = [...groups.values()];
  for (const c of containers) c.lines.sort((a: any, b: any) => num(b.ctn) - num(a.ctn));
  containers.sort((a, b) => String(b.hdr.loaded).localeCompare(String(a.hdr.loaded)));
  return containers;
}
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  if (req.method !== 'GET') return J({ error: 'Method not allowed' }, 405);
  const authz = req.headers.get('Authorization') || '';
  const token = authz.replace(/^Bearer\s+/i, '').trim();
  if (!token) return J({ error: 'Sign in required' }, 401);
  const { data: userRes, error: authErr } = await db.auth.getUser(token);
  if (authErr || !userRes?.user) return J({ error: 'Sign in required' }, 401);
  let product = 'citrus';
  let season: string | null = null;
  try {
    const sp = new URL(req.url).searchParams;
    const p = (sp.get('product') || 'citrus').toLowerCase().trim();
    if (PRODUCTS.indexOf(p) >= 0) product = p;
    else if (p) return J({ error: 'Unknown product' }, 400);
    const s = (sp.get('season') || '').trim();
    if (s) {
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)) return J({ error: 'Bad season' }, 400);
      season = s;
    }
  } catch (_e) { /* keep defaults */ }
  // Permission: same rule as the v2 RPCs (active user AND editor / product access / client_qc).
  // Evaluated AS THE CALLER (their JWT), so has_role()/auth.uid() see the real user.
  const asUser = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  // Other crops has its own read gate (default closed; Ash N2): admin, an open row on the Other crops editor list, or an
  // explicit other_crops permission entry. Legacy rows with no product list do not read Other crops.
  const { data: canRead, error: permErr } = product === 'other_crops'
    ? await asUser.rpc('_oc_can_read')
    : await asUser.rpc('_shipments_v2_can_read', { p_product: product });
  if (permErr) { console.error('citrus-shipments perm check:', permErr.message); return J({ error: 'Internal error' }, 500); }
  if (canRead !== true) return J({ error: 'No access to ' + product + ' shipments' }, 403);
  try {
    const rows = await fetchAll(product, season);
    const containers = buildContainers(rows, product);
    return J({ total: containers.length, generated_at: new Date().toISOString(), product, season, containers });
  } catch (err: any) {
    console.error('citrus-shipments error:', err?.message);
    return J({ error: 'Internal error' }, 500);   // don't echo PostgREST text to the client
  }
});
