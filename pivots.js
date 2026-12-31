/* ═══════════════════════════════════════════════════════════════════════════════════════
   DalOS Vision — PIVOTS line (Potatoes) module
   Loaded by index.html before the main script. Everything potato-specific lives HERE, so a
   potato fix is a commit to this file only — index.html (Orchards: grapes, citrus, mango,
   pomegranate) is never touched.
   index.html only keeps small generic hooks that hand potatoes over to window.Pivots:
     · App config load      → Pivots.bootstrapConfig(cfg)
     · FGView listing        → Pivots.listing.*  (KPI tile, columns, detail panel)
     · FGView New/Edit form  → Pivots.InspectionForm
     · App addBatch (Save)   → Pivots.save(newBatch, ctx)
     · Escalation Review     → Pivots.EscalationSummary
   This file uses Vision's shared globals (ce, useState, supabase, Typeahead, jsPDF helpers…)
   at call time; it defines no globals except window.Pivots.
   PivotsInspectionForm started as a copy of the Vision inspection form (staging c25f41d); its
   orchards-only branches were removed mechanically (cropId is always 'potatoes' here), so what
   is left is the code that actually runs for potatoes.
   ═══════════════════════════════════════════════════════════════════════════════════════ */
(function(){

try{
/* ── styles (potato header groups) ─────────────────────────────────────────────────────── */
(function(){var st=document.createElement('style');st.id='pivots-css';st.textContent=`
.pt-rep{display:inline-flex;flex-direction:column;align-items:center;gap:2px}
.pt-rep.row{flex-direction:row;gap:5px;flex-shrink:0}
.pt-rep>:first-child,.pt-rep>:first-child *{background:var(--bg2)!important;color:var(--text3)!important;border-color:var(--border)!important}
.pt-rep>b{font-size:11px;font-weight:600;color:var(--text2);white-space:nowrap}
.pt-rep.row>b{font-size:10px}
@media(max-width:1023px),(pointer:coarse){.btn.pt-tap{min-height:44px;min-width:64px;justify-content:center}}
.hdr-grp{font-size:10px;font-weight:600;text-transform:uppercase;letter-spacing:.09em;color:var(--text2);margin:4px 0 8px;padding-top:10px;border-top:1px solid var(--border)}
.grid4>.pt-s2{grid-column:span 2}
.pt-pair{display:grid;grid-template-columns:minmax(0,1.6fr) minmax(0,1fr);gap:8px}
.pt-pair .form-field{margin-bottom:0}
.pt-rm{background:none;border:0;cursor:pointer;color:var(--text3);font-size:11px;padding:0;text-transform:none;letter-spacing:0}
.pt-addtile-wrap{display:flex;align-items:flex-end}
.pt-addtile{width:100%;min-height:38px;border:1.5px dashed var(--border2);border-radius:6px;background:transparent;color:var(--accent);font-family:var(--font-body);font-size:13px;font-weight:600;cursor:pointer}
.pt-addtile:hover{border-color:var(--accent);background:var(--green-bg)}
.pt-seg{display:flex;border:1px solid var(--border2);border-radius:6px;overflow:hidden;min-height:38px;background:var(--card)}
.pt-seg button{flex:1;border:0;background:transparent;font-family:var(--font-body);font-size:13px;font-weight:600;color:var(--text2);cursor:pointer;padding:0 8px}
.pt-seg button+button{border-left:1px solid var(--border2)}
.pt-seg button.on{background:var(--accent);color:#fff}
.pt-seg button.on.bad{background:var(--red)}
.pt-chips{display:flex;flex-wrap:wrap;gap:6px;align-items:center;min-height:38px}
.pt-chip{display:inline-flex;align-items:center;gap:2px;border:1px solid var(--border2);border-radius:6px;background:var(--card);padding:2px 2px 2px 6px}
.pt-chip select{border:0;background:transparent;font-size:13px;color:var(--text);font-family:var(--font-body)}
.pt-chip button{border:0;background:none;cursor:pointer;color:var(--text3);font-size:16px;line-height:1;padding:2px 6px}
.pt-add{border:1px dashed var(--border2);background:transparent;border-radius:6px;color:var(--accent);font-family:var(--font-body);font-size:12px;font-weight:600;padding:6px 10px;cursor:pointer}
.pt-seg button:focus-visible,.pt-addtile:focus-visible,.pt-add:focus-visible,.pt-chip button:focus-visible,.pt-rm:focus-visible{outline:2px solid var(--accent2);outline-offset:-2px}
@media(max-width:767px){.pt-lgap{display:none!important}.grid4>.pt-s2{grid-column:1/-1}.pt-seg{min-height:44px}.pt-addtile{min-height:44px}.pt-add{min-height:44px;padding:0 14px}.pt-chip{min-height:44px}.pt-chip button{min-width:36px;min-height:40px}}
.pl-top{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;margin-bottom:16px}
.pl-seg{display:flex;border:1px solid var(--border2);border-radius:8px;overflow:hidden}.pl-seg button{border:0;background:#fff;color:var(--text2);font:500 13px var(--font-body,inherit);padding:8px 18px;min-height:38px;cursor:pointer}.pl-seg .on{background:var(--accent);color:#fff}
.pl-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:14px;align-items:start}.pl-grid>:last-child{grid-column:1/-1}
.pl-card{background:var(--bg2);border:1px solid var(--border);border-radius:10px;padding:14px}
.pl-h{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}.pl-h b{font-size:14px;font-weight:600}.pl-ar{font-size:13px;color:var(--text2)}.pl-n{margin-left:auto;font-size:11px;color:var(--text3)}
.pl-warn{font-size:12px;color:var(--amber);background:var(--amber-bg);border:1px solid var(--amber-border);border-radius:8px;padding:8px 12px;margin-bottom:14px}
.pl-d{font-size:12px;color:var(--text3);margin:3px 0 10px}
.pl-rows{display:flex;flex-direction:column;gap:6px}.pl-rows.cols{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));align-items:start}
.pl-row{display:flex;flex-wrap:wrap;align-items:center;gap:8px;background:var(--card);border:1px solid var(--border2);border-radius:8px;padding:5px 10px 5px 6px}
.pl-row .form-input,.pl-add .form-input{min-height:34px;padding:5px 9px;font-size:13px;margin:0}.pl-name{flex:1 1 60px;min-width:0!important;width:auto!important}
.pl-row.off .form-input{color:var(--text3);background:var(--bg2)}.pl-row.err{border-color:var(--red-border);background:var(--red-bg)}
.pl-mv{display:flex;flex-direction:column}.pl-mv button{border:0;background:none;color:var(--text3);font-size:9px;line-height:1;padding:4px 6px;cursor:pointer}.pl-mv button:disabled{opacity:.25}
.pl-kg{display:flex;align-items:center;gap:4px;font-size:12px;color:var(--text3);white-space:nowrap}.pl-kg .form-input{width:62px!important;text-align:right;font-family:var(--font-mono)}
.pl-note{flex-basis:100%;font-size:11px;color:var(--text3);padding-left:30px}.pl-note.bad{color:var(--red)}.pl-add+.pl-note{padding:4px 0 0}
.pl-sw{width:38px;height:22px;border-radius:99px;border:0;background:var(--border2);position:relative;cursor:pointer;padding:0;flex:none}.pl-sw.on{background:var(--accent)}.pl-sw i{position:absolute;top:3px;left:3px;width:16px;height:16px;border-radius:50%;background:#fff;transition:left .15s}.pl-sw.on i{left:19px}.pl-sw::after{content:"";position:absolute;inset:-11px -4px}
.pl-st{display:flex;justify-content:flex-end;width:38px}.pl-x{border:0;background:none;color:var(--red);font-size:14px;cursor:pointer;width:38px;min-height:34px}
.pl-add{display:flex;gap:8px;align-items:center;margin-top:10px}.pl-add>.form-input{flex:1;min-width:0;width:auto}.pl-add .btn{flex:none}
.pl-bar{position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:9995;display:flex;align-items:center;justify-content:space-between;gap:18px;background:#fff;border:1px solid var(--border2);border-radius:12px;box-shadow:0 8px 30px rgba(0,0,0,.16);padding:10px 14px;font-size:13px;width:max-content;max-width:calc(100vw - 24px)}
@media(max-width:767px){.pl-grid{grid-template-columns:minmax(0,1fr)}.pl-rows.cols{grid-template-columns:minmax(0,1fr)}.pl-mv button{padding:7px 9px}.pl-card{padding:12px 10px}.pl-row .form-input,.pl-add .form-input{font-size:16px;min-height:40px}.pl-seg{width:100%}.pl-seg button{flex:1;min-height:44px}.pl-add .btn,.pl-bar .btn{min-height:44px}}
@media(max-width:767px){.pl-row .form-input[dir=rtl]{order:5;flex:1 1 calc(100% - 40px);margin-left:34px}.pl-row .pl-kg{order:5;flex:1 1 calc(100% - 40px);margin-left:34px}.pl-kg .form-input{width:90px!important}.pl-row .pl-note{order:6}.pl-add .pl-kg{order:5;flex-basis:100%}.pl-add{flex-wrap:wrap}.pl-add>.form-input[dir=rtl]{order:5;flex-basis:100%}}`;(document.head||document.documentElement).appendChild(st);})();

/* ─── POTATOES (Pivots line) — reference lists ───────────────────────────────────────────
   Client-side until the potato DB part is approved (defect sections/defects, varieties and
   these lists are not in the database yet). ptApplyBootstrap() only fills a gap: as soon as
   the DB has potato defects / varieties they win and these constants are ignored.
   Values come from the فحص الصادر sheet (spellings merged). */
var PT_DEFECT_SECTIONS=[
  {section:'Rots',sectionAr:'الأعفان',color:'#b03030',display_order:1,items:[
    {key:'pt_hollow_heart',en:'Hollow heart',ar:'قلب اجوف',sev:'Major',thresh:0.5},
    {key:'pt_early_blight',en:'Early blight',ar:'ندوة مبكرة',sev:'Major',thresh:0.5},
    {key:'pt_late_blight',en:'Late blight',ar:'ندوة متاخرة',sev:'Major',thresh:0.5},
    {key:'pt_fusarium',en:'Fusarium dry rot',ar:'عفن جاف',sev:'Major',thresh:0.5},
    {key:'pt_mothers',en:'Mother tubers',ar:'امهات',sev:'Major',thresh:0.5},
    {key:'pt_soft_rot',en:'Soft rot',ar:'عفن طرى',sev:'Major',thresh:0.5},
    {key:'pt_white_rot',en:'White rot',ar:'عفن ابيض',sev:'Major',thresh:0.5},
    {key:'pt_brown_rot',en:'Brown rot',ar:'عفن بني',sev:'Major',thresh:0.5},
    {key:'pt_gelatin_rot',en:'Gelatinous rot',ar:'عفن جيلاتينى',sev:'Major',thresh:0.5},
    {key:'pt_black_leg',en:'Black leg',ar:'ساق سوداء',sev:'Major',thresh:0.5}
  ]},
  {section:'Skin',sectionAr:'عيوب القشرة',color:'#b87820',display_order:2,items:[
    {key:'pt_tuber_moth',en:'Tuber moth',ar:'فراشة',sev:'Critical',thresh:0},
    {key:'pt_common_scab',en:'Common scab',ar:'جرب عادى',sev:'Minor',thresh:3},
    {key:'pt_powdery_scab',en:'Powdery scab',ar:'جرب مسحوقى',sev:'Minor',thresh:3},
    {key:'pt_rhizoctonia',en:'Rhizoctonia',ar:'ريزوكتونيا',sev:'Minor',thresh:3},
    {key:'pt_greening',en:'Greening',ar:'اخضرار',sev:'Minor',thresh:3},
    {key:'pt_insect',en:'Insect injury',ar:'اصابات حشرية',sev:'Minor',thresh:3},
    {key:'pt_growth_cracks',en:'Growth cracks',ar:'تشقق نمو',sev:'Minor',thresh:3},
    {key:'pt_variety_mix',en:'Variety mix',ar:'خلط اصناف',sev:'Minor',thresh:3},
    {key:'pt_grass_roots',en:'Grass roots',ar:'نجيلة',sev:'Minor',thresh:3},
    {key:'pt_virus',en:'Virus',ar:'فيروس',sev:'Minor',thresh:3},
    {key:'pt_nematodes',en:'Nematodes',ar:'نيماتودا',sev:'Minor',thresh:3},
    {key:'pt_sunburn',en:'Sun hit',ar:'لسعة شمس',sev:'Minor',thresh:3},
    {key:'pt_softness',en:'Softness',ar:'ليونه',sev:'Minor',thresh:3},
    {key:'pt_silver_scurf',en:'Silver scurf',ar:'قشرة فضية',sev:'Minor',thresh:3},
    {key:'pt_secondary_growth',en:'Secondary growth',ar:'نموات ثانوية',sev:'Minor',thresh:3},
    {key:'pt_mech',en:'Mechanical damage & bruising',ar:'تلف ميكانيكي-كدمات',sev:'Minor',thresh:3},
    {key:'pt_abrasions',en:'Abrasions',ar:'تسلخات',sev:'Minor',thresh:3}
  ]},
  {section:'Size',sectionAr:'الأحجام',color:'#2a50c0',display_order:3,items:[
    {key:'pt_oversize',en:'Oversize',ar:'احجام اكبر',sev:'Minor',thresh:10},
    {key:'pt_undersize',en:'Undersize',ar:'احجام اقل',sev:'Minor',thresh:10}
  ]}
];
var PT_VARIETIES=['Amora','Angelina','Austin','Baby Lou','Ballerina','Bellini','Brianna','Cara','Caruso','Castor','Charlotte','Concordia','Corinna','Donata','El Mundo','Eldorado','Georgina','Hermes','Inova (O)','Isabelia','Isabelia (O)','Jazzy','Jelly','Jelly (O)','Jule','Karelia','La Vida','La Vie','Lady Rosetta','Larissa','Lea','Lilly','Maris Peer','Maris Piper','Merle','Mondial','Nicola','Oscar','Princess','Princess (O)','Queen Anne','Regina','Regina (O)','Safiyah','Santana','SH C 1010','Simonetta (O)','Soprano','Spunta','Storm','Sunshine','Tyson','Vindika','Virginia','Vitabella (O)','Zorba']; /* fallback only: the list is the varieties table */
/* kg = nominal weight for the bag-weight check (null = no check, e.g. big bags in tonnes) */
var PT_BAG_TYPES=[{name:'25 kg bag',kg:25},{name:'10 kg bag',kg:10},{name:'15 kg bag',kg:15},{name:'30 kg bag',kg:30},{name:'12 kg bag',kg:12},{name:'5 kg bag',kg:5},{name:'4 kg bag',kg:4},{name:'2.5 kg bag',kg:2.5},{name:'Big bag',kg:null}];
var PT_SIZE_GRADES=['0/45','20/40','20/45','20/60','35/45','35/90','35+','38/60','40/60','40/90','40+','45/60','45/70','45/80','45+','50/70','50/75','50/80','50+','55/70','55/80','55+','60+'];
var PT_OUTCOMES=['Shipped as is','Floor re-grade','Re-worked','Field export','Rejected','Exception'];
var PT_OUTCOME_AR={'Shipped as is':'شحن كما هو','Floor re-grade':'تشغيل أرضى','Re-worked':'تم التدوير','Field export':'صادر حقلي','Rejected':'مرفوض','Exception':'استثناء'};
/* الشحن grade bands — on the LOT (bag averages): A rots<0.5 & skin<3 · B rots≤1 & skin≤10 · C above */
function ptGrade(rots,skin){rots=+rots||0;skin=+skin||0;return (rots<0.5&&skin<3)?'A':(rots<=1&&skin<=10)?'B':'C';}
/* standard weights of every bag type, also the ones turned off or renamed, so saved bags keep their weight check */
var PT_BAG_KG={};
function ptBagKg(name){var b=PT_BAG_TYPES.find(function(x){return x.name===name;});return b?b.kg:(PT_BAG_KG[name]||null);}
/* Section helpers work on a {defect_key: value} map (one bag, or a lot average) */
function ptSectionTotal(defs,sectionName,sections){var sec=(sections||PT_DEFECT_SECTIONS).find(function(s){return s.section===sectionName;});if(!sec)return 0;return sec.items.reduce(function(t,d){return t+(parseFloat((defs||{})[d.key])||0);},0);}
/* TEMPORARY Field crops clients (Tarek 2026-12-20): table field_crop_clients, edited in Admin > System config.
   The potato form suggests these names and saves the picked one in inspections.field_crop_client. To be replaced later. */
var PT_FC_CLIENTS=[];   /* names in use: the form's suggestions */
var PT_FC_ALL=[];       /* every name, turned-off ones too: a saved inspection keeps its client after the name is turned off */
function ptLoadFcClients(){
  if(typeof supabase==='undefined') return Promise.resolve(PT_FC_CLIENTS);
  return supabase.from('field_crop_clients').select('name,active').order('sort_order').order('name').then(function(r){
    if(!r.error&&r.data){PT_FC_ALL=r.data.map(function(x){return x.name;});PT_FC_CLIENTS=r.data.filter(function(x){return x.active;}).map(function(x){return x.name;});}
    return PT_FC_CLIENTS;
  },function(){return PT_FC_CLIENTS;});
}
/* the list's own spelling of a typed name, or null when it is not on the list */
function ptFcMatch(name){var k=(name||'').trim().toLowerCase();if(!k)return null;for(var i=0;i<PT_FC_ALL.length;i++){if(PT_FC_ALL[i].toLowerCase()===k)return PT_FC_ALL[i];}return null;}
/* the name to store: a listed name, or the client the inspection was opened with when it is unchanged (renamed or deleted since) */
function ptFcName(nb){var c=(nb.client||'').trim();return ptFcMatch(c)||(c&&nb.fcKeep&&c===nb.fcKeep?c:null);}
function ptApplyBootstrap(cfg){
  ptLoadFcClients();
  try{
    /* Bag types (+ nominal kg), size grades and outcomes come from products.specifics (potatoes):
       the database wins; the constants above are only a fallback if it is empty. */
    var sp=((cfg.products||[]).find(function(p){return p.id==='potatoes';})||{}).specifics||{};
    if(Array.isArray(sp.package_type)&&sp.package_type.length){var kg=sp.bag_kg||{};PT_BAG_KG=kg;PT_BAG_TYPES=sp.package_type.map(function(n){return {name:n,kg:Object.prototype.hasOwnProperty.call(kg,n)?kg[n]:null};});}
    if(Array.isArray(sp.size_grade)&&sp.size_grade.length) PT_SIZE_GRADES=sp.size_grade.slice();
    if(Array.isArray(sp.outcome)&&sp.outcome.length) PT_OUTCOMES=sp.outcome.slice();
    if(sp.outcome_ar) PT_OUTCOME_AR=Object.assign({},PT_OUTCOME_AR,sp.outcome_ar);
    var ds=cfg.defectSections||{};
    if(!Array.isArray(ds)&&!(ds.potatoes&&ds.potatoes.length)){ds=Object.assign({},ds,{potatoes:PT_DEFECT_SECTIONS});cfg.defectSections=ds;}
    var vf=Object.assign({},cfg.varietiesFull||{});
    if(!(vf.potatoes&&vf.potatoes.length)){
      vf.potatoes=PT_VARIETIES.map(function(n){return {id:'pt:'+n,name:n,categoryId:null};});
      cfg.varietiesFull=vf;
      cfg.varieties=Object.assign({},cfg.varieties||{},{potatoes:PT_VARIETIES.slice()});
    }
    /* Which packhouses handle Potatoes comes from the DB (packhouses.product_ids, set in Admin) —
       Test Packhouse got 'potatoes' there on 2026-10-12, replacing a staging-only hard-code. */
  }catch(e){console.warn('[DalOS] potato bootstrap skipped:',e&&e.message);}
  return cfg;
}

/* ── inspection form (New / Edit) ───────────────────────────────────────────────────────── */
function PivotsInspectionForm(props){
  var onClose=props.onClose, batch=props.batch||null;
  var packhouse=props.packhouse||{name:'—',id:'—',color:'#2b5c3f'};
  var cropId=props.cropId||'citrus';
  var isPT=cropId==='potatoes'; /* Pivots line — sampled bags, no pallet layer */
  var config=props.config||INITIAL_CONFIG;
  var allBatches=props.batches||[];
  var isEdit=!!batch;

  /* ── Land Cloud plot picker (citrus prototype) ── pull ACTIVE plot codes per farm
     from farm_blocks (shared farms table = same farm_id Vision writes). Plot fields
     then offer the chosen farm's registered plots, but stay free-type (allowFree) for
     farms/plots not yet in Land Cloud. One tiny RPC call per form open. */
  var sPlotsByFarm=useState({}); var plotsByFarm=sPlotsByFarm[0]; var setPlotsByFarm=sPlotsByFarm[1];
  React.useEffect(function(){
    return;
    var cancelled=false;
    supabase.rpc('get_farm_plots',{p_product_id:'citrus'}).then(function(r){
      if(cancelled||r.error||!r.data) return;
      var m={}; r.data.forEach(function(row){ (m[row.farm_id]=m[row.farm_id]||[]).push(row.plot_code); });
      setPlotsByFarm(m);
    });
    return function(){cancelled=true;};
  },[cropId]);
  /* Farm plot alias — some farms are the same physical location registered under a
     different name in Land Cloud. Selecting the "mask" farm surfaces the aliased
     farm's plots too (combined). Non-destructive: purely a client-side plot-lookup
     merge; Land Cloud farm_blocks and the farms table are untouched. */
  var PLOT_ALIAS_BY_NAME={ 'Hana':['Badr'] }; /* pick Hana -> show Hana + Badr plots */
  
  

  /* Guard: saving into a season that isn't the current active one prompts a confirm. */
  var sSeasonConfirm=useState(null); var seasonConfirm=sSeasonConfirm[0]; var setSeasonConfirm=sSeasonConfirm[1];
  var seasonConfirmedRef=React.useRef(false);

  /* Warn before browser navigation while form is open */
  React.useEffect(function(){
    var handler=function(e){e.preventDefault();e.returnValue='';return '';};
    window.addEventListener('beforeunload',handler);
    return function(){window.removeEventListener('beforeunload',handler);};
  },[]);

  /* ── Form presence — show who else has this form open ── */
  var sPresence=useState([]); var otherUsers=sPresence[0]; var setOtherUsers=sPresence[1];
  React.useEffect(function(){
    if(!isEdit||!batch||!batch.id) return;
    var inspId=batch.id;
    var uid=props.currentUser&&(props.currentUser.id||props.currentUser.userId);
    var uname=(props.currentUser&&props.currentUser.name)||'Unknown';
    if(!uid) return;
    supabase.from('form_presence').upsert({inspection_id:inspId,user_id:uid,user_name:uname,last_seen:new Date().toISOString()},{onConflict:'inspection_id,user_id'}).then(function(){});
    var hb=setInterval(function(){
      supabase.from('form_presence').update({last_seen:new Date().toISOString()}).eq('inspection_id',inspId).eq('user_id',uid).then(function(){});
    },30000);
    var fetchOthers=function(){
      var cutoff=new Date(Date.now()-90000).toISOString();
      supabase.from('form_presence').select('user_id,user_name,last_seen').eq('inspection_id',inspId).gt('last_seen',cutoff).then(function(r){
        if(r.data) setOtherUsers(r.data.filter(function(u){return u.user_id!==uid;}));
      });
    };
    fetchOthers();
    var chan=supabase.channel('presence:'+inspId)
      .on('postgres_changes',{event:'*',schema:'public',table:'form_presence',filter:'inspection_id=eq.'+inspId},function(){fetchOthers();})
      .subscribe();
    return function(){
      clearInterval(hb);
      try{supabase.removeChannel(chan);}catch(e){}
      supabase.from('form_presence').delete().eq('inspection_id',inspId).eq('user_id',uid).then(function(){});
    };
  },[]);
  /* ── Dirty tracking + draft — must be first so setIsDirty is in scope ── */
  var sIsDirty=useState(false); var isDirty=sIsDirty[0]; var setIsDirty=sIsDirty[1];
  useVisionCrumbGuard(function(){return {isDirty:isDirty,draftKey:draftKey};}); /* leaving via the path asks about unsaved changes */
  /* User edits mark the form dirty (drives autosave + leave warning). Programmatic loads — draft restore,
     LOT prefill, edit-load, New-LOT reset — keep using the raw setters so they don't. */
  function markDirty(){setIsDirty(true);}
  /* A sample's saved farm/plot stays VISIBLE even when it is no longer one of the header farms/plots
     (changing a header farm used to blank the sample on screen while the DB kept the old value, inviting
     an accidental overwrite). Shown as "<name> (not in header)". */
  /* same idea for carton companies (sample / pallet dropdowns blanked after the header company changed) */
  
  
  /* Track when this form was first opened — used for draft_started_at + completion_minutes audit fields */
  var formOpenedAtRef=React.useRef(new Date());
  /* Unique tab ID — ensures parallel tabs don't overwrite each other's draft */
  var tabId=React.useRef((function(){
    try{
      var k='dalos_tab_id';
      var t=sessionStorage.getItem(k);
      if(!t){t=Math.random().toString(36).slice(2,7);sessionStorage.setItem(k,t);}
      return t;
    }catch(e){return Math.random().toString(36).slice(2,7);}
  })()).current;
  var _reK=((props.recoveryDraft||props.reinspect||{}).reOf||{}).id;_reK=!isEdit&&_reK?'re-'+_reK+'_':''; /* a 2nd inspection has its own draft */
  var draftKey='dalos_draft_'+(packhouse.id||'')+'_'+cropId+(isEdit&&batch?'_'+batch.id:'_new_'+_reK+(config.activeSeasonId||''))+'_'+tabId; /* new drafts are per season */
  /* Stable UUID for this form instance — used to upsert a single Supabase draft row.
     Stored in sessionStorage so "Add more pallets" continuation reuses the same row. */
  var sDraftSavedAt=useState(null); var draftSavedAt=sDraftSavedAt[0]; var setDraftSavedAt=sDraftSavedAt[1];
  var sDraftFail=useState(false); var draftSyncFailed=sDraftFail[0]; var setDraftSyncFailed=sDraftFail[1];
  /* draftId is unique per form instance:
     - Edit mode: keyed by batch.id → each inspection gets its own draft row, even across tabs
     - New inspection: keyed by tabId → each tab gets its own draft row, never overwrites another tab */
  /* the autosave upsert currently in flight — Discard and the post-save cleanup wait for it before deleting
     the draft row, so a late upsert can't re-create a draft that was just discarded or saved */
  var autosaveInFlightRef=React.useRef(null);
  function afterAutosave(fn){Promise.resolve(autosaveInFlightRef.current).then(fn,fn);}
  var draftIdRef=React.useRef((function(){
    try{
      var suffix=isEdit&&batch?('_edit_'+batch.id):('_new_'+_reK+(config.activeSeasonId||'')+'_'+tabId);
      var k='dalos_draftid_'+(packhouse.id||'')+'_'+(cropId||'grapes')+suffix;
      /* a restored draft keeps its own row — this form takes it over, so Save/Discard clean THAT row up
         (was: a new row; the restored one survived a save and the banner came back, inviting a duplicate) */
      if(props.recoveryDraftId){try{sessionStorage.setItem(k,props.recoveryDraftId);}catch(e){}return props.recoveryDraftId;}
      var t=sessionStorage.getItem(k);
      if(!t){
        t=typeof crypto!=='undefined'&&crypto.randomUUID?crypto.randomUUID():(Math.random().toString(36).slice(2)+Math.random().toString(36).slice(2));
        sessionStorage.setItem(k,t);
      }
      return t;
    }catch(e){return Math.random().toString(36).slice(2);}
  })());
  /* once the draft row exists (restored, or written once by this form) later autosaves only UPDATE it, so a row
     that was saved or discarded in ANOTHER tab is never re-created — this form stops autosaving and warns instead */
  var draftRowLiveRef=React.useRef(!!props.recoveryDraftId);
  var draftClosedRef=React.useRef(false);
  var sDCE=useState(false); var draftClosedElsewhere=sDCE[0]; var setDraftClosedElsewhere=sDCE[1];
  /* FIX 1+2: When restoring a draft in edit mode, apply header fields from the snapshot.
     Pallets are handled by initPallets above. Header fields need a useEffect since
     they're initialized from batch (DB state) which takes priority in useState. */
  React.useEffect(function(){
    var rd=props.recoveryDraft;
    if(!rd||!isEdit) return; /* only needed for edit-mode recovery */
    /* Apply draft header overrides — snapshot values replace DB-loaded batch values */
    /* FIX (draft-restore): these header fields were previously OMITTED here, so on
       edit-mode recovery they silently reverted to the DB (batch) value instead of the
       draft's edited value — most visibly LOT came back as the old DB lot. Restore them
       from the snapshot too. Raw setters (no setIsDirty side-effect) to match the rest. */
    if(rd.lot!==undefined) setLotRaw(rd.lot);
    if(rd.date!==undefined) setDateRaw(rd.date);
    if(rd.additionalFarms!==undefined) setAdditionalFarms(rd.additionalFarms);
    if(rd.farm3!==undefined) setFarm3(rd.farm3);
    if(rd.farm4!==undefined) setFarm4(rd.farm4);
    if(rd.plot3!==undefined) setPlot3(rd.plot3);
    if(rd.plot4!==undefined) setPlot4(rd.plot4);
    if(rd.cartonCompany2!==undefined) setCartonCompany2(rd.cartonCompany2);
    if(rd.importer!==undefined) setImporter(rd.importer);
    if(rd.importerAddr!==undefined) setImporterAddr(rd.importerAddr);
    if(rd.stickerImg!==undefined) setStickerImg(rd.stickerImg);
    if(rd.variety!==undefined) setVariety(rd.variety);
    if(rd.variety2!==undefined) setVariety2(rd.variety2);
    if(rd.varietyType) setVarietyType(rd.varietyType);
    if(rd.category!==undefined) setCategory(rd.category);
    if(rd.category2!==undefined) setCategory2(rd.category2);
    if(rd.client!==undefined) setClient(rd.client);
    if(rd.country!==undefined) setCountry(rd.country);
    if(rd.farm!==undefined) setFarm(rd.farm);
    if(rd.farm2!==undefined) setFarm2(rd.farm2);
    if(rd.plot!==undefined) setPlot(rd.plot);
    if(rd.plot2!==undefined) setPlot2(rd.plot2);
    if(rd.container!==undefined) setContainer(rd.container);
    if(rd.cls!==undefined) setCls(rd.cls);
    if(rd.wax!==undefined) setWax(rd.wax);
    if(rd.packing!==undefined) setPacking(rd.packing);
    if(rd.labelling!==undefined) setLabelling(rd.labelling);
    if(rd.cartonType!==undefined) setCartonType(rd.cartonType);
    if(rd.cartonColor!==undefined) setCartonColor(rd.cartonColor);
    if(rd.cartonCompany!==undefined) setCartonCompany(rd.cartonCompany);
    if(rd.traceCodes&&rd.traceCodes.length) setTraceCodes(rd.traceCodes);
    if(rd.ggn!==undefined) setGGN(rd.ggn);
    if(rd.phCode!==undefined) setPHCode(rd.phCode);
    if(rd.farmCode!==undefined) setFarmCode(rd.farmCode);
    if(rd.netWt!==undefined) setNetWt(rd.netWt);
    if(rd.decision) setDecision(rd.decision);
    if(rd.still!==undefined) setStill(!!rd.still&&!rd.decision);
    if(rd.extraVarieties) setExtraVarieties(rd.extraVarieties);
    if(rd.outcome!==undefined) setOutcome(rd.outcome);
    if(rd.transportMode!==undefined) setTransportMode(rd.transportMode);
    if(rd.vessel!==undefined) setVessel(rd.vessel);
    if(rd.truckNo!==undefined) setTruckNo(rd.truckNo);
    if(rd.removedBags!==undefined) setRemovedBags(rd.removedBags||[]);
    console.log('[DalOS] Draft applied to edit-mode form —',Object.keys(rd).length,'fields restored');
  },[]); /* empty deps: run once on mount */
  /* FIX: restore the label checklist + extra labels from a recovered draft, in BOTH new and
     edit mode. Previously omitted from recovery, so a recovered session reverted the checklist
     to empty and a later save persisted it as all-unverified. */
  React.useEffect(function(){
    var rd=props.recoveryDraft;
    if(!rd) return;
    if(rd.stickerChecks) setStickerChecks(ptStickerKeys(rd.stickerChecks));
    if(rd.extraLabels) setExtraLabels(rd.extraLabels);
  },[]);
  function safeClose(){
    if(isDirty&&!window.confirm('You have unsaved changes. Leave without saving?')) return;
    try{localStorage.removeItem(draftKey);}catch(e){}
    onClose();
  }
  /* Snapshot lives in a ref, rebuilt every render, so the autosave always writes
     CURRENT values. Previously the snapshot was built inside the interval closure
     and the effect depended on a hand-maintained field list — any field missing
     from that list was captured stale, and because the interval was torn down and
     recreated on every keystroke it only ever fired after 30s of inactivity. The
     draft written could therefore be older than what the inspector had typed, and
     on a remount the form re-initialises from that draft — which is how a filled
     header came back blank on staging. */
  var snapRef=React.useRef(null);

  React.useEffect(function(){
    if(!isDirty) return;
    var timer=setInterval(function(){
      if(draftClosedRef.current) return; /* saved/discarded in another tab — never re-create it */
      /* ── localStorage snapshot (existing) ── */
      try{
        var snap=Object.assign({},snapRef.current,{ts:Date.now()});
        /* Never persist an empty draft over a real one — see dalosDraftHasContent. */
        if(!dalosDraftHasContent(snap)) return;
        localStorage.setItem(draftKey,JSON.stringify(snap));
      }catch(e){}
      /* ── Supabase save_drafts upsert (fire-and-forget) ── */
      try{
        var uid=props.currentUser&&(props.currentUser.id||props.currentUser.userId);
        if(uid&&draftIdRef.current){
          var _at=new Date().toISOString();
          var _q=draftRowLiveRef.current
            ? supabase.from('save_drafts').update({inspection_id:grpSessionId||null,snapshot:snap,last_autosaved_at:_at}).eq('id',draftIdRef.current).is('save_confirmed_at',null).select('id')
            : supabase.from('save_drafts').upsert({
            id:draftIdRef.current,
            user_id:uid,
            packhouse_id:packhouse.id||'',
            product_id:cropId||'grapes',
            inspection_id:grpSessionId||null,
            snapshot:snap,
            last_autosaved_at:_at
          },{onConflict:'id'}).select('id');
          autosaveInFlightRef.current=_q.then(function(r){
            if(r.error){
              console.warn('[DalOS] Autosave to Supabase failed:',r.error.message);
              setDraftSyncFailed(true);
            } else if(draftRowLiveRef.current&&!(r.data&&r.data.length)){
              /* the row is gone or confirmed: this draft was saved or discarded in another tab */
              draftClosedRef.current=true; setDraftClosedElsewhere(true);
              try{localStorage.removeItem(draftKey);}catch(e){}
              console.warn('[DalOS] Draft was saved or discarded in another tab — autosave stopped here');
            } else {
              draftRowLiveRef.current=true;
              var t=new Date();
              var ts=String(t.getHours()).padStart(2,'0')+':'+String(t.getMinutes()).padStart(2,'0');
              setDraftSavedAt(ts);
              setDraftSyncFailed(false);
              console.log('[DalOS] Autosave OK —',ts);
            }
          });
        }
      }catch(e){console.warn('[DalOS] Autosave error:',e);}
    },30000);
    return function(){clearInterval(timer);};
    /* Deps are intentionally just [isDirty]: the snapshot comes from snapRef, which
       is current on every render, so the interval no longer needs to be recreated
       when a field changes. It also means the timer actually fires every 30s while
       the inspector is typing, instead of being reset by each keystroke and only
       firing after 30s of stillness. */
  },[isDirty]);
  /* MOVED UP (was defined ~140 lines below): compute restoredDraft BEFORE _d so that
     _d — and every useState() default that reads _d — actually sees the recovered
     draft. Previously restoredDraft was declared later, so at this point it was
     undefined (var-hoisted), _d became {}, and fields like LOT restored blank. */
  /* Decided ONCE at mount. It used to be re-read from localStorage on every render, so after the first
     30s autosave a brand-new form suddenly showed "Draft recovered" (seen by all QA agents). */
  var _restoredDraftRef=React.useRef(undefined);
  var sDraftBanner=useState(true); var showDraftBanner=sDraftBanner[0]; var setShowDraftBanner=sDraftBanner[1];
  /* Discard a recovered draft for real (same as the orchards form, 339f8d2): delete the local copy, the
     save_drafts row it was restored from and this form's own autosave row; the listing then remounts the
     form — blank for a new lot, the saved values for an edit. Was: only reset the bags + the local copy. */
  function discardDraft(){
    if(!window.confirm('Discard this draft? Everything restored from it will be cleared.')) return;
    try{localStorage.removeItem(draftKey);}catch(e){}
    var _ids=[props.recoveryDraftId,draftIdRef.current].filter(function(id,i,a){return id&&a.indexOf(id)===i;});
    afterAutosave(function(){_ids.forEach(function(id){
      supabase.from('save_drafts').delete().eq('id',id).then(function(r){if(r.error)console.warn('[DalOS] Draft discard failed:',r.error.message);});
    });});
    if(props.onDiscardDraft){props.onDiscardDraft();return;}
    draftIdRef.current=(typeof crypto!=='undefined'&&crypto.randomUUID?crypto.randomUUID():(Math.random().toString(36).slice(2)+Math.random().toString(36).slice(2))); draftRowLiveRef.current=false;
    setPallets([newPallet(1)]);setShowDraftBanner(false);
  }
  if(_restoredDraftRef.current===undefined) _restoredDraftRef.current=(function(){
    if(props.recoveryDraft) return props.recoveryDraft;
    if(isEdit) return null;
    try{
      var raw=localStorage.getItem(draftKey);
      if(!raw) return props.reinspect||null;
      var d=JSON.parse(raw);
      if(!d.ts||Date.now()-d.ts>86400000){localStorage.removeItem(draftKey);return props.reinspect||null;}
      return d;
    }catch(e){return props.reinspect||null;}
  })()||null;
  var restoredDraft=_restoredDraftRef.current;
  var _d=restoredDraft||{};
  var sf=useState(batch?batch.date:(_d.date||new Date().toISOString().slice(0,10))); var date=sf[0]; var setDateRaw=sf[1];
  function setDate(v){setDateRaw(v);setIsDirty(true);}
  var sCat=useState(batch?batch.category||'':(_d.category||'')); var category=sCat[0]; var setCategory=sCat[1];  var sv=useState(batch?batch.variety:(_d.variety||'')); var variety=sv[0]; var setVariety=sv[1];
  var sVT=useState(batch?batch.varietyType||'single':(_d.varietyType||'single')); var varietyType=sVT[0]; var setVarietyType=sVT[1];
  var sCat2=useState(batch?batch.category2||'':(_d.category2||'')); var category2=sCat2[0]; var setCategory2=sCat2[1];
  var sV2=useState(batch?batch.variety2||'':(_d.variety2||'')); var variety2=sV2[0]; var setVariety2=sV2[1];
  var sc=useState(batch?batch.container:(_d.container||'')); var container=sc[0]; var setContainer=sc[1];
  var sl=useState(batch?batch.lot:(_d.lot||'')); var lot=sl[0]; var setLotRaw=sl[1];
  function setLot(v){setLotRaw(v);setIsDirty(true);}
  var scls=useState(batch?batch.cls:(_d.cls||'')); var cls=scls[0]; var setCls=scls[1];
  var scli=useState(batch?batch.client:(_d.client||'')); var client=scli[0]; var setClient=scli[1];
  var sco=useState(batch?batch.country:(_d.country||'')); var country=sco[0]; var setCountry=sco[1];
  var sfm=useState(batch?batch.farm:(_d.farm||'')); var farm=sfm[0]; var setFarm=sfm[1];
  var sPlot=useState(batch?batch.plot||'':(_d.plot||'')); var plot=sPlot[0]; var setPlot=sPlot[1];
  var sFarm2=useState(batch?batch.farm2||'':(_d.farm2||'')); var farm2=sFarm2[0]; var setFarm2=sFarm2[1];
  var sPlot2=useState(batch?batch.plot2||'':(_d.plot2||'')); var plot2=sPlot2[0]; var setPlot2=sPlot2[1];
  var sFarm3=useState(batch?batch.farm3||'':(_d.farm3||'')); var farm3=sFarm3[0]; var setFarm3=sFarm3[1];
  var sPlot3=useState(batch?batch.plot3||'':(_d.plot3||'')); var plot3=sPlot3[0]; var setPlot3=sPlot3[1];
  var sFarm4=useState(batch?batch.farm4||'':(_d.farm4||'')); var farm4=sFarm4[0]; var setFarm4=sFarm4[1];
  var sPlot4=useState(batch?batch.plot4||'':(_d.plot4||'')); var plot4=sPlot4[0]; var setPlot4=sPlot4[1];
  /* additional_farms: [{farmId:'uuid', farmName:'...', plot:'...'}, ...] */
  var sAddFarms=useState(batch?batch.additionalFarms||[]:(_d.additionalFarms||[])); var additionalFarms=sAddFarms[0]; var setAdditionalFarms=sAddFarms[1];
  var spk=useState(batch?batch.packing:(_d.packing||'')); var packing=spk[0]; var setPacking=spk[1];
  var slb=useState(batch?batch.labelling:(_d.labelling||('Ok'))); var labelling=slb[0]; var setLabelling=slb[1];
  var swx=useState(batch?batch.wax:(_d.wax||'')); var wax=swx[0]; var setWax=swx[1];
  /* a recovered NEW-inspection draft brings its header trace codes back too (was always reset to one empty code) */
  var strace=useState((function(){var r=normTC(batch&&batch.traceCodes?batch.traceCodes:(batch&&batch.traceCode?[batch.traceCode]:(_d.traceCodes||[])));return r.length?r:[{code:'',variety:null}];})()); var traceCodes=strace[0]; var setTraceCodes=strace[1];
  var sdec=useState(batch?batch.decision:(_d.decision||'')); var decision=sdec[0]; var setDecision=sdec[1];
  /* STILL SAMPLING: more samples come on following days, so the lot is saved with no decision (status 'Pending', no rejection
     email, nothing locked). Offered only while no decision was ever saved: the edit RPC keeps an old decision when a blank one
     is sent, so going back would leave status and decision disagreeing. */
  /* Reopened lots start UNTICKED on purpose (Tarek 2026-12-23): every edit must say again "still sampling" or decide. */
  var sStill=useState(!batch&&!!_d.still&&!_d.decision); var still=sStill[0]; var setStill=sStill[1];
  var decSavedRef=React.useRef(false),stillSavedRef=React.useRef(false);
  var stillAsk=!still&&!decision&&!!batch&&batch.status==='Pending'&&!batch.decision;
  /* form left open after a "still sampling" save: the next change asks again too */
  React.useEffect(function(){if(isDirty&&stillSavedRef.current){stillSavedRef.current=false;setStill(false);}},[isDirty]);
  function canStill(){return !decSavedRef.current&&(!batch||(batch.status==='Pending'&&!batch.decision));}
  /* Rejection flow (rejection.js; staging flag) — same hooks as the orchards form in vision.js */
  var sRejVal=useState(function(){return vrOn()?window.VisionReject.emptyValue():null;}); var rejVal=sRejVal[0]; var setRejVal=sRejVal[1];
  var sRejAsk=useState(false); var rejAsk=sRejAsk[0]; var setRejAsk=sRejAsk[1];
  var rejConfirmedRef=React.useRef(false); var rejPendingRef=React.useRef(null);
  /* locked decision (in review, or final): the form always holds the saved one, whatever a draft or an old page says */
  var lockDec=vrOn()&&batch?window.VisionReject.lockedDecision(batch):null;
  React.useEffect(function(){if(lockDec&&decision!==lockDec)setDecision(lockDec);},[lockDec,decision]);
  /* A board decision (SA / SR) and a pending escalation survive an inspector edit — only an A or R
     the inspector picks changes the status (was: anything but R saved as 'Accepted'). */
  function decisionStatus(){if(still&&!decision)return 'Pending';if(decision==='SA')return 'Special Accept';if(decision==='SR')return 'Special Reject';if(decision==='R'&&batch&&batch.status==='Escalated')return 'Escalated';return decision==='R'?'Rejected':'Accepted';}
  function decisionText(){return still&&!decision?'Still sampling':decision==='SA'?'Special Accept':decision==='SR'?'Special Reject':decision==='A'?'Accepted':decision==='R'?'Rejected':'\u2014';}
  /* Potatoes: extra SINGLE varieties (whole bags of another variety in the same lot) + lot outcome */
  var sXV=useState(batch&&batch.extraVarieties?batch.extraVarieties:(_d.extraVarieties||[])); var extraVarieties=sXV[0]; var setExtraVarieties=sXV[1];
  var sOut=useState(batch?(batch.outcome||''):(_d.outcome||'')); var outcome=sOut[0]; var setOutcome=sOut[1];
  /* potatoes: shipment type (container | vessel + truck); old lots fall back to parsing container_number */
  var _ptRef0=ptParseRef(batch?batch.container:(_d.container||''));
  var sTm=useState(batch?_ptRef0.mode:(_d.transportMode||_ptRef0.mode)); var transportMode=sTm[0]; var setTransportMode=sTm[1];
  var sVsl=useState(batch?_ptRef0.vessel:(_d.vessel||'')); var vessel=sVsl[0]; var setVessel=sVsl[1];
  var sLog=useState(_d.dataLoggers||(props.recoveryDraft||{}).dataLoggers||['']); var loggers=sLog[0]; var setLoggers=sLog[1];
  var sTrk=useState(batch?_ptRef0.truck:(_d.truckNo||'')); var truckNo=sTrk[0]; var setTruckNo=sTrk[1];
  var sVsOpts=useState([]); var vesselOpts=sVsOpts[0]; var setVesselOpts=sVsOpts[1];
  /* potatoes: packing location + harvest type (Tarek 2026-12-16). 'ok' only once the saved values were read, and only then are they sent */
  var sPkL=useState(_d.packLoc||(props.recoveryDraft||{}).packLoc||''); var packLoc=sPkL[0]; var setPackLoc=sPkL[1];
  var sHvT=useState(_d.harvestType||(props.recoveryDraft||{}).harvestType||''); var harvestType=sHvT[0]; var setHarvestType=sHvT[1];
  var sPhSt=useState('wait'); var ptPhState=sPhSt[0]; var setPtPhState=sPhSt[1];
  React.useEffect(function(){var alive=true,rd=props.recoveryDraft||{};
    ptFetchPackHarvest(isEdit&&batch?batch.id:'-').then(function(v){if(!alive)return;if(!v){setPtPhState('off');return;}
      if(isEdit){if(rd.packLoc===undefined)setPackLoc(v.packing_location||'');if(rd.harvestType===undefined)setHarvestType(v.harvest_type||'');if(rd.dataLoggers===undefined)setLoggers(ptLogIds(v.data_loggers).length?ptLogIds(v.data_loggers):['']);}
      setPtPhState('ok');});
    return function(){alive=false;};},[]);
  /* potatoes: 2nd inspection of an earlier one ({id,date,total,status,lot}) + why; recycled bags already saved */
  var sReO=useState(batch?null:(_d.reOf||null)); var reOf=sReO[0]; var setReOf=sReO[1];
  var sReR=useState(_d.reReason||''); var reReason=sReR[0]; var setReReason=sReR[1];
  var sReN=useState(_d.reNote||''); var reNote=sReN[0]; var setReNote=sReN[1];
  var sReNo=useState(''); var reNo=sReNo[0]; var setReNo=sReNo[1]; /* 'No' answered for this inspection */
  var sRcL=useState([]); var rcLog=sRcL[0]; var setRcLog=sRcL[1]; /* null = did not load */
  var sRcA=useState(null); var rcAsk=sRcA[0]; var setRcAsk=sRcA[1];
  var sRcO=useState({}); var rcOpen=sRcO[0]; var setRcOpen=sRcO[1];
  var ptLinksNow=ptUseLk(); var ptRepeatOn=ptLinksNow.state==='ok';
  React.useEffect(function(){if(ptLinksNow.state!=='ok')ptLkLoad();if(isEdit&&batch&&batch.id)ptLkLoad().then(function(){if(ptLk.rc[batch.id])return ptFetchRecycles(batch.id).then(setRcLog);});},[]);
  /* potatoes: SAVED bags removed in this edit, with reason + snapshot (written by the edit RPC) */
  var sRmB=useState(_d.removedBags||[]); var removedBags=sRmB[0]; var setRemovedBags=sRmB[1];
  var sRmAsk=useState(null); var rmAsk=sRmAsk[0]; var setRmAsk=sRmAsk[1];
  var sRmLog=useState([]); var rmLog=sRmLog[0]; var setRmLog=sRmLog[1];
  var sUMsg=useState(''); var undoMsg=sUMsg[0]; var setUndoMsg=sUMsg[1];
  var saveSentRef=React.useRef(false), undoBusyRef=React.useRef(false); /* a save was sent and not confirmed: it may have gone through */
  /* potatoes: last removed bag, so the inspector can undo a mis-tap ({pIdx,idx,row}) */
  var sPtUndo=useState(null); var ptUndo=sPtUndo[0]; var setPtUndo=sPtUndo[1];
  var ptUndoTimerRef=React.useRef(null);
  React.useEffect(function(){return function(){if(ptUndoTimerRef.current)clearTimeout(ptUndoTimerRef.current);};},[]);
  var sHL=useState(isEdit||!!_d.hdrLocked); var hdrLocked=sHL[0]; var setHdrLocked=sHL[1];
  /* The locked header uses pointerEvents:none, so clicks and typing are swallowed
     with no feedback — the fields still look editable. Inspectors (and I, twice
     while testing) type into a locked header, hit Save, and believe the change
     landed. This flag drives a transient "header is locked" hint when someone
     interacts with the locked block. */
  var sLockHint=useState(false); var lockHint=sLockHint[0]; var setLockHint=sLockHint[1];
  var lockHintTimerRef=React.useRef(null);
  function flashLockHint(){
    setLockHint(true);
    if(lockHintTimerRef.current) clearTimeout(lockHintTimerRef.current);
    lockHintTimerRef.current=setTimeout(function(){setLockHint(false);},6000);
  }
  React.useEffect(function(){return function(){if(lockHintTimerRef.current) clearTimeout(lockHintTimerRef.current);};},[]);
  var sGGN=useState(batch?batch.ggn||'':''); var ggn=sGGN[0]; var setGGN=sGGN[1];
  var sCC=useState(batch?batch.cartonColor||'':''); var cartonColor=sCC[0]; var setCartonColor=sCC[1];
  var sCCo=useState(batch?batch.cartonCompany||'':''); var cartonCompany=sCCo[0]; var setCartonCompany=sCCo[1];
  var sCCo2=useState(batch?batch.cartonCompany2||'':''); var cartonCompany2=sCCo2[0]; var setCartonCompany2=sCCo2[1];
  var sPHC=useState(batch?batch.phCode||'40.01.20.02/CIP':''); var phCode=sPHC[0]; var setPHCode=sPHC[1];
  var sFC=useState(batch?batch.farmCode||'':''); var farmCode=sFC[0]; var setFarmCode=sFC[1];
  var sNW=useState(batch?batch.netWt||'':''); var netWt=sNW[0]; var setNetWt=sNW[1];
  var sCT=useState(batch?batch.cartonType||'':''); var cartonType=sCT[0]; var setCartonType=sCT[1];
  var sImp=useState(batch?batch.importer||'':''); var importer=sImp[0]; var setImporter=sImp[1];
  var sIA=useState(batch?batch.importerAddr||'':''); var importerAddr=sIA[0]; var setImporterAddr=sIA[1];
  var sSI=useState(batch?batch.stickerImg||'':''); var stickerImg=sSI[0]; var setStickerImg=sSI[1];
  var sSIU=useState(false); var stickerUploading=sSIU[0]; var setStickerUploading=sSIU[1];
  /* Upload a sticker image file to Supabase Storage and return the public URL */
  function uploadStickerToStorage(file, inspectionId, callback) {
    setStickerUploading(true);
    if(vrOn()&&file&&!file.__vrDone){window.VisionReject.compress(file,window.VisionReject.STICKER).then(function(f){try{f.__vrDone=true;}catch(e){}uploadStickerToStorage(f,inspectionId,callback);});return;}
    var ext = (file.type||'').split('/')[1]||'jpg';
    ext = ext.replace('jpeg','jpg');
    /* Use inspectionId if available, otherwise a timestamp-based name */
    var name = (inspectionId||('sticker-'+Date.now())) + '.' + ext;
    supabase.storage.from('sticker-images').upload(name, file, {contentType:file.type, upsert:true})
      .then(function(res){
        setStickerUploading(false);
        if(res.error){ console.error('[DalOS] Sticker upload error:',res.error.message); return; }
        /* Cache-bust: the storage path is deterministic ({id}.ext) and upsert overwrites it,
           so re-uploads return an identical URL — the DB value wouldn't change and the
           browser/CDN would keep serving the cached OLD image. A per-upload version token
           gives a distinct URL each time so the new sticker persists AND displays fresh. */
        var url = supabase.storage.from('sticker-images').getPublicUrl(name).data.publicUrl + '?v=' + Date.now();
        callback(url);
      });
  }
  var sSC=useState(batch&&batch.stickerChecks?ptStickerKeys(batch.stickerChecks):{product:false,variety:false,size:false,phName:false,phCode:false,farmCode:false,packDate:false,netWt:false,trace:false,ggn:false,lot:false,importer:false,origin:false});
  var stickerChecks=sSC[0]; var setStickerChecks=sSC[1];
  /* pictures: {key,path,caption,url,status:'done'|'uploading'|'failed',saved}; state 'wait' until the saved list is read */
  var sPtPics=useState([]); var ptPics=sPtPics[0]; var setPtPics=sPtPics[1];
  var sPtPicsSt=useState('wait'); var ptPicsState=sPtPicsSt[0]; var setPtPicsState=sPtPicsSt[1];
  var sPtBox=useState(null); var ptBox=sPtBox[0]; var setPtBox=sPtBox[1];
  React.useEffect(function(){
    var alive=true,dr=restoredDraft&&Array.isArray(restoredDraft.pictures)?restoredDraft.pictures:null;
    ptFetchPics(isEdit&&batch?batch.id:'-').then(function(saved){if(!alive)return;
      if(saved===null){setPtPicsState('off');return;}
      var base=(dr||saved).map(function(p){return {key:ptRid(),path:p.path,caption:p.caption||'',url:'',status:'done',saved:saved.some(function(x){return x.path===p.path;})};});
      setPtPics(function(L){return base.concat(L);});setPtPicsState('ok');
      ptSignPics(base.map(function(p){return p.path;})).then(function(m){if(alive)setPtPics(function(L){return L.map(function(p){return !p.url&&m[p.path]?Object.assign({},p,{url:m[p.path]}):p;});});});
    });
    return function(){alive=false;};
  },[]);
  
  /* Lazy-load this inspection's label-sticker checklist on edit-open. Sticker checks are no
     longer bulk-loaded with the list (that was an 8-page fetch); we pull just this one
     inspection's rows here — a single uncapped .eq query, fast even on a weak connection.
     Skipped for new inspections and when a recovery draft is present (the draft's checklist
     takes priority and is applied by the recovery effect above). */
  /* EDIT-LOAD GUARD: the edit RPC overwrites outcome, extra varieties, vessel / truck, ticks and bags, so Save stays
     closed until every one of them was read. A failed read used to be saved back as empty. */
  var ptLdRef=React.useRef(null); if(!ptLdRef.current) ptLdRef.current=isEdit?{bags:'wait',head:'wait',ship:'wait',ticks:'wait'}:{};
  var ptLdMsg=React.useRef(false); /* our own message is on screen */
  var sLdN=useState(0); var ptLdTry=sLdN[0]; var setPtLdTry=sLdN[1];
  function ptLd(k,v){ptLdRef.current[k]=v;if(v==='fail'){ptLdMsg.current=true;setSaveStatus('error');setSaveErrMsg(PT_LD_FAIL);}
    else if(ptLdMsg.current&&Object.keys(ptLdRef.current).every(function(x){return ptLdRef.current[x]==='ok';})){ptLdMsg.current=false;setSaveStatus('idle');setSaveErrMsg('');}}
  function ptLdSkip(k){return ptLdRef.current[k]==='ok';}
  function ptLdBlock(){ /* true = do not save yet */
    var L=ptLdRef.current,ks=Object.keys(L).filter(function(k){return L[k]!=='ok';});if(!ks.length)return false;
    var bad=ks.filter(function(k){return L[k]==='fail';});
    ptLdMsg.current=true;setSaveStatus('error');setSaveErrMsg(bad.length?PT_LD_FAIL+' Loading it again now, tap Save in a moment.':'Still loading the saved inspection. Wait a moment, then tap Save.');
    if(bad.length){bad.forEach(function(k){L[k]='wait';});setPtLdTry(function(n){return n+1;});}
    return true;
  }
  React.useEffect(function(){
    if(!isEdit||!batch||!batch.id||ptLdSkip('ticks')) return;
    if(props.recoveryDraft){ptLd('ticks','ok');return;}
    supabase.from('inspection_sticker_checks').select('field_key,confirmed').eq('inspection_id',batch.id)
      .then(function(r){
        if(r.error||!r.data){ptLd('ticks','fail');return;}
        ptLd('ticks','ok');
        if(!r.data.length) return;
        setStickerChecks(function(prev){
          var sc=Object.assign({},prev);
          r.data.forEach(function(c){sc[c.field_key]=c.confirmed;});
          return ptStickerKeys(sc);
        });
      },function(){ptLd('ticks','fail');});
  },[ptLdTry]);
  var totalChecks=Object.keys(stickerChecks).length;
  var doneChecks=Object.values(stickerChecks).filter(Boolean).length;

  /* ── Unit identity confirmation (4 fields inspectors must review when pre-filling from LOT) ── */
  var sUC=useState({container:!batch,variety:!batch,cls:!batch,farm:!batch});
  var unitConfirmed=sUC[0]; var setUnitConfirmed=sUC[1];
  var sUCWarn=useState(false); var unitConfirmWarn=sUCWarn[0]; var setUnitConfirmWarn=sUCWarn[1];
  var sPreFilled=useState(false); var preFilled=sPreFilled[0]; var setPreFilled=sPreFilled[1];
  function allUnitConfirmed(){return unitConfirmed.container&&unitConfirmed.variety&&(true)&&unitConfirmed.farm;}
  function confirmUnit(k){setUnitConfirmed(function(prev){var n=Object.assign({},prev);n[k]=true;return n;});setUnitConfirmWarn(false);}
  function resetUnitConfirmed(){setUnitConfirmed({container:false,variety:false,cls:false,farm:false});setPreFilled(false);setUnitConfirmWarn(false);}

  /* Pre-fill all fields from most recent unit under same LOT */
  function prefillFromLot(lotVal){
    if(!lotVal||!lotVal.trim()||isEdit||reOf) return; /* a 2nd inspection already has its header */
    var existing=allBatches.filter(function(b){return (b.lot||'').trim()===lotVal.trim()&&b.packhouse===packhouse.id&&(b.crop||b.cropId||'citrus')===cropId;});
    if(existing.length===0) return;
    /* Sort by savedAt desc, fallback to date */
    var sorted=existing.slice().sort(function(a,b){
      var ta=a.savedAt||a.date||'';
      var tb=b.savedAt||b.date||'';
      return tb>ta?1:tb<ta?-1:0;
    });
    /* Prefer latest unit added by current user, fallback to latest in system */
    var currentUserId=props.currentUser&&(props.currentUser.id||props.currentUser.userId);
    var userUnits=currentUserId?sorted.filter(function(b){return b.createdBy===currentUserId;}):[];
    var src=userUnits.length>0?userUnits[0]:sorted[0];
    setContainer(src.container||'');
    {var _pr=ptParseRef(src.container);setTransportMode(_pr.mode);setVessel(_pr.vessel);setTruckNo(_pr.truck);if(_pr.mode==='vessel')setContainer('');
      if(src.id)supabase.from('inspections').select('transport_mode,vessel,truck_no').eq('id',src.id).single().then(function(r){if(r.error||!r.data||r.data.transport_mode!=='vessel')return;setTransportMode('vessel');setVessel(r.data.vessel||'');setTruckNo(r.data.truck_no||'');setContainer('');});
      if(src.id&&!src.extraVarieties)supabase.from('inspections').select('extra_varieties').eq('id',src.id).maybeSingle().then(function(r){var L=r.data&&r.data.extra_varieties;if(Array.isArray(L)&&L.length)setExtraVarieties(function(now){return now.length?now:L;});}); /* the listing row does not carry them */
      if(src.id)ptFetchPackHarvest(src.id).then(function(v){if(!v)return;if(v.packing_location)setPackLoc(v.packing_location);if(v.harvest_type)setHarvestType(v.harvest_type);});}
    setVariety(src.variety||'');
    setCls(src.cls||'');
    setFarm(src.farm||'');
    setPlot(src.plot||'');
    setFarm2(src.farm2||'');
    setPlot2(src.plot2||'');
    setFarm3(src.farm3||'');
    setPlot3(src.plot3||'');
    setFarm4(src.farm4||'');
    setPlot4(src.plot4||'');
    setAdditionalFarms(src.additionalFarms||[]);
    setExtraVarieties(src.extraVarieties||[]);
    setClient(src.client||'');
    setCountry(src.country||'');
    setWax(src.wax||'CR');
    setPacking(src.packing||'Ok');
    setLabelling(src.labelling||'Ok');
    setCartonType(src.cartonType||'');
    setTraceCodes((function(){var r=normTC(src.traceCodes||(src.traceCode?[src.traceCode]:[]));return r.length?r:[{code:'',variety:null}];})());
    setCartonColor(src.cartonColor||'');
    setCartonCompany(src.cartonCompany||'');
    setCartonCompany2(src.cartonCompany2||'');
    setGGN(src.ggn||'');
    setPHCode(src.phCode||'40.01.20.02/CIP');
    setFarmCode(src.farmCode||'');
    setNetWt(src.netWt||'');
    setImporter(src.importer||'');
    setImporterAddr(src.importerAddr||'');
    resetUnitConfirmed();
    setPreFilled(true);
  }
  var sNP=useState(false); var showNP=sNP[0]; var setShowNP=sNP[1];
  var sNPWarn=useState(false); var npWarn=sNPWarn[0]; var setNPWarn=sNPWarn[1];
  /* Hard-coded per-crop thresholds are only a FALLBACK: a non-zero DB default_threshold (what Admin → Config edits)
     wins. 0 in the DB means 'not set' (new defects are inserted with 0). */
  var thresholds=(config.defectThresholds||{})[cropId]||INITIAL_CONFIG.defectThresholds.citrus||{};
  var defSections=(function(){
    var ds=config.defectSections;
    if(!ds) return [];
    /* If it's a map (from DB loader), get the array for this product */
    if(!Array.isArray(ds)) return ds[cropId]||[];
    /* If it's already an array (old localStorage format), only use for citrus */
    {}
    return [];
  })();
  function emptyDefects(){var d={};defSections.forEach(function(sec){sec.items.forEach(function(i){d[i.key]='0';});});return d;}
  function nowTime(){var n=new Date();return String(n.getHours()).padStart(2,'0')+':'+String(n.getMinutes()).padStart(2,'0');}
  function newRow(palletNo){return {id:Date.now()+Math.random(),palletNo:palletNo,time:nowTime(),opDate:date||new Date().toISOString().slice(0,10),sampleSize:'',size:'',cartonWt:'',brix:'',brixV2:'',defects:emptyDefects(),pass:null,notes:'',extraFields:{package_type:'',size_grade:'',peat_g:'',sewing:'Ok'},sampleVariety:variety||'',showExtraFields:false};return {id:Date.now()+Math.random(),palletNo:palletNo,time:nowTime(),opDate:new Date().toISOString().slice(0,10),sampleSize:'',size:'',cartonWt:'',brix:'',brixV2:'',defects:emptyDefects(),pass:null,notes:'',extraFields:{so2:'',jiffy_pad:'',punnet_type:'',package_type:'',grape_size:'',temp_log:'',worker_id:'',pkg_mtl_wt:'',packDate:new Date().toISOString().slice(0,10)},sampleVariety:'',showExtraFields:false};}
  function newPallet(num,lbl,cont){return {palletId:Date.now()+Math.random(),palletNo:num,palletLabel:lbl||'',palletContainer:cont||'',palletTraceCodes:[],actualTraceCode:'',showActualTrace:false,rows:[newRow(num)]};}

  /* pallets: [{palletId, palletNo, rows:[{id,palletNo,time,size,cartonWt,brix,defects,notes}]}] */
  /* ── Draft restore — recover unsaved data after crash or failed save ── */
  /* (restoredDraft is computed earlier, just above _d) */
  /* initPallets: recoveryDraft takes priority over batch in edit mode when explicitly restoring */
  var initPallets=(props.recoveryDraft&&restoredDraft&&restoredDraft.pallets&&restoredDraft.pallets.length>0)
    ?restoredDraft.pallets
    :batch
    ?[{palletId:1,palletNo:1,rows:batch.samples&&batch.samples.length
        ?batch.samples.map(function(s,i){return Object.assign({},s,{id:s.id||i+1,palletNo:s.palletNo||1});})
        :[{id:1,palletNo:1,time:batch.time||nowTime(),size:batch.size||'48',cartonWt:String(batch.cartonWt||''),brix:String(batch.brix||''),defects:batch.defects||emptyDefects(),notes:batch.notes||''}]
      }]
    :(restoredDraft&&restoredDraft.pallets&&restoredDraft.pallets.length>0?restoredDraft.pallets:[newPallet(1)]);
  var sPallets=useState(initPallets); var pallets=sPallets[0]; var setPallets=sPallets[1];
  /* Assigned HERE, after every useState above, not up beside the effect: these are
     `var`s, so at the effect's position they are still hoisted-undefined and the
     snapshot would capture nothing. */
  snapRef.current={seasonId:config.activeSeasonId||null,lot:lot,date:date,variety:variety,category:category,varietyType:varietyType,variety2:variety2,category2:category2,client:client,country:country,farm:farm,farm2:farm2,farm3:farm3,farm4:farm4,additionalFarms:additionalFarms,plot:plot,plot2:plot2,plot3:plot3,plot4:plot4,container:container,cls:cls,wax:wax,packing:packing,labelling:labelling,cartonCompany:cartonCompany,cartonCompany2:cartonCompany2,cartonColor:cartonColor,pallets:pallets,decision:decision,still:still,
    traceCodes:traceCodes,ggn:ggn,phCode:phCode,farmCode:farmCode,netWt:netWt,
    importer:importer,importerAddr:importerAddr,stickerImg:stickerImg,
    extraLabels:extraLabels,hdrLocked:hdrLocked,stickerChecks:stickerChecks,
    cartonType:cartonType,grpSessionId:grpSessionId||null,extraVarieties:extraVarieties,outcome:outcome,transportMode:transportMode,vessel:vessel,truckNo:truckNo,removedBags:removedBags,reOf:reOf||undefined,reReason:reReason||undefined,reNote:reNote||undefined,packLoc:ptPhState==='ok'?packLoc:undefined,harvestType:ptPhState==='ok'?harvestType:undefined,dataLoggers:ptPhState==='ok'?loggers:undefined,
    pictures:ptPicsState==='ok'?ptPics.filter(function(p){return p.path;}).map(function(p){return {path:p.path,caption:p.caption};}):undefined};
  var sDeletedPallets=useState((isEdit&&props.recoveryDraft&&props.recoveryDraft.deletedPalletIds)||[]); var deletedPalletIds=sDeletedPallets[0]; var setDeletedPalletIds=sDeletedPallets[1];
  snapRef.current.deletedPalletIds=deletedPalletIds;
  /* LOST-REPLY GUARD: a draft remembers when its form was opened (= inspections.draft_started_at). A restored one may already
     have reached the server, so its next Save looks for that inspection first. The completion timer still starts now. */
  var formTimerRef=React.useRef(new Date());
  var openedRef=React.useRef(false); if(!openedRef.current){openedRef.current=true;var _op=!isEdit&&(_d.saveTried||(props.recoveryDraft||{}).saveTried);
    if(_op&&!isNaN(Date.parse(_op))){formOpenedAtRef.current=new Date(_op);if(!SENT_SAVES[_op])SENT_SAVES[_op]=Promise.resolve();}}
  snapRef.current.saveTried=isEdit?undefined:formOpenedAtRef.current.toISOString();
  var sActivePallet=useState(0); var activePalletIdx=sActivePallet[0]; var setActivePalletIdx=sActivePallet[1];
  var sExp=useState(null); var expandedRow=sExp[0]; var setExpandedRow=sExp[1];
  /* pfTried: tracks rows where P/F was clicked while fields were incomplete — triggers red highlights */
  var sPFT=useState({}); var pfTried=sPFT[0]; var setPFTried=sPFT[1];
  /* ── Grapes-specific state ── */
  var sGrpPopup=useState(null); var grpPopup=sGrpPopup[0]; var setGrpPopup=sGrpPopup[1];
  var sGrpMove=useState(null); var grpMoveModal=sGrpMove[0]; var setGrpMoveModal=sGrpMove[1];
  /* Animation state for pallet move swipe */
  var sAnimPallet=useState(null); var animatingPalletId=sAnimPallet[0]; var setAnimatingPalletId=sAnimPallet[1];
  var sArrivePallet=useState(null); var arrivingPalletId=sArrivePallet[0]; var setArrivingPalletId=sArrivePallet[1];
  /* Pallet labels for other sessions — loaded lazily when move modal opens */
  var sSessionPallets=useState({}); var sessionPallets=sSessionPallets[0]; var setSessionPallets=sSessionPallets[1];
  var sPalletsLoaded=useState(false); var palletsLoaded=sPalletsLoaded[0]; var setPalletsLoaded=sPalletsLoaded[1];
  
  var sGrpMoveSearch=useState(''); var grpMoveSearch=sGrpMoveSearch[0]; var setGrpMoveSearch=sGrpMoveSearch[1];
  /* Grapes session ID — stable for lifetime of this form instance */
  var sGrpSession=useState(null);
  /* a rejected lot number used again: same goods or different goods? (rejection.js) */
  var rep=vrOn()&&window.VisionReject.useRepeat?window.VisionReject.useRepeat({cropId:cropId,packhouseId:packhouse&&packhouse.id,seasonId:config.activeSeasonId,lot:lot,traces:traceCodes,inspId:batch?batch.id:(sGrpSession[0]||null),onDirty:function(){setIsDirty(true);}}):null;
  var grpSessionId=(function(){
    if(sGrpSession[0]) return sGrpSession[0]; /* locked session id — all crops */
    if(batch&&batch.id) return batch.id; /* editing an existing inspection (any crop) — use its id (needed for citrus pallet move) */
    return '';
    var prod=(config.products||[]).find(function(p){return p.id==='grapes';})||{inspection_prefix:'GR'};
    var prefix=prod.inspection_prefix||'GR';
    var ph=(packhouse&&packhouse.initials)||'XX';
    var dt=new Date();
    var dateStr=dt.getFullYear()+String(dt.getMonth()+1).padStart(2,'0')+String(dt.getDate()).padStart(2,'0');
    var id=prefix+'-'+ph+'-'+dateStr+'-'+String(Math.floor(100+Math.random()*899)).padStart(3,'0');
    sGrpSession[1](id);
    return id;
  })();

  /* potatoes: outcome + extra single varieties are not in the listing view — read them from the inspection on edit-open */
  React.useEffect(function(){
    if((!isEdit)||!batch||!batch.id||ptLdSkip('head')) return;
    if(props.recoveryDraft){ptLd('head','ok');return;}
    supabase.from('inspections').select('outcome,extra_varieties').eq('id',batch.id).single().then(function(r){
      if(r.error||!r.data){ptLd('head','fail');return;}
      ptLd('head','ok');
      if(r.data.outcome) setOutcome(r.data.outcome);
      if(Array.isArray(r.data.extra_varieties)&&r.data.extra_varieties.length) setExtraVarieties(function(L){return r.data.extra_varieties.concat(L.filter(function(v){return v&&r.data.extra_varieties.indexOf(v)<0;}));}); /* merged with the bags' varieties: either load can finish last */
    },function(){ptLd('head','fail');});
  },[ptLdTry]);
  React.useEffect(function(){
    if((!isEdit)||!batch||!batch.id||ptLdSkip('ship')) return;
    ptFetchRemovals(batch.id).then(setRmLog);
    if(props.recoveryDraft){ptLd('ship','ok');return;}
    supabase.from('inspections').select('transport_mode,vessel,truck_no').eq('id',batch.id).single().then(function(r){
      if(r.error||!r.data){ptLd('ship','fail');return;}
      ptLd('ship','ok');
      if(!r.data.transport_mode) return;
      setTransportMode(r.data.transport_mode);
      if(r.data.transport_mode==='vessel'){setVessel(r.data.vessel||'');setTruckNo(r.data.truck_no||'');setContainer('');}
      else setTruckNo(r.data.truck_no||'');
    },function(){ptLd('ship','fail');});
  },[ptLdTry]);
  /* vessel name suggestions: vessels already used on potato lots */
  React.useEffect(function(){
    supabase.from('inspections').select('vessel').eq('product_id','potatoes').not('vessel','is',null).order('created_at',{ascending:false}).limit(300).then(function(r){
      if(r.error||!r.data) return;var o=[];r.data.forEach(function(x){var v=(x.vessel||'').trim();if(v&&o.indexOf(v)<0)o.push(v);});setVesselOpts(o);
    });
  },[]);
  /* Load sample rows + defect readings from DB when editing */
  React.useEffect(function(){
    if(!isEdit||!batch||!batch.id||ptLdSkip('bags')) return;
    supabase.from('pallets').select('*').eq('inspection_id',batch.id).order('pallet_number')
      .then(function(pr){
        if(pr.error||!pr.data){ptLd('bags','fail');return;}
        if(pr.data.length===0){ptLd('bags','ok');return;}
        var palletIds=pr.data.map(function(p){return p.id;});
        supabase.from('sample_rows').select('*,sample_defect_readings(value,defects(key))')
          .in('pallet_id',palletIds).order('sample_number')
          .then(function(sr){
            /* NOTE: do NOT early-return when sr.data is empty — a pallet with
               no sample rows yet is still a valid pallet that should be shown */
            if(sr.error||!sr.data){ptLd('bags','fail');return;}
            ptLd('bags','ok');
            var srData=sr.data||[];
            var newPallets=pr.data.map(function(pal){
              var palRows=srData.filter(function(row){return row.pallet_id===pal.id;});
              var rows=palRows.map(function(row){
                var def=emptyDefects();
                (row.sample_defect_readings||[]).forEach(function(dr){
                  if(dr.defects&&dr.defects.key) def[dr.defects.key]=String(dr.value||0);
                });
                return {
                  id:row.id,palletNo:pal.pallet_number,
                  time:row.time||nowTime(),opDate:row.op_date||new Date().toISOString().slice(0,10),sampleSize:String(row.sample_size||''),size:String(row.size||''),
                  cartonWt:String(row.carton_weight||''),brix:String(row.brix||''),brixV2:String(row.brix_v2||''),
                  defects:def,notes:row.notes||'',
                  pass:row.sample_result===true?true:row.sample_result===false?false:null,
                  extraFields:row.extra_fields||{},
                  sampleVariety:row.sample_variety_text||(function(){var v1=(config.varietiesIdToName&&row.sample_variety_id&&config.varietiesIdToName[row.sample_variety_id])||'';var v2=(config.varietiesIdToName&&row.sample_variety2_id&&config.varietiesIdToName[row.sample_variety2_id])||'';return v2?v1+' / '+v2:v1;})()||(config.varietiesIdToName&&row.sample_variety_id&&config.varietiesIdToName[row.sample_variety_id])||''
                };
              });
              var isGrapes=(props.cropId||cropId||'').toLowerCase()==='grapes';
              var isMangoLd=(props.cropId||cropId||'').toLowerCase()==='mango';
              /* Citrus & pomegranate also use the per-pallet container + trace model —
                 they must restore those on edit-load, else edit-save clears them.
                 (palletLabel stays gated: citrus/pom use system pallet numbers via palletNo.) */
              var isTraceModelLd=(isGrapes||isMangoLd||(props.cropId||cropId||'').toLowerCase()==='citrus'||(props.cropId||cropId||'').toLowerCase()==='pomegranate');
              return {
                palletId:pal.id,
                palletNo:pal.pallet_number,
                palletLabel:(isGrapes||isMangoLd)?(pal.pallet_number||''):'',
                palletContainer:isTraceModelLd?(pal.container_number||''):'',
                palletTraceCodes:isTraceModelLd?(pal.trace_codes||[]):[],
                palletCartonCompany:pal.carton_company||'',
                actualTraceCode:pal.actual_trace_code||'',
                showActualTrace:false,
                rows:rows.length?rows:[newRow(pal.pallet_number)]
              };
            });
            /* restoring a draft: the draft's pallets are already on screen — loading the saved ones over them lost
               every unsaved pallet/bag value (Tarek 2026-12-16) */
            if(props.recoveryDraft&&(props.recoveryDraft.pallets||[]).length){console.log('[DalOS] Draft restored — saved pallets not loaded over it');return;}
            if(newPallets.length>0){setPallets(newPallets);setActivePalletIdx(0);
              if((!props.recoveryDraft)){var _xv=[];newPallets.forEach(function(p){(p.rows||[]).forEach(function(r){var v=(r.sampleVariety||'').trim();if(v&&v!==batch.variety&&v!==batch.variety2&&_xv.indexOf(v)<0)_xv.push(v);});});if(_xv.length)setExtraVarieties(function(L){return L.concat(_xv.filter(function(v){return L.indexOf(v)<0;}));});}
              /* Repair header/pallet trace-code desync: merge any trace code assigned to a
                 pallet but missing from the session (header) list, so the Trace Codes card
                 shows EVERY code actually in use (not just the header subset) and the next
                 save re-syncs the header. Prevents "codes on pallets the card doesn't show"
                 and "added codes not reflecting after reload". No-op for crops with no
                 pallet trace codes. */
              setTraceCodes(function(prev){
                var out=(prev||[]).slice(); var seen={};
                out.forEach(function(tc){var c=(typeof tc==='string'?tc:(tc&&tc.code)||'').trim();if(c)seen[c]=1;});
                newPallets.forEach(function(p){(p.palletTraceCodes||[]).forEach(function(c){
                  var code=(typeof c==='string'?c:(c&&c.code)||'').trim();
                  if(code&&!seen[code]){seen[code]=1;out.push({code:code,variety:null});}
                });});
                var real=out.filter(function(tc){return (typeof tc==='string'?tc:(tc&&tc.code)||'').trim();});
                return real.length?real:out;
              });
            }
            console.log('[DalOS] Loaded',newPallets.length,'pallets for edit');
          }).then(null,function(e){console.error('[DalOS] Load edit samples error:',e);ptLd('bags','fail');});
      })
      .then(null,function(e){console.error('[DalOS] Load edit samples error:',e);ptLd('bags','fail');});
  },[ptLdTry]);

  /* derived: all rows across all pallets (for averages, totals, save) */
  var allRows=pallets.reduce(function(acc,p){return acc.concat(p.rows);},[]);
  var sSaved=useState(false); var savedLot=sSaved[0]; var setSavedLot=sSaved[1];
  var sSavedId=useState(''); var savedInspId=sSavedId[0]; var setSavedInspId=sSavedId[1];
  /* Extra label stickers — each: {img:'', checks:{}} */
  var sExtraLabels=useState(batch&&batch.extraLabels?batch.extraLabels:[]);
  var extraLabels=sExtraLabels[0]; var setExtraLabels=sExtraLabels[1];
  snapRef.current.extraLabels=extraLabels; /* declared after the snapshot above, so it was always saved empty */
  
  function addExtraLabel(){if(extraLabels.length>=1) return;markDirty();setExtraLabels(function(prev){return prev.concat([{img:'',checks:{}}]);});}
  function toggleCheck(k){markDirty();setStickerChecks(function(prev){var n=Object.assign({},prev);n[k]=!n[k];return n;});}
  function removeExtraLabel(idx){markDirty();setExtraLabels(function(prev){return prev.filter(function(_,i){return i!==idx;});});}
  function setExtraLabelImg(idx,v){markDirty();setExtraLabels(function(prev){return prev.map(function(l,i){return i!==idx?l:Object.assign({},l,{img:v});});});}
  function toggleExtraLabelCheck(idx,key){markDirty();setExtraLabels(function(prev){return prev.map(function(l,i){if(i!==idx)return l;var c=Object.assign({},l.checks);c[key]=!c[key];return Object.assign({},l,{checks:c});});});}
  var sSaving=useState(false); var isSaving=sSaving[0]; var setIsSaving=sSaving[1];
  var sSavePending=useState(false); var savePending=sSavePending[0]; var setSavePending=sSavePending[1];
  var sSaveFailed=useState(null); var saveFailed=sSaveFailed[0]; var setSaveFailed=sSaveFailed[1];
  var sValidErr=useState([]); var validErrs=sValidErr[0]; var setValidErrs=sValidErr[1];
  /* Connection status — online/offline/reconnecting */
  var sOnline=useState(typeof navigator!=='undefined'?navigator.onLine:true); var isOnline=sOnline[0]; var setIsOnline=sOnline[1];
  var sReconn=useState(false); var isReconnecting=sReconn[0]; var setIsReconnecting=sReconn[1];
  var reconnTimerRef=React.useRef(null);
  React.useEffect(function(){
    function handleOffline(){
      setIsOnline(false);
      setIsReconnecting(false);
      if(reconnTimerRef.current) clearTimeout(reconnTimerRef.current);
    }
    function handleOnline(){
      setIsReconnecting(true);
      /* Brief "reconnecting" state (1.5s) before showing green — confirms connection is stable */
      if(reconnTimerRef.current) clearTimeout(reconnTimerRef.current);
      reconnTimerRef.current=setTimeout(function(){setIsOnline(true);setIsReconnecting(false);},1500);
    }
    window.addEventListener('offline',handleOffline);
    window.addEventListener('online',handleOnline);
    return function(){
      window.removeEventListener('offline',handleOffline);
      window.removeEventListener('online',handleOnline);
      if(reconnTimerRef.current) clearTimeout(reconnTimerRef.current);
    };
  },[]);
  /* Save UX states: idle | saving | saved | error  */
  var sSaveStatus=useState('idle'); var saveStatus=sSaveStatus[0]; var setSaveStatus=sSaveStatus[1];
  var sSaveErr=useState(''); var saveErrMsg=sSaveErr[0]; var setSaveErrMsg=sSaveErr[1];
  var sSavedAt=useState(''); var savedAtTime=sSavedAt[0]; var setSavedAtTime=sSavedAt[1];
  var saveWatchdogRef=React.useRef(null);
  var pdfLibLoadedRef=React.useRef(false);
  /* Optimistic lock — store the updated_at timestamp when form was loaded.
     On save we assert this hasn't changed. If another device saved first,
     we get 0 rows updated and show a clear conflict error. */
  var loadedVersionRef=React.useRef(isEdit&&batch?batch.savedAt:null);
  /* save conflict: what the inspection looked like when opened (to list what others changed) + the open question */
  var conflBaseRef=React.useRef(null); var dirtyNowRef=React.useRef(false); dirtyNowRef.current=isDirty;
  var sConfl=useState(null); var confl=sConfl[0]; var setConfl=sConfl[1]; var conflIdRef=React.useRef(batch?batch.id:null);
  React.useEffect(function(){
    if(!isEdit||!batch||!batch.id) return; var alive=true;
    conflictSnap(batch.id).then(function(b){
      if(!alive||!b) return; conflBaseRef.current=b;
      /* the list was out of date when Edit was tapped: open the current version before anything is typed */
      if(!sameVersion(b.updated_at,loadedVersionRef.current)&&Date.parse(b.updated_at)>(Date.parse(loadedVersionRef.current||'')||0)&&!dirtyNowRef.current&&!props.recoveryDraft&&!restoredDraft&&props.onReopenLatest) props.onReopenLatest(batch.id,b.updated_at);
    },function(){});
    return function(){alive=false;};
  },[]);
  function conflictPanel(isBag){
    return confl&&ce(ConflictAsk,{id:confl.id,base:conflBaseRef.current,loaded:loadedVersionRef.current,config:config,isBag:isBag,meId:props.currentUser&&(props.currentUser.id||props.currentUser.userId),
      onClose:function(){setConfl(null);},
      onLoad:function(cur){try{localStorage.removeItem(draftKey);}catch(e){}dalosClearConflicts(confl.id);props.onReopenLatest&&props.onReopenLatest(confl.id,cur.updated_at);},
      onKeep:function(cur){ /* their explicit choice, for the version they were just shown: a newer one asks again */
        dalosClearConflicts(confl.id);delete DALOS_LAST_DISPATCH[confl.id];
        loadedVersionRef.current=cur.updated_at;conflBaseRef.current=cur;setConfl(null);setSaveStatus('idle');setSaveErrMsg('');
        seasonConfirmedRef.current=true;handleSave();}});
  }

  /* every reason the lot cannot be saved yet — used by Save and, after a blocked save, to keep the red bar current */
  function ptSaveErrs(){
    var errs=[];
    /* LOT is optional on potatoes (Tarek 2026-12-16) */
    if(rep) rep.problems().forEach(function(e){errs.push(e);});
    /* Citrus pallet numbers are system-assigned ({inspection_id}-{n}) on save —
       nothing to validate here (no typed label). */
    if(transportMode==='vessel'&&!vessel.trim())errs.push('Vessel Name');
    if(!variety.trim()) errs.push('Variety');
    (function(){var no=[],gt=[];allRows.forEach(function(r,i){var t=ptDefKgSum(r),w=ptNum((r.extraFields||{}).sample_kg);if(t>0&&!w)no.push('B'+(i+1));else if(w&&t>w)gt.push('B'+(i+1));});
      if(no.length) errs.push('Sample weight (kg) on '+no.join(', ')+' — needed to calculate the defect %');
      if(gt.length) errs.push('Defect kg is more than the sample weight on '+gt.join(', '));
      if(ptPics.some(function(p){return p.status==='uploading';})) errs.push('Pictures — wait for the upload to finish');
      if(ptPics.some(function(p){return p.status==='failed';})) errs.push('Pictures — retry or remove the ones that did not upload');})();
    if(rcWait.length) errs.push('New sample of the recycled bag'+(rcWait.length>1?'s ':' ')+rcWait.join(', ')+' \u2014 enter it, or press Undo on the bag');
    if(reOf&&!reReason) errs.push('Second inspection \u2014 choose the reason');
    if(reOf&&date&&reOf.date&&date<reOf.date) errs.push('Date \u2014 a second inspection cannot be before the first ('+reOf.date+')');
    if(!decision&&!(still&&canStill())) errs.push('Decision \u2014 tick Still sampling, or choose Accept or Reject');
    var _rejId=batch?batch.id:(sGrpSession[0]||null);
    var _needRej=vrOn()&&window.VisionReject.needsPanel(_rejId?{id:_rejId}:null,decision);
    if(_needRej) window.VisionReject.panelErrors(rejVal,'potatoes').forEach(function(e){errs.push(e);});
    /* Line clearance must be answered explicitly — unanswered items used to be saved as 'Compliant'. */
    if((varietyType==='mixed')&&!variety2) errs.push('Variety 2');
    {
      var _F=ptHeaderFarms(),_T1=ptTraceOpts('v1'),_T2=ptTraceOpts('v2'),_bad=[],_what={};
      allRows.forEach(function(r,ri){var ef=r.extraFields||{},hit=false;
        function chk(v,list,lbl){if(v&&list.indexOf(v)<0){hit=true;_what[lbl]=1;}}
        chk(ef.sampleFarm,_F,'farm');if(ef.sampleFarm&&_F.indexOf(ef.sampleFarm)>=0)chk(ef.samplePlot,ptPivotsFor(ef.sampleFarm),'pivot');
        chk(ef.sampleTrace,_T1,'trace code');
        if(ptIsMixed){chk(ef.sampleFarm2,_F,'farm');if(ef.sampleFarm2&&_F.indexOf(ef.sampleFarm2)>=0)chk(ef.samplePlot2,ptPivotsFor(ef.sampleFarm2),'pivot');chk(ef.sampleTrace2,_T2,'trace code');}
        else chk(r.sampleVariety,ptVarietyOpts,'variety');
        if(hit)_bad.push('B'+(ri+1));});
      if(_bad.length) errs.push((_bad.length>1?'Bags ':'Bag ')+_bad.join(', ')+': '+Object.keys(_what).join(' / ')+' no longer in the header \u2014 pick again or add it back');
      var _pf=[];allRows.forEach(function(r,ri){if(r.pass!==true&&r.pass!==false)_pf.push('B'+(ri+1));});
      _pf=_pf.filter(function(x){return rcWait.indexOf(x)<0;});if(_pf.length) errs.push('Mark PASS or FAIL on '+(_pf.length>1?'bags ':'bag ')+_pf.join(', '));
    }
    {}
    /* ── DUPLICATE PALLET LABEL BLOCK (session-scoped, all products) ──────────
       Two pallets with the same number get merged by the (inspection_id,
       pallet_number) de-dup, silently dropping one pallet's samples. Hard-block
       the save until labels are unique. Only considers pallets that actually
       have a label (blank-label handling stays with the grapes label rule). */
    var _palletPfx=(packhouse&&(packhouse.palletPrefix||packhouse.pallet_prefix))||''; /* mapped key is palletPrefix (L16219); must compose exactly like buildMangoSavePayload */
    var _seen={}, _dupLabels=[], _dupFirstIdx=-1;
    pallets.forEach(function(p,idx){
      var raw=(p.palletLabel||'').trim();
      if(!raw) return;
      var composed=(_palletPfx&&!raw.startsWith(_palletPfx))?_palletPfx+raw:raw;
      if(_seen[composed]!==undefined){
        if(_dupLabels.indexOf(composed)<0) _dupLabels.push(composed);
        if(_dupFirstIdx<0) _dupFirstIdx=idx;
      } else {
        _seen[composed]=idx;
      }
    });
    if(_dupLabels.length>0){
      errs.push('Duplicate pallet number'+(_dupLabels.length>1?'s':'')+': '+_dupLabels.join(', ')+' \u2014 give each pallet its own number');
      window.__dupFirstIdx=_dupFirstIdx;
    } else { window.__dupFirstIdx=-1; }
    return {errs:errs,needRej:_needRej};
  }
  React.useEffect(function(){if(!validErrs.length)return;
    var kind=function(e){return e.replace(/^Bags /,'Bag ').slice(0,9);},had={},now;validErrs.forEach(function(e){had[kind(e)]=1;});
    try{now=ptSaveErrs().errs.filter(function(e){return had[kind(e)];});}catch(e){return;}
    if(now.join('|')!==validErrs.join('|'))setValidErrs(now);});
  function handleSave(){
    if(isSaving) return; /* prevent double-save */
    /* If pre-filled from LOT and inspector hasn't confirmed identity fields, warn once */
    if(preFilled&&!allUnitConfirmed()&&!unitConfirmWarn){setUnitConfirmWarn(true);return;}
    if(ptLdBlock()) return;
    var _chk=ptSaveErrs(),errs=_chk.errs,_needRej=_chk.needRej;
    setValidErrs(errs);
    if(errs.length>0){
      /* Scroll to first invalid field + flash red ring */
      try {
        var fieldKeyMap={'Line clearance \u2014 mark every item Compliant or Non-Compliant':'clearance','LOT No':'lot','Variety':'variety','Decision \u2014 tick Still sampling, or choose Accept or Reject':'decision','Pallet label required for all pallets (e.g. P-4471)':'__pallet__','All trace codes must be assigned V1, V2 or Both in a mixed variety session':'traceCodes'};
        var isDupErr=errs[0].indexOf('Duplicate pallet number')===0;
        var isStaleBag=/^Bags? B\d/.test(errs[0])||errs[0].indexOf('Mark PASS or FAIL')===0;
        var firstKey=isDupErr?'__dup__':isStaleBag?'__stale__':(errs[0].indexOf('Rejection')===0?'rejection':errs[0].indexOf(' was rejected before ')>0?'repeat':(fieldKeyMap[errs[0]]||''));
        if(firstKey){
          var el=null;
          if(firstKey==='__stale__'){
            el=[].slice.call(document.querySelectorAll(errs[0].indexOf('Mark PASS')===0?'[data-pf-missing="true"]':'select[aria-invalid="true"]')).filter(function(x){return x.offsetParent!==null;})[0]||null;
          } else if(firstKey==='__dup__'){
            /* Scroll to the first colliding pallet label */
            var di=(typeof window.__dupFirstIdx==='number')?window.__dupFirstIdx:-1;
            if(di>=0) el=document.querySelector('[data-field="palletLabel-'+di+'"]');
          } else if(firstKey==='__pallet__'){
            /* Scroll to the first pallet with an empty label specifically */
            var emptyIdx=pallets.findIndex(function(p){return !(p.palletLabel||'').trim();});
            if(emptyIdx>=0) el=document.querySelector('[data-field="palletLabel-'+emptyIdx+'"]');
          } else {
            el=document.querySelector('[data-field="'+firstKey+'"]');
          }
          if(el){
            el.scrollIntoView({behavior:'smooth',block:'center'});
            el.classList.add('dalos-field-error-wrap');
            setTimeout(function(){el.classList.remove('dalos-field-error-wrap');},3500);
          } else {
            /* Fall back to scrolling to the validation banner */
            var banner=document.querySelector('[data-validation-banner]');
            if(banner) banner.scrollIntoView({behavior:'smooth',block:'start'});
          }
        }
      } catch(e){ /* DOM access shouldn't block validation */ }
      return;
    }
    if(_needRej&&!rejConfirmedRef.current){setRejAsk(true);return;}
    /* Season guard — saving into a season that isn't the current active one prompts once.
       (Saves follow the VIEWED season; this catches an accidental wrong-season save.) */
    var _vSeasonId=config.activeSeasonId,_aSeasonId=config.trueActiveSeasonId;
    if(_vSeasonId&&_aSeasonId&&_vSeasonId!==_aSeasonId&&!seasonConfirmedRef.current){
      var _vName=((config.seasons||[]).find(function(s){return s.id===_vSeasonId;})||{}).name||'';
      var _aName=((config.seasons||[]).find(function(s){return s.id===_aSeasonId;})||{}).name||'';
      setSeasonConfirm({viewed:_vName,active:_aName});
      return;
    }
    seasonConfirmedRef.current=false;
    rejConfirmedRef.current=false;
    rejPendingRef.current=_needRej?rejVal:null;
    var defSectionsForSave=(function(){var ds=config.defectSections;if(!ds)return [];if(!Array.isArray(ds))return ds[cropId]||[];return ds;})();
    var defectAvgs={};
    defSectionsForSave.forEach(function(sec){sec.items.forEach(function(d){defectAvgs[d.key]=avgDefect(d.key);});});
    var newBatch={
      id:batch?batch.id:(grpSessionId?grpSessionId:function(){var prod=(config.products||[]).find(function(p){return p.id===cropId;})||{prefix:'CT'};return (prod.inspection_prefix||prod.prefix||'CT')+'-'+new Date().getFullYear()+'-'+String(Math.floor(1000+Math.random()*8999)).padStart(4,'0');}()),
      loadedVersion:loadedVersionRef.current||null,
      date:date,lot:(lot||'').trim(),container:ptShipRef(),transportMode:transportMode,vessel:vessel.trim(),truckNo:truckNo.trim(),packLoc:ptPhState==='ok'?packLoc:undefined,harvestType:ptPhState==='ok'?harvestType:undefined,dataLoggers:ptPhState==='ok'?loggers:undefined,removedBags:removedBags,recycledBags:rcPayload(),reOf:reOf?reOf.id:null,reReason:reReason,reNote:reNote.trim(),pictures:ptPicsState==='ok'?ptPics.filter(function(p){return p.path;}).map(function(p){return {path:p.path,caption:(p.caption||'').trim()||null};}):undefined,variety:variety,variety2:variety2,varietyType:varietyType,category:category,category2:category2,cls:cls,
      season:config.activeSeason||'2025/26',
      client:client,
      fcKeep:batch?(batch.client||''):'',
      country:country,
      farm:farm,
      plot:plot,
      farm2:farm2,
      plot2:plot2,
      farm3:farm3,
      plot3:plot3,
      farm4:farm4,
      plot4:plot4,
      additionalFarms:additionalFarms,
      packhouse:packhouse.id,crop:cropId,palletPrefix:packhouse.palletPrefix||'',
      brix:avgField('brix')||0,cartonWt:avgField('cartonWt')||0,wax:wax,
      packing:packing,labelling:labelling,traceCodes:traceCodes,traceCode:traceCodes.map(function(tc){return typeof tc==='string'?tc:(tc&&tc.code)||'';}).filter(Boolean).join(','),ggn:ggn,phCode:phCode,
      farmCode:farmCode,netWt:netWt,cartonType:cartonType,cartonColor:cartonColor,cartonCompany:cartonCompany,cartonCompany2:cartonCompany2,importer:importer,importerAddr:importerAddr,stickerImg:stickerImg,stickerChecks:stickerChecks,extraLabels:extraLabels,
      decision:decision,status:decisionStatus(),
      totalDefect:avgTotal,hasCrit:hasCrit,defects:defectAvgs,
      time:allRows[0]?allRows[0].time:'',size:allRows[0]?allRows[0].size:'',
      notes:allRows.map(function(r){return r.notes;}).filter(Boolean).join('; '),
      hasClientReport:0,clientTotal:null,clientDecision:'',claimedValue:0,gap:null,
      clearance:({}),
      extraVarieties:(extraVarieties||[]).filter(Boolean),
      outcome:(outcome||''),
      /* Explicit, user-confirmed pallet deletions (citrus/pomegranate atomic edit).
         The edit RPC deletes ONLY these ids — never by absence from the payload. */
      deletedPalletIds:deletedPalletIds||[],
      /* Audit timing — for draft_started_at + completion_minutes (only used on new inserts) */
      formOpenedAt:formOpenedAtRef.current,timerStart:formTimerRef.current,
      /* DB-ready structure: pallets with their sample rows */
      /* Pallet trace chips are limited to codes still in the header list (a renamed/removed header code
         used to linger on pallets — GR-DUMMY-0101 TS-7102). */
      pallets:pallets.map(function(p){var _hdr={};(traceCodes||[]).forEach(function(tc){var c=typeof tc==='string'?tc:(tc&&tc.code)||'';if(c.trim())_hdr[c.trim()]=1;});return {palletId:p.palletId,palletNo:p.palletNo,palletLabel:p.palletLabel||'',palletContainer:p.palletContainer||'',palletTraceCodes:(p.palletTraceCodes||[]).filter(function(c){var cc=typeof c==='string'?c:(c&&c.code)||'';return !!_hdr[cc.trim()];}),palletCartonCompany:p.palletCartonCompany||'',actualTraceCode:p.actualTraceCode||'',rows:p.rows.map(ptSaveRow)};}),
      /* flat samples for backward compat (client QC matching) */
      samples:allRows.map(function(r){return Object.assign({},r);})
    };
    /* For new grapes inspections: switch to pending confirmation screen immediately
       so the user sees progress and can't navigate away mid-save. */
    if(!isEdit) setSavePending(true);
    setIsSaving(true);
    setSaveStatus('saving');
    setSaveErrMsg('');
    /* ── Pre-save token check ─────────────────────────────────────────────
       Use getUser() rather than getSession() — getUser() makes an actual
       server round-trip to validate the JWT, whereas getSession() only reads
       localStorage and can return a stale/expired token without refreshing.
       This prevents RLS violations caused by silent JWT expiry. */
    supabase.auth.getUser().then(function(userCheck){
      if(!userCheck.data||!userCheck.data.user){
        setSavePending(false);
        setSaveStatus('error');
        setSaveErrMsg('Your session has expired. Please sign in again.');
        setIsSaving(false);
        return;
      }
      /* rejected lot number used again: the answer goes first, so an accepted result can never slip past the reviewers */
      if(rep) rep.before().then(function(stop){if(!stop){_doSave(newBatch);return;}
        setSavePending(false);setSaveFailed(null);setSaveStatus('error');setSaveErrMsg(stop);setIsSaving(false);
        try{var el=document.querySelector('[data-field="repeat"]');if(el)el.scrollIntoView({behavior:'smooth',block:'center'});}catch(e){}});
      else _doSave(newBatch);
    });
  }
  function _doSave(newBatch){
    saveSentRef.current=true;setUndoMsg('');
    /* Watchdog — surface stuck saves so they don't fail silently. 15s should
       cover slow networks; production saves typically resolve in <2s. */
    if(saveWatchdogRef.current) clearTimeout(saveWatchdogRef.current);
    saveWatchdogRef.current=setTimeout(function(){
      setSaveStatus('error');
      setSaveErrMsg('Save is taking longer than expected. Open the console (F12) to check for errors, or try saving again.');
      setIsSaving(false);
    },15000);
    var saveCallback=function(err, realId){
      if(saveWatchdogRef.current){clearTimeout(saveWatchdogRef.current);saveWatchdogRef.current=null;}
      /* Recoverable integrity abort: return straight to the FILLED form (not the
         failure screen) with an inline banner so the inspector just taps Save
         again. Form state + autosave draft are intact — no data loss. */
      if(typeof err==='string'&&err.indexOf('RETRY:')===0){
        setSavePending(false);
        setSaveFailed(null);
        setSaveStatus('error');
        setSaveErrMsg(err.slice(6));
        setIsSaving(false);
        return;
      }
      if(err==='CONFLICT'){
        /* Another device saved this inspection first. The lock version is deliberately NOT refreshed here: doing that let a
           second tap overwrite the other device's work. The person chooses in ConflictAsk. */
        if(isEdit&&batch&&removedBags.length){var _lv=Date.parse(newBatch.loadedVersion||'')||0;ptFetchRemovals(batch.id).then(function(log){ /* an earlier try may have gone through: never log the same removal twice */
          setRmLog(log);setRemovedBags(function(L){return (L||[]).filter(function(x){return !log.some(function(g){return g.sid&&g.sid===x.sample_row_id&&g.label===x.label&&g.reason===x.reason&&(Date.parse(g.at)||0)>=_lv;});});});});}
        conflIdRef.current=(isEdit&&batch&&batch.id)||realId||newBatch.id;
        setSavePending(false);setSaveFailed(null);
        setSaveStatus('error');
        setSaveErrMsg('Not saved: this inspection was changed on another device after you opened it.');
        setIsSaving(false);
        if(conflIdRef.current) setConfl({id:conflIdRef.current});
        return;
      }
      if(err){
        if(!isEdit){
          setSavePending(false);
          setSaveFailed(typeof err==='string'?err:('Save failed: '+(err.message||'unknown error')));
          setIsSaving(false);
          return;
        }
        setSaveStatus('error');
        setSaveErrMsg(typeof err==='string'?err:('Save failed: '+(err.message||'unknown error')));
        setIsSaving(false);
        return;
      }
      /* Lock grpSessionId to the real DB ID so subsequent saves in the same
         grapes session correctly go through isEditMode=true instead of
         creating a duplicate inspection row. */
      if(!isEdit&&realId&&sGrpSession[0]!==realId){
        sGrpSession[1](realId);
      }
      /* Show the real DB-assigned session ID on the confirmation screen */
      if(!isEdit&&realId){
        /* saved: whatever is typed next in this form ("Add another unit") is a different inspection */
        loadedVersionRef.current=null;
        formOpenedAtRef.current=new Date();formTimerRef.current=new Date();
        setSavePending(false);
        setSavedInspId(realId);
        setSavedLot((newBatch.lot||realId));
      }
      var ts=new Date();
      setSavedAtTime(String(ts.getHours()).padStart(2,'0')+':'+String(ts.getMinutes()).padStart(2,'0'));
      setSaveStatus('saved');saveSentRef.current=false;if(isEdit&&newBatch.decision)decSavedRef.current=true;if(isEdit&&!newBatch.decision)stillSavedRef.current=true;
      if(isEdit&&batch&&batch.id){setRemovedBags([]);ptFetchRemovals(batch.id).then(setRmLog);} /* logged by the RPC — never re-send */
      try{if(rep)rep.saved(newBatch.decision);}catch(e){}
      try{var _rp=rejPendingRef.current;rejPendingRef.current=null;var _rid=realId||(batch&&batch.id);
        if(_rp&&_rid&&vrOn()) window.VisionReject.submitAfterSave(_rid,_rp).then(function(res){if(res&&!res.error)setRejVal(window.VisionReject.emptyValue());});}catch(e){console.warn('[Reject] submit hook',e);}
      setIsDirty(false); /* stop autosave from re-creating the draft after cleanup */
      /* Broadcast to other tabs so their listing refreshes automatically */
      try{
        var bc=new BroadcastChannel('dalos_saves');
        bc.postMessage({type:'session_saved',id:realId,packhouse:packhouse.id,crop:cropId});
        bc.close();
      }catch(e){}
      /* Keep the STORED avg_* / has_critical in step with the saved rows (they went stale on edit and
         Tableau/exports read them). The atomic RPCs already do this server-side; this covers the legacy
         grapes path. Fire-and-forget — never blocks or fails a save. */
      try{ if(realId) supabase.rpc('refresh_inspection_stored_aggregates',{p_id:realId}).then(function(){},function(){}); }catch(e){}
      /* Delete the Supabase draft — real save succeeded, no recovery needed.
         Strategy: stamp save_confirmed_at FIRST (immediate, prevents banner re-appearing
         even if delete fails), then delete. If delete fails, retry once after 3s. */
      try{
        if(draftIdRef.current){
          var _did=draftIdRef.current;
          var _now=new Date().toISOString();
          /* the next unit in this form starts a fresh draft row */
          draftIdRef.current=(typeof crypto!=='undefined'&&crypto.randomUUID?crypto.randomUUID():(Math.random().toString(36).slice(2)+Math.random().toString(36).slice(2))); draftRowLiveRef.current=false;
          /* Step 1: stamp confirmed — query excludes confirmed rows so banner won't reappear
             (after any in-flight autosave lands, so it can't re-create the row behind the delete) */
          afterAutosave(function(){supabase.from('save_drafts').update({save_confirmed_at:_now}).eq('id',_did).then(function(){
            /* Step 2: delete — retry once on failure */
            supabase.from('save_drafts').delete().eq('id',_did).then(function(r){
              if(r.error){
                console.warn('[DalOS] Draft delete failed, retrying in 3s:',r.error.message);
                setTimeout(function(){
                  supabase.from('save_drafts').delete().eq('id',_did).then(function(){});
                },3000);
              } else {
                console.log('[DalOS] Draft cleaned up after save');
              }
            });
          });});
          /* Clear sessionStorage key so next form gets a fresh draftId */
          try{
            var suffix=isEdit&&batch?('_edit_'+batch.id):('_new_'+_reK+(config.activeSeasonId||'')+'_'+tabId);
            sessionStorage.removeItem('dalos_draftid_'+(packhouse.id||'')+'_'+(cropId||'grapes')+suffix);
          }catch(e){}
        }
        localStorage.removeItem(draftKey);
      }catch(e){}
      /* Update loadedVersionRef so if form is reopened immediately the timestamp is fresh */
      if(isEdit&&realId){
        supabase.from('inspections').select('updated_at').eq('id',realId).single().then(function(r){
          if(r.data&&r.data.updated_at) loadedVersionRef.current=r.data.updated_at;
        });
      }
      /* Edit mode: keep isSaving=true during 1.8s so user can't double-save */
      if(isEdit){
        /* citrus/pom: the atomic edit RPC already deleted these (deleted_pallet_ids) inside its transaction —
           don't run a second, non-atomic delete. Grapes (legacy) and mango still rely on this path. */
        if(deletedPalletIds&&deletedPalletIds.length>0){
          var toDelete=deletedPalletIds.slice();
          setDeletedPalletIds([]);
          supabase.from('sample_rows').delete().in('pallet_id',toDelete)
            .then(function(){return supabase.from('pallets').delete().in('id',toDelete);})
            .then(function(r){if(r&&r.error)console.error('[DalOS] pallet delete error:',r.error.message);
              else console.log('[DalOS] Deleted',toDelete.length,'pallet(s) from DB');
              /* refresh the stored aggregates AFTER the removed pallets' rows are gone (the post-save refresh
                 ran before this delete and kept the removed pallet's samples/critical — GR-DUMMY-0102) */
              try{ supabase.rpc('refresh_inspection_stored_aggregates',{p_id:realId}).then(function(){},function(){}); }catch(e){}});
        }
        {}
        setTimeout(function(){setIsSaving(false);setSaveStatus('idle');onClose();},1800);
      } else {
        setIsSaving(false);
      }
    };
    if(props.onAddBatch) props.onAddBatch(newBatch, saveCallback);
    /* Confirmation is shown from saveCallback for ALL crops once the server
       confirms — never before, so a failed save can no longer display
       "Unit saved". The pending screen covers the in-flight window. */
  }

  /* ── PDF Report Generation ── */
  function generatePDF(mode){
    var alreadyLoaded=!!(window.jspdf&&window.jspdf.jsPDF);
    function doBuild(){
      try{
        buildPDF(mode);
      }catch(e){
        console.error('[DalOS] PDF error:',e);
        alert('PDF generation failed:\n'+e.message+'\n\nPlease try again or contact support.');
        pdfLibLoadedRef.current='loaded'; /* reset so next click retries */
      }
    }
    if(alreadyLoaded){doBuild();return;}
    if(pdfLibLoadedRef.current==='loading') return;
    pdfLibLoadedRef.current='loading';
    var s1=document.createElement('script');
    s1.src='https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';
    s1.onerror=function(){
      pdfLibLoadedRef.current=false; /* reset so user can retry */
      alert('Could not load PDF library. Please check your internet connection and try again.');
    };
    s1.onload=function(){
      var s2=document.createElement('script');
      s2.src='https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.6.0/jspdf.plugin.autotable.min.js';
      s2.onerror=function(){
        pdfLibLoadedRef.current=false;
        alert('Could not load PDF table library. Please check your internet connection and try again.');
      };
      s2.onload=function(){pdfLibLoadedRef.current='loaded';doBuild();};
      document.head.appendChild(s2);
    };
    document.head.appendChild(s1);
  }

  function buildPDF(mode){
    var jsPDF=window.jspdf.jsPDF;
    var isClient=(mode==='client');
    var doc=new jsPDF({orientation:isClient?'portrait':'landscape',unit:'mm',format:'a4'});
    var pw=doc.internal.pageSize.getWidth();
    var ph=doc.internal.pageSize.getHeight();
    var mg=14;
    var cw=pw-mg*2;
    var y=0;
    var GREEN=[43,92,63];var WHITE=[255,255,255];var LTGRAY=[248,250,248];var MDGRAY=[110,110,110];var DKGRAY=[30,30,30];var RED=[163,45,45];var LGRN=[59,109,17];
    var sessionId=isEdit&&batch?batch.id:(savedLot||grpSessionId||'Draft');
    var SLABELS={product:'Product',variety:'Variety',cls:'Class',phName:'Packhouse',phCode:'PH code',farmCode:'Farm code',packDate:'Packing date',netWt:'Net weight',trace:'Trace code',ggn:'GGN',lot:'LOT No',importer:'Imported by',origin:'Country of origin'};
    {}
    function addPageIfNeeded(needed){if(y+needed>ph-14){doc.addPage();drawHeader();}}
    function drawHeader(){
      doc.setFillColor(43,92,63);
      doc.rect(0,0,pw,18,'F');
      doc.setTextColor(255,255,255);
      doc.setFontSize(13);doc.setFont('helvetica','bold');
      doc.text(isClient?'Export Inspection Report':'Internal Inspection Record',mg,7);
      doc.setFontSize(8);doc.setFont('helvetica','normal');
      doc.text((packhouse.name||'KZ Packhouse')+'  ·  '+({'grapes':'Grapes','citrus':'Citrus','mango':'Mango','pomegranate':'Pomegranate','potatoes':'Potatoes'}[cropId]||cropId)+'  ·  '+(date||''),mg,12.5);
      doc.text(isClient?'Client Report':'Internal Record  —  CONFIDENTIAL',mg,16.5);
      doc.setFontSize(9);doc.setFont('helvetica','bold');
      doc.text(sessionId,pw-mg,8,{align:'right'});
      doc.setFontSize(7.5);doc.setFont('helvetica','normal');
      doc.text(isClient?'':'Inspector: '+((props.currentUser&&(props.currentUser.name||(typeof props.currentUser==='string'?props.currentUser:'')))||config.currentUser||'—'),pw-mg,13,{align:'right'});
      y=22;
    }
    function secHead(title){
      addPageIfNeeded(12);
      y+=2;
      doc.setFontSize(7.5);doc.setFont('helvetica','bold');doc.setTextColor(110,110,110);
      doc.text(title.toUpperCase(),mg,y);
      doc.setDrawColor(210,210,210);doc.line(mg+doc.getTextWidth(title.toUpperCase())+2,y,mg+cw,y);
      y+=5;
    }
    function kvRow(pairs){
      addPageIfNeeded(10);
      var colW=cw/pairs.length;var maxLines=1;
      pairs.forEach(function(p,i){
        var x=mg+i*colW;
        doc.setFontSize(7);doc.setFont('helvetica','normal');doc.setTextColor(110,110,110);doc.text(String(p[0]||''),x,y);
        /* wrap each value inside its own column (long values overlapped the next column / ran off the page) */
        doc.setFontSize(9);doc.setFont('helvetica','bold');doc.setTextColor(30,30,30);
        var lines=doc.splitTextToSize(String(p[1]||'—'),colW-3).slice(0,4);
        lines.forEach(function(ln,li){doc.text(ln,x,y+4.5+li*4);});
        if(lines.length>maxLines)maxLines=lines.length;
      });
      y+=10+(maxLines-1)*4;
    }
    
    
    function drawFooter(){
      doc.setFillColor(244,244,244);doc.rect(0,ph-10,pw,10,'F');
      doc.setFontSize(7);doc.setFont('helvetica','normal');doc.setTextColor(130,130,130);
      doc.text('DaltexCorp  ·  vision@daltexcorp.com',mg,ph-4.5);
      doc.text((isClient?'':'CONFIDENTIAL  ·  ')+'Generated by DalOS Vision  ·  '+new Date().toLocaleDateString('en-GB'),pw-mg,ph-4.5,{align:'right'});
    }

    drawHeader();

    /* ── POTATOES PDF (client + internal) — lot + sampled bags, no pallets ── */
    function ptPdfBody(){
      var vtxt=varietyType==='mixed'&&variety2?(variety+' + '+variety2+' (mixed)'):[variety].concat(extraVarieties||[]).filter(Boolean).join(', ');
      var farmsTxt=(function(){var o=[];[[farm,plot],[farm2,plot2],[farm3,plot3],[farm4,plot4]].forEach(function(fp){if(fp[0]&&fp[0]!=='__selecting__'&&fp[0]!=='__other__')o.push(fp[0]+(fp[1]?' '+fp[1]:''));});(additionalFarms||[]).forEach(function(af){if(af.farmName)o.push(af.farmName+(af.plot?' '+af.plot:''));});return o.join(', ');})();
      secHead('Lot details');
      kvRow([['LOT No',lot],transportMode==='vessel'?['Vessel',(vessel||'—')+(truckNo?'  ·  Truck '+truckNo:'')]:['Container',(container||'—')+(truckNo?'  ·  Truck '+truckNo:'')],['Client',client],['Destination',country]]);
      kvRow([['Varieties',vtxt],['Farms · pivots',farmsTxt||'—'],['Client sticker',labelling||'—'],['Date',date]]);
      if(!isClient) kvRow([['Trace codes',traceCodes.map(function(tc){return typeof tc==='string'?tc:(tc&&tc.code)||'';}).filter(Boolean).join(', ')||'—'],['Outcome',outcome||'—'],['Inspector',(props.currentUser&&props.currentUser.name)||'—'],['Completion',(batch&&batch.completionMinutes!=null&&batch.completionMinutes!=='')?(batch.completionMinutes+' min'):(isEdit?'—':Math.max(0,Math.round((Date.now()-formOpenedAtRef.current.getTime())/60000))+' min')]]);
      if(!isClient&&(packLoc||harvestType)) kvRow([['Packing location',ptPhName(PT_PACK_LOC,packLoc)||'—'],['Harvest type',ptPhName(PT_HARVEST,harvestType)||'—'],['',' '],['',' ']]);
      if(ptLogIds(loggers).length) kvRow([[ptLogIds(loggers).length>1?'Data logger IDs':'Data logger ID',ptLogIds(loggers).join('  ·  ')]]);
      var _up=!isClient&&batch&&ptLk.of[batch.id];if(_up){var _f=allBatches.filter(function(b){return b.id===_up;})[0]||{},_n=ptChain(batch.id).indexOf(batch.id)+1,_w=ptLk.why[batch.id]||{};
        kvRow([['Inspection',ptOrd(_n)+' inspection of these goods'],['Before',_up+(_f.date?'  ·  '+_f.date:'')],['Result before',_f.date?(+_f.totalDefect||0).toFixed(2)+'%  ·  '+_f.status:'—'],['Reason',(ptReason(PT_RE_ALL,_w.reason)||'—')+(_w.note?' — '+_w.note:'')]]);}
      secHead('Quality summary');
      var cards=[['Total rots',ptRots.toFixed(2)+'%'],['Total skin',ptSkin.toFixed(2)+'%'],['Grand total',avgTotal.toFixed(2)+'%'],['Grade',ptLotGrade+(ptMoth?' · moth':'')],['Decision',decisionText()]];
      var sw=cw/cards.length;
      cards.forEach(function(c,i){var sx=mg+i*sw;doc.setFillColor(244,248,244);doc.roundedRect(sx,y,sw-2,14,2,2,'F');
        doc.setFontSize(7);doc.setFont('helvetica','normal');doc.setTextColor(110,110,110);doc.text(c[0],sx+3,y+5);
        doc.setFontSize(11);doc.setFont('helvetica','bold');doc.setTextColor.apply(doc,i===4?(still&&!decision?DKGRAY:decision==='A'?LGRN:RED):(i===3&&ptLotGrade==='C'?RED:DKGRAY));doc.text(c[1],sx+3,y+12);});
      y+=18;
      secHead('Sampled bags ('+allRows.length+')');
      var head=isClient?['Bag','Variety','Farm','Pivot','Bag type','Size','Bag kg','Rots','Skin','Size%','Total%']
                       :['Bag','Date','Variety','Farm','Pivot','Trace','Bag type','Size','Sample kg','Bag kg','Actual Bag kg','Peat kg','Sand kg','Sand %','Sewing','Rots','Skin','Size%','Total%','P/F'];
      var body=allRows.map(function(r,ri){var ef=r.extraFields||{};var R=ptRowSec(r,'Rots'),S=ptRowSec(r,'Skin'),Z=ptRowSec(r,'Size');
        var vv=ptIsMixed?(variety+' / '+variety2):(r.sampleVariety||variety||'');
        var fm=ptIsMixed?((ef.sampleFarm||'—')+' / '+(ef.sampleFarm2||'—')):(ef.sampleFarm||'');
        var pv=ptIsMixed?((ef.samplePlot||'—')+' / '+(ef.samplePlot2||'—')):(ef.samplePlot||'');
        var tr=ptIsMixed?((ef.sampleTrace||'—')+' / '+(ef.sampleTrace2||'—')):(ef.sampleTrace||'');
        var t=(R+S+Z).toFixed(2);
        return isClient?['B'+(ri+1),vv,fm,pv,ef.package_type||'',ef.size_grade||'',r.cartonWt||'',R.toFixed(2),S.toFixed(2),Z.toFixed(2),t]
                       :['B'+(ri+1),(r.opDate||'').slice(5),vv,fm,pv,tr,ef.package_type||'',ef.size_grade||'',ef.sample_kg||'',r.cartonWt||'',ef.actual_bag_kg||'',ptPeatKg(ef),ef.sand_kg||'',(ptNum(ef.sand_kg)&&ptNum(ef.actual_bag_kg))?ptKgPct(ef.sand_kg,ef.actual_bag_kg).toFixed(2):'',ef.sewing||'',R.toFixed(2),S.toFixed(2),Z.toFixed(2),t,r.pass===true?'P':r.pass===false?'F':''];});
      doc.autoTable({startY:y,head:[head],body:body,margin:{left:mg,right:mg},headStyles:{fillColor:GREEN,textColor:WHITE,fontSize:7,fontStyle:'bold',cellPadding:2},bodyStyles:{fontSize:isClient?8:7,cellPadding:1.8},theme:'grid',tableLineColor:[220,220,220],tableLineWidth:0.1,columnStyles:(function(){var o={};o[head.length-(isClient?1:2)]={fontStyle:'bold'};return o;})()});
      y=doc.lastAutoTable.finalY+6;
      var _rr=[];if(!isClient)allRows.forEach(function(r,ri){rcAll(r).forEach(function(o){var q=o.row,ef=q.extraFields||{},kg=ef.defect_kg||{},dl=[];
        defSections.forEach(function(sec){sec.items.forEach(function(d){var p=parseFloat((q.defects||{})[d.key])||0;if(p>0)dl.push(d.en+(parseFloat(kg[d.key])>0?' '+kg[d.key]+' kg':'')+' ('+p.toFixed(2)+'%)');});});
        _rr.push(['B'+(ri+1),ptRmWhen(o.at),ptReason(PT_RC_REASONS,o.reason)+(o.note?' — '+o.note:''),ef.sample_kg||'',q.cartonWt||'',ef.sand_kg||''].concat(['Rots','Skin','Size'].map(function(k){return ptSecSum(q.defects,defSections,k).toFixed(2);})).concat([rcTot(q).toFixed(2),q.pass===true?'P':q.pass===false?'F':'',dl.join(', ')]));});});
      if(_rr.length){addPageIfNeeded(20);secHead('Recycled bags — original sample, before recycling');
        doc.autoTable({startY:y,head:[['Bag','Recycled','Reason','Sample kg','Bag kg','Sand kg','Rots','Skin','Size%','Total%','P/F','Defects found']],body:_rr,margin:{left:mg,right:mg},headStyles:{fillColor:[120,120,112],textColor:WHITE,fontSize:7,fontStyle:'bold',cellPadding:2},bodyStyles:{fontSize:7,cellPadding:1.8},theme:'grid',tableLineColor:[220,220,220],tableLineWidth:0.1});y=doc.lastAutoTable.finalY+6;}
      /* non-zero defects, lot average */
      var defRows=[];defSections.forEach(function(sec){sec.items.forEach(function(d){var v=avgDefectRaw(d.key);if(v>0)defRows.push([sec.section,d.en+(d.ar?'  '+d.ar:''),v.toFixed(2)+'%']);});});
      if(defRows.length){addPageIfNeeded(20);secHead('Defects found (lot average)');
        doc.autoTable({startY:y,head:[['Section','Defect','Lot avg']],body:defRows.map(function(r){return [r[0],r[1].split('  ')[0],r[2]];}),margin:{left:mg,right:mg},headStyles:{fillColor:GREEN,textColor:WHITE,fontSize:7},bodyStyles:{fontSize:8,cellPadding:1.8},theme:'grid'});
        y=doc.lastAutoTable.finalY+6;}
      if(!isClient){var nts=allRows.map(function(r,ri){return r.notes?('B'+(ri+1)+': '+r.notes):'';}).filter(Boolean);if(nts.length){addPageIfNeeded(14);secHead('Notes');kvRow([['Bag notes',nts.join('  ·  ')]]);}}
    }

    {
      ptPdfBody();
    }

    drawFooter();
    var fname=String(sessionId||'Draft').replace(/-/g,'_')+'_'+(isClient?'Client':'Internal')+'_'+(date||'').replace(/-/g,'')+'.pdf';
    doc.save(fname);
  }
  var initCl={c0:'',c1:'',c2:'',c3:''};
  if(batch&&batch.clearance) initCl=batch.clearance;
  var scl=useState(initCl); var clearance=scl[0]; var setClearance=scl[1];

  /* pallet + row helpers */
  function addRowToPallet(pIdx){setPallets(function(prev){return prev.map(function(p,i){if(i!==pIdx)return p;var nr=newRow(p.palletNo);
    /* potatoes: a new bag starts from the previous bag (usually the same bag type, size, variety, farm/pivot/trace) */
    {var last=p.rows[p.rows.length-1];if(last){var le=last.extraFields||{};nr.sampleVariety=last.sampleVariety||nr.sampleVariety;nr.opDate=last.opDate||nr.opDate;nr.extraFields=Object.assign({},nr.extraFields,{package_type:le.package_type||'',size_grade:le.size_grade||'',sampleFarm:le.sampleFarm||'',samplePlot:le.samplePlot||'',sampleFarm2:le.sampleFarm2||'',samplePlot2:le.samplePlot2||'',sampleTrace:le.sampleTrace||'',sampleTrace2:le.sampleTrace2||''});}}
    return Object.assign({},p,{rows:p.rows.concat([nr])});});});setIsDirty(true);
    /* the table scrolls inside itself when long: bring the new bag into view */
    setTimeout(function(){var t=document.querySelectorAll('.sample-table-desktop')[pIdx];if(t&&t.scrollHeight>t.clientHeight)t.scrollTop=t.scrollHeight;},60);}
  function updateRowField(pIdx,rId,field,val){setIsDirty(true);setPallets(function(prev){return prev.map(function(p,i){if(i!==pIdx)return p;return Object.assign({},p,{rows:p.rows.map(function(r){if(r.id!==rId)return r;var o=Object.assign({},r);o[field]=val;return o;})});});});}
  function updateRowDefect(pIdx,rId,key,val){setIsDirty(true);setPallets(function(prev){return prev.map(function(p,i){if(i!==pIdx)return p;return Object.assign({},p,{rows:p.rows.map(function(r){if(r.id!==rId)return r;return Object.assign({},r,{defects:Object.assign({},r.defects,function(){var o={};o[key]=val;return o;}())});})});});});}
  
  function ptUndoRemove(){var u=ptUndo;if(!u)return;setIsDirty(true);setPallets(function(prev){return prev.map(function(p,i){if(i!==u.pIdx)return p;var rows=p.rows.filter(function(r){return r.id!==u.placeholderId;});rows.splice(Math.min(u.idx,rows.length),0,u.row);return Object.assign({},p,{rows:rows});});});setPtUndo(null);if(ptUndoTimerRef.current)clearTimeout(ptUndoTimerRef.current);}
  /* the shipment reference stored in container_number */
  function ptShipRef(){if(transportMode==='vessel'){var v=vessel.trim(),t=truckNo.trim();return v?(t?v+' / '+t:v):'';}return container;}
  function ptRowSnap(row){var ef=row.extraFields||{};
    return {variety:ptIsMixed?(variety+' / '+variety2):(row.sampleVariety||variety||''),farm:ef.sampleFarm||'',pivot:ef.samplePlot||'',trace:ef.sampleTrace||'',bag_type:ef.package_type||'',size:ef.size_grade||'',kg:row.cartonWt||'',
      rots:+ptRowSec(row,'Rots').toFixed(2),skin:+ptRowSec(row,'Skin').toFixed(2),critical:defSections.some(function(sec){return sec.items.some(function(d){return d.sev==='Critical'&&(parseFloat(row.defects[d.key])||0)>0;});}),pass:row.pass===true?true:row.pass===false?false:null};}
  /* a bag that came from the DB has its uuid as id (new bags get a number) */
  function ptIsSavedBag(row){return isEdit&&row&&typeof row.id==='string'&&/^[0-9a-f-]{36}$/i.test(row.id);}
  function ptConfirmRemove(reason,note){var a=rmAsk;if(!a)return;setRmAsk(null);
    setRemovedBags(function(prev){return prev.concat([{sample_row_id:a.row.id,label:a.label,reason:reason,note:note,snapshot:a.snapshot,pIdx:a.pIdx,idx:a.idx,row:a.row}]);});
    setIsDirty(true);
    setPallets(function(prev){return prev.map(function(p,i){if(i!==a.pIdx)return p;var nr=p.rows.filter(function(r){return r.id!==a.row.id;});return Object.assign({},p,{rows:nr.length?nr:[newRow(p.palletNo)]});});});}
  /* Undo of a recycle / removal after a save that got no answer: ask the server first. If it is already logged, undoing it here
     would leave a wrong history line. isLogged() -> Promise<{error}|{hit}>; a restored draft may come from such a save too. */
  function ptUndoChecked(isLogged,undo,onSaved){
    if(!saveSentRef.current&&!restoredDraft&&!props.recoveryDraft){undo();return;}
    if(undoBusyRef.current)return;undoBusyRef.current=true;setUndoMsg('Checking if this was already saved\u2026');
    Promise.race([isLogged(),new Promise(function(ok){setTimeout(function(){ok({error:1});},10000);})]).catch(function(){return {error:1};}).then(function(x){
      undoBusyRef.current=false;
      if(x.error){setUndoMsg('Not undone: no connection, so we can\u2019t tell if it was already saved. Try again when you are online.');return;}
      if(x.hit){setUndoMsg(onSaved(x));return;}
      setUndoMsg('');undo();});
  }
  function ptUndoPending(e){
    if(!isEdit||!batch){ptUndoRemoval(e);return;}
    ptUndoChecked(function(){return supabase.from('pt_bag_removals').select('sample_row_id,removed_at').eq('inspection_id',batch.id).eq('sample_row_id',e.sample_row_id).then(function(r){
        if(r.error)return r;var lv=Date.parse(loadedVersionRef.current||'')||0;return {hit:(r.data||[]).some(function(g){return (Date.parse(g.removed_at)||0)>=lv;})};});},
      function(){ptUndoRemoval(e);},
      function(){setRemovedBags(function(p){return p.filter(function(x){return x!==e;});});ptFetchRemovals(batch.id).then(setRmLog);
        return 'Bag '+e.label+' was already removed: your last save went through. To bring it back, add it as a new bag.';});
  }
  function ptUndoRemoval(e){setIsDirty(true);
    setRemovedBags(function(prev){return prev.filter(function(x){return x!==e;});});
    setPallets(function(prev){return prev.map(function(p,i){if(i!==e.pIdx)return p;var rows=p.rows.filter(function(r){return !(typeof r.id==='number'&&p.rows.length===1&&!r.cartonWt&&!r.notes&&r.pass==null);});rows.splice(Math.min(e.idx,rows.length),0,e.row);return Object.assign({},p,{rows:rows});});});}
  function ptRemovalNotes(){
    if(!rmLog.length&&!removedBags.length) return null;
    return ce('div',{style:{display:'flex',flexDirection:'column',gap:4,padding:'8px 12px 0'}},
      rmLog.map(function(e,i){return ptRmLine(e,'l'+i);}),
      removedBags.map(function(e,k){return ptRmLine(e,'p'+k,function(){ptUndoPending(e);});}));
  }
  function removeRow(pIdx,rId){
    {var _rp=pallets[pIdx];var _ri=_rp?_rp.rows.findIndex(function(r){return r.id===rId;}):-1;
      if(_ri>=0&&ptIsSavedBag(_rp.rows[_ri])){setRmAsk({pIdx:pIdx,idx:_ri,row:_rp.rows[_ri],label:'B'+(_ri+1),snapshot:ptRowSnap(_rp.rows[_ri])});return;}
      if(_ri>=0&&(_rp.rows[_ri].rounds||[]).length&&!window.confirm('Remove bag B'+(_ri+1)+'?\n\nIt was recycled and never saved, so its original sample goes too.')) return;}
    {var _p=pallets[pIdx];var _i=_p?_p.rows.findIndex(function(r){return r.id===rId;}):-1;
      if(_i>=0){setIsDirty(true);setPtUndo({pIdx:pIdx,idx:_i,row:_p.rows[_i],label:'B'+(_i+1),placeholderId:_p.rows.length===1?'__ph__':null});
        if(ptUndoTimerRef.current)clearTimeout(ptUndoTimerRef.current);ptUndoTimerRef.current=setTimeout(function(){setPtUndo(null);},12000);}}
    setPallets(function(prev){return prev.map(function(p,i){if(i!==pIdx)return p;var nr=p.rows.filter(function(r){return r.id!==rId;});return Object.assign({},p,{rows:nr.length?nr:[newRow(p.palletNo)]});});});}
  /* ── Grapes pallet helpers ── */
  
  /* Keep pallet trace chips in step with the header list: renaming a header code renames it on every
     pallet that had it; removing it (newC='') drops it from pallets. */
  function renameTraceInPallets(oldC,newC){oldC=(oldC||'').trim();newC=(newC||'').trim();if(!oldC||oldC===newC)return;setPallets(function(prev){return prev.map(function(p){var tc=p.palletTraceCodes||[];if(!tc.some(function(c){return (typeof c==='string'?c:(c&&c.code)||'').trim()===oldC;}))return p;var out=[];tc.forEach(function(c){var cc=(typeof c==='string'?c:(c&&c.code)||'').trim();var v=cc===oldC?newC:cc;if(v&&out.indexOf(v)<0)out.push(v);});return Object.assign({},p,{palletTraceCodes:out});});});}
  
  function updatePalletContainer(pIdx,val){setIsDirty(true);setPallets(function(prev){return prev.map(function(p,i){return i!==pIdx?p:Object.assign({},p,{palletContainer:val});});});}
  
  
  function doMovePallet(pIdx,targetId){
    var pallet=pallets[pIdx];
    if(!pallet) return;
    var palletId=pallet.palletId;
    if(animatingPalletId===palletId) return; /* block double-clicks during animation */
    /* Resolve targetId from argument or from popup state */
    var resolvedTarget=targetId||null;
    if(!resolvedTarget&&grpPopup&&grpPopup.scenario==='existing'&&grpPopup.targetSession){
      resolvedTarget=grpPopup.targetSession.id;
    }
    /* DB update — move pallet to target inspection (atomic via RPC) */
    if(palletId&&typeof palletId==='string'&&resolvedTarget){
      console.log('[DalOS] moving pallet',palletId,'to',resolvedTarget,'(atomic RPC)');
      var sourceId=props&&props.batch?props.batch.id:null;
      var toRefresh=[resolvedTarget];
      if(sourceId&&sourceId!==resolvedTarget) toRefresh.push(sourceId);
      /* ── Close modal first, then animate slide-out, then fire RPC ── */
      /* Order: dismiss modal → 80ms (modal unmount) → slide-out (340ms) → RPC */
      setGrpPopup(null);
      setGrpMoveModal(null);
      setGrpMoveSearch('');
      setTimeout(function(){
        setAnimatingPalletId(palletId);
        setTimeout(function(){
          supabase.rpc('move_pallet_to_inspection',{p_pallet_id:palletId,p_target_inspection_id:resolvedTarget})
            .then(function(r){
              if(r.error){
                console.error('[DalOS] move_pallet_to_inspection RPC error:',r.error.message);
                /* Roll back: clear animation so pallet snaps back */
                setAnimatingPalletId(null);
                window.alert('Could not move pallet: '+r.error.message+'\nNothing was changed.');
                return;
              }
              console.log('[DalOS] pallet+samples moved to',resolvedTarget,'OK (atomic)');
              if(props&&props.onInvalidateSelB) props.onInvalidateSelB(toRefresh);
              /* Remove pallet from local state — animation already ran.
                 Filter by stable palletId, NOT positional pIdx: pIdx is captured when the
                 modal opens and can be stale after the array shifts. Removing by index here
                 (combined with the duplicate removal below) was dropping the pallet BELOW the
                 target from the UI while the DB only moved the real pallet. */
              setAnimatingPalletId(null);
              setPallets(function(prev){var next=prev.filter(function(p){return p.palletId!==palletId;});return next.length?next:[newPallet(1)];});
              /* Sync moved pallet's trace codes to target session, THEN refresh batches
                 so that onRefreshBatches fires AFTER the DB write — not before.
                 Both bugs (codes appearing only after refresh + not selected) share this root cause. */
              var movedCodes=pallet.palletTraceCodes||[];
              if(movedCodes.length&&resolvedTarget){
                supabase.from('inspections').select('trace_codes').eq('id',resolvedTarget).single()
                  .then(function(res){
                    if(res.error){
                      if(props&&props.onRefreshBatches) props.onRefreshBatches(toRefresh);
                      return;
                    }
                    var targetCodes=normTC(res.data&&res.data.trace_codes||[]);
                    var existingCodes=targetCodes.map(function(t){return t.code;});
                    var tcMap={};
                    traceCodes.forEach(function(tc){
                      var code=typeof tc==='string'?tc:(tc&&tc.code)||'';
                      var variety=typeof tc==='string'?null:(tc&&tc.variety)||null;
                      if(code) tcMap[code]=variety;
                    });
                    var toAdd=movedCodes.filter(function(c){return c&&existingCodes.indexOf(c)<0;}).map(function(c){return {code:c,variety:tcMap[c]||null};});
                    if(!toAdd.length){
                      if(props&&props.onRefreshBatches) props.onRefreshBatches(toRefresh);
                      return;
                    }
                    supabase.from('inspections').update({trace_codes:targetCodes.concat(toAdd)}).eq('id',resolvedTarget)
                      .then(function(r2){
                        if(r2.error) console.warn('[DalOS] trace_codes sync failed:',r2.error.message);
                        else console.log('[DalOS] trace_codes synced to',resolvedTarget);
                        if(props&&props.onRefreshBatches) props.onRefreshBatches(toRefresh);
                      });
                  });
              } else {
                /* No trace codes to sync — refresh immediately */
                if(props&&props.onRefreshBatches) props.onRefreshBatches(toRefresh);
              }
            });
        }, 340); /* wait for slide-out to complete before hitting DB */
      }, 80); /* wait for modal to unmount before starting slide */
    } else if(palletId&&typeof palletId!=='string'){
      /* Pallet exists in the form but still has a temporary (numeric) id — it was
         never saved to the DB, so there is no row to move. Refuse with a clear
         message and KEEP the pallet so the inspector's filled data is not silently
         discarded. (Mirrors the save-first guard on the new-session/split path.) */
      console.warn('[DalOS] doMovePallet — pallet not saved yet, refusing move. pIdx:',pIdx,'palletId:',palletId);
      window.alert('Save the inspection first, then move this pallet.\nNothing was moved or removed.');
      setGrpPopup(null);
      setGrpMoveModal(null);
      setGrpMoveSearch('');
    } else {
      console.warn('[DalOS] doMovePallet — no targetId or palletId. pIdx:',pIdx,'palletId:',palletId,'target:',resolvedTarget);
      setPallets(function(prev){var next=prev.filter(function(_,i){return i!==pIdx;});return next.length?next:[newPallet(1)];});
      setGrpPopup(null);
      setGrpMoveModal(null);
      setGrpMoveSearch('');
    }
  }
  /* ── GRAPES: Create new session and move a pallet to it ── */
  /* Used when an inspector overrides a pallet's container and no existing session matches.
     Creates a new inspection row with the override container, copies the current header (variety,
     farm, class, client, country, plot, packhouse, season, etc.), then re-points the pallet and
     its sample_rows to the new inspection_id. Aborts (without removing the pallet locally) if the
     parent session is unsaved or the pallet has no UUID yet. */
  function createSessionAndMovePallet(pIdx){
    var pallet=pallets[pIdx];
    if(!pallet){console.warn('[DalOS] createSessionAndMovePallet — no pallet at pIdx',pIdx);return;}
    var containerVal=(pallet.palletContainer||'').trim().toUpperCase();
    if(!containerVal){window.alert('Please enter a container number for this pallet first.');return;}
    /* Guard: parent inspection must be saved (have a real DB id), and the pallet must have a UUID */
    if(!props.batch||!props.batch.id){
      window.alert('Save this inspection first, then you can split a pallet to a new container.');
      return;
    }
    var palletId=pallet.palletId;
    if(!palletId||typeof palletId!=='string'){
      window.alert('This pallet has not been saved yet. Save the inspection first, then split.');
      return;
    }
    var sourceId=props.batch.id;
    /* Resolve product_id from cropId */
    var productId=(function(){
      var p=(config.products||[]).find(function(pr){return pr.id===cropId||(pr.name||'').toLowerCase()===(cropId||'').toLowerCase();});
      return p?p.id:cropId;
    })();
    /* Build the inheritable header snapshot from CURRENT React state — not from props.batch
       (the user may have edited the header before splitting; we copy whatever they see now) */
    function lookupId(map,name){return map&&name&&map[name]?map[name]:null;}
    var inheritedRow={
      packhouse_id:packhouse.id,
      product_id:productId,
      season_id:config.activeSeasonId||config.trueActiveSeasonId||null,
      date:date,
      container_number:containerVal,
      variety_id:lookupId(config.varietiesIdMap,variety),
      variety2_id:lookupId(config.varietiesIdMap,variety2),
      variety_type:varietyType||'single',
      class_id:lookupId(config.classesIdMap,cls),
      client_id:lookupId(config.clientsIdMap,client),
      sub_client_id:lookupId(config.subClientNameToId,client),
      field_crop_client:ptFcMatch(client),
      country_id:lookupId(config.countriesIdMap,country),
      farm_id:lookupId(config.farmsIdMap,farm),
      farm2_id:lookupId(config.farmsIdMap,farm2),
      plot:plot||null,
      plot2:plot2||null,
      carton_type_id:lookupId(config.cartonTypesIdMap,cartonType),
      carton_color:cartonColor||null,
      carton_company:cartonCompany||null,
      wax:wax||null,
      packing:packing||null,
      labelling:labelling||null,
      ggn:ggn||null,
      ph_code:phCode||null,
      farm_code:farmCode||null,
      net_weight:netWt||null,
      importer:importer||null,
      importer_address:importerAddr||null,
      trace_codes:[],
      extra_labels:[],
      status:'Pending',
      decision:null,
      has_critical:false, /* NOT NULL with no default propagation through jsonb_populate_record */
      submitted_at:new Date().toISOString()
    };
    console.log('[DalOS] createSessionAndMovePallet — splitting pallet',palletId,'to new container',containerVal,'(atomic RPC)');
    /* The RPC bundles: generate_inspection_id → INSERT inspection → UPDATE pallet → UPDATE sample_rows
       all in one transaction. Either every step lands or nothing changes — no orphaned data on partial failure. */
    supabase.auth.getUser().then(function(userRes){
      var userId=userRes.data&&userRes.data.user?userRes.data.user.id:null;
      inheritedRow.created_by=userId;
      /* Update pallets.container_number happens via the RPC's UPDATE pallets, but the new container value
         needs to flow with the move. Pass it on the pallets row separately by updating once after. */
      return supabase.rpc('create_session_and_move_pallet',{p_pallet_id:palletId,p_inspection_payload:inheritedRow});
    }).then(function(rpcRes){
      if(rpcRes.error||!rpcRes.data){
        console.error('[DalOS] create_session_and_move_pallet RPC failed:',rpcRes.error);
        window.alert('Could not create the new session. The pallet was NOT moved. Error: '+(rpcRes.error&&rpcRes.error.message||'unknown'));
        throw new Error('rpc_failed');
      }
      var newId=rpcRes.data;
      console.log('[DalOS] atomic create+move complete, newId=',newId);
      /* The RPC repointed the pallet but did not update the pallet's container_number column.
         Update it now — non-critical (the pallet is already on the new session) so a failure
         here just leaves stale per-pallet container which the user can correct via Edit. */
      return supabase.from('pallets').update({container_number:containerVal}).eq('id',palletId)
        .then(function(r){
          if(r.error) console.warn('[DalOS] pallet container_number sync failed (non-critical):',r.error.message);
          return newId;
        });
    }).then(function(newId){
      if(!newId) return;
      /* Refresh both sessions in the parent listing (source + new) */
      var refreshIds=[sourceId,newId];
      if(props.onRefreshBatches) props.onRefreshBatches(refreshIds);
      if(props.onInvalidateSelB) props.onInvalidateSelB(refreshIds);
      /* Remove pallet locally + close popup. Filter by stable palletId, NOT positional pIdx. */
      setPallets(function(prev){var next=prev.filter(function(p){return p.palletId!==palletId;});return next.length?next:[newPallet(1)];});
      setGrpPopup(null);
      window.alert('Pallet moved to new session '+newId+'. The new session inherits this header — open it from the listing if you need to adjust anything.');
    }).catch(function(err){
      console.warn('[DalOS] createSessionAndMovePallet aborted:',err&&err.message);
    });
  }
  function avgField(field){var vals=allRows.map(function(r){return parseFloat(r[field])||0;}).filter(function(v){return v>0;});return vals.length?Math.round(vals.reduce(function(a,b){return a+b;},0)/vals.length*10)/10:0;}
  function avgDefect(key){var vals=allRows.map(function(r){return parseFloat(r.defects[key])||0;});return vals.length?Math.round(vals.reduce(function(a,b){return a+b;},0)/vals.length*100)/100:0;}
  /* Sum UNROUNDED per-defect means, round once (was round-then-sum: 5.45% vs true 5.43%, could flip the 10% auto-decision).
     Equals the DB live_avg_total_defect (mean over samples of each sample's total, nulls as zero). */
  function avgDefectRaw(key){var vals=allRows.map(function(r){return parseFloat(r.defects[key])||0;});return vals.length?vals.reduce(function(a,b){return a+b;},0)/vals.length:0;}
  var avgTotal=0;defSections.forEach(function(sec){sec.items.forEach(function(d){avgTotal+=avgDefectRaw(d.key);});});avgTotal=Math.round(avgTotal*100)/100;
  var hasCrit=defSections.some(function(sec){return sec.items.some(function(d){return d.sev==='Critical'&&avgDefectRaw(d.key)>0;});});
  /* ── POTATOES (Pivots): sampled-bag helpers ─────────────────────────────────────────
     Potatoes have no pallets: the form keeps ONE implicit pallet (so the save path, edit
     load and reports stay identical to orchards) and every sample row is a sampled bag.
     The header is the pre-selection (farms+pivots, trace codes, varieties); each bag picks
     from it — same model as the grapes sample row. */
  var ptIsMixed=(varietyType==='mixed')&&!!variety&&!!variety2;
  var ptVarietyOpts=(function(){var o=[];[variety].concat(extraVarieties||[]).forEach(function(v){if(v&&o.indexOf(v)<0)o.push(v);});return o;})();
  function ptHeaderFarms(){var f=[];[farm,farm2,farm3,farm4].forEach(function(x){if(x&&x!=='__selecting__'&&x!=='__other__'&&f.indexOf(x)<0)f.push(x);});(additionalFarms||[]).forEach(function(af){if(af.farmName&&f.indexOf(af.farmName)<0)f.push(af.farmName);});return f;}
  function ptPivotsFor(selFarm){var o=[];function add(fm,pl){if(pl&&(!selFarm||fm===selFarm)&&o.indexOf(pl)<0)o.push(pl);}add(farm,plot);add(farm2,plot2);add(farm3,plot3);add(farm4,plot4);(additionalFarms||[]).forEach(function(af){add(af.farmName,af.plot);});return o;}
  /* mixed: header codes tagged V1 / V2 / Both feed the matching bag column; untagged codes feed both */
  function ptTraceOpts(which){return (traceCodes||[]).map(function(tc){return typeof tc==='string'?{code:tc,variety:null}:(tc||{});}).filter(function(tc){if(!(tc.code||'').trim())return false;if(!ptIsMixed)return true;return !tc.variety||tc.variety==='both'||tc.variety===which;}).map(function(tc){return tc.code.trim();});}
  function ptPatchEF(pIdx,rId,patch){setIsDirty(true);setPallets(function(prev){return prev.map(function(p,i){if(i!==pIdx)return p;return Object.assign({},p,{rows:p.rows.map(function(r){return r.id!==rId?r:Object.assign({},r,{extraFields:Object.assign({},r.extraFields||{},patch)});})});});});}
  /* farm change keeps the pivot only if it belongs to the new farm (auto-picks the only one) — like Vision's header farm→plot */
  function ptFarmPatch(row,newFarm,which){var ef=row.extraFields||{};var fk=which==='v2'?'sampleFarm2':'sampleFarm',pk=which==='v2'?'samplePlot2':'samplePlot';var piv=ptPivotsFor(newFarm);var cur=ef[pk]||'';var o={};o[fk]=newFarm;o[pk]=(cur&&piv.indexOf(cur)>=0)?cur:(piv.length===1?piv[0]:'');return o;}
  var PT_CELL={padding:'4px 5px',border:'1px solid var(--border2)',borderRadius:4,fontSize:11,width:'100%',background:'var(--card)',minWidth:0};
  /* select that never blanks a saved value that is no longer in the header list */
  function ptSelect(value,opts,onChange,style,label,fmt,fromList){
    var o=(opts||[]).slice();var stale=value&&o.indexOf(value)<0;var src=fromList?'the list':'the header';
    /* a value no longer in the header (farm/pivot/trace/variety) is shown in red and blocks Save;
       fromList (bag type / size grade, managed in Admin → Specifics): a name turned off or renamed later stays on the saved bag, shown normally */
    return ce('select',{style:Object.assign({},PT_CELL,style||{},stale&&!fromList?{borderColor:'var(--red)',background:'var(--red-bg)',color:'var(--red)'}:{}),value:value||'','aria-label':label||undefined,'aria-invalid':stale&&!fromList?'true':undefined,title:stale&&fromList?(value+' is no longer offered for new bags'):stale?(value+' is no longer in '+src+' \u2014 pick again or add it back'):undefined,onChange:function(e){onChange(e.target.value);}},
      ce('option',{value:''},'—'),
      stale&&ce('option',{key:'__stale',value:value},(fmt?fmt(value):value)+(fromList?'':' (not in header)')),
      o.map(function(x){return ce('option',{key:x,value:x},fmt?fmt(x):x);}));
  }
  
  function ptWeightWarn(row){var ef=row.extraFields||{};var n=ptBagKg(ef.package_type);var w=parseFloat(row.cartonWt);return !!(n&&w&&Math.abs(w-n)/n>0.15);}
  function ptRowSec(row,name){return ptSectionTotal(row.defects,name,defSections);}
  /* lot = plain mean of the bags (sum unrounded per-defect means, as orchards) */
  function ptLotSec(name){var sec=defSections.find(function(s){return s.section===name;});if(!sec)return 0;return sec.items.reduce(function(t,d){return t+avgDefectRaw(d.key);},0);}
  var ptRots=ptLotSec('Rots'), ptSkin=ptLotSec('Skin'), ptSizeTot=ptLotSec('Size');
  var ptMoth=(avgDefectRaw('pt_tuber_moth')>0);
  /* tuber moth is zero tolerance: any reading makes the lot grade C, whatever rots/skin say */
  var ptLotGrade=(ptMoth?'C':ptGrade(ptRots,ptSkin));
  function ptVarCell(row,pIdx,mobile){
    if(ptIsMixed) return ce('div',{style:{display:'flex',flexDirection:'column',gap:2,fontSize:mobile?13:11}},
      ce('span',{style:{color:'#3b6d11',fontWeight:600}},variety),ce('span',{style:{color:'#185fa5',fontWeight:600}},variety2));
    return ptSelect(row.sampleVariety||'',ptVarietyOpts,function(v){updateRowField(pIdx,row.id,'sampleVariety',v);},mobile?{fontSize:14,padding:'8px 10px',minHeight:40}:null,'Variety');
  }
  function ptPair(v1,v2){ /* V1 green / V2 blue stack, grapes-style */
    return ce('div',{style:{display:'flex',flexDirection:'column',gap:2}},
      ce('div',null,ce('div',{style:{fontSize:7.5,fontWeight:700,color:'#3b6d11',lineHeight:1}},(variety||'V1').slice(0,8)),v1),
      ce('div',null,ce('div',{style:{fontSize:7.5,fontWeight:700,color:'#185fa5',lineHeight:1}},(variety2||'V2').slice(0,8)),v2));
  }
  function ptFarmCells(row,pIdx,mobile){
    var ef=row.extraFields||{};var big=mobile?{fontSize:14,padding:'8px 10px',minHeight:40}:null;
    var f1=ptSelect(ef.sampleFarm||'',ptHeaderFarms(),function(v){ptPatchEF(pIdx,row.id,ptFarmPatch(row,v,'v1'));},Object.assign({},big||{},ptIsMixed?{borderColor:'#97c459',background:'#f5fbf0'}:{}),'Farm');
    var p1=ptSelect(ef.samplePlot||'',ptPivotsFor(ef.sampleFarm||''),function(v){ptPatchEF(pIdx,row.id,{samplePlot:v});},Object.assign({fontFamily:'var(--font-mono)'},big||{},ptIsMixed?{borderColor:'#97c459',background:'#f5fbf0'}:{}),'Pivot');
    var t1=ptSelect(ef.sampleTrace||'',ptTraceOpts('v1'),function(v){ptPatchEF(pIdx,row.id,{sampleTrace:v});},Object.assign({fontFamily:'var(--font-mono)'},big||{},ptIsMixed?{borderColor:'#97c459',background:'#f5fbf0'}:{}),'Trace code',null);
    if(!ptIsMixed) return [f1,p1,t1];
    var f2=ptSelect(ef.sampleFarm2||'',ptHeaderFarms(),function(v){ptPatchEF(pIdx,row.id,ptFarmPatch(row,v,'v2'));},Object.assign({},big||{},{borderColor:'#85b7eb',background:'#f0f6fd'}),'Farm V2');
    var p2=ptSelect(ef.samplePlot2||'',ptPivotsFor(ef.sampleFarm2||''),function(v){ptPatchEF(pIdx,row.id,{samplePlot2:v});},Object.assign({fontFamily:'var(--font-mono)'},big||{},{borderColor:'#85b7eb',background:'#f0f6fd'}),'Pivot V2');
    var t2=ptSelect(ef.sampleTrace2||'',ptTraceOpts('v2'),function(v){ptPatchEF(pIdx,row.id,{sampleTrace2:v});},Object.assign({fontFamily:'var(--font-mono)'},big||{},{borderColor:'#85b7eb',background:'#f0f6fd'}),'Trace code V2',null);
    return [ptPair(f1,f2),ptPair(p1,p2),ptPair(t1,t2)];
  }
  function ptSewing(row,pIdx,mobile){
    var v=(row.extraFields||{}).sewing||'';
    var b=function(val,lbl,on,col){return ce('button',{type:'button',title:val==='Ok'?'Sewing OK':'Sewing not OK','aria-pressed':on,onClick:function(){ptPatchEF(pIdx,row.id,{sewing:val});},
      style:{minHeight:mobile?40:undefined,minWidth:mobile?48:undefined,padding:mobile?'6px 12px':'2px 7px',fontSize:mobile?13:10,fontWeight:700,borderRadius:4,cursor:'pointer',lineHeight:1.2,border:'1px solid '+(on?col:'var(--border2)'),background:on?col:'transparent',color:on?'#fff':'var(--text3)'}},lbl);};
    return ce('div',{style:{display:'flex',gap:mobile?8:3}},b('Ok','OK',v==='Ok','var(--green)'),b('Not Ok','✕',v==='Not Ok','var(--red)'));
  }
  /* ── weights in kg (Tarek 2026-12-16): defects are weighed, % = kg / sample weight; sand % = kg / actual bag weight ── */
  function ptNum(x){var n=parseFloat(x);return isNaN(n)||n<0?0:n;}
  function ptPeatKg(ef){ef=ef||{};if(ef.peat_kg!==undefined)return ef.peat_kg;var g=parseFloat(ef.peat_g);return isNaN(g)?'':String(Math.round(g)/1000);}
  function ptKgPct(kg,base){base=ptNum(base);return base>0?Math.round(ptNum(kg)/base*1000000)/10000:0;} /* 4 decimals: a trace of tuber moth must not round to 0 */
  function ptRecalc(r,ef){var kg=ef.defect_kg||{},d=Object.assign({},r.defects);Object.keys(kg).forEach(function(k){d[k]=String(ptKgPct(kg[k],ef.sample_kg));});return Object.assign({},r,{extraFields:ef,defects:d});}
  function ptRowUpd(pIdx,rId,fn){setIsDirty(true);setPallets(function(prev){return prev.map(function(p,i){return i!==pIdx?p:Object.assign({},p,{rows:p.rows.map(function(r){return r.id!==rId?r:fn(r);})});});});}
  function ptSetSampleKg(pIdx,rId,val){ptRowUpd(pIdx,rId,function(r){return ptRecalc(r,Object.assign({},r.extraFields||{},{sample_kg:val}));});}
  function ptSetDefKg(pIdx,rId,key,val){ptRowUpd(pIdx,rId,function(r){var ef=Object.assign({},r.extraFields||{});ef.defect_kg=Object.assign({},ef.defect_kg||{});ef.defect_kg[key]=val;return ptRecalc(r,ef);});}
  function ptKgStep(cur,dir){var n=Math.round((ptNum(cur)+dir*0.05)*100)/100;return n>0?String(n):'';}
  function ptDefKgSum(row){var kg=(row.extraFields||{}).defect_kg||{};return Object.keys(kg).reduce(function(t,k){return t+ptNum(kg[k]);},0);}
  function ptSampleIssue(row){var t=ptDefKgSum(row),w=ptNum((row.extraFields||{}).sample_kg);return t>0&&!w?'needed for %':(w&&t>w?'less than defects':'');}
  function ptKgCell(val,onCh,label,mobile,note,bad){
    return ce('div',{style:{display:'flex',flexDirection:'column',gap:1}},
      ce('input',{type:'number',step:'0.01',min:'0',value:val||'',placeholder:'kg','aria-label':label,onChange:function(e){onCh(e.target.value);},
        style:Object.assign({},PT_CELL,{fontSize:mobile?15:12,fontFamily:'var(--font-mono)',textAlign:'right'},mobile?{padding:'8px 10px',minHeight:40}:{},bad?{borderColor:'var(--red-border)',background:'var(--red-bg)',color:'var(--red)'}:{})}),
      note&&ce('span',{style:{fontSize:mobile?11:9,color:bad?'var(--red)':'var(--text3)',lineHeight:1.1,textAlign:'right',fontFamily:bad?undefined:'var(--font-mono)'}},note));
  }
  function ptSampleInput(row,pIdx,m){var is=ptSampleIssue(row);return ptKgCell((row.extraFields||{}).sample_kg,function(v){ptSetSampleKg(pIdx,row.id,v);},'Sample weight kg',m,is,!!is);}
  function ptActualInput(row,pIdx,m){return ptKgCell((row.extraFields||{}).actual_bag_kg,function(v){ptPatchEF(pIdx,row.id,{actual_bag_kg:v});},'Actual bag weight kg',m);}
  function ptPeatInput(row,pIdx,m){return ptKgCell(ptPeatKg(row.extraFields),function(v){ptPatchEF(pIdx,row.id,{peat_kg:v,peat_g:v===''?'':String(Math.round(ptNum(v)*1000))});},'Peat kg',m);}
  /* one box split in two: kg (typed) | % (calculated) — sand and every defect (Tarek 2026-12-16) */
  function ptSplit(o){var m=o.mobile,bd=o.bad?'var(--red-border)':'var(--border2)';
    return ce('div',{style:Object.assign({boxSizing:'border-box',display:'flex',alignItems:'stretch',height:m?40:28,border:'1px solid '+bd,borderRadius:5,overflow:'hidden',background:o.bad?'var(--red-bg)':'var(--card)'},o.width?{width:o.width,flexShrink:0}:{})},
      ce('input',{type:'number',step:'0.01',min:'0',value:o.val||'','aria-label':o.label+' kg',onChange:function(e){o.onCh(e.target.value);},
        style:Object.assign({},PT_CELL,{flex:'1 1 0',width:0,minWidth:0,height:'100%',minHeight:0,border:'none',borderRadius:0,boxShadow:'none',background:'transparent',padding:m?'0 3px 0 6px':'0 2px 0 4px',fontSize:m?15:12,fontFamily:'var(--font-mono)',textAlign:'right',color:o.bad?'var(--red)':'var(--text)'})}),
      ce('span',{'aria-hidden':true,style:{flexShrink:0,alignSelf:'center',paddingRight:m?7:5,fontSize:m?12:10,color:o.bad?'var(--red)':'var(--text3)'}},'kg'),
      ce('div',{'aria-label':o.label+' %',title:o.title,style:{flex:'0 0 auto',width:m?60:54,display:'flex',alignItems:'center',justifyContent:'center',borderLeft:'1px solid '+bd,background:o.bad?'transparent':'var(--bg2)',fontSize:m?14:12,fontWeight:700,fontFamily:"'Instrument Sans',sans-serif",fontVariantNumeric:'tabular-nums',color:o.bad?'var(--red)':o.pct>0?'var(--text)':'var(--text3)'}},o.pct>0?o.pct.toFixed(2)+'%':'\u2014'));}
  function ptSandInput(row,pIdx,m){var ef=row.extraFields||{},miss=ptNum(ef.sand_kg)>0&&!ptNum(ef.actual_bag_kg);
    return ce('div',{style:{display:'flex',flexDirection:'column',gap:1}},
      ptSplit({val:ef.sand_kg,pct:ptKgPct(ef.sand_kg,ef.actual_bag_kg),label:'Sand',title:'Sand kg \u00f7 actual bag kg',mobile:m,bad:miss,onCh:function(v){ptPatchEF(pIdx,row.id,{sand_kg:v});}}),
      miss&&ce('span',{style:{fontSize:m?11:9,color:'var(--red)',lineHeight:1.1,textAlign:'right'}},'needs actual bag kg'));}
  /* sand % is saved with the bag (extra_fields.sand_pct), always recalculated from the two weights at save */
  function ptSaveRow(r){var ef=r.extraFields||{};if(ef.sand_kg===undefined&&ef.sand_pct===undefined)return r;
    ef=Object.assign({},ef);delete ef.sand_pct;if(ptNum(ef.sand_kg)>0&&ptNum(ef.actual_bag_kg)>0)ef.sand_pct=ptKgPct(ef.sand_kg,ef.actual_bag_kg);
    return Object.assign({},r,{extraFields:ef});}
  /* one defect line: kg in, % out, limit from Config */
  function ptDefLine(pIdx,row,def,mobile){
    var v=parseFloat(row.defects[def.key])||0,kg=((row.extraFields||{}).defect_kg||{})[def.key];
    var thresh=(Number(def.thresh)>0)?Number(def.thresh):(thresholds[def.key]!==undefined?thresholds[def.key]:0);
    var over=thresh===0?(v>0||ptNum(kg)>0):v>thresh;var isCrit=def.sev==='Critical';
    return ce('div',{key:def.key,className:'vf-def-row','data-zero':(v>0||ptNum(kg)>0)?'0':'1',style:{display:'flex',alignItems:'center',gap:6,padding:mobile?'5px 0':'3px 0',borderBottom:'1px solid var(--border)'}},
      ce('div',{className:'defect-name-cell',style:{flex:1,minWidth:0}},
        ce('div',{className:'defect-en',style:{fontSize:mobile?12:11,color:over?(isCrit?'var(--red)':'var(--amber)'):'var(--text2)',fontWeight:over?600:400,lineHeight:1.3}},def.en,
          def.ar&&ce('span',{style:{fontSize:mobile?10:9,color:'var(--text3)',fontWeight:400,marginLeft:5,direction:'rtl',display:'inline-block'}},def.ar)),
        isCrit&&ce('div',{style:{fontSize:9,color:'var(--red)'}},'\u26a0 Zero tolerance')),
      !mobile&&ce('button',{type:'button',className:'vstep','aria-label':'Decrease '+def.en,onClick:function(){ptSetDefKg(pIdx,row.id,def.key,ptKgStep(kg,-1));}},'\u2212'),
      ptSplit({val:kg,pct:v,label:def.en,title:'Defect kg \u00f7 sample kg',mobile:mobile,bad:over,width:mobile?146:122,onCh:function(x){ptSetDefKg(pIdx,row.id,def.key,x);}}),
      !mobile&&ce('button',{type:'button',className:'vstep','aria-label':'Increase '+def.en,onClick:function(){ptSetDefKg(pIdx,row.id,def.key,ptKgStep(kg,1));}},'+'),
      ce('span',{style:{fontSize:9,color:'var(--text3)',width:26,textAlign:'right',flexShrink:0}},thresh===0?'Zero':thresh+'%'));
  }
  function ptDefCols(mobile){var c=function(w,t,al){return ce('span',{style:{width:w,textAlign:al||'right',flexShrink:0}},t);};
    return ce('div',{style:{display:'flex',gap:6,fontSize:9,fontWeight:600,color:'var(--text3)',textTransform:'uppercase',letterSpacing:'.05em',padding:'0 0 3px'}},ce('span',{style:{flex:1}},'Defect'),c(mobile?146:122,'kg \u00b7 %','center'),c(26,'Limit'));}
  /* ── pictures (any photo of the lot): private bucket inspection-pictures, paths saved in inspections.pictures ── */
  function ptPicPatch(key,patch){setPtPics(function(L){return L.map(function(p){return p.key===key?Object.assign({},p,patch):p;});});}
  function ptPicUpload(key,file){ptPicStore(file).then(function(path){ptPicPatch(key,{path:path,status:'done',file:null});setIsDirty(true);},function(){ptPicPatch(key,{status:'failed'});});}
  function ptPicAdd(files){
    var arr=Array.prototype.slice.call(files||[],0,Math.max(0,PT_PIC_MAX-ptPics.length));if(!arr.length)return;
    var add=arr.map(function(f){return {key:ptRid(),path:'',url:URL.createObjectURL(f),caption:'',status:'uploading',file:f};});
    setIsDirty(true);setPtPics(function(L){return L.concat(add);});add.forEach(function(p){ptPicUpload(p.key,p.file);});
  }
  function ptPicRemove(p){setIsDirty(true);setPtPics(function(L){return L.filter(function(x){return x.key!==p.key;});});
    /* only an unsaved upload is deleted; storage refuses to delete a picture that a saved lot still uses */
    if(p.path&&!p.saved)supabase.storage.from(PT_PIC_BUCKET).remove([p.path]).then(function(){},function(){});}
  function ptPicturesCard(){
    if(ptPicsState!=='ok') return null; /* column/bucket not there yet, or the saved list could not be read: hidden, and never sent on save */
    var shown=ptPics.filter(function(p){return p.url;});
    return ce('div',{className:'card',style:{marginTop:12,marginBottom:12},'data-field':'pictures'},
      ce('div',{style:{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:10}},
        ce('div',{className:'section-title',style:{marginBottom:0}},ce('div',{className:'section-title-bar',style:{background:'#5a7ab0'}}),'Pictures — صور',ce('span',{style:{fontSize:10,color:'var(--text3)',fontWeight:400,marginLeft:6}},'Optional — any picture of this lot')),
        ptPics.length>0&&ce('span',{style:{fontSize:11,color:'var(--text3)'}},ptPics.length+' picture'+(ptPics.length!==1?'s':''))),
      ce('div',{style:{display:'grid',gridTemplateColumns:'repeat(auto-fill,minmax(150px,1fr))',gap:10}},
        ptPics.map(function(p,i){var bad=p.status==='failed';return ce('div',{key:p.key,style:{border:'1px solid '+(bad?'var(--red-border)':'var(--border)'),borderRadius:8,overflow:'hidden',background:'var(--card)'}},
          ce('div',{style:{position:'relative',height:110,background:'var(--bg2)'}},
            p.url?ce('button',{type:'button','aria-label':'View picture '+(i+1),title:'Click to view',onClick:function(){setPtBox({items:shown,i:shown.indexOf(p)});},style:{border:0,padding:0,width:'100%',height:'100%',cursor:'zoom-in',background:'none',display:'block'}},
                ce(PtImg,{'data-small':1,src:p.url,alt:p.caption||('Picture '+(i+1)),style:{width:'100%',height:110,objectFit:'cover',display:'block',opacity:p.status==='done'?1:.45}}))
              :ce('div',{style:{height:'100%',display:'flex',alignItems:'center',justifyContent:'center',fontSize:11,color:'var(--text3)'}},'Loading…'),
            p.status==='uploading'&&ce('span',{style:{position:'absolute',left:6,bottom:6,fontSize:11,background:'#fff',borderRadius:10,padding:'2px 8px',color:'var(--text2)'}},'Uploading…'),
            bad&&ce('button',{type:'button',onClick:function(){if(p.file){ptPicPatch(p.key,{status:'uploading'});ptPicUpload(p.key,p.file);}},style:{position:'absolute',left:6,bottom:6,fontSize:11,fontWeight:600,background:'var(--red)',color:'#fff',border:0,borderRadius:10,padding:'4px 10px',cursor:'pointer'}},'Not uploaded — retry')),
          ce('div',{style:{display:'flex',alignItems:'center',gap:4,padding:6}},
            ce('input',{style:Object.assign({},PT_CELL,{fontSize:12,padding:'5px 6px'}),placeholder:'Caption (optional)','aria-label':'Caption for picture '+(i+1),maxLength:200,value:p.caption,onChange:function(e){setIsDirty(true);ptPicPatch(p.key,{caption:e.target.value});}}),
            ce('button',{type:'button','aria-label':'Remove picture '+(i+1),style:{background:'none',border:'none',cursor:'pointer',color:'var(--text3)',fontSize:16,padding:'4px 8px'},onClick:function(){ptPicRemove(p);}},'\u00d7')));}),
        ptPics.length<PT_PIC_MAX&&ce('label',{style:{border:'1.5px dashed var(--green-border)',borderRadius:8,minHeight:148,display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',gap:3,color:'var(--green)',fontWeight:600,fontSize:13,cursor:'pointer'}},'\uff0b Add pictures',
          ce('span',{style:{fontSize:11,color:'var(--text3)',fontWeight:400}},'Camera or gallery'),
          ce('input',{type:'file',accept:'image/*',multiple:true,style:{display:'none'},onChange:function(e){ptPicAdd(e.target.files);e.target.value='';}}))));
  }
  function ptWeightInput(row,pIdx,mobile){
    var warn=ptWeightWarn(row);var n=ptBagKg((row.extraFields||{}).package_type);
    return ce('div',{style:{display:'flex',flexDirection:'column',gap:1}},
      ce('input',{type:'number',step:'0.01',min:'0',value:row.cartonWt||'',placeholder:'kg','aria-label':'Bag weight kg',onChange:function(e){updateRowField(pIdx,row.id,'cartonWt',e.target.value);},
        style:Object.assign({},PT_CELL,{fontSize:mobile?15:12,fontFamily:'var(--font-mono)',textAlign:'right'},mobile?{padding:'8px 10px',minHeight:40}:{},warn?{borderColor:'var(--red-border)',background:'var(--red-bg)',color:'var(--red)'}:{})}),
      warn&&ce('span',{style:{fontSize:9,color:'var(--red)',lineHeight:1.1}},'not '+n+' kg?'));
  }
  /* ── recycle one bag: the sample moves to row.rounds (pending) and the row starts empty ── */
  function rcTot(r){return ptSecSum(r.defects,defSections);}
  function rcAll(row){var k=(row.extraFields||{}).bag_key,g=k&&rcLog?rcLog.filter(function(o){return o.key===k;}):[];
    return g.concat((row.rounds||[]).filter(function(o){return !g.some(function(x){return x.id===o.id;});}));}
  function rcHas(r){var ef=r.extraFields||{};return r.pass===true||r.pass===false||ptNum(r.cartonWt)>0||ptNum(ef.sample_kg)>0||rcTot(r)>0;}
  function rcPatch(pIdx,id,fn){setIsDirty(true);setPallets(function(prev){return prev.map(function(p,i){return i!==pIdx?p:Object.assign({},p,{rows:p.rows.map(function(r){return r.id!==id?r:fn(r);})});});});}
  function rcDo(reason,note){var a=rcAsk;setRcAsk(null);if(!a)return;
    rcPatch(a.pIdx,a.id,function(r){
      var q=ptSaveRow(r),ef=Object.assign({},r.extraFields),key=ef.bag_key||ptUuid(),orig=Object.assign({},r);delete orig.rounds;
      var snap={variety:ptIsMixed?(variety+' / '+variety2):(r.sampleVariety||variety||''),opDate:r.opDate||'',time:r.time||'',cartonWt:r.cartonWt||'',notes:r.notes||'',pass:r.pass===true?true:r.pass===false?false:null,defects:Object.assign(emptyDefects(),r.defects),extraFields:Object.assign({},q.extraFields,{bag_key:key})};
      ['sample_kg','actual_bag_kg','peat_kg','peat_g','sand_kg','sand_pct','defect_kg'].forEach(function(k){delete ef[k];});ef.bag_key=key;
      return Object.assign({},r,{rounds:(r.rounds||[]).concat([{id:ptUuid(),key:key,reason:reason,note:note,at:new Date().toISOString(),by:(props.currentUser||{}).full_name||(props.currentUser||{}).name||'',row:snap,orig:orig}]),
        time:nowTime(),opDate:new Date().toISOString().slice(0,10),cartonWt:'',notes:'',pass:null,defects:emptyDefects(),extraFields:ef});});}
  function rcUndo(pIdx,row,label){var o=(row.rounds||[])[(row.rounds||[]).length-1];if(!o)return;
    ptUndoChecked(function(){return supabase.from('pt_bag_recycles').select('id').eq('id',o.id).then(function(r){return r.error?r:{hit:(r.data||[]).length>0};});},
      function(){rcPutBack(pIdx,row);},
      function(){rcPatch(pIdx,row.id,function(r){return Object.assign({},r,{rounds:(r.rounds||[]).map(function(q){return q.id===o.id?Object.assign({},q,{saved:true}):q;})});});
        return 'The recycle of '+label+' was already saved: your last save went through. Both samples stay in its history.';});}
  function rcPutBack(pIdx,row){if(rcHas(row)&&!window.confirm('Put the original sample back?\n\nWhat you entered for the new sample of this bag will be cleared.'))return;
    rcPatch(pIdx,row.id,function(r){var k=(r.rounds||[]).slice(),l=k.pop();return l?Object.assign({},l.orig,{rounds:k}):r;});}
  /* a recycled bag counts again once its new sample has PASS/FAIL (and a weight, when the original had one) */
  var rcWait=(function(){var o=[];allRows.forEach(function(r,i){var L=r.rounds||[];if(!L.length)return;var was=((L[L.length-1].row||{}).extraFields||{}).sample_kg;if((r.pass!==true&&r.pass!==false)||(ptNum(was)>0&&!(ptNum((r.extraFields||{}).sample_kg)>0)))o.push('B'+(i+1));});return o;})();
  /* no lot grade while bags that were copied or recycled are still empty: they would count as 0% */
  var ptWait=reOf?(function(){var o=[];allRows.forEach(function(r,i){if((r.pass!==true&&r.pass!==false)||rcWait.indexOf('B'+(i+1))>=0)o.push('B'+(i+1));});return o;})():rcWait;
  function rcPayload(){var o=[];var add=function(r,label){(r.rounds||[]).forEach(function(q){o.push({id:q.id,bag_key:q.key,label:label,reason:q.reason,note:q.note||null,at:q.at,snapshot:q.row});});};
    allRows.forEach(function(r,i){add(r,'B'+(i+1));});removedBags.forEach(function(e){if(e.row)add(e.row,e.label);});return o;}
  function rcBtn(pIdx,row,ri,big){if(!ptRepeatOn)return null;var ok=rcHas(row);
    return ce('button',{type:'button',disabled:!ok,title:ok?'Recycle B'+(ri+1)+' and sample it again':'Nothing to recycle yet: B'+(ri+1)+' is empty','aria-label':'Recycle bag B'+(ri+1),onKeyDown:function(e){e.stopPropagation();},onClick:function(e){e.stopPropagation();setRcAsk({pIdx:pIdx,id:row.id,label:'B'+(ri+1)});},
      style:Object.assign({border:'1px solid var(--green-border)',background:'var(--green-bg)',color:'var(--green)',cursor:ok?'pointer':'default',opacity:ok?1:.4},big?{flex:1,minHeight:42,borderRadius:6,fontSize:13,fontWeight:600}:{width:20,height:20,borderRadius:4,fontSize:12,lineHeight:1,padding:0})},big?'\u267b Recycle and sample again \u2014 \u062a\u062f\u0648\u064a\u0631':'\u267b');}
  function rcLine(pIdx,row,ri,mobile){var L=rcAll(row);return L.map(function(o,k){var r=o.row,ef=r.extraFields||{},lastOne=k===L.length-1,open=!!rcOpen[o.id];
    var c=function(l,x,col){return ce('span',{key:l,style:{whiteSpace:'nowrap'}},ce('span',{style:{color:'var(--text3)'}},l+' '),ce('b',{style:{fontFamily:'var(--font-mono)',fontWeight:600,color:col||'var(--text2)'}},x));};
    return ce('div',{key:o.id,className:mobile?undefined:'pt-rcl',style:{boxSizing:'border-box',display:'flex',flexWrap:'wrap',alignItems:'center',gap:'4px 14px',padding:mobile?'8px 12px':'6px 14px 7px 44px',fontSize:11,background:'#f3f1ea',borderBottom:'1px solid var(--border)'}},
      ce('span',{style:{fontWeight:700,fontSize:10,background:'#fff',border:'1px solid var(--border2)',borderRadius:10,padding:'1px 8px',color:'var(--text2)'}},'\ud83d\udd12 B'+(ri+1)+' \u00b7 '+(L.length>1?'sample '+(k+1):'before recycling')),
      c('Sample',ef.sample_kg?ef.sample_kg+' kg':'\u2014'),c('Bag',r.cartonWt?r.cartonWt+' kg':'\u2014'),c('Sand',ef.sand_kg?ef.sand_kg+' kg':'\u2014'),
      defSections.map(function(sec){return c(sec.section,ptSecSum(r.defects,defSections,sec.section).toFixed(2));}),c('Total',rcTot(r).toFixed(2)+'%','var(--text)'),
      r.pass!==null&&ce('b',{style:{color:r.pass===false?'var(--red)':'var(--green)'}},r.pass===false?'FAIL':'PASS'),
      ce('span',{style:{color:'var(--text3)'}},ptRcWho(o)+(o.saved?'':' \u00b7 not saved yet')),
      ce('span',{style:{marginLeft:'auto',display:'inline-flex',gap:6}},
        ce('button',{type:'button',className:'btn btn-secondary btn-sm',style:{padding:'1px 8px'},'aria-expanded':open,onClick:function(){var x={};x[o.id]=!open;setRcOpen(Object.assign({},rcOpen,x));}},open?'Hide defects':'Show defects'),
        lastOne&&!o.saved&&ce('button',{type:'button',className:'btn btn-secondary btn-sm',style:{padding:'1px 8px'},onClick:function(){rcUndo(pIdx,row,'B'+(ri+1));}},'Undo')),
      open&&ce(PtDefCompare,{a:r,b:lastOne?(rcHas(row)?row:null):L[k+1].row,sections:defSections}));});}
  function rcSummary(){var n=allRows.filter(function(r){return rcAll(r).length;});
    if(!n.length&&!ptWait.length&&rcLog!==null) return null;
    var before=allRows.reduce(function(t,r){var L=rcAll(r);return t+rcTot(L.length?L[0].row:r);},0)/(allRows.length||1),mono={fontFamily:'var(--font-mono)'},w=ptWait.length;
    return ce('div',{role:'status',style:{display:'flex',flexWrap:'wrap',gap:'4px 12px',alignItems:'center',margin:'0 0 10px',padding:'9px 12px',border:'1px solid '+(w?'var(--amber-border)':'var(--green-border)'),background:w?'var(--amber-bg)':'var(--green-bg)',borderRadius:8,fontSize:12}},
      rcLog===null&&ce('span',{style:{color:'var(--red)'}},'The original samples of the recycled bags did not load. They are safe; reopen the inspection to see them.'),
      n.length>0&&ce('b',{style:{color:'var(--green)'}},'\u267b '+n.length+' bag'+(n.length>1?'s':'')+' recycled'),
      n.length>0&&!(reOf&&w)&&ce('span',null,'Lot before recycling ',ce('b',{style:mono},before.toFixed(2)+'%'),' \u2192 now ',w?'\u2014':ce('b',{style:Object.assign({color:'var(--green)'},mono)},avgTotal.toFixed(2)+'%')),
      w?ce('span',{style:{color:'#8a5a10',fontWeight:600}},'Waiting for '+(reOf&&w>3?w+' bags':ptWait.join(', '))+'. The lot grade shows once '+(w>1?'they have':'it has')+' a sample and PASS or FAIL.'):n.length>0&&ce('span',{style:{color:'var(--text3)'}},'Grade and decision use the new sample.'));}
  /* ── 2nd inspection: banner, and the question when the same goods were inspected before ── */
  function ptReBanner(){
    var box=function(amber,kids){return ce('div',{style:{display:'flex',flexWrap:'wrap',alignItems:'center',gap:'6px 14px',padding:'11px 14px',margin:'0 0 12px',borderRadius:10,border:'1px solid var(--amber-border)',background:'var(--amber-bg)',fontSize:13,lineHeight:1.45}},kids);};
    if(!ptRepeatOn)return null;
    var last=function(b){return b.id+', '+b.date+(b.totalDefect!=null?', '+(+b.totalDefect).toFixed(1)+'%':'')+', '+b.status;};
    if(isEdit&&batch){var up=ptLk.of[batch.id],nx=ptLk.next[batch.id];if(!up&&!nx)return null;var f=allBatches.filter(function(b){return b.id===up;})[0],wy=ptLk.why[batch.id]||{};
      return box(1,[ce('b',{key:1},up?ptOrd(ptChain(batch.id).indexOf(batch.id)+1)+' inspection of these goods':'1st inspection of these goods'),up&&ce('span',{key:2},'Before: '+(f?last(f):up)+(f&&f.date?' ('+(ptDays(f.date,date)==='same day'?'same day':ptDays(f.date,date)+' earlier')+')':'')),up&&wy.reason&&ce('span',{key:3,style:{color:'var(--text3)'}},ptReason(PT_RE_ALL,wy.reason)+(wy.note?' \u2014 \u201c'+wy.note+'\u201d':'')),
        nx&&ce('b',{key:4,style:{color:'#8a5a10'}},'Replaced by '+nx+'. That one counts.')]);}
    if(reOf)return box(1,[ce('b',{key:1},ptOrd(ptChain(reOf.id).length+1)+' inspection of '+(reOf.lot?'LOT '+reOf.lot:'the same goods')),
      ce('span',{key:2},'Before: '+last({id:reOf.id,date:reOf.date,totalDefect:reOf.total,status:reOf.status})+' ('+(ptDays(reOf.date,date)==='same day'?'same day':ptDays(reOf.date,date)+' earlier')+')'),
      _d.reBags>0&&ce('span',{key:3,style:{color:'var(--text3)'}},'Header copied, with '+_d.reBags+' empty bag'+(_d.reBags>1?'s':'')+' like last time. Remove the ones you do not sample.'),
      ce('span',{key:4,style:{display:'inline-flex',flexWrap:'wrap',gap:8,alignItems:'center'}},
        ce('select',{className:'form-select','aria-label':'Reason for the second inspection',value:reReason,style:{width:'auto',minWidth:170,borderColor:reReason?undefined:'var(--red)'},onChange:function(e){markDirty();setReReason(e.target.value);}},ce('option',{value:''},'\u2014 Why again? \u2014'),PT_RE_REASONS.map(function(r){return ce('option',{key:r[0],value:r[0]},r[1]);})),
        ce('button',{type:'button',className:'btn btn-secondary btn-sm',onClick:function(){if(!window.confirm('Save this as a separate inspection, not linked to '+reOf.id+'?\n\nWhat you entered stays. Both will count.'))return;markDirty();setReNo(reOf.id);setReOf(null);setReReason('');setReNote('');}},'Not a repeat'))]);
    var L=(lot||'').trim(),ref=ptShipRef().trim().toUpperCase(),full=transportMode==='vessel'?!!(vessel.trim()&&truckNo.trim()):ref.replace(/[^A-Z0-9]/g,'').length>=10;
    var m=(L||full)&&allBatches.filter(function(b){var bl=(b.lot||'').trim();return b.packhouse===packhouse.id&&(b.crop||b.cropId)===cropId&&(b.season||'')===(config.activeSeason||'')&&b.date<date&&b.id!==reNo&&ptCanRepeat(b)&&(L&&bl?bl===L:full&&(b.container||'').trim().toUpperCase()===ref);}).sort(function(a,b){return b.date>a.date?1:-1;})[0];
    if(!m||(rep&&rep.hit))return null; /* one question at a time */
    return box(1,[ce('span',{key:1,style:{flex:'1 1 300px'}},ce('b',null,(m.lot&&m.lot===L?'LOT '+L:ref)+' was inspected '+ptDays(m.date,date)+' ago'),' ('+last(m)+'). Is this a second inspection of the same goods?'),
      ce('span',{key:2,style:{display:'inline-flex',gap:8}},ce('button',{type:'button',className:'btn btn-primary btn-sm',onClick:function(){markDirty();setReOf(ptReInfo(m));}},'Yes, second inspection'),ce('button',{type:'button',className:'btn btn-secondary btn-sm',onClick:function(){setReNo(m.id);}},'No'))]);
  }
  function ptDefectPanel(pIdx,row,ri){
    return ce('div',{style:{background:'#f8f4f0',borderBottom:'1px solid var(--border)',padding:'10px 14px',position:'sticky',left:0,width:'100cqw',boxSizing:'border-box'}},
      ce('div',{style:{fontSize:11,fontWeight:600,color:'var(--text3)',marginBottom:8,textTransform:'uppercase',letterSpacing:'.06em'}},'Bag B'+(ri+1)+' — all defects'+((row.extraFields||{}).size_grade?' · size measured against '+(row.extraFields||{}).size_grade:''),ce('span',{style:{marginLeft:10,fontWeight:500,textTransform:'none',letterSpacing:0,color:ptSampleIssue(row)?'var(--red)':'var(--text3)'}},ptNum((row.extraFields||{}).sample_kg)>0?'Enter kg — % is calculated from the '+(row.extraFields||{}).sample_kg+' kg sample':'Enter the sample weight first — % is calculated from it')),
      ce('div',{className:'pt-def-grid',style:{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,256px),1fr))',gridTemplateRows:'auto 1fr',gap:8,alignItems:'start'}},
        defSections.map(function(sec){
          var secBg=secBgFor(sec),secText=secTextFor(sec);
          return ce('div',{key:sec.section,style:{gridRow:(sec.items||[]).length>12?'span 2':undefined,background:'var(--card)',borderRadius:8,border:'1px solid var(--border)',overflow:'hidden'}},
            ce('div',{style:{background:secBg,color:secText,padding:'4px 10px',fontSize:10,fontWeight:700,letterSpacing:'.05em',textTransform:'uppercase'}},sec.section+' — '+(sec.sectionAr||'')+' · '+ptRowSec(row,sec.section).toFixed(2)),
            ce('div',{style:{padding:'6px 8px'}},
              ptDefCols(),sec.items.map(function(def){return ptDefLine(pIdx,row,def,false);})));
        })));
  }
  function ptTiles(row,isExp,mobile){
    return defSections.map(function(sec){
      var secTotal=ptRowSec(row,sec.section);
      var secOver=sec.items.some(function(d){var thresh=(Number(d.thresh)>0)?Number(d.thresh):(thresholds[d.key]!==undefined?thresholds[d.key]:0);var v=parseFloat(row.defects[d.key])||0;return thresh===0?v>0:v>thresh;});
      var secBg=secBgFor(sec),secText=secTextFor(sec);
      return ce('div',{key:sec.section,role:'button',tabIndex:0,onClick:function(){setExpandedRow(isExp?null:row.id);},onKeyDown:function(e){if(e.key==='Enter'||e.key===' '){e.preventDefault();setExpandedRow(isExp?null:row.id);}},
        title:isExp?'Hide defects':'Enter '+sec.section+' defects',
        style:{textAlign:'center',padding:mobile?'6px 4px':'3px 2px',borderRadius:mobile?6:4,cursor:'pointer',minHeight:mobile?40:undefined,outline:isExp?'2px solid var(--accent)':'none',outlineOffset:-2,background:secOver?'var(--red-bg)':secBg,border:'1px solid '+(secOver?'var(--red-border)':'transparent')}},
        mobile&&ce('div',{style:{fontSize:9,color:secOver?'var(--red)':secText,fontWeight:700,textTransform:'uppercase',letterSpacing:'.04em',marginBottom:2}},sec.section),
        ce('div',{style:{fontFamily:'var(--font-mono)',fontSize:mobile?15:12,fontWeight:600,color:secOver?'var(--red)':secText}},secTotal>0?secTotal.toFixed(2):'—'),
        !mobile&&ce('div',{style:{fontSize:8,color:secOver?'var(--red)':secText,opacity:.7}},sec.items.length+' items'));
    });
  }
  function ptBagsDesktop(pIdx,pallet,pRows){
    var secCols=defSections.map(function(){return '62px';}).join(' ')||'62px';
    var pair=ptIsMixed;
    var gridTpl='30px '+(pair?'92px ':'110px ')+(pair?'118px 82px 160px ':'118px 76px 160px ')+'108px 72px 104px 76px 74px 94px 64px 122px 66px '+secCols+' 64px 120px 50px 20px';
    var hdr=['','Variety','Farm','Pivot','Trace code','Date',['Sample kg','وزن العينة'],'Bag type','Size',['Bag kg','وزن معياري'],['Actual Bag kg','وزن مقياسي'],'Peat kg',['Sand kg · %','رمل او شوائب'],'Sewing'].concat(defSections.map(function(s){return s.section;})).concat(['Total','Notes','P/F','']);
    /* header row and bag numbers stay in place while the bags scroll (Tarek 2026-12-16). Classes, not inline styles:
       the glass theme makes every inline-sticky element see-through and rounded. */
    var PT_PIN_CSS='.pt-hd{position:sticky;top:0;z-index:4;background:#f3efe7}.pt-pin{position:sticky;left:0;z-index:2;align-self:stretch;margin:-5px 0 -5px -14px;padding:5px 0 5px 14px}.pt-hd .pt-pin{background:#f3efe7}.pt-rcl{position:sticky;left:0;width:100cqw}';
    return ce('div',{style:{minWidth:'max-content'}},ce('style',null,PT_PIN_CSS),
      ce('div',{className:'pt-hd',style:{display:'grid',gridTemplateColumns:gridTpl,gap:4,padding:'5px 14px',borderBottom:'1px solid var(--border2)'}},
        hdr.map(function(h,i){return ce('div',{key:i,className:i===0?'pt-pin':undefined,style:{fontSize:10,fontWeight:600,color:'var(--text3)',textTransform:'uppercase',letterSpacing:'.04em',textAlign:'center'}},Array.isArray(h)?[h[0],ce('div',{key:'ar',style:{fontSize:9,fontWeight:400,textTransform:'none',letterSpacing:0}},h[1])]:h);})),
      pRows.map(function(row,ri){
        var isExp=expandedRow===row.id;var ef=row.extraFields||{};
        var rowCrit=(parseFloat(row.defects.pt_tuber_moth)||0)>0;
        var tot=defSections.reduce(function(t,sec){return t+ptRowSec(row,sec.section);},0);
        var fc=ptFarmCells(row,pIdx,false);
        return ce('div',{key:row.id},
          ce('div',{style:{display:'grid',gridTemplateColumns:gridTpl,gap:4,padding:'5px 14px',borderBottom:isExp?'none':'1px solid var(--border)',background:rowCrit?'#fff8f8':ri%2===0?'transparent':'rgba(0,0,0,.015)',alignItems:'center'}},
            ce('div',{role:'button',tabIndex:0,onClick:function(){setExpandedRow(isExp?null:row.id);},onKeyDown:function(e){if(e.key==='Enter'){setExpandedRow(isExp?null:row.id);}},className:'pt-pin',title:isExp?'Hide defects':'Open defect entry (B'+(ri+1)+')',style:{display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',gap:2,cursor:'pointer',userSelect:'none',background:rowCrit?'#fff8f8':ri%2===0?'#fdfcfa':'#f9f8f5'}},
              ce('span',{style:{fontSize:9,fontWeight:700,color:'var(--text3)',lineHeight:1}},'B'+(ri+1)),
              ce('div',{style:{width:20,height:20,borderRadius:4,background:isExp?'var(--accent)':'transparent',border:'1px solid '+(isExp?'var(--accent)':'var(--border2)'),display:'flex',alignItems:'center',justifyContent:'center',fontSize:13,fontWeight:600,lineHeight:1,color:isExp?'#fff':'var(--text3)'}},isExp?'−':'+'),rcBtn(pIdx,row,ri)),
            ptVarCell(row,pIdx,false),
            fc[0],fc[1],fc[2],
            ce('input',{type:'date',value:row.opDate||'',onChange:function(e){updateRowField(pIdx,row.id,'opDate',e.target.value);},'aria-label':'Bag date',style:Object.assign({},PT_CELL,{fontSize:11,fontFamily:'var(--font-mono)'})}),
            ptSampleInput(row,pIdx,false),
            ptSelect(ef.package_type||'',PT_BAG_TYPES.map(function(b){return b.name;}),function(v){ptPatchEF(pIdx,row.id,{package_type:v});},null,'Bag type',null,true),
            ptSelect(ef.size_grade||'',PT_SIZE_GRADES,function(v){ptPatchEF(pIdx,row.id,{size_grade:v});},{fontFamily:'var(--font-mono)'},'Size grade',null,true),
            ptWeightInput(row,pIdx,false),
            ptActualInput(row,pIdx,false),
            ptPeatInput(row,pIdx,false),
            ptSandInput(row,pIdx,false),
            ptSewing(row,pIdx,false),
            ptTiles(row,isExp,false),
            ce('div',{style:{fontFamily:'var(--font-mono)',fontSize:12,fontWeight:700,textAlign:'center',color:rowCrit?'var(--red)':'var(--text)'}},tot.toFixed(2)+'%'),
            ce('input',{style:Object.assign({},PT_CELL,{fontSize:11}),placeholder:'Notes…',value:row.notes||'','aria-label':'Bag notes',onChange:function(e){updateRowField(pIdx,row.id,'notes',e.target.value);}}),
            ce('div',{'data-pf-missing':(row.pass!==true&&row.pass!==false&&validErrs.some(function(e){return e.indexOf('Mark PASS')===0;}))?'true':undefined,style:Object.assign({display:'flex',flexDirection:'column',gap:2,borderRadius:4},(row.pass!==true&&row.pass!==false&&validErrs.some(function(e){return e.indexOf('Mark PASS')===0;}))?{outline:'2px solid var(--red)',outlineOffset:1}:{})},
              ce('button',{style:{padding:'2px 4px',fontSize:9,fontWeight:700,borderRadius:3,border:'1px solid '+(row.pass===true?'var(--green)':'var(--border2)'),background:row.pass===true?'var(--green)':'transparent',color:row.pass===true?'#fff':'var(--text3)',cursor:'pointer',lineHeight:1.2},onClick:function(){updateRowField(pIdx,row.id,'pass',true);}},'PASS'),
              ce('button',{style:{padding:'2px 4px',fontSize:9,fontWeight:700,borderRadius:3,border:'1px solid '+(row.pass===false?'var(--red)':'var(--border2)'),background:row.pass===false?'var(--red)':'transparent',color:row.pass===false?'#fff':'var(--text3)',cursor:'pointer',lineHeight:1.2},onClick:function(){updateRowField(pIdx,row.id,'pass',false);}},'FAIL')),
            ce('button',{style:{background:'none',border:'none',cursor:'pointer',color:'var(--text3)',fontSize:14,padding:0,lineHeight:1},title:'Remove bag','aria-label':'Remove bag B'+(ri+1),onClick:function(){removeRow(pIdx,row.id);}},pRows.length>1?'×':'')),
          isExp&&ptDefectPanel(pIdx,row,ri),rcLine(pIdx,row,ri,false));
      }),
      ce('div',{className:'pt-rcl',style:{boxSizing:'border-box',display:'flex',alignItems:'center',justifyContent:'flex-end',gap:14,padding:'8px 14px',background:'var(--bg2)',borderTop:'2px solid var(--border2)',flexWrap:'wrap'}},
        ce('span',{style:{fontSize:11,color:'var(--text3)'}},pRows.length+' bag'+(pRows.length!==1?'s':'')+' · lot average (plain mean of the bags)'),
        !ptWait.length&&ce('span',{style:{fontFamily:'var(--font-mono)',fontSize:11,color:'var(--text2)'}},'Rots '+ptRots.toFixed(2)+' · Skin '+ptSkin.toFixed(2)+' · Size '+ptSizeTot.toFixed(2)),
        ce('span',{style:{fontSize:12,fontWeight:700,fontFamily:'var(--font-mono)',color:avgTotal>10?'var(--red)':avgTotal>5?'var(--amber)':'var(--green)'}},'Lot total: '+(ptWait.length?'\u2014':avgTotal.toFixed(2)+'%')),
        ptMoth&&ce('span',{className:'badge badge-fail',style:{fontSize:10}},'Tuber moth')));
  }
  function ptBagCardBody(pIdx,row){
    var ef=row.extraFields||{};var fc=ptFarmCells(row,pIdx,true);
    var lab=function(t){return ce('div',{style:{fontSize:10,color:'var(--text3)',fontWeight:600,textTransform:'uppercase',marginBottom:4}},t);};
    var big={width:'100%',padding:'8px 10px',border:'1px solid var(--border2)',borderRadius:6,fontSize:15,fontFamily:'var(--font-mono)',background:'var(--card)',minHeight:40};
    return ce('div',{className:'sample-card-grid',style:{display:'grid',gridTemplateColumns:'minmax(0,1fr) minmax(0,1fr)',gap:8, /* equal columns: the date input no longer squeezes Bag type */padding:'10px 12px',borderBottom:'1px solid var(--border)'}},
      ce('div',{style:{gridColumn:'span 2'}},lab('Variety'),ptVarCell(row,pIdx,true)),
      ce('div',null,lab('Farm'),fc[0]),
      ce('div',null,lab('Pivot'),fc[1]),
      ce('div',{style:{gridColumn:'span 2'}},lab('Trace code'),fc[2]),
      ce('div',{style:{gridColumn:'span 2'}},lab('Date'),ce('input',{style:big,type:'date',value:row.opDate||'',onChange:function(e){updateRowField(pIdx,row.id,'opDate',e.target.value);}})),
      ce('div',{style:{gridColumn:'span 2'}},lab('Sample weight kg — وزن العينة'),ptSampleInput(row,pIdx,true)),
      ce('div',null,lab('Bag type'),ptSelect(ef.package_type||'',PT_BAG_TYPES.map(function(b){return b.name;}),function(v){ptPatchEF(pIdx,row.id,{package_type:v});},{fontSize:14,padding:'8px 10px',minHeight:40},'Bag type',null,true)),
      ce('div',null,lab('Size'),ptSelect(ef.size_grade||'',PT_SIZE_GRADES,function(v){ptPatchEF(pIdx,row.id,{size_grade:v});},{fontSize:14,padding:'8px 10px',minHeight:40,fontFamily:'var(--font-mono)'},'Size grade',null,true)),
      ce('div',null,lab('Bag kg وزن معياري'),ptWeightInput(row,pIdx,true)),
      ce('div',null,lab('Actual Bag kg وزن مقياسي'),ptActualInput(row,pIdx,true)),
      ce('div',null,lab('Peat kg'),ptPeatInput(row,pIdx,true)),
      ce('div',null,lab('Sand kg · % — رمل او شوائب'),ptSandInput(row,pIdx,true)),
      ce('div',null,lab('Sewing'),ptSewing(row,pIdx,true)),
      ce('div',{style:{gridColumn:'span 2'}},lab('Notes'),ce('input',{style:Object.assign({},big,{fontFamily:'var(--font-body)',fontSize:14}),placeholder:'Notes…',value:row.notes||'',onChange:function(e){updateRowField(pIdx,row.id,'notes',e.target.value);}})),
      ptRepeatOn&&ce('div',{style:{gridColumn:'span 2',display:'flex'}},rcBtn(pIdx,row,pallets[pIdx].rows.indexOf(row),true)),
      rcAll(row).length>0&&ce('div',{style:{gridColumn:'span 2',margin:'0 -12px -10px'}},rcLine(pIdx,row,pallets[pIdx].rows.indexOf(row),true)));
  }
  function ptLotSummaryCard(){
    var bands=[['A','Rots < 0.5% and skin < 3%'],['B','Rots ≤ 1% and skin ≤ 10%'],['C','Above B']];
    var tile=function(l,v,s,col){return ce('div',{style:{background:'var(--card)',border:'1px solid var(--border)',borderRadius:'var(--r2)',padding:'10px 12px',minWidth:0}},
      ce('div',{style:{fontSize:11,color:'var(--text3)'}},l),ce('div',{style:{fontFamily:'var(--font-mono)',fontSize:20,fontWeight:700,color:col||'var(--text)'}},v),ce('div',{style:{fontSize:10,color:'var(--text3)'}},s));};
    return ce('div',{className:'card',style:{marginBottom:12}},
      ce('div',{className:'section-title'},ce('div',{className:'section-title-bar',style:{background:'#8a6a2e'}}),'Lot summary — ملخص اللوط'),
      ce('div',{style:{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(140px,1fr))',gap:8}},
        tile('Total rots (lot avg)',ptRots.toFixed(2)+'%','grade A below 0.5%',ptRots>=0.5?'var(--red)':'var(--green)'),
        tile('Total skin (lot avg)',ptSkin.toFixed(2)+'%','grade A below 3%',ptSkin>=3?'var(--red)':'var(--green)'),
        tile('Over + under size',ptSizeTot.toFixed(2)+'%','in the grand total'),
        tile('Grand total',avgTotal.toFixed(2)+'%',allRows.length+' bag'+(allRows.length!==1?'s':'')+' · plain mean'),
        ce('div',{style:{background:'var(--card)',border:'1px solid var(--border)',borderRadius:'var(--r2)',padding:'10px 12px'}},
          ce('div',{style:{fontSize:11,color:'var(--text3)',marginBottom:4}},'Grade (الشحن bands)'),
          ce('div',{style:{display:'flex',gap:4,flexWrap:'wrap'}},bands.map(function(b){var on=ptLotGrade===b[0];var col=b[0]==='A'?'var(--green)':b[0]==='B'?'var(--amber)':'var(--red)';
            return ce('span',{key:b[0],title:b[1],style:{fontSize:11,fontWeight:on?700:500,borderRadius:6,padding:'3px 8px',border:'1px solid '+(on?col:'var(--border2)'),background:on?col:'transparent',color:on?'#fff':'var(--text3)'}},b[0]);})),
          ptMoth&&ce('div',{style:{fontSize:10,color:'var(--red)',fontWeight:600,marginTop:4}},'C because tuber moth was found — zero tolerance'))));
  }
  /* ── POTATOES: header in four groups (Lot · Variety · Origin · Client) ─────────────────────
     Its own layout so no orchards-only gaps (class/carton/wax/packing are hidden for potatoes).
     Same state + setters as the orchards header; farm/pivot pairs are a list view over
     farm..farm4 + additionalFarms so removing a middle pair shifts the rest up. */
  function ptTick(k){return preFilled&&ce('button',{type:'button','aria-label':'Confirm '+k,onClick:function(){confirmUnit(k);},style:{background:unitConfirmed[k]?'var(--green)':'transparent',border:'1.5px solid '+(unitConfirmed[k]?'var(--green)':'var(--amber)'),borderRadius:'50%',width:18,height:18,display:'flex',alignItems:'center',justifyContent:'center',cursor:'pointer',flexShrink:0,padding:0}},ce('span',{style:{fontSize:10,color:unitConfirmed[k]?'#fff':'var(--amber)',lineHeight:1}},'✓'));}
  function ptAmber(k){return preFilled&&!unitConfirmed[k]?{borderColor:'var(--amber)',boxShadow:'0 0 0 2px #e8c87a44'}:{};}
  function ptLbl(text,k,extra){return ce('label',{className:'form-label',style:{display:'flex',alignItems:'center',justifyContent:'space-between',gap:6}},ce('span',null,text,extra||null),k?ptTick(k):null);}
  function ptPairs(){
    var nm=function(v){return (v==='__selecting__')?'':(v||'');};
    var L=[{name:nm(farm),plot:plot||''}];
    if(farm2) L.push({name:nm(farm2),plot:plot2||''});
    if(farm2&&farm3) L.push({name:nm(farm3),plot:plot3||''});
    if(farm2&&farm3&&farm4){L.push({name:nm(farm4),plot:plot4||''});(additionalFarms||[]).forEach(function(af){L.push({name:af.farmName||'',plot:af.plot||''});});}
    return L;
  }
  function ptSetPairs(L){
    markDirty();
    var g=function(i,k){return L[i]?(L[i][k]||''):'';};
    setFarm(g(0,'name'));setPlot(g(0,'plot'));
    setFarm2(L[1]?(L[1].name||'__selecting__'):'');setPlot2(g(1,'plot'));
    setFarm3(L[2]?(L[2].name||'__selecting__'):'');setPlot3(g(2,'plot'));
    setFarm4(L[3]?(L[3].name||'__selecting__'):'');setPlot4(g(3,'plot'));
    setAdditionalFarms(L.slice(4).map(function(x){return {farmId:(config.farmsIdMap&&config.farmsIdMap[x.name])||'',farmName:x.name||'',plot:x.plot||''};}));
  }
  function ptPhSelect(label,opts,val,set){
    return ce('div',{className:'form-field'},ce('label',{className:'form-label'},label),
      ce('select',{className:'form-select','aria-label':label,value:val,disabled:ptPhState!=='ok',onChange:function(e){markDirty();set(e.target.value);}},
        ce('option',{value:''},'— Select —'),opts.map(function(o){return ce('option',{key:o[0],value:o[0]},o[1]+' '+o[2]);})),
      ptPhState==='off'&&ce('div',{style:{fontSize:11,color:'var(--amber)',marginTop:3}},'Not available yet'));
  }
  function ptHeaderBody(){
    var pairs=ptPairs();
    var farmOpts=function(cur){var o=farms.slice();if(cur&&o.indexOf(cur)<0)o.push(cur);return o;};
    var varOpts=((config.varietiesFull||{})[cropId]||[]).map(function(v){return v.name;});
    return ce(React.Fragment,null,
      /* LOT */
      ce('div',{className:'hdr-grp',style:{borderTop:0,paddingTop:0}},'Lot — اللوط'),
      ce('div',{className:'grid4',style:{marginBottom:6}},
        ce('div',{className:'form-field'},ce('label',{className:'form-label'},'Date'),ce('input',{className:'form-input',type:'date',value:date,onChange:function(e){setDate(e.target.value);}})),
        ce('div',{className:'form-field','data-field':'lot'},ce('label',{className:'form-label'},'LOT No',ce('span',{style:{fontWeight:400,color:'var(--text3)',textTransform:'none',letterSpacing:0}},' — optional')),ce('input',{className:'form-input',value:lot,inputMode:'numeric',onChange:function(e){setLot(e.target.value);},onBlur:function(e){prefillFromLot(e.target.value);},placeholder:'e.g. 10001'})),
        rep&&rep.box(validErrs.length>0),
        ce('div',{className:'form-field'},ce('label',{className:'form-label'},'Shipment type ',ce('span',{style:{fontWeight:400,textTransform:'none',letterSpacing:0}},'نوع الشحن'),ce('span',{style:{color:'var(--red)',marginLeft:3}},'*')),
          ce('div',{role:'group','aria-label':'Shipment type',style:{display:'flex',border:'1px solid var(--border2)',borderRadius:6,overflow:'hidden'}},
            [['container','Container','حاويه'],['vessel','Vessel','مركب']].map(function(o,k){var on=transportMode===o[0];
              return ce('button',{key:o[0],type:'button','aria-pressed':on,onClick:function(){if(on)return;markDirty();setTransportMode(o[0]);if(o[0]==='vessel'){setContainer('');}else{setVessel('');}if(preFilled)confirmUnit('container');},
                style:{flex:1,border:0,borderLeft:k?'1px solid var(--border2)':0,background:on?'var(--accent)':'#fff',color:on?'#fff':'var(--text2)',fontSize:13,fontWeight:500,padding:'8px 6px',cursor:'pointer',minHeight:38}},o[1]+' ',ce('span',{style:{opacity:.75,fontSize:11}},o[2]));}))),
        ce('div',{className:'form-field'},ce('label',{className:'form-label'},'Truck No ',ce('span',{style:{fontWeight:400,textTransform:'none',letterSpacing:0}},'رقم العربيه'),ce('span',{style:{fontWeight:400,color:'var(--text3)',textTransform:'none',letterSpacing:0}},' — optional')),
          ce('input',{className:'form-input','data-field':'truck',value:truckNo,inputMode:'numeric',onChange:function(e){markDirty();setTruckNo(e.target.value);},placeholder:'truck number',style:{fontFamily:'var(--font-mono)'}}))
      ),
      ce('div',{className:'grid4',style:{marginBottom:6}},
        transportMode==='vessel'
          ?ce('div',{className:'form-field pt-s2','data-field':'vessel'},ptLbl('Vessel Name','container',ce('span',null,' ',ce('span',{style:{fontWeight:400,textTransform:'none',letterSpacing:0}},'اسم المركب'),ce('span',{style:{color:'var(--red)',marginLeft:3}},'*'))),
              ce('input',{className:'form-input',list:'pt-vessels',value:vessel,onChange:function(e){markDirty();setVessel(e.target.value);if(preFilled)confirmUnit('container');},placeholder:'e.g. MV Nour Al Sahel',style:ptAmber('container')}),
              ce('datalist',{id:'pt-vessels'},vesselOpts.map(function(v){return ce('option',{key:v,value:v});})),
              vessel.trim()&&ce('div',{style:{fontSize:11,color:'var(--text3)',marginTop:3}},'Shipment reference ',ce('span',{style:{fontFamily:'var(--font-mono)'}},ptShipRef())))
          :ce('div',{className:'form-field pt-s2'},ptLbl('Container No','container',ce('span',{style:{fontWeight:400,color:'var(--text3)',textTransform:'none',letterSpacing:0}},' — optional, set at loading')),
              ce('input',{className:'form-input',value:container,onChange:function(e){markDirty();setContainer(e.target.value);if(preFilled)confirmUnit('container');},placeholder:'e.g. AMCU 9327595',style:ptAmber('container')})),
        ptPhSelect('Packing location',PT_PACK_LOC,packLoc,setPackLoc),
        ptPhSelect('Harvest type',PT_HARVEST,harvestType,setHarvestType)
      ),
      ce(PtLoggers,{value:loggers,disabled:ptPhState!=='ok',onChange:function(L){markDirty();setLoggers(L);}}),
      /* VARIETY */
      ce('div',{className:'hdr-grp'},'Variety — الصنف'),
      ce('div',{className:'grid4',style:{marginBottom:6}},
        ce('div',{className:'form-field','data-field':'variety'},ptLbl(varietyType==='mixed'?'Variety 1':'Variety','variety',ce('span',{style:{color:'var(--red)',marginLeft:3}},'*')),
          ce('select',{className:'form-select',value:variety,style:ptAmber('variety'),onChange:function(e){var nv=e.target.value;var oldV=variety;
            setPallets(function(prev){return prev.map(function(p){return Object.assign({},p,{rows:p.rows.map(function(r){return (!r.sampleVariety||r.sampleVariety===oldV)?Object.assign({},r,{sampleVariety:nv}):r;})});});});
            markDirty();setVariety(nv);if(preFilled)confirmUnit('variety');}},
            ce('option',{value:''},'— Select —'),
            varOpts.filter(function(n){return varietyType!=='mixed'||n!==variety2;}).map(function(n){return ce('option',{key:n,value:n},n);}),
            variety&&varOpts.indexOf(variety)<0&&ce('option',{value:variety},variety+' (inactive)'))),
        ce('div',{className:'form-field'},ce('label',{className:'form-label'},'Variety type'),
          ce('div',{className:'pt-seg',role:'group','aria-label':'Variety type'},['single','mixed'].map(function(t){var on=varietyType===t;
            return ce('button',{key:t,type:'button','aria-pressed':on,className:on?'on':'',onClick:function(){markDirty();setVarietyType(t);if(t==='single'){setVariety2('');setCategory2('');}}},t==='single'?'Single':'Mixed');}))),
        varietyType==='mixed'
        ?ce('div',{className:'form-field pt-s2'},ce('label',{className:'form-label'},'Variety 2',ce('span',{style:{color:'var(--red)',marginLeft:3}},'*')),
            ce('select',{className:'form-select',value:variety2,onChange:function(e){markDirty();setVariety2(e.target.value);}},
              ce('option',{value:''},'— Select —'),
              varOpts.filter(function(n){return n!==variety;}).map(function(n){return ce('option',{key:n,value:n},n);})),
            ce('div',{style:{fontSize:11,color:'var(--text3)',marginTop:3}},'Mixed = both varieties inside the same bag. Each bag gets a Variety 1 and a Variety 2 farm / pivot.'))
        :ce('div',{className:'form-field pt-s2'},ce('label',{className:'form-label'},'Extra varieties',ce('span',{style:{fontWeight:400,color:'var(--text3)',textTransform:'none',letterSpacing:0}},' — whole bags of another variety in this lot')),
            ce('div',{className:'pt-chips'},
              extraVarieties.map(function(xv,xi){
                return ce('span',{key:xi,className:'pt-chip'},
                  ce('select',{value:xv,'aria-label':'Extra variety '+(xi+1),onChange:function(e){var nv=e.target.value;var old=xv;markDirty();setExtraVarieties(function(prev){return prev.map(function(v,i){return i===xi?nv:v;});});
                    if(old)setPallets(function(prev){return prev.map(function(p){return Object.assign({},p,{rows:p.rows.map(function(r){return r.sampleVariety===old?Object.assign({},r,{sampleVariety:nv}):r;})});});});}},
                    ce('option',{value:''},'— Select —'),
                    varOpts.filter(function(n){return n===xv||(n!==variety&&extraVarieties.indexOf(n)<0);}).map(function(n){return ce('option',{key:n,value:n},n);})),
                  ce('button',{type:'button','aria-label':'Remove '+(xv||'variety'),title:'Remove',onClick:function(){var gone=xv;markDirty();setExtraVarieties(function(prev){return prev.filter(function(_,i){return i!==xi;});});
                    if(gone)setPallets(function(prev){return prev.map(function(p){return Object.assign({},p,{rows:p.rows.map(function(r){return r.sampleVariety===gone?Object.assign({},r,{sampleVariety:variety}):r;})});});});}},'×'));
              }),
              ce('button',{type:'button',className:'pt-add',onClick:function(){markDirty();setExtraVarieties(function(prev){return prev.concat(['']);});}},'+ Add variety')))
      ),
      /* ORIGIN */
      ce('div',{className:'hdr-grp'},'Origin — farms & pivots'),
      ce('div',{className:'grid4',style:{marginBottom:6}},
        pairs.map(function(pr,i){
          var n=pairs.length>1?' '+(i+1):'';
          return ce('div',{key:i,className:'pt-s2 pt-pair'},
            ce('div',{className:'form-field'},
              ce('label',{className:'form-label',style:{display:'flex',alignItems:'center',justifyContent:'space-between',gap:6}},
                ce('span',null,'Farm'+n),
                ce('span',{style:{display:'inline-flex',gap:6,alignItems:'center'}},
                  i===0&&ptTick('farm'),
                  i>0&&ce('button',{type:'button',className:'pt-rm','aria-label':'Remove farm'+n,onClick:function(){var L=ptPairs();L.splice(i,1);ptSetPairs(L);}},'× Remove'))),
              ce('select',{className:'form-select',value:pr.name,style:i===0?ptAmber('farm'):{},onChange:function(e){var L=ptPairs();var nv=e.target.value;if(L[i].name!==nv)L[i]={name:nv,plot:''};ptSetPairs(L);if(i===0&&preFilled)confirmUnit('farm');}},
                ce('option',{value:''},'— Select farm —'),
                farmOpts(pr.name).map(function(f){return ce('option',{key:f,value:f},f);}))),
            ce('div',{className:'form-field'},ce('label',{className:'form-label'},'Pivot'+n),
              ce('input',{className:'form-input',value:pr.plot,placeholder:'e.g. 11/1',style:{fontFamily:'var(--font-mono)'},onChange:function(e){var L=ptPairs();L[i]=Object.assign({},L[i],{plot:e.target.value});ptSetPairs(L);}})));
        }),
        !hdrLocked&&ce('div',{className:'pt-s2 pt-addtile-wrap'},
          ce('button',{type:'button',className:'pt-addtile',onClick:function(){var L=ptPairs();L.push({name:'',plot:''});ptSetPairs(L);}},'+ Add farm / pivot'))
      ),
      /* CLIENT */
      ce('div',{className:'hdr-grp'},'Client — العميل'),
      ce('div',{className:'grid4',style:{marginBottom:0}},
        ce('div',{className:'form-field pt-s2','data-field':'client'},ce('label',{className:'form-label'},'Client'),
          ce(Typeahead,{value:client,onChange:function(v){markDirty();setClient(v);},options:clients,placeholder:'Type to search client…',minChars:2})),
        ce('div',{className:'form-field'},ce('label',{className:'form-label'},'Country'),
          ce('select',{className:'form-select',value:country,onChange:function(e){markDirty();setCountry(e.target.value);}},
            ce('option',{value:''},'— Select country —'),
            countries.map(function(c){return ce('option',{key:c,value:c},c);}))),
        ce('div',{className:'form-field'},ce('label',{className:'form-label'},'Client sticker'),
          ce('div',{className:'pt-seg',role:'group','aria-label':'Client sticker'},[['Ok','OK'],['Not Ok','Not OK']].map(function(o){var on=labelling===o[0];
            return ce('button',{key:o[0],type:'button','aria-pressed':on,className:on?('on'+(o[0]==='Not Ok'?' bad':'')):'',onClick:function(){markDirty();setLabelling(o[0]);}},o[1]);})))
      )
    );
  }
  /* potatoes: when the header has exactly ONE farm (+ one pivot) or ONE trace code, empty bags take it
     automatically (bag 1 used to start blank). Only fills blanks — never overwrites a bag's pick. */
  React.useEffect(function(){
    {}
    var F=ptHeaderFarms(),T=ptTraceOpts('v1');
    setPallets(function(prev){var changed=false;var next=prev.map(function(p){return Object.assign({},p,{rows:p.rows.map(function(r){
      var ef=r.extraFields||{},patch={};
      if(F.length===1&&!ef.sampleFarm)patch.sampleFarm=F[0];
      var fm=patch.sampleFarm||ef.sampleFarm;if(fm&&!ef.samplePlot){var pv=ptPivotsFor(fm);if(pv.length===1)patch.samplePlot=pv[0];}
      if(T.length===1&&!ef.sampleTrace)patch.sampleTrace=T[0];
      if(!Object.keys(patch).length)return r;changed=true;return Object.assign({},r,{extraFields:Object.assign({},ef,patch)});})});});
      return changed?next:prev;});
  },[isPT,farm,plot,farm2,plot2,farm3,plot3,farm4,plot4,JSON.stringify(additionalFarms||[]),JSON.stringify(traceCodes||[]),varietyType,variety,variety2,pallets.length,allRows.length]);
  /* potatoes: suggest Reject on grade C or any tuber moth (الشحن bands); orchards unchanged */
  var autoDec=(ptLotGrade==='C'||ptMoth)?'R':'A';
  
  function startNewLOT(){
    /* Comprehensive reset — clears ALL form state when inspector chooses "New session/LOT".
       Previously called setTraceCode() (singular, undefined) which threw and aborted the rest of
       the reset; many fields also weren't included at all and silently leaked across sessions
       (plot/farm2/plot2/cartonColor/cartonCompany/stickerChecks/extraLabels/clearance/etc.) */
    /* Header text fields */
    setLot('');setContainer('');
    setDateRaw(new Date().toISOString().slice(0,10));
    /* Variety / category */
    setCategory('');setCategory2('');
    setVariety((config.varieties[cropId]||[''])[0]||'');setVarietyType('single');setVariety2('');
    setCls((config.classes||['Class 1'])[0]||'');
    /* Client / origin / farms */
    setClient('');setCountry('');setFarm('');setFarm2('');setFarm3('');setFarm4('');setAdditionalFarms([]);
    setPlot('');setPlot2('');setPlot3('');setPlot4('');
    /* Packing & labelling — wax only applies to citrus */
    setWax('');
    setPacking('');setLabelling('Ok');
    /* Trace codes — uses the correct plural setter (was setTraceCode, undefined) */
    setTraceCodes([{code:'',variety:null}]);
    /* Carton / sticker / GGN / codes */
    setGGN('');setCartonColor('');setCartonCompany('');setCartonCompany2('');setCartonType('');
    setPHCode('40.01.20.02/CIP');setFarmCode('');setNetWt('');
    setImporter('');setImporterAddr('');
    setStickerImg('');
    setPtPics([]);
    setStickerChecks({product:false,variety:false,size:false,phName:false,phCode:false,farmCode:false,packDate:false,netWt:false,trace:false,ggn:false,lot:false,importer:false,origin:false});
    setExtraLabels([]);
    /* LOT pre-fill confirmation flags — fresh entry behaves like initial useState (no batch) */
    setUnitConfirmed({container:true,variety:true,cls:true,farm:true});
    setUnitConfirmWarn(false);setPreFilled(false);
    /* Pallets — start fresh with one empty pallet, no expanded row */
    setPallets([newPallet(1)]);setActivePalletIdx(0);
    setExpandedRow(null);
    /* Decision / clearance / lock */
    setDecision('');setStill(false);
    setExtraVarieties([]);setOutcome('');setReOf(null);setReReason('');setReNote('');setReNo('');
    setClearance({c0:'',c1:'',c2:'',c3:''});
    setHdrLocked(false);
    /* Validation & dirty tracking */
    setValidErrs([]);setIsDirty(false);setShowDraftBanner(false);
    /* Reset audit timer — this becomes a brand-new draft so completion_minutes restarts here */
    formOpenedAtRef.current=new Date();formTimerRef.current=new Date();
    /* Close the new-pallet/new-session modal */
    setShowNP(false);
  }
  var varieties=config.varieties[cropId]||CITRUS_VARIETIES;
  var classes=config.classes||CITRUS_CLASSES;
  var clients=PT_FC_CLIENTS.length?PT_FC_CLIENTS:((config.inspSubClients&&config.inspSubClients.length?config.inspSubClients:config.clients)||[]);
  var countries=config.countries||[];
  var farms=config.farms||[];

  /* ── Post-save success screen ── */
  /* ── Post-save confirmation screen (pending / success / failed) ── */
  if(savePending || savedLot || saveFailed!==null){
    var isConfirmPending=savePending&&!savedLot&&saveFailed===null;
    var isConfirmFailed=saveFailed!==null&&!savedLot;
    var isConfirmSuccess=!!savedLot;
    return ce('div',{style:{background:'var(--bg)',minHeight:'100vh',display:'flex',flexDirection:'column'}},
      ce('div',{className:'form-topbar',style:{background:'var(--card)',borderBottom:'1px solid var(--border)',padding:'0 16px',height:50,display:'flex',alignItems:'center',gap:8}},
        isConfirmFailed&&ce('button',{className:'btn btn-secondary btn-sm',onClick:function(){
          setSaveFailed(null);
          setSaveStatus('error');
          setSaveErrMsg(saveFailed||'Save failed — please try again.');
        }},'← Back to form'),
        isConfirmSuccess&&ce('button',{className:'btn btn-secondary btn-sm',onClick:safeClose},'← Back to list'),
        ce('div',{style:{fontFamily:'var(--font-display)',fontSize:16}},
          isConfirmPending?'Saving\u2026':isConfirmFailed?'Save failed':'Inspection saved'
        )
      ),
      ce('div',{style:{maxWidth:480,margin:'60px auto',padding:'0 24px',textAlign:'center'}},
        ce('div',{style:{width:56,height:56,borderRadius:'50%',
          background:isConfirmFailed?'#fff0f0':isConfirmPending?'var(--bg2)':'var(--green-bg)',
          border:'2px solid '+(isConfirmFailed?'#f5c0c0':isConfirmPending?'var(--border)':'var(--green-border)'),
          display:'flex',alignItems:'center',justifyContent:'center',margin:'0 auto 20px',fontSize:22}},
          isConfirmPending?ce('span',{className:'dalos-spinner',style:{width:22,height:22,borderWidth:3}}):
          isConfirmFailed?'\u2717':'\u2713'
        ),
        ce('div',{style:{fontFamily:'var(--font-display)',fontSize:22,color:'var(--text)',marginBottom:8}},
          isConfirmPending?'Saving inspection\u2026':isConfirmFailed?'Save failed':'Unit saved'
        ),
        ce('div',{style:{fontSize:14,color:'var(--text3)',marginBottom:32}},
          isConfirmPending
            ?ce('span',{style:{fontFamily:'var(--font-mono)',color:'var(--text3)',letterSpacing:'.05em'}},'Assigning ID\u2026')
            :isConfirmFailed
            ?ce('span',{style:{color:'var(--red)',fontSize:13}},saveFailed)
            :ce('span',null,
                'Inspection saved — ',
                ce('span',{style:{fontFamily:'var(--font-mono)',fontWeight:600,color:'var(--text)'}},savedInspId||savedLot),
                savedLot&&savedLot!==savedInspId?ce('span',{style:{color:'var(--text3)'}},' · LOT '+savedLot):null
              )
        ),
        ce('div',{style:{display:'flex',flexDirection:'column',gap:10}},
          isConfirmSuccess&&ce('button',{className:'btn btn-primary',style:{justifyContent:'center',padding:'12px 24px',fontSize:14},
            onClick:function(){
              /* saved without a LOT: savedLot holds the session ID — never write that into the LOT field */
              if(savedLot!==savedInspId){prefillFromLot(savedLot);setLot(savedLot);}
              sGrpSession[1](null); /* next unit = new inspection */
              setSaveStatus('idle'); /* clear stale "Saved at" banner from previous unit */
              setDecision('');setStill(false);setReOf(null);setReReason('');setReNote('');
              setPallets([newPallet(1,'',container)]);
              setActivePalletIdx(0);
              setSavedLot(false);
            }
          },(savedLot!==savedInspId?'+ Add another unit under LOT '+savedLot:'+ Add another unit, same header')),
          isConfirmFailed&&ce('button',{className:'btn btn-primary',style:{justifyContent:'center',padding:'12px 24px',fontSize:14},
            onClick:function(){
              setSaveFailed(null);
              setSaveStatus('error');
              setSaveErrMsg(saveFailed||'Save failed — please try again.');
            }
          },'\u2190 Back to form'),
          ce('button',{
            className:'btn btn-secondary',
            style:{justifyContent:'center',padding:'12px 24px',fontSize:14,
              opacity:(isConfirmPending||isConfirmFailed)?.35:1,
              pointerEvents:(isConfirmPending||isConfirmFailed)?'none':'auto',
              cursor:(isConfirmPending||isConfirmFailed)?'not-allowed':'pointer'
            },
            onClick:isConfirmSuccess?onClose:undefined,
            disabled:isConfirmPending||isConfirmFailed
          },isConfirmFailed?'Done — back to list (save first)':'Done — back to list')
        )
      )
    );
  }

  return ce('div',{style:{background:'var(--bg)',minHeight:'100vh'}},
    ce('div',{className:'form-topbar',style:{background:'var(--card)',borderBottom:'1px solid var(--border)',padding:'0 16px',height:50,display:'flex',alignItems:'center',justifyContent:'space-between',position:'sticky',top:0,zIndex:20,gap:8}},
      ce(VisionFormStrip,{hdrLocked:hdrLocked}),
      ce('div',{className:'form-topbar-left-group',style:{display:'flex',alignItems:'center',gap:8,minWidth:0,flex:1}},
        ce('button',{className:'btn btn-secondary btn-sm',onClick:safeClose,style:{flexShrink:0,padding:'6px 10px'}},'← Back'),
        ce('div',{className:'form-topbar-title',style:{fontFamily:'var(--font-display)',fontSize:16,whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}},isEdit?'Edit':reOf?ptOrd(ptChain(reOf.id).length+1)+' inspection':'New inspection'),
        ce(VisionCrumb,{className:'vcr-form',cropId:cropId,ph:packhouse,crop:visionCropInfo(config,cropId)}),
        /* Season chip — where this inspection will be SAVED (the season currently open).
           Green when it's the active/current season, amber when it's a different one. */
        (function(){
          var vid=config.activeSeasonId,aid=config.trueActiveSeasonId;
          var sname=((config.seasons||[]).find(function(s){return s.id===vid;})||{}).name||'';
          if(!sname) return null;
          var onActive=vid===aid;
          return ce('div',{className:'topbar-badge',title:onActive?'Saving into the current season':'Saving into '+sname+' — not the current season',style:{display:'flex',alignItems:'center',gap:5,background:onActive?'var(--green-bg)':'var(--amber-bg)',border:'1px solid '+(onActive?'var(--green-border)':'var(--amber-border)'),borderRadius:6,padding:'3px 10px',flexShrink:0}},
            ce('span',{style:{fontSize:11,fontWeight:600,color:onActive?'var(--green)':'#8a5a10',fontFamily:'var(--font-mono)'}},'Season '+sname),
            !onActive&&ce('span',{style:{fontSize:10,color:'var(--amber)',whiteSpace:'nowrap'}},'· not current')
          );
        })(),
        (lot&&ce('div',{className:'topbar-badge',style:{background:'var(--bg2)',borderRadius:6,padding:'3px 10px',fontSize:11,fontWeight:500,color:'var(--text2)',flexShrink:0}},'LOT '+lot)),
        /* Presence pill — shown when others have this form open */
        isEdit&&otherUsers.length>0&&ce('div',{style:{display:'flex',alignItems:'center',gap:5,padding:'2px 8px',background:'#FFF2CC',border:'0.5px solid #e6c84a',borderRadius:4,flexShrink:0}},
          otherUsers.slice(0,2).map(function(u,i){
            var initials=u.user_name.split(' ').map(function(p){return p[0];}).join('').slice(0,2).toUpperCase();
            return ce('div',{key:u.user_id,style:{width:20,height:20,borderRadius:'50%',background:'#FAC775',color:'#633806',display:'flex',alignItems:'center',justifyContent:'center',fontSize:9,fontWeight:500,marginLeft:i>0?-6:0,border:'1.5px solid #FFF2CC',flexShrink:0,title:u.user_name}},initials);
          }),
          ce('span',{style:{fontSize:11,color:'#7F6000',fontWeight:500,marginLeft:2}},
            otherUsers.length===1?otherUsers[0].user_name.split(' ')[0]+' also has this open':otherUsers.length+' others viewing'
          )
        )
      ),
      ce('div',{className:'form-topbar-right',style:{display:'flex',alignItems:'center',gap:6,flexShrink:0}},
        ce('span',{className:'form-topbar-avg',style:{fontFamily:'var(--font-mono)',fontSize:13,fontWeight:700,color:avgTotal>10?'var(--red)':avgTotal>5?'var(--amber)':'var(--green)',whiteSpace:'nowrap'}},ptWait.length?'\u2014':avgTotal.toFixed(1)+'%'),
        hasCrit&&ce('span',{className:'badge badge-fail',style:{flexShrink:0,fontSize:10}},'Crit'),
        /* Draft indicator: synced / failed / pending */
        draftSyncFailed
          ?ce('span',{className:'ft-note',title:'Cloud backup failed - data safe locally. Will retry.',style:{fontSize:10,color:'#e09b2d',whiteSpace:'nowrap',flexShrink:0,display:'inline-flex',alignItems:'center',gap:3,cursor:'default'}},
              '\u26A0\uFE0F Draft not synced'
            )
          :draftSavedAt
          ?ce('span',{className:'ft-note',style:{fontSize:10,color:'var(--text3)',whiteSpace:'nowrap',flexShrink:0,display:'inline-flex',alignItems:'center',gap:3}},
              ce('span',{style:{fontSize:11}},'\uD83D\uDCBE'),
              'Autosaved '+draftSavedAt
            )
          :isDirty&&dalosDraftHasContent(snapRef.current)&&ce('span',{className:'ft-note',style:{fontSize:10,color:'var(--text3)',whiteSpace:'nowrap',flexShrink:0}},'⋯ Saving draft…'),
        /* PDF download buttons — show in edit mode or after save */
        (isEdit||savedLot)&&ce('button',{className:'btn btn-sm ft-pdf',title:'Download client-facing PDF report',style:{background:'var(--bg2)',border:'1px solid var(--border2)',color:'var(--text2)',fontSize:11,flexShrink:0,display:'inline-flex',alignItems:'center',gap:4},onClick:function(){generatePDF('client');}},'\u2193 Client PDF'),
        (isEdit||savedLot)&&ce('button',{className:'btn btn-sm ft-pdf',title:'Download internal inspection record PDF',style:{background:'var(--bg2)',border:'1px solid var(--border2)',color:'var(--text2)',fontSize:11,flexShrink:0,display:'inline-flex',alignItems:'center',gap:4},onClick:function(){generatePDF('internal');}},'\u2193 Internal PDF'),
        (ce('button',{className:'btn btn-sm form-topbar-newpallet',style:{background:'#eef4ff',border:'1px solid #a0b8e8',color:'#2a5aa0',fontWeight:500,flexShrink:0,whiteSpace:'nowrap'},onClick:function(){if(isEdit){addRowToPallet(0);}else{setShowNP(true);}}},isEdit?'+ Bag':'Bag / LOT')),
        ce('button',{className:'btn btn-primary btn-sm',style:{flexShrink:0,opacity:(isSaving||!isOnline&&!isReconnecting)?.7:1,display:'inline-flex',alignItems:'center',gap:6},
          onClick:function(){
            if(!isOnline||isReconnecting) return; /* offline banner already communicates this — no need for a second amber banner */
            handleSave();
          },
          disabled:isSaving},
          isSaving&&ce('span',{className:'dalos-spinner'}),
          isSaving?'Saving\u2026':'Save'
        ),
        /* Connection status pill */
        isReconnecting
          ?ce('span',{className:'ft-note',style:{fontSize:11,fontWeight:500,padding:'3px 8px',borderRadius:4,background:'#FAEEDA',border:'0.5px solid #FAC775',color:'#854F0B',flexShrink:0,display:'inline-flex',alignItems:'center',gap:4}},
              ce('span',{style:{width:6,height:6,borderRadius:'50%',background:'#BA7517',display:'inline-block'}}),
              'Reconnecting\u2026')
          :!isOnline
          ?ce('span',{className:'ft-note',style:{fontSize:11,fontWeight:500,padding:'3px 8px',borderRadius:4,background:'#FCEBEB',border:'0.5px solid #F7C1C1',color:'#A32D2D',flexShrink:0,display:'inline-flex',alignItems:'center',gap:4}},
              ce('span',{style:{width:6,height:6,borderRadius:'50%',background:'#E24B4A',display:'inline-block'}}),
              'Offline')
          :null
      )
    ),
    /* Validation errors — sticky just under the topbar (50px) so user always sees it while scrolling */
    validErrs.length>0&&ce('div',{'data-validation-banner':'true',style:{background:'var(--red-bg)',border:'1px solid var(--red-border)',borderRadius:6,padding:'10px 14px',margin:'8px 24px 0',display:'flex',alignItems:'flex-start',gap:10,position:'sticky',top:50,zIndex:19,boxShadow:'0 2px 8px rgba(176,48,48,.15)'}},
      ce('div',{style:{color:'var(--red)',fontSize:18,lineHeight:1,flexShrink:0}},'\u26a0'),
      ce('div',{style:{flex:1}},
        ce('div',{style:{fontWeight:600,fontSize:12,color:'var(--red)',marginBottom:4}},'Please fill in required fields before saving:'),
        ce('div',{style:{display:'flex',flexWrap:'wrap',gap:6}},
          validErrs.map(function(e){return ce('span',{key:e,style:{fontSize:11,background:'var(--red-bg)',color:'var(--red)',border:'1px solid var(--red-border)',borderRadius:10,padding:'2px 9px'}},e);})
        )
      ),
      ce('button',{onClick:function(){setValidErrs([]);},style:{background:'transparent',border:'none',color:'var(--red)',cursor:'pointer',fontSize:18,lineHeight:1,padding:'0 4px',flexShrink:0,opacity:.7},title:'Dismiss'},'\u00d7')
    ),
    /* Save status — fixed banner below topbar so user always sees saving/saved/error feedback */
    conflictPanel(true),
    seasonConfirm&&ce('div',{style:{position:'fixed',inset:0,zIndex:60,background:'rgba(26,26,23,.42)',display:'flex',alignItems:'center',justifyContent:'center',padding:16},onClick:function(){setSeasonConfirm(null);}},
      ce('div',{onClick:function(e){e.stopPropagation();},style:{background:'var(--card)',border:'1px solid var(--border)',borderRadius:'var(--r2)',width:'100%',maxWidth:420,padding:'20px 22px',boxShadow:'0 12px 40px rgba(26,26,23,.28)'}},
        ce('div',{style:{display:'flex',alignItems:'center',gap:10,marginBottom:12}},
          ce('span',{style:{fontSize:20,lineHeight:1}},'🗓️'),
          ce('div',{style:{fontFamily:'var(--font-display)',fontSize:19,color:'var(--text)'}},'Save into '+seasonConfirm.viewed+'?')
        ),
        ce('div',{style:{fontSize:13,color:'var(--text2)',lineHeight:1.55,marginBottom:16}},
          'You are viewing ',
          ce('b',{style:{color:'var(--text)'}},seasonConfirm.viewed),
          ', which is not the current active season (',
          ce('b',null,seasonConfirm.active),
          '). This inspection will be filed under ',
          ce('b',{style:{color:'var(--text)'}},seasonConfirm.viewed),
          ' and its ID will carry that season’s year.'
        ),
        ce('div',{style:{display:'flex',gap:8,justifyContent:'flex-end'}},
          ce('button',{onClick:function(){setSeasonConfirm(null);},style:{background:'var(--card)',border:'1px solid var(--border2)',color:'var(--text2)',borderRadius:'var(--r)',padding:'7px 14px',fontSize:13,fontWeight:500,cursor:'pointer'}},'Cancel'),
          ce('button',{onClick:function(){seasonConfirmedRef.current=true;setSeasonConfirm(null);handleSave();},style:{background:'var(--accent)',border:'1px solid var(--accent)',color:'#fff',borderRadius:'var(--r)',padding:'7px 14px',fontSize:13,fontWeight:500,cursor:'pointer'}},'Save to '+seasonConfirm.viewed)
        )
      )
    ),
    (saveStatus==='saving'||saveStatus==='saved'||saveStatus==='error')&&ce('div',{style:{position:'sticky',top:50,zIndex:21,margin:'8px 24px 0',padding:'9px 14px',borderRadius:6,display:'flex',alignItems:'center',gap:10,fontSize:12,fontWeight:600,
      background:saveStatus==='saving'?'#fff8e1':saveStatus==='saved'?'var(--green-bg)':'var(--red-bg)',
      border:'1px solid '+(saveStatus==='saving'?'#e8c97a':saveStatus==='saved'?'var(--green-border)':'var(--red-border)'),
      color:saveStatus==='saving'?'#8a6a1a':saveStatus==='saved'?'var(--green)':'var(--red)',
      boxShadow:'0 2px 10px rgba(0,0,0,.08)'}},
      saveStatus==='saving'?ce('span',{className:'dalos-spinner'}):ce('span',{style:{fontSize:16,lineHeight:1}},saveStatus==='saved'?'\u2713':'\u26a0'),
      ce('div',{style:{flex:1}},
        saveStatus==='saving'?'Saving inspection\u2026 please wait':
        saveStatus==='saved'?('Saved at '+savedAtTime+(isEdit?' \u2014 closing\u2026':'')):
        saveErrMsg
      ),
      saveStatus==='error'&&saveErrMsg.indexOf('another device')>=0
        ?ce('button',{onClick:function(){
            var _cid=conflIdRef.current;if(_cid)setConfl({id:_cid});
          },style:{background:'var(--red)',color:'#fff',border:'none',cursor:'pointer',fontSize:11,padding:'4px 11px',borderRadius:4,fontWeight:600,flexShrink:0,whiteSpace:'nowrap'}},'See what changed')
        :saveStatus==='error'&&ce('button',{onClick:function(){setSaveStatus('idle');setSaveErrMsg('');},style:{background:'transparent',border:'1px solid var(--red-border)',color:'var(--red)',cursor:'pointer',fontSize:11,padding:'3px 9px',borderRadius:4,fontWeight:600,flexShrink:0}},'Dismiss')
    ),
    /* Offline / reconnecting warning banner — sticky below topbar */
    (!isOnline||isReconnecting)&&ce('div',{style:{position:'sticky',top:50,zIndex:22,margin:'8px 24px 0',padding:'10px 14px',borderRadius:6,display:'flex',alignItems:'flex-start',gap:10,fontSize:12,fontWeight:500,
      background:isReconnecting?'#FAEEDA':'#FCEBEB',
      borderLeft:'3px solid '+(isReconnecting?'#BA7517':'#E24B4A'),
      color:isReconnecting?'#854F0B':'#A32D2D',
      boxShadow:'0 2px 8px rgba(0,0,0,.07)'}},
      ce('span',{style:{fontSize:15,lineHeight:1,marginTop:1,flexShrink:0}},isReconnecting?'\u26a0':'\u26d4'),
      ce('div',{style:{flex:1,lineHeight:1.5}},
        isReconnecting
          ?ce('span',null,ce('strong',null,'Reconnecting\u2026'),' your data is still here. Save will unlock once connection is restored.')
          :ce('span',null,ce('strong',null,'Connection lost'),' \u2014 your data is safe in this form. ',ce('strong',null,'Do not close this tab'),'. Reconnect to continue, then save.')
      )
    ),
    /* ── GRAPES: pallet-level container conflict popup ── */
    grpPopup&&ce('div',{style:{position:'fixed',inset:0,background:'rgba(0,0,0,.45)',display:'flex',alignItems:'center',justifyContent:'center',zIndex:110}},
      ce('div',{style:{background:'var(--card)',borderRadius:'var(--r2)',width:500,maxWidth:'95vw',border:'1px solid var(--border)',boxShadow:'0 20px 60px rgba(0,0,0,.22)',overflow:'hidden'}},
        /* header */
        grpPopup.scenario==='existing'
        ?ce('div',{style:{padding:'13px 18px',borderBottom:'1px solid var(--border)',background:'\u0023fff3e0'}},
            ce('div',{style:{fontWeight:600,fontSize:14,color:'\u0023854d0e'}},'\u26a0 Container belongs to another session'),
            ce('div',{style:{fontSize:11,color:'\u002392400e',marginTop:2}},'This pallet will be moved out of the current session')
          )
        :ce('div',{style:{padding:'13px 18px',borderBottom:'1px solid var(--border)',background:'var(--green-bg)'}},
            ce('div',{style:{fontWeight:600,fontSize:14,color:'var(--green)'}},'\u2726 New container \u2014 create session?'),
            ce('div',{style:{fontSize:11,color:'var(--accent)',marginTop:2}},'No existing session found for this container number')
          ),
        /* body */
        ce('div',{style:{padding:'16px 18px'}},
          grpPopup.scenario==='existing'
          ?ce('div',null,
              ce('div',{style:{background:'var(--bg2)',border:'1px solid var(--border)',borderRadius:6,padding:'11px 13px',marginBottom:12}},
                ce('div',{style:{fontSize:12,color:'var(--text)',fontWeight:600,marginBottom:6}},'Container ',ce('span',{style:{fontFamily:'var(--font-mono)'}},grpPopup.containerVal),' is on session:'),
                grpPopup.targetSession&&ce('div',{style:{fontFamily:'var(--font-mono)',fontSize:12,color:'var(--accent)',fontWeight:600}},grpPopup.targetSession.id||'—'),
                grpPopup.targetSession&&ce('div',{style:{fontSize:11,color:'var(--text3)',marginTop:4}},grpPopup.targetSession.variety||'','\u00a0\u00b7\u00a0',grpPopup.targetSession.date||'')
              ),
              ce('div',{style:{fontSize:12,color:'var(--text2)',marginBottom:10}},'Pallet ',ce('strong',{style:{fontFamily:'var(--font-mono)'}},pallets[grpPopup.pIdx]?pallets[grpPopup.pIdx].palletLabel||('#'+pallets[grpPopup.pIdx].palletNo):''),' will disappear from this session once moved.'),
              ce('div',{style:{background:'var(--red-bg)',border:'1px solid var(--red-border)',borderRadius:5,padding:'7px 11px',fontSize:11,color:'var(--red)'}},'Action is logged in the audit trail. Reversible via \u201cMove to session\u2026\u201d.')
            )
          :ce('div',null,
              ce('div',{style:{background:'var(--green-bg)',border:'1px solid var(--green-border)',borderRadius:6,padding:'11px 13px',marginBottom:12}},
                ce('div',{style:{fontSize:12,color:'var(--green)',fontWeight:600,marginBottom:6}},'New session will be created for container ',ce('span',{style:{fontFamily:'var(--font-mono)'}},grpPopup.containerVal)),
                ce('div',{style:{fontSize:11,color:'var(--text2)',marginBottom:8}},'The new session will copy this session\u2019s header:'),
                ce('div',{style:{display:'grid',gridTemplateColumns:'1fr 1fr',gap:'4px 14px',fontSize:11}},
                  ce('div',null,ce('span',{style:{color:'var(--text3)'}},'Variety: '),ce('strong',null,variety||'\u2014')),
                  ce('div',null,ce('span',{style:{color:'var(--text3)'}},'Client: '),ce('strong',null,client||'\u2014')),
                  ce('div',null,ce('span',{style:{color:'var(--text3)'}},'Farm: '),ce('strong',null,farm||'\u2014')),
                  ce('div',null,ce('span',{style:{color:'var(--text3)'}},'Class: '),ce('strong',null,cls||'\u2014'))
                )
              ),
              ce('div',{style:{background:'var(--amber-bg)',border:'1px solid var(--amber-border)',borderRadius:5,padding:'7px 11px',fontSize:11,color:'var(--amber)'}},'💡 The new session header fields will be editable after creation if anything differs for this container.')
            )
        ),
        /* footer */
        ce('div',{style:{padding:'11px 18px',borderTop:'1px solid var(--border)',display:'flex',justifyContent:'flex-end',gap:8,background:'var(--bg2)'}},
          ce('button',{className:'btn btn-secondary btn-sm',onClick:function(){
              /* Revert the pallet container back to the session container */
              updatePalletContainer(grpPopup.pIdx, container||'');
              setGrpPopup(null);
            }},'\u00d7 Cancel'),
          grpPopup.scenario==='existing'
          ?ce('button',{className:'btn btn-primary btn-sm',onClick:function(){
              var target=grpPopup.targetSession;
              var msg='Move pallet '+( grpPopup.palletLabel||'')+ ' to session '+(target?target.id:'new session')+'?\n\nThis will update both sessions\u2019 aggregates.';
              if(!window.confirm(msg)){
                updatePalletContainer(grpPopup.pIdx, container||'');
                setGrpPopup(null);
                return;
              }
              doMovePallet(grpPopup.pIdx,target?target.id:null);
            }},'Move pallet \u2192')
          :ce('button',{className:'btn btn-primary btn-sm',style:{background:'var(--green)',borderColor:'var(--green)'},onClick:function(){
              if(!window.confirm('Create a new session and move this pallet?')){
                updatePalletContainer(grpPopup.pIdx, container||'');
                setGrpPopup(null);
                return;
              }
              createSessionAndMovePallet(grpPopup.pIdx);
            }},'Create session & move \u2192')
        )
      )
    ),
    /* ── GRAPES: move-to-session modal ── */
    grpMoveModal&&ce('div',{style:{position:'fixed',inset:0,background:'rgba(0,0,0,.45)',display:'flex',alignItems:'center',justifyContent:'center',zIndex:110}},
      ce('div',{style:{background:'var(--card)',borderRadius:'var(--r2)',width:560,maxWidth:'95vw',border:'1px solid var(--border)',boxShadow:'0 20px 60px rgba(0,0,0,.22)',overflow:'hidden',display:'flex',flexDirection:'column',maxHeight:'85vh'}},
        ce('div',{style:{padding:'13px 18px',borderBottom:'1px solid var(--border)',display:'flex',alignItems:'flex-start',justifyContent:'space-between'}},
          ce('div',null,
            ce('div',{style:{fontWeight:600,fontSize:14,color:'var(--text)'}},'Move pallet to another session'),
            ce('div',{style:{fontSize:11,color:'var(--text3)',marginTop:2}},'The pallet and all its sample rows will move.')
          ),
          ce('button',{style:{fontSize:18,color:'var(--text3)',lineHeight:1,background:'none',border:'none',cursor:'pointer'},onClick:function(){setGrpMoveModal(null);setGrpMoveSearch('');}},'\u00d7')
        ),
        ce('div',{style:{padding:'13px 18px',borderBottom:'1px solid var(--border)'}},
          ce('div',{style:{display:'inline-flex',alignItems:'center',gap:6,background:'#f5eeff',border:'1px solid #d8b8f0',borderRadius:5,padding:'5px 10px',fontSize:12,marginBottom:10}},
            ce('span',{style:{color:'var(--text3)',fontSize:11}},'Moving:'),
            ce('span',{style:{fontFamily:'var(--font-mono)',fontWeight:600,color:'var(--accent)'}},grpMoveModal.palletLabel),
            ce('span',{style:{color:'#d8b8f0'}},' · '),
            ce('span',{style:{fontSize:11,color:'var(--text2)'}},'from ',ce('span',{style:{fontFamily:'var(--font-mono)',fontSize:11}},grpSessionId))
          ),
          ce('input',{className:'form-input',value:grpMoveSearch,onChange:function(e){setGrpMoveSearch(e.target.value);},placeholder:'Search by session ID, container, client, variety, pallet\u2026',style:{marginBottom:0}})
        ),
        ce('div',{style:{flex:1,overflowY:'auto',padding:'12px 18px',display:'flex',flexDirection:'column',gap:8}},
          /* Filter and render other grapes sessions */
          (function(){
            var q=grpMoveSearch.toLowerCase();
            var others=allBatches.filter(function(b){
              return (b.crop||b.cropId||'')===cropId&&b.id!==grpSessionId;
            }).filter(function(b){
              if(!q) return true;
              var palletNums=(b.pallets||[]).map(function(p){return (p.palletLabel||p.palletNo||'').toString().toLowerCase();}).join(' ');
              var containerStr=(b.container||'').toLowerCase();
              /* also check live pallets for container */
              var livePalletsContainers=(sessionPallets[b.id]||[]).map(function(p){return (p.container||'').toLowerCase();}).join(' ');
              return palletNums.indexOf(q)>=0
                ||(b.variety||'').toLowerCase().indexOf(q)>=0
                ||(b.variety2||'').toLowerCase().indexOf(q)>=0
                ||(b.date||'').indexOf(q)>=0
                ||(b.id||'').toLowerCase().indexOf(q)>=0
                ||containerStr.indexOf(q)>=0
                ||livePalletsContainers.indexOf(q)>=0
                ||(b.client||'').toLowerCase().indexOf(q)>=0;
            });
            if(others.length===0) return ce('div',{style:{fontSize:12,color:'var(--text3)',textAlign:'center',padding:'20px 0'}},'No other '+cropId+' sessions in this packhouse.');
            return others.map(function(b){
              var livePallets=sessionPallets[b.id]||[];
              /* get container from live pallets or from batch */
              var liveContainer=(livePallets.length>0&&livePallets[0].container)||b.container||'';
              return ce('div',{key:b.id,style:{border:'1px solid var(--border)',borderRadius:6,padding:'10px 13px',cursor:'pointer',transition:'border-color .12s,background .12s'},
                onMouseEnter:function(e){e.currentTarget.style.borderColor='var(--accent)';e.currentTarget.style.background='var(--bg)';},
                onMouseLeave:function(e){e.currentTarget.style.borderColor='var(--border)';e.currentTarget.style.background='transparent';},
                onClick:function(bid,pidx,blabel,plabel){return function(){if(!window.confirm('Move pallet '+plabel+' to session '+blabel+'?\nThis will update both sessions\u2019 aggregates.')) return;doMovePallet(pidx,bid);};}(b.id,grpMoveModal.pIdx,b.id,grpMoveModal.palletLabel)
              },
                ce('div',{style:{display:'flex',alignItems:'center',gap:8,marginBottom:4}},
                  ce('span',{style:{fontFamily:'var(--font-mono)',fontSize:12,fontWeight:600,color:'var(--accent)'}},b.id),
                  ce('span',{style:{fontSize:11,color:'var(--text3)'}},(b.variety||''),' · ',(b.date||'')),
                  ce('span',{style:{marginLeft:'auto',fontSize:11,color:'var(--text3)'}},(b.packhouse||''))
                ),
                ce('div',{style:{display:'flex',flexWrap:'wrap',gap:6,marginBottom:livePallets.length>0?6:0,alignItems:'center'}},
                  liveContainer
                    ?ce('span',{style:{fontFamily:'var(--font-mono)',fontSize:10,background:'var(--green-bg)',border:'1px solid var(--green-border)',borderRadius:3,padding:'2px 7px',color:'var(--green)',fontWeight:600}},liveContainer)
                    :ce('span',{style:{fontSize:10,color:'var(--text3)',fontStyle:'italic'}},'No container yet'),
                  b.client&&ce('span',{style:{fontSize:10,background:'var(--bg2)',border:'1px solid var(--border)',borderRadius:3,padding:'2px 7px',color:'var(--text2)'}},b.client)
                ),
                livePallets.length>0&&ce('div',{style:{display:'flex',flexWrap:'wrap',gap:4}},
                  livePallets.map(function(p,pi){return ce('span',{key:pi,style:{fontFamily:'var(--font-mono)',fontSize:10,background:'var(--bg2)',border:'1px solid var(--border2)',borderRadius:3,padding:'2px 6px',color:'var(--text2)'}},p.palletLabel||'—');})
                ),
                livePallets.length===0&&ce('div',{style:{fontSize:10,color:'var(--text3)',fontStyle:'italic'}},palletsLoaded?'No pallets yet':'Loading pallets...')
              );
            });
          })(),
          /* New empty session option */
          ce('div',{style:{border:'1.5px dashed var(--border2)',borderRadius:6,padding:'10px 13px',cursor:'pointer',textAlign:'center',fontSize:12,color:'var(--text3)',transition:'border-color .12s'},
            onMouseEnter:function(e){e.currentTarget.style.borderColor='var(--accent)';e.currentTarget.style.color='var(--accent)';},
            onMouseLeave:function(e){e.currentTarget.style.borderColor='var(--border2)';e.currentTarget.style.color='var(--text3)';},
            onClick:function(){if(!window.confirm('Move pallet '+grpMoveModal.palletLabel+' to a new empty session?')) return;doMovePallet(grpMoveModal.pIdx,null);}
          },'＋ Move to a new empty session instead')
        ),
        ce('div',{style:{padding:'10px 18px',borderTop:'1px solid var(--border)',background:'var(--bg2)',fontSize:11,color:'var(--text3)'}},'⚠ This action is logged in the audit trail.')
      )
    ),
    showNP&&ce('div',{style:{position:'fixed',inset:0,background:'rgba(0,0,0,.4)',display:'flex',alignItems:'flex-end',justifyContent:'center',zIndex:100}},
      ce('div',{className:'new-pallet-modal',style:{background:'var(--card)',borderRadius:'var(--r2)',padding:'24px 28px',width:340,border:'1px solid var(--border)'}},
        ce('div',{style:{fontFamily:'var(--font-display)',fontSize:20,marginBottom:6}},'New pallet'),
        ce('div',{style:{fontSize:13,color:'var(--text3)',marginBottom:20}},'Same LOT or completely new LOT?'),
        ce('div',{style:{display:'flex',flexDirection:'column',gap:10}},
          ce('button',{className:'btn btn-primary',style:{justifyContent:'flex-start',padding:'14px 16px',flexDirection:'column',alignItems:'flex-start',height:'auto'},onClick:function(){addRowToPallet(0);setShowNP(false);}},
            ce('div',{style:{fontWeight:600,marginBottom:2}},'Add bag B'+(allRows.length+1)+' — same LOT'+(lot?' '+lot:'')),
            ce('div',{style:{fontSize:11,opacity:.8,fontWeight:400}},'Adds another sampled bag to this lot. Header stays the same.')),
          npWarn
          ?ce('div',{style:{border:'1.5px solid #e8a0a0',background:'#fdf3f2',borderRadius:10,padding:'14px 16px'}},
              ce('div',{style:{fontWeight:600,fontSize:13,color:'#a03030',marginBottom:4}},'⚠ This '+('unit')+' is NOT saved yet'),
              ce('div',{style:{fontSize:12,color:'#7a4040',lineHeight:1.5,marginBottom:12}},'Starting a new '+('LOT')+' now will permanently discard everything entered in this form.'),
              ce('button',{className:'btn btn-primary',style:{width:'100%',justifyContent:'center',marginBottom:8},onClick:function(){setNPWarn(false);setShowNP(false);handleSave();}},'Save this '+('unit')+' first'),
              ce('button',{className:'btn btn-secondary',style:{width:'100%',justifyContent:'center',color:'#a03030',borderColor:'#e8a0a0'},onClick:function(){setNPWarn(false);startNewLOT();}},'Discard and start fresh')
            )
          :ce('button',{className:'btn btn-secondary',style:{justifyContent:'flex-start',padding:'14px 16px',flexDirection:'column',alignItems:'flex-start',height:'auto'},onClick:function(){if(isDirty){setNPWarn(true);}else{startNewLOT();}}},
            ce('div',{style:{fontWeight:600,marginBottom:2}},'New LOT'),
            ce('div',{style:{fontSize:11,color:'var(--text3)',fontWeight:400}},'Clears everything. Fresh header.')
          ),
          ce('button',{className:'btn btn-secondary btn-sm',onClick:function(){setNPWarn(false);setShowNP(false);}},'✕ Cancel')
        )
      )
    ),
    ce('div',{className:'inspection-page',style:{padding:'18px 24px',maxWidth:1200,margin:'0 auto'}},
      ptBox&&ce(PtLightbox,{items:ptBox.items,index:ptBox.i,onClose:function(){setPtBox(null);}}),
      rcAsk&&ce(PtAsk,{key:'rc'+rcAsk.label,title:'Recycle '+rcAsk.label+' and sample it again?',text:'The current sample of '+rcAsk.label+' is locked and kept under the bag. The weights, sand, defects and PASS/FAIL become empty for the new sample. Variety, farm, bag type and size stay.',reasons:PT_RC_REASONS,ok:'Recycle '+rcAsk.label,onCancel:function(){setRcAsk(null);},onConfirm:rcDo}),
      rmAsk&&ce(PtRemoveAsk,{key:'rm'+rmAsk.label,ask:rmAsk,onCancel:function(){setRmAsk(null);},onConfirm:ptConfirmRemove}),
      undoMsg&&ce('div',{role:'status',style:{position:'fixed',left:'50%',bottom:ptUndo?84:24,transform:'translateX(-50%)',zIndex:71,display:'flex',alignItems:'center',gap:10,background:'#1e2d22',color:'#fff',borderRadius:10,padding:'10px 8px 10px 16px',boxShadow:'0 8px 28px rgba(0,0,0,.25)',fontSize:13,lineHeight:1.45,width:'max-content',maxWidth:'min(520px,calc(100vw - 24px))',boxSizing:'border-box'}},
        ce('span',null,undoMsg),
        ce('button',{type:'button','aria-label':'Dismiss',onClick:function(){setUndoMsg('');},style:{background:'transparent',color:'#c8d4c0',border:0,fontSize:18,cursor:'pointer',minWidth:36,minHeight:36}},'\u00d7')),
      /* potatoes: undo a removed bag */
      ptUndo&&ce('div',{role:'status',style:{position:'fixed',left:'50%',bottom:24,transform:'translateX(-50%)',zIndex:70,display:'flex',alignItems:'center',gap:14,background:'#1e2d22',color:'#fff',borderRadius:10,padding:'10px 12px 10px 16px',boxShadow:'0 8px 28px rgba(0,0,0,.25)',fontSize:13}},
        ce('span',null,'Bag '+ptUndo.label+' removed'),
        ce('button',{type:'button',onClick:ptUndoRemove,style:{background:'#fff',color:'#1e2d22',border:0,borderRadius:6,padding:'8px 14px',fontWeight:700,fontSize:13,cursor:'pointer',minHeight:36}},'Undo'),
        ce('button',{type:'button','aria-label':'Dismiss',onClick:function(){setPtUndo(null);},style:{background:'transparent',color:'#c8d4c0',border:0,fontSize:16,cursor:'pointer',padding:'4px 6px'}},'\u00d7')),
      /* Draft recovery banner */
      draftClosedElsewhere&&ce('div',{role:'alert',style:{marginBottom:10,padding:'10px 14px',background:'var(--red-bg)',border:'1px solid var(--red-border)',borderRadius:8,fontSize:12,color:'var(--red)'}},
        ce('strong',null,'This draft was saved or discarded in another tab. '),'Autosave is off here \u2014 check the list before saving, so the lot isn\u2019t saved twice.'),
      ptReBanner(),
      restoredDraft&&!restoredDraft.__fresh&&showDraftBanner&&ce('div',{style:{marginBottom:10,padding:'10px 14px',background:'#FFF8E1',border:'1px solid #F9A825',borderRadius:8,display:'flex',alignItems:'center',gap:10,fontSize:12,color:'#6D4C00'}},
        ce('span',{style:{fontSize:16,flexShrink:0}},'⚠️'),
        ce('span',null,ce('strong',null,'Draft recovered. '),'Your previous unsaved data has been restored. Review and save when ready.'),
        ce('button',{onClick:discardDraft,style:{marginLeft:'auto',padding:'3px 10px',fontSize:11,border:'1px solid #F9A825',borderRadius:4,background:'transparent',color:'#6D4C00',cursor:'pointer',flexShrink:0}},'Discard draft')
      ),
      /* GRAPES session banner */
      false,
      /* HEADER CARD: raised so the Client suggestions open over the Label sticker card below */
      ce('div',{className:'card',style:{marginBottom:12,position:'relative',zIndex:3}},
        ce('div',{style:{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:12}},
          ce('div',{className:'section-title',style:{marginBottom:0}},
            ce('div',{className:'section-title-bar',style:{background:'#2b5c3f'}}),'Inspection header',
            hdrLocked&&ce('span',{style:{fontSize:10,background:'var(--green-bg)',color:'var(--green)',border:'1px solid var(--green-border)',borderRadius:10,padding:'1px 8px',marginLeft:6}},'Locked')
          ),
          hdrLocked?ce('button',{className:'btn btn-secondary btn-sm',
            style:lockHint?{borderColor:'var(--amber)',boxShadow:'0 0 0 3px #e8c87a55',color:'var(--amber)'}:null,
            onClick:function(){setHdrLocked(false);setLockHint(false);}},'Unlock to edit')
            :ce('button',{className:'btn btn-primary btn-sm',onClick:function(){setHdrLocked(true);}},'Lock header')
        ),
        /* Shown when someone tries to edit while locked — otherwise the attempt is silent. */
        hdrLocked&&lockHint&&ce('div',{style:{marginBottom:10,padding:'8px 12px',background:'var(--amber-bg)',border:'1px solid var(--amber-border)',borderRadius:6,fontSize:12,color:'#7a4a10',display:'flex',alignItems:'center',gap:8}},
          ce('span',{style:{fontSize:14}},'🔒'),
          ce('span',null,ce('strong',null,'Header is locked. '),'Tap ',ce('strong',null,'Unlock to edit'),' above before changing these fields — otherwise your changes are not saved.')
        ),
        ce('div',{style:{display:'flex',alignItems:'center',gap:10,background:packhouse.color+'0e',border:'1px solid '+packhouse.color+'30',borderRadius:8,padding:'8px 12px',marginBottom:12}},
          ce('div',{style:{width:30,height:30,borderRadius:7,background:packhouse.color,display:'flex',alignItems:'center',justifyContent:'center',fontFamily:'var(--font-mono)',fontSize:11,fontWeight:700,color:'#fff',flexShrink:0}},packhouse.initials||packhouse.id.slice(0,2)),
          ce('div',null,ce('div',{style:{fontWeight:600,fontSize:13,color:packhouse.color}},packhouse.name),ce('div',{style:{fontSize:11,color:'var(--text3)'}},'Check place: '+packhouse.id)),
          ce('div',{style:{marginLeft:'auto',fontSize:11,color:'var(--text3)',fontStyle:'italic'}},'Set at login')
        ),
        ce('div',{className:hdrLocked?'hdr-locked':null,
          onClick:hdrLocked?flashLockHint:null,
          title:hdrLocked?'Header is locked — tap "Unlock to edit" above':null,
          style:{opacity:hdrLocked?.6:1}},
          ptHeaderBody()
        )
      ),
      /* LABEL STICKER */
      ce('div',{className:'card',style:{marginBottom:12}},
        ce('div',{style:{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:10}},
          ce('div',{className:'section-title',style:{marginBottom:0}},ce('div',{className:'section-title-bar',style:{background:'#5a3a8a'}}),'Label sticker — اللصقة',ce('span',{style:{fontSize:10,color:'var(--text3)',fontWeight:400,marginLeft:6}},'Confirmed once per LOT')),
          doneChecks===totalChecks?ce('span',{style:{fontSize:11,background:'var(--green-bg)',color:'var(--green)',border:'1px solid var(--green-border)',borderRadius:10,padding:'2px 10px',fontWeight:600}},'✓ All '+totalChecks+' verified'):ce('span',{style:{fontSize:11,background:'var(--amber-bg)',color:'var(--amber)',border:'1px solid var(--amber-border)',borderRadius:10,padding:'2px 10px',fontWeight:500}},doneChecks+' / '+totalChecks+' verified')
        ),
        ce('div',{className:'sticker-grid',style:{display:'grid',gridTemplateColumns:stickerImg?'2fr 1fr':'1fr 1fr',gap:14}},
          ce('div',null,
            ce('div',{className:'form-field',style:{marginBottom:10}},
              ce('label',{className:'form-label'},'Sticker photo or Google Drive link'),
              ce('div',{style:{display:'flex',gap:6}},
                ce('input',{className:'form-input',value:stickerImg,onChange:function(e){markDirty()||setStickerImg(e.target.value);},placeholder:'Paste link...',style:{flex:1}}),
                ce('label',{style:{display:'flex',alignItems:'center',gap:4,padding:'6px 10px',background:'var(--bg2)',border:'1px solid var(--border2)',borderRadius:6,cursor:'pointer',fontSize:12,color:'var(--text2)',whiteSpace:'nowrap'}},
                  stickerUploading?'Uploading…':'↑ Upload',ce('input',{type:'file',accept:'image/*',style:{display:'none'},disabled:stickerUploading,onChange:function(e){var file=e.target.files&&e.target.files[0];if(file){uploadStickerToStorage(file, batch&&batch.id, setStickerImg);}}})
                )
              )
            ),
            stickerImg&&ce('div',{style:{marginBottom:10,border:'1px solid var(--border)',borderRadius:8,overflow:'hidden',background:'var(--bg2)',padding:4}},
              (stickerImg.startsWith('data:')||stickerImg.startsWith('http'))?ce('img',{src:stickerImg,alt:'Label sticker',title:'Click to view',onClick:function(){setPtBox({items:[{url:stickerImg,caption:'Label sticker'}],i:0});},style:{width:'100%',maxHeight:420,objectFit:'contain',display:'block',borderRadius:4,cursor:'zoom-in'}}):ce('div',{style:{padding:'8px',fontSize:11,color:'var(--accent)'}},'Drive link attached')
            ),
null /* GGN, PH code, Farm code, Net weight moved to header — removed from sticker section */
          ),
          ce('div',null,
            ce('div',{style:{fontSize:11,fontWeight:600,color:'var(--text3)',textTransform:'uppercase',letterSpacing:'.07em',marginBottom:8}},'Tick each field confirmed on the physical label'),
            ce('div',{style:{border:'1px solid var(--border)',borderRadius:8,overflow:'hidden'}},
              (function(){
                /* Derive product label per crop instead of hardcoding 'Oranges'. For citrus the
                   inspector-visible label depends on category (Oranges / Lemons / Grapefruit /
                   Mandarins). For other crops use the configured product name. */
                var productLabel=(function(){
                  if(cropId==='grapes') return 'Grapes';
                  if(cropId==='citrus') return category||'Oranges';
                  var prod=(config.products||[]).find(function(p){return p.id===cropId;});
                  return prod&&prod.name?prod.name:(cropId?cropId.charAt(0).toUpperCase()+cropId.slice(1):'Product');
                })();
                var baseItems=[{key:'product',label:'Product',value:productLabel},{key:'variety',label:'Variety',value:variety},{key:'size',label:'Size',value:''},{key:'phName',label:'Packhouse',value:packhouse.name},{key:'phCode',label:'PH code',value:phCode||'—'},{key:'farmCode',label:'Farm code',value:farmCode||'—'},{key:'packDate',label:'Packing date',value:date},{key:'netWt',label:'Net weight',value:netWt||'—'},{key:'trace',label:'Trace code',value:traceCodes.filter(Boolean).join(', ')||'—'},{key:'ggn',label:'GGN',value:ggn||'—'},{key:'lot',label:'LOT No',value:lot||'—'},{key:'importer',label:'Imported by',value:importer||'—'},{key:'origin',label:'Country of origin',value:'Egypt'}];
                return cropId==='grapes'?baseItems.filter(function(i){return i.key!=='lot';}):[].concat(baseItems);
              })().map(function(item){
                var checked=stickerChecks[item.key];
                return ce('div',{key:item.key,className:'vf-lab-row',style:{display:'flex',alignItems:'center',gap:8,padding:'7px 10px',borderBottom:'1px solid var(--border)',background:checked?'var(--green-bg)':'transparent',cursor:'pointer'},onClick:function(){toggleCheck(item.key);}},
                  ce('div',{className:'vf-lab-box','data-on':checked?'1':'0',style:{width:16,height:16,borderRadius:3,border:'1.5px solid '+(checked?'var(--green)':'var(--border2)'),background:checked?'var(--green)':'var(--card)',display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0}},
                    checked&&ce('svg',{width:9,height:9,viewBox:'0 0 9 9'},ce('path',{d:'M1 4.5l2.5 2.5 4-4',stroke:'#fff',strokeWidth:1.5,fill:'none',strokeLinecap:'round',strokeLinejoin:'round'}))
                  ),
                  ce('div',{style:{fontSize:12,color:checked?'var(--green)':'var(--text2)',fontWeight:checked?600:400}},item.label)
                );
              })
            ),
            ce('button',{style:{marginTop:6,width:'100%',padding:'5px',background:'var(--bg2)',border:'1px solid var(--border)',borderRadius:6,fontSize:11,color:'var(--text2)',cursor:'pointer'},onClick:function(){var all=Object.assign({},stickerChecks);var anyOff=Object.values(all).some(function(v){return !v;});Object.keys(all).forEach(function(k){all[k]=anyOff;});markDirty()||setStickerChecks(all);}},doneChecks===totalChecks?'Uncheck all':'Mark all verified')
          )
        )
      ),
      /* EXTRA LABEL STICKERS */
      extraLabels.map(function(elabel,eli){
        var elChecks=elabel.checks||{};
        var elDone=Object.values(elChecks).filter(Boolean).length;
        var checkItems=(function(){
          var baseItems=[{key:'product',label:'Product'},{key:'variety',label:'Variety'},{key:'size',label:'Size'},{key:'phName',label:'Packhouse'},{key:'phCode',label:'PH code'},{key:'farmCode',label:'Farm code'},{key:'packDate',label:'Packing date'},{key:'netWt',label:'Net weight'},{key:'trace',label:'Trace code'},{key:'ggn',label:'GGN'},{key:'lot',label:'LOT No'},{key:'importer',label:'Imported by'},{key:'origin',label:'Country of origin'}];
          return baseItems;
        })();
        return ce('div',{key:eli,className:'card',style:{marginBottom:12,border:'1px solid var(--green-border)'}},
          ce('div',{style:{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:10}},
            ce('div',{className:'section-title',style:{marginBottom:0}},
              ce('div',{className:'section-title-bar',style:{background:'#2e5d3a'}}),
              'Extra Label '+(eli+1)+' — لصقة إضافية',
              elDone===checkItems.length
                ?ce('span',{style:{fontSize:11,background:'var(--green-bg)',color:'var(--green)',border:'1px solid var(--green-border)',borderRadius:10,padding:'2px 10px',fontWeight:600,marginLeft:6}},'✓ All verified')
                :ce('span',{style:{fontSize:11,background:'var(--amber-bg)',color:'var(--amber)',border:'1px solid var(--amber-border)',borderRadius:10,padding:'2px 10px',fontWeight:500,marginLeft:6}},elDone+' / '+checkItems.length+' verified')
            ),
            ce('button',{className:'btn btn-sm',style:{background:'var(--red-bg)',color:'var(--red)',border:'1px solid var(--red-border)',fontSize:11},onClick:function(i){return function(){removeExtraLabel(i);};}(eli)},'Remove label')
          ),
          ce('div',{className:'sticker-grid',style:{display:'grid',gridTemplateColumns:elabel.img?'2fr 1fr':'1fr 1fr',gap:14}},
            ce('div',null,
              ce('div',{className:'form-field',style:{marginBottom:10}},
                ce('label',{className:'form-label'},'Sticker photo or Google Drive link'),
                ce('div',{style:{display:'flex',gap:6}},
                  ce('input',{className:'form-input',value:elabel.img,onChange:function(i){return function(e){setExtraLabelImg(i,e.target.value);};}(eli),placeholder:'Paste link...',style:{flex:1}}),
                  ce('label',{className:'btn btn-secondary btn-sm',style:{cursor:'pointer',display:'flex',alignItems:'center',gap:4}},
                    '↑ Upload',
                    ce('input',{type:'file',accept:'image/*',style:{display:'none'},onChange:function(i){return function(e){
                      var file=e.target.files&&e.target.files[0];if(!file)return;
                      uploadStickerToStorage(file, (batch&&batch.id?batch.id+'-extra'+i:'extra'+i), function(url){setExtraLabelImg(i,url);});
                    };}(eli)})
                  )
                )
              ),
              elabel.img&&ce('div',{style:{marginBottom:10,border:'1px solid var(--border)',borderRadius:8,overflow:'hidden',background:'var(--bg2)',padding:4}},
                (elabel.img.startsWith('data:')||elabel.img.startsWith('http'))?ce('img',{src:elabel.img,alt:'Label sticker',title:'Click to view',onClick:function(){setPtBox({items:[{url:elabel.img,caption:'Label sticker'}],i:0});},style:{width:'100%',maxHeight:420,objectFit:'contain',display:'block',borderRadius:4,cursor:'zoom-in'}}):ce('div',{style:{padding:'8px',fontSize:11,color:'var(--accent)'}},'Drive link attached')
              )
            ),
            ce('div',null,
              ce('div',{style:{fontSize:11,fontWeight:600,color:'var(--text3)',textTransform:'uppercase',letterSpacing:'.07em',marginBottom:8}},'Tick each field confirmed on the physical label'),
              ce('div',{style:{border:'1px solid var(--border)',borderRadius:8,overflow:'hidden'}},
                checkItems.map(function(item){
                  var checked=elChecks[item.key];
                  return ce('div',{key:item.key,className:'vf-lab-row',style:{display:'flex',alignItems:'center',gap:8,padding:'7px 10px',borderBottom:'1px solid var(--border)',background:checked?'var(--green-bg)':'transparent',cursor:'pointer'},onClick:function(i,k){return function(){toggleExtraLabelCheck(i,k);};}(eli,item.key)},
                    ce('div',{className:'vf-lab-box','data-on':checked?'1':'0',style:{width:16,height:16,borderRadius:3,border:'1.5px solid '+(checked?'var(--green)':'var(--border2)'),background:checked?'var(--green)':'var(--card)',display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0}},
                      checked&&ce('svg',{width:9,height:9,viewBox:'0 0 9 9'},ce('path',{d:'M1 4.5l2.5 2.5 4-4',stroke:'#fff',strokeWidth:1.5,fill:'none',strokeLinecap:'round',strokeLinejoin:'round'}))
                    ),
                    ce('div',{style:{fontSize:12,color:checked?'var(--green)':'var(--text2)',fontWeight:checked?600:400}},item.label)
                  );
                })
              ),
              ce('button',{style:{marginTop:6,width:'100%',padding:'5px',background:'var(--bg2)',border:'1px solid var(--border)',borderRadius:6,fontSize:11,color:'var(--text2)',cursor:'pointer'},
                onClick:function(i,items){return function(){setExtraLabels(function(prev){return prev.map(function(l,li){if(li!==i)return l;var c=Object.assign({},l.checks);var anyOff=items.some(function(it){return !c[it.key];});items.forEach(function(it){c[it.key]=anyOff;});return Object.assign({},l,{checks:c});});});};}(eli,checkItems)
              },elDone===checkItems.length?'Uncheck all':'Mark all verified')
            )
          )
        );
      }),
      /* Add extra label button */
      extraLabels.length<1&&ce('button',{className:'btn btn-secondary',style:{marginBottom:12,width:'100%',justifyContent:'center',border:'1.5px dashed var(--green-border)',color:'var(--green)'},
        onClick:addExtraLabel
      },'＋ Add extra label sticker'),
      /* TRACE CODES — grapes only: above pallets for per-pallet assignment */
      ce('div',{className:'card',style:{marginBottom:12},'data-field':'traceCodes'},
        ce('div',{style:{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:10}},
          ce('div',{className:'section-title',style:{marginBottom:0}},
            ce('div',{className:'section-title-bar',style:{background:'#5a7ab0'}}),
            'Trace Codes',
            false
          )
        ),
        traceCodes.map(function(tc,ti){
          var isMixed=varietyType==='mixed'&&variety&&variety2;
          var tcCode=typeof tc==='string'?tc:(tc&&tc.code)||'';
          var tcVar=typeof tc==='string'?null:(tc&&tc.variety)||null;
          var rowStyle={display:'flex',gap:6,marginBottom:6,alignItems:'center'};
          if(isMixed&&tcCode.trim()){
            if(tcVar==='v1') rowStyle=Object.assign({},rowStyle,{background:'#EEEDFE',border:'0.5px solid #AFA9EC',borderRadius:6,padding:'4px 8px'});
            else if(tcVar==='v2') rowStyle=Object.assign({},rowStyle,{background:'#FAEEDA',border:'0.5px solid #EF9F27',borderRadius:6,padding:'4px 8px'});
            else rowStyle=Object.assign({},rowStyle,{background:'var(--bg2)',border:'0.5px solid var(--amber-border)',borderRadius:6,padding:'4px 8px'});
          }
          /* Compute shared-farm flag and label info for the toggle buttons */
          var sameFarm=isMixed&&farm&&farm2&&farm.trim().toLowerCase()===farm2.trim().toLowerCase();
          var v1Label=variety||(isMixed?'V1':'');
          var v2Label=variety2||(isMixed?'V2':'');
          var v1Sub=sameFarm?(plot?'P. '+plot:''):(farm?(plot?farm+' · P. '+plot:farm):'');
          var v2Sub=sameFarm?(plot2?'P. '+plot2:''):(farm2?(plot2?farm2+' · P. '+plot2:farm2):'');
          return ce('div',{key:ti,style:rowStyle},
            isMixed&&ce('div',{style:{width:7,height:7,borderRadius:'50%',background:tcVar==='v1'?'#534AB7':tcVar==='v2'?'#BA7517':'var(--amber)',flexShrink:0}}),
            ce('input',{className:'form-input',value:tcCode,
              onChange:function(idx,oldC){return function(e){var nv=e.target.value;markDirty()||setTraceCodes(function(prev){var n=prev.slice();n[idx]={code:nv,variety:n[idx]?n[idx].variety:null};return n;});renameTraceInPallets(oldC,nv);};}(ti,tcCode),
              style:{fontFamily:'var(--font-mono)',fontSize:13,flex:1},
              placeholder:'e.g. 111031325042104'
            }),
            isMixed&&ce('div',{style:{display:'flex',alignItems:'center',gap:0,flexShrink:0}},
              /* Shared farm label — only when both varieties come from the same farm */
              sameFarm&&farm&&ce('div',{style:{display:'flex',flexDirection:'column',alignItems:'flex-end',paddingRight:7,marginRight:3,borderRight:'0.5px solid var(--border2)',flexShrink:0}},
                ce('span',{style:{fontSize:9,fontWeight:500,color:'var(--text3)',whiteSpace:'nowrap'}},farm)
              ),
              ce('div',{style:{display:'flex',borderRadius:5,overflow:'hidden',border:'0.5px solid var(--border2)',flexShrink:0}},
                ['v1','both','v2'].map(function(v){
                  var active=tcVar===v;
                  var bg=active?(v==='v1'?'#534AB7':v==='v2'?'#BA7517':'#888'):'transparent';
                  var col=active?'#fff':'var(--text3)';
                  if(v==='both') return ce('button',{key:v,
                    onClick:function(idx,vv){return function(e){e.stopPropagation();markDirty()||setTraceCodes(function(prev){var n=prev.slice();n[idx]={code:n[idx]?n[idx].code:'',variety:vv};return n;});};}(ti,v),
                    style:{padding:'3px 8px',fontSize:10,fontWeight:500,cursor:'pointer',border:'none',background:active?'#888':'transparent',color:active?'#fff':'var(--text3)',transition:'all .1s',whiteSpace:'nowrap',alignSelf:'stretch',display:'flex',alignItems:'center'}
                  },'Both');
                  var vLabel=v==='v1'?v1Label:v2Label;
                  var vSub=v==='v1'?v1Sub:v2Sub;
                  return ce('button',{key:v,
                    onClick:function(idx,vv){return function(e){e.stopPropagation();markDirty()||setTraceCodes(function(prev){var n=prev.slice();n[idx]={code:n[idx]?n[idx].code:'',variety:vv};return n;});};}(ti,v),
                    style:{padding:'3px 10px',cursor:'pointer',border:'none',background:bg,color:col,transition:'all .1s',display:'flex',flexDirection:'column',alignItems:'center',gap:1,lineHeight:1.2}
                  },
                    ce('span',{style:{fontSize:10,fontWeight:500,whiteSpace:'nowrap'}},vLabel),
                    vSub&&ce('span',{style:{fontSize:8,opacity:.85,whiteSpace:'nowrap'}},vSub)
                  );
                })
              )
            ),
            traceCodes.length>1&&ce('button',{
              onClick:function(idx,oldC){return function(){markDirty()||setTraceCodes(function(prev){return prev.filter(function(_,i){return i!==idx;});});renameTraceInPallets(oldC,'');};}(ti,tcCode),
              style:{background:'none',border:'none',cursor:'pointer',color:'var(--text3)',fontSize:18,lineHeight:1,padding:'0 6px',flexShrink:0}
            },'\u00d7')
          );
        }),
        ce('button',{className:'btn btn-secondary btn-sm',style:{marginTop:2},
          onClick:function(){markDirty()||setTraceCodes(function(prev){return prev.concat([{code:'',variety:null}]);});}
        },'\u002b Add trace code')
      ),
      /* SAMPLE ROWS — one card per pallet */
      pallets.map(function(pallet,pIdx){
        var pRows=pallet.rows;
        var isActive=activePalletIdx===pIdx;
        /* pallet-level averages */
        function pAvgDef(key){var vals=pRows.map(function(r){return parseFloat(r.defects[key])||0;});return vals.length?Math.round(vals.reduce(function(a,b){return a+b;},0)/vals.length*100)/100:0;}
        
        
        function pAvgDefRaw(key){var vals=pRows.map(function(r){return parseFloat(r.defects[key])||0;});return vals.length?vals.reduce(function(a,b){return a+b;},0)/vals.length:0;}
        var pTotal=0;defSections.forEach(function(sec){sec.items.forEach(function(d){pTotal+=pAvgDefRaw(d.key);});});pTotal=Math.round(pTotal*100)/100;
        var pCrit=defSections.some(function(sec){return sec.items.some(function(d){return d.sev==='Critical'&&pAvgDefRaw(d.key)>0;});});
        var isMixed=varietyType==='mixed'&&variety&&variety2;
        return ce('div',{key:pallet.palletId},
          /* Pallet separator — clearly marks where each pallet starts */
          pIdx>0&&ce('div',{style:{display:'flex',alignItems:'center',gap:10,margin:'20px 0 8px',userSelect:'none'}},
            ce('div',{style:{height:2,flex:1,background:'linear-gradient(90deg,var(--accent) 0%,var(--border) 100%)',borderRadius:2}}),
            ce('div',{style:{fontSize:10,fontWeight:700,color:'var(--accent)',textTransform:'uppercase',letterSpacing:'.12em',whiteSpace:'nowrap',padding:'3px 10px',border:'1.5px solid var(--accent)',borderRadius:20,background:'var(--green-bg)'}},'Pallet '+(pallet.palletLabel||((packhouse.palletPrefix||'')+(pallet.palletNo||pIdx+1)))),
            ce('div',{style:{height:2,flex:1,background:'linear-gradient(90deg,var(--border) 0%,transparent 100%)',borderRadius:2}})
          ),
          ce('div',{className:'card',style:{marginBottom:12,padding:0,overflow:'hidden',border:'2px solid '+(isActive?'var(--accent)':'var(--border)'),transition:'border-color .2s',animation:animatingPalletId===pallet.palletId?'dalos-pallet-slide-out 340ms cubic-bezier(0.4,0,0.6,1) forwards':undefined}},
          /* Potatoes: no pallet header — just the sampled bags */
          ce('div',{style:{padding:'10px 16px',borderBottom:'1px solid var(--border)',display:'flex',alignItems:'center',justifyContent:'space-between',flexWrap:'wrap',gap:8,background:'var(--bg2)'}},
            ce('div',{style:{minWidth:0}},
              ce('div',{className:'section-title',style:{marginBottom:0}},ce('div',{className:'section-title-bar',style:{background:'#8a6a2e'}}),'Sampled bags — العينات',
                ce('span',{style:{fontSize:11,color:'var(--text3)',fontWeight:400,textTransform:'none',letterSpacing:0,marginLeft:6}},pRows.length+' bag'+(pRows.length!==1?'s':''))),
              ce('div',{style:{fontSize:11,color:'var(--text3)',marginTop:2}},'Each bag picks its variety, farm, pivot and trace code from the header. Tap a section tile to enter defects.')),
            ce('div',{style:{display:'flex',alignItems:'center',gap:8}},ce(LiveClock,null),
              ce('button',{className:'btn btn-primary btn-sm',onClick:function(){addRowToPallet(pIdx);}},'+ Bag'))),
          /* Pallet header */
          false,
          /* Trace codes row — grapes only, sits between header and sample table */
          false,
          /* Actual Traceability Code — collapsible, star icon, clean UX */
          false,
          /* removed-bag notes (saved log + pending) */
          isEdit&&ptRemovalNotes(),
          /* Sample rows table — desktop */
          ce('div',{className:'sample-table-desktop',style:{containerType:'inline-size',overflow:'auto',maxHeight:'max(340px, calc(100vh - 150px))',WebkitOverflowScrolling:'touch',position:'relative'}},
            ptBagsDesktop(pIdx,pallet,pRows)
          ),
          /* ── MOBILE SAMPLE CARDS ── */
          ce('div',{className:'sample-card-mobile',style:{padding:'8px 10px'}},
            ce('div',{style:{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:8}},
              ce('div',{style:{fontSize:11,fontWeight:600,color:'var(--text3)',textTransform:'uppercase',letterSpacing:'.06em'}},
                (pRows.length+' sampled bag'+(pRows.length!==1?'s':''))
              )
              /* '+ Bag' lives once, in the Sampled bags header above (was shown twice on phones) */
            ),
            pRows.map(function(row,ri){
              var rowCrit=defSections.some(function(sec){return sec.items.some(function(d){return d.sev==='Critical'&&(parseFloat(row.defects[d.key])||0)>0;});});
              var isExp=expandedRow===row.id;
              return ce('div',{key:row.id,style:{background:rowCrit?'#fff8f8':'var(--card)',border:'1px solid '+(rowCrit?'var(--red-border)':'var(--border)'),borderRadius:10,marginBottom:8,overflow:'hidden'}},
                /* Sample card header */
                ce('div',{style:{display:'flex',alignItems:'center',justifyContent:'space-between',padding:'8px 12px',background:rowCrit?'var(--red-bg)':'var(--bg2)',borderBottom:'1px solid '+(rowCrit?'var(--red-border)':'var(--border)')},onClick:function(){setExpandedRow(isExp?null:row.id);}},
                  ce('div',{style:{display:'flex',alignItems:'center',gap:8}},
                    ce('div',{style:{width:28,height:24,borderRadius:6,background:'var(--accent)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:11,fontWeight:700,color:'#fff',flexShrink:0}},('B')+(ri+1)),
                    ce('span',{style:{fontFamily:'var(--font-mono)',fontSize:12,color:'var(--text3)'}},'@ '+row.time),
                    rowCrit&&ce('span',{className:'badge badge-fail',style:{fontSize:10}},'Critical')
                  ),
                  ce('div',{style:{display:'flex',alignItems:'center',gap:6}},
                    ce('span',{style:{fontSize:12,fontWeight:600,color:'var(--accent)'}},(function(){var t=0;defSections.forEach(function(sec){sec.items.forEach(function(d){t+=parseFloat(row.defects[d.key])||0;});});return t>0?t.toFixed(1)+'%':'0%';})()),
                    ce('span',{style:{fontSize:13,color:'var(--accent)'}},(isExp?'▲':'▼'))
                  )
                ),
                /* Sample card body — crop-aware measurements */
                ptBagCardBody(pIdx,row),
                /* Defect section tiles — same as the desktop row: one tile per section of THIS product's
                   defect list (DB-driven, no hard-coded keys; the old 5 fixed keys didn't exist for pomegranate).
                   Tap a tile to open every defect of the sample (the "All defects" panel below). */
                ce('div',{style:{padding:'8px 12px',borderBottom:'1px solid var(--border)'}},
                  ce('div',{style:{fontSize:10,color:'var(--text3)',fontWeight:600,textTransform:'uppercase',letterSpacing:'.06em',marginBottom:6}},'Defects (%) — tap to enter'),
                  ce('div',{style:{display:'grid',gridTemplateColumns:'repeat(auto-fill,minmax(92px,1fr))',gap:6}},
                    defSections.map(function(sec){
                      var secTotal=sec.items.reduce(function(sum,d){return sum+(parseFloat(row.defects[d.key])||0);},0);
                      var secOver=sec.items.some(function(d){var thresh=(Number(d.thresh)>0)?Number(d.thresh):(thresholds[d.key]!==undefined?thresholds[d.key]:0);return thresh===0?(parseFloat(row.defects[d.key])||0)>0:(parseFloat(row.defects[d.key])||0)>thresh;});
                      var secBg=secBgFor(sec);
                      var secText=secTextFor(sec);
                      return ce('div',{key:sec.section,onClick:function(){setExpandedRow(isExp?null:row.id);},
                        style:{textAlign:'center',padding:'6px 4px',borderRadius:6,cursor:'pointer',minHeight:40,outline:isExp?'2px solid var(--accent)':'none',outlineOffset:isExp?-2:0,background:secOver?'var(--red-bg)':secBg,border:'1px solid '+(secOver?'var(--red-border)':'transparent')}},
                        ce('div',{style:{fontSize:9,color:secOver?'var(--red)':secText,fontWeight:700,textTransform:'uppercase',letterSpacing:'.04em',marginBottom:2,lineHeight:1.2}},sec.section),
                        ce('div',{style:{fontFamily:'var(--font-mono)',fontSize:15,fontWeight:600,color:secOver?'var(--red)':secText}},secTotal>0?secTotal.toFixed(1):'—'),
                        ce('div',{style:{fontSize:9,color:secOver?'var(--red)':secText,opacity:.7}},sec.items.length+' items')
                      );
                    })
                  )
                ),
                /* Expanded — all defects */
                isExp&&ce('div',{style:{padding:'10px 12px',background:'#f8f4f0'}},
                  ce('div',{style:{fontSize:11,fontWeight:600,color:'var(--text3)',textTransform:'uppercase',letterSpacing:'.06em',marginBottom:8}},'All defects'),
                  ce('div',{className:'defect-expand-grid',style:{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(290px,1fr))',gap:6}},
                    defSections.map(function(sec){
                      var secBg=secBgFor(sec);
                      var secText=secTextFor(sec);
                      return ce('div',{key:sec.section,style:{background:'var(--card)',borderRadius:8,border:'1px solid var(--border)',overflow:'hidden'}},
                        ce('div',{style:{background:secBg,color:secText,padding:'5px 10px',fontSize:10,fontWeight:700,letterSpacing:'.05em',textTransform:'uppercase'}},sec.section),
                        ce('div',{style:{padding:'6px 8px'}},
                          (sec.items||[]).length===0
                            ? ce('div',{style:{fontSize:10,color:'var(--text3)',fontStyle:'italic',padding:'4px 0',textAlign:'center'}},'No defects defined yet')
                            : [ce('div',{key:'__c'},ptDefCols(true))].concat(sec.items.map(function(def){return ptDefLine(pIdx,row,def,true);}))
                        )
                      );
                    })
                  )
                ),
                /* Sample card footer */
                ce('div',{style:{display:'flex',alignItems:'center',justifyContent:'space-between',padding:'6px 12px',background:'var(--bg2)'}},
                  ce('button',{style:{background:'none',border:'none',cursor:'pointer',color:'var(--accent)',fontSize:13,padding:'4px 8px 4px 0',minHeight:40,fontWeight:600},onClick:function(){setExpandedRow(isExp?null:row.id);}},isExp?'▲ Hide all defects':'▼ Show all defects'),
                  ce('div',{style:{display:'flex',alignItems:'center',gap:6}},
                    (function(){
                      var ef2m=row.extraFields||{};
                      var triedM=pfTried[row.id]||false;
                      var missingM=[];
                      if(!row.time||row.time==='00:00') missingM.push('Time');
                      if(!ef2m.sampleFarm) missingM.push('Farm');
                      if(!ef2m.samplePlot) missingM.push('Plot');
                      if(isMixed&&!ef2m.sampleFarm2) missingM.push('Farm V2');
                      if(isMixed&&!ef2m.samplePlot2) missingM.push('Plot V2');
                      if(!ef2m.netWeight) missingM.push('Net Weight');
                      if(!ef2m.bagsCount) missingM.push('Bags/Pun');
                      if(!ef2m.colourAccept) missingM.push('Colour');
                      if(!row.brix&&row.brix!=='0') missingM.push(isMixed?'Brix V1':'Brix');
                      if(isMixed&&(!row.brixV2&&row.brixV2!=='0')) missingM.push('Brix V2');
                      if(!ef2m.so2) missingM.push('SO2');
                      if(!ef2m.jiffy_pad) missingM.push('Jiffy Pad');
                      if(!ef2m.punnet_type) missingM.push('Punnet Type');
                      if(!ef2m.package_type) missingM.push('Package Type');
                      if(!ef2m.grape_size) missingM.push('Grape Size');
                      if(!ef2m.temp_log) missingM.push('Temp °C');
                      if(!ef2m.worker_id) missingM.push('Worker ID');
                      if(!ef2m.pkg_mtl_wt) missingM.push('Pkg Material Wt');
                      /* The list above is the GRAPES sample spec. Citrus/mango/pom don't render those
                         inputs, so on mobile their P/F could never be set. Match desktop: P/F
                         required-field validation is grapes-only. */
                      missingM=[];
                      var hasIssuesM=missingM.length>0;
                      var showErrM=triedM&&hasIssuesM;
                      var tipM=showErrM?('Fill required:\n• '+missingM.join('\n• ')):undefined;
                      function handlePFMobile(val){
                        if(hasIssuesM){
                          setPFTried(function(prev){var n=Object.assign({},prev);n[row.id]=true;return n;});
                        } else {
                          setPFTried(function(prev){var n=Object.assign({},prev);delete n[row.id];return n;});
                          updateRowField(pIdx,row.id,'pass',val);
                        }
                      }
                      return ce(React.Fragment,null,
                        ce('button',{title:tipM,style:{padding:'4px 10px',fontSize:12,fontWeight:700,borderRadius:4,
                          border:'1.5px solid '+(showErrM?'var(--red-border)':row.pass===true?'var(--green)':'var(--border2)'),
                          background:showErrM?'var(--red-bg)':row.pass===true?'var(--green)':'transparent',
                          color:showErrM?'var(--red)':row.pass===true?'#fff':'var(--text3)',
                          cursor:'pointer',minHeight:40},
                          onClick:function(){handlePFMobile(true);}},'PASS'),
                        ce('button',{title:tipM,style:{padding:'4px 10px',fontSize:12,fontWeight:700,borderRadius:4,
                          border:'1.5px solid '+(showErrM?'var(--red-border)':row.pass===false?'var(--red)':'var(--border2)'),
                          background:showErrM?'var(--red-bg)':row.pass===false?'var(--red)':'transparent',
                          color:showErrM?'var(--red)':row.pass===false?'#fff':'var(--text3)',
                          cursor:'pointer',minHeight:40},
                          onClick:function(){handlePFMobile(false);}},'FAIL')
                      );
                    })(),
                    pRows.length>1&&ce('button',{style:{background:'none',border:'none',cursor:'pointer',color:'var(--text3)',fontSize:14,padding:0,minWidth:32,minHeight:40},'aria-label':'Remove bag B'+(pRows.indexOf(row)+1),onClick:function(i,id){return function(){removeRow(i,id);};}(pIdx,row.id)},'✕')
                  )
                )
              );
            }),
            /* Mobile pallet total */
            ce('div',{style:{display:'flex',alignItems:'center',justifyContent:'space-between',padding:'8px 12px',background:'var(--bg2)',borderRadius:8,marginTop:4}},
              ce('div',{style:{fontSize:12,color:'var(--text3)'}},('Lot avg · '+pRows.length+' bag'+(pRows.length!==1?'s':'')+' · grade '+ptLotGrade)),
              ce('div',{style:{display:'flex',alignItems:'center',gap:6}},
                ce('span',{style:{fontSize:13,fontWeight:700,color:pTotal>10?'var(--red)':pTotal>5?'var(--amber)':'var(--green)',fontFamily:'var(--font-mono)'}},'Total: '+pTotal.toFixed(2)+'%'),
                pCrit&&ce('span',{className:'badge badge-fail',style:{fontSize:10}},'Crit')
              )
            )
          )
        ) /* end pallet card */
        ); /* end pallet wrapper div */
      }),
      /* Grand total across all pallets */
      pallets.length>1&&ce('div',{className:'card',style:{marginBottom:12,padding:'12px 16px',background:'var(--bg2)',display:'flex',alignItems:'center',justifyContent:'space-between'}},
        ce('div',{style:{fontSize:12,color:'var(--text3)'}},'All '+pallets.length+' pallets · '+allRows.length+' total samples'),
        ce('div',{style:{display:'flex',alignItems:'center',gap:12}},
          ce('span',{style:{fontSize:14,fontWeight:700,color:avgTotal>10?'var(--red)':avgTotal>5?'var(--amber)':'var(--green)',fontFamily:'var(--font-mono)'}},('LOT avg: ')+(ptWait.length?'\u2014':avgTotal.toFixed(2)+'%')+''),
          hasCrit&&ce('span',{className:'badge badge-fail'},'Critical defect found')
        )
      ),
      /* POTATOES: lot summary + grade */
      rcSummary(),
      !ptWait.length&&ptLotSummaryCard(),
      /* TRACE & CLEARANCE — no line clearance for potatoes */
      false,
      /* PASS/FAIL SUMMARY */
      (function(){
        var _rows=[];pallets.forEach(function(p){p.rows.forEach(function(r){_rows.push(r);});});
        var _pass=_rows.filter(function(r){return r.pass===true;}).length;
        var _fail=_rows.filter(function(r){return r.pass===false;}).length;
        var _none=_rows.filter(function(r){return r.pass===null||r.pass===undefined;}).length;
        if(_rows.length===0) return null;
        return ce('div',{className:'card',style:{marginBottom:12}},
          ce('div',{className:'section-title'},ce('div',{className:'section-title-bar',style:{background:'#3a7a4a'}}),'Sample results'),
          ce('div',{style:{display:'flex',gap:16,alignItems:'center',flexWrap:'wrap'}},
            ce('div',{style:{display:'flex',alignItems:'center',gap:8,padding:'8px 18px',borderRadius:8,background:'var(--green-bg)',border:'1px solid var(--green-border)'}},
              ce('span',{style:{fontSize:24,fontWeight:700,color:'var(--green)',fontFamily:'var(--font-mono)'}},_pass),
              ce('span',{style:{fontSize:13,color:'var(--green)',fontWeight:600,marginLeft:4}},'Pass')
            ),
            ce('div',{style:{display:'flex',alignItems:'center',gap:8,padding:'8px 18px',borderRadius:8,background:'var(--red-bg)',border:'1px solid var(--red-border)'}},
              ce('span',{style:{fontSize:24,fontWeight:700,color:'var(--red)',fontFamily:'var(--font-mono)'}},_fail),
              ce('span',{style:{fontSize:13,color:'var(--red)',fontWeight:600,marginLeft:4}},'Fail')
            ),
            _none>0&&ce('span',{style:{fontSize:12,color:'var(--text3)'}},_none+' not marked')
          )
        );
      })(),
      /* DECISION */
      ce('div',{className:'card','data-field':'decision'},
        ce('div',{className:'section-title'},ce('div',{className:'section-title-bar',style:{background:'#1e2d22'}}),'Decision — القرار'),
        stillAsk&&canStill()&&ce('div',{role:'status',style:{margin:'0 0 10px',padding:'10px 12px',borderRadius:8,border:'1px solid var(--amber-border)',background:'var(--amber-bg)',color:'#7a4a10',fontSize:13,lineHeight:1.45}},
          ce('b',null,'Is sampling finished? '),'This lot was saved as Still sampling. Tick the box again if more samples are coming, or choose Accept or Reject.',
          ce('div',{lang:'ar',dir:'rtl',style:{marginTop:3}},'هل انتهى أخذ العينات؟ علّم المربع مرة أخرى لو لسه فيه عينات، أو اختر قبول أو رفض.')),
        canStill()&&ce('label',{style:{display:'flex',alignItems:'center',gap:12,minHeight:44,padding:'10px 12px',margin:'0 0 12px',borderRadius:8,cursor:'pointer',border:(stillAsk?'2px solid ':'1px solid ')+(still||stillAsk?'var(--amber-border)':'var(--border2)'),background:still?'var(--amber-bg)':'var(--card)'}},
          ce('input',{type:'checkbox',checked:still,style:{width:20,height:20,flexShrink:0,accentColor:'var(--accent)'},onChange:function(e){var on=e.target.checked;setStill(on);if(on)setDecision('');setIsDirty(true);}}),
          ce('span',null,ce('b',{style:{fontSize:14}},'Still sampling ',ptAr('لسه فيه عينات')),
            ce('span',{style:{display:'block',fontSize:12,color:'var(--text2)',marginTop:1}},still?'Saves with no decision. Untick when sampling is finished, to Accept or Reject.':'More samples will be added later'))),
        !still&&ce('div',{style:{fontSize:12,color:'var(--text3)',marginBottom:10}},'Auto-suggested: ',ptWait.length?ce('strong',null,'shows once every bag has a sample'):ce('strong',{style:{color:autoDec==='A'?'var(--green)':'var(--red)'}},autoDec==='A'?'Accept (A)':'Reject (R)')),
        (decision==='SA'||decision==='SR')&&!(vrOn()&&window.VisionReject.decisionLock(batch))&&ce('div',{style:{fontSize:12,margin:'0 0 10px',padding:'8px 10px',borderRadius:6,background:'var(--bg2)',color:decision==='SA'?'#6a10b0':'var(--red)'}},
          '\u2605 Board decision: '+decisionText()+' \u2014 kept when you save. Pick A or R only to override it.'),
        vrOn()&&batch&&window.VisionReject.LockNote({batch:batch}),
        ce('div',{className:'decision-bar',style:(still||(vrOn()&&window.VisionReject.decisionLock(batch)))?{opacity:.55,pointerEvents:'none'}:null},
          ce('button',{disabled:still,className:'decision-btn decision-a'+(decision==='A'?' sel':''),onClick:function(){setDecision('A');setIsDirty(true);}},
            'A — Accept',ce('div',{style:{fontSize:11,fontWeight:400,marginTop:2,opacity:.8}},'Grade A/B, no tuber moth')),
          ce('button',{disabled:still,className:'decision-btn decision-r'+(decision==='R'?' sel':''),onClick:function(){setDecision('R');setIsDirty(true);}},
            'R — Reject',ce('div',{style:{fontSize:11,fontWeight:400,marginTop:2,opacity:.8}},'Grade C or tuber moth found'))
        ),
        rep&&rep.decisionNote(decision),
        vrOn()&&decision==='R'&&window.VisionReject.needsPanel((batch||sGrpSession[0])?{id:batch?batch.id:sGrpSession[0]}:null,'R')&&ce('div',{style:{marginTop:12}},window.VisionReject.RejectPanel({value:rejVal,onChange:setRejVal,seasonId:config.activeSeasonId,cropId:'potatoes',packhouseId:packhouse&&packhouse.id,showErrors:validErrs.length>0,onDirty:function(){setIsDirty(true);}})),
        rejAsk&&vrOn()&&window.VisionReject.ConfirmRejectModal({value:rejVal,seasonId:config.activeSeasonId,cropId:'potatoes',inspectionId:batch?batch.id:sGrpSession[0],lot:lot,container:ptShipRef(),client:client,packhouseId:packhouse&&packhouse.id,onNo:function(){setRejAsk(false);},onYes:function(){setRejAsk(false);rejConfirmedRef.current=true;handleSave();}}),
        ce('div',{style:{marginTop:12}},
          ce('div',{style:{fontSize:11,fontWeight:600,color:'var(--text3)',textTransform:'uppercase',letterSpacing:'.06em',marginBottom:6}},'Outcome — ماذا حدث للوط'),
          ce('div',{style:{display:'flex',flexWrap:'wrap',gap:6}},PT_OUTCOMES.concat(outcome&&PT_OUTCOMES.indexOf(outcome)<0?[outcome]:[]).map(function(o){var on=outcome===o;
            return ce('button',{key:o,type:'button','aria-pressed':on,onClick:function(){markDirty();setOutcome(on?'':o);},style:{padding:'6px 12px',borderRadius:20,fontSize:12,fontWeight:on?600:500,cursor:'pointer',border:'1.5px solid '+(on?'var(--accent)':'var(--border2)'),background:on?'var(--accent)':'var(--card)',color:on?'#fff':'var(--text2)'}},o,ce('span',{style:{fontSize:10,opacity:.75,marginLeft:5}},PT_OUTCOME_AR[o]));})),
          outcome==='Exception'&&ce('div',{style:{fontSize:11,color:'var(--text3)',marginTop:6}},'Exceptions go through Escalate on the listing — the approver is recorded there (Special Accept).'))
      ),
      ptPicturesCard(),
      /* SECOND SAVE BUTTON */
      ce('div',{style:{display:'flex',flexDirection:'column',alignItems:'flex-end',gap:10,paddingBottom:24}},
        unitConfirmWarn&&ce('div',{style:{background:'var(--amber-bg)',border:'1px solid var(--amber-border)',borderRadius:8,padding:'10px 14px',fontSize:13,color:'var(--amber)',display:'flex',alignItems:'center',gap:8,alignSelf:'stretch'}},
          ce('span',{style:{fontSize:16}},'⚠'),
          ce('div',null,
            ce('div',{style:{fontWeight:600,marginBottom:2}},'Please review the unit identity fields'),
            ce('div',{style:{fontSize:12,opacity:.85}},'Tick ✓ beside Container, Variety and Farm to confirm they are correct for this lot. Click Save again to proceed.')
          )
        ),
        ce('button',{className:'btn btn-primary',style:{minWidth:140,minHeight:44,padding:'11px 28px',fontSize:15,opacity:isSaving?.7:1,display:'inline-flex',alignItems:'center',justifyContent:'center',gap:8},onClick:handleSave,disabled:isSaving},isSaving&&ce('span',{className:'dalos-spinner'}),isSaving?'Saving\u2026':(vrOn()&&decision==='R'&&window.VisionReject.needsPanel((batch||sGrpSession[0])?{id:batch?batch.id:sGrpSession[0]}:null,'R')?'Save rejection':still&&!decision?'Save, still sampling':'Save inspection'))
      )
    )
  );
}

/* ── SAVE ─────────────────────────────────────────────────────────────────────────────────
   Potatoes ONLY go through their own product-guarded RPCs (save_/edit_potatoes_inspection_full,
   copies of the citrus/pom atomic pair). Never the legacy multi-call path.
   ctx (from App.addBatch): isEditMode, userId, seasonId, onDone, buildMangoSavePayload,
   mangoServerErrMsg, refreshBatchesById. */
function buildPotatoesSavePayload(ctx, newBatch, userId, seasonId, isEditFlag, editId){
  var pl=ctx.buildMangoSavePayload(newBatch, userId, seasonId, isEditFlag, editId, {systemNumbered:true});
  pl.inspection.outcome=newBatch.outcome||null;
  pl.inspection.extra_varieties=(newBatch.extraVarieties||[]).filter(Boolean);
  pl.inspection.variety_name=newBatch.variety||null;
  pl.inspection.variety2_name=newBatch.variety2||null;
  /* temporary Field crops client list (sent on every save, so clearing the client clears it) */
  pl.inspection.field_crop_client=ptFcName(newBatch);
  var srcRows=[];(newBatch.pallets||[]).forEach(function(p){(p.rows||[]).forEach(function(r){srcRows.push(r);});});
  var k=0;
  (pl.pallets||[]).forEach(function(pr){(pr.samples||[]).forEach(function(sm){var r=srcRows[k++]||{};sm.sample_variety_text=r.sampleVariety||null;});});
  pl.clearance=[];
  /* shipment type (columns added 2026-12-14; an older DB ignores the keys) */
  var _tm=newBatch.transportMode==='vessel'?'vessel':'container';
  pl.inspection.transport_mode=_tm;
  pl.inspection.vessel=_tm==='vessel'?(newBatch.vessel||null):null;
  pl.inspection.truck_no=newBatch.truckNo||null;
  if(newBatch.packLoc!==undefined) pl.inspection.packing_location=newBatch.packLoc||null;
  if(newBatch.harvestType!==undefined) pl.inspection.harvest_type=newBatch.harvestType||null;
  if(newBatch.dataLoggers!==undefined) pl.inspection.data_loggers=ptLogIds(newBatch.dataLoggers);
  /* pictures: sent only when the form could read the saved list, so a failed read never wipes it */
  if(newBatch.pictures) pl.inspection.pictures=newBatch.pictures;
  if((newBatch.recycledBags||[]).length) pl.recycled_bags=newBatch.recycledBags;
  if(!isEditFlag&&newBatch.reOf){pl.inspection.reinspection_of=newBatch.reOf;pl.inspection.reinspection_reason=newBatch.reReason||null;pl.inspection.reinspection_note=newBatch.reNote||null;}
  /* removed SAVED bags with their reason — edit only; the edit RPC logs them in the same transaction */
  if(isEditFlag) pl.removed_bags=(newBatch.removedBags||[]).map(function(b){return {sample_row_id:b.sample_row_id,label:b.label,reason:b.reason,note:b.note||null,snapshot:b.snapshot||{}};});
  return pl;
}
var PT_LD_FAIL='Part of the saved inspection did not load, so saving now could erase it.';
function ptNetErr(res){var m=(res.error&&res.error.message)||'';return res.status===0||/failed to fetch|load failed|networkerror|network request|timeout|aborted/i.test(m);}
/* a chosen name with no id would be saved as empty: stop instead */
function ptNoId(nb,h){
  var o=[];[['Variety',nb.variety,h.variety_id],['Variety 2',nb.varietyType==='mixed'&&nb.variety2,h.variety2_id],['Farm',nb.farm,h.farm_id],['Farm 2',nb.farm2,h.farm2_id],['Farm 3',nb.farm3,h.farm3_id],['Farm 4',nb.farm4,h.farm4_id],['Client',nb.client,h.sub_client_id||h.client_id||h.field_crop_client],['Country',nb.country,h.country_id]]
    .forEach(function(x){if(x[1]&&!x[2])o.push(x[0]+' “'+x[1]+'”');});return o;
}
/* our lost try did save: the removals it logged are not sent again */
function ptDropLoggedRemovals(payload,from){
  var L=payload.removed_bags||[],lv=Date.parse(from||'')||0; if(!L.length) return Promise.resolve();
  return supabase.from('pt_bag_removals').select('sample_row_id,bag_label,reason,removed_at').eq('inspection_id',payload.inspection.id).then(function(r){
    if(r.error) return r;
    payload.removed_bags=L.filter(function(x){return !(r.data||[]).some(function(g){return g.sample_row_id&&g.sample_row_id===x.sample_row_id&&g.bag_label===x.label&&g.reason===x.reason&&(Date.parse(g.removed_at)||0)>=lv;});});
  });
}
/* a second try of a NEW save arrives with _found (looked up in addBatch, vision.js) and updates that inspection */
function save(newBatch, ctx){return ptSend(newBatch,ctx,newBatch._found||null);}
function ptSend(newBatch, ctx, found){
  var isEditMode=ctx.isEditMode||!!found, onDone=ctx.onDone;
  if(found){newBatch.id=found.id;newBatch.loadedVersion=found.updated_at;}
  var _ptFn=isEditMode?'edit_potatoes_inspection_full':'save_potatoes_inspection_full';
  var ptp;
  try{ ptp=buildPotatoesSavePayload(ctx, newBatch, ctx.userId, ctx.seasonId, isEditMode, isEditMode?newBatch.id:undefined); }
  catch(e){
    console.error('[DalOS] Failed to build potatoes payload:',e&&e.message);
    if(onDone){onDone('RETRY:Could not prepare this inspection for saving — your data is still here. Please tell support.');onDone=null;}
    return;
  }
  if(found)(ptp.pallets||[]).forEach(function(p,i){p.pallet_number=String(i+1);}); /* the first save numbered them in this order */
  var _no=ptNoId(newBatch,ptp.inspection);
  if(newBatch.varietyType!=='mixed'){var _k=0,_rw=[];(newBatch.pallets||[]).forEach(function(p){(p.rows||[]).forEach(function(r){_rw.push(r);});});(ptp.pallets||[]).forEach(function(p){(p.samples||[]).forEach(function(sm){var n=(_rw[_k++]||{}).sampleVariety;if(n&&!sm.sample_variety_id)_no.push('Bag B'+_k+' variety \u201c'+n+'\u201d');});});}
  if(_no.length){if(onDone){onDone('RETRY:Not saved: '+_no.join(', ')+' is not in the current lists, so it would be saved empty. Pick it again, or refresh the page if the lists look short.');onDone=null;}return {__handled:true};}
  return (isEditMode?sendEdit(_ptFn,ptp,newBatch.formOpenedAt,ptDropLoggedRemovals):supabase.rpc(_ptFn,{payload:ptp})).then(function(res){
    if(res.error){
      var msg=res.error.message||'';
      if(ptNetErr(res)){
        if(onDone){onDone('RETRY:No answer from the server. Your data is still here. Check your connection and tap Save again.');onDone=null;}
        return {__handled:true};
      }
      if(res.error.code==='PGRST202'||/could not find the function|does not exist/i.test(msg)){
        console.warn('[DalOS] Potato save RPC not deployed yet:',msg);
        if(onDone){onDone('RETRY:Saving potato inspections isn’t switched on yet — the database part is waiting for approval. Nothing was saved; your form is kept.');onDone=null;}
        return {__handled:true};
      }
      if(isEditMode&&msg.indexOf('CONFLICT')>=0){
        dalosNoteConflict(newBatch.id);
        if(onDone){onDone('CONFLICT',newBatch.id);onDone=null;}
        return {__handled:true};
      }
      console.error('[DalOS] Atomic potatoes save failed:',msg);
      if(/inspections_reinspection_once|REINSPECTION: /.test(msg)){ptLkLoad();
        if(onDone){onDone('RETRY:Not saved. '+(/once/.test(msg)?newBatch.reOf+' already has a second inspection. If you pressed Save twice it may be this one, so check the list first.':ptLinkErr(msg))+' To save this one separately, press \u201cNot a repeat\u201d at the top, then Save.');onDone=null;}
        return {__handled:true};}
      if(onDone){onDone(ctx.mangoServerErrMsg(msg,isEditMode));onDone=null;}
      return {__handled:true};
    }
    var ptId=(res.data&&res.data.id)||newBatch.id;
    delete ptOutcomeCache[ptId]; if(isEditMode) delete ptOutcomeCache[newBatch.id];
    console.log('[DalOS] Atomic potatoes '+(isEditMode?'edit':'save')+' OK:',ptId,res.data);
    if(isEditMode) dalosClearConflicts(ptId);
    if((newBatch.recycledBags||[]).length||newBatch.reOf) ptLkLoad();
    if(onDone){onDone(null,ptId);onDone=null;}
    try{ if(typeof ctx.refreshBatchesById==='function'&&ptId) setTimeout(function(){ctx.refreshBatchesById([ptId]);},1200); }catch(e){}
    return {__handled:true};
  }).catch(function(e){
    console.error('[DalOS] Atomic potatoes save threw:',e&&e.message);
    if(onDone){onDone('RETRY:Save didn’t go through — your data is still here. Check your connection and tap Save again.');onDone=null;}
    return {__handled:true};
  });
}

/* ── LOT OUTCOME for the listing — inspections_with_aggregates has no outcome column, so the
   listing asks for it here: one batched query for all rows on screen, cached per inspection. */
var ptExtraVars={}; /* varieties beyond the main one, read with the outcome */
var ptOutcomeCache={}, ptOutcomeWant={}, ptOutcomeSubs=[], ptOutcomeTimer=null;
function ptOutcomeLoad(id){
  if(!id||(id in ptOutcomeCache)||ptOutcomeWant[id]) return;
  ptOutcomeWant[id]=1; if(ptOutcomeTimer) return;
  ptOutcomeTimer=setTimeout(function(){
    var ids=Object.keys(ptOutcomeWant); ptOutcomeWant={}; ptOutcomeTimer=null;
    supabase.from('inspections').select('id,outcome,extra_varieties').in('id',ids).then(function(r){
      if(r.error) return;
      (r.data||[]).forEach(function(x){ptOutcomeCache[x.id]=x.outcome||'';ptExtraVars[x.id]=Array.isArray(x.extra_varieties)?x.extra_varieties.filter(Boolean):[];});
      ids.forEach(function(i){if(!(i in ptOutcomeCache))ptOutcomeCache[i]='';});
      ptOutcomeSubs.slice().forEach(function(f){f();});
    });
  },0);
}
function PtOutcome(props){
  var s=React.useState(0); var force=s[1];
  React.useEffect(function(){var f=function(){force(function(n){return n+1;});};ptOutcomeSubs.push(f);return function(){ptOutcomeSubs=ptOutcomeSubs.filter(function(x){return x!==f;});};},[]);
  var v=ptOutcomeCache[props.id];
  if(v===undefined){ptOutcomeLoad(props.id);return props.loading||null;}
  return v?v:(props.empty||null);
}

/* ── SHIPMENT TYPE + BAG REMOVAL LOG (2026-12-14) ─────────────────────────────────────────
   Header: Container or Vessel, like the potato Shipments form. A vessel lot stores
   container_number = 'Vessel / Truck No.' (the Shipments key), plus inspections.transport_mode /
   vessel / truck_no. Bags removed from a SAVED lot ask for a reason; the edit RPC writes them to
   pt_bag_removals in the same transaction (a delete trigger can't: bags renumber on edit). */
var PT_RM_REASONS=[['mistake','Entered by mistake'],['duplicate','Duplicate of another bag'],['not_this_lot','Not from this lot'],['wrong_bag','Wrong bag sampled'],['other','Other']];
function ptRmReason(k){var r=PT_RM_REASONS.find(function(x){return x[0]===k;});return r?r[1]:(k||'');}
/* 'MV Nour / 4721' -> vessel lot; container numbers never contain ' / ' */
function ptParseRef(ref){ref=String(ref||'');var i=ref.indexOf(' / ');if(i>0)return {mode:'vessel',vessel:ref.slice(0,i).trim(),truck:ref.slice(i+3).trim(),container:''};return {mode:'container',vessel:'',truck:'',container:ref};}
function ptRmWhen(t){try{return t?new Date(t).toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):'';}catch(e){return '';}}
function ptRmSnapText(sn){sn=sn||{};var a=[];if(sn.variety)a.push(sn.variety);if(sn.farm)a.push(sn.farm+(sn.pivot?' '+sn.pivot:''));if(sn.trace)a.push(sn.trace);if(sn.bag_type)a.push(sn.bag_type);if(sn.size)a.push(sn.size);if(sn.kg)a.push(sn.kg+' kg');
  if(sn.rots!=null)a.push('Rots '+(+sn.rots).toFixed(2)+'%');if(sn.skin!=null)a.push('Skin '+(+sn.skin).toFixed(2)+'%');if(sn.critical)a.push('critical');return a.join(' · ');}
/* one grey line, same look as Orchards' removed-pallets note; pending=dashed + Undo */
function ptRmLine(e,key,onUndo){
  var pending=!!onUndo;
  return ce('div',{key:key,style:{display:'flex',gap:6,alignItems:'flex-start',fontSize:12,lineHeight:1.45,color:'var(--text2)',background:'var(--bg2)',border:'1px '+(pending?'dashed':'solid')+' var(--border2)',borderRadius:6,padding:'6px 10px'}},
    ce('span',{'aria-hidden':'true',style:{flexShrink:0}},'⊘'),
    ce('span',{style:{flex:1,minWidth:0}},'Bag ',ce('span',{style:{fontFamily:'var(--font-mono)'}},e.label),pending?' will be removed on save: ':' removed: ',
      ce('b',null,ptRmReason(e.reason)),e.note?' — “'+e.note+'”':'',
      pending?null:((e.at?' · '+ptRmWhen(e.at):'')+(e.by?' · '+e.by:'')),
      ptRmSnapText(e.snapshot)&&ce('div',{style:{color:'var(--text3)',fontSize:11}},(pending?'':'was ')+ptRmSnapText(e.snapshot))),
    pending&&ce('button',{type:'button',className:'btn btn-secondary btn-sm',style:{padding:'1px 8px',flexShrink:0},onClick:onUndo},'Undo'));
}
function ptFetchRemovals(id){
  return supabase.from('pt_bag_removals').select('sample_row_id,bag_label,reason,note,snapshot,removed_by_name,removed_at').eq('inspection_id',id).order('removed_at')
    .then(function(r){if(r.error)return [];return (r.data||[]).map(function(x){return {sid:x.sample_row_id,label:x.bag_label,reason:x.reason,note:x.note,snapshot:x.snapshot,by:x.removed_by_name,at:x.removed_at};});},function(){return [];});
}
/* side panel: removals for one lot (renders nothing when there are none / table not there yet) */
function PtRemovals(props){
  var s=React.useState([]);var list=s[0];var setList=s[1];
  React.useEffect(function(){var alive=true;setList([]);if(props.id)ptFetchRemovals(props.id).then(function(l){if(alive)setList(l);});return function(){alive=false;};},[props.id]);
  if(!list.length) return null;
  return ce('div',{style:{display:'flex',flexDirection:'column',gap:4,margin:'0 0 8px'}},list.map(function(e,i){return ptRmLine(e,'r'+i);}));
}
/* ── PACKING LOCATION + HARVEST TYPE (2026-12-16) — inspections.packing_location / harvest_type store the code ── */
var PT_PACK_LOC=[['field','Field','صادر حقلي'],['packhouse','Packhouse','صادر محطة']];
var PT_HARVEST=[['harvester','Harvester','هارفستر'],['labor','Labor','عمالة']];
function ptPhName(L,v){var o=L.filter(function(x){return x[0]===v;})[0];return o?o[1]:'';}
/* null = columns missing or the read failed → fields disabled and never sent */
function ptFetchPackHarvest(id){return supabase.from('inspections').select('packing_location,harvest_type,data_loggers').eq('id',id).maybeSingle().then(function(r){return r.error?null:(r.data||{});},function(){return null;});}
function PtPackHarvest(props){
  var s=React.useState(null);var v=s[0];var setV=s[1];
  React.useEffect(function(){var alive=true;setV(null);if(props.id)ptFetchPackHarvest(props.id).then(function(x){if(alive)setV(x);});return function(){alive=false;};},[props.id]);
  var logs=ptLogIds(v&&v.data_loggers);
  if(!v||!(v.packing_location||v.harvest_type||logs.length)) return null;
  var c=function(l,L,x){var o=L.filter(function(q){return q[0]===x;})[0];return o&&ce('div',{key:l,style:{fontSize:12}},ce('span',{style:{color:'var(--text3)'}},l+' '),ce('strong',{style:{fontWeight:600}},o[1]+' '+o[2]));};
  return ce('div',{style:{display:'flex',flexWrap:'wrap',gap:'4px 18px',margin:'0 0 8px'}},c('Packing location',PT_PACK_LOC,v.packing_location),c('Harvest type',PT_HARVEST,v.harvest_type),
    logs.length>0&&ce('div',{key:'log',style:{fontSize:12}},ce('span',{style:{color:'var(--text3)'}},(logs.length>1?'Data loggers':'Data logger')+' داتا لوجر '),ce('strong',{style:{fontWeight:600,fontFamily:'var(--font-mono)'}},logs.join(' · '))));
}
/* ── PICTURES (2026-12-16) — private bucket; inspections.pictures = [{path,caption}] ── */
/* the app preloads the Orchards checklist keys: potatoes have Size instead of Class */
function ptStickerKeys(sc){var o=Object.assign({size:false},sc);delete o.cls;return o;}
var PT_PIC_BUCKET='inspection-pictures',PT_PIC_MAX=20;
/* heic.js: saved HEIC pictures are converted for the viewer (2026-12-27) */
var PtImg=window.DalosHeic?window.DalosHeic.Img:'img';
function ptRid(){return (window.crypto&&crypto.randomUUID)?crypto.randomUUID():(Date.now().toString(36)+Math.random().toString(36).slice(2));}
/* null = not available (column missing or read failed) → the form hides the card and never sends pictures */
function ptFetchPics(id){return supabase.from('inspections').select('pictures').eq('id',id).maybeSingle().then(function(r){return r.error?null:(((r.data||{}).pictures)||[]);},function(){return null;});}
function ptSignPics(paths){if(!paths.length)return Promise.resolve({});
  return supabase.storage.from(PT_PIC_BUCKET).createSignedUrls(paths,3600).then(function(r){var m={};((r&&r.data)||[]).forEach(function(x){if(x.signedUrl)m[x.path]=x.signedUrl;});return m;},function(){return {};});}
function ptPicStore(file){
  var VR=window.VisionReject;
  return supabase.auth.getUser().then(function(u){var uid=u&&u.data&&u.data.user&&u.data.user.id;if(!uid)throw new Error('Not signed in');
    return (VR&&VR.compress?VR.compress(file,VR.EVIDENCE):Promise.resolve(file)).then(function(f){
      var t=f.type||'image/jpeg',ext=/png/.test(t)?'png':/webp/.test(t)?'webp':/hei[cf]/.test(t)?'heic':'jpg';
      var path=uid+'/'+new Date().toISOString().slice(0,10).replace(/-/g,'')+'/'+ptRid()+'.'+ext;
      var late=new Promise(function(_,no){setTimeout(function(){no(new Error('Upload timed out'));},60000);});
      return Promise.race([supabase.storage.from(PT_PIC_BUCKET).upload(path,f,{contentType:t,upsert:false}),late]).then(function(r){if(r.error)throw r.error;return path;});});});
}
/* picture viewer on top of the same page: arrows / swipe-free buttons, Esc or a click outside closes */
function PtLightbox(props){
  var L=props.items||[];var s=React.useState(Math.max(0,props.index||0));var i=s[0];var setI=s[1];
  function go(d){setI(function(x){return (x+d+L.length)%L.length;});}
  React.useEffect(function(){function k(e){if(e.key==='Escape'){e.stopPropagation();e.preventDefault();props.onClose();}else if(L.length>1&&e.key==='ArrowRight')go(1);else if(L.length>1&&e.key==='ArrowLeft')go(-1);}
    window.addEventListener('keydown',k,true);return function(){window.removeEventListener('keydown',k,true);};});
  var it=L[i];if(!it)return null;
  var b={border:0,borderRadius:22,width:44,height:44,background:'rgba(255,255,255,.16)',color:'#fff',fontSize:22,lineHeight:1,cursor:'pointer',flexShrink:0};
  var box=ce('div',{role:'dialog','aria-modal':'true','aria-label':'Picture viewer',onClick:function(e){if(e.target===e.currentTarget)props.onClose();},style:{position:'fixed',inset:0,zIndex:400,background:'rgba(12,18,14,.88)',display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',gap:12,padding:16}},
    ce('button',{type:'button',autoFocus:true,'aria-label':'Close',onClick:props.onClose,style:Object.assign({},b,{position:'absolute',top:14,right:14})},'×'),
    ce(PtImg,{src:it.url,alt:it.caption||'Picture',style:{maxWidth:'100%',maxHeight:'calc(100vh - 150px)',objectFit:'contain',borderRadius:8,background:'#fff'}}),
    ce('div',{style:{display:'flex',alignItems:'center',gap:14,color:'#fff',fontSize:13,maxWidth:'100%'}},
      L.length>1&&ce('button',{type:'button','aria-label':'Previous picture',onClick:function(){go(-1);},style:b},'‹'),
      ce('div',{style:{textAlign:'center',minWidth:0}},it.caption||'',L.length>1&&ce('div',{style:{fontSize:11,opacity:.7}},(i+1)+' / '+L.length)),
      L.length>1&&ce('button',{type:'button','aria-label':'Next picture',onClick:function(){go(1);},style:b},'›')));
  return window.ReactDOM&&ReactDOM.createPortal?ReactDOM.createPortal(box,document.body):box;
}
/* side panel: sticker photo(s) + pictures of a saved lot (nothing when there are none) */
function PtPhotos(props){
  var b=props.batch;var s=React.useState([]);var pics=s[0];var setPics=s[1];var o=React.useState(null);var open=o[0];var setOpen=o[1];
  React.useEffect(function(){var alive=true;ptFetchPics(b.id).then(function(L){if(!alive||!L||!L.length)return;ptSignPics(L.map(function(p){return p.path;})).then(function(m){if(alive)setPics(L.filter(function(p){return m[p.path];}).map(function(p){return {url:m[p.path],caption:p.caption||''};}));});});return function(){alive=false;};},[b.id,b.savedAt]);
  var st=[[b.stickerImg,'Label sticker']].concat((b.extraLabels||[]).map(function(x){return [x&&x.img,'Extra label'];})).filter(function(x){return /^http/.test(x[0]||'');});
  var links=st.filter(function(x){return /google\.com/.test(x[0]);}),all=st.filter(function(x){return !/google\.com/.test(x[0]);}).map(function(x){return {url:x[0],caption:x[1]};}).concat(pics);
  if(!all.length&&!links.length)return null;
  return ce('div',{className:'pt-photos',style:{margin:'0 0 10px'}},
    ce('div',{style:{fontSize:10,fontWeight:600,color:'var(--text3)',textTransform:'uppercase',letterSpacing:'.06em',marginBottom:5}},'Pictures — صور'),
    ce('div',{style:{display:'flex',flexWrap:'wrap',gap:6}},all.map(function(p,i){return ce('button',{key:i,type:'button',title:p.caption||'Click to view','aria-label':'View '+(p.caption||('picture '+(i+1))),onClick:function(){setOpen(i);},style:{border:'1px solid var(--border)',borderRadius:6,padding:0,overflow:'hidden',cursor:'zoom-in',background:'var(--bg2)',width:72,height:72}},ce(PtImg,{'data-small':1,src:p.url,alt:p.caption||'',style:{width:'100%',height:'100%',objectFit:'cover',display:'block'}}));}),
      links.map(function(x,i){return ce('a',{key:'l'+i,href:x[0],target:'_blank',rel:'noopener noreferrer',style:{fontSize:12,color:'var(--accent)',alignSelf:'center'}},x[1]+' link ↗');})),
    open!==null&&ce(PtLightbox,{items:all,index:open,onClose:function(){setOpen(null);}}));
}
/* reason popup (modal on desktop, bottom sheet on phones via the existing .modal-overlay rules) */
/* data logger IDs: one box to start with, '+ Add data logger' for more; the same ID twice is flagged */
var PT_LOG_MAX=10;
function ptLogKey(v){return String(v||'').replace(/\s+/g,'').toUpperCase();}
/* what is saved and shown: trimmed, no blanks, no repeats */
function ptLogIds(L){var k={};return (Array.isArray(L)?L:[]).map(function(v){return String(v||'').trim().replace(/\s+/g,' ');}).filter(function(v){var q=ptLogKey(v);if(!q||k[q])return false;k[q]=1;return true;});}
function PtLoggers(p){
  var L=p.value&&p.value.length?p.value:[''],nk=ptLogKey;
  var dup=L.map(function(v,i){return !!nk(v)&&L.some(function(x,j){return j<i&&nk(x)===nk(v);});});
  var set=function(i,v){p.onChange(L.map(function(x,j){return j===i?v:x;}));};
  var ref=React.useRef(null),n=React.useRef(L.length);
  React.useEffect(function(){if(L.length>n.current&&ref.current){var q=ref.current.querySelectorAll('input');if(q.length)q[q.length-1].focus();}n.current=L.length;},[L.length]);
  return ce('div',{ref:ref,className:'grid4',style:{marginBottom:6}},
    L.map(function(v,i){return ce('div',{key:i,className:'form-field'},
      ce('label',{className:'form-label'},'Data logger ID'+(L.length>1?' '+(i+1):'')+' ',ce('span',{style:{fontWeight:400,textTransform:'none',letterSpacing:0}},'رقم الداتا لوجر'),i===0&&ce('span',{style:{fontWeight:400,color:'var(--text3)',textTransform:'none',letterSpacing:0}},' — optional')),
      ce('div',{style:{display:'flex',gap:6}},
        ce('input',{className:'form-input','aria-label':'Data logger ID '+(i+1),value:v,disabled:p.disabled,maxLength:40,autoCapitalize:'characters',autoCorrect:'off',spellCheck:false,placeholder:'e.g. SN 2406118',onChange:function(e){set(i,e.target.value);},style:Object.assign({fontFamily:'var(--font-mono)',flex:1,minWidth:0},dup[i]?{borderColor:'var(--red-border)',background:'var(--red-bg)'}:{})}),
        (L.length>1)&&ce('button',{type:'button',disabled:p.disabled,'aria-label':'Remove data logger '+(i+1),title:'Remove',onClick:function(){p.onChange(L.filter(function(x,j){return j!==i;}));},style:{border:'1px solid var(--border2)',background:'#fff',color:'var(--text3)',borderRadius:6,minWidth:38,fontSize:14,cursor:'pointer'}},'✕')),
      dup[i]&&ce('div',{style:{fontSize:11,color:'var(--red)',marginTop:3}},'This ID is already entered'));}),
    L.length<PT_LOG_MAX&&ce('div',{className:'form-field'},ce('label',{className:'form-label pt-lgap','aria-hidden':true,style:{visibility:'hidden'}},'+'),
      ce('button',{type:'button',disabled:p.disabled,className:'pt-addtile',style:{width:'100%'},onClick:function(){p.onChange(L.concat(['']));}},'+ Add data logger')));
}
function PtRemoveAsk(props){
  var a=props.ask;var s1=React.useState('');var reason=s1[0];var setReason=s1[1];var s2=React.useState('');var note=s2[0];var setNote=s2[1];
  var ok=!!reason&&(reason!=='other'||note.trim());
  var snap=ptRmSnapText(a.snapshot);
  return ce('div',{role:'dialog','aria-modal':'true','aria-label':'Remove bag '+a.label,style:{position:'fixed',inset:0,background:'rgba(0,0,0,.35)',zIndex:80,display:'flex',alignItems:'center',justifyContent:'center',padding:16},onClick:function(e){if(e.target===e.currentTarget)props.onCancel();}},
    ce('div',{style:{background:'#fff',borderRadius:12,border:'1px solid var(--border)',width:'100%',maxWidth:440,padding:'18px 18px 16px',maxHeight:'90vh',overflowY:'auto'}},
      ce('div',{style:{fontFamily:'var(--font-display)',fontSize:20,marginBottom:2}},'Remove bag '+a.label+'?'),
      ce('div',{style:{fontSize:12,color:'var(--text3)'}},'It was saved with this inspection. The removal is logged with your name.'),
      snap&&ce('div',{style:{background:'var(--bg2)',borderRadius:6,padding:'8px 10px',margin:'10px 0 12px',fontSize:12,color:'var(--text2)',lineHeight:1.5}},ce('b',{style:{fontFamily:'var(--font-mono)'}},a.label),' · '+snap),
      ce('label',{className:'form-label'},'Why? ',ce('span',{style:{color:'var(--red)'}},'*')),
      ce('div',{style:{display:'flex',flexWrap:'wrap',gap:6,margin:'4px 0 12px'}},PT_RM_REASONS.map(function(r){var on=reason===r[0];
        return ce('button',{key:r[0],type:'button','aria-pressed':on,onClick:function(){setReason(r[0]);},style:{border:'1px solid '+(on?'var(--accent)':'var(--border2)'),background:on?'var(--accent)':'#fff',color:on?'#fff':'var(--text2)',borderRadius:20,padding:'6px 12px',fontSize:12,cursor:'pointer',minHeight:32}},r[1]);})),
      ce('label',{className:'form-label'},'Note ',ce('span',{style:{fontWeight:400,textTransform:'none',letterSpacing:0}},reason==='other'?'(required for “Other”)':'(optional)')),
      ce('textarea',{className:'form-input',rows:2,value:note,maxLength:300,onChange:function(e){setNote(e.target.value);},placeholder:'e.g. B3 was B2 entered twice',style:{width:'100%',resize:'vertical'}}),
      ce('div',{style:{display:'flex',justifyContent:'flex-end',gap:8,marginTop:14}},
        ce('button',{type:'button',className:'btn btn-secondary',onClick:props.onCancel},'Keep bag'),
        ce('button',{type:'button',className:'btn',disabled:!ok,onClick:function(){if(ok)props.onConfirm(reason,note.trim());},style:{background:'var(--red)',borderColor:'var(--red)',color:'#fff',opacity:ok?1:.45,cursor:ok?'pointer':'not-allowed'}},'Remove '+a.label)),
      ce('div',{style:{fontSize:11,color:'var(--text3)',marginTop:6}},'Nothing is deleted until you press Save. Leaving without saving keeps the bag.')));
}

/* ── RECYCLED BAGS + SECOND INSPECTION (2026-12-16) ──────────────────────────────────────────
   Recycled bag: sample_rows keeps the NEW sample (so every average uses it) and the original goes to
   pt_bag_recycles, append-only, written by the save/edit RPC. A bag is followed by extra_fields.bag_key
   (bags renumber on edit, so neither the number nor the row id follows it).
   Second inspection: inspections.reinspection_of = the earlier inspection's id; the last one in the
   chain counts. ptLk holds both for the listing; 'off' until the database part is there. */
var PT_RC_REASONS=[['too_many_defects','Too many defects','عيوب كتيرة'],['too_much_sand','Too much sand','رمل كتير'],['wrong_size','Wrong size','حجم غير مطابق'],['processing_issue','Processing issue','عيوب تشغيل'],['other','Other','أخرى']];
var PT_RE_REASONS=[['not_loaded','Not loaded for some days','لم يتم التحميل لعدة أيام'],['client_asked','Client asked','طلب العميل'],['storage','Storage problem','مشكلة تخزين'],['other','Other','أخرى']];
/* 'sorted again' comes only from the rejected-lot question */
var PT_RE_ALL=PT_RE_REASONS.concat([['sorted_again','Sorted again after the rejection','تم الفرز مرة أخرى بعد الرفض']]);
function ptReason(L,k){var o=L.filter(function(x){return x[0]===k;})[0];return o?o[1]:(k||'');}
function ptReasonAr(L,k){var o=L.filter(function(x){return x[0]===k;})[0];return o&&o[2]||'';}
/* Arabic of the side-view summaries (screen only: the PDF font has no Arabic) */
var PT_AR={Date:'التاريخ',Inspector:'المفتش',Bags:'عدد الشكاير','Total defect':'إجمالي العيوب',Total:'الإجمالي',Grade:'الدرجة',Status:'الحالة',Sample:'وزن العينة',Bag:'وزن معياري',Sand:'رمل او شوائب',Result:'النتيجة',
  Accepted:'مقبول','Special Accept':'قبول خاص',Rejected:'مرفوض',Pending:'قيد الانتظار',Escalated:'تم التصعيد',PASS:'مقبول',FAIL:'مرفوض',Original:'الأصلية',New:'الجديدة',Defect:'العيب'};
function ptAr(t){return t?ce('span',{lang:'ar',dir:'rtl',style:{color:'var(--text3)',fontWeight:400,fontSize:'.92em',marginInlineStart:5,display:'inline-block'}},t):null;}
function ptBi(en,ar){return ce(React.Fragment,null,en,' ',ptAr(ar||PT_AR[en]));}
function ptSecBi(q){return ptBi(q.section,q.sectionAr);}
function ptUuid(){if(window.crypto&&crypto.randomUUID)return crypto.randomUUID();var b=crypto.getRandomValues(new Uint8Array(16));b[6]=b[6]&15|64;b[8]=b[8]&63|128;
  var h=[].map.call(b,function(x){return (x+256).toString(16).slice(1);}).join('');return h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20);}
var ptLk={state:'wait',of:{},next:{},why:{},rc:{},still:{}},ptLkSubs=[],ptLkBusy=null,ptLkTries=0;
function ptLkAll(q){var out=[];function pg(i){return q().range(i,i+999).then(function(r){if(r.error)throw r.error;out=out.concat(r.data||[]);return (r.data||[]).length===1000?pg(i+1000):out;});}return pg(0);}
function ptLkLoad(){
  if(ptLkBusy){ptLkBusy.again=true;return ptLkBusy.p;}
  var me=ptLkBusy={};
  me.p=Promise.all([ptLkAll(function(){return supabase.from('inspections').select('id,reinspection_of,reinspection_reason,reinspection_note').eq('product_id','potatoes').not('reinspection_of','is',null).order('id');}),
    ptLkAll(function(){return supabase.from('pt_bag_recycles').select('id,inspection_id,bag_key').order('id');}),
    /* lots still being sampled: how many bags fail so far, and when the last one was added (extra line only, never blocks the links) */
    ptLkAll(function(){return supabase.from('sample_rows').select('id,inspection_id,sample_result,created_at,inspections!inner(product_id,status)').eq('inspections.product_id','potatoes').eq('inspections.status','Pending').order('id');}).catch(function(e){console.warn('[DalOS] Still-sampling details did not load:',e&&e.message);return [];})]).then(function(r){
      var n={state:'ok',of:{},next:{},why:{},rc:{},still:{}},seen={};
      r[2].forEach(function(x){var q=n.still[x.inspection_id]=n.still[x.inspection_id]||{n:0,fail:0,last:''};q.n++;if(x.sample_result===false)q.fail++;if(x.created_at>q.last)q.last=x.created_at;});
      r[0].forEach(function(x){n.of[x.id]=x.reinspection_of;n.next[x.reinspection_of]=x.id;n.why[x.id]={reason:x.reinspection_reason,note:x.reinspection_note};});
      r[1].forEach(function(x){var k=x.inspection_id+'|'+x.bag_key;if(!seen[k]){seen[k]=1;n.rc[x.inspection_id]=(n.rc[x.inspection_id]||0)+1;}});
      ptLk=n;ptLkTries=0;
    },function(e){
      if(/^(42703|42P01|PGRST20[45])$/.test((e&&e.code)||'')){ptLk.state='off';return;} /* database part not applied yet */
      console.warn('[DalOS] Potato links did not load:',e&&e.message);
      if(ptLkTries++<5)setTimeout(ptLkLoad,6000);
    }).then(function(){ptLkBusy=null;ptLkSubs.slice().forEach(function(f){f();});if(me.again)return ptLkLoad();});
  return me.p;
}
function ptLkWatch(f){ptLkSubs.push(f);return function(){ptLkSubs=ptLkSubs.filter(function(x){return x!==f;});};}
function ptUseLk(){var s=React.useState(0);React.useEffect(function(){return ptLkWatch(function(){s[1](function(n){return n+1;});});},[]);return ptLk;}
/* every inspection of the same goods, oldest first */
function ptChain(id){var L=[id],g=0,x=id;while(ptLk.of[x]&&g++<50){x=ptLk.of[x];L.unshift(x);}x=id;while(ptLk.next[x]&&g++<50){x=ptLk.next[x];L.push(x);}return L;}
/* whole days since a time, by calendar date on this device */
function ptStillDays(t){var a=new Date(t),b=new Date();if(isNaN(a))return 0;a.setHours(0,0,0,0);b.setHours(0,0,0,0);return Math.round((b-a)/86400000);}
function ptOrd(n){return n===1?'1st':n===2?'2nd':n===3?'3rd':n+'th';}
function ptDays(a,b){var d=Math.round((new Date(b)-new Date(a))/86400000);return isNaN(d)?'':d<=0?'same day':d+' day'+(d===1?'':'s');}
function ptCanRepeat(b){return (b.status==='Accepted'||b.status==='Special Accept')&&!ptLk.next[b.id];}
function ptReInfo(b){return {id:b.id,date:b.date,total:b.totalDefect,status:b.status,lot:b.lot||''};}
/* a saved original in the shape of a form row */
function ptFetchRecycles(id){return supabase.from('pt_bag_recycles').select('id,bag_key,bag_label,reason,note,snapshot,recycled_at,recycled_by_name').eq('inspection_id',id).order('recycled_at').then(function(r){
  if(r.error)return null;return (r.data||[]).map(function(x){return {id:x.id,key:x.bag_key,label:x.bag_label,reason:x.reason,note:x.note,row:Object.assign({defects:{},extraFields:{}},x.snapshot),at:x.recycled_at,by:x.recycled_by_name,saved:true};});},function(){return null;});}
function ptSecSum(defs,sections,name){return (sections||[]).reduce(function(t,s){return name&&s.section!==name?t:t+s.items.reduce(function(u,d){return u+(parseFloat((defs||{})[d.key])||0);},0);},0);}
function ptRcWho(o){return ptReason(PT_RC_REASONS,o.reason)+(o.note?' — “'+o.note+'”':'')+(o.by?' · '+o.by:'')+(o.at?' · '+ptRmWhen(o.at):'');}
/* every defect found, original next to new */
function PtDefCompare(p){
  var kg=function(r,k){return parseFloat((((r&&r.extraFields)||{}).defect_kg||{})[k])||0;},pc=function(r,k){return parseFloat(((r&&r.defects)||{})[k])||0;};
  var n=0,out=[];var f=function(r,k){var v=pc(r,k),w=kg(r,k);return v||w?ce('span',{style:{fontFamily:'var(--font-mono)'}},w?w+' kg ':'',ce('b',null,v.toFixed(2)+'%')):ce('span',{style:{color:'var(--text3)'}},'—');};
  (p.sections||[]).forEach(function(s){s.items.forEach(function(d){n++;if(!pc(p.a,d.key)&&!(p.b&&pc(p.b,d.key)))return;
    out.push(ce(React.Fragment,{key:d.key},ce('span',null,d.en,d.ar&&ce('span',{style:{color:'var(--text3)',marginLeft:5}},d.ar)),f(p.a,d.key),p.b&&f(p.b,d.key)));});});
  var h=function(t,c){return ce('b',{style:{fontSize:10,color:c||'var(--text3)'}},t);};
  return ce('div',{style:{marginTop:6,padding:'8px 10px',background:'#fff',border:'1px solid var(--border)',borderRadius:8,width:'100%',maxWidth:560,boxSizing:'border-box'}},
    out.length?ce('div',{style:{display:'grid',gridTemplateColumns:'minmax(0,1.3fr) 1fr'+(p.b?' 1fr':''),gap:'5px 10px',fontSize:11.5}},h(ptBi('DEFECT',PT_AR.Defect)),h(ptBi('ORIGINAL',PT_AR.Original)),p.b&&h(ptBi('NEW',PT_AR.New),'var(--green)'),out):ce('div',{style:{fontSize:12}},ptBi('No defects found.','لا توجد عيوب')),
    ce('div',{style:{fontSize:10.5,color:'var(--text3)',marginTop:7}},ptBi('All '+n+' defects are saved; only the ones found are listed.','كل العيوب محفوظة، ويظهر هنا الموجود فقط')));
}
/* reason dialog, used for recycling, starting a 2nd inspection and linking one */
function PtAsk(p){
  var s1=React.useState('');var rs=s1[0];var s2=React.useState('');var nt=s2[0];var s3=React.useState('');var st=s3[0];var setSt=s3[1];var s4=React.useState(p.picked||'') /* a link is permanent: nothing is chosen for the user unless the LOT matches */;
  var alive=React.useRef(true);React.useEffect(function(){alive.current=true;return function(){alive.current=false;};},[]);
  var busy=st==='busy',ok=!!rs&&(rs!=='other'||nt.trim())&&(!p.pick||s4[0])&&!busy;
  React.useEffect(function(){function k(e){if(e.key==='Escape'){e.stopPropagation();e.preventDefault();if(!busy)p.onCancel();}}window.addEventListener('keydown',k,true);return function(){window.removeEventListener('keydown',k,true);};});
  function go(){if(!ok)return;var r=p.onConfirm(rs,nt.trim(),s4[0]);if(r&&r.then){setSt('busy');r.then(function(){if(alive.current)setSt('');},function(e){if(alive.current)setSt((e&&e.message)||'No connection. Try again.');});}}
  var box=ce('div',{role:'dialog','aria-modal':'true','aria-label':p.title,onClick:function(e){e.stopPropagation();if(e.target===e.currentTarget&&!busy)p.onCancel();},style:{position:'fixed',inset:0,zIndex:300,background:'rgba(20,28,22,.45)',display:'flex',alignItems:'center',justifyContent:'center',padding:16}},
    ce('div',{style:{background:'#fff',borderRadius:14,padding:20,width:460,maxWidth:'100%',maxHeight:'90vh',overflowY:'auto',boxSizing:'border-box',boxShadow:'0 18px 60px rgba(0,0,0,.3)'}},
      ce('div',{style:{fontFamily:'var(--font-display)',fontSize:20,marginBottom:6}},p.title),ce('div',{style:{fontSize:13,color:'var(--text2)',lineHeight:1.5,marginBottom:14}},p.text),
      p.pick&&ce('div',{style:{marginBottom:12}},ce('label',{className:'form-label'},'Earlier inspection ',ce('span',{style:{color:'var(--red)'}},'*')),ce('select',{className:'form-select','aria-label':'Earlier inspection',value:s4[0],onChange:function(e){s4[1](e.target.value);},style:{width:'100%'}},
        ce('option',{value:''},'— Choose —'),p.pick.map(function(b){return ce('option',{key:b.id,value:b.id},[b.id,b.lot?'LOT '+b.lot:'No LOT',b.date,b.variety,b.container].filter(Boolean).join(' · '));}))),
      ce('label',{className:'form-label'},'Reason ',ce('span',{style:{color:'var(--red)'}},'*')),
      ce('div',{style:{display:'flex',flexWrap:'wrap',gap:6,margin:'4px 0 12px'}},p.reasons.map(function(r){var on=rs===r[0];return ce('button',{key:r[0],type:'button','aria-pressed':on,onClick:function(){s1[1](r[0]);},style:{border:'1px solid '+(on?'var(--accent)':'var(--border2)'),background:on?'var(--accent)':'#fff',color:on?'#fff':'var(--text2)',borderRadius:20,padding:'6px 12px',fontSize:12,cursor:'pointer',minHeight:36}},r[1],r[2]&&ce('span',{lang:'ar',dir:'rtl',style:{marginLeft:6,opacity:.75}},r[2]));})),
      ce('label',{className:'form-label'},'Note ',ce('span',{style:{fontWeight:400,textTransform:'none',letterSpacing:0}},rs==='other'?'(required for “Other”)':'(optional)')),
      ce('textarea',{className:'form-input','aria-label':'Note',rows:2,maxLength:300,value:nt,onChange:function(e){s2[1](e.target.value);},style:{width:'100%',resize:'vertical'}}),
      st&&!busy&&ce('div',{role:'alert',style:{fontSize:12,color:'var(--red)',marginTop:8}},st),
      ce('div',{style:{display:'flex',justifyContent:'flex-end',gap:8,marginTop:14}},ce('button',{type:'button',className:'btn btn-secondary',disabled:busy,onClick:p.onCancel},'Cancel'),
        ce('button',{type:'button',className:'btn btn-primary',disabled:!ok,style:{opacity:ok?1:.5},onClick:go},busy?'Please wait…':p.ok))));
  return window.ReactDOM&&ReactDOM.createPortal?ReactDOM.createPortal(box,document.body):box;
}
/* what a 2nd inspection starts from: the 1st one's header and the same number of empty bags */
function ptReStart(b,reason,note,names){
  return Promise.all([supabase.from('inspections').select('transport_mode,vessel,truck_no,packing_location,harvest_type,extra_varieties').eq('id',b.id).single(),
    supabase.from('sample_rows').select('sample_number,sample_variety_id,extra_fields').eq('inspection_id',b.id).order('sample_number')]).then(function(r){
      if(r[0].error||r[1].error)throw new Error('Could not read '+b.id+'. Check the connection and try again.');
      var h=r[0].data||{},ref=ptParseRef(b.container),ves=h.transport_mode?h.transport_mode==='vessel':ref.mode==='vessel',now=new Date(),t=String(now.getHours()).padStart(2,'0')+':'+String(now.getMinutes()).padStart(2,'0');
      var keep=['package_type','size_grade','sampleFarm','samplePlot','sampleTrace','sampleFarm2','samplePlot2','sampleTrace2'];
      var rows=(r[1].data||[]).map(function(s,i){var ef={sewing:'Ok'};keep.forEach(function(k){var v=(s.extra_fields||{})[k];if(v)ef[k]=v;});
        return {id:Date.now()+i+Math.random(),palletNo:1,time:t,opDate:now.toISOString().slice(0,10),sampleSize:'',size:'',cartonWt:'',brix:'',brixV2:'',defects:{},pass:null,notes:'',extraFields:ef,sampleVariety:(names||{})[s.sample_variety_id]||b.variety||''};});
      var o={__fresh:true,reOf:ptReInfo(b),reReason:reason,reNote:note,reBags:rows.length,transportMode:ves?'vessel':'container',vessel:ves?(h.vessel||ref.vessel):'',truckNo:h.truck_no||ref.truck||'',container:ves?'':(b.container||''),
        packLoc:h.packing_location||'',harvestType:h.harvest_type||'',extraVarieties:Array.isArray(h.extra_varieties)?h.extra_varieties:[]};
      ['lot','variety','variety2','varietyType','category','category2','client','country','farm','farm2','farm3','farm4','plot','plot2','plot3','plot4','additionalFarms','labelling','packing','traceCodes'].forEach(function(k){if(b[k])o[k]=b[k];});
      if(rows.length)o.pallets=[{palletId:Date.now()+Math.random(),palletNo:1,palletLabel:'',palletContainer:'',palletTraceCodes:[],actualTraceCode:'',showActualTrace:false,rows:rows}];
      return o;});
}
function ptLinkErr(m){m=m||'';return /inspections_reinspection_once/.test(m)?'That inspection already has a newer one linked to it.':/REINSPECTION: /.test(m)?m.replace(/^.*REINSPECTION: /,'')+'.':m;}
function ptSaveLink(id,of,reason,note){
  return supabase.from('inspections').update({reinspection_of:of,reinspection_reason:of?reason:null,reinspection_note:of?(note||null):null,updated_at:new Date().toISOString()}).eq('id',id).select('id').then(function(r){
    if(r.error)throw new Error(ptLinkErr(r.error.message));if(!r.data||!r.data.length)throw new Error('You may not have access to change this inspection.');return ptLkLoad();});
}
/* side view: recycled bags of one lot, original next to new */
function PtRecycleSide(p){
  var b=p.batch,S=p.sections||[];var s=React.useState(null);var v=s[0];var setV=s[1];var s2=React.useState({});var op=s2[0];var n=ptLk.rc[b.id]||0;var s3=React.useState(0);
  React.useEffect(function(){if(!n)return;var alive=true;setV(null);
    Promise.all([ptFetchRecycles(b.id),supabase.from('sample_rows').select('id,sample_number,carton_weight,sample_result,extra_fields,sample_defect_readings(value,defects(key))').eq('inspection_id',b.id).order('sample_number')]).then(function(r){if(!alive)return;
      if(!r[0]||r[1].error){setV({err:true});return;}
      setV({old:r[0],now:(r[1].data||[]).map(function(x){var d={};(x.sample_defect_readings||[]).forEach(function(q){if(q.defects)d[q.defects.key]=q.value;});return {label:'B'+x.sample_number,key:(x.extra_fields||{}).bag_key,cartonWt:x.carton_weight,pass:x.sample_result,extraFields:x.extra_fields||{},defects:d};})});
    },function(){if(alive)setV({err:true});});
    return function(){alive=false;};},[b.id,b.savedAt,n,s3[0]]);
  if(!n)return null;
  var wrap=function(h,c){return ce('div',{style:{border:'1px solid var(--green-border)',borderRadius:8,overflow:'hidden',marginBottom:10}},ce('div',{style:{padding:'7px 10px',background:'var(--green-bg)',fontSize:11.5}},h),c);};
  if(!v)return wrap('♻ Loading the recycled bags…',null);
  if(v.err)return wrap(ce('span',null,'♻ The recycled bags did not load. ',ce('button',{type:'button',className:'btn btn-secondary btn-sm',onClick:function(){s3[1](s3[0]+1);}},'Try again')),null);
  var first={};v.old.forEach(function(o){if(!first[o.key])first[o.key]=o;});
  var avg=function(old){var R=0,K=0,T=0,m=false,c=v.now.length||1;v.now.forEach(function(x){var d=(old&&x.key&&first[x.key]?first[x.key].row:x).defects;R+=ptSecSum(d,S,'Rots');K+=ptSecSum(d,S,'Skin');T+=ptSecSum(d,S);if(parseFloat((d||{}).pt_tuber_moth)>0)m=true;});return (T/c).toFixed(2)+'% '+(m?'C':ptGrade(R/c,K/c));};
  var kg=function(x){return x===undefined||x===null||x===''?'—':x+' kg';},pf=function(x){return x===true?ptBi('PASS'):x===false?ptBi('FAIL'):'—';};
  return wrap(ce('span',null,ce('b',{style:{color:'var(--green)'}},'♻ '+n+' bag'+(n>1?'s':'')+' recycled'),' ',ptAr('شكاير تم تدويرها'),' · Lot ',ce('b',null,avg(true)),' → ',ce('b',{style:{color:'var(--green)'}},avg(false))),
    v.old.map(function(o){var c=v.now.filter(function(x){return x.key===o.key;})[0];return {o:o,nm:c?c.label:o.label,live:!!c};}).sort(function(x,y){return (y.live-x.live)||((parseInt(x.nm.slice(1),10)||0)-(parseInt(y.nm.slice(1),10)||0))||(x.o.key<y.o.key?-1:x.o.key>y.o.key?1:0)||v.old.indexOf(x.o)-v.old.indexOf(y.o);}).map(function(q0,i){var o=q0.o,nth=v.old.filter(function(x){return x.key===o.key;}).indexOf(o)+1,later=v.old.filter(function(x,j){return j>v.old.indexOf(o)&&x.key===o.key;})[0],cur=later?null:v.now.filter(function(x){return x.key===o.key;})[0],a=o.row,w=later?later.row:cur,ea=a.extraFields||{},ew=(w&&w.extraFields)||{};
      var line=function(l,x,y,bi){return ce(React.Fragment,{key:l},ce('span',{style:{color:'var(--text2)'}},bi||ptBi(l)),ce('span',{style:{color:'var(--text3)'}},x),ce('b',{style:{fontWeight:600}},w?y:'—'));};
      return ce('div',{key:o.id,style:{padding:'9px 10px',borderTop:i?'1px solid var(--border)':0}},
        ce('div',{style:{display:'grid',gridTemplateColumns:'minmax(0,1.3fr) minmax(0,1fr) minmax(0,1fr)',gap:'5px 12px',fontSize:12}},ce('b',null,q0.nm,q0.nm!==o.label&&ce('span',{style:{fontWeight:400,fontSize:11,color:'var(--text3)'}},' was '+o.label)),ce('b',{style:{fontSize:11,color:'var(--text3)'}},nth>1?ptBi('Sample '+nth+' \ud83d\udd12','العينة '+nth):ptBi('Original \ud83d\udd12',PT_AR.Original)),ce('b',{style:{fontSize:11,color:'var(--green)'}},later?ptBi('Recycled again','تم تدويرها تاني'):w?ptBi('New · counts','الجديدة · المعتمدة'):ptBi('Bag removed later','تم حذف الشيكارة')),
          line('Sample',kg(ea.sample_kg),kg(ew.sample_kg)),line('Bag',kg(a.cartonWt),kg(w&&w.cartonWt)),line('Sand',kg(ea.sand_kg),kg(ew.sand_kg)),
          S.map(function(q){return line(q.section,ptSecSum(a.defects,S,q.section).toFixed(2)+'%',w?ptSecSum(w.defects,S,q.section).toFixed(2)+'%':'',ptSecBi(q));}),
          line('Total',ptSecSum(a.defects,S).toFixed(2)+'%',w?ptSecSum(w.defects,S).toFixed(2)+'%':''),line('Result',pf(a.pass),pf(w&&w.pass))),
        ce('div',{style:{fontSize:11,color:'var(--text3)',marginTop:7}},ptRcWho(o),' ',ptAr(ptReasonAr(PT_RC_REASONS,o.reason))),
        ce('button',{type:'button',className:'btn btn-secondary btn-sm pt-tap',style:{marginTop:7},'aria-expanded':!!op[o.id],onClick:function(){var x={};x[o.id]=!op[o.id];s2[1](Object.assign({},op,x));}},op[o.id]?ptBi('Hide defects','إخفاء العيوب'):ptBi('Show defects','عرض العيوب')),
        op[o.id]&&ce(PtDefCompare,{a:a,b:w||null,sections:S}));}));
}
/* side view: start / link a 2nd inspection, or compare the ones that exist */
function PtRepeat(p){
  var b=p.batch,c=p.ctx||{},S=c.sections||[];ptUseLk();
  var s=React.useState('');var ask=s[0];var setAsk=s[1];var s2=React.useState({});var st=s2[0];var setSt=s2[1];var s3=React.useState(false);
  var ids=ptChain(b.id),key=ids.join(','),all=c.batches||[],L=ids.map(function(id){return all.filter(function(x){return x.id===id;})[0]||{id:id,none:true};});
  React.useEffect(function(){if(ids.length<2)return;var alive=true;setSt({});
    supabase.from('sample_rows').select('inspection_id,id,sample_defect_readings(value,defects(key))').in('inspection_id',ids).limit(1000).then(function(r){if(!alive)return;if(r.error){setSt({err:true});return;}
      var o={};ids.forEach(function(i){o[i]={n:0,d:{}};});(r.data||[]).forEach(function(x){var q=o[x.inspection_id];q.n++;(x.sample_defect_readings||[]).forEach(function(v){if(v.defects)q.d[v.defects.key]=(q.d[v.defects.key]||0)+(parseFloat(v.value)||0);});});
      ids.forEach(function(i){Object.keys(o[i].d).forEach(function(k){o[i].d[k]/=o[i].n||1;});});
      var us=L.map(function(x){return x.createdBy;}).filter(Boolean);
      supabase.from('users').select('id,full_name').in('id',us).then(function(u){if(!alive)return;var m={};((u&&u.data)||[]).forEach(function(x){m[x.id]=x.full_name;});o.who=m;setSt(o);},function(){if(alive)setSt(o);});
    },function(){if(alive)setSt({err:true});});
    return function(){alive=false;};},[key,b.savedAt]);
  if(ptLk.state!=='ok')return null;
  var can=c.canCreate,cand=!ptLk.of[b.id]&&can?all.filter(function(x){return x.id!==b.id&&ids.indexOf(x.id)<0&&ptCanRepeat(x)&&x.date<=b.date&&x.packhouse===b.packhouse;}).sort(function(x,y){var l=function(q){return b.lot&&q.lot===b.lot?1:0;};return l(y)-l(x)||(y.date>x.date?1:-1);}):[];
  var start=can&&ptCanRepeat(b)&&ce('button',{key:'go',type:'button',className:'btn btn-secondary',style:{width:'100%',justifyContent:'center',minHeight:40},onClick:function(){setAsk('start');}},'↻ Inspect this lot again — فحص تاني');
  var link=cand.length>0&&ce('button',{key:'ln',type:'button',style:{border:0,background:'none',color:'var(--text3)',textDecoration:'underline',fontSize:12,cursor:'pointer',padding:'6px 0',minHeight:32},onClick:function(){setAsk('link');}},'This is a repeat: link it to an earlier inspection');
  var dlg=ask==='start'?ce(PtAsk,{title:'Inspect '+(b.lot?'LOT '+b.lot:b.id)+' again?',text:'Starts a new full inspection with the same header. '+b.id+' stays exactly as it is, and is marked “replaced” once the new one is saved.',reasons:PT_RE_REASONS,ok:'Start '+ptOrd(ids.length+1)+' inspection',onCancel:function(){setAsk('');},
      onConfirm:function(r,n){return ptReStart(b,r,n,c.names).then(function(o){setAsk('');c.start(o);});}})
    :ask==='link'?ce(PtAsk,{title:'Link '+b.id+' to an earlier inspection',text:b.id+' will count for these goods, and the earlier one is marked “replaced”. This cannot be undone here, so check the inspection first.',pick:cand,picked:b.lot&&cand[0]&&cand[0].lot===b.lot?cand[0].id:'',reasons:PT_RE_REASONS,ok:'Link',onCancel:function(){setAsk('');},
      onConfirm:function(r,n,of){return ptSaveLink(b.id,of,r,n).then(function(){setAsk('');});}}):null;
  if(ids.length<2)return start||link?ce('div',{style:{marginBottom:10}},start,link,dlg):null;
  var last=ids.length-1,tot=function(x,nm){return st[x.id]?ptSecSum(st[x.id].d,S,nm).toFixed(2)+'%':st.err?'—':'…';};
  var rows=[['Date',function(x){return x.date;}],['Inspector',function(x){return (st.who||{})[x.createdBy]||'—';}],['Bags',function(x){return st[x.id]?st[x.id].n:x.sampleCount;}]].concat(S.map(function(q){return [q.section,function(x){return tot(x,q.section);},ptSecBi(q)];})).concat([['Total defect',function(x){return tot(x);}],
    ['Grade',function(x){var q=st[x.id];return !q?(st.err?'—':'…'):q.d.pt_tuber_moth>0?'C':ptGrade(ptSecSum(q.d,S,'Rots'),ptSecSum(q.d,S,'Skin'));}],['Status',function(x){return x.status?ptBi(x.status):'—';}]]);
  var why=ptLk.why[b.id]||ptLk.why[ids[last]]||{};
  var cell=function(i){return {fontWeight:i===last?600:400,color:i===last?'var(--text)':'var(--text3)',minWidth:0,overflowWrap:'anywhere'};};
  return ce('div',{style:{marginBottom:10}},
    ce('div',{style:{border:'1px solid var(--border)',borderRadius:8,overflow:'hidden',marginBottom:start?8:0}},
      ce('div',{style:{padding:'7px 10px',background:'var(--bg2)',fontSize:11,fontWeight:600}},'Inspected '+(ids.length===2?'twice':ids.length+' times')+(L[0].date&&L[last].date?' · '+(ptDays(L[0].date,L[last].date)==='same day'?'same day':ptDays(L[0].date,L[last].date)+' apart'):''),' ',ptAr('تم الفحص '+(ids.length===2?'مرتين':ids.length+' مرات'))),
      ce('div',{style:{display:'grid',gridTemplateColumns:'minmax(0,1.5fr) repeat('+ids.length+',minmax(0,1fr))',fontSize:12,gap:'6px 12px',padding:'9px 10px'}},
        ce('span',null,''),L.map(function(x,i){return ce('b',{key:x.id,style:{fontSize:11,color:i===last?'var(--green)':'var(--text3)'}},ptBi(ptOrd(i+1)+(i===last?' · counts':' · kept'),i===last?'المعتمد':'محفوظ'));}),
        rows.map(function(r){return ce(React.Fragment,{key:r[0]},ce('span',{style:{color:'var(--text2)'}},r[2]||ptBi(r[0])),L.map(function(x,i){return ce('span',{key:x.id,style:cell(i)},x.none&&(r[0]==='Date'||r[0]==='Inspector')?'—':r[1](x));}));}),
        ce('span',null,''),L.map(function(x){return ce('span',{key:x.id},x.id===b.id?ce('span',{style:{fontSize:11,color:'var(--text3)'}},ptBi('Open now','مفتوح الآن')):c.open?ce('button',{type:'button',className:'btn btn-secondary btn-sm',title:x.id,disabled:!!x.none,style:{maxWidth:'100%',whiteSpace:'normal',padding:'3px 8px',lineHeight:1.25},onClick:function(){if(c.open)c.open(x.id);}},ids.length>2?'Open':ptBi('Open','فتح')):null);}),
        ce('button',{type:'button',className:'btn btn-secondary btn-sm pt-tap','aria-expanded':s3[0],style:{gridColumn:'1 / -1',justifySelf:'start'},onClick:function(){s3[1](!s3[0]);}},s3[0]?ptBi('Hide defects','إخفاء العيوب'):ptBi('Show defects','عرض العيوب')),
        s3[0]&&S.map(function(q){return q.items.filter(function(d){return ids.some(function(i){return st[i]&&st[i].d[d.key]>0;});}).map(function(d){return ce(React.Fragment,{key:d.key},ce('span',null,ptBi(d.en,d.ar)),L.map(function(x,i){return ce('span',{key:x.id,style:Object.assign({fontFamily:'var(--font-mono)'},cell(i))},(((st[x.id]||{}).d||{})[d.key]||0).toFixed(2)+'%');}));});})),
      ce('div',{style:{display:'flex',flexWrap:'wrap',justifyContent:'space-between',alignItems:'center',gap:'4px 10px',padding:'0 10px 8px',fontSize:11,color:'var(--text3)'}},
        ce('span',null,'Why again: '+(ptReason(PT_RE_ALL,why.reason)||'—')+(why.note?' — “'+why.note+'”':''),' ',ptAr('سبب الإعادة: '+(ptReasonAr(PT_RE_ALL,why.reason)||'—')))),
      st.err&&ce('div',{role:'alert',style:{padding:'0 10px 8px',fontSize:11,color:'var(--red)'}},'The defects did not load. Close and open this panel to try again.')),
    start,dlg);
}
/* shared listing hooks (vision.js) */
var links={
  watch:function(f){var off=ptLkWatch(f);ptOutcomeSubs.push(f);return function(){off();ptOutcomeSubs=ptOutcomeSubs.filter(function(x){return x!==f;});};},load:ptLkLoad,
  replaced:function(id){return !!ptLk.next[id];},
  /* a replaced inspection keeps its status, greyed, so it is not read as the current result.
     how: undefined = list cell, 'row' = one line, 'mute' = grey only */
  status:function(id,node,how){var q=!how&&!ptLk.next[id]&&ptLk.still[id];if(q){var d=ptStillDays(q.last);
      return ce('div',null,node,ce('div',{style:{fontSize:11,marginTop:3,color:d>=3?'var(--red)':'var(--text3)',fontWeight:d>=3?600:400}},d>=3?'No new samples for '+d+' days':q.fail+' of '+q.n+' fail so far'));}
    return !ptLk.next[id]?node:ce('span',{className:'pt-rep'+(how==='row'?' row':'')},node,how!=='mute'&&ce('b',null,'Replaced'));},
  titleTag:function(id){return ptLk.next[id]?ce('span',{className:'badge badge-neutral',style:{marginLeft:8,fontWeight:600,verticalAlign:'middle'}},'Replaced'):null;},
  /* inspections of the same goods stay next to each other, newest first */
  order:function(units){var m={},done={},out=[];units.forEach(function(u){m[u.id]=u;});units.forEach(function(u){if(done[u.id])return;ptChain(u.id).slice().reverse().forEach(function(i){if(m[i]&&!done[i]){done[i]=1;out.push(m[i]);}});});return out;},
  repeats:function(list){return list.filter(function(b){return ptLk.next[b.id];}).length;}
};
function ptTags(b){
  var c=ptChain(b.id),n=c.indexOf(b.id)+1,rep=!!ptLk.next[b.id],r=ptLk.rc[b.id];if(c.length<2&&!r)return null;
  var t=function(k,x,g,h){return ce('span',{key:k,title:h,style:{fontFamily:'var(--font-body)',fontSize:10,fontWeight:600,borderRadius:10,padding:'1px 8px',whiteSpace:'nowrap',border:'1px solid '+(g?'var(--green-border)':'var(--border2)'),background:g?'var(--green-bg)':'var(--bg2)',color:g?'var(--green)':'var(--text3)'}},x);};
  var two=c.length>1&&!!r; /* two tags: own line under the LOT, left-aligned */
  return ce('span',{style:two?{display:'flex',flexWrap:'wrap',gap:4,margin:'2px 0'}:{display:'inline-flex',flexWrap:'wrap',gap:4,marginLeft:6,verticalAlign:'middle'}},
    c.length>1&&t('i',ptOrd(n)+(rep?' · replaced':' inspection'),!rep,rep?'Replaced by '+ptLk.next[b.id]:'Repeats '+ptLk.of[b.id]),
    r&&t('r','♻ '+r+' bag'+(r>1?'s':'')+' recycled',true,r+' bag'+(r>1?'s':'')+' recycled and sampled again'));
}

/* which inspection replaced this one / which one it repeats: in words, phones and tablets have no hover */
function ptTagWhy(b){
  var x=ptLk.next[b.id]?'Replaced by '+ptLk.next[b.id]:ptLk.of[b.id]?'Repeats '+ptLk.of[b.id]:'';
  return x?ce('div',{style:{fontSize:11,color:'var(--text2)',marginTop:2,lineHeight:1.35}},x):null;
}

/* ── LOT NUMBER from the listing (2026-12-16): side panel card + 'No LOT' list, like the container ones ── */
function ptSaveLot(id,val){
  return supabase.from('inspections').update({lot_number:val,updated_at:new Date().toISOString()}).eq('id',id).select('id').then(function(r){
    if(r.error) throw new Error(r.error.message);
    if(!r.data||!r.data.length) throw new Error('You may not have access to change this inspection');});
}
/* input + Save shared by the card and the list; the server answer decides, nothing is shown as saved before it */
function PtLotInput(props){
  var s1=React.useState(props.value||'');var val=s1[0];var setVal=s1[1];
  var s2=React.useState('');var st=s2[0];var setSt=s2[1]; /* '' | 'saving' | error text */
  var alive=React.useRef(true);React.useEffect(function(){alive.current=true;return function(){alive.current=false;};},[]);
  var also=React.useState(true),mates=props.mates||[]; /* linked inspections with the same (or no) LOT */
  var v=val.trim(),busy=st==='saving',ok=!!v&&!busy&&v!==(props.value||'');
  function go(){if(!ok)return;setSt('saving');
    ptSaveLot(props.id,v).then(function(){return also[0]&&mates.length?Promise.all(mates.map(function(i){return ptSaveLot(i,v);})).then(null,function(){if(props.onSaved)props.onSaved([props.id]);throw new Error('it is saved on '+props.id+' but not on '+mates.join(', ')+'. Open that one to add it');}):null;}).then(function(){if(props.onSaved)props.onSaved([props.id].concat(also[0]?mates:[]));if(alive.current){setSt('');if(props.onDone)props.onDone(v);}},
      function(e){if(alive.current)setSt('LOT not saved: '+((e&&e.message)||'no connection')+'. Try again.');});}
  return ce('div',{style:{minWidth:0}},
    ce('div',{style:{display:'flex',gap:8,alignItems:'center'}},
      ce('input',{className:'form-input','aria-label':'LOT No',value:val,autoFocus:!!props.autoFocus,disabled:busy,maxLength:40,onChange:function(e){setVal(e.target.value);if(st&&!busy)setSt('');},
        onKeyDown:function(e){if(e.key==='Enter')go();else if(e.key==='Escape'&&props.onCancel){e.stopPropagation();props.onCancel();}},placeholder:'e.g. 10001',style:{fontFamily:'var(--font-mono)',fontSize:12,width:148,minWidth:0,flex:'1 1 120px'}}),
      ce('button',{type:'button',className:'btn btn-primary btn-sm',disabled:!ok,style:{opacity:ok?1:.5,flexShrink:0},onClick:go},busy?'Saving\u2026':'Save'),
      props.onCancel&&ce('button',{type:'button',className:'btn btn-secondary btn-sm',style:{flexShrink:0},disabled:busy,onClick:props.onCancel},'Cancel')),
    mates.length>0&&ce('label',{style:{display:'flex',gap:6,alignItems:'center',fontSize:11,color:'var(--text2)',marginTop:6,cursor:'pointer'}},ce('input',{type:'checkbox',checked:also[0],disabled:busy,onChange:function(e){also[1](e.target.checked);}}),'Also on '+mates.join(', ')+' (same goods)'),
    st&&!busy&&ce('div',{role:'alert',style:{fontSize:11,color:'var(--red)',marginTop:4}},st));
}
function ptMates(b,all){return ptChain(b.id).filter(function(i){var x=(all||[]).filter(function(q){return q.id===i;})[0];return i!==b.id&&x&&(x.lot||'')===(b.lot||'');});}
function PtLotCard(props){
  var b=props.batch;var s=React.useState(false);var ed=s[0];var setEd=s[1];
  var s2=React.useState(null);var now=s2[0];var setNow=s2[1]; /* just saved, until the list refresh brings it */
  React.useEffect(function(){setNow(null);},[b.lot]);
  var lot=now!==null?now:(b.lot||'');
  return ce('div',{style:{padding:'10px 12px',marginBottom:10,borderRadius:8,border:'1.5px solid '+(lot?'var(--border)':'var(--amber-border)'),background:lot?'var(--bg2)':'var(--amber-bg)'}},
    ce('div',{style:{display:'flex',alignItems:'center',justifyContent:'space-between'}},
      ce('div',null,
        ce('div',{style:{fontSize:10,fontWeight:600,color:lot?'var(--text3)':'var(--amber)',textTransform:'uppercase',letterSpacing:'.06em',marginBottom:3}},'LOT No'),
        !ed&&(lot?ce('div',{style:{fontFamily:'var(--font-mono)',fontSize:13,fontWeight:600,color:'var(--text)'}},lot)
          :ce('div',{style:{fontSize:12,color:'var(--amber)',fontWeight:500}},'Not assigned yet'))),
      !ed&&ce('button',{type:'button',className:'btn btn-sm pt-tap',style:{fontSize:11,background:lot?'var(--card)':'var(--amber)',color:lot?'var(--text2)':'#fff',border:'1px solid '+(lot?'var(--border2)':'var(--amber)'),fontWeight:500},onClick:function(){setEd(true);}},lot?'Edit':'+ Add LOT')),
    ed&&ce(PtLotInput,{id:b.id,value:lot,autoFocus:true,mates:ptMates(b,props.batches),onSaved:props.onSaved,onCancel:function(){setEd(false);},onDone:function(v){setNow(v);setEd(false);}}));
}

/* side view: Container or Vessel + truck. A vessel lot is saved in three places (vessel, truck_no and
   container_number = 'Vessel / Truck'), so it has its own editor: the shared one changed only the last. */
function PtContCard(props){
  var b=props.batch;var s=React.useState(null);var v=s[0];var setV=s[1];var s2=React.useState(null);var ed=s2[0];var setEd=s2[1];var s3=React.useState('');var st=s3[0];var setSt=s3[1];
  React.useEffect(function(){var alive=true;supabase.from('inspections').select('transport_mode,vessel,truck_no,container_number').eq('id',b.id).maybeSingle().then(function(r){if(alive)setV(r.error||!r.data?{err:true}:r.data);},function(){if(alive)setV({err:true});});return function(){alive=false;};},[b.id,b.container,b.savedAt]);
  var ves=!!v&&v.transport_mode==='vessel',ref=v&&!v.err?(ves?(v.vessel||v.container_number||''):(v.container_number||'')):(b.container||''),truck=(v&&v.truck_no)||'',busy=st==='saving';
  var lab=function(t,ar,x){return ce('label',{style:{display:'block',fontSize:11,color:'var(--text2)',flex:'1 1 120px',minWidth:0}},t+' ',ptAr(ar),x);};
  var inp=function(k,ph,al){return ce('input',{className:'form-input','aria-label':al,value:ed[k],disabled:busy,maxLength:80,placeholder:ph,autoFocus:k==='ref',onChange:function(e){var o={};o[k]=e.target.value;setEd(Object.assign({},ed,o));if(st&&!busy)setSt('');},onKeyDown:function(e){if(e.key==='Enter')go();else if(e.key==='Escape'){e.stopPropagation();setEd(null);}},style:{fontFamily:'var(--font-mono)',fontSize:12,width:'100%',marginTop:3}});};
  var r0=ed?ed.ref.trim():'',t0=ed?ed.truck.trim():'',ok=!!ed&&!busy&&(ed.ves?!!r0:!!(r0||t0))&&(ed.ves!==ves||r0!==ref||t0!==truck);
  function go(){if(!ok)return;setSt('saving');var c=ed.ves?r0+(t0?' / '+t0:''):(r0.toUpperCase()||null);
    supabase.from('inspections').update({transport_mode:ed.ves?'vessel':'container',vessel:ed.ves?r0:null,truck_no:t0||null,container_number:c,updated_at:new Date().toISOString()}).eq('id',b.id).select('transport_mode,vessel,truck_no,container_number').then(function(r){
      if(r.error)throw new Error(r.error.message);if(!r.data||!r.data.length)throw new Error('you may not have access to change this inspection');
      return supabase.from('pallets').update({container_number:null}).eq('inspection_id',b.id).then(function(){setV(r.data[0]);setEd(null);setSt('');if(props.over)props.over(b.id,c||'');if(props.onSaved)props.onSaved([b.id]);});
    }).then(null,function(e){setSt('Not saved: '+((e&&e.message)||'no connection')+'. Try again.');});}
  return ce('div',{style:{padding:'10px 12px',marginBottom:10,borderRadius:8,border:'1.5px solid '+(ref?'var(--border)':'var(--amber-border)'),background:ref?'var(--bg2)':'var(--amber-bg)'}},
    ce('div',{style:{display:'flex',alignItems:'center',justifyContent:'space-between',gap:8}},
      ce('div',{style:{minWidth:0}},
        ce('div',{style:{fontSize:10,fontWeight:600,color:ref?'var(--text3)':'var(--amber)',textTransform:'uppercase',letterSpacing:'.06em',marginBottom:3}},ves?'Vessel':'Container No'),
        !ed&&(ref?ce('div',{style:{fontFamily:'var(--font-mono)',fontSize:13,fontWeight:600,color:'var(--text)',overflowWrap:'anywhere'}},ref):ce('div',{style:{fontSize:12,color:'var(--amber)',fontWeight:500}},'Not assigned yet')),
        !ed&&truck&&ce('div',{style:{fontSize:11,color:'var(--text2)',marginTop:2}},'Truck ',ce('span',{style:{fontFamily:'var(--font-mono)'}},truck))),
      !ed&&ce('button',{type:'button',className:'btn btn-sm pt-tap',disabled:!v||v.err,style:{flexShrink:0,fontSize:11,background:ref?'var(--card)':'var(--amber)',color:ref?'var(--text2)':'#fff',border:'1px solid '+(ref?'var(--border2)':'var(--amber)'),fontWeight:500},onClick:function(){setSt('');setEd({ves:ves,ref:ref,truck:truck});}},ref?'Edit':'+ Add container')),
    ed&&ce('div',{style:{marginTop:6}},
      ce('div',{className:'pt-seg',role:'group','aria-label':'Shipment type',style:{marginBottom:8}},[[false,'Container','حاويه'],[true,'Vessel','مركب']].map(function(o){var on=ed.ves===o[0];return ce('button',{key:o[1],type:'button',disabled:busy,'aria-pressed':on,className:on?'on':'',onClick:function(){if(!on)setEd(Object.assign({},ed,{ves:o[0],ref:o[0]===ves?ref:''}));}},o[1]+' ',ce('span',{dir:'rtl',style:{fontWeight:400,fontSize:11,opacity:.8}},o[2]));})),
      ce('div',{style:{display:'flex',gap:8,flexWrap:'wrap'}},lab(ed.ves?'Vessel name':'Container No',ed.ves?'اسم المركب':'رقم الحاويه',inp('ref',ed.ves?'e.g. MV Nour Al Sahel':'e.g. AMCU 9327595',ed.ves?'Vessel name':'Container No')),lab('Truck No','رقم العربيه',inp('truck','optional','Truck No'))),
      ce('div',{style:{display:'flex',gap:8,marginTop:8}},ce('button',{type:'button',className:'btn btn-primary btn-sm',disabled:!ok,style:{opacity:ok?1:.5},onClick:go},busy?'Saving\u2026':'Save'),ce('button',{type:'button',className:'btn btn-secondary btn-sm',disabled:busy,onClick:function(){setEd(null);setSt('');}},'Cancel')),
      st&&!busy&&ce('div',{role:'alert',style:{fontSize:11,color:'var(--red)',marginTop:4}},st)));
}
/* ── LISTING (FGView) — potato pieces of the inspections list + detail panel ─────────────── */
var listing={
  /* 3rd KPI tile: bags sampled instead of pallets */
  kpiTile:function(seasonBatches){
    return ce('div',{className:'kpi'},ce('div',{className:'kpi-label'},'Bags sampled'),ce('div',{className:'kpi-value',style:{color:'#185FA5'}},seasonBatches.reduce(function(s,b){return s+(b.sampleCount||0);},0)),ce('div',{className:'kpi-sub'},'This season'));
  },
  /* last KPI tile, split: No container | No LOT — each half opens its own list */
  missingTile:function(o){
    function half(label,n,open,on,k){
      return ce('button',{type:'button',key:label,disabled:!n,'aria-expanded':!!(n&&open),onClick:on,style:{flex:'1 1 112px',minWidth:0,textAlign:'left',border:0,boxShadow:k?'-1px -1px 0 var(--border2)':'none',background:n&&open?'var(--amber-bg)':'transparent',padding:'14px 16px',font:'inherit',color:'inherit',cursor:n?'pointer':'default'}},
        ce('div',{style:{display:'flex',alignItems:'center',justifyContent:'space-between',gap:6}},ce('div',{className:'kpi-label'},label),
          n>0&&ce('span',{style:{fontSize:9,color:'var(--amber)',fontWeight:500,whiteSpace:'nowrap'}},open?'\u25b2':'\u25bc view')),
        ce('div',{className:'kpi-value',style:{color:n?'var(--amber)':'var(--text)'}},n),
        ce('div',{className:'kpi-sub',style:{color:n?'var(--amber)':'var(--text3)'}},n?'Click to assign':'All assigned'));}
    return ce('div',{className:'kpi',style:{padding:0,display:'flex',flexWrap:'wrap',overflow:'hidden'}},half('No container',o.cont,o.contOpen,o.onCont,0),half('No LOT',o.lot,o.lotOpen,o.onLot,1));
  },
  missingLotPanel:function(o){
    if(!o.batches.length) return null;
    return ce('div',{key:'ptnolot',style:{background:'var(--amber-bg)',border:'1px solid var(--amber-border)',borderRadius:'var(--r2)',padding:'16px 18px',marginBottom:18}},
      ce('div',{style:{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:14,gap:10}},
        ce('div',null,ce('div',{style:{fontWeight:600,fontSize:14,color:'var(--amber)'}},'Inspections without a LOT number'),
          ce('div',{style:{fontSize:12,color:'var(--text3)',marginTop:2}},'Type the LOT and press Save. The inspection then moves to its own LOT group.')),
        ce('button',{type:'button',className:'btn btn-sm',style:{background:'var(--amber-bg)',border:'1px solid var(--amber-border)',color:'var(--amber)'},onClick:o.onClose},'\u2715 Close')),
      ce('div',{style:{display:'flex',flexDirection:'column',gap:8}},o.batches.map(function(b){var c=o.contOf(b);
        return ce('div',{key:b.id,style:{background:'var(--card)',border:'1px solid var(--amber-border)',borderRadius:'var(--r)',padding:'12px 14px',display:'flex',flexWrap:'wrap',gap:'8px 16px',alignItems:'center'}},
          ce('div',{style:{flex:'1 1 180px',minWidth:0}},ce('div',{style:{fontWeight:600,fontSize:13}},b.id),ce('div',{style:{fontSize:11,color:'var(--text3)'}},[listing.varietyText(b),b.client].filter(Boolean).join(' \u00b7 ')||'\u2014')),
          ce('div',{style:{flex:'1 1 140px',minWidth:0}},ce('div',{style:{fontSize:11,fontFamily:'var(--font-mono)',color:'var(--text2)'}},c||'No container'),ce('div',{style:{fontSize:11,color:'var(--text3)'}},[b.date,listing.bagsLabel(b)].filter(Boolean).join(' \u00b7 '))),
          ce('div',{style:{flex:'0 1 240px'}},ce(PtLotInput,{id:b.id,value:'',mates:ptMates(b,o.all),onSaved:o.onSaved})));})));
  },
  lotCard:function(b,onSaved,ctx){ctx=ctx||{};return ce(React.Fragment,{key:'lot'+b.id},ce(PtRecycleSide,{key:'rc'+b.id,batch:b,sections:ctx.sections}),ce(PtRepeat,{key:'re'+b.id,batch:b,ctx:ctx}),ce(PtLotCard,{key:'lot'+b.id,batch:b,batches:ctx.batches,onSaved:onSaved}),ce(PtContCard,{key:'ct'+b.id,batch:b,over:ctx.contOver,onSaved:onSaved}));},
  labels:{container:'LOT · Session',variety:'Varieties',brix:'Bags'},
  idCell:function(b,cont){
    /* no LOT: lead with the vessel / container, else the session ID */
    if(!b.lot) return ce('div',null,
      ce('span',{style:{fontFamily:'var(--font-mono)',fontSize:12,color:'var(--text)',fontWeight:600}},cont||b.id),ptTags(b),
      ce('div',{style:{fontFamily:'var(--font-mono)',fontSize:10,color:'var(--text3)',marginTop:1}},'No LOT'+(cont?' · '+b.id:'')),ptTagWhy(b));
    return ce('div',null,
      ce('span',{style:{fontFamily:'var(--font-mono)',fontSize:12,color:'var(--text)',fontWeight:600}},'LOT '+(b.lot||'—')),ptTags(b),
      ce('div',{style:{fontFamily:'var(--font-mono)',fontSize:10,color:'var(--text3)',marginTop:1}},b.id+(cont?' · '+cont:'')),ptTagWhy(b));
  },
  /* every variety / farm of the lot, not only the first one */
  varieties:function(b){if(!b)return [];ptOutcomeLoad(b.id);var o=[];[b.variety,b.varietyType==='mixed'?b.variety2:''].concat(ptExtraVars[b.id]||[]).forEach(function(v){if(v&&o.indexOf(v)<0)o.push(v);});return o;},
  varietyText:function(b){return listing.varieties(b).join(b&&b.varietyType==='mixed'?' + ':', ');},
  farms:function(b){var o=[],m={};[[b.farm,b.plot],[b.farm2,b.plot2],[b.farm3,b.plot3],[b.farm4,b.plot4]].concat((b.additionalFarms||[]).map(function(a){return [a.farmName,a.plot];})).forEach(function(x){if(!x[0])return;if(!m[x[0]]){m[x[0]]={name:x[0],pivots:[]};o.push(m[x[0]]);}if(x[1]&&m[x[0]].pivots.indexOf(x[1])<0)m[x[0]].pivots.push(x[1]);});return o;},
  _lines:function(L){var n=L.length>4?3:L.length;return ce('div',{title:L.length>1?L.map(function(x){return x.t;}).join(', '):undefined},L.slice(0,n).map(function(x,i){return ce('div',{key:i,style:{lineHeight:1.4}},x.n);}),L.length>n&&ce('div',{style:{fontSize:10,color:'var(--text3)'}},'+'+(L.length-n)+' more'));},
  varietyCell:function(b){var mx=b.varietyType==='mixed';return ce('div',{style:{fontWeight:500,color:'var(--text)',fontSize:12}},listing._lines(listing.varieties(b).map(function(v,i){return {t:v,n:(mx&&i===1?'+ ':'')+v};})));},
  farmCell:function(b){var L=listing.farms(b);if(!L.length)return ce('span',{style:{color:'var(--text3)',fontStyle:'italic'}},'\u2014');
    return listing._lines(L.map(function(f){var p=f.pivots.join(', ');return {t:f.name+(p?' '+p:''),n:ce(React.Fragment,null,f.name,p&&ce('span',{style:{color:'var(--text3)',fontSize:11,marginLeft:4}},p))};}));},
  brixCell:function(b){return ce('div',null,(b.sampleCount||0)+' bag'+((b.sampleCount||0)===1?'':'s'),
    ce('div',{style:{fontFamily:'var(--font-body)',fontSize:10,color:'var(--text3)',marginTop:1}},ce(PtOutcome,{id:b.id})));},
  detailInfo:function(selB){return [['Client',selB.client],['Country',selB.country],['Varieties',listing.varietyText(selB)],['Farm \u00b7 pivot',listing.farms(selB).map(function(f){return f.name+(f.pivots.length?' '+f.pivots.join(', '):'');}).join(' \u00b7 ')||'\u2014'],['Date',selB.date],['Bags',(selB.sampleCount||0)+' sampled'],['Client sticker',selB.labelling||'—'],['Outcome',ce(PtOutcome,{id:selB.id,empty:'Not recorded',loading:'\u2026'})]];},
  /* recent-sessions card + no-container list: 'N bags' instead of pallets */
  bagsLabel:function(b){var n=(b&&b.sampleCount)||0;return n+' bag'+(n===1?'':'s');},
  /* recovered-draft banner: 'N bags' instead of pallets */
  draftTag:function(snap){var n=0;((snap&&snap.pallets)||[]).forEach(function(p){n+=((p&&p.rows)||[]).length;});return n+' bag'+(n===1?'':'s')+(snap&&snap.reOf?' \u00b7 second inspection of '+snap.reOf.id:'');},
  hidePacking:true,
  hideClearance:true,
  /* lot grade from the الشحن bands (rots / skin bag averages); tuber moth = C */
  detailExtra:function(selB,bd,defSections){return ce(React.Fragment,null,listing._grade(selB,bd,defSections),ce(PtPackHarvest,{id:selB.id}),ce(PtRemovals,{id:selB.id}),ce(PtPhotos,{key:'ph'+selB.id,batch:selB}));},
  _grade:function(selB,bd,defSections){
    bd=bd||{};if(bd.loading||bd.error) return null;
    var d=bd.defects||{};var R=ptSectionTotal(d,'Rots',defSections),S=ptSectionTotal(d,'Skin',defSections);var moth=(d.pt_tuber_moth||0)>0;var g=moth?'C':ptGrade(R,S);
    var col=g==='A'?'var(--green)':g==='B'?'var(--amber)':'var(--red)';
    return ce('div',{style:{display:'flex',justifyContent:'space-between',alignItems:'center',padding:'4px 0 8px',fontSize:12}},
      ce('span',{style:{color:'var(--text3)'}},'Rots '+R.toFixed(2)+'% · Skin '+S.toFixed(2)+'%'),
      ce('span',{style:{display:'inline-flex',gap:6,alignItems:'center'}},
        moth&&ce('span',{className:'badge badge-fail',style:{fontSize:10}},'Tuber moth'),
        ce('span',{style:{fontFamily:'var(--font-mono)',fontWeight:700,color:'#fff',background:col,borderRadius:5,padding:'2px 8px'}},'Grade '+g)));
  }
};

/* ── ESCALATION REVIEW — the board sees the lot grade, bags and outcome instead of Brix ──── */
function EscalationSummary(props){
  var selB=props.batch;
  var s=React.useState(null); var pi=s[0]; var setPi=s[1];
  React.useEffect(function(){
    var id=selB.id, alive=true;
    setPi(null);
    Promise.all([
      supabase.from('inspections').select('outcome').eq('id',id).single(),
      supabase.from('sample_rows').select('id,sample_defect_readings(value,defects(key,defect_sections(name_en)))').eq('inspection_id',id)
    ]).then(function(res){
      var rows=(res[1]&&res[1].data)||[],n=rows.length||1,sec={},moth=false;
      rows.forEach(function(r){(r.sample_defect_readings||[]).forEach(function(dr){var d=dr.defects||{};var nm=(d.defect_sections&&d.defect_sections.name_en)||'';var v=parseFloat(dr.value)||0;sec[nm]=(sec[nm]||0)+v;if(d.key==='pt_tuber_moth'&&v>0)moth=true;});});
      var R=(sec.Rots||0)/n,S=(sec.Skin||0)/n;
      if(alive) setPi({R:R,S:S,moth:moth,grade:moth?'C':ptGrade(R,S),bags:rows.length,outcome:(res[0]&&res[0].data&&res[0].data.outcome)||''});
    }).catch(function(){if(alive) setPi({error:true});});
    return function(){alive=false;};
  },[selB.id]);
  var wait=!pi?'…':(pi.error?'—':null); pi=pi||{};
  var items=[['Total defect',selB.totalDefect.toFixed(1)+'%'],
    ['Grade',wait||((pi.grade||'—')+(pi.moth?' · tuber moth':'')),pi.grade==='A'?'var(--green)':pi.grade==='B'?'var(--amber)':'var(--red)'],
    ['Bags',wait||(pi.bags+' sampled'+(pi.bags?' · rots '+pi.R.toFixed(2)+'% · skin '+pi.S.toFixed(2)+'%':''))],
    ['Outcome',wait||(pi.outcome||'Not recorded')],
    ['Variety',selB.variety+(selB.variety2&&selB.varietyType==='mixed'?' + '+selB.variety2:'')],['Farm',selB.farm],['Client',selB.client],['Date',selB.date]];
  return ce('div',{style:{display:'grid',gridTemplateColumns:'1fr 1fr',gap:6}},
    items.map(function(item){
      return ce('div',{key:item[0],style:{background:'var(--bg2)',borderRadius:6,padding:'6px 9px'}},
        ce('div',{style:{fontSize:9,color:'var(--text3)',textTransform:'uppercase',marginBottom:1}},item[0]),
        ce('div',{style:{fontSize:12,fontWeight:item[2]?700:500,color:item[2]||undefined}},item[1]));
    }));
}

/* QC Review full page (rejection.js): recycled bags, repeat inspections, removals and pictures of the lot; read-only, nothing when there are none */
function PtReviewExtras(p){
  var i=p.insp,ds=(p.config||{}).defectSections,S=(ds&&!Array.isArray(ds)&&ds.potatoes)||[];ptUseLk();
  var s=React.useState([]);var all=s[0];var setAll=s[1];var ids=ptChain(i.id),key=ids.join(',');
  React.useEffect(function(){if(ptLk.state==='wait')ptLkLoad();},[]);
  React.useEffect(function(){if(ids.length<2)return;var alive=true;
    supabase.from('inspections').select('id,date,status,created_by').in('id',ids).then(function(r){if(alive&&!r.error)setAll((r.data||[]).map(function(x){return {id:x.id,date:x.date,status:x.status,createdBy:x.created_by};}));});
    return function(){alive=false;};},[key]);
  var b={id:i.id,date:i.date,status:i.status};
  return ce('div',{className:'pt-rvx',style:{margin:'0 0 10px'}},ce('style',null,'.pt-rvx>div{background:var(--card)}.pt-rvx>.pt-photos{border:1px solid var(--border);border-radius:8px;padding:10px 12px}'),ce(PtRecycleSide,{batch:b,sections:S}),ids.length>1&&all.length>0&&ce(PtRepeat,{batch:b,ctx:{sections:S,batches:all,canCreate:false}}),ce(PtRemovals,{id:i.id}),ce(PtPhotos,{batch:b}));
}
/* ── Admin → System config → Specifics: the potato lists (2026-12-17) ──
   products.specifics of potatoes: package_type / size_grade / outcome hold only what the form offers;
   all_<list> keeps the full order with the names turned off; bag_kg and outcome_ar keep old names too. */
var PT_LISTS=[['bag','package_type','Bag type'],['out','outcome','Outcome'],['size','size_grade','Size']];
var ptLN=function(v){return String(v||'').trim().toLowerCase();},ptLSeq=0;
function ptListRows(sp){var o={};
  PT_LISTS.forEach(function(l){var on=Array.isArray(sp[l[1]])&&sp[l[1]].length?sp[l[1]]:l[0]==='bag'?PT_BAG_TYPES.map(function(b){return b.name;}):l[0]==='size'?PT_SIZE_GRADES:PT_OUTCOMES;
    var all=Array.isArray(sp['all_'+l[1]])?sp['all_'+l[1]].slice():[];on.forEach(function(n){if(all.indexOf(n)<0)all.push(n);});
    o[l[0]]=all.map(function(n){var k=l[0]==='bag'?(sp.bag_kg?sp.bag_kg[n]:ptBagKg(n)):null;
      return {id:++ptLSeq,name:n,was:n,on:on.indexOf(n)>=0,kg:l[0]==='bag'?(k==null?'':String(k)):undefined,ar:l[0]==='out'?((sp.outcome_ar||{})[n]||PT_OUTCOME_AR[n]||''):undefined,fixed:l[0]==='out'&&n==='Exception'};});});
  return o;}
function ptListSpecifics(sp,cur){var o=Object.assign({},sp);
  PT_LISTS.forEach(function(l){var R=cur[l[0]];o['all_'+l[1]]=R.map(function(r){return r.name.trim();});o[l[1]]=R.filter(function(r){return r.on;}).map(function(r){return r.name.trim();});});
  o.bag_kg=Object.assign({},sp.bag_kg);cur.bag.forEach(function(r){o.bag_kg[r.name.trim()]=String(r.kg).trim()===''?null:parseFloat(r.kg);});
  o.outcome_ar=Object.assign({},PT_OUTCOME_AR,sp.outcome_ar);cur.out.forEach(function(r){o.outcome_ar[r.name.trim()]=(r.ar||'').trim();});
  return o;}
function ptListKey(L){return JSON.stringify(L.map(function(r){return [r.name.trim(),r.kg,r.ar,r.on];}));}
function ptListErr(L,r,kg){if(!ptLN(r.name))return 'Name is empty';if(L.some(function(x){return x.id!==r.id&&ptLN(x.name)===ptLN(r.name);}))return 'Already in the list';
  if(kg&&String(r.kg).trim()!==''&&!/^\d+(\.\d+)?$/.test(String(r.kg).trim())||kg&&String(r.kg).trim()!==''&&!(parseFloat(r.kg)>0))return 'Weight must be a number above 0';return '';}
/* how many saved bags / inspections carry a name (asked only when it was renamed or turned off) */
function PtListUse(p){var s=React.useState(null);var n=s[0],setN=s[1];
  React.useEffect(function(){var alive=true;setN(null);
    var q=p.list==='out'?supabase.from('inspections').select('id',{count:'exact',head:true}).eq('product_id','potatoes').eq('outcome',p.name)
      :supabase.from('sample_rows').select('id',{count:'exact',head:true}).like('inspection_id','PT-%').eq('extra_fields->>'+(p.list==='bag'?'package_type':'size_grade'),p.name);
    q.then(function(r){if(alive)setN(r.error?0:r.count);},function(){if(alive)setN(0);});return function(){alive=false;};},[p.list,p.name]);
  if(n===null)return ' · counting…';if(!n)return null;var u=p.list==='out'?'inspection':'bag';
  return ' · '+n+' saved '+u+(n===1?' keeps it':'s keep it');}
function PtListCard(p){
  var sd=React.useState('');var draft=sd[0],setDraft=sd[1];var sk=React.useState('');var dkg=sk[0],setDkg=sk[1];var sa=React.useState('');var dar=sa[0],setDar=sa[1];
  var L=p.rows,set=p.set,off=L.filter(function(r){return !r.on;}).length;
  var up=function(i,o){set(L.map(function(x,j){return j===i?Object.assign({},x,o):x;}));};
  var mv=function(i,d){var A=L.slice(),t=A[i];A[i]=A[i+d];A[i+d]=t;set(A);};
  var dup=ptLN(draft)&&L.some(function(x){return ptLN(x.name)===ptLN(draft);});
  var add=function(){if(!ptLN(draft)||dup)return;set(L.concat([{id:++ptLSeq,name:draft.trim(),was:'',on:true,isNew:true,kg:p.kg?dkg:undefined,ar:p.ar?dar:undefined}]));setDraft('');setDkg('');setDar('');};
  var ent=function(e){if(e.key==='Enter'){e.preventDefault();add();}};
  return ce('section',{className:'pl-card'},
    ce('div',{className:'pl-h'},ce('b',null,p.title),ce('span',{className:'pl-ar'},p.titleAr),ce('span',{className:'pl-n'},(L.length-off)+' shown in the form'+(off?' · '+off+' off':''))),
    ce('p',{className:'pl-d'},p.desc),
    ce('div',{className:'pl-rows'+(p.cols?' cols':'')},L.map(function(r,i){var e=ptListErr(L,r,p.kg),ren=!r.isNew&&r.name.trim()!==r.was;
      return ce('div',{key:r.id,className:'pl-row'+(r.on?'':' off')+(e?' err':'')},
        ce('span',{className:'pl-mv'},ce('button',{type:'button','aria-label':'Move '+r.name+' up',disabled:!i||p.busy,onClick:function(){mv(i,-1);}},'▲'),ce('button',{type:'button','aria-label':'Move '+r.name+' down',disabled:i===L.length-1||p.busy,onClick:function(){mv(i,1);}},'▼')),
        ce('input',{className:'form-input pl-name','aria-label':p.title+' name',value:r.name,maxLength:40,disabled:p.busy,readOnly:!!r.fixed,title:r.fixed?'The form uses this name, so it cannot be renamed':undefined,style:r.fixed?{background:'var(--bg2)'}:undefined,onChange:function(ev){up(i,{name:ev.target.value});}}),
        p.ar&&ce('input',{className:'form-input pl-name',dir:'rtl','aria-label':'Arabic name of '+r.name,value:r.ar||'',maxLength:40,disabled:p.busy,placeholder:'بالعربي',onChange:function(ev){up(i,{ar:ev.target.value});}}),
        p.kg&&ce('span',{className:'pl-kg'},ce('input',{className:'form-input','aria-label':'Standard weight of '+r.name,inputMode:'decimal',value:r.kg,disabled:p.busy,placeholder:'none',onChange:function(ev){up(i,{kg:ev.target.value});}}),' kg'),
        ce('span',{className:'pl-st'},r.isNew?ce('button',{type:'button',className:'pl-x',disabled:p.busy,'aria-label':'Remove '+r.name,onClick:function(){set(L.filter(function(x){return x.id!==r.id;}));}},'✕')
          :ce('button',{type:'button',role:'switch','aria-checked':r.on,'aria-label':'Offer '+r.name+' in the form',disabled:p.busy,className:'pl-sw'+(r.on?' on':''),onClick:function(){up(i,{on:!r.on});}},ce('i',null))),
        (e||ren||!r.on||r.isNew)&&ce('span',{className:'pl-note'+(e?' bad':'')},e||(r.isNew?'New':ce(React.Fragment,null,!r.on?'Off: not offered for new ones':'Was “'+r.was+'”',ce(PtListUse,{list:p.list,name:r.was})))));})),
    ce('div',{className:'pl-add'},
      ce('input',{className:'form-input','aria-label':'New '+p.title,value:draft,maxLength:40,placeholder:p.ph,onChange:function(ev){setDraft(ev.target.value);},onKeyDown:ent}),
      p.ar&&ce('input',{className:'form-input',dir:'rtl','aria-label':'New Arabic name',value:dar,maxLength:40,placeholder:'بالعربي',onChange:function(ev){setDar(ev.target.value);},onKeyDown:ent}),
      p.kg&&ce('span',{className:'pl-kg'},ce('input',{className:'form-input','aria-label':'New standard weight kg',inputMode:'decimal',value:dkg,placeholder:'none',onChange:function(ev){setDkg(ev.target.value);},onKeyDown:ent}),' kg'),
      ce('button',{type:'button',className:'btn btn-primary btn-sm',disabled:!ptLN(draft)||!!dup||p.busy,onClick:add},'+ Add')),
    dup&&ce('div',{className:'pl-note bad'},'Already in the list'));
}
function PtSpecificsAdmin(props){
  var sb=React.useState(null);var base=sb[0],setBase=sb[1]; /* specifics as last read */
  var ss=React.useState(null);var saved=ss[0],setSaved=ss[1];var sc=React.useState(null);var cur=sc[0],setCur=sc[1];
  var sm=React.useState(null);var msg=sm[0],setMsg=sm[1];var sy=React.useState(false);var busy=sy[0],setBusy=sy[1];
  var read=function(){return supabase.from('products').select('specifics').eq('id','potatoes').single().then(function(r){if(r.error)throw new Error(r.error.message);return r.data.specifics||{};});};
  var show=function(sp){var R=ptListRows(sp);setBase(sp);setSaved(R);setCur(R);};
  var load=function(){setMsg(null);setCur(null);read().then(show).catch(function(){setMsg(['bad','The lists did not load. Check the connection.']);});};
  React.useEffect(load,[]);
  React.useEffect(function(){if(!msg||msg[0]!=='ok')return;var t=setTimeout(function(){setMsg(null);},5000);return function(){clearTimeout(t);};},[msg]);
  var ch=cur?PT_LISTS.filter(function(l){return ptListKey(cur[l[0]])!==ptListKey(saved[l[0]]);}):[];
  var dirty=ch.length>0;
  React.useEffect(function(){if(!dirty)return;var f=function(e){e.preventDefault();e.returnValue='';};window.addEventListener('beforeunload',f);return function(){window.removeEventListener('beforeunload',f);};},[dirty]);
  if(!cur)return ce('div',{style:{padding:'20px 4px',fontSize:13,color:msg?'var(--red)':'var(--text3)'}},msg?ce(React.Fragment,null,msg[1]+' ',ce('button',{type:'button',className:'btn btn-secondary btn-sm',onClick:load},'Try again')):'Loading…');
  var err=PT_LISTS.some(function(l){return cur[l[0]].some(function(r){return ptListErr(cur[l[0]],r,l[0]==='bag');});});
  var none=PT_LISTS.some(function(l){return !cur[l[0]].some(function(r){return r.on;});});
  var put=function(k){return function(v){setMsg(null);setCur(function(c){var o=Object.assign({},c);o[k]=v;return o;});};};
  var save=function(){if(busy||err||none)return;setBusy(true);setMsg(null);
    read().then(function(now){
      if(JSON.stringify(now)!==JSON.stringify(base)){var e=new Error('changed');e.changed=true;throw e;}
      return supabase.from('products').update({specifics:ptListSpecifics(now,cur)}).eq('id','potatoes').select('specifics');
    }).then(function(r){
      if(r.error)throw new Error(r.error.message);
      if(!r.data||r.data.length!==1)throw new Error('Your account cannot change these lists.');
      var sp=r.data[0].specifics;show(sp);ptApplyBootstrap({products:[{id:'potatoes',specifics:sp}]});if(props.onSaved)props.onSaved(sp);
      setMsg(['ok','Saved. Inspectors see it after they refresh the page.']);
    }).catch(function(e){setMsg(e.changed?['stale','Someone else changed these lists. Load them again, then redo your change.']:['bad','Not saved. '+(e.message||'Check the connection and try again.')]);}).then(function(){setBusy(false);});};
  var card=function(k,o){return ce(PtListCard,Object.assign({list:k,rows:cur[k],set:put(k),busy:busy},o));};
  return ce('div',null,
    props.warn&&ce('div',{className:'pl-warn'},'These lists are shared with production: saving here changes the live form too.'),
    ce('div',{className:'pl-grid',style:{paddingBottom:dirty||msg?70:0}},
      card('bag',{title:'Bag type',titleAr:'نوع الشكارة',kg:true,ph:'e.g. 20 kg bag',desc:'The weight is used to warn when a bag is more than 15% off. Leave it empty for no warning.'}),
      card('out',{title:'Outcome',titleAr:'النتيجة',ar:true,ph:'e.g. Cold storage',desc:'What happened to the lot after inspection.'}),
      card('size',{title:'Size',titleAr:'الحجم',cols:true,ph:'e.g. 30/50',desc:'The size of each bag, in the order shown here.'})),
    (dirty||msg)&&ptPortal(ce('div',{className:'pl-bar',role:msg&&msg[0]!=='ok'?'alert':'status'},
      ce('span',{style:msg&&msg[0]!=='ok'?{color:'var(--red)'}:undefined},msg?(msg[0]==='ok'?'✓ ':'')+msg[1]:err?'Fix the red rows before saving':none?'Keep at least one choice on in each list':'Unsaved changes: '+ch.map(function(l){return l[2];}).join(', ')),
      dirty&&ce('span',{style:{display:'flex',gap:8,flexShrink:0}},
        msg&&msg[0]==='stale'?ce('button',{type:'button',className:'btn btn-primary btn-sm',onClick:load},'Load again')
        :ce(React.Fragment,null,ce('button',{type:'button',className:'btn btn-secondary btn-sm',disabled:busy,onClick:function(){setMsg(null);setCur(saved);}},'Undo'),
          ce('button',{type:'button',className:'btn btn-primary btn-sm',disabled:busy||err||none,onClick:save},busy?'Saving…':'Save changes'))))));
}
function ptPortal(x){return window.ReactDOM&&ReactDOM.createPortal?ReactDOM.createPortal(x,document.body):x;}

/* Admin > System config: TEMPORARY Field crops clients list (admins only can change it; RLS fcc_admin_write) */
function PtClientsAdmin(){
  var s1=useState(null),rows=s1[0],setRows=s1[1];
  var s2=useState(''),nm=s2[0],setNm=s2[1];
  var s3=useState(null),ed=s3[0],setEd=s3[1];   /* {id,name} while renaming */
  var s4=useState(false),busy=s4[0],setBusy=s4[1];
  var s5=useState(''),q=s5[0],setQ=s5[1];
  function load(){supabase.from('field_crop_clients').select('id,name,active,sort_order').order('sort_order').order('name').then(function(r){
    if(r.error){setRows([]);window.alert(r.error.message);return;}setRows(r.data||[]);ptLoadFcClients();});}
  React.useEffect(load,[]);
  function err(m){return /duplicate|unique/i.test(m||'')?'That client is already on the list.':m;}
  function add(){var v=nm.trim();if(!v||busy)return;setBusy(true);
    var mx=(rows||[]).reduce(function(a,r){return Math.max(a,r.sort_order||0);},0);
    supabase.from('field_crop_clients').insert([{name:v,sort_order:mx+10}]).then(function(r){setBusy(false);if(r.error){window.alert(err(r.error.message));return;}setNm('');load();});}
  function saveName(){var v=(ed&&ed.name||'').trim();if(!v||busy)return;setBusy(true);
    supabase.from('field_crop_clients').update({name:v}).eq('id',ed.id).then(function(r){setBusy(false);if(r.error){window.alert(err(r.error.message));return;}setEd(null);load();});}
  function toggle(r){supabase.from('field_crop_clients').update({active:!r.active}).eq('id',r.id).then(function(x){if(x.error){window.alert(x.error.message);return;}load();});}
  function del(r){if(!window.confirm('Delete “'+r.name+'” from the list? Inspections that already saved it keep the name.'))return;
    supabase.from('field_crop_clients').delete().eq('id',r.id).then(function(x){if(x.error){window.alert(x.error.message);return;}load();});}
  var list=(rows||[]).filter(function(r){return !q||r.name.toLowerCase().indexOf(q.toLowerCase())>=0;});
  var on=(rows||[]).filter(function(r){return r.active;}).length;
  var btn={fontSize:12,padding:'4px 10px'};
  return ce('div',{className:'card',style:{marginBottom:16}},
    ce('div',{style:{display:'flex',justifyContent:'space-between',alignItems:'flex-start',gap:12,flexWrap:'wrap',marginBottom:10}},
      ce('div',null,
        ce('h3',{style:{fontSize:14,fontWeight:600,marginBottom:4}},'Field crops clients ',ce('span',{style:{fontSize:10,fontWeight:600,color:'var(--amber,#b26a00)',background:'rgba(178,106,0,.1)',borderRadius:10,padding:'2px 8px',marginLeft:4,verticalAlign:'middle'}},'TEMPORARY')),
        ce('p',{style:{fontSize:12,color:'var(--text3)',maxWidth:560}},'The Client choices in Field crops (potato) inspections. A temporary list until the real client list is ready; inspections keep the name they saved. '+(rows?on+' in use'+(rows.length>on?', '+(rows.length-on)+' turned off':''):''))),
      ce('input',{className:'form-input',value:q,onChange:function(e){setQ(e.target.value);},placeholder:'Search…',style:{maxWidth:200,fontSize:13}})),
    rows===null?ce('div',{style:{fontSize:12,color:'var(--text3)'}},'Loading…'):
    ce('div',{style:{maxHeight:360,overflow:'auto',border:'1px solid var(--border)',borderRadius:8}},
      list.length?list.map(function(r){var editing=ed&&ed.id===r.id;
        return ce('div',{key:r.id,style:{display:'flex',alignItems:'center',gap:8,padding:'7px 10px',borderBottom:'1px solid var(--border)',opacity:r.active?1:.55}},
          editing?ce('input',{className:'form-input',autoFocus:true,value:ed.name,onChange:function(e){setEd({id:r.id,name:e.target.value});},onKeyDown:function(e){if(e.key==='Enter')saveName();if(e.key==='Escape')setEd(null);},style:{flex:1,fontSize:13}})
                 :ce('div',{style:{flex:1,fontSize:13}},r.name,r.active?null:ce('span',{style:{fontSize:11,color:'var(--text3)',marginLeft:6}},'(turned off)')),
          editing?ce('button',{type:'button',className:'btn btn-sm btn-primary',style:btn,disabled:busy,onClick:saveName},'Save'):ce('button',{type:'button',className:'btn btn-sm',style:btn,title:'Rename',onClick:function(){setEd({id:r.id,name:r.name});}},'✎ Edit'),
          editing?ce('button',{type:'button',className:'btn btn-sm',style:btn,onClick:function(){setEd(null);}},'Cancel'):ce('button',{type:'button',className:'btn btn-sm',style:btn,onClick:function(){toggle(r);}},r.active?'Turn off':'Turn on'),
          editing?null:ce('button',{type:'button',className:'btn btn-sm',style:btn,title:'Delete','aria-label':'Delete',onClick:function(){del(r);}},'✕'));})
      :ce('div',{style:{padding:12,fontSize:12,color:'var(--text3)'}},q?'No client matches.':'No clients yet.')),
    ce('div',{style:{display:'flex',gap:8,marginTop:10}},
      ce('input',{className:'form-input',value:nm,onChange:function(e){setNm(e.target.value);},onKeyDown:function(e){if(e.key==='Enter')add();},placeholder:'New client name',style:{flex:1,maxWidth:320,fontSize:13}}),
      ce('button',{type:'button',className:'btn btn-sm btn-primary',disabled:busy||!nm.trim(),onClick:add},'+ Add client')));
}
window.Pivots={
  ClientsAdmin:PtClientsAdmin,
  ReviewExtras:PtReviewExtras,
  SpecificsAdmin:PtSpecificsAdmin,
  logIds:ptLogIds,phLabel:function(k,v){return ptPhName(k==='pack'?PT_PACK_LOC:PT_HARVEST,v);},
  version:'pivots.js 1',
  bootstrapConfig:ptApplyBootstrap,
  InspectionForm:PivotsInspectionForm,
  save:save,
  listing:listing,
  links:links,
  EscalationSummary:EscalationSummary,
  grade:ptGrade
};
}catch(e){console.error('[DalOS] pivots.js failed to load:',e&&e.message);}
})();
