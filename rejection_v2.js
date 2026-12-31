/* ══════════════════════════════════════════════════════════════════════════════════════
   DalOS Vision — Rejection Review v2, Part 1 screens, 2026-12-22; cutover-ready 2026-12-23;
   Product Manager step + Commercial told 2026-12-24: review → Product Manager (decides, or sends to the board) → board.
   Loaded by index.html AFTER rejection.js and BEFORE vision.js. Does nothing unless REJECT_V2_ENABLED=true.
   Staging always shows it. On prod every function below passes straight to today's page until the DB switch says so
   (rr_state → show); the same switch turns it off again. vision.js is not changed: this file wraps the window.VisionReject functions it calls:
     · QueuePage / canQueue / useCounts → switch "Today's flow | New review (test)", own tabs, open to named reviewers
     · ReviewPage + ?insp=&rr=          → the v2 case page, or today's page with a strip that links the two
     · submitAfterSave                  → also opens the v2 case (Dummy season only)
     · DetailCard, AdminConfig          → a v2 block below today's
   Mode 'test': both flows run on the same Dummy lot and a v2 decision never changes the inspection.
   Modes 'rehearsal' (Dummy) and 'live': the server opens the case with the rejection, and the decision changes the lot (case.applies). The DB decides who may do what (rr_case → can); buttons only follow it.
   DB: rr_queue, rr_case, rr_open_case, rr_review, rr_decide, rr_board_decide, rr_add_note, rr_mark_seen, rr_admin_config, rr_preview,
   rr_config_save, rr_config_delete. Photos: edge function rr-evidence.
   ══════════════════════════════════════════════════════════════════════════════════════ */
(function(){
'use strict';
var VR=window.VisionReject;
if(window.REJECT_V2_ENABLED!==true||!VR||!VR.on()||!VR.ui)return;
var U=VR.ui,h=U.h,uS=U.uS,DUMMY=U.DUMMY_SEASON;
var MONO={fontFamily:'var(--font-mono)'};
var UUID=/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

(function(){var st=document.createElement('style');st.id='vr2-css';st.textContent=`
.vr2-seg{display:inline-flex;border:1px solid var(--border2);border-radius:8px;overflow:hidden;background:#fff;margin-bottom:12px;max-width:100%}
.vr2-seg button{border:0;background:none;padding:8px 14px;font:500 13px var(--font-body);color:var(--text2);cursor:pointer;min-height:36px}
.vr2-seg button.on{background:var(--accent);color:#fff}
.vr2-test{display:flex;gap:8px 12px;align-items:center;flex-wrap:wrap;background:#f0e8ff;border:1px solid #c090e0;color:#4a1080;border-radius:8px;padding:8px 12px;font-size:12px;margin-bottom:10px}
.vr2-test>span{flex:1;min-width:220px}
.vr2-nt{background:var(--bg);border-radius:6px;padding:8px 10px;font-size:13px;color:var(--text2);margin-bottom:6px}
.vr2-nt.dec{border-left:3px solid var(--accent)}
.vr2-nt.pl{border-left:3px solid #2a50c0}
.vr2-to{font-size:13px;color:var(--text2);margin-top:8px;padding:7px 10px;background:var(--green-bg);border:1px solid var(--green-border);border-radius:6px;overflow-wrap:anywhere}
.vr2-nt.new{background:var(--amber-bg);box-shadow:inset 0 0 0 1px var(--amber-border)}
.vr2-nh{display:flex;gap:4px 8px;align-items:baseline;font-size:12px;margin-bottom:3px;flex-wrap:wrap;color:var(--text3)}
.vr2-nh b{color:var(--text)}
.vr2-nh time{margin-left:auto;font:11px var(--font-mono)}
.vr2-txt{white-space:pre-wrap;overflow-wrap:anywhere}
.vr2-task{display:flex;align-items:center;gap:8px;font-size:13px;padding:7px 9px;border-radius:6px;background:var(--bg);margin-bottom:6px;flex-wrap:wrap}
.vr2-task b{flex:1;font-weight:500;min-width:110px}
.vr2-pct{display:flex;align-items:center;gap:8px;font-size:13px;color:var(--text2)}
.vr2-pct .vr-in{width:100px;text-align:right;font-family:var(--font-mono)}
.vr2-hist summary{cursor:pointer;font-size:13px;color:var(--accent);min-height:32px;display:flex;align-items:center}
.vr2-was{display:flex;gap:12px;background:var(--amber-bg);border:1px solid var(--amber-border);border-left:4px solid var(--amber);color:#5f3d0c;border-radius:10px;padding:12px 14px;margin-bottom:12px;font-size:13px}
.vr2-was .i{font-size:20px;line-height:1.2}.vr2-was b{font-size:15px;color:#3f2807}
.vr2-was button{border:0;background:none;padding:0;font:600 13px var(--font-body);color:var(--accent);text-decoration:underline;cursor:pointer}
.vr2-er>summary{cursor:pointer;list-style:none;display:flex;align-items:center;min-height:28px}.vr2-er>summary::-webkit-details-marker{display:none}
.vr2-er>summary .vr-st{margin:0;flex:1}.vr2-er>summary:after{content:'Show';color:var(--accent);font-size:12px;font-weight:600}.vr2-er[open]>summary:after{content:'Hide'}
.vr2-erh{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:10px 0}
.vr2-er section+section{border-top:1px solid var(--border);margin-top:14px;padding-top:4px}
.vr2-adm{margin-bottom:22px}
.vr2-adm h3{font:400 22px var(--font-display),serif;margin:0;color:var(--text);display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.vr2-adm h3 .vr-badge{font-family:var(--font-body)}
.vr2-adm .vr-card{padding:4px 14px}
.vr2-adm .vr2-cfg:last-child{border-bottom:0}
.vr2-cfg{display:grid;grid-template-columns:1.1fr 64px 1.3fr 1.6fr 150px;gap:10px;align-items:center;padding:8px 0;border-bottom:1px solid var(--border);font-size:13px}
.vr2-cfg.h{font-size:10px;text-transform:uppercase;letter-spacing:.06em;color:var(--text3);font-weight:600;border-bottom:2px solid var(--border2)}
.vr2-cfg.editing{background:rgba(46,125,80,.07);box-shadow:inset 3px 0 0 var(--accent);padding-left:8px}
.vr2-cfg.off>div:not(:last-child){opacity:.55}
.vr2-row{flex-wrap:wrap}
.vr2-cmp{width:100%!important;min-width:0!important;table-layout:fixed;border-collapse:collapse;font-size:13px}.vr2-cmp th,.vr2-cmp td{text-align:left;white-space:normal;text-transform:none;letter-spacing:0;padding:8px 6px;border-bottom:1px solid var(--border);vertical-align:top;overflow-wrap:anywhere}
.vr2-cmp thead th{font-size:11px;color:var(--text3)}.vr2-cmp tbody th{font-weight:400;color:var(--text3);width:27%}.vr2-cmp .up{background:var(--green-bg)}
.vr2-lh{border-left:3px solid var(--border2);padding:4px 0 4px 10px;margin-top:10px;font-size:12.5px;overflow-wrap:anywhere}.vr2-lh.me{border-left-color:var(--accent)}
.vr2-lh .t{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.vr2-lh .t b{font-family:var(--font-mono)}
.vr2-ltag{margin-top:3px;font-size:11px;color:var(--text2);line-height:1.35}.vr2-ltag .badge{font-size:10px;margin-bottom:1px}
.vr2-lhd>summary{cursor:pointer;font-size:13px;color:var(--accent);min-height:36px;display:flex;align-items:center}
.vr2-row .m div{white-space:normal;overflow-wrap:anywhere}
@media (max-width:700px){.vr2-cfg{grid-template-columns:1fr 1fr}.vr2-cfg.h{display:none}}
@media (max-width:1023px),(pointer:coarse){.vr2-seg button,.vr2-hist summary,.vr2-er>summary,.vr2-was button{min-height:44px}}
`;document.head.appendChild(st);})();

/* ───────────────────────────── words ───────────────────────────── */
var BADGE={review:['vr-b-aw','In initial review'],decide:['vr-b-board','With the Product Manager'],board:['vr-b-board','⬆ With the board'],approved:['vr-b-conf','Rejection approved'],exception:['vr-b-exc','★ Exception granted'],
  pm_exception:['vr-b-exc','★ Exception granted (Product Manager)'],pm_rejected:['vr-b-conf','✕ Rejected by the Product Manager'],
  board_exception:['vr-b-exc','★ Exception granted (board)'],board_rejected:['vr-b-conf','✕ Rejected by the board'],replaced:['vr-b-leg','↻ Inspected again']};
function Badge(step,outcome){var b=BADGE[step==='closed'?outcome:step]||['vr-b-leg',step];return h('span',{className:'vr-badge '+b[0]},b[1]);}
var SECTION={review:'Step 2 · Reviewers',decide:'Product Manager',board:'Board'};
var HEAD={review:['In initial review','var(--amber)'],decide:['With the Product Manager','#2a50c0'],board:['With the board','#2a50c0']};
var STEP={trigger:'Step 1',review:'Step 2',decide:'Product Manager',board:'Board'};
var DONE={approved:'Approved',exception:'Granted exception',escalated:'Escalated',pm_exception:'Granted exception',pm_rejected:'Rejected',sent_to_board:'Sent to the board',board_exception:'Granted exception',board_rejected:'Rejected',replaced:'Closed, inspected again'};
function roleName(r){var o=U.ROLE_OPTS.find(function(x){return x[0]===r;});return o?o[1]:r==='inspector'?'Inspector':r==='client_qc'?'Client QC':(r||'').replace(/_/g,' ');}
function pct(n){return n==null?'':Number(n)+'%';}
function txt(s){return h('div',{className:'vr2-txt',dir:'auto'},s);}
function title(t,color){return h('div',{className:'vr-st'},h('div',{className:'vr-stb',style:color?{background:color}:null}),t);}
function chip(t){return h('span',{className:'vr-lot'},t);}
function plain(e){var m=String(e&&e.message||e||'');return /fetch|network|timeout|load failed/i.test(m)?'No connection. Check your internet and try again.':m;}
/* one place for every DB call: always resolves to {data,error}, never throws */
function rpc(name,args){return Promise.resolve(supabase.rpc(name,args||{})).then(function(r){return r||{error:{message:'No answer'}};},function(e){return {error:e||{message:'No connection'}};});}
/* "View Vision as…" blocks saving; do not fire background writes there */
function viewingAs(){try{return !!sessionStorage.getItem('dalos_viewas_v1');}catch(e){return false;}}

/* ───────────────────────────── store: the cases this person can open ───────────────────────────── */
var TABS=['mine','review','decide','board','closed'];
var S={mode:'test',show:false,uid:null,user:null,tabs:null,byId:{},byInsp:{},had:false,err:null,loading:null,next:null,triedAt:0,target:{},subs:[]};
function active(){return window.VISION_IS_DEV===true||VISION_IS_DEV===true||S.show;}
function emit(){S.subs.slice().forEach(function(f){f();});}
function index(){
  S.byId={};S.byInsp={};
  TABS.forEach(function(t){(S.tabs[t]||[]).forEach(function(c){S.byId[c.case_id]=c;var o=S.byInsp[c.inspection_id];if(!o||c.round>=o.round)S.byInsp[c.inspection_id]=c;});});
  if(S.tabs.mine.length)S.had=true; /* stays true after the last task is decided, so the page does not vanish */
}
/* a refresh asked for while one runs must see what changed since: run once more after it.
   dormant (prod before the switch): one small question per visit and every 10 minutes, nothing else.
   A failed or missing answer keeps what we had. */
function refresh(){
  if(S.loading){if(!S.next)S.next=S.loading.then(function(){S.next=null;return refresh();});return S.next;}
  var uid=S.uid;S.triedAt=Date.now();
  var was=active(); /* already showing: ask for the lists at the same time */
  S.loading=Promise.all([rpc('rr_state'),was?loadCases():null]).then(function(rs){
    var r=rs[0];if(uid!==S.uid){S.loading=null;return refresh();}
    if(!r.error&&r.data){S.mode=r.data.mode;S.show=r.data.show===true;}
    if(active()&&!was)return loadCases().then(function(){S.loading=null;emit();});
    S.loading=null;
    if(!active()){S.tabs=null;S.byId={};S.byInsp={};S.had=false;}
    emit();});
  return S.loading;
}
function loadCases(){
  var uid=S.uid;
  /* on a list, or had a task before: keep the menu with no open task. A failed check changes nothing. Not in a preview: the server would answer for the Admin */
  var named=S.had||viewingAs()?null:rpc('rr_is_named');
  return Promise.all(TABS.map(function(t){return rpc('rr_queue',{p_tab:t});}).concat(named)).then(function(rs){
    if(uid!==S.uid)return; /* somebody else signed in meanwhile: refresh() starts again */
    var nm=rs.pop();if(nm&&nm.data===true)S.had=true;
    var bad=rs.filter(function(r){return r.error;})[0];
    if(bad){S.err=plain(bad.error);console.warn('[Reject v2] queue',bad.error);}
    else{S.err=null;S.tabs={};TABS.forEach(function(t,i){S.tabs[t]=rs[i].data||[];});index();}});
}
/* called with the signed-in user on each render: loads once per person, retries a failed load after a minute */
function touch(u){
  if(!u||!u.id)return;
  if(S.uid!==u.id){S.uid=u.id;S.tabs=null;S.byId={};S.byInsp={};S.had=false;S.err=null;S.triedAt=0;S.mode='test';S.show=false;}
  S.user=u;
  if(!S.loading&&Date.now()-S.triedAt>(S.tabs?600000:active()?60000:600000)){S.triedAt=Date.now();setTimeout(refresh,0);}
}
function useCases(){var b=uS(0)[1];React.useEffect(function(){var f=function(){b(function(n){return n+1;});};S.subs.push(f);return function(){S.subs=S.subs.filter(function(x){return x!==f;});};},[]);return S;}
try{var _bc=new BroadcastChannel('dalos_saves');_bc.onmessage=function(e){if(active()&&S.tabs&&e.data&&e.data.type==='session_saved')refresh();};}catch(e){}

/* ───────────────────────────── opening a case after a rejection ───────────────────────────── */
function openCase(id){
  return rpc('rr_open_case',{p_inspection_id:id}).then(function(r){
    if(r.error){VR.toast(S.mode==='test'?'The rejection is saved, but its new-review test case did not open: '+plain(r.error):'The rejection is saved. It could not open in the new review, so it follows the earlier flow: '+plain(r.error),true);return null;}
    return refresh().then(function(){return r.data;});});
}
var baseSubmit=VR.submitAfterSave;
VR.submitAfterSave=function(id,v){
  return baseSubmit(id,v).then(function(r){
    if(r&&!r.error&&active()){
      if(S.mode==='live'){refresh();return r;} /* the server opened the case in the same save */
      var row=VR.row(id);
      (row?Promise.resolve({data:row}):Promise.resolve(supabase.from('inspections').select('season_id').eq('id',id).single())).then(function(x){
        if(x&&x.data&&x.data.season_id===DUMMY)return openCase(id);}).catch(function(e){console.warn('[Reject v2] open',e);});}
    return r;});
};

/* ───────────────────────────── queue ───────────────────────────── */
var baseCanQueue=VR.canQueue,baseQueue=VR.QueuePage,baseCounts=VR.useCounts;
VR.canQueue=function(u){touch(u);return baseCanQueue(u)||(active()&&S.had);};
/* home tile: people who are only v2 reviewers see their own tasks, not today's queue */
VR.useCounts=function(){var c=baseCounts();useCases();
  return active()&&S.user&&!baseCanQueue(S.user)?Object.assign({},c,{queue:S.tabs?S.tabs.mine.length:0,board:0}):c;};
VR.QueuePage=function(props){return h(QueueShell,props);};
function savedView(){try{return sessionStorage.getItem('vr2_view');}catch(e){return null;}}
function go(props,c){S.target[c.inspection_id]=c.case_id;if(props.onOpen)props.onOpen(c.inspection_id);}
/* from today's lists: a lot whose new-review case counts opens there, any other opens as today */
VR.stage=function(id){var c=counts(id);return c&&c.step==='decide'?{badge:BADGE.decide,wait:'Waiting for '+(c.waiting_on||[]).join(', ')+' (Product Manager).'}:null;};
function counts(id){var c=active()&&S.byInsp[id];return c&&c.applies?c:null;}
function goOld(props){return function(id){delete S.target[id];if(props.onOpen)props.onOpen(id);};}
function QueueShell(props){
  useCases();var v1=baseCanQueue(props.currentUser),live=S.mode==='live';
  var v=uS(savedView()),view=!v1?'v2':v[0]||(live?'v2':'v1');
  React.useEffect(function(){if(!active()&&!S.loading&&Date.now()-S.triedAt>5000)refresh();},[]);
  if(!active())return baseQueue(props);
  function pick(x){v[1](x);try{sessionStorage.setItem('vr2_view',x);}catch(e){}}
  return h('div',{style:{maxWidth:1000,margin:'0 auto'}},
    v1?h('div',{className:'vr2-seg',role:'group','aria-label':'Which review flow'},(live?['v2','v1']:['v1','v2']).map(function(x){
      var t=x==='v1'?(live?'All rejected lots':'Today’s flow'):(live?'Reviews':S.mode==='rehearsal'?'New review (rehearsal)':'New review (test)')+(S.tabs&&S.tabs.mine.length?' · '+S.tabs.mine.length:'');
      return h('button',{key:x,type:'button',className:view===x?'on':'','aria-pressed':view===x,onClick:function(){pick(x);}},t);})):null,
    view==='v1'?baseQueue(Object.assign({},props,{onOpen:goOld(props)})):h(Queue,props));
}
function wait(iso){var hrs=(Date.now()-new Date(iso).getTime())/3600000;return h('span',{style:{color:hrs>=72?'var(--red)':hrs>=24?'var(--amber)':'var(--text3)',fontWeight:hrs>=24?600:400}},'waiting '+U.ago(iso));}
function Queue(props){
  var cfg=props.config||{};var tab=uS('mine'),prod=uS('all');
  React.useEffect(function(){refresh();},[]);
  /* told about a lot but nothing to decide (Commercial): open the list their lots are on */
  var seen=React.useRef(false);
  React.useEffect(function(){if(seen.current||!S.tabs)return;seen.current=true;if(S.tabs.mine.length)return;
    var t=['decide','board'].filter(function(x){return S.tabs[x].some(function(c){return c.watching;});})[0];if(t)tab[1](t);});
  var T=S.tabs||{mine:[],review:[],decide:[],board:[],closed:[]},all=T[tab[0]];
  function pName(id){var p=(cfg.products||[]).find(function(x){return x.id===id;});return p?p.name:id;}
  function hName(id){var p=(cfg.packhouses||[]).find(function(x){return x.id===id;});return p?p.name:id;}
  var prods=[];TABS.forEach(function(t){T[t].forEach(function(c){if(prods.indexOf(c.product_id)<0)prods.push(c.product_id);});});
  var list=all.filter(function(c){return prod[0]==='all'||c.product_id===prod[0];});
  var EMPTY={mine:'You have no lots to decide.',review:'No lots in initial review.',decide:'No lots with the Product Manager.',board:'No lots with the board.',closed:'No closed cases yet.'};
  return h('div',null,
    h('div',{style:{fontFamily:'var(--font-display)',fontSize:24}},'Rejection Review'),
    h('div',{className:'vr-sub',style:{marginBottom:10}},(S.mode==='live'?'':S.mode==='rehearsal'?'New review, rehearsal: Dummy season lots only. Decisions change the lot. ':'New review, test stage: Dummy season lots only. ')+'The first reviewer to act decides.'),
    prods.length>1?h('div',{className:'vr-pchips'},['all'].concat(prods).map(function(p){return h('button',{key:p,type:'button',className:'vr-pchip'+(prod[0]===p?' on':''),onClick:function(){prod[1](p);}},p==='all'?'All products':pName(p));})):null,
    h('div',{className:'vr-tabs'},[['mine','My tasks'],['review','Under review'],['decide','With the Product Manager'],['board','With the board'],['closed','Closed']].map(function(t){
      return h('div',{key:t[0],role:'button',tabIndex:0,className:'vr-tab'+(tab[0]===t[0]?' on':''),onClick:function(){tab[1](t[0]);},onKeyDown:function(e){if(e.key==='Enter')tab[1](t[0]);}},t[1],h('span',{className:'n'},T[t[0]].length));})),
    S.err?h('div',{className:'vr-fail',style:{marginBottom:8,boxSizing:'border-box'}},(S.tabs?'Could not refresh the list. ':'Could not load the list. ')+S.err,h('span',{style:{flex:1}}),h('button',{type:'button',className:'btn btn-secondary btn-sm',onClick:refresh},'Retry')):null,
    !S.tabs?(S.err?null:h('div',{className:'vr-card vr-sub'},'Loading…')):
    list.length?list.map(function(c){
      return h('div',{key:c.case_id,className:'vr-row vr2-row',role:'button',tabIndex:0,onClick:function(){go(props,c);},onKeyDown:function(e){if(e.key==='Enter')go(props,c);}},
        h('div',{className:'m'},
          h('div',null,chip(c.inspection_id),' ',h('span',{className:'vr-sub'},[pName(c.product_id),hName(c.packhouse_id),c.lot_number?'LOT '+c.lot_number:null,c.container_number,c.round>1?'Round '+c.round:null].filter(Boolean).join(' · '))),
          h('div',{style:{fontSize:13,marginTop:3}},c.step==='closed'?'Decided by '+c.closed_by+' · '+U.fmtWhen(c.closed_at)+(c.final_claim_pct!=null?' · final claim '+pct(c.final_claim_pct):''):
            'Waiting for '+(c.waiting_on||[]).join(', ')+(c.step!=='review'&&c.expected_claim_pct!=null?' · expected claim '+pct(c.expected_claim_pct):''))),
        h('div',{style:{textAlign:'right'}},
          c.new_notes?h('span',{className:'vr-badge vr-b-aw',style:{marginRight:6}},c.new_notes+(c.new_notes===1?' new note':' new notes')):null,Badge(c.step,c.outcome),
          c.step!=='closed'?h('div',{className:'vr-sub',style:{marginTop:3}},c.my_task&&tab[0]!=='mine'?h('b',{style:{color:'var(--accent)'}},'Your task · '):null,wait(c.step_since)):null));
    }):h('div',{className:'vr-card vr-sub',style:{textAlign:'center',padding:30}},EMPTY[tab[0]]));
}

/* ───────────────────────────── page shell: v2 case or today's page ───────────────────────────── */
var baseReview=VR.ReviewPage;
VR.ReviewPage=function(props){return h(ReviewShell,props);};
function ReviewShell(props){
  touch(props.currentUser);useCases();VR.useStore();var id=props.id; /* today's store loads itself, also when the page opens straight from a link */
  var cs=uS(S.target[id]||null),caseId=cs[0],busy=uS(false);
  React.useEffect(function(){try{sessionStorage.setItem('dalos_review_case',JSON.stringify({id:id,c:caseId}));}catch(e){}},[id,caseId]);
  function show(x){if(x)S.target[id]=x;else delete S.target[id];cs[1](x);window.scrollTo(0,0);}
  var c=S.byInsp[id],row=VR.row(id),strip=null;
  if(!active()&&!caseId)return baseReview(Object.assign({},props,{key:'v1'}));
  if(!caseId&&counts(id))caseId=c.case_id;
  if(!caseId&&!S.tabs&&!S.err)return h('div',{className:'vr-card',style:{maxWidth:1100,margin:'0 auto'}},'Loading…');
  if(caseId)return h(CasePage,Object.assign({},props,{key:caseId,caseId:caseId,onOld:function(){show(null);}}));
  if(c)strip=h('div',{className:'vr2-test'},h('span',null,'This lot also has a case in the new review (test).'),Badge(c.step,c.outcome),h('button',{type:'button',className:'btn btn-secondary btn-sm vr-tap',onClick:function(){show(c.case_id);}},'Open it →'));
  else if(S.mode!=='live'&&S.tabs&&row&&row.season_id===DUMMY&&VR.kindOf(row)==='aw'&&VR.canReject(props.currentUser))
    strip=h('div',{className:'vr2-test'},h('span',null,'Dummy lot: you can also run it through the new review (test).'),h('button',{type:'button',className:'btn btn-secondary btn-sm vr-tap',disabled:busy[0],
      onClick:function(){busy[1](true);openCase(id).then(function(r){busy[1](false);if(r&&r.case_id)show(r.case_id);});}},busy[0]?'Opening…':'Start test case'));
  return h('div',null,strip?h('div',{style:{maxWidth:1100,margin:'0 auto'}},strip):null,baseReview(Object.assign({},props,{key:'v1'})));
}
/* after a refresh, reopen the same case (vision.js reopens the lot) */
try{if(location.hash==='#review'){var _last=JSON.parse(sessionStorage.getItem('dalos_review_case')||'null');if(_last&&_last.id&&UUID.test(_last.c||''))S.target[_last.id]=_last.c;}}catch(e){}
var baseLink=VR.deepLinkId;
VR.deepLinkId=function(){var id=baseLink();if(id){try{var c=new URLSearchParams(location.search).get('rr');if(c&&UUID.test(c))S.target[id]=c;}catch(e){}}return id;};
VR.clearDeepLink=function(){try{var u=new URL(location.href);u.searchParams.delete('insp');u.searchParams.delete('rr');history.replaceState(history.state,'',u.toString());}catch(e){}};

/* ───────────────────────────── photos ───────────────────────────── */
/* links come from rr-evidence, which checks access to the case; they last 10 minutes, so renew after 9 */
function Photos(props){
  var s=uS({files:null,err:null}),d=s[0],lb=uS(null),n=uS(0);
  React.useEffect(function(){if(!props.expected.length)return;var live=true;
    function load(){Promise.resolve(supabase.functions.invoke('rr-evidence',{body:{case_id:props.caseId}})).then(function(r){if(!live)return;
        if(r.error||!r.data||!r.data.files)s[1](function(p){return {files:p.files,err:true};});else s[1]({files:r.data.files,err:null});},
      function(){if(live)s[1](function(p){return {files:p.files,err:true};});});}
    load();var t=setInterval(load,9*60*1000);return function(){live=false;clearInterval(t);};},[props.caseId,n[0]]);
  if(!props.expected.length)return h('div',{className:'vr-sub'},'No evidence on file.');
  var files=d.files||props.expected,imgs=files.filter(function(f){return f.url&&!/pdf/.test(f.mime||'');});
  return h('div',null,
    h('div',{className:'vr-thumbs',style:{marginTop:0}},files.map(function(f,ix){var pdf=/pdf/.test(f.mime||''),gone=d.files&&!f.url,hp=pdf?null:U.heicThumb(f.url,f);
      function open(){if(!f.url)return;if(pdf){window.open(f.url,'_blank','noopener');return;}lb[1]({items:imgs.map(function(x){return {url:x.url,name:x.name,mime:x.mime,caption:props.caption};}),index:Math.max(0,imgs.indexOf(f))});}
      return h('div',{key:f.path||ix,role:'button',tabIndex:0,'aria-label':(pdf?'Open file ':'Open photo ')+(ix+1),className:'vr-th'+(!d.files&&!d.err?' ld':''),style:f.url&&!pdf&&!hp?{backgroundImage:'url("'+f.url+'")'}:null,title:f.name,
        onClick:open,onKeyDown:function(e){if(e.key==='Enter')open();}},gone?'File missing':pdf?'PDF':hp);})),
    d.err&&!d.files?h('div',{className:'vr-fail',style:{marginTop:8,boxSizing:'border-box'}},'Could not open the photos.',h('span',{style:{flex:1}}),h('button',{type:'button',className:'btn btn-secondary btn-sm',onClick:function(){s[1]({files:null,err:null});n[1](function(x){return x+1;});}},'Retry')):null,
    lb[0]?h(U.Lightbox,{items:lb[0].items,index:lb[0].index,onClose:function(){lb[1](null);}}):null);
}

/* ───────────────────────────── case page ───────────────────────────── */
function lastSeq(d){var e=d&&d.events||[];return e.length?e[e.length-1].seq:0;}
function CasePage(props){
  var me=props.currentUser||{},cid=props.caseId;
  var st=uS({loading:true}),d=st[0].data,full=uS(false);
  var R=React.useRef({req:0,data:null,fresh:{},marked:0,live:true}).current;
  function take(data){
    var prev=R.data;R.data=data;
    /* which notes are new to me: on the first look, as many as the queue badge says; later, whatever arrives */
    var others=data.events.filter(function(e){return e.event==='note'&&e.actor_id!==me.id;});
    var mine=data.tasks.some(function(t){return t.user_id===me.id&&!t.closed_at;});
    if(!prev){var n=(S.byId[cid]||{}).new_notes||0;if(n)others.slice(-n).forEach(function(e){R.fresh[e.seq]=1;});}
    else{others.forEach(function(e){if(e.seq>lastSeq(prev))R.fresh[e.seq]=1;});
      if(prev.case.current_step!==data.case.current_step){var x=data.case,by=x.current_step==='closed'?'closed_by':x.current_step==='board'&&x.board_sent_by?'board_sent_by':'escalated_by';
        if(x[by]!==me.id)VR.toast('This lot was just '+(by==='closed_by'?'decided':by==='board_sent_by'?'sent to the board':'escalated')+' by '+x[by+'_name']+'.');refresh();}}
    st[1]({data:data});
    if(mine&&lastSeq(data)>R.marked&&!viewingAs()&&document.visibilityState!=='hidden'){R.marked=lastSeq(data);
      rpc('rr_mark_seen',{p_case_id:cid,p_seq:R.marked}).then(function(r){if(r.error){R.marked=0;return;}var c=S.byId[cid];if(c&&c.new_notes)refresh();});}
  }
  function load(quiet){
    var n=++R.req;if(!quiet)st[1](function(p){return {loading:true,data:p.data};});
    return rpc('rr_case',{p_case_id:cid}).then(function(r){
      if(!R.live||n!==R.req)return r;
      if(r.error){if(!quiet||r.error.code==='42501')st[1]({err:plain(r.error)});}
      else if(!r.data)st[1]({err:'This case was not found.'});
      else take(r.data);
      return r;});
  }
  /* rounds before this one: closed, so they are read once */
  var er=uS(null),erBox=React.useRef(null),round=d?d.case.round:1;
  function loadEarlier(){er[1](null);rpc('rr_earlier_rounds',{p_case_id:cid}).then(function(r){if(!R.live)return;if(r.error)console.warn('[Reject v2] earlier rounds',r.error);er[1](r.error?{err:true}:{list:r.data||[]});});}
  React.useEffect(function(){if(round>1)loadEarlier();},[cid,round]);
  /* a second inspection of rejected goods: what the first one said. null = not a repeat, or the database part is not there yet */
  var rp=uS(null),rpBox=React.useRef(null);
  function loadRepeat(){rp[1](null);rpc('rr_repeat',{p_case_id:cid}).then(function(r){if(!R.live)return;if(r.error&&!VR.noFn(r.error))console.warn('[Reject v2] first inspection',r.error);rp[1](r.error?(VR.noFn(r.error)?{}:{err:true}):r.data||{});});}
  React.useEffect(loadRepeat,[cid]);
  React.useEffect(function(){R.live=true;
    /* the badge count comes from the queue, so have it before the first look */
    (S.tabs?Promise.resolve():refresh()).then(function(){if(R.live)load();});
    function wake(){if(document.visibilityState==='visible'&&R.data)load(true);}
    var t=setInterval(wake,60000);document.addEventListener('visibilitychange',wake);
    return function(){R.live=false;clearInterval(t);document.removeEventListener('visibilitychange',wake);};},[cid]);

  /* Save, then reload. If the answer got lost, look at the case: my own new entry there means it was saved. */
  function save(name,args,isMine,okMsg){
    var before=lastSeq(R.data);
    return rpc(name,args).then(function(r){
      return load(true).then(function(l){
        var saved=!r.error||(l&&l.data&&l.data.events.some(function(e){return e.seq>before&&e.actor_id===me.id&&isMine(e);}));
        if(saved){VR.toast(okMsg);refresh();VR.broadcast(props.id);}
        else VR.toast(plain(r.error),true);
        return !!saved;});});
  }
  if(full[0])return h(U.FullInspection,{id:full[0]===true?props.id:full[0],config:props.config,onBack:function(){full[1](false);window.scrollTo(0,0);}});
  var back=h('button',{type:'button',className:'btn btn-secondary btn-sm vr-tap',onClick:props.onBack},'← Back');
  if(st[0].err)return h('div',{className:'vr-card',style:{maxWidth:1100,margin:'0 auto'}},h('div',{style:{color:'var(--red)',marginBottom:8}},'Could not open '+props.id+'. '+st[0].err),h('button',{type:'button',className:'btn btn-secondary btn-sm vr-tap',onClick:function(){load();}},'Retry'),' ',back);
  if(!d)return h('div',{className:'vr-card',style:{maxWidth:1100,margin:'0 auto'}},'Loading the case…');

  var c=d.case,lot=d.lot,rej=d.rejection,step=c.current_step,open=step!=='closed';
  var esc=d.events.filter(function(e){return e.event==='rr_escalated';}).slice(-1)[0];
  var fin=d.events.filter(function(e){return ['rr_approved','rr_exception','rr_decided','rr_board_decided'].indexOf(e.event)>=0;}).slice(-1)[0];
  var toBoard=d.events.filter(function(e){return e.event==='rr_sent_to_board';}).slice(-1)[0],told=d.watchers||[],since=step==='decide'?c.escalated_at:step==='board'?c.board_sent_at||c.escalated_at:c.opened_at;
  var openTasks=d.tasks.filter(function(t){return !t.closed_at;}),fallback=openTasks.some(function(t){return t.via==='admin_fallback';});
  function kv(rows){return h('div',{className:'vr-kv'},rows.filter(function(r){return r[1]!=null&&r[1]!=='';}).map(function(r){return h('div',{key:r[0]},h('div',{className:'k'},r[0]),h('div',null,r[1]));}));}
  var vessel=c.product_id==='potatoes'&&String(lot.container_number||'').indexOf(' / ')>0;

  var prev=er[0]&&er[0].list||[],last=prev[0];
  function toEarlier(){var e=erBox.current;if(e){e.open=true;e.scrollIntoView({behavior:'smooth',block:'start'});}}

  var P=rp[0]||{},again=P.answer==='same'?P:null,held=!!(again&&again.held)||d.events.some(function(e){return e.event==='rr_opened'&&(e.meta||{}).accepted;}),first=again&&again.first;
  function openInsp(id){return function(){full[1](id);window.scrollTo(0,0);};}

  var left=h('div',null,
    h('div',{className:'vr-card'},title('Lot'),
      kv([['Client',lot.client],['Product',[lot.product,lot.variety].filter(Boolean).join(' · ')],['Packhouse',lot.packhouse||c.packhouse_id],['Lot No',lot.lot_number?chip(lot.lot_number):null],[vessel?'Vessel / truck':'Container',lot.container_number?chip(lot.container_number):null],['Date',lot.date],
        ['Total defect',lot.avg_total_defect!=null?h('span',{style:MONO},Number(lot.avg_total_defect).toFixed(2)+'%'):null],['Critical defect',lot.has_critical==null?null:h('b',{style:{color:lot.has_critical?'var(--red)':'var(--green)'}},lot.has_critical?'Yes':'No')]]),
      h('div',{style:{marginTop:12}},h('button',{type:'button',className:'btn btn-secondary vr-tap',onClick:function(){full[1](true);window.scrollTo(0,0);}},'📋 Open full inspection'))),
    held?null:h('div',{className:'vr-card'},title(c.round>1||again?'Why it was rejected this time':'Why it was rejected','var(--red)'),
      h('div',{style:{fontWeight:600,color:'var(--red)'}},rej.reason_en||rej.reason_key||'—',rej.reason_ar?h('span',{className:'vr-sub',dir:'rtl',style:{marginLeft:8,fontWeight:400}},rej.reason_ar):null),
      h('div',{className:'vr2-nt',style:{marginTop:8}},rej.note?txt(rej.note):h('i',null,'No note was added.')),
      h('div',{className:'vr-sub',style:{margin:'4px 0 10px'}},rej.by+' · '+U.fmtWhen(rej.at)+' · '+U.nFiles(rej.files.length)),
      h(Photos,{caseId:cid,expected:rej.files,caption:rej.by+' · '+U.fmtWhen(rej.at)})),
    first?h('div',{className:'vr-card',ref:rpBox},title('Why it was rejected the first time','var(--red)'),
      h('div',{style:{fontWeight:600,color:'var(--red)'}},first.reason_en||'No reason on file',first.reason_ar?h('span',{className:'vr-sub',dir:'rtl',style:{marginLeft:8,fontWeight:400}},first.reason_ar):null),
      h('div',{className:'vr2-nt',style:{marginTop:8}},first.note?txt(first.note):h('i',null,'No note was added.')),
      h('div',{className:'vr-sub',style:{margin:'4px 0 10px'}},[first.by,first.at?U.fmtWhen(first.at):null,U.nFiles((first.files||[]).length)].filter(Boolean).join(' · ')),
      first.case_id?h(Photos,{caseId:first.case_id,expected:first.files||[],caption:first.id}):h(OldPhotos,{files:first.files||[],caption:first.id}),
      first.outcome&&first.outcome!=='replaced'?h('div',{style:{marginTop:10}},Badge('closed',first.outcome),' ',h('span',{className:'vr-sub'},first.closed_by+' · '+U.fmtWhen(first.closed_at))):null):null,
    h(LotHistory,{key:'lh',id:c.inspection_id}),
    h('div',{className:'vr-card'},title('Who decides'),
      fallback?h('div',{className:'vr-warn',style:{marginTop:0,marginBottom:8}},'Nobody else is named for this step, so it went to the Admins.'):null,
      ['board','decide','review'].map(function(s){var L=d.tasks.filter(function(t){return t.step===s;});if(!L.length)return null;
        return h('div',{key:s},h('div',{className:'vr-lbl',style:{marginTop:d.tasks[d.tasks.length-1].step===s?0:12}},SECTION[s]),
          L.map(function(t){var other=t.action==='decided_by_other';
            return h('div',{key:t.user_id,className:'vr2-task'},h('b',null,t.name+(t.user_id===me.id?' (you)':'')),t.via!=='user'?h('span',{className:'vr-sub'},t.via==='role'?'by role':'Admin'):null,
              h('span',{className:'vr-badge '+(!t.closed_at?'vr-b-aw':other?'vr-b-leg':'vr-b-exc')},!t.closed_at?'Open':other?'Decided by '+t.closed_by:DONE[t.action]||t.action));}));}),
      told.length?h('div',null,h('div',{className:'vr-lbl',style:{marginTop:12}},'Commercial'),told.map(function(w){return h('div',{key:w.user_id,className:'vr2-task'},h('b',null,w.name+(w.user_id===me.id?' (you)':'')),h('span',{className:'vr-badge vr-b-leg'},'Told, can add notes'));})):null));

  var action;
  if(!open)action=h('div',{className:'vr-card'},title('Result'),h('div',{style:{marginBottom:8}},Badge(step,c.outcome)),
    c.outcome==='replaced'?h('div',{style:{fontSize:13}},'These goods were inspected again'+(P.next_id?' in ':'')+(P.next_id||'')+'. That result replaces this case.'):
    kv([['Decided by',c.closed_by_name],['When',U.fmtWhen(c.closed_at)],['Exception reason',fin&&fin.exception_reason?U.EXC[fin.exception_reason]:null],['Expected claim',pct(c.expected_claim_pct)],['Final claim',pct(c.final_claim_pct)]]),
    fin&&fin.note?h('div',{className:'vr2-nt dec',style:{margin:'10px 0 0'}},txt(fin.note)):null);
  else if(viewingAs())action=h('div',{className:'vr-card'},title(HEAD[step][0],HEAD[step][1]),
    h('div',{className:'vr-warn',style:{marginTop:0,marginBottom:8}},h('b',null,'You’re previewing as '+(me.name||'another user')+', so decisions are off here. '),
      openTasks.some(function(t){return t.user_id===me.id;})?'They can decide this lot from their own sign-in.':'This lot is not waiting for them.'),
    h('div',{style:{fontSize:13}},'Waiting for '+openTasks.map(function(t){return t.name;}).join(', ')+'.'),
    h('div',{className:'vr-sub',style:{marginTop:4}},wait(since)));
  else if(d.can.review||d.can.decide||d.can.board)action=h(Decide,{key:step,step:step,d:d,id:props.id,save:save,cid:cid,held:held,finalBy:again&&again.final_by});
  else action=h('div',{className:'vr-card'},title(HEAD[step][0],HEAD[step][1]),
    told.some(function(w){return w.user_id===me.id;})&&!d.tasks.some(function(t){return t.user_id===me.id;})?h('div',{className:'vr-info',style:{marginBottom:8}},'You were told about this lot because a claim is possible. Add your opinion as a note below; '+(step==='board'?'the board decides.':'the Product Manager decides.')):null,
    h('div',{style:{fontSize:13}},step!=='review'&&(c.escalated_by===me.id||c.board_sent_by===me.id)?'You escalated this lot, so someone else must decide it. ':step==='review'&&c.opened_by===me.id?'You rejected this lot, so someone else must review it. ':'','Waiting for '+openTasks.map(function(t){return t.name;}).join(', ')+'.'),
    h('div',{className:'vr-sub',style:{marginTop:4}},wait(since),' · You can still add a note below.'));

  var right=h('div',null,
    step==='board'&&toBoard?h('div',{className:'vr-card'},title('Why it reached the board','#2a50c0'),
      kv([['Sent by',toBoard.actor],['When',U.fmtWhen(toBoard.created_at)]]),h('div',{className:'vr2-nt',style:{margin:'10px 0 0'}},txt(toBoard.note))):null,
    (step==='board'||step==='decide')&&esc?h('div',{className:'vr-card'},title(step==='board'&&!toBoard?'Why it reached the board':'Why it was escalated','#2a50c0'),
      kv([['Sent by',esc.actor],['When',U.fmtWhen(esc.created_at)],['Expected claim',h('b',{style:MONO},pct(c.expected_claim_pct))]]),h('div',{className:'vr2-nt',style:{margin:'10px 0 0'}},txt(esc.note))):null,
    first?h(TwoInspections,{r:again,openInsp:openInsp}):rp[0]&&rp[0].err?h('div',{className:'vr-card'},'Could not load the first inspection. ',h('button',{type:'button',className:'btn btn-secondary btn-sm vr-tap',onClick:loadRepeat},'Retry')):null,
    action,
    first&&(first.case_id||first.outcome)?h(BeforeNotes,{key:'bn',caseId:first.case_id,title:'Notes and decisions on the first inspection',open:open,meId:me.id}):P.allowed&&P.allowed.case_id?h(BeforeNotes,{key:'bn',caseId:P.allowed.case_id,title:'Notes and decisions on the earlier inspection',open:open,meId:me.id}):null,
    c.round>1?h(Earlier,{er:er[0],box:erBox,open:open,meId:me.id,retry:loadEarlier,kv:kv}):null,
    h(Notes,{d:d,fresh:R.fresh,save:save,cid:cid,meId:me.id}),
    h(History,{events:d.events}));

  return h('div',{style:{maxWidth:1100,margin:'0 auto'}},
    h('div',{style:{display:'flex',alignItems:'center',gap:10,marginBottom:10,flexWrap:'wrap'}},back,
      h('div',{style:{fontFamily:'var(--font-display)',fontSize:22,flex:'1 1 220px',minWidth:0}},'Rejection review ',h('span',{style:Object.assign({fontSize:16,whiteSpace:'nowrap'},MONO)},c.inspection_id)),
      again||held?h('span',{className:'vr-badge vr-b-leg'},'↻ Second inspection'):null,c.round>1?h('span',{className:'vr-badge vr-b-leg'},'Round '+c.round):null,Badge(step,c.outcome)),
    last?h('div',{className:'vr2-was',role:'status'},h('span',{className:'i'},'⚠'),h('div',null,h('b',null,'This lot was already decided: '+wasDecided(last)),
      h('div',null,rej.by+' rejected it again on '+U.fmtWhen(rej.at).split(',')[0]+'. '+(open?'Read the earlier decision before you decide. ':''),h('button',{type:'button',onClick:toEarlier},'See round '+last.round+' ↓')))):null,
    first?h('div',{className:'vr2-was',role:'status'},h('span',{className:'i'},'⚠'),h('div',null,h('b',null,'These goods were rejected on '+VR.dayOf(first.date)+', then '+(held?'accepted':'rejected again')+' on '+VR.dayOf(again.now.date)),
      h('div',null,again.by+' inspected them a second time ('+VR.reWhy(again.reason_key).toLowerCase()+(again.note?': “'+again.note+'”':'')+'). '+(!open?'':held?'Approve the new result, or keep the lot rejected.':'Read the first rejection before you decide.')))):null,
    P.allowed?h('div',{className:'vr2-was',role:'status'},h('span',{className:'i'},'⚠'),h('div',null,h('b',null,'Lot '+(lot.lot_number||'')+' was allowed '+(P.allowed.part==='board'?'by the board':'by exception')+' before'),
      h('div',null,P.allowed.id+', '+VR.dayOf(P.allowed.date)+(P.allowed.total!=null?', '+defect(P.allowed.total):'')+'. ',P.allowed.by?(P.allowed.part==='board'?'Allowed by ':'Exception granted by ')+P.allowed.by+PART[P.allowed.part]+(P.allowed.at?' on '+U.fmtWhen(P.allowed.at).split(',')[0]:'')+(P.allowed.note?': “'+P.allowed.note+'”':'')+'. ':null),
      h('div',null,P.allowed.same_trace?'The traceability code is the same. ':'The traceability code is different, so these may be other goods. ',open?'This inspection was rejected, so it needs its own decision. ':null,h('button',{type:'button',onClick:openInsp(P.allowed.id)},'Open '+P.allowed.id)))):null,
    P.answer==='different'?h('div',{className:'vr-info',style:{marginBottom:12}},'Lot '+(lot.lot_number||'')+' was also rejected in '+P.first.id+' ('+VR.dayOf(P.first.date)+'). '+P.by+' said these are different goods: “'+P.note+'”'+(P.same_trace?' The traceability code is the same.':'')):null,
    c.applies?null:h('div',{className:'vr2-test'},h('span',null,h('b',null,'Test: '),'a decision here does not change the lot. The lot itself still follows today’s flow.'),h('button',{type:'button',className:'btn btn-secondary btn-sm vr-tap',onClick:props.onOld},'Today’s flow for this lot')),
    h('div',{className:'vr-two'},left,right));
}

/* decision form, for reviewers, the Product Manager and the board */
var KINDS={
  approve:{t:'Approve rejection',s:'The lot stays rejected. The case closes.',cls:'c',color:'#b04010',yes:'Yes, approve rejection',ask:'The lot stays rejected and the case closes.',ev:'rr_approved'},
  exception:{t:'Grant exception',s:'Allow the lot, with a reason and a note. The case closes.',cls:'e',color:'var(--green)',yes:'Yes, grant exception',ask:'The lot is allowed and the case closes.',ev:'rr_exception'},
  escalate:{t:'Escalate',s:'Send it to the Product Manager with an expected claim %.',cls:'b',color:'#2a50c0',yes:'Yes, escalate',ask:'The lot goes to the Product Manager, who decides, and Commercial is told. You can’t decide it there yourself.',ev:'rr_escalated'},
  pm_exception:{t:'Grant exception',s:'Allow the lot. The case closes.',cls:'e',color:'var(--green)',yes:'Yes, grant exception',ask:'The lot is allowed and the case closes.',ev:'rr_decided',p:'exception'},
  pm_rejected:{t:'Reject',s:'The lot stays rejected. The case closes.',cls:'c',color:'var(--red)',yes:'Yes, reject the lot',ask:'The lot stays rejected and the case closes.',ev:'rr_decided',p:'rejected'},
  to_board:{t:'Escalate to the board',s:'Not sure? The board makes the final decision.',cls:'b',color:'#2a50c0',yes:'Yes, send to the board',ask:'The lot goes to the board, who make the final decision. You can’t decide it there yourself.',ev:'rr_sent_to_board',p:'escalate'},
  board_exception:{t:'Grant exception',s:'Ship the lot. The case closes.',cls:'e',color:'var(--green)',yes:'Yes, grant exception',ask:'The lot can ship. This decision is final.',ev:'rr_board_decided'},
  board_rejected:{t:'Rejected',s:'Do not ship. The case closes.',cls:'c',color:'var(--red)',yes:'Yes, reject the lot',ask:'The lot does not ship. This decision is final.',ev:'rr_board_decided'}};
/* the same steps for goods that were accepted on the second inspection */
var AGAIN={
  approve:{t:'Keep rejected',s:'The lot stays rejected. The case closes.',yes:'Yes, keep rejected'},
  exception:{t:'Approve new result',s:'The lot becomes Accepted. The first rejection stays closed.',yes:'Yes, approve',ask:'The lot counts as accepted and the case closes.'},
  pm_exception:{t:'Approve new result',s:'The lot becomes Accepted. The case closes.',yes:'Yes, approve',ask:'The lot counts as accepted and the case closes.'},
  pm_rejected:{t:'Keep rejected',yes:'Yes, keep rejected'},
  board_exception:{t:'Approve new result',s:'The lot becomes Accepted and can ship.',yes:'Yes, approve'},
  board_rejected:{t:'Keep rejected',yes:'Yes, keep rejected'}};
/* "12,5" and "12.5 %" are fine; anything else must be 0 to 100 with at most 2 decimals */
function claim(s){var x=String(s||'').replace('%','').replace(',','.').trim();if(!x)return null;return /^\d{1,3}(\.\d{1,2})?$/.test(x)&&+x<=100?+x:NaN;}
function Decide(props){
  var board=props.step==='board',pm=props.step==='decide',d=props.d,c=d.case;
  var s=uS({k:null,exr:null,note:'',claim:'',tried:false}),F=s[0],ask=uS(false),busy=uS(false);
  function set(p){s[1](function(q){return Object.assign({},q,p);});}
  function kd(k){return props.held&&AGAIN[k]?Object.assign({},KINDS[k],AGAIN[k]):KINDS[k];}
  var K=F.k&&kd(F.k),up=F.k==='to_board',needClaim=F.k==='escalate',finalClaim=board||(pm&&!up),needNote=F.k&&F.k!=='approve',cl=claim(F.claim);
  var e=[];
  if(!F.k)e.push('Choose one option.');
  else{if(F.k==='exception'&&!F.exr&&!props.held)e.push('Pick an exception reason.');
    if(needClaim&&cl===null)e.push('Enter the expected claim value.');
    if((needClaim||finalClaim)&&cl!==null&&isNaN(cl))e.push('The claim value must be a number from 0 to 100.');
    if(needNote&&!F.note.trim())e.push(needClaim?'Write what the Product Manager should decide.':up?'Write why the board needs to decide.':board||pm?'Write the reason for the decision.':props.held?'Write why the new result is accepted.':'Write why this lot is allowed.');}
  function send(){busy[1](true);
    var a=board?{p_case_id:props.cid,p_outcome:F.k==='board_exception'?'exception':'rejected',p_note:F.note.trim(),p_final_claim_pct:cl}:
      pm?{p_case_id:props.cid,p_action:K.p,p_note:F.note.trim(),p_final_claim_pct:up?null:cl}:
      {p_case_id:props.cid,p_action:F.k,p_note:F.note.trim()||null,p_exception_reason:F.k==='exception'?(props.held?'resorted':F.exr):null,p_claim_pct:needClaim?cl:null};
    props.save(board?'rr_board_decide':pm?'rr_decide':'rr_review',a,function(x){return x.event===K.ev;},needClaim?'Sent to the Product Manager ✓':up?'Sent to the board ✓':'Decision saved ✓').then(function(){busy[1](false);ask[1](false);});}
  var opts=board?['board_exception','board_rejected']:pm?['pm_exception','pm_rejected','to_board']:props.finalBy?['approve','escalate']:props.held?['exception','approve','escalate']:['approve','exception','escalate'];
  return h('div',{className:'vr-card',style:{border:'2px solid '+(board?'#a0b4e8':'var(--amber-border)')}},
    title(board?'Board decision':'Your decision',board?'#2a50c0':'var(--amber)'),
    h('div',{className:'vr-sub'},board?'The board’s decision is final.':pm?'Your decision closes the case. Not sure? Send it to the board.':'The first reviewer to act decides for the group.'),
    d.can.override?h('div',{className:'vr-warn'},'You have no task on this lot. If you decide, it is recorded as an Admin override.'):null,
    h('div',{className:'vr-opts',style:board?{gridTemplateColumns:'1fr 1fr'}:null},opts.map(function(k){var o=kd(k);
      return h('button',{key:k,type:'button','aria-pressed':F.k===k,className:'vr-opt '+o.cls+(F.k===k?' sel':''),onClick:function(){set({k:k,tried:false});}},h('b',null,o.t),h('span',null,o.s));})),
    props.finalBy&&!board&&!pm?h('div',{className:'vr-sub',style:{marginTop:8}},(props.finalBy==='board'?'The board':'The Product Manager')+' rejected these goods the first time, so only they can allow them.'):null,
    F.k==='exception'&&!props.held?h('div',null,h('label',{className:'vr-lbl'},'Exception reason ',h('span',{className:'vr-req'},'*')),
      h('div',{className:'vr-chips'},Object.keys(U.EXC).map(function(x){return h('button',{key:x,type:'button','aria-pressed':F.exr===x,className:'vr-chip'+(F.exr===x?' selg':''),title:U.EXC_AR[x],onClick:function(){set({exr:x});}},U.EXC[x]);}))):null,
    F.k&&(needClaim||finalClaim)?h('div',null,h('label',{className:'vr-lbl',htmlFor:'vr2-claim'},needClaim?'Expected claim value ':'Final claim value (optional'+(pm&&c.expected_claim_pct!=null?'; expected '+pct(c.expected_claim_pct):'')+')',needClaim?h('span',{className:'vr-req'},'*'):null),
      h('div',{className:'vr2-pct'},h('input',{id:'vr2-claim',className:'vr-in',inputMode:'decimal',autoComplete:'off',value:F.claim,onChange:function(ev){set({claim:ev.target.value});}}),'% of invoice value')):null,
    F.k?h('div',null,h('label',{className:'vr-lbl',htmlFor:'vr2-note'},needClaim?'Note for the Product Manager ':up?'Why does the board need to decide? ':board||pm?'Decision note ':F.k==='exception'?(props.held?'Why is the new result accepted? ':'Why is this lot allowed? '):'Note (optional)',needNote?h('span',{className:'vr-req'},'*'):null),
      h('textarea',{id:'vr2-note',className:'vr-in',rows:3,maxLength:4000,value:F.note,onChange:function(ev){set({note:ev.target.value});}})):null,
    F.tried&&e.length?h('div',{className:'vr-why',role:'alert'},e.map(function(x){return h('div',{key:x},'⚠ '+x);})):null,
    h('div',{className:'vr-acts'},h('button',{type:'button',className:'btn btn-primary vr-tap',onClick:function(){set({tried:true});if(!e.length)ask[1](true);}},needClaim?'Escalate':up?'Send to the board':board||pm?'Decide and close':'Save decision')),
    ask[0]&&K?h('div',{className:'vr-scrim'},h('div',{className:'vr-dlg',role:'dialog','aria-modal':true,'aria-label':K.t},h('h3',null,K.t),h('div',{className:'vr-sub'},K.ask+' It is saved in the history and can’t be edited.'),
      h('div',{className:'vr-sum'},U.sumRows([['Inspection',c.inspection_id,MONO],['Lot No',d.lot.lot_number,MONO],['Container',d.lot.container_number,MONO],['Client',d.lot.client],
        ['Exception reason',F.k==='exception'&&!props.held?U.EXC[F.exr]:null],[needClaim?'Expected claim':'Final claim',(needClaim||finalClaim)&&cl!==null?pct(cl):null],['Note',F.note.trim()||'—',F.note.trim()?U.NOTE_STYLE:null]])),
      h('div',{className:'vr-acts'},h('button',{type:'button',className:'btn btn-secondary vr-tap',disabled:busy[0],onClick:function(){ask[1](false);}},'Go back'),
        h('button',{type:'button',className:'btn vr-tap',disabled:busy[0],style:{background:K.color,borderColor:K.color,color:'#fff'},onClick:send},busy[0]?'Saving…':K.yes)))):null);
}

/* shared thread: the rejection, every note, every decision */
var THREAD={rr_opened:['vr-b-sr','Rejected'],note:null,rr_approved:['vr-b-conf','Rejection approved'],rr_exception:['vr-b-exc','Exception granted'],rr_escalated:['vr-b-board','Escalated'],rr_decided:null,rr_sent_to_board:['vr-b-board','Sent to the board'],rr_board_decided:null,rr_replaced:['vr-b-leg','Inspected again']};
function Thread(props){
  var L=props.events.filter(function(e){return e.event in THREAD;});
  return h(React.Fragment,null,L.map(function(e){var m=e.meta||{},b=e.event==='rr_board_decided'||e.event==='rr_decided'?BADGE[m.outcome]:e.event==='rr_opened'&&m.accepted?['vr-b-exc','Accepted on the second inspection']:THREAD[e.event],isNew=props.fresh[e.seq],extra=e.event==='rr_opened'&&props.reason?[props.reason]:m.by_inspection?['The new case is '+m.by_inspection]:m.accepted?['The first inspection, '+m.repeat_of+', was rejected']:[];
      if(e.exception_reason)extra.push('Reason: '+U.EXC[e.exception_reason]);
      if(m.expected_claim_pct!=null)extra.push('Expected claim '+pct(m.expected_claim_pct));if(m.final_claim_pct!=null)extra.push('Final claim '+pct(m.final_claim_pct));
      if(e.admin_override)extra.push('Admin override');
      return h('div',{key:e.id,className:'vr2-nt'+(e.event==='note'?' pl':b&&e.event!=='rr_opened'?' dec':'')+(isNew?' new':'')},
        h('div',{className:'vr2-nh'},h('b',null,e.actor_id===props.meId?'You':e.actor||'—'),h('span',null,[roleName(e.actor_role),STEP[e.step]].filter(Boolean).join(' · ')+(b?'':' · note')+(isNew?' · new':'')),b?h('span',{className:'vr-badge '+b[0]},b[1]):null,h('time',null,U.fmtWhen(e.created_at))),
        extra.length?h('div',{className:'vr-sub'},extra.join(' · ')):null,e.note?txt(e.note):!extra.length?h('i',{className:'vr-sub'},'No note'):null);}));
}
function wasDecided(x){return ({approved:'Rejection approved',exception:'Exception granted',pm_exception:'Exception granted',pm_rejected:'Rejected',board_exception:'Exception granted by the board',board_rejected:'Rejected by the board'}[x.outcome]||x.outcome)+(/^board/.test(x.outcome)?' ('+x.closed_by_name+')':' by '+x.closed_by_name)+', '+U.fmtWhen(x.closed_at).split(',')[0];}
function Earlier(props){
  var e=props.er,L=e&&e.list||[];
  if(!e||e.err)return h('div',{className:'vr-card'},title('Earlier rounds'),e?h('div',null,'Could not load the earlier rounds. ',h('button',{type:'button',className:'btn btn-secondary btn-sm vr-tap',onClick:props.retry},'Retry')):h('div',{className:'vr-sub'},'Loading…'));
  if(!L.length)return null;
  return h('details',{className:'vr-card vr2-er',ref:function(n){if(n&&props.box.current!==n){props.box.current=n;n.open=props.open;}}},h('summary',null,title('Earlier rounds · '+L.length)),
    L.map(function(x){var d=x.detail,fin=d&&d.events.filter(function(v){return v.exception_reason;})[0];
      return h('section',{key:x.case_id},h('div',{className:'vr2-erh'},h('b',null,'Round '+x.round),Badge('closed',x.outcome),h('span',{className:'vr-sub'},U.fmtWhen(x.opened_at).split(',')[0]+' to '+U.fmtWhen(x.closed_at).split(',')[0])),
        props.kv([['Decided by',x.closed_by_name],['When',U.fmtWhen(x.closed_at)],['Expected claim',d&&d.case.expected_claim_pct!=null?pct(d.case.expected_claim_pct):null],['Final claim',d&&d.case.final_claim_pct!=null?pct(d.case.final_claim_pct):null],['Exception reason',fin?U.EXC[fin.exception_reason]:null]]),
        d?h('div',{style:{marginTop:10}},h(Thread,{events:d.events,meId:props.meId,fresh:{},reason:d.rejection.reason_en}),
          h('div',{className:'vr-lbl'},'Photos from round '+x.round),h(Photos,{caseId:x.case_id,expected:d.rejection.files,caption:d.rejection.by+' · '+U.fmtWhen(d.rejection.at)})):
          h('div',{className:'vr-sub',style:{marginTop:8}},'You can see the result of this round, not its notes.'));}),
    h('div',{className:'vr-sub',style:{marginTop:10}},'🔒 Closed rounds are for reading only.'));
}
/* what was written and decided on the inspection(s) of these goods before this one: every round, and the one before that if there was one. Oldest first, for reading only */
function BeforeNotes(props){
  var s=uS(null),v=s[0];
  function read(id,n,seen){   /* the case, its earlier rounds, then the inspection it was itself a second one of */
    if(!id||n>8||seen[id])return Promise.resolve([]);seen[id]=1;
    return rpc('rr_case',{p_case_id:id}).then(function(r){if(r.error||!r.data)throw r.error||new Error('no case');var d=r.data;
      return Promise.all([d.case.round>1?rpc('rr_earlier_rounds',{p_case_id:id}):{data:[]},rpc('rr_repeat',{p_case_id:id})]).then(function(x){if(x[0].error)throw x[0].error;if(x[1].error&&!VR.noFn(x[1].error))throw x[1].error;
        var q=x[1].data||{},older=q.answer==='same'?q.first.case_id:q.allowed&&q.allowed.case_id;
        var mine=(x[0].data||[]).slice().reverse().map(function(e){return e.detail;}).filter(Boolean).concat([d]);
        return read(older,n+1,seen).then(function(o){return o.concat(mine);});});});
  }
  function load(live){s[1](null);read(props.caseId,0,{}).then(function(L){if(live.on)s[1]({list:L});},function(e){console.warn('[Reject v2] notes before',e);if(live.on)s[1]({err:true});});}
  var live=React.useRef({on:true}).current;
  React.useEffect(function(){live.on=true;if(props.caseId)load(live);return function(){live.on=false;};},[props.caseId]);
  if(!props.caseId)return h('div',{className:'vr-card vr2-bn'},title(props.title),h('div',{className:'vr-sub'},'You can see the result of that review, not its notes.'));
  if(!v||v.err)return h('div',{className:'vr-card vr2-bn'},title(props.title),v?h('div',null,'Could not load them. ',h('button',{type:'button',className:'btn btn-secondary btn-sm vr-tap',onClick:function(){load(live);}},'Retry')):h('div',{className:'vr-sub'},'Loading…'));
  var n=v.list.reduce(function(a,d){return a+d.events.filter(function(e){return e.event in THREAD;}).length;},0);
  return h('details',{className:'vr-card vr2-er vr2-bn',open:props.open},h('summary',null,title(props.title+' · '+n)),
    v.list.map(function(d){return h('section',{key:d.case.id},h('div',{className:'vr2-erh'},h('b',{style:MONO},d.case.inspection_id),d.case.round>1?h('span',{className:'vr-sub'},'Round '+d.case.round):null,Badge('closed',d.case.outcome)),
      h('div',{style:{marginTop:10}},h(Thread,{events:d.events,meId:props.meId,fresh:{},reason:d.rejection.reason_en})));}),
    h('div',{className:'vr-sub',style:{marginTop:10}},'🔒 For reading only.'));
}
function Notes(props){
  var d=props.d,t=uS(''),busy=uS(false),open=d.case.current_step!=='closed';
  var L=d.events.filter(function(e){return e.event in THREAD;});
  var nNew=L.filter(function(e){return props.fresh[e.seq];}).length;
  function add(){var v=t[0].trim();if(!v||busy[0])return;busy[1](true);
    props.save('rr_add_note',{p_case_id:props.cid,p_note:v},function(e){return e.event==='note'&&e.note===v;},'Note added ✓').then(function(ok){busy[1](false);if(ok)t[1]('');});}
  return h('div',{className:'vr-card'},title('Notes and decisions · '+(d.case.round>1?'round '+d.case.round+' · ':'')+L.length+(nNew?' · '+nNew+' new':'')),
    h(Thread,{events:d.events,fresh:props.fresh,meId:props.meId}),
    open&&viewingAs()?h('div',{className:'vr-sub',style:{marginTop:8}},'Notes are off while previewing.'):
    open?h('div',{style:{marginTop:8}},h('textarea',{className:'vr-in','aria-label':'Add a note',rows:2,maxLength:4000,disabled:busy[0],placeholder:'Add a note (this is not a decision)…',value:t[0],onChange:function(e){t[1](e.target.value);}}),
        d.note_to?h('div',{className:'vr2-to'},'✉ ',d.note_to.length?h(React.Fragment,null,'Will be emailed: ',h('b',null,d.note_to.join(', '))):'Nobody else to email yet.'):null,
        h('div',{className:'vr-acts',style:{marginTop:8}},h('button',{type:'button',className:'btn btn-secondary vr-tap',disabled:!t[0].trim()||busy[0],onClick:add},busy[0]?'Adding…':'Add note'))):
      h('div',{className:'vr-sub'},'🔒 The case is closed, so notes are locked.'));
}

/* everything, with emails and reminders */
var HIST={rr_opened:['red','Case opened'],rr_approved:['br','Rejection approved'],rr_exception:['green','Exception granted'],rr_escalated:['blue','Escalated'],rr_decided:['blue','Product Manager’s decision'],rr_sent_to_board:['blue','Sent to the board'],rr_board_decided:['blue','Board decision'],note:['','Note added'],rr_emailed:['','Emailed'],rr_reminder:['','Reminder'],rr_replaced:['','Closed, the goods were inspected again']};
function History(props){
  var byId={};props.events.forEach(function(e){byId[e.id]=e;});
  function names(l){return (l||[]).map(function(x){return x.name;}).filter(Boolean).join(', ');}
  return h('div',{className:'vr-card'},h('details',{className:'vr2-hist'},h('summary',null,'Full history · '+props.events.length+(props.events.length===1?' entry':' entries')),
    h('div',{className:'vr-log',style:{marginTop:10}},props.events.map(function(e){var m=e.meta||{},k=HIST[e.event]||['',e.event],sub=null;
      if(e.event==='rr_emailed'){var about=byId[m.for_event_id];
        sub=h('div',null,about?h('div',null,'About: '+(HIST[about.event]||['',about.event])[1].toLowerCase()):null,
          h('div',null,m.count?(m.delivered===false?'Not delivered to: ':m.would_send?'To (test only): ':'To: ')+names(m.recipients):'Nobody was emailed.'),
          m.would_send&&m.would_send.length?h('div',null,'For real it would go to: '+names(m.would_send)):null);}
      else if(e.event==='rr_reminder')sub='After '+m.hours+' hours'+(m.admin_alert?', Admins alerted too':'');
      else if(e.event==='rr_escalated')sub=m.to==='decide'?'To the Product Manager'+(m.told?'. Commercial told: '+m.told+(m.told===1?' person':' people'):''):'To the board';
      else if(e.event==='rr_board_decided'||e.event==='rr_decided')sub=(BADGE[m.outcome]||['',''])[1];
      return h('div',{key:e.id,className:'vr-le '+k[0]},h('b',null,k[1]),h('div',{className:'w'},(e.actor||'DalOS Vision')+' · '+U.fmtWhen(e.created_at)),sub?h('div',{className:'vr-sub'},sub):null);})),
    h('div',{className:'vr-sub'},'🔒 Nothing here can be edited.')));
}

/* ───────────────────────────── a rejected lot number used again ───────────────────────────── */
var PART={review:'',decide:' (Product Manager)',board:' (board)'};
function defect(n){return n==null?'—':Number(n).toFixed(2)+'%';}
function sameCode(a,b){return (a||[]).some(function(t){return (b||[]).indexOf(t)>=0;});}
function TwoInspections(props){
  var r=props.r,a=r.first,b=r.now,code=(b.traces||[]).join(', ')||'—';
  function row(k,x,y,up){return h('tr',null,h('th',{scope:'row'},k),h('td',null,x),h('td',{className:up?'up':null},y));}
  return h('div',{className:'vr-card'},title('The two inspections'),h('table',{className:'vr2-cmp'},
    h('thead',null,h('tr',null,h('td',null),h('th',{scope:'col'},'First inspection'),h('th',{scope:'col'},'Second inspection'))),
    h('tbody',null,row('Number',h('span',{style:MONO},a.id),h('span',{style:MONO},b.id)),row('Date',VR.dayOf(a.date),VR.dayOf(b.date)),
      row('Total defect',h('b',{style:MONO},defect(a.total)),h('b',{style:MONO},defect(b.total)),a.total!=null&&b.total!=null&&Number(b.total)<Number(a.total)),
      row('Inspector',h('span',{style:{color:'var(--red)'}},'Rejected'),r.inspector_decision==='A'?h('span',{style:{color:'var(--green)'}},'Accepted'):h('span',{style:{color:'var(--red)'}},'Rejected')),
      row('Traceability code',h('span',{style:MONO},(a.traces||[]).join(', ')||'—'),h('span',null,h('span',{style:MONO},code),' ',h('span',{className:'vr-sub'},r.same_trace?'(same)':'(different)'))))),
    h('div',{className:'vr-acts',style:{marginTop:10}},h('button',{type:'button',className:'btn btn-secondary btn-sm vr-tap',onClick:props.openInsp(a.id)},'Open the first'),h('button',{type:'button',className:'btn btn-secondary btn-sm vr-tap',onClick:props.openInsp(b.id)},'Open the second')));
}
/* rejected before the new flow: no case, so the links come from storage with the person's own access */
function OldPhotos(props){
  var urls=U.useSignedUrls(props.files.map(function(f){return f.path;})),lb=uS(null);
  if(!props.files.length)return h('div',{className:'vr-sub'},'No evidence on file.');
  var imgs=props.files.filter(function(f){return urls[f.path]&&!/pdf/.test(f.mime||'');});
  return h('div',{className:'vr-thumbs',style:{marginTop:0}},props.files.map(function(f,i){var u=urls[f.path],pdf=/pdf/.test(f.mime||''),hp=pdf?null:U.heicThumb(u,f);
      function open(){if(!u)return;if(pdf){window.open(u,'_blank','noopener');return;}lb[1](Math.max(0,imgs.indexOf(f)));}
      return h('div',{key:f.path,role:'button',tabIndex:0,'aria-label':(pdf?'Open file ':'Open photo ')+(i+1),className:'vr-th'+(u?'':' ld'),style:u&&!pdf&&!hp?{backgroundImage:'url("'+u+'")'}:null,title:f.name,onClick:open,onKeyDown:function(e){if(e.key==='Enter')open();}},pdf?'PDF':hp);}),
    lb[0]!=null?h(U.Lightbox,{items:imgs.map(function(f){return {url:urls[f.path],name:f.name,mime:f.mime,caption:props.caption};}),index:lb[0],onClose:function(){lb[1](null);}}):null);
}
/* the inspections list: which rows are the same goods inspected again, and what the inspector chose.
   Potatoes already have the tags (pivots.js), so there only decision() is used. Off until the database part is there. */
var lk={of:{},next:{},dec:{},subs:[],busy:null,again:false,off:false};
function lkLoad(){
  if(lk.off)return;if(lk.busy){lk.again=true;return;}
  var out=[];function page(i){return supabase.from('lot_repeats').select('id,inspection_id,earlier_id,held,inspector_decision').eq('answer','same').not('inspection_id','is',null).order('id').range(i,i+999).then(function(r){if(r.error)throw r.error;out=out.concat(r.data||[]);return (r.data||[]).length===1000?page(i+1000):out;});}
  lk.busy=page(0).then(function(L){var of={},next={},dec={};L.forEach(function(x){of[x.inspection_id]=x.earlier_id;next[x.earlier_id]=x.inspection_id;if(x.held&&x.inspector_decision)dec[x.inspection_id]=x.inspector_decision;});
      lk.of=of;lk.next=next;lk.dec=dec;lk.subs.slice().forEach(function(f){f();});},
    function(e){if(VR.noFn(e))lk.off=true;else console.warn('[Reject v2] second inspections in the list',e);}).then(function(){lk.busy=null;if(lk.again){lk.again=false;lkLoad();}});
}
function lkChain(id){var L=[id],x=id;while(lk.of[x]&&L.indexOf(lk.of[x])<0){x=lk.of[x];L.unshift(x);}x=id;while(lk.next[x]&&L.indexOf(lk.next[x])<0){x=lk.next[x];L.push(x);}return L;}
VR.lots={
  load:lkLoad,watch:function(f){lk.subs.push(f);return function(){lk.subs=lk.subs.filter(function(x){return x!==f;});};},
  /* accepted on the second inspection: the lot counts as rejected until it is approved, but the inspector chose Accept */
  decision:function(b){return b.decision==='R'&&lk.dec[b.id]||b.decision;},
  /* same goods next to each other, newest first */
  order:function(units){var m={},done={},out=[];units.forEach(function(u){m[u.id]=u;});units.forEach(function(u){if(!done[u.id])lkChain(u.id).slice().reverse().forEach(function(i){if(m[i]&&!done[i]){done[i]=1;out.push(m[i]);}});});return out;},
  tag:function(b){var c=lkChain(b.id),n=c.indexOf(b.id)+1,rep=lk.next[b.id];if(c.length<2)return null;
    return h('div',{className:'vr2-ltag'},h('span',{className:'badge '+(rep?'badge-neutral':'badge-pass')},(n===1?'1st':n===2?'2nd':n===3?'3rd':n+'th')+(rep?' · replaced':' inspection')),h('div',null,rep?'Replaced by '+rep:'Repeats '+lk.of[b.id]));},
  /* how: undefined = status cell, 'row' = one line, 'mute' = grey only */
  status:function(id,node,how){return !lk.next[id]?node:h('span',{className:'pt-rep'+(how==='row'?' row':'')},node,how!=='mute'?h('b',null,'Replaced'):null);},
  titleTag:function(id){return lk.next[id]?h('span',{className:'badge badge-neutral',style:{marginLeft:8,verticalAlign:'middle'}},'Replaced'):null;}
};
/* every inspection with this lot number and how they connect */
var lhOff=false,LH_ST={Accepted:['vr-b-exc','Accepted'],Rejected:['vr-b-conf','Rejected'],Pending:['vr-b-leg','Still sampling'],Escalated:['vr-b-board','With the board'],'Special Accept':['vr-b-sa','★ Special Accept'],'Special Reject':['vr-b-sr','★ Special Reject']};
function LotHistory(props){
  var s=uS(null),L=s[0],row=VR.row(props.id),sig=row?(row.status||'')+(row.review_state||''):'';
  React.useEffect(function(){if(lhOff||!props.id||props.crop==='grapes')return;var live=true;rpc('lot_history',{p_inspection_id:props.id}).then(function(r){if(r.error){if(VR.noFn(r.error))lhOff=true;else console.warn('[Reject v2] lot history',r.error);return;}if(live)s[1](r.data||null);});return function(){live=false;};},[props.id,sig]);
  if(!L||L.length<2)return null;
  var by={};L.forEach(function(x){by[x.id]=x;});var linked=L.some(function(x){return x.answer||x.replaced_by||x.review_state==='exception'||/^(Rejected|Special Reject|Escalated)$/.test(x.status);});
  var items=L.map(function(x){var st=x.review_state==='awaiting'?['vr-b-aw','Awaiting QC review']:LH_ST[x.status]||['vr-b-leg',x.status],e=x.earlier_id&&by[x.earlier_id],codes=(x.traces||[]).join(', ');
    return h('div',{key:x.id,className:'vr2-lh'+(x.id===props.id?' me':'')},h('div',{className:'t'},h('b',null,x.id),h('span',{className:'vr-badge '+st[0]},st[1]),x.review_state==='exception'?h('span',{className:'vr-badge vr-b-exc'},'✓ Exception'):null,x.id===props.id?h('span',{className:'vr-sub'},'this one'):null),
      h('div',null,[VR.dayOf(x.date),defect(x.total),x.container].filter(Boolean).join(' · ')),
      x.answer?h('div',null,x.answer==='same'?'↻ ':'',h('b',null,x.answer==='same'?'Same goods as '+x.earlier_id:'Different goods'),x.answer==='same'?(x.reason_key?', '+VR.reWhy(x.reason_key).toLowerCase():''):', same lot number',x.note?' · “'+x.note+'”':''):null,
      codes?h('div',{className:'vr-sub'},'Code ',h('span',{style:MONO},codes),e?sameCode(x.traces,e.traces)?' (same)':' (different)':''):null,
      x.replaced_by?h('div',{style:{fontWeight:600}},'Replaced by '+x.replaced_by):null);});
  return h('details',{className:'vr-card vr2-lhd',open:linked&&L.length<=5},h('summary',null,'Lot '+(row&&row.lot_number||'')+(row&&row.lot_number?' · ':'number · ')+L.length+' inspections'),items);
}

/* ───────────────────────────── listing side panel ───────────────────────────── */
var baseCard=VR.DetailCard;
VR.DetailCard=function(props){return h(CardShell,props);};
function CardShell(props){useCases();return h('div',null,baseCard(Object.assign({},props,{onOpen:goOld(props)})),h(SideBlock,props),props.batch?h(LotHistory,{key:props.batch.id,id:props.batch.id,crop:props.batch.crop}):null);}
var baseBanner=VR.DetailBanner;
VR.DetailBanner=function(props){return h(BannerShell,props);};
function BannerShell(props){useCases();return baseBanner(Object.assign({},props,{onOpen:goOld(props)}));}
/* the listing's status label follows this store too (With the Product Manager) */
var baseStatus=VR.StatusLabel;
VR.StatusLabel=function(props){return h(StatusShell,props);};
function StatusShell(props){useCases();return baseStatus(props);}
function SideBlock(props){
  useCases();var c=active()&&props.batch&&S.byInsp[props.batch.id];if(!c)return null;
  /* a lot that counts: the card above already shows its state and opens it, so add only who it waits for */
  if(c.applies)return c.step==='closed'?null:h('div',{className:'vr-card'},h('div',{style:{fontSize:13}},'Waiting for '+(c.waiting_on||[]).join(', ')),
    c.my_task?h('button',{type:'button',className:'btn btn-primary btn-sm vr-tap',style:{marginTop:8},onClick:function(){go(props,c);}},'Decide now →'):null);
  return h('div',{className:'vr2-test',style:{flexDirection:'column',alignItems:'stretch'}},
    h('div',{style:{display:'flex',gap:8,alignItems:'center',flexWrap:'wrap'}},h('b',{style:{flex:1}},'New review (test)'),Badge(c.step,c.outcome)),
    h('div',null,c.step==='closed'?'Decided by '+c.closed_by:'Waiting for '+(c.waiting_on||[]).join(', ')),
    h('button',{type:'button',className:'btn btn-secondary btn-sm vr-tap',onClick:function(){go(props,c);}},c.my_task?'Decide now →':'Open the case →'));
}

/* the form: today's page locks the decision while a lot is awaiting or confirmed; lots with the board too (the server enforces it) */
var baseLock=VR.decisionLock;
VR.decisionLock=function(batch){var l=baseLock(batch),c=batch&&counts(batch.id);
  if(c&&c.step==='board')return 'This lot is with the board. The decision is locked until they decide.';
  if(c&&c.step==='decide')return 'This lot is with the Product Manager. The decision is locked until they decide.';
  return c&&c.step==='review'&&l?'This lot is in Rejection Review. The decision is locked until a reviewer decides.':l;};

/* ───────────────────────────── Admin > System config ───────────────────────────── */
var baseAdmin=VR.AdminConfig;
VR.AdminConfig=function(props){return h(AdminShell,props);};
function AdminShell(props){useCases();return h('div',null,active()?h(Admin,props):null,baseAdmin(props));}
function Admin(props){
  var cfg=props.config||{},products=cfg.products||[],phs=(cfg.packhouses||[]).filter(function(p){return p.active!==false;});
  var tab=uS('review'),st=uS({}),users=uS([]),busy=uS(false);
  var BLANK={kind:'user',user_id:'',role:'qc_manager',products:[],packhouses:[]};
  var ed=uS(BLANK),editId=uS(null),pv=uS({p:'',h:'',data:null,err:null}),pReq=React.useRef(0);
  function load(){return rpc('rr_admin_config').then(function(r){st[1](r.error?function(p){return {data:p.data,err:plain(r.error),denied:r.error.code==='42501'};}:{data:r.data});});}
  React.useEffect(function(){load();supabase.from('users').select('id,full_name,role').eq('active',true).order('full_name').then(function(r){users[1](r.data||[]);});},[]);
  function look(p,ph){var n=++pReq.current;pv[1]({p:p,h:ph,data:null,err:null});if(!p||!ph)return;
    rpc('rr_preview',{p_product_id:p,p_packhouse_id:ph}).then(function(r){if(n===pReq.current)pv[1]({p:p,h:ph,data:r.error?null:r.data,err:r.error?plain(r.error):null});});}
  if(st[0].denied||(!st[0].data&&!st[0].err))return null;   /* nothing until the DB has said yes: no flash for non-admins */
  var D=st[0].data,step=tab[0];
  /* a product can be on a row while it is not an active product (Other crops): keep its name and let it be picked */
  var pickable=products.concat(D&&D.rows.some(function(r){return (r.product_ids||[]).indexOf('other_crops')>=0;})&&!products.some(function(p){return p.id==='other_crops';})?[{id:'other_crops',name:'Other crops'}]:[]);
  function done(){editId[1](null);ed[1](BLANK);}
  function call(name,args,msg){if(busy[0])return;busy[1](true);
    rpc(name,args).then(function(r){busy[1](false);
      if(r.error){VR.toast(r.error.code==='23505'?'This is already on the list.':plain(r.error),true);if(r.error.code==='P0002'){done();load();}return;}
      VR.toast(msg);done();load();if(pv[0].p&&pv[0].h)look(pv[0].p,pv[0].h);});}
  function args(id,s,x,active){return {p_id:id,p_step:s,p_kind:x.kind,p_user_id:x.kind==='user'?x.user_id:null,p_role:x.kind==='role'?x.role:null,p_product_ids:x.products.length?x.products:null,p_packhouse_ids:x.packhouses.length?x.packhouses:null,p_active:active};}
  function form(r){return {kind:r.kind,user_id:r.user_id||'',role:r.role||'qc_manager',products:(r.product_ids||[]).slice(),packhouses:(r.packhouse_ids||[]).slice()};}
  function save(){var x=ed[0],row=editId[0]&&D.rows.find(function(r){return r.id===editId[0];});if(x.kind==='user'&&!x.user_id){VR.toast('Pick a user',true);return;}
    call('rr_config_save',args(editId[0],step,x,row?row.active:true),editId[0]?'Row updated':'Added to the list');}
  function who(r){return r.kind==='role'?roleName(r.role):r.name||'—';}
  var sel={width:'auto',maxWidth:240,padding:'6px 8px',fontSize:13};
  function set(p){ed[1](function(q){return Object.assign({},q,p);});}
  /* names as in the mockup: no "Packhouse" ending, products in one sentence */
  function phName(n){var x=String(n||'').replace(/ Packhouse$/,'');return x==='Test'?n:x;}
  function phNames(ids){return ids&&ids.length?ids.map(function(id){var x=(cfg.packhouses||[]).find(function(y){return y.id===id;});return phName(x?x.name:id);}).join(', '):'All packhouses';}
  function prodNames(ids){return ids&&ids.length?ids.map(function(id,i){var x=pickable.find(function(y){return y.id===id;}),n=x?x.name:id;return i?n.toLowerCase():n;}).join(', '):'All products';}
  function join(a){return a.length<2?a.join(''):a.slice(0,-1).join(', ')+' or '+a[a.length-1];}
  /* one line. While every row is switched off, say so, and check the list as if it were on */
  function coverage(rows){
    var usable=rows.filter(function(r){return r.kind==='role'||r.user_active!==false;}),on=usable.filter(function(r){return r.active;}),asIf=!on.length&&usable.length,L=asIf?usable:on;
    function hits(r,ph,p){return (!r.packhouse_ids||r.packhouse_ids.indexOf(ph)>=0)&&(p==null||!r.product_ids||r.product_ids.indexOf(p)>=0);}
    var by={},order=[];D.gaps.filter(function(g){return g.step===step&&!(asIf&&L.some(function(r){return hits(r,g.packhouse_id,g.product_id);}));}).forEach(function(g){
      if(!by[g.packhouse_id]){by[g.packhouse_id]={n:phName(g.packhouse),p:[],part:L.some(function(r){return hits(r,g.packhouse_id);})};order.push(g.packhouse_id);}by[g.packhouse_id].p.push(g.product);});
    var nt=step==='notify',name={review:'Step 2',decide:'Product Manager',notify:'Commercial',board:'The board'}[step],who={review:'reviewer',decide:'Product Manager',notify:'person',board:'board member'}[step];
    var gap=!L.length?null:order.length?h('span',null,'Coverage: '+name+' has no one for ',h('b',null,join(order.map(function(k){var x=by[k];return x.n+(x.part?' ('+x.p.join(', ')+')':'');}))),nt?'. Nobody from Commercial is told about those lots.':'. Those lots will go to Admins.'):null;
    return h('div',null,
      !L.length?h('div',{className:'vr-warn',style:{margin:'0 0 10px'}},nt?'Nobody is on this list, so nobody from Commercial is told when a lot is escalated.':step==='decide'?'Coverage: nobody is on this list. Every escalated lot goes to Admins.':'Coverage: nobody is on this list. Every new case goes to Admins.'):null,
      asIf?h('div',{className:'vr-warn',style:{margin:'0 0 10px'}},h('b',null,L.length===1?'The '+who+' below is switched off.':'All '+L.length+' '+(nt?'people':who+'s')+' below are switched off.'),' Until you turn '+(L.length===1?'the row':'them')+' on, '+(nt?'nobody from Commercial is told.':'every '+(step==='review'?'new case':'lot at this step')+' goes to Admins.')):null,
      gap?h('div',{className:'vr-warn',style:{margin:'0 0 10px'}},gap):L.length&&!asIf?h('div',{className:'vr-info',style:{margin:'0 0 10px'}},'✓ Coverage: every active packhouse and product has someone.'):null);}
  function list(){var rows=D.rows.filter(function(r){return r.step===step;});
    return h('div',null,step==='decide'||step==='notify'?h('div',{className:'vr-info',style:{margin:'0 0 10px'}},step==='decide'?'They get the lots that reviewers escalate. They grant an exception, reject, or send the lot to the board.':'They are emailed when a lot is escalated. They can open it and add notes, but can’t decide.'):null,
      coverage(rows),h('div',{className:'vr-card'},
      h('div',{className:'vr2-cfg h'},['Assignee','Kind','Products','Packhouses',''].map(function(t,i){return h('div',{key:i},t);})),
      rows.length?rows.map(function(r){var gone=r.kind==='user'&&r.user_active===false;
        return h('div',{key:r.id,className:'vr2-cfg'+(r.active?'':' off')+(editId[0]===r.id?' editing':'')},
          h('div',null,h('span',{className:'nm'},who(r)),!r.active?h('div',{className:'vr-sub'},'Switched off'):gone?h('div',{className:'vr-sub',style:{color:'var(--red)'}},'This account is not active'):null),
          h('div',null,h('span',{className:'vr-badge '+(r.kind==='role'?'vr-b-board':'vr-b-leg')},r.kind==='role'?'Role':'User')),
          h('div',null,prodNames(r.product_ids)),h('div',null,phNames(r.packhouse_ids)),
          h('div',{className:'vr-cfg-acts'},
            h('button',{type:'button',className:'btn btn-secondary btn-sm vr-tap',disabled:busy[0],onClick:function(){call('rr_config_save',args(r.id,r.step,form(r),!r.active),r.active?'Switched off':'Switched on');}},r.active?'Turn off':'Turn on'),
            h('button',{type:'button',className:'btn btn-secondary btn-sm vr-tap','aria-label':'Edit '+who(r),title:'Edit',disabled:busy[0]||editId[0]===r.id,onClick:function(){editId[1](r.id);ed[1](form(r));}},'✎'),
            h('button',{type:'button',className:'btn btn-secondary btn-sm vr-tap','aria-label':'Remove '+who(r),title:'Remove',disabled:busy[0],onClick:function(){if(window.confirm('Remove '+who(r)+' from this list?'))call('rr_config_delete',{p_id:r.id},'Removed');}},'✕')));}):
        h('div',{className:'vr-sub',style:{padding:'10px 0'}},'Nobody on this list yet.')),
      h('div',{className:'vr-edit-bar'+(editId[0]?' on':'')},editId[0]?h('div',{className:'vr-edit-lbl'},'Editing the highlighted row'):null,
        h('select',{className:'vr-in',style:sel,'aria-label':'User or role',value:ed[0].kind,onChange:function(e){set({kind:e.target.value});}},h('option',{value:'user'},'User'),h('option',{value:'role'},'Role')),
        ed[0].kind==='user'?h('select',{className:'vr-in',style:sel,'aria-label':'User',value:ed[0].user_id,onChange:function(e){set({user_id:e.target.value});}},h('option',{value:''},'Pick a user…'),users[0].map(function(u){return h('option',{key:u.id,value:u.id},u.full_name+' ('+roleName(u.role)+')');})):
          h('select',{className:'vr-in',style:sel,'aria-label':'Role',value:ed[0].role,onChange:function(e){set({role:e.target.value});}},U.ROLE_OPTS.map(function(o){return h('option',{key:o[0],value:o[0]},o[1]);})),
        h(U.MultiPick,{items:pickable,value:ed[0].products,allLabel:'All products',onChange:function(v){set({products:v});}}),
        h(U.MultiPick,{items:phs,value:ed[0].packhouses,allLabel:'All packhouses',onChange:function(v){set({packhouses:v});}}),
        h('button',{type:'button',className:'btn btn-sm btn-primary vr-tap',disabled:busy[0],onClick:save},editId[0]?'Save changes':'+ Add'),
        editId[0]?h('button',{type:'button',className:'btn btn-secondary btn-sm vr-tap',onClick:done},'Cancel'):null),
      h('div',{className:'vr-sub',style:{marginTop:10}},'Changes apply to new cases. Cases already open keep the people they have.'));}
  function preview(){var P=pv[0];
    return h('div',null,h('div',{className:'vr-sub',style:{marginBottom:8}},'Pick a product and a packhouse to see who would decide and who would be told.'),
      h('div',{className:'vr-edit-bar',style:{marginTop:0}},
        h('select',{className:'vr-in',style:sel,'aria-label':'Product',value:P.p,onChange:function(e){look(e.target.value,P.h);}},h('option',{value:''},'Product…'),products.map(function(x){return h('option',{key:x.id,value:x.id},x.name);})),
        h('select',{className:'vr-in',style:sel,'aria-label':'Packhouse',value:P.h,onChange:function(e){look(P.p,e.target.value);}},h('option',{value:''},'Packhouse…'),phs.map(function(x){return h('option',{key:x.id,value:x.id},x.name);}))),
      P.err?h('div',{className:'vr-fail',style:{marginTop:10,boxSizing:'border-box'}},P.err):P.data?[['review','Step 2 · Reviewers'],['decide','Product Manager'],['notify','Commercial (told, can’t decide)'],['board','Board']].map(function(s){var L=P.data[s[0]]||[],fb=L.some(function(x){return x.via==='admin_fallback';});
        return h('div',{key:s[0]},h('div',{className:'vr-lbl'},s[1]),fb?h('div',{className:'vr-sub',style:{color:'var(--amber)',marginBottom:6}},'Nobody is named, so it goes to the Admins.'):!L.length?h('div',{className:'vr-sub'},'Nobody is told.'):null,
          L.map(function(x){return h('div',{key:x.user_id,className:'vr2-task'},h('b',null,x.name),h('span',{className:'vr-sub'},x.via==='user'?'named':x.via==='role'?'by role':'Admin'));}));}):P.p&&P.h?h('div',{className:'vr-sub',style:{marginTop:10}},'Loading…'):null);}
  return h('div',{className:'vr2-adm'},h('h3',null,'Rejection workflow',S.mode==='live'?null:h('span',{className:'vr-badge vr-b-board'},'New review · '+S.mode)),
    h('div',{className:'vr-tabs',style:{marginTop:6}},[['review','Step 2 · Reviewers'],['decide','Product Manager'],['notify','Commercial'],['board','Board'],['preview','Preview']].map(function(t){function pick(){done();tab[1](t[0]);}
      return h('div',{key:t[0],role:'button',tabIndex:0,className:'vr-tab'+(step===t[0]?' on':''),onClick:pick,onKeyDown:function(e){if(e.key==='Enter')pick();}},t[1]);})),
    st[0].err?h('div',{className:'vr-fail',style:{marginBottom:8,boxSizing:'border-box'}},'Could not load the lists. '+st[0].err,h('span',{style:{flex:1}}),h('button',{type:'button',className:'btn btn-secondary btn-sm',onClick:load},'Retry')):null,
    step==='preview'?h('div',{className:'vr-card',style:{padding:'14px 16px'}},preview()):D?list():st[0].err?null:h('div',{className:'vr-sub'},'Loading…'));
}
})();
