/* DalOS Vision — "Shipments Doc" role + shipment change history (2026-12-29, Tarek).
 * ----------------------------------------------------------------------------
 * 1. History / Recent changes (everyone who can view shipments): get_shipment_v2_changes.
 * 2. Editing for the Shipments Doc role: ticked fields only, in the shipment popup and in the full form.
 *    The server decides (update_shipment_v2_fields / update_shipment_v2_container_no); this file only shows what it allows.
 * 3. Admin > Users: departments per person, fields per role. The field list is read from the form itself
 *    (ShipV2.docFields), so a field added to the form shows here by itself, unticked, marked New.
 * Loaded before vision.js. Without this file the role is plain view-only and nothing else changes.
 */
(function(){
'use strict';
var ROLE='shipments_doc',DEPTS=['orchards','field_crops'],DN={orchards:'Orchards',field_crops:'Field crops'};
/* suggested first set-up (Tarek 2026-12-28); used only until the first save */
var START={orchards:['h:container_number','h:invoice_no','l:lot'],field_crops:['h:container_number','h:invoice_no','h:permit_no','l:lot','l:quarantine_code']};
/* same list as the server (_sv2_limited_locked) */
var NEVER={};('h:product_id h:loading_date h:season_id h:row_version h:form_v h:pt_add h:transport_mode h:crop h:container_count h:departure_date h:planned_loading_date_original h:dest_port '+
  'l:id l:standard_weight l:pascol_weight l:pascol_pct l:packing_weight l:pascol_net l:weight_variance l:jde_code l:jde_missing l:net_weight_computed l:carton_gross_weight_raw l:packing_factor').split(' ').forEach(function(k){NEVER[k]=1;});
function never(dept,k){return !!NEVER[k]||(dept==='field_crops'&&k==='h:vessel');}
function deptOf(p){return p==='potatoes'||p==='other_crops'||String(p).indexOf('oc:')===0?'field_crops':['citrus','grapes','mango','pomegranate'].indexOf(p)>=0?'orchards':null;}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function s2(v){return v==null?'':typeof v==='string'?v.trim():typeof v==='object'?JSON.stringify(v):String(v);}
function plural(n,w){return n+' '+w+(n===1?'':'s');}

/* ------------------------------------------------------------------ styles */
var CSS=[
/* history */
'.hxo{position:fixed;inset:0;z-index:9500;background:rgba(20,30,24,.5);display:flex;align-items:center;justify-content:center;padding:24px}',
'.hxp{background:var(--card,#fff);color:var(--text);border-radius:16px;width:min(980px,100%);max-height:100%;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 24px 70px rgba(0,0,0,.35);font:14px var(--font-body,sans-serif);outline:0}',
'.hxh{display:flex;align-items:center;gap:12px;padding:16px 20px;border-bottom:1px solid var(--border)}.hxh>div{min-width:0}.hxh h2{font-family:var(--font-display);font-size:20px;font-weight:400;margin:0;overflow-wrap:anywhere}.hxh small{display:block;font-size:12.5px;color:var(--text2)}',
'.hxh button{margin-left:auto;flex:none;width:44px;height:44px;border:0;background:none;font-size:18px;color:var(--text2);cursor:pointer}',
'.hxc{display:flex;gap:6px;flex-wrap:wrap;padding:12px 20px}.hxc button{min-height:36px;padding:0 14px;border-radius:18px;border:1px solid var(--border2);background:none;font:inherit;font-size:13px;color:var(--text2);cursor:pointer}.hxc button[aria-pressed=true]{background:var(--accent);border-color:var(--accent);color:#fff}',
'.hxb{overflow-y:auto;padding:0 20px 20px}.hxd{font-size:12px;font-weight:600;color:var(--text2);padding:12px 0 4px}',
'.hxr{display:grid;grid-template-columns:52px 130px 140px 170px minmax(0,1fr);gap:4px 12px;align-items:center;padding:10px 0;border-top:1px solid var(--border);font-size:13.5px}.hxp.one .hxr{grid-template-columns:52px 130px 190px minmax(0,1fr)}',
'.hxr .m{font-family:var(--font-mono);font-size:12.5px;color:var(--text2)}.hxr small{display:block;font-size:12px;color:var(--text2)}',
'.hxv{display:flex;gap:8px;align-items:center;flex-wrap:wrap;overflow-wrap:anywhere;min-width:0}.hxv s{color:var(--text2);text-decoration-color:var(--red,#a33)}.hxv i{color:var(--text3);font-style:normal}.hxv b{font-weight:600;background:var(--green-bg);color:var(--green);border-radius:6px;padding:2px 8px}',
'.hxe{padding:28px 0;text-align:center;color:var(--text2)}.hxe button{margin-top:10px}',
'.hxl{border:0;background:none;padding:0;min-height:32px;font:inherit;font-family:var(--font-mono);font-size:12.5px;color:var(--accent);text-decoration:underline;text-align:left;cursor:pointer;overflow-wrap:anywhere}',
'@media(max-width:700px){.hxo{padding:0}.hxp{height:100%;border-radius:0}.hxh{padding:10px 8px 10px 16px}.hxc,.hxb{padding-left:16px;padding-right:16px}.hxr,.hxp.one .hxr{grid-template-columns:52px minmax(0,1fr)}.hxr>:nth-child(n+3){grid-column:2}.hxl{min-height:40px}}',
/* clock tag on the list rows */
'.edt{position:relative;display:inline-flex;align-items:center;gap:3px;margin-inline-start:6px;padding:1px 6px;min-height:20px;border:1px solid var(--amber,#a06a00);border-radius:20px;background:var(--amber-bg,#fdf3dc);color:var(--text);font:600 12px var(--font-body,sans-serif);cursor:pointer;white-space:nowrap;vertical-align:middle}.edt:hover{background:var(--card,#fff)}.edt:focus-visible{outline:2px solid var(--accent);outline-offset:2px}.edt:after{content:"";position:absolute;inset:-10px -8px}.sv2-card .t .edt{margin-inline-end:auto}',
/* popup: fields the role can edit */
'.qe{border:1.5px solid var(--accent);border-radius:12px;background:var(--green-bg);padding:12px 14px 14px;display:grid;gap:12px;min-width:0}.qe h3{margin:0;font:600 14px var(--font-body);color:var(--text)}.qe h3 small{font-weight:400;font-size:12.5px;color:var(--text2);margin-left:6px}.qe p{margin:0;font-size:12.5px;color:var(--text2)}',
'.qg{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,190px),1fr));gap:10px 14px}.qf{display:block;font-size:12.5px;font-weight:500;color:var(--text);min-width:0}.qf bdi{font-weight:400;color:var(--text2);margin-inline-start:6px}',
'.qf input,.qf textarea,.qc input{box-sizing:border-box;min-height:40px;padding:8px 10px;border:1px solid var(--border2);border-radius:8px;background:#fff;color:var(--text);font:500 14px var(--font-mono)}.qf input:not(.sv2-dmyc),.qf textarea{display:block;width:100%;margin-top:4px}.qf textarea{font-family:var(--font-body);min-height:76px;resize:vertical}',
'.qf input:focus,.qf textarea:focus,.qc input:focus{outline:2px solid var(--accent);outline-offset:1px}.qf .ch{border-color:var(--accent);box-shadow:inset 3px 0 0 var(--accent)}.qf .bad{border-color:var(--red,#a33);box-shadow:none}.qf em{font-style:normal;font-weight:400;display:block;font-size:12px;color:var(--text2);margin-top:3px;overflow-wrap:anywhere}.qf em.er,.qe .er{color:var(--red,#a33)}',
'.ql{background:rgba(255,255,255,.65);border-radius:10px;padding:10px 12px;display:grid;grid-template-columns:minmax(130px,200px) minmax(0,1fr);gap:8px 14px;align-items:center}.ql+.ql{margin-top:8px}.ql .n{font-size:13.5px;font-weight:600;color:var(--text);min-width:0;overflow-wrap:anywhere}.ql .n small{display:block;font-weight:400;font-size:12px;color:var(--text2)}',
'.qc{font-size:13px;color:var(--text);display:flex;align-items:center;gap:8px;flex-wrap:wrap}.qc b{font:500 14px var(--font-mono)}.qc button:not(.sv2-btn){border:0;background:none;min-height:32px;padding:0 4px;color:var(--accent);font:600 13px var(--font-body);text-decoration:underline;cursor:pointer}.qc input{width:190px}.qc .w{flex-basis:100%;font-size:12.5px;color:var(--text2)}',
'.qb{display:flex;align-items:center;gap:10px;padding:12px 18px;border-top:1px solid var(--border);background:var(--card,#fff);box-shadow:0 -6px 18px rgba(0,0,0,.08)}.qb span{flex:1;font-size:13.5px;color:var(--text);min-width:0;white-space:pre-line}.qb.ask{background:var(--amber-bg)}.qb.err{background:var(--red-bg)}.qb .sv2-btn{min-height:44px}',
'@media(max-width:700px){.ql{grid-template-columns:minmax(0,1fr)}.qb{flex-wrap:wrap;padding:10px 14px}.qb span{flex:1 0 100%}.qb .sv2-btn{flex:1}.qe{padding:12px}.qf input,.qf textarea,.qc input{font-size:16px}.qc input{flex:1 1 100%}.qc button,.qc button:not(.sv2-btn),.sv2-doc [data-act="renameVoy"]{min-height:44px}}',
/* full form for the role */
'.sv2-doc [data-act="openCreate"],.sv2-doc [data-act="saveNew"],.sv2-doc [data-act="delShip"],.sv2-doc [data-act="addLine"],.sv2-doc [data-act="dupLast"],.sv2-doc [data-act="rmLine"],.sv2-doc [data-act="ocConfig"]{display:none!important}',
'.sv2-doc .lk .sv2-in{background:rgba(120,118,104,.09)!important;color:var(--text2)!important;-webkit-text-fill-color:var(--text2);border-color:var(--border)!important;opacity:1!important;cursor:not-allowed}.sv2-doc .lk .sv2-seg{opacity:.65}',
'.sv2-doc .lk>label:after{content:"🔒";font-size:9px;margin-left:5px;opacity:.55;filter:grayscale(1)}.sv2-doc .lk.l2>label:after{content:none}.sv2-doc .lk.l2>label .sv2-lab2>span:first-child:after{content:"🔒";font-size:9px;margin-left:5px;opacity:.55;filter:grayscale(1)}',
'.sv2-doc .ok .sv2-in:not(:disabled),.sv2-doc .okl{border-color:var(--accent2)!important;box-shadow:0 0 0 2px rgba(74,140,98,.16);background:#fff!important}.sv2-doc .ok>label{color:var(--accent)!important;font-weight:600}',
'.sv2-doc #sv2-lbody input:disabled,.sv2-doc #sv2-lbody select:disabled,.sv2-doc #sv2-lcards input:disabled,.sv2-doc #sv2-lcards select:disabled{background:rgba(120,118,104,.07)!important;color:var(--text2)!important;-webkit-text-fill-color:var(--text2);opacity:1!important;cursor:not-allowed}',
'.sv2-doc .ok .sv2-in:disabled,.sv2-doc .ok input:disabled{background:rgba(120,118,104,.09)!important;color:var(--text3,#8a887c)!important;-webkit-text-fill-color:var(--text3,#8a887c);opacity:1;cursor:not-allowed}',
'.sv2-doc .sv2c-w select,.sv2-doc .sv2c-w select:disabled{color:transparent!important;-webkit-text-fill-color:transparent!important}',
'.docnote{display:flex;gap:4px 10px;align-items:center;flex-wrap:wrap;background:var(--green-bg);border:1px solid var(--green-border);color:#174f2b;border-radius:10px;padding:9px 13px;font-size:13px;margin-bottom:12px}',
/* admin */
'.limbar{display:flex;gap:12px;align-items:center;flex-wrap:wrap;padding:10px 14px;border-bottom:1px solid var(--border);background:rgba(43,92,63,.06)}',
'.limov{position:fixed;inset:0;z-index:9000;background:rgba(20,30,24,.5);display:flex;align-items:center;justify-content:center;padding:24px}.limpop{background:#fbfaf6;color:var(--text);border-radius:16px;width:min(1040px,100%);max-height:100%;display:flex;flex-direction:column;overflow:hidden;outline:0;box-shadow:0 24px 70px rgba(0,0,0,.35)}',
'.limph{display:flex;gap:12px;align-items:center;padding:16px 20px;border-bottom:1px solid var(--border)}.limcl{width:44px;height:44px;border:0;background:none;font-size:26px;color:var(--text2);cursor:pointer}.limpb{overflow-y:auto;padding:16px 20px;flex:1;min-height:0}',
'.limxc{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,380px),1fr));gap:12px}.limxd{background:var(--card);border:1px solid var(--border);border-radius:12px;padding:12px 14px;min-width:0}',
'.limxg{border-top:1px solid var(--bg2);padding:8px 0 6px}.limxg.ln{background:rgba(120,118,104,.07);border:0;border-radius:8px;padding:8px 10px;margin-top:4px}.limxt{display:flex;gap:7px;align-items:center;flex-wrap:wrap;font-size:12.5px}',
'.lt{font-size:10px;font-weight:600;letter-spacing:.05em;text-transform:uppercase;border-radius:5px;padding:1px 7px}.lt.h{background:var(--green-bg);color:var(--green)}.lt.b{background:var(--amber-bg);color:#8a5a12}.lt.l{background:var(--bg2);color:var(--text2)}.lt.new{background:#fde9c8;color:#7a4a00;margin-left:6px}',
'.limxf{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:0 10px}.limxf label{display:flex;gap:8px;align-items:center;min-height:32px;font-size:13px;cursor:pointer}.limxf input{width:16px;height:16px;flex:none;accent-color:var(--accent)}.limxf small{display:block;font-size:10.5px;color:var(--text3);line-height:1.15}',
'.limxt .lc{margin-left:auto;font-size:12px;color:var(--text3);white-space:pre}.limxt.tap{width:100%;min-height:44px;background:none;border:0;padding:0;font:inherit;font-size:14px;color:inherit;text-align:left;cursor:pointer}.limnote{display:block;font-size:12px;color:var(--text3)}',
'.limpf{display:flex;gap:10px;align-items:center;padding:12px 20px;border-top:1px solid var(--border);background:#fbfaf6}.limpf span{flex:1;font-size:13px;color:var(--text2)}.limpf.ask{background:var(--amber-bg)}.limpf .btn{min-height:44px;justify-content:center;text-align:center}',
'@media(max-width:767px){.limov{padding:0}.limpop{height:100%;border-radius:0}.limph{padding:10px 8px 10px 16px}.limpb{padding:14px 16px}.limxf label{min-height:40px}.limpf{flex-wrap:wrap}.limpf span{flex:1 0 100%}.limpf .btn{flex:1}}'
].join('\n');
function css(){if(document.getElementById('sv2doc-css'))return;var s=document.createElement('style');s.id='sv2doc-css';s.textContent=CSS;document.head.appendChild(s);}

/* ------------------------------------------------------------------ history */
var CLOCK='<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/></svg>';
function cairo(iso){var d=new Date(iso);if(isNaN(d))return {d:'',t:''};var p={};
  new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Cairo',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}).formatToParts(d).forEach(function(x){p[x.type]=x.value;});
  return {d:p.day+'/'+p.month+'/'+p.year,t:p.hour+':'+p.minute};}
function dm(v){var m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v==null?'':v));return m?m[3]+'/'+m[2]+'/'+m[1]:String(v==null?'':v);}
function tagHTML(t){   /* t: one row of get_shipment_v2_change_tags */
  if(!t)return '';css();var w=cairo(t.at),tip='Changed: '+(t.fields||[]).join(', ')+' · last by '+t.by+', '+w.d+' '+w.t+'. Click for the history.';
  return '<button type="button" class="edt" data-act="hist" data-ref="'+esc(t.container)+'" data-loaded="'+esc(t.loaded)+'" title="'+esc(tip)+'" aria-label="'+esc(t.container+'. '+tip)+'">'+CLOCK+esc(t.n)+'</button>';}
var HX=null;
function closeHist(){if(!HX)return;var h=HX;HX=null;document.removeEventListener('keydown',h.key,true);h.el.remove();if(h.from&&h.from.focus&&document.contains(h.from))h.from.focus();}
/* o: {sb, product, productName, crop, ref, loaded}; without ref = recent changes of the product (7 days) */
function openHist(o){
  css();closeHist();
  var pt=deptOf(o.product)==='field_crops',one=!!o.ref,all=null,f='',more=false,seq=0;
  var CH=[['l:lot',pt?'<bdi>Lot #</bdi> · <bdi lang="ar">رقم اللوط</bdi>':'Lot #']].concat(o.product==='potatoes'?[['l:quarantine_code','<bdi>Quarantine code</bdi> · <bdi lang="ar">الحجر الزراعي</bdi>']]:[],[['h:invoice_no','Invoice No.']],pt?[['h:permit_no','Permit No.']]:[],[['h:container_number','Container No.']]).filter(function(c){return !(o.product==='grapes'&&c[0]==='l:lot');});
  var bg=document.createElement('div');bg.className='hxo';
  bg.innerHTML='<div class="hxp'+(one?' one':'')+'" role="dialog" aria-modal="true" aria-label="Shipment changes" tabindex="-1"></div>';
  var box=bg.firstChild;
  function paint(err){
    var n=function(k){return all.filter(function(r){return !k||r.key===k;}).length;};
    var h='<div class="hxh"><div><h2>'+(one?'History · <bdi>'+esc(o.ref)+'</bdi>':'Recent changes')+'</h2><small>'+(one?'Loaded '+esc(dm(o.loaded))+' · every change to this shipment':esc(o.productName||'')+' shipments, last 7 days')+', newest first</small></div><button type="button" data-hx="close" aria-label="Close">✕</button></div>';
    if(err)h+='<div class="hxb"><div class="hxe" role="alert">'+esc(err)+'<br><button type="button" class="sv2-btn sec sm" data-hx="again">Retry</button></div></div>';
    else if(!all)h+='<div class="hxb"><div class="hxe" role="status">Loading…</div></div>';
    else{var rs=all.filter(function(r){return !f||r.key===f;}),day='';
      h+='<div class="hxc" role="group" aria-label="Show">'+[['','All fields']].concat(CH).map(function(c){return '<button type="button" data-hf="'+c[0]+'" aria-pressed="'+(f===c[0])+'">'+c[1]+' <bdi>('+n(c[0])+')</bdi></button>';}).join('')+'</div><div class="hxb">'+
      (rs.length?rs.map(function(r){var w=cairo(r.at),x=w.d!==day?'<div class="hxd">'+(day=w.d)+'</div>':'',ln=(r.lines||[]).filter(Boolean),ev=/^_/.test(r.key);
        return x+'<div class="hxr"><span class="m">'+w.t+'</span><span>'+esc(r.by)+'</span>'+(one?'':'<button type="button" class="hxl" data-hr="'+esc(r.container)+'" data-hl="'+esc(r.loaded)+'">'+esc(r.container)+'</button>')+
          '<span>'+esc(r.field)+(ln.length?'<small dir="auto">'+(ln.length>1?'Lines: ':'Line: ')+esc(ln.join(', '))+'</small>':'')+'</span>'+
          (ev?'<span></span>':'<span class="hxv">'+(s2(r.old)?'<s dir="auto">'+esc(dm(r.old))+'</s>':'<i>empty</i>')+'<i>→</i>'+(s2(r['new'])?'<b dir="auto">'+esc(dm(r['new']))+'</b>':'<i>empty</i>')+'</span>')+'</div>';}).join('')+(more?'<div class="hxe">Only the newest changes are shown.</div>':'')
        :'<div class="hxe">'+(f?'No changes to this field'+(one?' yet.':' in the last 7 days.'):one?'No changes since it was entered.':'No changes in the last 7 days.')+'</div>')+'</div>';}
    var had=box.contains(document.activeElement)&&document.activeElement.getAttribute('data-hf');box.innerHTML=h;
    if(had!=null&&had!==false){var b=[].filter.call(box.querySelectorAll('[data-hf]'),function(x){return x.getAttribute('data-hf')===had;})[0];if(b)b.focus();}else box.focus();}
  function load(){var my=++seq;all=null;paint();
    Promise.resolve(o.sb.rpc('get_shipment_v2_changes',{p_product:o.product,p_container:o.ref||null,p_loaded:o.loaded||null,p_crop:o.crop||null,p_days:7})).then(function(r){
      if(!HX||HX.el!==bg||my!==seq)return;if(r.error){paint('The changes did not load. '+(r.error.code==='42501'?r.error.message:'Check the connection and try again.'));return;}
      all=(r.data&&r.data.changes)||[];more=!!(r.data&&r.data.more);paint();},function(){if(HX&&HX.el===bg&&my===seq)paint('The changes did not load. Check the connection and try again.');});}
  bg.addEventListener('click',function(e){e.stopPropagation();if(e.target===bg){closeHist();return;}var b=e.target.closest('button');if(!b)return;
    if(b.hasAttribute('data-hf')){f=b.getAttribute('data-hf');paint();}
    else if(b.hasAttribute('data-hr'))openHist(Object.assign({},o,{ref:b.getAttribute('data-hr'),loaded:b.getAttribute('data-hl')}));
    else if(b.getAttribute('data-hx')==='again')load();else if(b.getAttribute('data-hx')==='close')closeHist();});
  function key(e){if(e.key==='Escape'){e.stopPropagation();e.preventDefault();closeHist();}
    else if(e.key==='Tab'){var q=[].slice.call(box.querySelectorAll('button')),i=q.indexOf(document.activeElement);if(!q.length)return;e.preventDefault();e.stopPropagation();q[(i+(e.shiftKey?-1:1)+q.length)%q.length].focus();}
    else if(/^Arrow/.test(e.key))e.stopPropagation();}
  HX={el:bg,key:key,from:document.activeElement};document.addEventListener('keydown',key,true);document.body.appendChild(bg);load();
}

/* ------------------------------------------------------------------ editing for the role.
   x = what shipments_v2.js hands over (see docCtx there). keys = the ticked fields, 'h:…' / 'l:…'. */
function attach(x){
  css();
  var F=x.describe(),HK={},FH={},FL={},SNAP=null,TOUCH={},QE=null,busy=false;
  F.h.forEach(function(f){HK[f.id]=f.key;FH[f.key]=f;});F.l.forEach(function(f){FL[f.key]=f;});
  function ok(k){return x.keys.indexOf(k)>=0;}
  function lk(k){return k==='packing_factor'?'packing_net_weight':k;}
  var KH=x.keys.filter(function(k){return FH[k];}),KL=x.keys.filter(function(k){return FL[k];});
  function names(){var h=KH.map(function(k){return FH[k].label;}),l=KL.map(function(k){return FL[k].label;});
    return h.length||l.length?'You can change: '+(h.join(', ')||'no header fields')+(l.length?'. In the lines: '+l.join(', '):'')+'.':'No fields are open for you yet. Ask an admin.';}
  /* ---- one set of checks for the popup and the form. ch = {h:{key:value}, l:{id:{key:value}}}; now = the whole shipment with the changes */
  function check(ch,now){
    var er={},add=function(k,m){er[k]=m;};
    if(x.pv2&&'invoice_no' in ch.h&&!s2(ch.h.invoice_no))add('h:invoice_no','Invoice No. is required');
    if('shipping_status' in ch.h&&!s2(ch.h.shipping_status))add('h:shipping_status','Shipping Status is required');
    [['total_cartons',1,0,'Total cartons'],['pascol_weight',0,x.pascolMax,'Pascol weight'],['pascol_total',0,60,'Pascol wt']].forEach(function(n){
      if(!(n[0] in ch.h))return;var p=x.numProblem(ch.h[n[0]],n[1],n[2]);if(p)add('h:'+n[0],n[3]+' '+p);});
    if(x.pta&&['received_date','received_time','loading_time'].some(function(k){return k in ch.h;})){var d=x.durProblem(now.h);if(d)add(['h:received_date','h:received_time','h:loading_time'].filter(function(k){return k.slice(2) in ch.h;})[0],d);}
    Object.keys(ch.l).forEach(function(id){Object.keys(ch.l[id]).forEach(function(k){var v=ch.l[id][k],lab=(FL['l:'+k]||{}).label||k;
      if(k==='variety'&&!s2(v))add('l:'+k+'|'+id,'Variety is required');
      else{var p=x.lineProblem(k,v,(now.l[id]||{}).carton_type,now.h);if(p)add('l:'+k+'|'+id,lab+' '+p);}});});
    return er;}
  function count(ch){return Object.keys(ch.h).length+Object.keys(ch.l).reduce(function(t,i){return t+Object.keys(ch.l[i]).length;},0);}
  function errText(e){return x.isStale(e)?'Someone changed this shipment after you opened it. Reload to see the latest, then save again.':x.friendly(e);}
  function send(ref,loaded,rv,ch){return Promise.resolve(x.sb.rpc('update_shipment_v2_fields',{p_product:x.product,p_container:ref,p_loaded:loaded,p_row_version:rv,p_header:ch.h,
      p_lines:Object.keys(ch.l).map(function(id){return Object.assign({id:id},ch.l[id]);})})).then(function(r){if(r.error)throw r.error;if(!r.data||r.data.ok!==true)throw new Error('The changes were not saved. Try again.');return r.data;});}
  function saved(n){return 'Saved '+plural(n,'change');}

  /* ---------------- full form */
  function lock(){
    var form=x.el('vform');if(!form)return;var truck=x.mode()!=='container';
    form.querySelectorAll('input,select,textarea').forEach(function(e){
      if(e.type==='file')return;var src=e;
      if(e.classList.contains('sv2-dmyc'))src=e.parentNode.querySelector('.sv2-dmyt')||e;
      var cw=e.closest('.sv2c-w');if(cw)src=cw.querySelector('select')||e;
      var line=e.closest('#sv2-lbody,#sv2-lcards'),k,on;
      if(line){k=src.getAttribute('data-k');on=!!k&&ok('l:'+lk(k))&&!!FL['l:'+lk(k)]&&!src.readOnly;if(k==='pivot'&&on){var ft=e.closest('[data-line]');ft=ft&&form.querySelector('[data-line="'+ft.getAttribute('data-line')+'"] [data-k="farm_type"]');if(ft&&ft.value==='Supplier')on=false;}
        if(e.type!=='hidden')e.classList.toggle('okl',on);}
      else if(e.hasAttribute('data-cap'))on=ok('h:photos');
      else{k=HK[src.id];on=!!k&&k!=='h:container_number'&&ok(k)&&!(k==='h:truck_no'&&truck);}
      if(e.disabled===on)e.disabled=!on;});
    form.querySelectorAll('.sv2-f,.sv2-dep').forEach(function(w){if(w.closest('#sv2-lbody,#sv2-lcards'))return;
      var any=w.querySelector('#sv2-phs')?ok('h:photos'):[].some.call(w.querySelectorAll('.sv2-in'),function(i){return !i.disabled;});
      w.classList.toggle('ok',any);w.classList.toggle('lk',!any);w.classList.toggle('l2',!!w.querySelector('label .sv2-lab2'));});
    form.querySelectorAll('[data-act="peat"]').forEach(function(b){b.disabled=!ok('l:peat_moss');});
    form.querySelectorAll('[data-act="tmode"]').forEach(function(b){b.disabled=true;});
    var c=x.el('lkchg');if(c)c.hidden=!canCn(x.mode());
    [].forEach.call(form.querySelectorAll('[data-act="save"]'),function(b){b.hidden=!KH.concat(KL).some(function(k){return k!=='h:container_number';});});
    var n=form.querySelector('.docnote');if(!n){n=document.createElement('div');n.className='docnote';form.querySelector('.sv2-ctx').insertAdjacentElement('afterend',n);
      n.innerHTML=KH.length||KL.length?'<b>You can edit the green fields.</b><span>Everything marked 🔒 is view only. Ask an admin if it needs changing.</span>':'<b>View only.</b><span>'+esc(names())+'</span>';}
  }
  function canCn(mode){return ok('h:container_number')&&mode==='container';}
  function loaded(){TOUCH={};SNAP=x.payload();}
  function touchKey(k){TOUCH[k]=1;if(k==='h:client')TOUCH['h:subclient']=1;if(k==='l:category')TOUCH['l:variety']=1;if(k==='l:farm_type')TOUCH['l:pivot']=1;}
  function touch(t){if(!t||!t.closest||!t.closest('#sv2-vform'))return;if(t.hasAttribute('data-cap')){touchKey('h:photos');return;}
    var s=t.closest('.sv2c-w');s=s&&s.querySelector('select')||t;var k=s.closest('[data-line]')?s.getAttribute('data-k')&&'l:'+lk(s.getAttribute('data-k')):HK[s.id];if(k)touchKey(k);}
  function formChanges(now){var ch={h:{},l:{}};if(!SNAP)return ch;var by={};SNAP.l.forEach(function(l){by[l.id]=l;});
    x.keys.forEach(function(k){if(!TOUCH[k]||k==='h:container_number')return;var n=k.slice(2);
      if(k[0]==='h'){if(FH[k]&&s2(now.h[n])!==s2(SNAP.h[n]))ch.h[n]=now.h[n]==null?null:now.h[n];}
      else if(FL[k])now.l.forEach(function(l){var o=l.id&&by[l.id];if(o&&s2(l[n])!==s2(o[n]))(ch.l[l.id]=ch.l[l.id]||{})[n]=l[n]==null?null:l[n];});});
    return ch;}
  function mark(er,now){Object.keys(er).forEach(function(k){var m=k.split('|'),n=m[0].slice(2),e;
      if(m[1]){var i=now.l.findIndex(function(l){return l.id===m[1];});e=x.qa('[data-line="'+i+'"] [data-k="'+(n==='packing_net_weight'?'packing_factor':n)+'"]')[0];}else e=x.host.querySelector('#'+(FH[m[0]]||{}).id);
      if(e){e.classList.add('invalid');e.setAttribute('aria-invalid','true');}});
    var f=x.host.querySelector('#sv2-vform .invalid:not(:disabled)');if(f)f.focus();}
  function saveForm(){
    if(busy||!SNAP)return;x.clearError();
    var bd=x.badDate();if(bd){x.showError('Write the date as dd/mm/yyyy.');bd.focus();return;}
    if(TOUCH['h:photos']&&x.photoProblem()){x.showError(x.photoProblem());return;}
    var p=x.payload(),ch=formChanges(p),n=count(ch),now={h:p.h,l:{}};p.l.forEach(function(l){if(l.id)now.l[l.id]=l;});
    if(!n){x.setDirty(false);x.toast('Nothing changed');return;}
    var er=check(ch,now),ms=Object.keys(er).map(function(k){return er[k];});
    if(ms.length){x.showError('Fix before saving:\n'+ms.join('\n'));mark(er,p);return;}
    var at=x.edit();busy=true;x.setSaving(true);
    send(at.ref,at.loaded,at.rv,ch).then(function(){busy=false;if(x.dead())return;x.setSaving(false);x.photosSaved();x.toast(saved(n));x.setDirty(false);x.reopen(at.ref,at.loaded);x.reload();},
      function(e){busy=false;if(x.dead())return;x.setSaving(false);x.showError(errText(e),x.isStale(e)?'reload':null);});
  }

  /* ---------------- shipment popup. QE = {ref, loaded, st, h, l, rv, mode, d:{key:value}, cn, ask, err, msg} ; d keys: 'h:x' or 'l:x|line id' */
  function inPop(f){return f.kind==='text'||f.kind==='date'||f.kind==='time'||f.kind==='area';}
  function pk(){return {h:KH.filter(function(k){return k!=='h:container_number'&&inPop(FH[k])&&!(k==='h:truck_no'&&QE.mode!=='container');}),l:KL.filter(function(k){return inPop(FL[k]);}),
    x:KH.filter(function(k){return k!=='h:container_number'&&!inPop(FH[k]);}).map(function(k){return FH[k].label;}).concat(KL.filter(function(k){return !inPop(FL[k]);}).map(function(k){return FL[k].label;}))};}
  function val0(k){var m=k.split('|');if(m[1]){var l=QE.l.filter(function(y){return y.id===m[1];})[0]||{};return x.show(m[0],l[m[0].slice(2)]);}return x.show(k,QE.h[k.slice(2)]);}
  function same(c){return !!QE&&QE.ref===c.ref&&QE.loaded===c.hdr.loaded;}
  function changes(){var ch={h:{},l:{}},now={h:Object.assign({},QE.h),l:{}};QE.l.forEach(function(l){now.l[l.id]=Object.assign({},l);});
    Object.keys(QE.d).forEach(function(k){var m=k.split('|'),n=m[0].slice(2),v=x.digits(QE.d[k]).trim();
      if(m[1]){if(!now.l[m[1]])return;(ch.l[m[1]]=ch.l[m[1]]||{})[n]=v;now.l[m[1]][n]=v;}else{ch.h[n]=v;now.h[n]=v;}});
    return {ch:ch,now:now};}
  function dirty(){return !!QE&&Object.keys(QE.d).length>0;}
  function fetchShip(){var q=QE;q.st='load';Promise.resolve(x.getShip(q.ref,q.loaded)).then(function(r){
      if(q!==QE||x.dead())return;if(r.error||!r.data||!r.data.header){q.st='err';q.msg=r.error?x.friendly(r.error):'This shipment was not found. Close it and refresh the list.';paint();return;}
      q.h=x.norm(r.data.header,r.data.lines||[]);q.l=r.data.lines||[];q.rv=r.data.row_version||'';q.mode=r.data.header.transport_mode||'container';q.st='ok';q.msg='';
      Object.keys(q.d).forEach(function(k){if(q.d[k]===val0(k))delete q.d[k];});paint();},function(e){if(q!==QE||x.dead())return;q.st='err';q.msg=x.friendly(e);paint();});}
  function pop(){return x.pop();}
  function fieldHTML(k,f){var on=k in QE.d,v=on?QE.d[k]:val0(k),bad=QE.err&&QE.err[k],a=' data-q="'+esc(k)+'" class="'+(on?'ch':'')+(bad?' bad':'')+'" autocomplete="off" dir="auto"'+(bad?' aria-invalid="true"':'');
    return '<label class="qf">'+esc(f.label)+(f.ar?' <bdi lang="ar">'+esc(f.ar)+'</bdi>':'')+(f.kind==='area'?'<textarea maxlength="2000"'+a+'>'+esc(v)+'</textarea>':'<input type="'+(f.kind==='date'?'date':f.kind==='time'?'time':'text')+'" spellcheck="false"'+(f.num?' inputmode="decimal"':'')+a+' value="'+esc(v)+'">')+
      '<em'+(bad?' class="er" role="alert"':'')+'>'+(bad?esc(bad):on?'Was: '+esc(f.kind==='date'?dm(val0(k)):val0(k)||'empty'):'')+'</em></label>';}
  function paint(){
    var p=pop();if(!p||!QE)return;var b=p.querySelector('.sv2pv-b');if(!b)return;
    if(!KH.length&&!KL.length)return;
    var o=b.querySelector('.qe');if(!o){o=document.createElement('section');o.className='qe';o.setAttribute('aria-label','Fields you can edit');b.insertBefore(o,b.firstChild);}
    var h='<h3>You can edit<small>Everything below is view only.</small></h3>';
    if(QE.st==='load')h+='<p role="status">Loading…</p>';
    else if(QE.st==='err')h+='<p class="er" role="alert">'+esc(QE.msg)+'</p><div class="qc"><button type="button" data-qa="again">Retry</button></div>';
    else{var K=pk();
      if(canCn(QE.mode))h+='<div class="qc">'+(QE.cn?'<label for="qcn">New Container No.</label><input id="qcn" autocomplete="off" spellcheck="false" maxlength="40" value="'+esc(QE.ref)+'"><button type="button" class="sv2-btn sm" data-qa="cnok">Change number</button><button type="button" data-qa="cnno">Cancel</button>'+
          '<span class="w">'+(QE.l.length===1?'Its line moves':'All '+QE.l.length+' lines move')+' to the new number. The loading date stays the same.</span>'+(QE.cnerr?'<span class="w er" role="alert">'+esc(QE.cnerr)+'</span>':'')
          :'<span>Container No.</span><b>'+esc(QE.ref)+'</b><button type="button" data-qa="cn">Change…</button>')+'</div>';
      if(K.h.length)h+='<div class="qg">'+K.h.map(function(k){return fieldHTML(k,FH[k]);}).join('')+'</div>';
      if(K.l.length)h+='<div>'+QE.l.map(function(l,i){return '<div class="ql"><div class="n" dir="auto">Line '+(i+1)+' · '+esc(x.variety(l)||'—')+'<small dir="auto">'+esc([l.grade?'Grade '+l.grade:l.client_class?'Class '+l.client_class:'',x.farm(l),l.pivot?'pivot '+l.pivot:''].filter(Boolean).join(' · '))+'</small></div><div class="qg">'+K.l.filter(function(k){return !(l.net_weight_computed&&/^l:(net|gross)_weight$/.test(k));}).map(function(k){return fieldHTML(k+'|'+l.id,FL[k]);}).join('')+'</div></div>';}).join('')+'</div>';
      if(K.x.length)h+='<p>In the full form you can also change: '+esc(K.x.join(', '))+'.</p>';}
    o.innerHTML=h;x.dmyAll(o);bar();}
  function bar(){var p=pop();if(!p||!QE)return;var w=p.querySelector('.sv2pv'),n=Object.keys(QE.d).length,o=w.querySelector('.qb');if(!n){if(o)o.remove();return;}
    if(!o){o=document.createElement('div');w.insertBefore(o,w.querySelector('.sv2pv-f'));}o.className='qb'+(QE.ask?' ask':QE.msg?' err':'');
    var B=function(a,t,sec,dis){return '<button type="button" class="sv2-btn'+(sec?' sec':'')+'" data-qa="'+a+'"'+(dis?' disabled':'')+'>'+t+'</button>';};
    o.innerHTML=QE.ask?'<span role="alert"><b>'+plural(n,'unsaved change')+'.</b> Leave without saving?</span>'+B('stay','Keep editing',1)+B('drop','Leave')
      :'<span'+(QE.msg?' role="alert"':'')+'>'+esc(QE.msg||plural(n,'change')+' not saved yet')+'</span>'+B('undo','Undo',1,busy)+(QE.stale?B('fresh','Reload'):B('save',busy?'Saving…':'Save changes',0,busy));}
  function savePop(){
    if(busy)return;var p=pop(),bd=p.querySelector('.qe [data-baddate]');if(bd){QE.msg='Write the date as dd/mm/yyyy.';bar();bd.focus();return;}
    var q=QE,c=changes(),er=check(c.ch,c.now),k0=Object.keys(er)[0];
    if(k0){q.err=er;q.msg='';paint();var f=p.querySelector('.qe .bad');if(f)f.focus();return;}
    var n=count(c.ch);busy=true;q.err=null;q.msg='';bar();
    send(q.ref,q.loaded,q.rv,c.ch).then(function(){busy=false;if(x.dead())return;x.toast(saved(n));if(QE===q){q.d={};fetchShip();paint();}x.reload();},
      function(e){busy=false;if(x.dead()||QE!==q)return;q.stale=x.isStale(e);q.msg=errText(e);bar();});}
  function rename(){
    var i=pop().querySelector('#qcn'),v=x.digits(i.value).trim().replace(/\s+/g,' ').toUpperCase(),q=QE;if(busy||!v||v===q.ref)return;
    busy=true;q.cnerr='';var b=pop().querySelector('[data-qa="cnok"]');b.disabled=true;b.textContent='Changing…';
    renameTo(q.ref,q.loaded,v,q.rv).then(function(d){busy=false;if(x.dead())return;x.toast('Changed to '+d.container_number);if(QE===q){q.ref=d.container_number;q.cn=false;x.follow(q.ref,q.loaded);fetchShip();paint();}x.reload();},
      function(e){busy=false;if(x.dead()||QE!==q)return;q.cnerr=errText(e);paint();var t=pop().querySelector('#qcn');if(t){t.value=v;t.focus();}});}
  function renameTo(ref,loadedOn,v,rv){return Promise.resolve(x.sb.rpc('update_shipment_v2_container_no',{p_product:x.product,p_container:ref,p_loaded:loadedOn,p_new_container:v,p_row_version:rv||null})).then(function(r){
      if(r.error)throw r.error;if(!r.data||r.data.ok!==true)throw new Error('Nothing was changed. Try again.');return r.data;});}
  /* called by the popup */
  function card(c,kept){   /* after the popup body was (re)drawn; kept = the card itself stayed as it was */
    if(kept&&same(c)){bar();return;}
    if(!same(c)){QE={ref:c.ref,loaded:c.hdr.loaded,st:'load',d:{},h:{},l:[],mode:'container',msg:''};if(KH.length||KL.length)fetchShip();}
    paint();}
  function guard(go){if(busy)return true;if(!dirty()){QE=null;return false;}QE.ask=true;QE.go=go;bar();var k=pop().querySelector('[data-qa="stay"]');if(k)k.focus();return true;}
  function click(e){var b=e.target.closest&&e.target.closest('[data-qa]');if(!b)return false;var a=b.getAttribute('data-qa'),g;
    if(a==='save')savePop();else if(a==='undo'){QE.d={};QE.err=null;QE.msg='';QE.stale=false;paint();}
    else if(a==='stay'){QE.ask=false;bar();}else if(a==='drop'){g=QE.go;QE=null;if(g)g();}
    else if(a==='again'){fetchShip();paint();}else if(a==='fresh'){QE.stale=false;QE.msg='';fetchShip();paint();x.reload();}
    else if(a==='cn'){QE.cn=true;QE.cnerr='';paint();var i=pop().querySelector('#qcn');i.focus();i.select();}else if(a==='cnno'){QE.cn=false;paint();}else if(a==='cnok')rename();
    return true;}
  function input(e){var t=e.target,k=t.getAttribute&&t.getAttribute('data-q');if(!k||!QE)return;var v=t.value;if(v===val0(k))delete QE.d[k];else QE.d[k]=v;
    var on=k in QE.d,m=t.closest('.qf').querySelector('em'),f=(k[0]==='h'?FH:FL)[k.split('|')[0]];t.classList.toggle('ch',on);t.classList.remove('bad');t.removeAttribute('aria-invalid');if(QE.err)delete QE.err[k];
    m.className='';m.removeAttribute('role');m.textContent=on?'Was: '+(f.kind==='date'?dm(val0(k)):val0(k)||'empty'):'';QE.ask=false;if(!QE.stale)QE.msg='';bar();}
  function key(e){var t=e.target,inp=t.closest&&t.closest('.qe')&&/^(INPUT|TEXTAREA)$/.test(t.tagName);
    if(inp&&(e.key==='ArrowUp'||e.key==='ArrowDown'))return true;
    if(inp&&e.key==='Enter'&&t.id==='qcn'){e.preventDefault();rename();return true;}
    return false;}
  return {ok:ok,names:names,lock:lock,loaded:loaded,touch:touch,touchKey:touchKey,save:saveForm,dirty:dirty,card:card,guard:guard,click:click,input:input,key:key,rename:renameTo,errText:errText,
    hasLines:KL.length>0,linePart:function(root){return [].some.call(root.querySelectorAll('[data-k]'),function(e){return ok('l:'+lk(e.getAttribute('data-k')));});},gone:function(){QE=null;}};
}

/* ------------------------------------------------------------------ what a signed-in Shipments Doc user may open */
function limits(sb){return Promise.resolve(sb.rpc('get_my_shipment_limits')).then(function(r){if(r.error)throw r.error;return (r.data&&r.data.departments)||{};});}
function keysFor(lim,product){var d=deptOf(product);return lim&&d&&lim[d]?lim[d]:null;}

/* ------------------------------------------------------------------ admin (React; window.React at call time) */
var ST={on:false,users:null,rows:null,err:'',subs:[]};
function bump(){ST.subs.slice().forEach(function(f){f(function(n){return n+1;});});}
function useStore(sb){var R=window.React,t=R.useState(0);
  R.useEffect(function(){css();ST.subs.push(t[1]);if(!ST.on)load(sb);return function(){ST.subs=ST.subs.filter(function(f){return f!==t[1];});if(!ST.subs.length)ST.on=false;};},[]);return ST;}
function load(sb){ST.on=true;ST.err='';return Promise.all([sb.from('shipments_doc_users').select('user_id,department'),sb.from('shipments_doc_fields').select('department,field_key,editable')]).then(function(r){
    if(r[0].error||r[1].error)throw r[0].error||r[1].error;var u={},f={orchards:{},field_crops:{}};
    r[0].data.forEach(function(x){(u[x.user_id]=u[x.user_id]||[]).push(x.department);});r[1].data.forEach(function(x){if(f[x.department])f[x.department][x.field_key]=x.editable;});
    ST.users=Object.assign({'new':(ST.users||{})['new']||[]},u);ST.rows=f;bump();}).catch(function(e){ST.err=(e&&e.message)||'Not loaded';bump();});}
function toggle(sb,uid,d){var cur=(ST.users[uid]||[]).slice(),had=cur.indexOf(d)>=0;ST.users[uid]=had?cur.filter(function(x){return x!==d;}):cur.concat([d]);ST.err='';bump();if(uid==='new')return;
  var q=had?sb.from('shipments_doc_users').delete().eq('user_id',uid).eq('department',d):sb.from('shipments_doc_users').insert([{user_id:uid,department:d}]);
  Promise.resolve(q).then(function(r){if(r&&r.error)throw r.error;}).catch(function(e){ST.users[uid]=cur;ST.err='Department not saved: '+((e&&e.message)||'try again');bump();});}
function grantNew(sb,uid){var ds=(ST.users&&ST.users['new'])||[];if(!ds.length)return;ST.users[uid]=ds.slice();ST.users['new']=[];bump();
  Promise.resolve(sb.from('shipments_doc_users').insert(ds.map(function(d){return {user_id:uid,department:d};}))).then(function(r){if(r&&r.error)throw r.error;}).catch(function(e){ST.users[uid]=[];ST.err='User added, but the department was not saved. Set it in the table: '+((e&&e.message)||'');bump();});}
function Dept(p){var ce=window.React.createElement,s=useStore(p.sb),cur=(s.users&&s.users[p.uid])||[];
  if(!s.users)return ce('span',{style:{fontSize:11,color:s.err?'var(--red)':'var(--text3)'}},s.err?'Not loaded':'…');
  if(!p.isEdit)return ce('span',{style:{fontSize:11,color:cur.length?'var(--text3)':'var(--amber)'}},cur.length?'Shipments only · '+DEPTS.filter(function(d){return cur.indexOf(d)>=0;}).map(function(d){return DN[d];}).join(' + '):'Nothing picked, sees nothing');
  return ce('div',null,ce('div',{style:{display:'flex',flexWrap:'wrap',gap:4}},DEPTS.map(function(d){var on=cur.indexOf(d)>=0;
      return ce('button',{key:d,type:'button',className:'btn btn-sm','aria-pressed':on,style:{fontSize:11,minHeight:32,background:on?'var(--accent)':'var(--bg2)',color:on?'#fff':'var(--text2)',border:'1px solid '+(on?'var(--accent)':'var(--border2)')},onClick:function(){toggle(p.sb,p.uid,d);}},DN[d]);})),
    !cur.length&&ce('div',{style:{fontSize:11,color:'var(--amber)',marginTop:4}},'Pick at least one, or they see nothing'));}
function people(us){return plural(us.filter(function(u){return u.active&&u.role===ROLE;}).length,'person').replace('persons','people');}
function Bar(p){var R=window.React,ce=R.createElement,s=useStore(p.sb),o=R.useState(false),m=R.useState('');
  var n=function(d){var r=(s.rows||{})[d]||{};return Object.keys(r).filter(function(k){return r[k];}).length;};
  return ce('div',{className:'limbar'},ce('div',{style:{flex:'1 1 260px',minWidth:0}},ce('div',{style:{fontWeight:600,fontSize:13.5}},'Shipments Doc role',ce('span',{style:{fontWeight:400,color:'var(--text3)'}},' · '+people(p.users))),
      ce('div',{style:{fontSize:12.5,color:s.err?'var(--red)':'var(--text2)'},role:s.err?'alert':undefined},s.err||(!s.rows?'Loading…':!n('orchards')&&!n('field_crops')?'No fields are open yet. Set them before giving anyone this role.':'Fields they can change: '+DEPTS.map(function(d){return DN[d]+' '+n(d);}).join(' · ')))),
    m[0]&&ce('span',{role:'status',style:{fontSize:12.5,color:'var(--green)'}},m[0]),
    s.err&&!s.rows?ce('button',{type:'button',className:'btn btn-secondary',style:{minHeight:44},onClick:function(){load(p.sb);}},'Retry')
      :ce('button',{type:'button',className:'btn btn-secondary',disabled:!s.rows,style:{minHeight:44},onClick:function(){o[1](true);}},'Set fields for this role'),
    o[0]&&ce(Pop,{sb:p.sb,users:p.users,loadForm:p.loadForm,close:function(ok){o[1](false);if(ok===true){m[1]('Saved');setTimeout(function(){m[1]('');},3000);}}}));}
function Pop(p){
  var R=window.React,ce=R.createElement,l=R.useState(null),L=l[0],e=R.useState(''),d=R.useState({}),dr=d[0],a=R.useState(''),ask=a[0],b=R.useState(false),op=R.useState({}),t=R.useState(0),box=R.useRef(null),small=window.innerWidth<768,who=people(p.users);
  R.useEffect(function(){var live=true;e[1]('');box.current.focus();Promise.all([p.loadForm(),load(p.sb)]).then(function(r){if(!live)return;if(ST.err)throw new Error(ST.err);var f=r[0].docFields(),x={};
      DEPTS.forEach(function(k){var saved=ST.rows[k],first=!Object.keys(saved).length;f[k].forEach(function(g){g.fields.forEach(function(i){i.isNew=!first&&!(i.key in saved);x[k+'|'+i.key]=first?START[k].indexOf(i.key)>=0:!!saved[i.key];});});});
      d[1](x);l[1](f);}).catch(function(x){if(live)e[1]((x&&x.message)||'The list did not load.');});return function(){live=false;};},[t[0]]);
  function each(k,fn){L[k].forEach(function(g){g.fields.forEach(fn);});}
  function diff(k){var n=0,s=ST.rows[k];each(k,function(i){if(!!s[i.key]!==!!dr[k+'|'+i.key])n++;});return n;}
  function review(k){var n=0,s=ST.rows[k];each(k,function(i){if(!(i.key in s))n++;});return n;}
  var n=L?diff('orchards')+diff('field_crops'):0,nw=L?review('orchards')+review('field_crops'):0,can=(n||nw)&&!b[0];
  function shut(){if(b[0])return;if(n&&L)a[1]('close');else p.close();}
  function save(){b[1](true);e[1]('');a[1]('');var todo=DEPTS.filter(function(k){return diff(k)||review(k);});
    (function next(){var k=todo.shift();if(!k)return Promise.resolve();var f={};each(k,function(i){f[i.key]=!!dr[k+'|'+i.key];});
      return Promise.resolve(p.sb.rpc('set_shipment_doc_fields',{p_department:k,p_fields:f})).then(function(r){if(r.error)throw r.error;ST.rows[k]=r.data;bump();return next();});})()
      .then(function(){b[1](false);p.close(true);},function(x){b[1](false);e[1]('Not saved: '+((x&&x.message)||'try again'));});}
  function dept(k){var tot=0,on=0;each(k,function(i){tot++;if(dr[k+'|'+i.key])on++;});
    return ce('div',{key:k,className:'limxd'},ce('div',{style:{display:'flex',alignItems:'baseline',gap:8,marginBottom:4}},ce('span',{style:{fontFamily:'var(--font-display)',fontSize:16}},DN[k]),ce('span',{style:{fontSize:12,color:'var(--text3)'}},on+' of '+tot+' can be changed')),
      L[k].map(function(g,gi){var id=k+gi,isOp=!small||!!op[0][id],c=g.fields.filter(function(i){return dr[k+'|'+i.key];}).length,nn=g.fields.some(function(i){return i.isNew;});
        var head=[ce('span',{key:1,className:'lt '+(g.where==='Header'?'h':g.where==='Lines'?'l':'b')},g.where),ce('b',{key:2},g.title),nn&&ce('span',{key:4,className:'lt new'},'New'),ce('span',{key:3,className:'lc'},c+'/'+g.fields.length+(small?(isOp?'  ▴':'  ▾'):''))];
        return ce('div',{key:gi,className:'limxg'+(g.where==='Lines'?' ln':'')},
          small?ce('button',{type:'button',className:'limxt tap','aria-expanded':isOp,onClick:function(){var y=Object.assign({},op[0]);y[id]=!y[id];op[1](y);}},head):ce('div',{className:'limxt'},head),
          isOp&&g.where==='Lines'&&ce('small',{className:'limnote'},'A tick opens the field on every line.'),
          isOp&&ce('div',{className:'limxf'},g.fields.map(function(i){var q=k+'|'+i.key;
            return ce('label',{key:i.key},ce('input',{type:'checkbox',checked:!!dr[q],disabled:b[0],onChange:function(){var y=Object.assign({},dr);y[q]=!y[q];d[1](y);a[1]('');}}),ce('span',null,i.label,i.isNew&&ce('span',{className:'lt new'},'New'),i.note&&ce('small',null,i.note)));})));}));}
  return window.ReactDOM.createPortal(ce('div',{className:'limov',onMouseDown:function(x){if(x.target===x.currentTarget)shut();}},
    ce('div',{className:'limpop',role:'dialog','aria-modal':true,'aria-label':'Fields for the Shipments Doc role',tabIndex:-1,ref:box,onKeyDown:function(x){if(x.key==='Escape')shut();
        if(x.key==='Tab'){var f=[].slice.call(box.current.querySelectorAll('button:not([disabled]),input:not([disabled])')),i=f.indexOf(document.activeElement);if(f.length&&((x.shiftKey&&i<=0)||(!x.shiftKey&&i===f.length-1))){x.preventDefault();f[x.shiftKey?f.length-1:0].focus();}}}},
      ce('div',{className:'limph'},ce('div',{style:{flex:1,minWidth:0}},ce('div',{style:{fontFamily:'var(--font-display)',fontSize:21,lineHeight:1.2}},'Shipments Doc'),ce('div',{style:{fontSize:13,color:'#8a5a12'}},'Fields this role can change. Applies to everyone with the role ('+who+').')),ce('button',{type:'button',className:'limcl','aria-label':'Close',onClick:shut},'×')),
      ce('div',{className:'limpb'},e[0]&&ce('div',{role:'alert',style:{color:'var(--red)',fontSize:13,marginBottom:10}},e[0],!L&&ce('button',{type:'button',className:'btn btn-secondary btn-sm',style:{marginLeft:10},onClick:function(){t[1](t[0]+1);}},'Retry')),
        !L?!e[0]&&ce('div',{role:'status',style:{fontSize:13,color:'var(--text2)'}},'Loading the form’s fields…'):ce('div',{className:'limxc'},DEPTS.map(dept)),
        ce('div',{style:{fontSize:12.5,color:'var(--text3)',marginTop:10}},'🔒 Never on the list: shipment type, vessel or truck number when it identifies the shipment, loading date and calculated numbers. This role can’t add or remove lines or shipments.')),
      ask?ce('div',{className:'limpf ask',role:'alert'},ce('span',null,ask==='close'?'Close without saving your changes?':'This changes the form for '+who+'.'),ce('button',{type:'button',className:'btn btn-secondary',onClick:function(){a[1]('');}},'Go back'),ce('button',{type:'button',className:'btn btn-primary',onClick:ask==='close'?function(){p.close();}:save},ask==='close'?'Discard':'Yes, save'))
        :ce('div',{className:'limpf'},ce('span',{role:'status'},b[0]?'Saving…':n?plural(n,'unsaved change'):nw&&L?plural(nw,'field')+' not reviewed yet':'No changes'),ce('button',{type:'button',className:'btn btn-secondary',disabled:b[0],onClick:shut},'Cancel'),ce('button',{type:'button',className:'btn btn-primary',disabled:!can,style:{opacity:can?1:.45},onClick:function(){a[1]('save');}},'Save')))),document.body);}

window.SV2Doc={ROLE:ROLE,DEPTS:DEPTS,deptOf:deptOf,never:never,attach:attach,history:openHist,closeHistory:closeHist,tagHTML:tagHTML,css:css,limits:limits,keysFor:keysFor,Dept:Dept,Bar:Bar,grantNew:grantNew};
})();
