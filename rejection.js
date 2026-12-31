/* ══════════════════════════════════════════════════════════════════════════════════════
   DalOS Vision — Rejection flow (reject with reason + evidence → email → QC manager review → log)
   Phase 3 UI, 2026-12-02. DB (phase 1) + email (phase 2) are live on the shared project.
   Loaded by index.html BEFORE vision.js. Defines only window.VisionReject. Inert unless
   index.html sets REJECT_FLOW_ENABLED=true (staging: VISION_IS_DEV). vision.js keeps small hooks:
     · InspectionForm  → RejectPanel / panelErrors / isUploading / ConfirmRejectModal / submitAfterSave / decisionLock
     · FGView detail   → DetailBanner
     · App             → QueuePage (replaces Escalation Review), ReviewPage, useCounts, canQueue, deep link ?insp=
     · AdminCenter     → AdminConfig
     · sticker upload  → compress(file, STICKER)
   DB objects: inspections.review_state, inspection_decision_log (append-only), rejection_reasons,
   rejection_notify_list, RPCs submit_rejection / qc_review_decide / board_decide / rejection_notify_preview,
   private bucket inspection-rejection-evidence (<uid>/<yyyymmdd>/<uuid>.<ext>).
   Uses Vision globals at call time: React, ce, useState, supabase.
   ══════════════════════════════════════════════════════════════════════════════════════ */
(function(){
'use strict';
var VR={};
window.VisionReject=VR;
function on(){return window.REJECT_FLOW_ENABLED===true;}
VR.on=on;

var BUCKET='inspection-rejection-evidence';
VR.EVIDENCE={maxSide:1600,quality:0.8};
VR.STICKER={maxSide:2048,quality:0.85};
var UPLOAD_TIMEOUT_MS=30000;
var CAN_REJECT=['admin','power_user','qc_manager','ph_manager','qc_supervisor','inspector'];
var CAN_REVIEW=['qc_manager','admin'];
var CAN_BOARD=['board','admin','power_user'];
VR.canReject=function(u){return !!(u&&CAN_REJECT.indexOf(u.role)>=0);};
VR.canReview=function(u){return !!(u&&CAN_REVIEW.indexOf(u.role)>=0);};
VR.canBoard=function(u){return !!(u&&CAN_BOARD.indexOf(u.role)>=0);};
VR.canQueue=function(u){return on()&&(VR.canReview(u)||VR.canBoard(u));};

var EXC={client:'Client agreed',resorted:'Re-sorted and re-checked',minor:'Minor defect within tolerance',other:'Other'};
var EXC_AR={client:'العميل وافق',resorted:'اتفرز تاني واتفحص تاني',minor:'عيب بسيط في حدود المسموح',other:'سبب تاني'};
var CLEAR_LABELS=['Removing all remaining from previous product','Cleanliness of equipment and lines','Correct raw materials for new batch','Packaging / label change from previous batch'];

function h(){return window.ce.apply(null,arguments);}
function uS(v){return React.useState(v);}
function esc(s){return s==null?'':String(s);}
function fmtWhen(iso){if(!iso)return '';try{return new Intl.DateTimeFormat('en-GB',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'Africa/Cairo'}).format(new Date(iso));}catch(e){return iso;}}
function ago(iso){if(!iso)return '';var m=Math.max(0,Math.round((Date.now()-new Date(iso).getTime())/60000));if(m<60)return m+'m';var hh=Math.round(m/60);if(hh<48)return hh+'h';return Math.round(hh/24)+'d';}
function nFiles(n){return n===1?'1 file':n+' files';}
function rid(){try{return crypto.randomUUID();}catch(e){return Date.now().toString(36)+Math.random().toString(36).slice(2,10);}}

/* ───────────────────────────── styles (Vision tokens only) ───────────────────────────── */
(function(){if(document.getElementById('vr-css'))return;var st=document.createElement('style');st.id='vr-css';st.textContent=`
.vr-card{background:var(--card);border:1px solid var(--border);border-radius:var(--r2);padding:14px 16px;margin-bottom:10px}
.vr-rej{border:1.5px solid var(--red-border);background:#fffafa}
.vr-h3{margin:0 0 4px;color:var(--red);font-size:15px;font-weight:600}
.vr-st{display:flex;align-items:center;gap:8px;font-size:10px;font-weight:600;text-transform:uppercase;letter-spacing:.09em;color:var(--text3);margin-bottom:10px}
.vr-stb{width:20px;height:2px;background:var(--sidebar);flex:none}
.vr-lbl{display:block;font-size:10px;font-weight:600;text-transform:uppercase;letter-spacing:.06em;color:var(--text3);margin:14px 0 6px}
.vr-req{color:var(--red)}
.vr-sub{font-size:12px;color:var(--text3)}
.vr-chips{display:flex;flex-wrap:wrap;gap:6px}
.vr-chip{border:1px solid var(--border2);background:var(--card);border-radius:20px;padding:7px 12px;font:500 13px var(--font-body);color:var(--text2);cursor:pointer;min-height:36px}
.vr-chip.sel{background:var(--red);border-color:var(--red);color:#fff}
.vr-chip.selg{background:#6a10b0;border-color:#6a10b0;color:#fff}
.vr-up{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}
.vr-up .btn{padding:8px 4px;font-size:12px;min-height:38px;display:flex;align-items:center;justify-content:center;gap:4px;line-height:1.2}
.vr-thumbs{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}
.vr-th{width:80px;height:80px;border-radius:8px;border:1px solid var(--border);position:relative;background:var(--bg2) center/contain no-repeat;display:flex;align-items:center;justify-content:center;font:11px var(--font-mono);color:var(--text2);text-align:center;padding:4px;overflow:hidden;cursor:pointer}
.vr-th .x{position:absolute;top:3px;right:3px;width:22px;height:22px;border-radius:50%;background:rgba(0,0,0,.55);color:#fff;border:0;cursor:pointer;font-size:12px;line-height:22px;padding:0}
.vr-th .ok{position:absolute;bottom:3px;left:3px;width:18px;height:18px;border-radius:50%;background:var(--green);color:#fff;font-size:11px;line-height:18px;text-align:center}
.vr-th .spin{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.55)}
.vr-th .spin:after{content:'';width:26px;height:26px;border-radius:50%;border:3px solid var(--border2);border-top-color:var(--accent);animation:vr-rot .8s linear infinite}
@keyframes vr-rot{to{transform:rotate(360deg)}}
.vr-th.ld{background-image:linear-gradient(100deg,var(--bg2) 30%,#fff 50%,var(--bg2) 70%)!important;background-size:220% 100%!important;animation:vr-shim 1.2s linear infinite;color:var(--text3)}
@keyframes vr-shim{to{background-position:-120% 0}}
.vr-fail{width:100%;border:1px solid var(--red-border);background:var(--red-bg);border-radius:8px;padding:8px 10px;font-size:12px;color:var(--red);display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.vr-in{width:100%;background:#fff;border:1px solid var(--border2);border-radius:6px;padding:8px 10px;font:14px var(--font-body);color:var(--text);box-sizing:border-box}
.vr-in:focus{outline:none;border-color:var(--accent)}
.vr-notify{background:var(--bg);border:1px solid var(--border);border-radius:8px;padding:10px 12px;margin-top:14px}
.vr-why{display:flex;flex-direction:column;gap:3px;margin-top:10px}.vr-why div{font-size:12px;color:var(--amber)}
.vr-acts{display:flex;gap:8px;justify-content:flex-end;margin-top:12px;flex-wrap:wrap}
.vr-scrim{position:fixed;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;padding:16px;z-index:400}
.vr-dlg{background:#fff;border-radius:var(--r2);padding:20px;width:100%;max-width:440px;border:1px solid var(--border)}
.vr-dlg h3{font-family:var(--font-display);font-weight:400;font-size:20px;margin:0 0 6px}
.vr-sum{display:grid;grid-template-columns:auto 1fr;gap:4px 12px;font-size:13px;background:var(--bg);border-radius:8px;padding:10px 12px;margin:12px 0}
.vr-sum .k{color:var(--text3)}
.vr-badge{display:inline-block;border-radius:20px;padding:2px 9px;font-size:11px;font-weight:500;border:1px solid;white-space:nowrap}
.vr-b-aw{background:var(--amber-bg);border-color:var(--amber-border);color:var(--amber)}
.vr-b-conf{background:#fff0e8;border-color:#e0b090;color:#b04010}
.vr-b-exc{background:var(--green-bg);border-color:var(--green-border);color:var(--green)}
.vr-b-board{background:#e8eeff;border-color:#a0b4e8;color:#2a50c0}
.vr-b-miss{background:var(--amber-bg);border-color:var(--amber-border);color:var(--amber)}
.vr-b-sa{background:#f0e8ff;border-color:#c090e0;color:#6a10b0}
.vr-b-sr{background:#fff0e8;border-color:#e0b090;color:#b04010}
.vr-b-leg{background:var(--bg2);border-color:var(--border);color:var(--text2)}
.vr-ban{display:flex;gap:10px;align-items:center;border-radius:10px;padding:10px 12px;margin-bottom:10px;border:1px solid var(--red-border);background:var(--red-bg);color:var(--red)}
.vr-ban .i{width:32px;height:32px;border-radius:50%;background:var(--red);color:#fff;display:flex;align-items:center;justify-content:center;flex:none;font-weight:700}
.vr-ban b{display:block;font-size:14px}.vr-ban span{font-size:12px;opacity:.85}
.vr-ban.conf{border-color:#e0b090;background:#fff0e8;color:#b04010}.vr-ban.conf .i{background:#b04010}
.vr-ban.exc{border-color:var(--green-border);background:var(--green-bg);color:var(--green)}.vr-ban.exc .i{background:var(--green)}
.vr-ban.board{border-color:#a0b4e8;background:#e8eeff;color:#2a50c0}.vr-ban.board .i{background:#2a50c0}
.vr-ban.miss{border-color:var(--amber-border);background:var(--amber-bg);color:var(--amber)}.vr-ban.miss .i{background:var(--amber)}
.vr-two{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:12px;align-items:start}
@media (max-width:900px){.vr-two{grid-template-columns:1fr}}
.vr-kv{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:8px 12px;font-size:13px}
.vr-kv .k{font-size:10px;text-transform:uppercase;letter-spacing:.06em;color:var(--text3);font-weight:600}
.vr-lot{font-family:var(--font-mono);font-size:12px;background:var(--bg2);border-radius:4px;padding:1px 6px;color:var(--text2);white-space:nowrap}
.vr-recap{background:var(--bg);border:1px solid var(--border);border-radius:8px;padding:10px 12px;font-size:13px;margin:10px 0}
.vr-recap .note{margin-top:6px;background:#fff;border-radius:6px;padding:6px 8px;color:var(--text2);white-space:pre-wrap}
.vr-opts{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-top:12px}
@media (max-width:600px){.vr-opts{grid-template-columns:1fr}}
.vr-opt{border:2px solid var(--border);border-radius:10px;padding:10px 12px;background:#fff;cursor:pointer;text-align:left;font-family:var(--font-body)}
.vr-opt b{display:block;font-size:14px}.vr-opt span{font-size:12px;color:var(--text3)}
.vr-opt.c b{color:#b04010}.vr-opt.c.sel{border-color:#b04010;background:#fff0e8}
.vr-opt.e b{color:var(--green)}.vr-opt.e.sel{border-color:var(--green);background:var(--green-bg)}
.vr-opt.b b{color:#2a50c0}.vr-opt.b.sel{border-color:#2a50c0;background:#e8eeff}
.vr-opt.sa b{color:#6a10b0}.vr-opt.sa.sel{border-color:#6a10b0;background:#f0e8ff}
.vr-log{position:relative;padding-left:20px;margin-top:4px}
.vr-log:before{content:'';position:absolute;left:6px;top:4px;bottom:4px;width:1px;background:var(--border2)}
.vr-le{position:relative;margin-bottom:12px;font-size:13px}
.vr-le:before{content:'';position:absolute;left:-19px;top:5px;width:9px;height:9px;border-radius:50%;background:#fff;border:2px solid var(--border2)}
.vr-le.red:before{border-color:var(--red)}.vr-le.green:before{border-color:var(--green)}.vr-le.blue:before{border-color:#2a50c0}.vr-le.br:before{border-color:#b04010}.vr-le.pur:before{border-color:#6a10b0}
.vr-le .w{font-size:11px;color:var(--text3)}
.vr-le .n{margin-top:4px;background:var(--bg);border-radius:6px;padding:6px 8px;color:var(--text2);font-size:12px;white-space:pre-wrap}
.vr-tabs{display:flex;gap:18px;border-bottom:2px solid var(--border);margin:12px 0;overflow-x:auto;overflow-y:hidden;scrollbar-width:none;-webkit-overflow-scrolling:touch}
.vr-tabs::-webkit-scrollbar{display:none}
.vr-tab{padding:6px 0;font-size:13px;color:var(--text3);cursor:pointer;margin-bottom:-2px;border-bottom:2px solid transparent;white-space:nowrap}
.vr-tab.on{color:var(--accent);border-bottom-color:var(--accent);font-weight:600}
.vr-tab .n{margin-left:5px;background:var(--bg2);padding:1px 6px;border-radius:8px;font-size:10px}
.vr-row{display:flex;gap:10px;align-items:center;background:#fff;border:1px solid var(--border);border-radius:10px;padding:10px 12px;margin-bottom:8px;cursor:pointer}
.vr-row:hover{background:#fbfaf7}
.vr-row .m{flex:1;min-width:0}.vr-row .m div{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.vr-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin:12px 0}
@media (max-width:700px){.vr-kpis{grid-template-columns:1fr 1fr}}
.vr-kpi .v{font-family:var(--font-display);font-size:26px;line-height:1.15}.vr-kpi .l{font-size:11px;color:var(--text3)}
.vr-pchips{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px}
.vr-pchip{border:1px solid var(--border2);border-radius:20px;padding:4px 12px;font:500 12px var(--font-body);background:#fff;cursor:pointer;color:var(--text2)}
.vr-pchip.on{background:var(--accent);border-color:var(--accent);color:#fff}
@media (max-width:1023px),(pointer:coarse){
.vr-chip,.vr-up .btn,.vr-pchip,.vr-acts .btn,.vr-tap,.vr-fail .btn,.vr-card>div>.btn{min-height:44px}
.vr-pchip,.vr-tap,.vr-acts .btn{display:inline-flex;align-items:center;justify-content:center}
.vr-tab{min-height:44px;display:inline-flex;align-items:center}
}
@media (max-width:600px){.vr-tabs{-webkit-mask-image:linear-gradient(90deg,#000 85%,transparent);mask-image:linear-gradient(90deg,#000 85%,transparent);padding-right:24px}}
.vr-cfg{display:grid;grid-template-columns:1.4fr 1fr 1fr 90px 84px;gap:8px;align-items:center;padding:8px 0;border-bottom:1px solid var(--border);font-size:13px}
.vr-cfg.h{font-size:10px;text-transform:uppercase;letter-spacing:.06em;color:var(--text3);font-weight:600;border-bottom:2px solid var(--border2)}
.vr-mp{position:relative;display:inline-block}
.vr-cfg.editing{background:rgba(46,125,80,.07);box-shadow:inset 3px 0 0 var(--accent);padding-left:8px}
.vr-cfg-acts{display:flex;gap:4px;justify-content:flex-end}
.vr-edit-bar{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:10px}
.vr-edit-bar.on{background:rgba(46,125,80,.07);border:1px solid var(--accent);border-radius:8px;padding:8px}
.vr-edit-lbl{font:600 12px var(--font-body);color:var(--accent);width:100%}
.vr-mp-btn{display:inline-flex;align-items:center;gap:8px;min-height:36px;max-width:240px;padding:6px 10px;font:13px var(--font-body);color:var(--text);background:#fff;border:1px solid var(--border2);border-radius:6px;cursor:pointer;text-align:left}
.vr-mp-btn span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.vr-mp-btn i{font-style:normal;color:var(--text3);font-size:10px;margin-left:auto}
.vr-mp-pop{position:absolute;z-index:60;top:calc(100% + 4px);left:0;min-width:240px;max-height:300px;overflow:auto;background:#fff;border:1px solid var(--border2);border-radius:8px;box-shadow:0 10px 30px rgba(0,0,0,.14);padding:6px}
.vr-mp-opt{display:flex;align-items:center;gap:8px;padding:7px 8px;border-radius:5px;font-size:13px;cursor:pointer;color:var(--text)}
.vr-mp-opt:hover{background:var(--bg2,#f3f2ee)}
.vr-mp-opt.all{font-weight:600;border-bottom:1px solid var(--border);border-radius:5px 5px 0 0;margin-bottom:4px}
.vr-mp-foot{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:6px 4px 2px;border-top:1px solid var(--border);margin-top:4px;font-size:12px;color:var(--text3)}
@media (pointer:coarse){.vr-mp-btn,.vr-mp-opt{min-height:44px}}
@media (max-width:700px){.vr-cfg{grid-template-columns:1fr 1fr}.vr-cfg.h{display:none}}
.vr-info{background:#e8eeff;border:1px solid #a0b4e8;color:#2a50c0;border-radius:6px;padding:8px 10px;font-size:12px;margin-top:10px}
.vr-warn{background:var(--amber-bg);border:1px solid var(--amber-border);color:#7a4a10;border-radius:6px;padding:8px 10px;font-size:12px;margin-top:10px}
.vr-lb{position:fixed;inset:0;background:rgba(10,14,11,.94);z-index:500;display:flex;flex-direction:column;color:#fff;touch-action:pan-x pan-y pinch-zoom}
.vr-lb-top{display:flex;align-items:center;gap:10px;padding:10px 14px;font-size:13px}
.vr-lb-top .grow{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.vr-lb-top button,.vr-lb-nav{background:rgba(255,255,255,.12);border:0;color:#fff;border-radius:8px;min-width:40px;min-height:40px;font-size:16px;cursor:pointer}
.vr-lb-stage{flex:1;overflow:auto;display:flex;align-items:center;justify-content:center;position:relative}
.vr-lb-stage img{max-width:100%;max-height:100%;transform-origin:center center;transition:transform .12s;cursor:zoom-in;user-select:none}
.vr-lb-nav{position:absolute;top:50%;transform:translateY(-50%)}
.vr-lb-nav.l{left:10px}.vr-lb-nav.r{right:10px}
.vr-toast{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);background:var(--sidebar);color:#fff;padding:10px 16px;border-radius:8px;font:13px var(--font-body);z-index:600;max-width:92vw;box-shadow:0 6px 20px rgba(0,0,0,.25)}
.vr-toast.err{background:var(--red)}
.vr-dbanner{border-radius:8px;padding:8px 10px;margin-bottom:10px;display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-size:12px;border:1px solid var(--amber-border);background:var(--amber-bg);color:#7a4a10}
`;document.head.appendChild(st);})();

/* ───────────────────────────── toast ───────────────────────────── */
VR.toast=function(msg,isErr,ms){try{var t=document.createElement('div');t.className='vr-toast'+(isErr?' err':'');t.textContent=msg;document.body.appendChild(t);setTimeout(function(){t.remove();},ms||(isErr?7000:3200));}catch(e){}};

/* ───────────────────────────── store: review states + reasons ───────────────────────────── */
var store={rows:{},loaded:false,loading:null,listeners:[]};
function emit(){store.listeners.slice().forEach(function(f){try{f();}catch(e){}});}
/* Lots in or around the flow: any review_state, any saved R/Rejected (→ "proof missing" if no open rejection), any Escalated */
VR.refresh=function(){
  if(!on()||!window.supabase)return Promise.resolve();
  if(store.loading)return store.loading;
  store.loading=supabase.from('inspections')
    .select('id,review_state,status,decision,product_id,packhouse_id,season_id,date,avg_total_defect,created_at,updated_at,lot_number,container_number,client_id,sub_client_id')
    .or('review_state.not.is.null,status.eq.Rejected,status.eq.Escalated,status.eq.Special Accept,status.eq.Special Reject')
    .order('updated_at',{ascending:false}).limit(1000)
    .then(function(r){
      store.loading=null;
      if(r.error){console.warn('[Reject] refresh',r.error.message);return;}
      var m={};(r.data||[]).forEach(function(x){m[x.id]=x;});store.rows=m;store.loaded=true;emit();
    },function(e){store.loading=null;console.warn('[Reject] refresh',e);});
  return store.loading;
};
VR.useStore=function(){
  var s=uS(0),bump=s[1];
  React.useEffect(function(){var f=function(){bump(function(n){return n+1;});};store.listeners.push(f);if(!store.loaded)VR.refresh();
    return function(){store.listeners=store.listeners.filter(function(x){return x!==f;});};},[]);
  return store.rows;
};
VR.row=function(id){return store.rows[id]||null;};
/* tell other open Vision tabs (same channel the save path uses) so their listings + review state refresh */
function broadcast(id){try{var bc=new BroadcastChannel('dalos_saves');bc.postMessage({type:'session_saved',id:id});bc.close();}catch(e){}}
VR.broadcast=broadcast;
try{var _vrbc=new BroadcastChannel('dalos_saves');_vrbc.onmessage=function(e){if(on()&&e.data&&e.data.type==='session_saved')VR.refresh();};}catch(e){}
/* "proof missing": saved as R/Rejected but never got a reason+evidence (review_state NULL or 'awaiting' without a log row). */
function kindOf(r){
  if(!r)return null;
  if(r.status==='Escalated')return 'board';
  if(r.review_state==='awaiting')return 'aw';
  if(r.review_state==='confirmed')return 'conf';
  if(r.review_state==='exception')return 'exc';
  if(r.review_state==='legacy')return 'leg';
  if(r.status==='Special Accept')return 'sa';
  if(r.status==='Special Reject')return 'sr';
  if(r.decision==='R'&&r.status==='Rejected'&&!r.review_state)return 'miss';
  return null;
}
VR.kindOf=kindOf;
VR.useCounts=function(){var rows=VR.useStore();var c={aw:0,miss:0,board:0};Object.keys(rows).forEach(function(k){var t=kindOf(rows[k]);if(t==='aw'||t==='miss'||t==='board')c[t]++;});c.queue=c.aw+c.miss;return c;};

var reasonsCache={};var reasonsWait={};
VR.loadReasons=function(product){
  if(reasonsCache[product])return Promise.resolve(reasonsCache[product]);
  if(reasonsWait[product])return reasonsWait[product];
  reasonsWait[product]=supabase.from('rejection_reasons').select('key,label_en,label_ar,note_required,is_other,is_active,sort_order').eq('product_id',product).eq('is_active',true).order('sort_order').then(function(r){
    delete reasonsWait[product];if(r.error){console.warn('[Reject] reasons',r.error.message);return [];}
    reasonsCache[product]=r.data||[];return reasonsCache[product];});
  return reasonsWait[product];
};
VR.clearReasonsCache=function(){reasonsCache={};};
function useReasons(product){var s=uS(reasonsCache[product]||null);React.useEffect(function(){var live=true;if(product)VR.loadReasons(product).then(function(l){if(live)s[1](l);});return function(){live=false;};},[product]);return s[0]||[];}
function reasonLabel(product,key,meta){if(meta&&meta.reason_en)return meta.reason_en;var l=(reasonsCache[product]||[]).find(function(x){return x.key===key;});return l?l.label_en:(key||'—');}

/* ───────────────────────────── image compression ───────────────────────────── */
/* Resize to maxSide (long edge) + re-encode JPEG. Never enlarges; PDFs/unknown pass through; if the browser
   can't decode (e.g. HEIC outside Safari) or the result is bigger, the original is kept. */
VR.compress=function(file,opt){
  opt=opt||VR.EVIDENCE;
  return new Promise(function(resolve){
    try{
      if(!file||!/^image\//.test(file.type||'')||/gif|svg/.test(file.type)){resolve(file);return;}
      var make=window.createImageBitmap?createImageBitmap(file,{imageOrientation:'from-image'}):Promise.reject('no createImageBitmap');
      make.then(function(bmp){
        var w=bmp.width,hh=bmp.height,k=Math.min(1,opt.maxSide/Math.max(w,hh));
        if(k===1&&file.size<350*1024&&/jpe?g/.test(file.type)){resolve(file);return;}
        var c=document.createElement('canvas');c.width=Math.round(w*k);c.height=Math.round(hh*k);
        c.getContext('2d').drawImage(bmp,0,0,c.width,c.height);
        c.toBlob(function(b){
          if(!b||b.size>=file.size){resolve(file);return;}
          var name=(file.name||'photo').replace(/\.[^.]+$/,'')+'.jpg';
          try{resolve(new File([b],name,{type:'image/jpeg'}));}catch(e){b.name=name;resolve(b);}
        },'image/jpeg',opt.quality);
      }).catch(function(){resolve(file);});
    }catch(e){resolve(file);}
  });
};

/* ───────────────────────────── evidence upload ───────────────────────────── */
var _uid=null;
function myUid(){if(_uid)return Promise.resolve(_uid);return supabase.auth.getUser().then(function(r){_uid=r&&r.data&&r.data.user?r.data.user.id:null;return _uid;});}
function ymd(){var d=new Date();return d.getFullYear()+String(d.getMonth()+1).padStart(2,'0')+String(d.getDate()).padStart(2,'0');}
function withTimeout(p,ms){return Promise.race([p,new Promise(function(_,rej){setTimeout(function(){rej(new Error('Upload timed out'));},ms);})]);}
function uploadEvidence(file){
  return myUid().then(function(uid){
    if(!uid)throw new Error('Not signed in');
    return VR.compress(file,VR.EVIDENCE).then(function(f){
      var isPdf=(f.type||'')==='application/pdf';
      var ext=isPdf?'pdf':((f.type||'').indexOf('png')>=0?'png':'jpg');
      var path=uid+'/'+ymd()+'/'+rid()+'.'+ext;
      return withTimeout(supabase.storage.from(BUCKET).upload(path,f,{contentType:f.type||'image/jpeg',upsert:false}),UPLOAD_TIMEOUT_MS)
        .then(function(r){if(r.error)throw r.error;return {path:path,name:file.name||('photo.'+ext),mime:f.type||'image/jpeg',size:f.size||0};});
    });
  });
}

/* ───────────────────────────── reject panel (inspector) ───────────────────────────── */
VR.emptyValue=function(){return {reason:'',note:'',files:[]};};
VR.isUploading=function(v){return !!(v&&v.files.some(function(f){return f.status==='uploading';}));};
VR.okFiles=function(v){return (v&&v.files||[]).filter(function(f){return f.status==='done';});};
VR.panelErrors=function(v,product){
  var e=[];if(!v)return ['Rejection details'];
  if(!v.reason)e.push('Rejection — pick a reason');
  if(VR.isUploading(v))e.push('Rejection — wait for the photos to finish uploading');
  else if(!VR.okFiles(v).length)e.push('Rejection — add at least one photo or file as proof');
  var r=(reasonsCache[product]||[]).find(function(x){return x.key===v.reason;});
  if(r&&r.note_required&&!(v.note||'').trim())e.push('Rejection — a note is required for “'+r.label_en+'”');
  return e;
};

/* Dummy season: the server mails only the test inbox (notify-rejection TEST_RECIPIENT_IDS), so never show the live list as the count */
var DUMMY_SEASON='e07c8879-dd77-413b-8d11-f6065fafc070';
var DUMMY_MAIL='Dummy season: only the test inbox gets this email.';
function useNotifyPreview(product,packhouse,withState){
  var s=uS(null),st=uS('loading'),tr=uS(0);
  React.useEffect(function(){if(!product||!packhouse)return;var live=true;st[1]('loading');
    var to=new Promise(function(res){setTimeout(function(){res({error:{message:'timeout'}});},15000);});
    Promise.race([supabase.rpc('rejection_notify_preview',{p_product_id:product,p_packhouse_id:packhouse}),to])
      .then(function(r){if(!live)return;if(r&&!r.error){s[1](r.data);st[1]('ok');}else st[1]('err');},function(){if(live)st[1]('err');});
    return function(){live=false;};},[product,packhouse,tr[0]]);
  return withState?{data:s[0],state:st[0],retry:function(){tr[1](function(x){return x+1;});}}:s[0];
}
function viaLabel(g){if(g.kind==='role'){var m={qc_manager:'QC Manager',admin:'Admin',power_user:'Power User',ph_manager:'Packhouse Manager',qc_supervisor:'QC Supervisor',commercial:'Commercial / Export',executive:'Executive',board:'Senior Board',inspector:'Inspector'};return (m[g.label]||g.label)+' · '+g.n;}return g.label;}

VR.RejectPanel=function(props){return h(RejectPanel,props);};
function RejectPanel(props){
  var v=props.value,set=props.onChange,product=props.cropId,ph=props.packhouseId;
  var reasons=useReasons(product);
  var np=useNotifyPreview(product,ph,true),preview=np.data,test=props.seasonId===DUMMY_SEASON;
  var camRef=React.useRef(null),galRef=React.useRef(null),pdfRef=React.useRef(null);
  var lb=uS(null);
  function patchFile(key,patch){set(function(prev){return Object.assign({},prev,{files:prev.files.map(function(f){return f.key===key?Object.assign({},f,patch):f;})});});}
  function startUpload(entry){
    uploadEvidence(entry.file).then(function(meta){patchFile(entry.key,{status:'done',path:meta.path,mime:meta.mime,size:meta.size,error:null});},
      function(err){patchFile(entry.key,{status:'failed',error:(err&&err.message)||'Upload failed'});});
  }
  function addFiles(list){
    var room=10-v.files.length;var arr=Array.prototype.slice.call(list||[],0,Math.max(0,room));
    if(!arr.length){if(room<=0)VR.toast('Maximum 10 files');return;}
    var entries=arr.map(function(f){return {key:rid(),file:f,name:f.name||'photo',mime:f.type,status:'uploading',preview:/^image\//.test(f.type||'')?URL.createObjectURL(f):null};});
    set(function(prev){return Object.assign({},prev,{files:prev.files.concat(entries)});});
    entries.forEach(startUpload);
  }
  function remove(f){
    set(function(prev){return Object.assign({},prev,{files:prev.files.filter(function(x){return x.key!==f.key;})});});
    if(f.path)supabase.storage.from(BUCKET).remove([f.path]).then(function(){},function(){});
  }
  function retry(f){patchFile(f.key,{status:'uploading',error:null});startUpload(f);}
  var cur=reasons.find(function(x){return x.key===v.reason;});
  var noteReq=!!(cur&&cur.note_required);
  var errs=props.showErrors?VR.panelErrors(v,product):[];
  var ok=VR.okFiles(v).length,up=v.files.filter(function(f){return f.status==='uploading';}).length;
  var imgs=v.files.filter(function(f){return f.status==='done'&&f.preview;});
  return h('div',{className:'vr-card vr-rej','data-field':'rejection'},
    h('div',{className:'vr-h3'},'✕ Reject inspection — ارفض الفحص'),
    h('div',{className:'vr-sub'},'Choose a reason and add proof. The people below get an email when you save.'),
    h('label',{className:'vr-lbl'},'Reason — السبب ',h('span',{className:'vr-req'},'*')),
    reasons.length?h('div',{className:'vr-chips'},reasons.map(function(r){return h('button',{key:r.key,type:'button',className:'vr-chip'+(v.reason===r.key?' sel':''),title:r.label_ar,
      onClick:function(){set(function(p){return Object.assign({},p,{reason:r.key});});if(props.onDirty)props.onDirty();}},r.label_en);})):h('div',{className:'vr-sub'},'Loading reasons…'),
    h('label',{className:'vr-lbl'},'Proof (photo or file) — الإثبات ',h('span',{className:'vr-req'},'*'),h('span',{style:{textTransform:'none',fontWeight:400}},' · up to 10')),
    h('div',{className:'vr-up'},
      h('button',{type:'button',className:'btn btn-secondary',onClick:function(){camRef.current&&camRef.current.click();}},'📷 Take photo'),
      h('button',{type:'button',className:'btn btn-secondary',onClick:function(){galRef.current&&galRef.current.click();}},'🖼 Gallery'),
      h('button',{type:'button',className:'btn btn-secondary',onClick:function(){pdfRef.current&&pdfRef.current.click();}},'📄 PDF / file')),
    h('input',{ref:camRef,type:'file',accept:'image/*',capture:'environment',style:{display:'none'},onChange:function(e){addFiles(e.target.files);e.target.value='';if(props.onDirty)props.onDirty();}}),
    h('input',{ref:galRef,type:'file',accept:'image/*',multiple:true,style:{display:'none'},onChange:function(e){addFiles(e.target.files);e.target.value='';if(props.onDirty)props.onDirty();}}),
    h('input',{ref:pdfRef,type:'file',accept:'application/pdf,image/*',multiple:true,style:{display:'none'},onChange:function(e){addFiles(e.target.files);e.target.value='';if(props.onDirty)props.onDirty();}}),
    v.files.length?h('div',{className:'vr-thumbs'},v.files.map(function(f){
      if(f.status==='failed')return h('div',{key:f.key,className:'vr-fail'},'⚠ ',h('b',null,'Upload failed'),' ',h('span',null,f.name),' — ',(f.error||'check your connection and try again'),
        h('span',{style:{flex:1}}),h('button',{type:'button',className:'btn btn-sm',onClick:function(){retry(f);}},'Retry'),h('button',{type:'button',className:'btn btn-sm',onClick:function(){remove(f);}},'Remove'));
      return h('div',{key:f.key,className:'vr-th',style:f.preview?{backgroundImage:'url('+f.preview+')'}:null,title:f.name,
          onClick:function(){if(f.status==='done'&&f.preview){var i=imgs.indexOf(f);lb[1]({items:imgs.map(function(x){return {url:x.preview,name:x.name};}),index:i<0?0:i});}}},
        f.preview?null:'PDF',
        f.status==='uploading'?h('div',{className:'spin'}):null,
        f.status==='done'?h('div',{className:'ok'},'✓'):null,
        h('button',{type:'button',className:'x','aria-label':'Remove file',onClick:function(e){e.stopPropagation();remove(f);}},'✕'));
    })):null,
    h('div',{style:{fontSize:12,fontWeight:600,marginTop:6,color:ok&&!up?'var(--green)':'var(--text3)'}},up?('Uploading… '+ok+' of '+(ok+up)+' done'):(ok?'✓ '+nFiles(ok)+' uploaded':'0 files')),
    h('label',{className:'vr-lbl'},'Note — ملاحظة ',noteReq?h('span',{className:'vr-req'},'* required for “'+cur.label_en+'”'):h('span',{style:{textTransform:'none',fontWeight:400}},'(optional)')),
    h('textarea',{className:'vr-in',rows:3,value:v.note,placeholder:'Anything the QC manager should know…',onChange:function(e){var t=e.target.value;set(function(p){return Object.assign({},p,{note:t});});if(props.onDirty)props.onDirty();}}),
    h('div',{className:'vr-notify'},
      h('div',{className:'vr-st',style:{margin:0}},h('div',{className:'vr-stb',style:{background:'var(--amber)'}}),'Will be emailed'+(test?' · test only':preview?' · '+preview.total:'')),
      test?h('div',{className:'vr-sub',style:{margin:'6px 0'}},DUMMY_MAIL+(preview?' A real lot would email '+preview.total+':':'')):np.state==='loading'&&!preview?h('div',{className:'vr-sub',style:{margin:'6px 0'}},'Loading who gets the email…'):null,
      np.state==='err'&&!preview&&!test?h('div',{style:{margin:'6px 0',fontSize:12,color:'var(--amber)',display:'flex',gap:8,alignItems:'center',flexWrap:'wrap'}},'⚠ Could not load the list (slow connection). Saving still works and the email still goes out.',h('button',{type:'button',className:'btn btn-sm vr-tap',onClick:np.retry},'Try again')):null,
      preview&&preview.groups&&preview.groups.length?h('div',{className:'vr-chips',style:{margin:'6px 0'}},preview.groups.map(function(g,i){return h('span',{key:i,className:'vr-badge vr-b-board'},viaLabel(g));})):null,
      h('div',{className:'vr-sub'},'The email has the lot, container, client, reason, your note and the file count — no photos. Admins set this list.')),
    errs.length?h('div',{className:'vr-why'},errs.map(function(x,i){return h('div',{key:i},'⚠ '+x);})):null,
    lb[0]?h(Lightbox,{items:lb[0].items,index:lb[0].index,onClose:function(){lb[1](null);}}):null
  );
}

/* summary rows: identity (lot / container / client when present) + the real note text */
function sumRows(rows){return rows.filter(function(r){return r&&r[1]!=null&&String(r[1]).trim()!=='';}).reduce(function(a,r,i){
  a.push(h('span',{key:'k'+i,className:'k'},r[0]));a.push(h('span',{key:'v'+i,style:r[2]||null},r[1]));return a;},[]);}
var NOTE_STYLE={whiteSpace:'pre-wrap',background:'#fff',borderRadius:6,padding:'4px 6px',border:'1px solid var(--border)'};
/* confirm dialog shown by the form before a rejecting save */
VR.ConfirmRejectModal=function(props){return h(ConfirmRejectModal,props);};
function ConfirmRejectModal(props){
  var v=props.value,preview=useNotifyPreview(props.cropId,props.packhouseId);
  var r=(reasonsCache[props.cropId]||[]).find(function(x){return x.key===v.reason;});
  /* on the page itself, not inside the card: the glass card's blur makes it the frame for fixed boxes, so on phones
     the dialog opened below the screen, under the Save bar */
  var box=h('div',{className:'vr-scrim',onClick:function(e){if(e.target===e.currentTarget)props.onNo();}},
    h('div',{className:'vr-dlg'},
      h('h3',null,'Confirm rejection'),
      h('div',{className:'vr-sub'},'You are about to save this lot as rejected.'+(props.seasonId===DUMMY_SEASON?' '+DUMMY_MAIL:preview?' This emails '+preview.total+' '+(preview.total===1?'person':'people')+'.':'')),
      h('div',{className:'vr-sum'},sumRows([
        ['Inspection',props.inspectionId,{fontFamily:'var(--font-mono)'}],['Lot No',props.lot,{fontFamily:'var(--font-mono)'}],['Container',props.container,{fontFamily:'var(--font-mono)'}],['Client',props.client],
        ['Reason',r?r.label_en:v.reason],['Files',String(VR.okFiles(v).length)],
        ['Note',(v.note||'').trim()||'—',(v.note||'').trim()?NOTE_STYLE:null]])),
      h('div',{className:'vr-acts'},
        h('button',{type:'button',className:'btn btn-secondary',onClick:props.onNo},'Go back'),
        h('button',{type:'button',className:'btn',style:{background:'var(--red)',borderColor:'var(--red)',color:'#fff'},onClick:props.onYes},'Yes, reject'))));
  return window.ReactDOM&&ReactDOM.createPortal?ReactDOM.createPortal(box,document.body):box;
}

/* after the inspection saved: record reason + evidence (one RPC). Errors never undo the save. */
VR.submitAfterSave=function(inspectionId,v){
  if(!on()||!inspectionId||!v)return Promise.resolve(null);
  var files=VR.okFiles(v).map(function(f){return {path:f.path,name:f.name,mime:f.mime,size:f.size};});
  return supabase.rpc('submit_rejection',{p_inspection_id:inspectionId,p_reason_key:v.reason,p_note:(v.note||'').trim()||null,p_files:files}).then(function(r){
    if(r.error){console.error('[Reject] submit_rejection',r.error);
      VR.toast('Saved as rejected, but the reason and proof did not reach the server ('+r.error.message+'). Open the lot from Rejection Review to add them again.',true,12000);
      VR.refresh();return {error:r.error};}
    VR.toast('Rejection recorded — waiting for QC manager review');VR.refresh();broadcast(inspectionId);return r.data;
  },function(e){VR.toast('Saved as rejected, but the reason and proof did not reach the server. Open the lot from Rejection Review to add them again.',true,12000);VR.refresh();return {error:e};});
};
/* should the form require the panel for this R save? (not when a rejection is already open/reviewed) */
VR.needsPanel=function(batch,decision){
  if(!on()||decision!=='R')return false;
  var r=batch&&store.rows[batch.id];var k=kindOf(r);
  /* already open, reviewed, or decided by the board (a later edit is logged as decision_changed instead) */
  return !(k==='aw'||k==='conf'||k==='board'||k==='sa'||k==='sr');
};
/* inspector edit of a lot in review: decision locked (DB enforces it too) */
VR.decisionLock=function(batch){if(!on()||!batch)return null;var k=kindOf(store.rows[batch.id]);
  if(k==='aw')return 'This lot is waiting for QC manager review. The decision is locked until the QC manager decides.';
  if(k==='conf')return 'The QC manager confirmed this rejection. The decision is locked.';
  if(k==='board')return 'This lot is with the board. The decision is locked until they decide.';
  if(FINAL[k])return FINAL[k][0]+' The decision is locked.';
  return null;};
/* final decisions: [plain words, log event, words with the name, Arabic with the name, badge word in Arabic] */
var FINAL={
  exc:['An exception was granted.','qc_exception',function(n,d){return n+' granted an exception'+d+'.';},function(n,d){return 'منح '+n+' استثناءً لهذا الفحص'+d+'، والقرار مقفول.';}],
  sa:['The board allowed this lot.','board_special_accept',function(n,d){return 'The board allowed this lot'+d+' ('+n+').';},function(n,d){return 'وافق مجلس الإدارة على هذا الفحص'+d+' ('+n+')، والقرار نهائي ومقفول.';}],
  sr:['The board rejected this lot.','board_special_reject',function(n,d){return 'The board rejected this lot'+d+' ('+n+').';},function(n,d){return 'رفض مجلس الإدارة هذا الفحص'+d+' ('+n+')، والقرار نهائي ومقفول.';}]};
/* while the decision is locked the form keeps what is saved, also after a draft is restored or when the form was opened before the decision */
VR.lockedDecision=function(batch){if(!batch||!VR.decisionLock(batch))return null;var r=store.rows[batch.id];return r&&r.decision||null;};
VR.LockNote=function(props){return h(LockNote,props);};
function LockNote(props){
  VR.useStore();var b=props.batch,F=b&&FINAL[kindOf(store.rows[b.id])],msg=VR.decisionLock(b),s=uS(null),id=b&&b.id,ev=F&&F[1];
  React.useEffect(function(){s[1](null);if(!ev)return;var live=true;
    supabase.from('inspection_decision_log').select('actor_id,created_at').eq('inspection_id',id).eq('event',ev).order('seq',{ascending:false}).limit(1).then(function(r){
      var l=r.data&&r.data[0];if(!live||!l||!l.actor_id)return;
      return supabase.from('users').select('full_name').eq('id',l.actor_id).limit(1).then(function(u){var n=u.data&&u.data[0]&&u.data[0].full_name;if(live&&n)s[1]({n:n,at:l.created_at});});
    }).then(null,function(e){console.warn('[Reject] lock note',e);});
    return function(){live=false;};},[id,ev]);
  /* a second inspection of rejected goods, or a rejection replaced by one */
  var rp=uS(null),lk=!!msg&&!F&&!repOff;
  React.useEffect(function(){rp[1](null);if(!lk)return;var live=true;supabase.from('lot_repeats').select('inspection_id,earlier_id,held,final_by').eq('answer','same').or('inspection_id.eq.'+id+',earlier_id.eq.'+id).then(function(r){
      if(r.error){if(noFn(r.error))repOff=true;return;}var L=r.data||[],nx=L.filter(function(x){return x.earlier_id===id&&x.inspection_id;})[0],me=L.filter(function(x){return x.inspection_id===id&&x.held;})[0];if(live)rp[1](nx?{nx:nx.inspection_id}:me||null);},function(){});
    return function(){live=false;};},[id,lk]);
  if(!msg)return null;
  var box={fontSize:12,margin:'0 0 10px',padding:'8px 10px',borderRadius:6,background:'var(--amber-bg)',border:'1px solid var(--amber-border)',color:'#7a4a10'};
  if(!F&&rp[0]&&rp[0].nx)return h('div',{role:'status',style:box},'🔒 These goods were inspected again in ',h('b',null,rp[0].nx),'. That result replaces this one, so the decision here is locked.',h('div',{lang:'ar',dir:'rtl'},'تم فحص نفس البضاعة مرة أخرى في '+rp[0].nx+'، والقرار هنا مقفول.'));
  var at=rp[0]&&{final_by:/the board/.test(msg)?'board':/the Product Manager/.test(msg)?'decide':rp[0].final_by};   /* who has it now, also after it was escalated */
  if(!F&&rp[0]&&kindOf(store.rows[id])!=='conf')return h('div',{role:'status',style:box},'🔒 ',h('b',null,'Accepted on the second inspection.'),' It counts as rejected until '+who(at,'en').replace(/^[AT]/,function(c){return c.toLowerCase();})+' approves the new result.',h('div',{lang:'ar',dir:'rtl'},'تم قبول الفحص الثاني. '+who(at,'ar')));
  if(!F)return h('div',{style:box},'🔒 '+msg);
  var w=s[0],day=function(loc){return new Date(w.at).toLocaleDateString(loc,{day:'numeric',month:loc==='en-GB'?'short':'long',timeZone:'Africa/Cairo'});};
  return h('div',{role:'status',style:Object.assign({},box,{fontSize:13,padding:'10px 12px',color:'#6d420c'})},'🔒 ',h('b',null,w?F[2](w.n,' on '+day('en-GB')):F[0]),' The decision is locked. You can still update the other details. If you found a new problem, tell a reviewer.',
    h('div',{lang:'ar',dir:'rtl',style:{marginTop:4}},(w?F[3](w.n,' يوم '+day('ar-EG-u-nu-latn')):'القرار مقفول.')+' يمكنك تعديل باقي البيانات. إذا وجدت مشكلة جديدة، أبلغ أحد المراجعين.'));
}

/* ───────────────────────────── a rejected lot number used again ───────────────────────────── */
/* The form asks "same goods or different goods?" when the typed lot number was rejected before and that rejection still stands.
   The answer is saved just before the inspection; the database links them and holds an accepted result for a reviewer.
   Until the database part is there nothing is asked and saving works as before. */
var RE_WHY=[['sorted_again','Sorted again after the rejection','تم الفرز مرة أخرى بعد الرفض'],['not_loaded','Not loaded for some days','لم يتم التحميل لعدة أيام'],['client_asked','Client asked','طلب العميل'],['other','Other','أخرى']];
var repOff=false;
function noFn(e){return !!e&&/^(PGRST20[25]|42883|42P01)$/.test(e.code||'');}
function lotKey(s){return String(s||'').replace(/\s+/g,'').toUpperCase();}
function dayOf(d,loc){var x=new Date(String(d||'').slice(0,10)+'T12:00:00Z');return isNaN(x)?String(d||''):x.toLocaleDateString(loc||'en-GB',{day:'numeric',month:loc?'long':'short',timeZone:'UTC'});}
function traceKeys(l){return (l||[]).map(function(t){return lotKey(typeof t==='string'?t:t&&t.code);}).filter(Boolean);}
VR.reWhy=function(k){var o=RE_WHY.concat([['storage','Storage problem','مشكلة تخزين']]).filter(function(x){return x[0]===k;})[0];return o?o[1]:(k||'');};
VR.dayOf=dayOf;VR.noFn=noFn;
VR.useRepeat=function(o){
  var bump=uS(0)[1],R=React.useRef({v:{key:null,hit:null,a:null,why:'',note:'',tried:false},busy:null,busyKey:null,n:0}).current,live=React.useRef(true),nonce=uS(0);
  var key=!on()||repOff||o.cropId==='grapes'||!lotKey(o.lot)||!o.packhouseId||!o.seasonId?null:[o.cropId,o.packhouseId,o.seasonId,lotKey(o.lot),o.inspId||''].join('|');
  R.key=key;R.o=o;
  function paint(){if(live.current)bump(function(n){return n+1;});}
  function set(p){R.v=Object.assign({},R.v,p);if(R.o.onDirty)R.o.onDirty();paint();}
  /* resolves to the earlier rejection, null = nothing to ask, undefined = could not check */
  function check(k){
    if(!k||repOff)return Promise.resolve(null);
    if(R.v.key===k)return Promise.resolve(R.v.hit);
    if(R.busy&&R.busyKey===k)return R.busy;
    var q=R.o;R.busyKey=k;
    var p=R.busy=Promise.resolve(supabase.rpc('lot_repeat_check',{p_product_id:q.cropId,p_packhouse_id:q.packhouseId,p_season_id:q.seasonId,p_lot:q.lot,p_inspection_id:q.inspId||null})).then(function(r){return r||{error:{}};},function(e){return {error:e||{}};}).then(function(r){
      if(R.busy===p){R.busy=null;R.busyKey=null;}
      if(r.error){if(noFn(r.error))repOff=true;else console.warn('[Reject] lot check',r.error.message);return noFn(r.error)?null:undefined;}
      var h=r.data||null;
      if(R.key===k){var same=h&&R.v.hit&&h.id===R.v.hit.id;R.v=same?Object.assign({},R.v,{key:k,hit:h}):{key:k,hit:h,a:null,why:'',note:'',tried:false};paint();}
      return h;});
    return p;
  }
  React.useEffect(function(){live.current=true;return function(){live.current=false;};},[]);
  React.useEffect(function(){if(!key){if(R.v.hit){R.v={key:null,hit:null,a:null,why:'',note:'',tried:false};paint();}return;}
    var t=setTimeout(function(){check(key);},400);return function(){clearTimeout(t);};},[key,nonce[0]]);
  var v=R.v,hit=key&&v.key===key?v.hit:null;
  function problems(){var x=R.v,L='Lot '+(x.hit&&x.hit.lot||'')+' was rejected before \u2014 ';if(!x.hit||x.key!==R.key)return [];
    if(!x.a)return [L+'choose same goods or different goods'];
    if(x.a==='same'&&!x.why)return [L+'choose why it is inspected again'];
    if((x.a==='different'||x.why==='other')&&!x.note.trim())return [L+(x.a==='same'?'write why it is inspected again':'write why the number is used again')];return [];}
  return {hit:hit,same:!!hit&&v.a==='same',
    problems:problems,
    /* right before the save: null = go on, or the words to show */
    before:function(){return check(R.key).then(function(h){
      if(!h)return null;var p=problems();if(p.length){R.v=Object.assign({},R.v,{tried:true});paint();return 'Not saved yet. '+p[0]+'.';}
      var x=R.v;return Promise.resolve(supabase.rpc('lot_repeat_answer',{p_earlier_id:x.hit.id,p_answer:x.a,p_reason:x.a==='same'?x.why:null,p_note:x.note.trim()||null,p_inspection_id:R.o.inspId||null})).then(function(r){return r.error?'Not saved. Your answer about lot '+x.hit.lot+' did not reach the server. Tap Save again.':null;},function(){return 'Not saved. No connection. Tap Save again.';});});},
    saved:function(decision){var x=R.v;if(x.hit&&x.key===R.key&&x.a==='same'&&decision==='A')VR.toast('Saved. '+who(x.hit,'en')+' must approve before it counts as accepted.',false,9000);
      R.v={key:null,hit:null,a:null,why:'',note:'',tried:false};nonce[1](function(n){return n+1;});},
    box:function(err){return hit?h(RepeatBox,{v:v,set:set,traces:o.traces,err:err}):null;},
    decisionNote:function(decision){return hit&&v.a==='same'&&decision==='A'?h('div',{className:'vr-info',style:{marginTop:10}},'↻ These goods were rejected before. '+who(hit,'en')+' must approve before this counts as accepted.',h('div',{lang:'ar',dir:'rtl'},who(hit,'ar'))):null;}};
};
function who(h,l){var f=h.final_by;return l==='ar'?(f==='board'?'يجب أن يوافق مجلس الإدارة قبل اعتماده.':f?'يجب أن يوافق مدير المنتج قبل اعتماده.':'يجب أن يوافق أحد المراجعين قبل اعتماده.'):f==='board'?'The board':f?'The Product Manager':'A reviewer';}
function RepeatBox(p){
  var v=p.v,x=v.hit,mine=traceKeys(p.traces),same=(x.traces||[]).some(function(t){return mine.indexOf(t)>=0;}),bad=v.tried||p.err;
  function ar(t){return h('div',{lang:'ar',dir:'rtl',style:{marginTop:2}},t);}
  function change(){p.set({a:null,why:'',note:'',tried:false});}
  var acts={display:'flex',gap:8,flexWrap:'wrap',marginTop:10},need=function(on){return on?{borderColor:'var(--red)'}:null;};
  var note=function(ph){return h('input',{className:'vr-in','aria-label':'Reason',maxLength:300,value:v.note,placeholder:ph,style:Object.assign({marginTop:8,width:'100%',boxSizing:'border-box'},need(bad&&!v.note.trim())),onChange:function(e){p.set({note:e.target.value});}});};
  var back=h('button',{type:'button',className:'btn btn-secondary btn-sm vr-tap',onClick:change},'Change my answer');
  var st={gridColumn:'1 / -1',pointerEvents:'auto',opacity:1,fontSize:13,lineHeight:1.5,padding:'12px 14px',borderRadius:10,border:'1px solid '+(bad?'var(--red)':'var(--amber-border)'),background:'var(--amber-bg)',color:'#5f3d0c'};
  if(!v.a)return h('div',{role:'alert','data-field':'repeat',className:'vr-repeat',style:st},
    h('div',null,h('b',{style:{fontSize:15,color:'#3f2807'}},'⚠ Lot '+x.lot+' was rejected on '+dayOf(x.date)),' ('+x.id+(x.total!=null?', '+Number(x.total).toFixed(2)+'% total defect':'')+'). Are these the same goods?'),
    ar('تم رفض اللوط '+x.lot+' يوم '+dayOf(x.date,'ar-EG-u-nu-latn')+'. هل هذه نفس البضاعة؟'),
    same?h('div',{style:{marginTop:8}},h('b',null,'The traceability code is the same as last time, so these are probably the same goods.'),ar('كود التتبع هو نفس الكود السابق، فغالبًا هي نفس البضاعة.')):null,
    h('div',{style:acts},[['same','Same goods, inspected again','نفس البضاعة، فحص مرة أخرى'],['different','Different goods','بضاعة مختلفة']].map(function(b,i){
      return h('button',{key:b[0],type:'button',className:'btn vr-tap '+(same&&!i?'btn-primary':'btn-secondary'),style:{height:'auto',minHeight:48,flexDirection:'column',padding:'8px 16px'},onClick:function(){p.set({a:b[0],why:'',note:'',tried:false});}},h('b',null,b[1]),h('span',{lang:'ar',dir:'rtl',style:{fontWeight:400}},b[2]));})),
    h('div',{style:{marginTop:8,color:bad?'var(--red)':undefined,fontWeight:bad?600:400}},'The inspection can’t be saved until one is chosen.'));
  if(v.a==='same')return h('div',{'data-field':'repeat',className:'vr-repeat',style:st},
    h('b',{style:{fontSize:15,color:'#3f2807'}},'↻ Second inspection of lot '+x.lot),h('div',null,'Linked to '+x.id+', rejected '+dayOf(x.date)+(x.total!=null?', '+Number(x.total).toFixed(2)+'%':'')+'.'),
    ar('فحص جديد للوط '+x.lot+'، مرتبط بالفحص المرفوض يوم '+dayOf(x.date,'ar-EG-u-nu-latn')+'.'),
    h('label',{className:'vr-lbl',htmlFor:'vr-why'},'Why is it inspected again? ',h('span',{className:'vr-req'},'*')),
    h('select',{id:'vr-why',className:'vr-in',value:v.why,style:Object.assign({width:'100%',maxWidth:460},need(bad&&!v.why)),onChange:function(e){p.set({why:e.target.value});}},h('option',{value:''},'Choose a reason…'),RE_WHY.map(function(r){return h('option',{key:r[0],value:r[0]},r[1]+' · '+r[2]);})),
    v.why?note(v.why==='other'?'Write the reason · اكتب السبب':'Note (optional) · ملاحظة'):null,
    h('div',{style:{marginTop:8}},h('b',null,'If you accept it, '+who(x,'en').replace(/^[AT]/,function(c){return c.toLowerCase();})+' must approve before it counts as accepted.'),ar('إذا قبلت الفحص، '+who(x,'ar'))),
    h('div',{style:acts},back));
  return h('div',{'data-field':'repeat',className:'vr-repeat',style:st},
    h('b',{style:{fontSize:15,color:'#3f2807'}},'Different goods with the same lot number'),h('div',null,'Not linked. This inspection has its own decision.'),ar('بضاعة مختلفة بنفس رقم اللوط. هذا الفحص له قرار مستقل.'),
    h('div',{className:'vr-lbl'},'Why is the number used again? ',h('span',{className:'vr-req'},'*')),note('Write the reason · اكتب السبب'),
    same?h('div',{style:{marginTop:8}},h('b',null,'⚠ The traceability code is the same as the rejected goods. Check before you save. Reviewers will see your reason.'),ar('كود التتبع هو نفس كود البضاعة المرفوضة. تأكد قبل الحفظ، وسيظهر السبب للمراجعين.')):null,
    h('div',{style:acts},back));
}

/* ───────────────────────────── photo viewer ───────────────────────────── */
/* saved HEIC photos are converted for the viewer by heic.js; a thumbnail stays a background picture for everything else */
var Img=window.DalosHeic?window.DalosHeic.Img:'img';
function heicThumb(url,f){return url&&window.DalosHeic&&window.DalosHeic.isHeic({mime:f.mime,name:f.name})?h(Img,{src:url,name:f.name,mime:f.mime,'data-small':1,alt:f.name||'Photo',style:{width:'100%',height:'100%',objectFit:'contain'}}):null;}
VR.Lightbox=function(props){return h(Lightbox,props);};
function Lightbox(props){
  var items=props.items||[];var s=uS(props.index||0),i=s[0],setI=s[1];var z=uS(1),zoom=z[0],setZoom=z[1];
  var touch=React.useRef(null);
  function go(d){setZoom(1);setI(function(x){return (x+d+items.length)%items.length;});}
  React.useEffect(function(){function k(e){if(e.key==='Escape')props.onClose();else if(e.key==='ArrowRight')go(1);else if(e.key==='ArrowLeft')go(-1);}
    window.addEventListener('keydown',k,true);return function(){window.removeEventListener('keydown',k,true);};},[items.length]);
  var it=items[i]||{};
  return h('div',{className:'vr-lb',role:'dialog','aria-label':'Photo viewer',
      onTouchStart:function(e){if(e.touches.length===1)touch.current={x:e.touches[0].clientX,y:e.touches[0].clientY};else touch.current=null;},
      onTouchEnd:function(e){var t=touch.current;touch.current=null;if(!t||zoom!==1)return;var c=e.changedTouches[0],dx=c.clientX-t.x,dy=c.clientY-t.y;
        if(Math.abs(dx)>60&&Math.abs(dx)>Math.abs(dy))go(dx<0?1:-1);else if(dy>90&&Math.abs(dy)>Math.abs(dx))props.onClose();}},
    h('div',{className:'vr-lb-top'},
      h('span',null,items.length>1?(i+1)+' of '+items.length:''),
      h('span',{className:'grow'},[it.name,it.caption].filter(Boolean).join(' · ')),
      h('button',{type:'button','aria-label':'Zoom out',onClick:function(){setZoom(function(x){return Math.max(1,x-0.5);});}},'−'),
      h('button',{type:'button','aria-label':'Zoom in',onClick:function(){setZoom(function(x){return Math.min(4,x+0.5);});}},'+'),
      h('button',{type:'button','aria-label':'Close',onClick:props.onClose},'✕')),
    h('div',{className:'vr-lb-stage',onWheel:function(e){if(!e.ctrlKey&&!e.metaKey&&Math.abs(e.deltaY)<4)return;setZoom(function(x){return Math.min(4,Math.max(1,x-(e.deltaY>0?0.25:-0.25)));});}},
      it.url?h(Img,Object.assign(window.DalosHeic?{name:it.name,mime:it.mime}:{},{src:it.url,alt:it.name||'Evidence',draggable:false,style:{transform:'scale('+zoom+')',cursor:zoom>1?'zoom-out':'zoom-in'},
        onClick:function(){setZoom(function(x){return x>1?1:2;});}})):null,
      items.length>1?h('button',{type:'button',className:'vr-lb-nav l','aria-label':'Previous',onClick:function(){go(-1);}},'‹'):null,
      items.length>1?h('button',{type:'button',className:'vr-lb-nav r','aria-label':'Next',onClick:function(){go(1);}},'›'):null));
}
/* signed URLs for private evidence, refreshed every 9 minutes while mounted */
function useSignedUrls(paths){
  var s=uS({});var key=(paths||[]).join('|');
  React.useEffect(function(){if(!paths||!paths.length){s[1]({});return;}var live=true;
    function load(){supabase.storage.from(BUCKET).createSignedUrls(paths,600).then(function(r){if(!live||r.error)return;var m={};(r.data||[]).forEach(function(x){if(x.signedUrl)m[x.path]=x.signedUrl;});s[1](m);});}
    load();var t=setInterval(load,9*60*1000);return function(){live=false;clearInterval(t);};},[key]);
  return s[0];
}

/* ───────────────────────────── badges / banner ───────────────────────────── */
var KIND={aw:['vr-b-aw','Awaiting QC review'],miss:['vr-b-miss','⚠ Proof missing'],conf:['vr-b-conf','Rejected – confirmed'],exc:['vr-b-exc','★ Exception granted'],
  board:['vr-b-board','⬆ With the board'],sa:['vr-b-sa','★ Special Accept'],sr:['vr-b-sr','★ Special Reject'],leg:['vr-b-leg','Rejected (before new flow)']};
/* rejection_v2.js answers here for a lot that is with the Product Manager: {badge,short,wait}. The lot itself is still 'awaiting' */
VR.stage=function(){return null;};
VR.Pill=function(props){var s=props.id&&VR.stage(props.id),k=s?s.badge:KIND[props.kind];return k?h('span',{className:'vr-badge '+k[0]},k[1]):null;};

/* Listing status: review-state label (same words as the side panel) for lots in the flow; otherwise the caller's badge.
   compact=true → small tag style used by the Recent sessions list. Legacy lots keep the plain status. */
var KIND_TONE={aw:'var(--amber)',miss:'var(--amber)',conf:'#b04010',exc:'var(--green)',board:'#2a50c0',sa:'#6a10b0',sr:'#b04010'};
VR.StatusLabel=function(props){return h(StatusLabel,props);};
function StatusLabel(props){
  var rows=VR.useStore();var b=props.batch;var k=b?kindOf(rows[b.id]):null;
  if(!k||k==='leg'||!KIND[k])return props.fallback||null;
  var sg=VR.stage(b.id);
  if(props.compact){var c=sg?KIND_TONE.board:KIND_TONE[k];return h('span',{style:{fontSize:10,fontWeight:600,color:c,border:'1px solid '+c,borderRadius:4,padding:'0 5px',flexShrink:0,whiteSpace:'nowrap'}},sg?sg.badge[1]:KIND[k][1]);}
  return h(VR.Pill,{kind:k,id:b.id});
}

/* FGView detail panel banner: one tap to the review page */
VR.DetailBanner=function(props){return h(DetailBanner,props);};
function DetailBanner(props){
  var rows=VR.useStore();var b=props.batch;if(!b)return null;var k=kindOf(rows[b.id]);
  if(!k||k==='leg')return null;
  return h('div',{className:'vr-dbanner'},h(VR.Pill,{kind:k,id:b.id}),h('span',{style:{flex:1}}),
    h('button',{type:'button',className:'btn btn-sm',onClick:function(){props.onOpen&&props.onOpen(b.id);}},(k==='aw'&&!VR.stage(b.id)&&VR.canReview(props.currentUser))?'Review now →':'Open rejection →'));
}

/* ───────────────────────────── review page ───────────────────────────── */
VR.ReviewPage=function(props){return h(ReviewPage,props);};
function ReviewPage(props){
  var id=props.id,cfg=props.config||{},me=props.currentUser||{};
  var st=uS({loading:true}),d=st[0],setD=st[1];
  var lbS=uS(null);var dlg=uS(null);
  var qc=uS({choice:null,exr:null,note:'',tried:false}),Q=qc[0],setQ=qc[1];
  var bd=uS({choice:null,note:'',tried:false}),B=bd[0],setB=bd[1];
  var fix=uS(VR.emptyValue()),busy=uS(false);
  var full=uS(false);
  function load(){
    setD(function(p){return Object.assign({},p,{loading:true,err:null});});
    Promise.all([
      supabase.from('inspections').select('id,season_id,packhouse_id,product_id,variety_id,client_id,sub_client_id,farm_id,lot_number,container_number,date,decision,status,avg_total_defect,has_critical,review_state,created_by').eq('id',id).single(),
      supabase.from('inspection_decision_log').select('*').eq('inspection_id',id).order('seq',{ascending:true}),
      supabase.from('inspection_clearance').select('item_index,status').eq('inspection_id',id),
      supabase.from('inspection_sticker_checks').select('field_key,confirmed').eq('inspection_id',id)
    ]).then(function(rs){
      if(rs[0].error){setD({loading:false,err:rs[0].error.message});return;}
      var log=rs[1].data||[];var ids={};log.forEach(function(l){if(l.actor_id)ids[l.actor_id]=1;});if(rs[0].data.created_by)ids[rs[0].data.created_by]=1;
      var idl=Object.keys(ids);
      (idl.length?supabase.from('users').select('id,full_name').in('id',idl):Promise.resolve({data:[]})).then(function(u){
        var names={};(u.data||[]).forEach(function(x){names[x.id]=x.full_name;});
        setD({loading:false,insp:rs[0].data,log:log,clear:rs[2].data||[],stick:rs[3].data||[],names:names});
      });
      VR.loadReasons(rs[0].data.product_id);
    },function(e){setD({loading:false,err:String(e&&e.message||e)});});
  }
  React.useEffect(load,[id]);
  var i=d.insp,log=d.log||[];
  var lastRej=null,lastEv=null,openRej=false;
  log.forEach(function(l){if(l.event==='rejected'){lastRej=l;openRej=true;lastEv=null;}
    else if(l.event==='evidence_added'&&lastRej)lastEv=l;
    else if(['qc_confirmed','qc_exception','sent_to_board','board_special_accept','board_special_reject','legacy_confirmed'].indexOf(l.event)>=0)openRej=false;});
  var files=(lastEv&&lastEv.files)||[];
  var urls=useSignedUrls(files.map(function(f){return f.path;}));
  var isPt=!!i&&i.product_id==='potatoes'; /* no line clearance, bags instead of pallets */
  if(full[0])return h(FullInspection,{id:id,config:cfg,onBack:function(){full[1](false);window.scrollTo(0,0);},onEdit:props.onEdit&&i&&i.season_id===cfg.activeSeasonId?props.onEdit:null});
  if(d.loading&&!i)return h('div',{className:'vr-card'},'Loading inspection…');
  if(d.err)return h('div',{className:'vr-card'},h('div',{style:{color:'var(--red)'}},'Could not load '+id+': '+d.err),h('button',{className:'btn btn-sm',style:{marginTop:8},onClick:load},'Retry'),' ',h('button',{className:'btn btn-sm',onClick:props.onBack},'Back'));
  var row=Object.assign({},i);var k=kindOf(row);if(k==='aw'&&!lastRej)k='miss';
  var names=d.names||{};function nm(uid){return names[uid]||'—';}
  var product=(cfg.products||[]).find(function(p){return p.id===i.product_id;});
  var ph=(cfg.packhouses||[]).find(function(p){return p.id===i.packhouse_id;});
  var vName=(cfg.varietiesIdToName||{})[i.variety_id]||'';
  var client=(i.sub_client_id&&(cfg.subClientsIdToName||{})[i.sub_client_id])||(cfg.clientsIdToName||{})[i.client_id]||'';
  var farm=(cfg.farmsIdToName||{})[i.farm_id]||'';
  var clearOk=d.clear.filter(function(c){return c.status==='Compliant';}).length;
  var stickOk=d.stick.filter(function(c){return c.confirmed;}).length;
  var canReview=VR.canReview(me)&&k==='aw';
  var canBoard=VR.canBoard(me)&&i.status==='Escalated';
  var canFix=VR.canReject(me)&&(k==='miss')&&i.decision==='R'&&i.status==='Rejected';

  function decideQc(){setQ(function(p){return Object.assign({},p,{tried:true});});
    var w=qcErrs(Q);if(w.length)return;dlg[1]('qc');}
  function qcErrs(q){var w=[];if(!q.choice)w.push('Choose one outcome.');else if(q.choice==='exception'){if(!q.exr)w.push('Pick an exception reason.');if(!q.note.trim())w.push('Write why this lot is allowed.');}else if(q.choice==='board'&&!q.note.trim())w.push('Write what the board should decide.');return w;}
  function sendQc(){busy[1](true);
    supabase.rpc('qc_review_decide',{p_inspection_id:id,p_outcome:Q.choice,p_exception_reason:Q.choice==='exception'?Q.exr:null,p_note:Q.note.trim()||null}).then(function(r){
      busy[1](false);dlg[1](null);
      if(r.error){VR.toast('Could not save the decision: '+r.error.message,true);return;}
      VR.toast('Decision saved in the log ✓');setQ({choice:null,exr:null,note:'',tried:false});VR.refresh();load();broadcast(id);props.onChanged&&props.onChanged(id);});}
  function sendBoard(){busy[1](true);
    supabase.rpc('board_decide',{p_inspection_id:id,p_decision:B.choice,p_comment:B.note.trim()||null}).then(function(r){
      busy[1](false);dlg[1](null);
      if(r.error){VR.toast('Could not save the board decision: '+r.error.message,true);return;}
      VR.toast('Board decision saved ✓');setB({choice:null,note:'',tried:false});VR.refresh();load();broadcast(id);props.onChanged&&props.onChanged(id);});}
  function sendFix(){var e=VR.panelErrors(fix[0],i.product_id);if(e.length){VR.toast(e[0],true);return;}busy[1](true);
    VR.submitAfterSave(id,fix[0]).then(function(r){busy[1](false);if(r&&!r.error){fix[1](VR.emptyValue());load();}});}

  var BAN={aw:['','✕','Rejected — awaiting QC review'],miss:[' miss','!','Saved as rejected — proof missing'],conf:[' conf','✓','Rejection confirmed'],exc:[' exc','★','Exception granted'],
    board:[' board','⬆','With the Senior Board'],sa:[' exc','★','Special Accept (board)'],sr:[' conf','★','Special Reject (board)'],leg:[' conf','✕','Rejected before the new flow']}[k]||['','•',i.status||''];
  var banSub=lastRej?('by '+nm(lastRej.actor_id)+' · '+fmtWhen(lastRej.created_at)+' · '+nFiles(files.length)):(k==='miss'?'The inspection was saved as R, but no reason or evidence was recorded.':'');
  var imgs=files.filter(function(f){return !/pdf/.test(f.mime||'')&&urls[f.path];});

  var left=h('div',null,
    h('div',{className:'vr-ban'+BAN[0]},h('div',{className:'i'},BAN[1]),h('div',null,h('b',null,BAN[2]),h('span',null,banSub))),
    h('div',{className:'vr-card'},h('div',{className:'vr-st'},h('div',{className:'vr-stb',style:{background:'var(--red)'}}),'Photos and files'),
      files.length?h('div',{className:'vr-thumbs',style:{marginTop:0}},files.map(function(f){var u=urls[f.path],pdf=/pdf/.test(f.mime||''),hp=pdf?null:heicThumb(u,f);
        return h('div',{key:f.path,className:'vr-th'+(!u?' ld':''),style:u&&!pdf&&!hp?{backgroundImage:'url('+u+')'}:null,title:f.name,
          onClick:function(){if(!u)return;if(pdf){window.open(u,'_blank','noopener');return;}var ix=imgs.indexOf(f);lbS[1]({items:imgs.map(function(x){return {url:urls[x.path],name:x.name,mime:x.mime,caption:lastEv?nm(lastEv.actor_id)+' · '+fmtWhen(lastEv.created_at):''};}),index:ix<0?0:ix});}},
          pdf?'PDF':hp);})):h('div',{className:'vr-sub'},'No evidence on file.')),
    h('div',{className:'vr-card'},h('div',{className:'vr-st'},h('div',{className:'vr-stb'}),'Lot details'),
      h('div',{className:'vr-kv'},[['Inspection',h('span',{className:'vr-lot'},i.id)],['Lot No',i.lot_number?h('span',{className:'vr-lot'},i.lot_number):'—'],['Product',(product&&product.name)||i.product_id],['Variety',vName||'—'],['Packhouse',(ph&&ph.name)||i.packhouse_id],['Client',client||'—'],['Farm',farm||'—'],['Date',i.date||'—'],[isPt&&isVessel(i.container_number)?'Vessel / truck':'Container',i.container_number||'—']]
        .map(function(x,ix){return h('div',{key:ix},h('div',{className:'k'},x[0]),h('div',null,x[1]));})),
      h('div',{className:'vr-st',style:{margin:'14px 0 8px'}},h('div',{className:'vr-stb',style:{background:'var(--red)'}}),'Summary'),
      h('div',{className:'vr-kv'},
        h('div',null,h('div',{className:'k'},'Avg total defect'),h('div',{style:{fontFamily:'var(--font-mono)',fontSize:16,color:(i.avg_total_defect||0)>10?'var(--red)':'var(--text)'}},i.avg_total_defect!=null?Number(i.avg_total_defect).toFixed(2)+'%':'—')),
        h('div',null,h('div',{className:'k'},'Critical defect'),h('div',{style:{color:i.has_critical?'var(--red)':'var(--green)',fontWeight:600}},i.has_critical?'Yes':'No'))),
      (d.clear.length||d.stick.length)?h('div',{className:((!isPt&&clearOk<4)||stickOk<d.stick.length)?'vr-warn':'vr-info'},(isPt?'':'Line clearance '+clearOk+'/'+(d.clear.length||4)+' compliant · ')+'Sticker '+stickOk+'/'+(d.stick.length||13)+' confirmed'):null,
      h('div',{style:{marginTop:12}},h('button',{type:'button',className:'btn',onClick:function(){full[1](true);window.scrollTo(0,0);}},'📋 Open full inspection'))));

  var recap=lastRej?h('div',{className:'vr-recap'},
    h('div',{style:{display:'flex',gap:8}},h('b',{style:{flex:1}},'Inspector’s report'),h('span',{className:'vr-sub'},'🔒 Read-only')),
    h('div',{style:{marginTop:4}},h('span',{className:'vr-badge',style:{background:'var(--red-bg)',borderColor:'var(--red-border)',color:'var(--red)'}},reasonLabel(i.product_id,lastRej.reason_key,lastRej.meta)),h('span',{className:'vr-sub'},' · '+nFiles(files.length))),
    h('div',{className:'note'},h('span',{className:'vr-sub'},'Inspector’s note · '+nm(lastRej.actor_id)),h('br'),lastRej.note||h('i',null,'No note was added.'))):null;

  var action=null;
  if(canReview){
    var w=Q.tried?qcErrs(Q):[];
    function opt(key,cls,t,s){return h('button',{type:'button',key:key,className:'vr-opt '+cls+(Q.choice===key?' sel':''),onClick:function(){setQ(function(p){return p.choice===key?p:{choice:key,exr:null,note:'',tried:false};});}},h('b',null,t),h('span',null,s));}
    action=h('div',{className:'vr-card',style:{border:'2px solid var(--amber-border)'}},
      h('div',{className:'vr-st'},h('div',{className:'vr-stb',style:{background:'var(--amber)'}}),'QC manager review'),
      h('div',{className:'vr-sub'},'Check the inspector’s report, then choose one outcome. Your note goes in the log and cannot be edited.'),recap,
      h('div',{className:'vr-opts'},opt('confirm','c','Confirm rejection','The lot stays rejected'),opt('exception','e','Grant exception','Allow this lot, with a reason'),opt('board','b','Send to board','The Senior Board decides')),
      Q.choice==='exception'?h('div',null,h('label',{className:'vr-lbl'},'Exception reason ',h('span',{className:'vr-req'},'*')),
        h('div',{className:'vr-chips'},Object.keys(EXC).map(function(x){return h('button',{key:x,type:'button',className:'vr-chip'+(Q.exr===x?' selg':''),title:EXC_AR[x],onClick:function(){setQ(function(p){return Object.assign({},p,{exr:x});});}},EXC[x]);}))):null,
      Q.choice?h('div',null,h('label',{className:'vr-lbl'},Q.choice==='exception'?'Why is this lot allowed? ':Q.choice==='board'?'What should the board decide? ':'Note (optional)',Q.choice!=='confirm'?h('span',{className:'vr-req'},'*'):null),
        h('textarea',{className:'vr-in',rows:3,value:Q.note,onChange:function(e){var t=e.target.value;setQ(function(p){return Object.assign({},p,{note:t});});}})):null,
      w.length?h('div',{className:'vr-why'},w.map(function(x,ix){return h('div',{key:ix},'⚠ '+x);})):null,
      h('div',{className:'vr-acts'},h('button',{type:'button',className:'btn btn-primary vr-tap',onClick:decideQc},'Save decision')));
  } else if(canBoard){
    var bw=B.tried&&!B.choice?['Choose Special Accept or Special Reject.']:[];
    action=h('div',{className:'vr-card',style:{border:'2px solid #a0b4e8'}},
      h('div',{className:'vr-st'},h('div',{className:'vr-stb',style:{background:'#2a50c0'}}),'Senior Board decision'),recap,
      h('div',{className:'vr-opts',style:{gridTemplateColumns:'1fr 1fr'}},
        h('button',{type:'button',className:'vr-opt sa'+(B.choice==='SA'?' sel':''),onClick:function(){setB(function(p){return Object.assign({},p,{choice:'SA'});});}},h('b',null,'★ Special Accept'),h('span',null,'Accept despite failed QC')),
        h('button',{type:'button',className:'vr-opt c'+(B.choice==='SR'?' sel':''),onClick:function(){setB(function(p){return Object.assign({},p,{choice:'SR'});});}},h('b',null,'★ Special Reject'),h('span',null,'Confirm the rejection'))),
      h('label',{className:'vr-lbl'},'Board comment'),h('textarea',{className:'vr-in',rows:3,value:B.note,onChange:function(e){var t=e.target.value;setB(function(p){return Object.assign({},p,{note:t});});}}),
      bw.length?h('div',{className:'vr-why'},h('div',null,'⚠ '+bw[0])):null,
      h('div',{className:'vr-acts'},h('button',{type:'button',className:'btn btn-primary',onClick:function(){setB(function(p){return Object.assign({},p,{tried:true});});if(B.choice)dlg[1]('board');}},'Save board decision')));
  } else if(canFix){
    action=h('div',null,h('div',{className:'vr-warn',style:{marginTop:0,marginBottom:10}},'This lot was saved as rejected without a reason or proof. Add them below — then it goes to QC manager review.'),
      h(RejectPanel,{value:fix[0],onChange:fix[1],cropId:i.product_id,packhouseId:i.packhouse_id,seasonId:i.season_id,showErrors:true}),
      h('div',{className:'vr-acts',style:{marginTop:-4,marginBottom:10}},h('button',{type:'button',className:'btn',disabled:busy[0]||VR.isUploading(fix[0]),style:{background:'var(--red)',borderColor:'var(--red)',color:'#fff'},onClick:sendFix},busy[0]?'Sending…':'Send rejection')));
  } else if(recap){
    action=h('div',{className:'vr-card'},h('div',{className:'vr-st'},h('div',{className:'vr-stb'}),'Rejection'),recap,k==='aw'?h('div',{className:'vr-sub'},'Waiting for the QC manager’s decision.'):null);
  }

  var right=h('div',null,action,h(LogCard,{log:log,names:names,productId:i.product_id,pending:k==='aw'?'Waiting for the QC manager’s decision…':(k==='board'?'Waiting for the Senior Board: Special Accept or Special Reject.':null)}));

  var Qdlg=null;
  if(dlg[0]==='qc'){var m={confirm:['Confirm rejection','The lot stays rejected. Your note goes in the log and cannot be edited.','Yes, confirm rejection','var(--red)'],
      exception:['Grant exception','The lot can go ahead and counts as Accepted. Your reason and note go in the log and cannot be edited.','Yes, grant exception','#6a10b0'],
      board:['Send to board','The lot moves to the Senior Board, who decide Special Accept or Special Reject. Your note goes in the log.','Yes, send to board','#2a50c0']}[Q.choice];
    Qdlg=h('div',{className:'vr-scrim'},h('div',{className:'vr-dlg'},h('h3',null,m[0]),h('div',{className:'vr-sub'},m[1]),
      h('div',{className:'vr-sum'},sumRows([['Inspection',id,{fontFamily:'var(--font-mono)'}],['Lot No',i.lot_number,{fontFamily:'var(--font-mono)'}],['Container',i.container_number,{fontFamily:'var(--font-mono)'}],['Client',client],
        ['Exception reason',Q.choice==='exception'?EXC[Q.exr]:null],['Note',Q.note.trim()||'—',Q.note.trim()?NOTE_STYLE:null]])),
      h('div',{className:'vr-acts'},h('button',{type:'button',className:'btn btn-secondary',disabled:busy[0],onClick:function(){dlg[1](null);}},'Go back'),
        h('button',{type:'button',className:'btn',disabled:busy[0],style:{background:m[3],borderColor:m[3],color:'#fff'},onClick:sendQc},busy[0]?'Saving…':m[2]))));}
  if(dlg[0]==='board'){
    Qdlg=h('div',{className:'vr-scrim'},h('div',{className:'vr-dlg'},h('h3',null,B.choice==='SA'?'Special Accept':'Special Reject'),h('div',{className:'vr-sub'},'This is the final decision for this lot. It goes in the log and cannot be edited.'),
      h('div',{className:'vr-sum'},sumRows([['Inspection',id,{fontFamily:'var(--font-mono)'}],['Lot No',i.lot_number,{fontFamily:'var(--font-mono)'}],['Container',i.container_number,{fontFamily:'var(--font-mono)'}],['Client',client],['Comment',B.note.trim()||'—',B.note.trim()?NOTE_STYLE:null]])),
      h('div',{className:'vr-acts'},h('button',{type:'button',className:'btn btn-secondary',disabled:busy[0],onClick:function(){dlg[1](null);}},'Go back'),
        h('button',{type:'button',className:'btn btn-primary',disabled:busy[0],onClick:sendBoard},busy[0]?'Saving…':'Yes, save'))));}

  return h('div',{style:{maxWidth:1100,margin:'0 auto'}},
    h('div',{style:{display:'flex',alignItems:'center',gap:10,marginBottom:10,flexWrap:'wrap'}},
      h('button',{type:'button',className:'btn btn-secondary btn-sm vr-tap',onClick:props.onBack},'← Back'),
      h('div',{style:{fontFamily:'var(--font-display)',fontSize:22,flex:1,minWidth:0}},'Inspection ',h('span',{style:{fontFamily:'var(--font-mono)',fontSize:16,whiteSpace:'nowrap'}},id)),
      h(VR.Pill,{kind:k})),
    h('div',{className:'vr-two'},left,right),
    lbS[0]?h(Lightbox,{items:lbS[0].items,index:lbS[0].index,onClose:function(){lbS[1](null);}}):null,Qdlg);
}

/* potatoes save 'Vessel / Truck' (pivots.js ptParseRef); container numbers never contain ' / ' */
function isVessel(ref){return String(ref||'').indexOf(' / ')>0;}
/* ───────────────────────────── full inspection (read-only while in review) ───────────────────────────── */
var STICK=[['product','Product','المنتج'],['variety','Variety','الصنف'],['cls','Class','الدرجة'],['phName','Packhouse','محطة التعبئة'],['phCode','PH code','كود المحطة'],['farmCode','Farm code','كود المزرعة'],
  ['packDate','Packing date','تاريخ التعبئة'],['netWt','Net weight','الوزن الصافي'],['trace','Trace code','كود التتبع'],['ggn','GGN','GGN'],['lot','LOT No','رقم اللوط'],['importer','Imported by','المستورد'],['origin','Country of origin','بلد المنشأ']];
function f2(x){return (Math.round((+x||0)*100)/100).toFixed(2);}
function f1(x){return (Math.round((+x||0)*10)/10).toFixed(1);}
function FullInspection(props){
  var id=props.id,cfg=props.config||{};
  var st=uS({loading:true}),d=st[0],setD=st[1];var pal=uS('all');var lb=uS(null);
  React.useEffect(function(){var live=true;
    Promise.all([
      supabase.from('inspections').select('id,season_id,product_id,packhouse_id,variety_id,client_id,sub_client_id,country_id,farm_id,plot,lot_number,container_number,date,packing,labelling,wax,carton_type_id,carton_color,carton_company,transport_mode,vessel,truck_no,packing_location,harvest_type,data_loggers,extra_varieties,variety_type,variety2_id,trace_codes,trace_code,sticker_image_url,decision,status,review_state,avg_total_defect,has_critical').eq('id',id).single(),
      supabase.from('inspection_clearance').select('item_index,status').eq('inspection_id',id),
      supabase.from('inspection_sticker_checks').select('field_key,confirmed').eq('inspection_id',id),
      supabase.from('pallets').select('id,pallet_number,container_number').eq('inspection_id',id),
      supabase.from('sample_rows').select('id,pallet_id,sample_number,size,carton_weight,brix,brix_v2,sample_result,sample_variety_id,extra_fields,notes,sample_defect_readings(value,defects(key,name_en,name_ar,severity,display_order))').eq('inspection_id',id).order('sample_number')
    ]).then(function(rs){if(!live)return;var bad=rs.filter(function(r){return r.error;})[0];if(bad){setD({loading:false,err:bad.error.message});return;} /* any failed read: say so, never show it as 0 samples */
      setD({loading:false,i:rs[0].data,clear:rs[1].data||[],stick:rs[2].data||[],pallets:rs[3].data||[],samples:rs[4].data||[]});},
      function(e){if(live)setD({loading:false,err:String(e&&e.message||e)});});
    return function(){live=false;};},[id]);
  if(d.loading)return h('div',{className:'vr-card'},'Loading the full inspection…');
  if(d.err)return h('div',{className:'vr-card'},h('div',{style:{color:'var(--red)'}},'Could not load: '+d.err),h('button',{type:'button',className:'btn btn-sm',onClick:props.onBack},'Back'));
  var i=d.i,k=kindOf(i),locked=(k==='aw'||k==='conf');
  var isPt=i.product_id==='potatoes',PV=isPt?window.Pivots:null,fx=isPt?f2:f1; /* potatoes: one lot of bags, weights in kg, no line clearance / brix / wax */
  var stickL=isPt?STICK.map(function(x){return x[0]==='cls'?['size','Size','الحجم']:x;}):STICK;
  var nm=function(map,key){return key?((cfg[map]||{})[key]||''):'';};
  var ph=(cfg.packhouses||[]).find(function(p){return p.id===i.packhouse_id;});var prod=(cfg.products||[]).find(function(p){return p.id===i.product_id;});
  var client=(i.sub_client_id&&nm('subClientsIdToName',i.sub_client_id))||nm('clientsIdToName',i.client_id);
  var mixed=isPt&&i.variety_type==='mixed'&&i.variety2_id?nm('varietiesIdToName',i.variety_id)+' + '+nm('varietiesIdToName',i.variety2_id)+' (mixed)':'';
  var palNo={};d.pallets.forEach(function(p){palNo[p.id]=p.pallet_number;});
  var defMeta={};
  var samples=d.samples.map(function(r){var vals={};(r.sample_defect_readings||[]).forEach(function(x){var df=x.defects;if(!df)return;var v=parseFloat(x.value)||0;vals[df.key]=(vals[df.key]||0)+v;if(!defMeta[df.key])defMeta[df.key]=df;});
    var tot=Object.keys(vals).reduce(function(a,kk){return a+vals[kk];},0);var crit=Object.keys(vals).some(function(kk){return vals[kk]>0&&defMeta[kk]&&defMeta[kk].severity==='Critical';});
    var ef=r.extra_fields||{};var pass=r.sample_result===true?true:r.sample_result===false?false:isPt?null:(tot<=10&&!crit);
    return {id:r.id,no:r.sample_number,ef:ef,variety:nm('varietiesIdToName',r.sample_variety_id),pallet:isPt?'B'+r.sample_number:palNo[r.pallet_id]||'—',size:r.size||ef.grape_size||'',brix:r.brix,cw:r.carton_weight,wax:ef.sampleWax||i.wax||'',farm:ef.sampleFarm||'',plot:ef.samplePlot||'',notes:r.notes||'',vals:vals,tot:tot,pass:pass};});
  var palList=[];samples.forEach(function(s){if(palList.indexOf(s.pallet)<0)palList.push(s.pallet);});
  palList.sort(function(a,b){return String(a).localeCompare(String(b),undefined,{numeric:true});});
  var cur=pal[0]==='all'?samples:samples.filter(function(s){return s.pallet===pal[0];});
  function avgOf(list,fn){return list.length?list.reduce(function(a,x){return a+fn(x);},0)/list.length:0;}
  var defKeys=Object.keys(defMeta).filter(function(kk){return samples.some(function(s){return (s.vals[kk]||0)>0;});})
    .sort(function(a,b){return avgOf(samples,function(s){return s.vals[b]||0;})-avgOf(samples,function(s){return s.vals[a]||0;});});
  var failN=samples.filter(function(s){return isPt?s.pass===false:!s.pass;}).length;
  var clrOk=d.clear.filter(function(c){return c.status==='Compliant';}).length;
  var stMap={};d.stick.forEach(function(x){stMap[x.field_key]=x.confirmed;});var stOk=stickL.filter(function(x){return stMap[x[0]];}).length;
  var trace=(Array.isArray(i.trace_codes)?i.trace_codes.map(function(t){return typeof t==='string'?t:(t&&t.code);}):[]).filter(Boolean);if(!trace.length&&i.trace_code)trace=String(i.trace_code).split(',');
  function jump(key){var el=document.getElementById('vrf-'+key);if(el)el.scrollIntoView({behavior:'smooth',block:'start'});}
  function dot(c){return h('span',{style:{display:'inline-block',width:7,height:7,borderRadius:'50%',background:c,marginRight:5}});}
  function card(key,barc,title,body){return h('div',{className:'vr-card',id:'vrf-'+key},h('div',{className:'vr-st'},h('div',{className:'vr-stb',style:{background:barc}}),title),body);}
  function kvs(rows){return h('div',{className:'vr-kv'},rows.filter(function(r){return r[1]!=null&&r[1]!=='';}).map(function(r,ix){return h('div',{key:ix},h('div',{className:'k'},r[0]),h('div',null,r[1]));}));}
  function bar(v,max){return h('span',{style:{display:'block',height:6,background:'var(--bg2)',borderRadius:3,overflow:'hidden'}},h('i',{style:{display:'block',height:'100%',width:Math.min(100,v/(max||1)*100)+'%',background:'var(--red)',opacity:.75}}));}
  var maxAvg=Math.max.apply(null,[1].concat(defKeys.map(function(kk){return avgOf(samples,function(s){return s.vals[kk]||0;});})));
  var th={fontSize:10,textTransform:'uppercase',color:'var(--text3)',textAlign:'left',padding:'6px',borderBottom:'2px solid var(--border2)',whiteSpace:'nowrap'};
  var td={fontSize:13,padding:'7px 6px',borderBottom:'1px solid var(--border)'};var mono=Object.assign({},td,{fontFamily:'var(--font-mono)'});var num=Object.assign({},mono,{textAlign:'right'});
  var allAvg=avgOf(samples,function(s){return s.tot;}),curAvg=avgOf(cur,function(s){return s.tot;});
  var GRID='minmax(0,1.4fr) 1fr 56px';
  function kg(x){return x===undefined||x===null||x===''?'—':String(x);}
  function bagDefects(){var s=cur[0],e=(s&&s.ef.defect_kg)||{},L=s?defKeys.filter(function(kk){return (s.vals[kk]||0)>0;}):[];
    if(!L.length)return h('div',{className:'vr-sub'},'No defects recorded in this bag.');
    var r={textAlign:'right'};
    return h('div',{style:{overflowX:'auto'}},h('table',{ref:function(el){if(el)el.style.setProperty('min-width','0','important');},style:{width:'100%',borderCollapse:'collapse'}},
      h('thead',null,h('tr',null,h('th',{style:th},'Defect'),h('th',{style:Object.assign({},th,r)},'kg'),h('th',{style:Object.assign({},th,r)},'% of sample'))),
      h('tbody',null,L.map(function(kk){var m=defMeta[kk],crit=m.severity==='Critical',c=crit?{color:'var(--red)',fontWeight:600,background:'var(--red-bg)'}:{};
        return h('tr',{key:kk},h('td',{style:td},m.name_en,m.name_ar?h('span',{className:'vr-sub',style:{marginLeft:6}},m.name_ar):null,crit?h('span',{className:'vr-badge vr-b-sr',style:{fontSize:9,padding:'0 5px',marginLeft:5}},'critical'):null),
          h('td',{style:Object.assign({},num,c)},kg(e[kk])),h('td',{style:Object.assign({},num,c)},f2(s.vals[kk])+'%'));}),
        h('tr',null,h('td',{style:Object.assign({},td,{borderTop:'2px solid var(--border2)'})},h('b',null,'Total defect')),h('td',{style:Object.assign({},num,{borderTop:'2px solid var(--border2)'})},''),
          h('td',{style:Object.assign({},num,{borderTop:'2px solid var(--border2)',color:s.pass===false?'var(--red)':'var(--text)'})},h('b',null,f2(s.tot)+'%'))))));}
  function bagTable(){var cols=['Bag','Variety','Farm / pivot','Trace','Bag type','Size','Sample kg','Bag kg','Actual kg','Peat kg','Sand kg','Sand %','Sewing','Total defect','Result'];
    return h('div',{style:{overflowX:'auto'}},h('table',{style:{width:'100%',borderCollapse:'collapse',minWidth:980}},
      h('thead',null,h('tr',null,cols.map(function(t,ix){return h('th',{key:t,style:ix>=6&&ix<=11?Object.assign({},th,{textAlign:'right'}):th},t);}))),
      h('tbody',null,cur.map(function(s){var e=s.ef,g=parseFloat(e.peat_g),peat=e.peat_kg!==undefined?e.peat_kg:isNaN(g)?'':g/1000,bad=/not/i.test(e.sewing||'');
        return h('tr',{key:s.id,style:{cursor:'pointer'},onClick:function(){pal[1](s.pallet);},title:s.notes||null},
          h('td',{style:mono},s.pallet),h('td',{style:td},mixed||s.variety||nm('varietiesIdToName',i.variety_id)||'—'),
          h('td',{style:td},[[s.farm,s.plot],[e.sampleFarm2,e.samplePlot2]].map(function(q){return q.filter(Boolean).join(' · ');}).filter(Boolean).join(' + ')||'—'),
          h('td',{style:mono},[e.sampleTrace,e.sampleTrace2].filter(Boolean).join(' + ')||'—'),h('td',{style:td},e.package_type||'—'),h('td',{style:mono},e.size_grade||'—'),
          h('td',{style:num},kg(e.sample_kg)),h('td',{style:num},kg(s.cw)),h('td',{style:num},kg(e.actual_bag_kg)),h('td',{style:num},kg(peat)),h('td',{style:num},kg(e.sand_kg)),h('td',{style:num},e.sand_pct!=null?f2(e.sand_pct)+'%':'—'),
          h('td',{style:bad?Object.assign({},td,{color:'var(--red)',fontWeight:600}):td},e.sewing||'—'),
          h('td',{style:Object.assign({},mono,{color:s.pass===false?'var(--red)':'var(--text2)'})},f2(s.tot)+'%'),
          h('td',{style:td},s.pass===null?'—':h('span',{className:'vr-badge '+(s.pass?'vr-b-exc':'vr-b-sr')},s.pass?'Pass':'Fail')));}))));}
  return h('div',{style:{maxWidth:1100,margin:'0 auto'}},
    h('div',{style:{display:'flex',alignItems:'center',gap:10,marginBottom:10,flexWrap:'wrap'}},
      h('button',{type:'button',className:'btn btn-secondary btn-sm vr-tap',onClick:props.onBack},'← Back to review'),
      h('div',{style:{fontFamily:'var(--font-display)',fontSize:22,flex:1}},'Full inspection ',h('span',{style:{fontFamily:'var(--font-mono)',fontSize:16}},id)),
      locked?h('span',{className:'vr-badge vr-b-aw'},'🔒 View only'):(props.onEdit?h('button',{type:'button',className:'btn btn-sm',onClick:function(){props.onEdit(i);}},'✎ Edit'):null)),
    h('div',{className:locked?'vr-warn':'vr-info',style:{marginTop:0,marginBottom:10}},locked?(k==='conf'?'🔒 The QC manager confirmed this rejection — the decision stays locked.':'🔒 Locked during QC review — decide on the review page first.'):'✓ Review done — normal edit rights apply. Any change to the decision is written to the log.'),
    h('div',{className:'vr-pchips',style:{position:'sticky',top:0,zIndex:5,background:'var(--bg)',padding:'6px 0'}},
      [['hdr','Inspection header',null],['clr','Traceability & line clearance',clrOk<4?'var(--amber)':null],['stk','Label sticker',stOk<stickL.length?'var(--amber)':null],['smp',isPt?'Bags':'Samples',failN?'var(--red)':null],['dfx','Defects',defKeys.length?'var(--red)':null],['dec','Decision',null]].filter(function(j){return !isPt||j[0]!=='clr';})
        .map(function(j){return h('button',{key:j[0],type:'button',className:'vr-pchip',onClick:function(){jump(j[0]);}},j[2]?dot(j[2]):null,j[1]);})),
    card('hdr','#5a7ab0','Inspection header',kvs([['Inspection',h('span',{className:'vr-lot'},i.id)],['Lot No',i.lot_number?h('span',{className:'vr-lot'},i.lot_number):null],['Product',(prod&&prod.name)||i.product_id],[isPt&&(i.extra_varieties||[]).length?'Varieties':'Variety',[mixed||nm('varietiesIdToName',i.variety_id)].concat(isPt&&!mixed?i.extra_varieties||[]:[]).filter(Boolean).join(', ')],
      ['Farm',nm('farmsIdToName',i.farm_id)],[isPt?'Pivot':'Plot',i.plot],['Client',client],['Country',nm('countriesIdToName',i.country_id)],['Packhouse',(ph&&ph.name)||i.packhouse_id],['Date',i.date],
      [isPt&&i.vessel?'Vessel / truck':'Container',i.container_number?h('span',{className:'vr-lot'},i.container_number):null],['Truck No',isPt&&!i.vessel?i.truck_no:null],['Packing location',isPt&&PV&&PV.phLabel?PV.phLabel('pack',i.packing_location):null],['Harvest type',isPt&&PV&&PV.phLabel?PV.phLabel('harvest',i.harvest_type):null],['Data loggers',isPt&&PV&&PV.logIds?PV.logIds(i.data_loggers).join(' · ')||null:null],['Packing',i.packing],[isPt?'Client sticker':'Labelling & coding',i.labelling],['Carton type',nm('cartonTypesIdToName',i.carton_type_id)],['Carton company',i.carton_company],['Carton color',i.carton_color],['Wax — التشميع',i.wax]])),
    isPt?null:card('clr','#3a7a4a','Traceability & line clearance',h('div',null,
      h('div',{className:'vr-lbl',style:{marginTop:0}},'Trace codes'),
      trace.length?h('div',{className:'vr-chips',style:{marginBottom:12}},trace.map(function(t,ix){return h('span',{key:ix,className:'vr-lot'},t);})):h('div',{className:'vr-sub',style:{marginBottom:12}},'None recorded'),
      h('div',{style:{display:'flex',gap:8,alignItems:'center'}},h('b',{style:{flex:1,fontSize:13}},'Line clearance'),h('span',{className:'vr-badge '+(clrOk<4?'vr-b-aw':'vr-b-exc')},clrOk+' of 4 compliant')),
      CLEAR_LABELS.map(function(t,ix){var c=d.clear.find(function(x){return x.item_index===ix;});var v=c?c.status:'Not recorded';
        return h('div',{key:ix,style:{display:'flex',justifyContent:'space-between',gap:10,alignItems:'center',padding:'8px 0',borderBottom:ix<3?'1px solid var(--border)':'none',fontSize:13}},h('span',null,t),
          h('span',{className:'vr-badge '+(v==='Compliant'?'vr-b-exc':v==='Non-Compliant'?'vr-b-sr':'vr-b-aw')},(v==='Compliant'?'✓ ':v==='Non-Compliant'?'✕ ':'')+v));}))),
    card('stk','#5a3a8a','Label sticker — اللصقة',h('div',{style:{display:'flex',gap:14,flexWrap:'wrap',alignItems:'flex-start'}},
      h('div',null,i.sticker_image_url?h('div',{className:'vr-th',style:{width:180,height:130,backgroundImage:'url('+i.sticker_image_url+')'},onClick:function(){lb[1]({items:[{url:i.sticker_image_url,name:'Sticker · '+i.id}],index:0});}}):h('div',{className:'vr-th',style:{width:180,height:130,cursor:'default'}},'No photo'),
        h('div',{className:'vr-sub',style:{marginTop:4}},'Sticker photo')),
      h('div',{style:{flex:1,minWidth:240}},h('span',{className:'vr-badge '+(stOk<stickL.length?'vr-b-aw':'vr-b-exc')},stOk+' of '+stickL.length+' confirmed'),
        h('div',{style:{display:'grid',gridTemplateColumns:'repeat(auto-fill,minmax(150px,1fr))',gap:'4px 10px',marginTop:8}},stickL.map(function(x){var ok=!!stMap[x[0]];
          return h('div',{key:x[0],title:x[2],style:{display:'flex',alignItems:'center',gap:6,fontSize:12,color:ok?'var(--text2)':'var(--amber)',fontWeight:ok?400:600}},
            h('span',{style:{width:16,height:16,borderRadius:4,background:ok?'var(--green)':'#fff',border:ok?'none':'1.5px solid var(--amber)',color:'#fff',fontSize:11,display:'flex',alignItems:'center',justifyContent:'center',flex:'none'}},ok?'✓':''),x[1]);})),
        h('div',{className:'vr-sub',style:{marginTop:6}},'Fields ticked by the inspector as confirmed on the physical label.')))),
    card('smp','var(--sidebar)',(isPt?'Bags · ':'Samples · ')+samples.length+' ('+failN+' fail)',h('div',null,
      h('div',{className:'vr-pchips'},[h('button',{key:'all',type:'button',className:'vr-pchip'+(pal[0]==='all'?' on':''),onClick:function(){pal[1]('all');}},isPt?'All bags':'All pallets')].concat(palList.map(function(p){var ps=samples.filter(function(s){return s.pallet===p;});var bad=ps.some(function(s){return isPt?s.pass===false:!s.pass;});
        return h('button',{key:p,type:'button',className:'vr-pchip'+(pal[0]===p?' on':''),onClick:function(){pal[1](p);}},dot(bad?'var(--red)':'var(--green)'),h('span',{style:{fontFamily:'var(--font-mono)'}},p+' '),h('span',{style:{opacity:.75,fontFamily:'var(--font-mono)'}},fx(avgOf(ps,function(s){return s.tot;}))+'%'));}))),
      pal[0]==='all'?h('div',{className:'vr-sub',style:{marginBottom:8}},isPt?'Pick a bag to see each defect in kg and %.':'Pick a pallet to see its samples and their defect readings.'):
        h('div',{style:{display:'flex',flexWrap:'wrap',gap:'4px 10px',alignItems:'baseline',background:'var(--bg)',borderRadius:8,padding:'8px 10px',marginBottom:8,fontSize:13}},h('b',null,isPt?'Bag ':'Pallet ',h('span',{style:{fontFamily:'var(--font-mono)'}},pal[0])),h('span',{className:'vr-sub'},isPt?(cur[0]&&cur[0].notes)||'':cur.length+' samples'),h('span',{style:{flex:1}}),h('span',{className:'vr-sub'},isPt?'Total defect':'Pallet avg'),h('b',{style:{fontFamily:'var(--font-mono)',color:isPt?(cur[0]&&cur[0].pass===false?'var(--red)':'var(--text)'):curAvg>10?'var(--red)':'var(--green)'}},fx(curAvg)+'%')),
      isPt?bagTable():h('div',{style:{overflowX:'auto'}},h('table',{style:{width:'100%',borderCollapse:'collapse',minWidth:560}},
        h('thead',null,h('tr',null,['Sample','Pallet','Farm / plot','Size','Brix','Carton wt','Wax','Total defect','Result'].map(function(t){return h('th',{key:t,style:th},t);}))),
        h('tbody',null,cur.map(function(s){return h('tr',{key:s.id,style:{cursor:'pointer'},onClick:function(){pal[1](s.pallet);},title:s.notes||null},
          h('td',{style:mono},'S'+s.no),h('td',{style:mono},s.pallet),h('td',{style:td},[s.farm,s.plot].filter(Boolean).join(' · ')||'—'),h('td',{style:mono},s.size||'—'),
          h('td',{style:mono},s.brix!=null?(+s.brix).toFixed(1):'—'),h('td',{style:mono},s.cw!=null?(+s.cw).toFixed(1):'—'),h('td',{style:mono},s.wax||'—'),
          h('td',{style:Object.assign({},mono,{color:s.pass?'var(--text2)':'var(--red)'})},f1(s.tot)+'%'),
          h('td',{style:td},h('span',{className:'vr-badge '+(s.pass?'vr-b-exc':'vr-b-sr')},s.pass?'Pass':'Fail')));})))))),
    card('dfx','var(--red)',pal[0]==='all'?'All defect readings (average of all '+(isPt?'bags':'samples')+')':isPt?'Defects found in bag '+pal[0]:'Defect readings by sample · pallet '+pal[0],
      !defKeys.length?h('div',{className:'vr-sub'},'No defects recorded.'):
      pal[0]==='all'?h('div',null,defKeys.map(function(kk){var v=avgOf(samples,function(s){return s.vals[kk]||0;});var m=defMeta[kk];
          return h('div',{key:kk,style:{display:'grid',gridTemplateColumns:GRID,gap:8,alignItems:'center',fontSize:13,padding:'4px 0'}},
            h('span',null,m.name_en,m.severity==='Critical'?h('span',{className:'vr-badge vr-b-sr',style:{fontSize:9,padding:'0 5px',marginLeft:5}},'critical'):null),bar(v,maxAvg),h('span',{style:{fontFamily:'var(--font-mono)',textAlign:'right'}},fx(v)+'%'));}),
        h('div',{style:{display:'grid',gridTemplateColumns:GRID,gap:8,borderTop:'1px solid var(--border2)',marginTop:6,paddingTop:8,fontSize:13}},h('b',null,'Avg total defect'),h('span'),
          h('b',{style:{fontFamily:'var(--font-mono)',textAlign:'right',color:!isPt&&allAvg>10?'var(--red)':'var(--text)'}},fx(allAvg)+'%'))):
      isPt?bagDefects():h('div',{style:{overflowX:'auto'}},h('table',{style:{width:'100%',borderCollapse:'collapse'}},
        h('thead',null,h('tr',null,h('th',{style:th},'Defect'),cur.map(function(s){return h('th',{key:s.id,style:Object.assign({},th,{textAlign:'right'})},'S'+s.no);}),h('th',{style:Object.assign({},th,{textAlign:'right'})},'Avg'))),
        h('tbody',null,defKeys.filter(function(kk){return cur.some(function(s){return (s.vals[kk]||0)>0;});}).map(function(kk){var m=defMeta[kk],crit=m.severity==='Critical';
            return h('tr',{key:kk},h('td',{style:td},m.name_en,crit?h('span',{className:'vr-badge vr-b-sr',style:{fontSize:9,padding:'0 5px',marginLeft:5}},'critical'):null),
              cur.map(function(s){var v=s.vals[kk]||0;return h('td',{key:s.id,style:Object.assign({},num,v===0?{color:'var(--border2)'}:{},crit&&v>0?{color:'var(--red)',fontWeight:600,background:'var(--red-bg)'}:{})},f1(v));}),
              h('td',{style:num},h('b',null,f1(avgOf(cur,function(s){return s.vals[kk]||0;})))));}),
          h('tr',null,h('td',{style:Object.assign({},td,{borderTop:'2px solid var(--border2)'})},h('b',null,'Total defect')),cur.map(function(s){return h('td',{key:s.id,style:Object.assign({},num,{borderTop:'2px solid var(--border2)',color:s.pass?'var(--green)':'var(--red)'})},h('b',null,f1(s.tot)+'%'));}),
            h('td',{style:Object.assign({},num,{borderTop:'2px solid var(--border2)'})},h('b',null,f1(curAvg)+'%'))))))),
    PV&&PV.ReviewExtras?h(PV.ReviewExtras,{key:'ptx',insp:i,config:cfg}):null,
    card('dec','var(--sidebar)','Decision — القرار',h('div',null,
      h('div',{style:{display:'flex',gap:10,flexWrap:'wrap',opacity:locked?.6:1}},
        h('div',{className:'decision-btn decision-a'+(i.decision==='A'?' sel':''),style:{flex:1,minWidth:160}},'A — Accept'),
        h('div',{className:'decision-btn decision-r'+(i.decision==='R'||i.decision==='SR'?' sel':''),style:{flex:1,minWidth:160}},'R — Reject')),
      h('div',{className:'vr-sub',style:{marginTop:8}},'Saved status: '+(i.status||'—')+(locked?(k==='conf'?' · 🔒 locked: the rejection was confirmed by the QC manager.':' · 🔒 the decision can’t be changed while the QC review is pending.'):'')))),
    h('button',{type:'button',className:'btn btn-secondary vr-tap',onClick:props.onBack},'← Back to review'),
    lb[0]?h(Lightbox,{items:lb[0].items,index:lb[0].index,onClose:function(){lb[1](null);}}):null);
}

/* append-only log */
var EV={rejected:['red','Rejected'],evidence_added:['','Evidence added'],notified:['','Emailed'],qc_confirmed:['br','Rejection confirmed'],qc_exception:['green','Exception granted'],
  sent_to_board:['blue','Sent to the Senior Board'],escalated:['blue','Escalated to the board'],board_special_accept:['pur','Special Accept (board)'],board_special_reject:['br','Special Reject (board)'],
  legacy_confirmed:['','Rejected before the new flow'],outcome_emailed:['','Outcome emailed'],decision_changed:['br','Decision changed on edit'],note:['','Note']};
function emailWho(meta){
  function who(list){return (list||[]).map(function(r){var v=String(r.via||'');var lab=v==='test'?'test inbox':v==='inspector'?'inspector':v.indexOf('role:')===0?v.slice(5).replace('_',' '):v.indexOf('board:')===0?'Senior Board':v.indexOf('user:')===0?'named user':v;return (r.name||'—')+' ('+lab+')';}).join(', ');}
  if(meta.skipped)return h('span',null,'Not sent \u2014 test mode (real-season lot).',meta.recipients&&meta.recipients.length?h('span',null,' Would go to '+meta.recipients.length+' people.'):null);
  var out=[];
  if(meta.count)out.push(h('div',{key:'to'},h('b',null,'To: '),who(meta.recipients)+(meta.delivered===false?' \u2014 delivery failed':'')));
  else out.push(h('div',{key:'none'},'No recipients on the notify list.'));
  if(meta.would_send&&meta.would_send.length)out.push(h('div',{key:'would'},h('b',null,'Live list (gets it after go-live): '),who(meta.would_send)));
  return h('div',null,out);
}
function LogCard(props){
  var log=props.log||[],names=props.names||{};
  function who(l){if(l.source==='system')return 'DalOS Vision · System';if(l.source==='backfill'&&!l.actor_id)return 'History import';return (names[l.actor_id]||'—')+(l.actor_role?' · '+l.actor_role.replace('_',' '):'');}
  return h('div',{className:'vr-card'},h('div',{className:'vr-st'},h('div',{className:'vr-stb'}),'History / log'),
    log.length?h('div',{className:'vr-log'},log.map(function(l){var e=EV[l.event]||['',l.event],sub=null,meta=l.meta||{};
      if(l.event==='rejected')sub=h('span',null,h('b',null,'Reason: '),reasonLabel(props.productId,l.reason_key,meta));
      else if(l.event==='evidence_added')sub=nFiles((l.files||[]).length);
      else if(l.event==='notified'||l.event==='outcome_emailed')sub=emailWho(meta);
      else if(l.event==='qc_exception')sub=h('span',null,h('b',null,'Exception reason: '),EXC[l.exception_reason]||l.exception_reason||'—');
      else if(l.event==='decision_changed')sub=(meta.from_status||'?')+' → '+(meta.to_status||'?');
      var title=e[1]+(l.event==='notified'&&meta.count?' '+meta.count+' '+(meta.count===1?'person':'people'):'');
      return h('div',{key:l.id,className:'vr-le '+e[0]},h('div',null,h('b',null,title)),h('div',{className:'w'},who(l)+' · '+fmtWhen(l.created_at)),
        sub?h('div',{className:'vr-sub'},sub):null,l.note?h('div',{className:'n'},l.note):null);}),
      props.pending?h('div',{className:'vr-le'},h('div',{className:'vr-sub',style:{fontStyle:'italic'}},props.pending)):null):h('div',{className:'vr-sub'},'No entries yet.'),
    h('div',{className:'vr-sub',style:{marginTop:4}},'🔒 Append-only · cannot be edited'));
}

/* ───────────────────────────── queue page ───────────────────────────── */
VR.QueuePage=function(props){return h(QueuePage,props);};
function QueuePage(props){
  var rows=VR.useStore(),cfg=props.config||{};
  var tab=uS('aw'),prod=uS('all'),info=uS({}),infoOk=uS(false);
  React.useEffect(function(){VR.refresh();},[]);
  var list=Object.keys(rows).map(function(k){return rows[k];});
  function tabOf(r){var t=kindOf(r);return t==='aw'||t==='miss'?'aw':t==='board'?'board':(t==='conf'||t==='exc'||t==='sa'||t==='sr')?'done':null;}
  var awIds=list.filter(function(r){return tabOf(r)==='aw';}).map(function(r){return r.id;}).join(',');
  React.useEffect(function(){var ids=list.filter(function(r){return tabOf(r);}).map(function(r){return r.id;});if(!ids.length)return;
    supabase.from('inspection_decision_log').select('inspection_id,event,reason_key,meta,files,created_at,seq').in('inspection_id',ids.slice(0,300)).in('event',['rejected','evidence_added']).order('seq',{ascending:true}).then(function(r){
      infoOk[1](true);if(r.error)return;var m={};(r.data||[]).forEach(function(l){var x=m[l.inspection_id]=m[l.inspection_id]||{};if(l.event==='rejected'){x.rej=l;x.files=0;}else if(x.rej)x.files=(l.files||[]).length;});info[1](m);});
  },[Object.keys(rows).length,awIds]);
  var counts={aw:0,board:0,done:0};list.forEach(function(r){var t=tabOf(r);if(t)counts[t]++;});
  var shown=list.filter(function(r){return tabOf(r)===tab[0]&&(prod[0]==='all'||r.product_id===prod[0]);})
    .sort(function(a,b){var x=(info[0][a.id]&&info[0][a.id].rej&&info[0][a.id].rej.created_at)||a.updated_at,y=(info[0][b.id]&&info[0][b.id].rej&&info[0][b.id].rej.created_at)||b.updated_at;return tab[0]==='done'?(y<x?-1:1):(x<y?-1:1);});
  if(tab[0]==='done')shown=shown.slice(0,100);
  var oldest=list.filter(function(r){return kindOf(r)==='aw';}).map(function(r){return info[0][r.id]&&info[0][r.id].rej?info[0][r.id].rej.created_at:null;}).filter(Boolean).sort()[0];
  var exc=list.filter(function(r){return kindOf(r)==='exc';}).length;
  var miss=list.filter(function(r){return kindOf(r)==='miss';}).length;
  var products=(cfg.products||[]).filter(function(p){return ['grapes','citrus','mango','pomegranate','potatoes'].indexOf(p.id)>=0;});
  return h('div',{style:{maxWidth:1000,margin:'0 auto'}},
    h('div',{style:{fontFamily:'var(--font-display)',fontSize:24}},'Rejection Review'),
    h('div',{className:'vr-sub'},'Rejected lots waiting for a QC manager decision · escalations waiting for the Senior Board'),
    h('div',{className:'vr-kpis'},
      h('div',{className:'vr-card vr-kpi',style:{margin:0}},h('div',{className:'l'},'Awaiting QC review'),h('div',{className:'v',style:{color:'var(--amber)'}},counts.aw),h('div',{className:'l'},oldest?'oldest '+ago(oldest):(counts.aw&&!infoOk[0]?'loading…':' '))),
      h('div',{className:'vr-card vr-kpi',style:{margin:0}},h('div',{className:'l'},'With the board'),h('div',{className:'v',style:{color:'#2a50c0'}},counts.board),h('div',{className:'l'},'Senior Board')),
      h('div',{className:'vr-card vr-kpi',style:{margin:0}},h('div',{className:'l'},'Exceptions granted'),h('div',{className:'v'},exc),h('div',{className:'l'},'note on every one')),
      h('div',{className:'vr-card vr-kpi',style:{margin:0}},h('div',{className:'l'},'Proof missing'),h('div',{className:'v',style:{color:miss?'var(--amber)':'var(--text)'}},miss),h('div',{className:'l'},'saved R, no reason/evidence'))),
    h('div',{className:'vr-pchips'},[{id:'all',name:'All products'}].concat(products).map(function(p){return h('button',{key:p.id,type:'button',className:'vr-pchip'+(prod[0]===p.id?' on':''),onClick:function(){prod[1](p.id);}},p.name);})),
    h('div',{className:'vr-tabs'},[['aw','Awaiting QC review'],['board','With the board'],['done','Resolved']].map(function(t){return h('div',{key:t[0],className:'vr-tab'+(tab[0]===t[0]?' on':''),onClick:function(){tab[1](t[0]);}},t[1],h('span',{className:'n'},counts[t[0]]));})),
    !store.loaded?h('div',{className:'vr-card vr-sub'},'Loading…'):
    shown.length?shown.map(function(r){var x=info[0][r.id]||{},t=kindOf(r);var p=(cfg.products||[]).find(function(q){return q.id===r.product_id;});
      return h('div',{key:r.id,className:'vr-row',onClick:function(){props.onOpen&&props.onOpen(r.id);}},
        h('div',{className:'m'},h('div',null,h('span',{className:'vr-lot'},r.id),' ',h('span',{className:'vr-sub'},[(p&&p.name)||r.product_id,r.packhouse_id,r.lot_number?'LOT '+r.lot_number:null,r.container_number,(r.sub_client_id&&(cfg.subClientsIdToName||{})[r.sub_client_id])||(cfg.clientsIdToName||{})[r.client_id],r.date].filter(Boolean).join(' · '))),
          h('div',{style:{fontSize:13,marginTop:3}},t==='miss'?h('span',{style:{color:'var(--amber)'}},'Saved as R, but the reason and proof never arrived.'):
            x.rej?h('span',null,reasonLabel(r.product_id,x.rej.reason_key,x.rej.meta),h('span',{className:'vr-sub'},' · '+nFiles(x.files||0))):!infoOk[0]?h('span',{className:'vr-sub',style:{display:'inline-block',width:140,height:12,borderRadius:4,background:'var(--bg2)'}},' '):h('span',{className:'vr-sub'},r.status))),
        h('div',{style:{textAlign:'right'}},h(VR.Pill,{kind:t,id:r.id}),x.rej&&tab[0]!=='done'?h('div',{className:'vr-sub',style:{marginTop:3}},'waiting '+ago(x.rej.created_at)):null));
    }):h('div',{className:'vr-card vr-sub',style:{textAlign:'center',padding:30}},tab[0]==='aw'?'No rejected lots waiting for review.':'Nothing here.'));
}

/* ───────────────────────────── admin config ───────────────────────────── */
/* Multi-pick dropdown (Admin config notify list): no ticks = all */
function MultiPick(props){
  var o=uS(false),open=o[0],setOpen=o[1];var ref=React.useRef(null);
  var val=props.value||[],items=props.items||[];
  React.useEffect(function(){if(!open)return;function f(e){if(ref.current&&!ref.current.contains(e.target))setOpen(false);}function k(e){if(e.key==='Escape')setOpen(false);}
    document.addEventListener('mousedown',f);document.addEventListener('touchstart',f);document.addEventListener('keydown',k);
    return function(){document.removeEventListener('mousedown',f);document.removeEventListener('touchstart',f);document.removeEventListener('keydown',k);};},[open]);
  var names=items.filter(function(x){return val.indexOf(x.id)>=0;}).map(function(x){return x.name;});
  var label=!val.length?props.allLabel:names.length<=2?names.join(', '):names[0]+' +'+(names.length-1)+' more';
  function tog(id){props.onChange(val.indexOf(id)>=0?val.filter(function(x){return x!==id;}):val.concat([id]));}
  return h('div',{className:'vr-mp',ref:ref},
    h('button',{type:'button',className:'vr-mp-btn','aria-haspopup':'listbox','aria-expanded':open,title:names.join(', ')||props.allLabel,onClick:function(){setOpen(!open);}},h('span',null,label),h('i',null,'\u25BE')),
    open?h('div',{className:'vr-mp-pop',role:'listbox','aria-multiselectable':true},
      h('label',{className:'vr-mp-opt all'},h('input',{type:'checkbox',checked:!val.length,onChange:function(){props.onChange([]);}}),props.allLabel),
      items.map(function(x){return h('label',{key:x.id,className:'vr-mp-opt'},h('input',{type:'checkbox',checked:val.indexOf(x.id)>=0,onChange:function(){tog(x.id);}}),x.name);}),
      h('div',{className:'vr-mp-foot'},h('span',null,val.length?val.length+' picked':'All'),h('button',{type:'button',className:'btn btn-sm',onClick:function(){setOpen(false);}},'Done'))):null);
}
function scopeNames(ids,single,list,allLabel){var a=ids&&ids.length?ids:(single?[single]:[]);if(!a.length)return allLabel;
  return a.map(function(id){var x=list.find(function(y){return y.id===id;});return x?x.name:id;}).join(', ');}

VR.AdminConfig=function(props){return h(AdminConfig,props);};
var ROLE_OPTS=[['qc_manager','QC Manager'],['qc_supervisor','QC Supervisor'],['ph_manager','Packhouse Manager'],['admin','Admin'],['power_user','Power User'],['commercial','Commercial / Export'],['executive','Executive'],['board','Senior Board']];
function AdminConfig(props){
  var cfg=props.config||{};
  var nl=uS(null),users=uS([]),reasons=uS(null),prod=uS('citrus');
  var BLANK={kind:'role',role:'qc_manager',user_id:'',products:[],packhouses:[],audience:'all'};
  var add=uS(BLANK),editId=uS(null),busy=uS(false),barRef=React.useRef(null);
  var nr=uS({label_en:'',label_ar:'',note_required:false});
  function loadNl(){supabase.from('rejection_notify_list').select('*').order('created_at').then(function(r){nl[1](r.error?[]:(r.data||[]));if(r.error)VR.toast(r.error.message,true);});}
  function loadReasons(){supabase.from('rejection_reasons').select('*').eq('product_id',prod[0]).order('sort_order').then(function(r){reasons[1](r.error?[]:(r.data||[]));});}
  React.useEffect(function(){loadNl();supabase.from('users').select('id,full_name,role,active').eq('active',true).order('full_name').then(function(r){users[1](r.data||[]);});},[]);
  React.useEffect(loadReasons,[prod[0]]);
  var products=(cfg.products||[]).filter(function(p){return ['grapes','citrus','mango','pomegranate','potatoes'].indexOf(p.id)>=0;});
  var phs=(cfg.packhouses||[]).filter(function(p){return p.active!==false;});
  function uName(id){var u=users[0].find(function(x){return x.id===id;});return u?u.full_name:id;}
  function roleName(r){var o=ROLE_OPTS.find(function(x){return x[0]===r;});return o?o[1]:r;}
  function roleCount(row){return users[0].filter(function(u){return u.role===row.role;}).length;}
  function rowPayload(a){return {kind:a.kind,role:a.kind==='role'?a.role:null,user_id:a.kind==='user'?a.user_id:null,
    /* single columns cleared too, so the DB trigger rebuilds them from the lists (an old single value can't come back) */
    product_id:null,packhouse_id:null,product_ids:a.products.length?a.products:null,packhouse_ids:a.packhouses.length?a.packhouses:null,audience:a.audience==='board'?'board':'all'};}
  function cancelEdit(){editId[1](null);add[1](BLANK);}
  function startEdit(r){
    var pi=r.product_ids&&r.product_ids.length?r.product_ids:(r.product_id?[r.product_id]:[]);
    var hi=r.packhouse_ids&&r.packhouse_ids.length?r.packhouse_ids:(r.packhouse_id?[r.packhouse_id]:[]);
    editId[1](r.id);
    add[1]({kind:r.kind,role:r.role||'qc_manager',user_id:r.user_id||'',products:pi.slice(),packhouses:hi.slice(),audience:r.audience==='board'?'board':'all'});
    setTimeout(function(){if(barRef.current)barRef.current.scrollIntoView({block:'nearest',behavior:'smooth'});},0);}
  function addRow(){var a=add[0];if(a.kind==='user'&&!a.user_id){VR.toast('Pick a user',true);return;}if(busy[0])return;busy[1](true);
    var id=editId[0];
    var q=id?supabase.from('rejection_notify_list').update(rowPayload(a)).eq('id',id).select('id'):supabase.from('rejection_notify_list').insert([rowPayload(a)]).select('id');
    q.then(function(r){busy[1](false);
      if(r.error){VR.toast(r.error.message,true);return;}
      if(id&&!(r.data&&r.data.length)){VR.toast('That row was removed by someone else, nothing was saved',true);cancelEdit();loadNl();return;}
      VR.toast(id?'Recipient updated':'Recipient added');cancelEdit();loadNl();});}
  function delRow(id){if(!window.confirm('Remove this recipient from the notify list?'))return;if(editId[0]===id)cancelEdit();supabase.from('rejection_notify_list').delete().eq('id',id).then(function(r){if(r.error){VR.toast(r.error.message,true);return;}loadNl();});}
  function addReason(){var x=nr[0];if(!x.label_en.trim()||!x.label_ar.trim()){VR.toast('Add the reason in English and Arabic',true);return;}
    var key=x.label_en.trim().toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_|_$/g,'').slice(0,40)||('r'+Date.now());
    var max=(reasons[0]||[]).filter(function(r){return !r.is_other;}).reduce(function(m,r){return Math.max(m,r.sort_order);},0);
    supabase.from('rejection_reasons').insert([{product_id:prod[0],key:key,label_en:x.label_en.trim(),label_ar:x.label_ar.trim(),note_required:!!x.note_required,sort_order:max+10}]).then(function(r){if(r.error){VR.toast(r.error.message,true);return;}nr[1]({label_en:'',label_ar:'',note_required:false});VR.clearReasonsCache();loadReasons();});}
  function toggle(r){supabase.from('rejection_reasons').update({is_active:!r.is_active}).eq('id',r.id).then(function(x){if(x.error){VR.toast(x.error.message,true);return;}VR.clearReasonsCache();loadReasons();});}
  var sel={className:'vr-in',style:{padding:'6px 8px',fontSize:13}};
  return h('div',null,
    h('div',{className:'vr-card'},h('div',{className:'vr-st'},h('div',{className:'vr-stb'}),'Rejection notify list'),
      h('div',{className:'vr-cfg h'},h('div',null,'Recipient'),h('div',null,'Product'),h('div',null,'Packhouse'),h('div',null,'Kind'),h('div',null)),
      nl[0]===null?h('div',{className:'vr-sub'},'Loading…'):nl[0].map(function(r){
        return h('div',{key:r.id,className:'vr-cfg'+(editId[0]===r.id?' editing':'')},
          h('div',null,r.kind==='role'?h('b',null,roleName(r.role)):uName(r.user_id),r.kind==='role'?h('div',{className:'vr-sub'},'everyone with this role who can open the lot · '+roleCount(r)+' today'):null),
          h('div',null,scopeNames(r.product_ids,r.product_id,cfg.products||[],'All products')),h('div',null,scopeNames(r.packhouse_ids,r.packhouse_id,cfg.packhouses||[],'All packhouses')),
          h('div',null,h('span',{className:'vr-badge '+(r.kind==='role'?'vr-b-board':'vr-b-leg')},r.kind==='role'?'Role':'User'),r.audience==='board'?h('div',{style:{marginTop:4}},h('span',{className:'vr-badge vr-b-board'},'Old flow only')):null),
          h('div',{className:'vr-cfg-acts'},h('button',{type:'button',className:'btn btn-sm',title:'Edit this recipient','aria-label':'Edit',disabled:editId[0]===r.id,onClick:function(){startEdit(r);}},'✎'),h('button',{type:'button',className:'btn btn-sm',title:'Remove','aria-label':'Remove',onClick:function(){delRow(r.id);}},'✕')));}),
      h('div',{ref:barRef,className:'vr-edit-bar'+(editId[0]?' on':'')},
        editId[0]?h('div',{className:'vr-edit-lbl'},'Editing the highlighted row'):null,
        h('select',Object.assign({},sel,{value:add[0].kind,onChange:function(e){var v=e.target.value;add[1](function(p){return Object.assign({},p,{kind:v});});},style:{width:'auto',padding:'6px 8px',fontSize:13}}),h('option',{value:'role'},'Role'),h('option',{value:'user'},'User')),
        add[0].kind==='role'?h('select',Object.assign({},sel,{value:add[0].role,onChange:function(e){var v=e.target.value;add[1](function(p){return Object.assign({},p,{role:v});});},style:{width:'auto',padding:'6px 8px',fontSize:13}}),ROLE_OPTS.map(function(o){return h('option',{key:o[0],value:o[0]},o[1]);})):
          h('select',Object.assign({},sel,{value:add[0].user_id,onChange:function(e){var v=e.target.value;add[1](function(p){return Object.assign({},p,{user_id:v});});},style:{width:'auto',maxWidth:220,padding:'6px 8px',fontSize:13}}),h('option',{value:''},'Pick a DalOS user…'),users[0].map(function(u){return h('option',{key:u.id,value:u.id},u.full_name+' ('+u.role+')');})),
        h(MultiPick,{items:products,value:add[0].products,allLabel:'All products',onChange:function(v){add[1](function(p){return Object.assign({},p,{products:v});});}}),
        h(MultiPick,{items:phs,value:add[0].packhouses,allLabel:'All packhouses',onChange:function(v){add[1](function(p){return Object.assign({},p,{packhouses:v});});}}),
        h('select',Object.assign({},sel,{value:add[0].audience,onChange:function(e){var v=e.target.value;add[1](function(p){return Object.assign({},p,{audience:v});});},style:{width:'auto',padding:'6px 8px',fontSize:13}}),h('option',{value:'all'},'New rejections and final decisions'),h('option',{value:'board'},'Board emails, old flow only')),
        h('button',{type:'button',className:'btn btn-sm btn-primary',disabled:busy[0],onClick:addRow},editId[0]?'Save changes':'+ Add recipient'),
        editId[0]?h('button',{type:'button',className:'btn btn-sm',onClick:cancelEdit},'Cancel'):null),
      h('div',{className:'vr-info'},'People here are emailed when a lot is rejected and when the final decision is made. Escalations, reminders and notes go to the people working on the lot, set in the Rejection workflow lists. A Role row reaches everyone with that role who can open the lot’s packhouse, checked when the email is sent. One email per person per event. No outside email addresses: the email asks people to sign in. \u201cOld flow only\u201d rows get nothing from the new review: to add a board member, use the Board list in Rejection workflow.')),
    h('div',{className:'vr-card'},h('div',{className:'vr-st'},h('div',{className:'vr-stb'}),'Rejection reasons'),
      h('div',{className:'vr-pchips'},products.map(function(p){return h('button',{key:p.id,type:'button',className:'vr-pchip'+(prod[0]===p.id?' on':''),onClick:function(){prod[1](p.id);}},p.name);})),
      reasons[0]===null?h('div',{className:'vr-sub'},'Loading…'):reasons[0].map(function(r){return h('div',{key:r.id,style:{display:'flex',gap:10,alignItems:'center',padding:'8px 0',borderBottom:'1px solid var(--border)',fontSize:13,opacity:r.is_active?1:.5}},
        h('div',{style:{flex:1}},h('b',null,r.label_en),h('span',{className:'vr-sub',dir:'rtl'},' · '+r.label_ar)),
        r.note_required?h('span',{className:'vr-badge vr-b-aw'},'note required'):null,
        r.is_other?h('span',{className:'vr-badge vr-b-leg'},'always on'):h('button',{type:'button',className:'btn btn-sm',onClick:function(){toggle(r);}},r.is_active?'Turn off':'Turn on'));}),
      h('div',{style:{display:'flex',gap:6,flexWrap:'wrap',alignItems:'center',marginTop:10}},
        h('input',{className:'vr-in',style:{width:200,padding:'6px 8px',fontSize:13},placeholder:'Reason (English)',value:nr[0].label_en,onChange:function(e){var v=e.target.value;nr[1](function(p){return Object.assign({},p,{label_en:v});});}}),
        h('input',{className:'vr-in',dir:'rtl',style:{width:200,padding:'6px 8px',fontSize:13},placeholder:'السبب (عربي)',value:nr[0].label_ar,onChange:function(e){var v=e.target.value;nr[1](function(p){return Object.assign({},p,{label_ar:v});});}}),
        h('label',{style:{fontSize:12,display:'flex',gap:4,alignItems:'center'}},h('input',{type:'checkbox',checked:nr[0].note_required,onChange:function(e){var v=e.target.checked;nr[1](function(p){return Object.assign({},p,{note_required:v});});}}),'note required'),
        h('button',{type:'button',className:'btn btn-sm btn-primary',onClick:addReason},'+ Add reason'))));
}

/* FGView side panel: the rejection + the review result, in place of the old escalation block */
VR.DetailCard=function(props){return h(DetailCard,props);};
var OUTCOME={qc_confirmed:['vr-b-conf','✓ Rejection confirmed','QC manager'],qc_exception:['vr-b-exc','★ Exception granted','QC manager'],sent_to_board:['vr-b-board','⬆ Sent to the Senior Board','QC manager'],
  escalated:['vr-b-board','⬆ Escalated to the board','QC'],board_special_accept:['vr-b-sa','★ Special Accept','Senior Board'],board_special_reject:['vr-b-sr','★ Special Reject','Senior Board'],
  legacy_confirmed:['vr-b-leg','Rejected before the new flow',''],decision_changed:['vr-b-aw','Decision changed on edit','']};
function DetailCard(props){
  var rows=VR.useStore();var b=props.batch;var r=b?rows[b.id]:null;var k=kindOf(r);
  var st=uS(null),d=st[0],setD=st[1];var lb=uS(null);
  var sig=r?(r.review_state||'')+'|'+(r.status||'')+'|'+(r.updated_at||''):'';
  React.useEffect(function(){if(!b||!k){setD(null);return;}var live=true;
    supabase.from('inspection_decision_log').select('id,event,actor_id,reason_key,exception_reason,note,files,meta,created_at,seq')
      .eq('inspection_id',b.id).in('event',['rejected','evidence_added','qc_confirmed','qc_exception','sent_to_board','escalated','board_special_accept','board_special_reject','legacy_confirmed','decision_changed'])
      .order('seq',{ascending:true}).then(function(res){if(!live)return;var log=res.data||[];var ids={};log.forEach(function(l){if(l.actor_id)ids[l.actor_id]=1;});var idl=Object.keys(ids);
        (idl.length?supabase.from('users').select('id,full_name').in('id',idl):Promise.resolve({data:[]})).then(function(u){if(!live)return;var n={};(u.data||[]).forEach(function(x){n[x.id]=x.full_name;});setD({log:log,names:n});});});
    return function(){live=false;};},[b&&b.id,sig]);
  var log=(d&&d.log)||[];var lastRej=null,ev=null,after=[];
  log.forEach(function(l){if(l.event==='rejected'){lastRej=l;ev=null;after=[];}else if(l.event==='evidence_added'){if(lastRej)ev=l;}else after.push(l);});
  if(!lastRej)after=log.filter(function(l){return l.event!=='evidence_added';});
  var files=(ev&&ev.files)||[];var urls=useSignedUrls(files.map(function(f){return f.path;}));
  if(!b||!k)return null;
  var names=(d&&d.names)||{};function nm(id){return names[id]||'—';}
  var imgs=files.filter(function(f){return !/pdf/.test(f.mime||'')&&urls[f.path];});
  var lbl={fontSize:10,fontWeight:600,color:'var(--text3)',textTransform:'uppercase',letterSpacing:'.06em',margin:'8px 0 3px'};
  var noteBox={background:'var(--bg)',borderRadius:6,padding:'6px 8px',fontSize:12,color:'var(--text2)',whiteSpace:'pre-wrap'};
  return h('div',{style:{marginBottom:10,border:'1px solid var(--border)',borderRadius:10,padding:'10px 12px',background:'#fff'}},
    h('div',{style:{display:'flex',alignItems:'center',gap:8,marginBottom:4}},h('div',{style:{fontSize:10,fontWeight:600,color:'var(--text3)',textTransform:'uppercase',letterSpacing:'.06em',flex:1}},'Rejection — الرفض'),h(VR.Pill,{kind:k,id:b.id})),
    !d?h('div',{className:'vr-sub'},'Loading…'):null,
    lastRej?h('div',null,
      h('div',{className:'vr-sub'},'Rejected by '+nm(lastRej.actor_id)+' · '+fmtWhen(lastRej.created_at)),
      h('div',{style:lbl},'Reason'),h('div',{style:{fontSize:13,fontWeight:600,color:'var(--red)'}},reasonLabel(b.crop||(r&&r.product_id),lastRej.reason_key,lastRej.meta)),
      h('div',{style:lbl},'Inspector’s note'),h('div',{style:noteBox},lastRej.note||'—'),
      h('div',{style:lbl},'Evidence · '+nFiles(files.length)),
      files.length?h('div',{style:{display:'flex',gap:6,flexWrap:'wrap'}},files.map(function(f){var u=urls[f.path],pdf=/pdf/.test(f.mime||''),hp=pdf?null:heicThumb(u,f);
        return h('div',{key:f.path,className:'vr-th'+(!u?' ld':''),style:Object.assign({width:56,height:56},u&&!pdf&&!hp?{backgroundImage:'url('+u+')'}:{}),title:f.name,
          onClick:function(){if(!u)return;if(pdf){window.open(u,'_blank','noopener');return;}var ix=imgs.indexOf(f);lb[1]({items:imgs.map(function(x){return {url:urls[x.path],name:x.name,mime:x.mime};}),index:ix<0?0:ix});}},pdf?'PDF':hp);})):h('div',{className:'vr-sub'},'No evidence on file.')
    ):(k==='miss'?h('div',{className:'vr-sub',style:{color:'var(--amber)'}},'Saved as R, but no reason or evidence was recorded.'):null),
    h('div',{style:Object.assign({},lbl,{marginTop:10})},'Review result'),
    after.length?after.map(function(l){var o=OUTCOME[l.event]||['vr-b-leg',l.event,''];var m=l.meta||{};
      return h('div',{key:l.id,style:{marginBottom:6}},
        h('div',{style:{display:'flex',gap:6,alignItems:'center',flexWrap:'wrap'}},h('span',{className:'vr-badge '+o[0]},o[1]),h('span',{className:'vr-sub'},(l.actor_id?nm(l.actor_id)+' · ':'')+fmtWhen(l.created_at))),
        l.event==='qc_exception'&&l.exception_reason?h('div',{style:{fontSize:12,marginTop:3}},h('b',null,'Exception reason: '),EXC[l.exception_reason]||l.exception_reason):null,
        l.event==='decision_changed'?h('div',{className:'vr-sub'},(m.from_status||'?')+' → '+(m.to_status||'?')):null,
        l.note?h('div',{style:Object.assign({},noteBox,{marginTop:3})},l.note):null);}):
      h('div',{className:'vr-sub'},VR.stage(b.id)?VR.stage(b.id).wait:k==='aw'?'Waiting for the QC manager’s decision.':k==='miss'?'Needs the reason and proof before it can be reviewed.':k==='conf'?'Closed, because the goods were inspected again.':'—'),
    h('button',{type:'button',className:'btn btn-secondary btn-sm',style:{marginTop:8,width:'100%'},onClick:function(){props.onOpen&&props.onOpen(b.id);}},(k==='aw'&&!VR.stage(b.id)&&VR.canReview(props.currentUser))?'Review now →':'Open rejection review →'),
    lb[0]?h(Lightbox,{items:lb[0].items,index:lb[0].index,onClose:function(){lb[1](null);}}):null);
}

/* deep link: ?insp=<id> → open that lot's review page once after sign-in */

VR.deepLinkId=function(){try{var q=new URLSearchParams(location.search).get('insp');return q&&/^[A-Z]{2,3}-[A-Z0-9]+-\d{3,5}$/i.test(q)?q:null;}catch(e){return null;}};
VR.clearDeepLink=function(){try{var u=new URL(location.href);if(u.searchParams.has('insp')){u.searchParams.delete('insp');history.replaceState(history.state,'',u.toString());}}catch(e){}};

/* shared with rejection_v2.js (new review, test stage); nothing else uses this */
VR.ui={h:h,uS:uS,ago:ago,fmtWhen:fmtWhen,nFiles:nFiles,sumRows:sumRows,scopeNames:scopeNames,NOTE_STYLE:NOTE_STYLE,EXC:EXC,EXC_AR:EXC_AR,ROLE_OPTS:ROLE_OPTS,DUMMY_SEASON:DUMMY_SEASON,
  Lightbox:Lightbox,heicThumb:heicThumb,MultiPick:MultiPick,FullInspection:FullInspection,useSignedUrls:useSignedUrls};
})();
