/* DalOS Vision — Configurations: Other crops lists (draft, Vera 2026-11-23)
 * window.SV2Ref: the 17 Other crops dropdown lists: the 7 code lists (crop, packing station, client, port, farm, transport/vessel,
 * packing type) + the 10 label lists on the shared keys of potato-lists A, options seeded by sv2dd 01 (saved as the Arabic label)
 * kept in public.ref_options (OC DB package oc_01). Every option has a code (fixed, what shipments store), an Arabic label
 * and an English label. Admins add, rename and turn options off/on ONLY through the RPCs ref_option_add / ref_option_update /
 * ref_option_set_active (SECURITY DEFINER, admin-checked on the server); there are no direct table writes. Renaming never
 * changes saved shipments (they store the code). Turned-off options stay on old shipments but are not offered for new ones.
 * Used by shipments_v2.js (Other crops form + Configurations button) and shipments_lists_config.js (the Configurations page).
 * createElement + textContent only (no innerHTML with data). Does nothing until a caller mounts it.
 */
(function(){
'use strict';
var LISTS=[
  ['crop','Crop','المحصول'],
  ['packing_station','Packing station','محطه التعبئه'],
  ['client','Client','العميل'],
  ['country','Country','الدولة'],   /* 2026-12-24 (Tarek): shared by all Field crops + Potatoes; shipments save the English name */
  ['port','Shipping port','ميناء الشحن'],
  ['farm','Farm','المزرعه'],
  ['transport','Vessel / transport','اسم المركب'],
  ['packing_type','Packing type','العبوة'],
  ['sector','Sector','القطاع'],['crop_season','Crop season','الموسم'],['pivot','Pivot','البيفوت'],['grade','Grade','التصنيف'],
  ['size','Size 2','الحجم2'],['crop_type','Crop type','محصول'],['brand','Brand','براند'],['bag_colour','Jumbo / sack colour','لون الجامب / الشيكاره'],
  ['operation','Operation','نوع تشغيل'],['condition','Condition','الحاله']
];
var PRODUCT='other_crops';
/* 2026-12-22 (Tarek): the same panel for Potatoes — its 12 Pivots lists in ref_options (product 'potatoes'). Stations, clients,
   countries and ports are shared master lists (Admin > System config), not here. Potatoes saves the option's TEXT, not its code. */
/* 2026-12-24 (Tarek): superseded: Potatoes now shares every list below except Grade and Size 2 (see SHARED). */
/* 2026-12-22 (Tarek): + Client = the SHARED Field crops client list (product other_crops; linked to the Admin 'Field crops clients' card) */
var PT_LISTS_KEYS=['grade','size'];   /* 2026-12-24 (Tarek): the only lists Potatoes keeps on its own; every other list is shared (product other_crops) */
function prodOf(p){return p==='potatoes'?'potatoes':PRODUCT;}
/* v0.2 (Ash): no writes in this build. Add / rename / turn off only show PENDING (no RPC is called). A later commit turns
   this on, after the OC DB package is applied with Tarek's yes. Not a runtime switch. */
var WRITES=true;   /* 2026-12-14 (Tarek): ON — admins + Other crops list editors (server-checked by the 3 RPCs) */
var PENDING='Preview: changes turn on after the database step';   /* v0.2 P3: neutral wording */
/* v0.2: built-in copy of the DB package seed (db/src/oc_lists.py, same codes and labels; generated, ASCII escapes).
   Used read-only when public.ref_options can't be read yet (table missing before the DB step), so the dropdowns still work. */
var SEED=[["crop","CROP_SWEET_POTATO","\u0628\u0637\u0627\u0637\u0627","Sweet potato",0],["crop","CROP_BUTTERNUT","\u0642\u0631\u0639 \u0639\u0633\u0644\u0649","Butternut squash",0],["crop","CROP_ONION","\u0628\u0635\u0644","Onion",0],["crop","CROP_CARROT","\u062c\u0632\u0631","Carrot",0],["crop","CROP_BROCCOLI","\u0628\u0631\u0648\u0643\u0644\u0649","Broccoli",0],["crop","CROP_GARLIC","\u062b\u0648\u0645","Garlic",0],["crop","CROP_RADISH","\u0641\u062c\u0644","Radish",0],["packing_station","STN_MARIAM","\u0645\u0631\u064a\u0645","Mariam",0],["packing_station","STN_KAFR_ELZAYAT","\u0643\u0641\u0631 \u0627\u0644\u0632\u064a\u0627\u062a","Kafr El Zayat",0],["packing_station","STN_TAG","\u062a\u0627\u062c","Tag",0],["packing_station","STN_ELAMAL","\u0627\u0644\u0627\u0645\u0644","El Amal",0],["packing_station","STN_RASHED_COLD","\u062b\u0644\u0627\u062c\u0647 \u0645\u0624\u0633\u0633\u0647 \u0631\u0627\u0634\u062f","Rashed cold store",0],["packing_station","STN_ELSEIF","\u0627\u0644\u0633\u064a\u0641","El Seif",0],["packing_station","STN_RAYA","\u0631\u0627\u064a\u0627","Raya",0],["packing_station","STN_ELTAYSEER","\u0627\u0644\u062a\u064a\u0633\u064a\u0631","El Tayseer",0],["packing_station","STN_ELRAWDA","\u0627\u0644\u0631\u0648\u0636\u0647","El Rawda",0],["packing_station","STN_ELMOSTAQBAL_COLD","\u062b\u0644\u0627\u062c\u0647 \u0627\u0644\u0645\u0633\u062a\u0642\u0628\u0644","El Mostaqbal cold store",0],["packing_station","STN_ELHOLANDIA","\u0627\u0644\u0647\u0648\u0644\u0627\u0646\u062f\u064a\u0647","El Holandia",0],["packing_station","STN_ELALAMIA","\u0627\u0644\u0639\u0627\u0644\u0645\u064a\u0647","El Alamia",0],["packing_station","STN_ELANWAR","\u0627\u0644\u0627\u0646\u0648\u0627\u0631","El Anwar",0],["client","CLT_DANKERS","Dankers","Dankers",0],["client","CLT_LWM","LWM","LWM",0],["client","CLT_LENTA","LENTA","LENTA",0],["client","CLT_RGS","RGS","RGS",0],["client","CLT_PREMIUM_GLOBAL_FOODS","PREMUM GLOBAL FOODS","Premium Global Foods",0],["client","CLT_VERNY","VERNY","VERNY",0],["client","CLT_TANDAR","TANDAR","TANDAR",0],["client","CLT_TANDER","TANDER","TANDER",0],["client","CLT_CARREFOUR","\u0643\u0627\u0631\u0641\u0648\u0631","Carrefour",0],["client","CLT_CARREFOUR_DUBAI","CARREFOUY DUBAI","Carrefour Dubai",0],["client","CLT_FUTURTASTE","FUTURTASTE","FUTURTASTE",0],["client","CLT_MILES","Miles","Miles",0],["client","CLT_X5","X5","X5",0],["client","CLT_SEVILLANA","Sevillana","Sevillana",0],["client","CLT_METRO","METRO","METRO",0],["client","CLT_ETTEHAD_ELMONTAGEEN","\u0627\u062a\u062d\u0627\u062f \u0627\u0644\u0645\u0646\u062a\u062c\u064a\u0646","Producers Union",0],["client","CLT_SEL","SE&L","SE&L",0],["client","CLT_AL_GAMIL","AL GAMIL","AL GAMIL",0],["client","CLT_TOMATO_KING","TOMATO KING","TOMATO KING",0],["client","CLT_KUWAIT_INDO","kuwait indo","Kuwait Indo",0],["client","CLT_DE_FRUITS","De fruits","De fruits",0],["client","CLT_ROBERT_DEBONO","ROBERT DEBONO","ROBERT DEBONO",0],["client","CLT_MELENDEZ","MELENDEZ","MELENDEZ",0],["client","CLT_LAVKA","LAVKA","LAVKA",0],["client","CLT_EUROTORG","EUROTORG","EUROTORG",0],["client","CLT_AGUILAR","AGUILAR","AGUILAR",0],["client","CLT_LAZARO","LAZARO","LAZARO",0],["port","PORT_ALEXANDRIA","\u0627\u0644\u0625\u0633\u0643\u0646\u062f\u0631\u064a\u0629","Alexandria",0],["port","PORT_EAST_TAFREEA","\u0634\u0631\u0642 \u0627\u0644\u062a\u0641\u0631\u064a\u0639\u0629","East Port Said (Tafreea)",0],["port","PORT_DAMIETTA","\u062f\u0645\u064a\u0627\u0637","Damietta",0],["port","PORT_SAFAGA","\u0633\u0641\u0627\u062c\u0627","Safaga",0],["port","PORT_DEKHEILA","\u0627\u0644\u062f\u062e\u064a\u0644\u0629","Dekheila",0],["port","PORT_SOKHNA","\u0627\u0644\u0639\u064a\u0646 \u0627\u0644\u0633\u062e\u0646\u0647","Ain Sokhna",0],["port","PORT_PORT_SAID","\u0628\u0648\u0631\u0633\u0639\u064a\u062f","Port Said",0],["port","PORT_PORT_SAID_EAST","\u0628\u0648\u0631\u0633\u0639\u064a\u062f \u0634\u0631\u0642","Port Said East",0],["farm","FARM_SUPPLIERS","\u0645\u0648\u0631\u062f\u064a\u0646","Suppliers",0],["farm","FARM_MARIAM","\u0645\u0631\u064a\u0645","Mariam",0],["farm","FARM_SALMA","\u0633\u0644\u0645\u0649","Salma",0],["farm","FARM_HALIMA","\u062d\u0644\u064a\u0645\u0647","Halima",0],["farm","FARM_RAMY_KHATTAB","\u0631\u0627\u0645\u0649 \u062e\u0637\u0627\u0628",null,0],["farm","FARM_AHMED_SHAWKY","\u0627\u062d\u0645\u062f \u0634\u0648\u0642\u0649",null,0],["farm","FARM_HAMDY_ABDELDAYEM","\u062d\u0645\u062f\u0649 \u0639\u0628\u062f \u0627\u0644\u062f\u0627\u064a\u0645",null,0],["farm","FARM_ELOLA_FOOD","\u0627\u0644\u0639\u0644\u0627 \u0644\u0644\u0635\u0646\u0627\u0639\u0627\u062a \u0627\u0644\u063a\u0630\u0627\u0626\u064a\u0629",null,0],["farm","FARM_AHMED_FATHY_ZAGHLOUL","\u0627\u062d\u0645\u062f \u0641\u062a\u062d\u0649 \u0632\u063a\u0644\u0648\u0644",null,0],["farm","FARM_DAKAHLIA_CO","\u0634\u0631\u0643\u0647 \u0627\u0644\u062f\u0642\u0647\u0644\u064a\u0647",null,0],["farm","FARM_ELANWAR","\u0627\u0644\u0627\u0646\u0648\u0627\u0631",null,0],["farm","FARM_ELANWAR_INTL","\u0634\u0631\u0643\u0647 \u0627\u0644\u0627\u0646\u0648\u0627\u0631 \u0627\u0644\u062f\u0648\u0644\u064a\u0647 (\u0645\u0635\u0637\u0641\u0649)",null,0],["farm","FARM_WAHEED_FATTOUH","\u0648\u062d\u064a\u062f \u0641\u062a\u0648\u062d \u0625\u0628\u0631\u0627\u0647\u064a\u0645",null,0],["farm","FARM_WAHEED_KHEIRALLAH","\u0648\u062d\u064a\u062f \u062e\u064a\u0631 \u0627\u0644\u0644\u0647",null,0],["farm","FARM_EMAD_SHAWKY","\u0639\u0645\u0627\u062f \u0634\u0648\u0642\u0649 \u0623\u0646\u0648\u0631",null,0],["farm","FARM_WAEL_MOHAMED_KAMAL","\u0648\u0627\u0626\u0644 \u0645\u062d\u0645\u062f \u0643\u0645\u0627\u0644",null,0],["farm","FARM_MOHAMED_KHATTAB","\u0645\u062d\u0645\u062f \u062e\u0637\u0627\u0628",null,0],["farm","FARM_WAEL_KHEIRALLAH","\u0648\u0627\u0626\u0644 \u062e\u064a\u0631 \u0627\u0644\u0644\u0647",null,0],["farm","FARM_ESLAM_KHATTAB","\u0627\u0633\u0644\u0627\u0645 \u062e\u0637\u0627\u0628",null,0],["farm","FARM_SALAH_ABBASY","\u0635\u0644\u0627\u062d \u0639\u0628\u062f \u0627\u0644\u0639\u0644\u064a\u0645 \u0627\u0644\u0639\u0628\u0627\u0633\u0649",null,0],["farm","FARM_ESLAM_BAHY","\u0627\u0633\u0644\u0627\u0645 \u0645\u062d\u0645\u062f \u0628\u0627\u0647\u0649",null,0],["farm","FARM_SHAWKY_ANWAR","\u0634\u0648\u0642\u0649 \u0623\u0646\u0648\u0631 \u0645\u062d\u0645\u062f",null,0],["farm","FARM_GHAZAL_KORESH","\u063a\u0632\u0627\u0644 \u0645\u062d\u0645\u062f \u0639\u0628\u062f \u0627\u0644\u0641\u062a\u0627\u062d \u0642\u0631\u064a\u0634",null,0],["farm","FARM_MOHAMED_EID","\u0645\u062d\u0645\u062f \u0639\u064a\u062f",null,0],["farm","FARM_MINYA_CO","\u0634\u0631\u0643\u0647 \u0627\u0644\u0645\u0646\u064a\u0627",null,0],["transport","TRN_CONTAINER","\u062d\u0627\u0648\u064a\u0627\u062a","Containers",0],["transport","TRN_REEFER","\u0628\u0631\u0627\u062f","Reefer truck",0],["packing_type","PACK_JUMBO","\u062c\u0627\u0645\u0628","Jumbo bag",1],["packing_type","PACK_CARTON","\u0643\u0631\u062a\u0648\u0646","Carton",0],["packing_type","PACK_BENZ","\u0628\u0646\u0632","Benz (carton bin)",1],["packing_type","PACK_BASKET","\u0628\u0627\u0633\u0643\u062a","Basket",0],["packing_type","PACK_SACK","\u0634\u064a\u0643\u0627\u0631\u0647","Sack",0]];
var CSS=[   /* same values as the Orchards window (.sv2c / .sv2l in shipments_lists_config.js, shipments_lists.js) */
'.sv2r{display:grid;gap:12px;font-size:13px;color:var(--text,#222)}',
'.sv2r-note{font-size:12.5px;line-height:1.5;border-radius:10px;padding:9px 12px;background:var(--card,#fff);border:1px solid var(--border,#e2e2dc)}',
'.sv2r-groups{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:10px}',
'.sv2r-gt{font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:var(--text3,#777);margin-bottom:6px}',
'.sv2r-chips{display:flex;flex-wrap:wrap;gap:6px}',
'.sv2r-chip{font:500 12.5px var(--font-body,inherit);border:1px solid var(--border2,#ccd);background:var(--card,#fff);color:var(--text2,#333);border-radius:20px;padding:6px 12px;cursor:pointer;min-height:32px}',
'.sv2r-chip[aria-pressed="true"]{background:var(--accent,#1c5c3c);border-color:var(--accent,#1c5c3c);color:#fff}',
'.sv2r-card{background:var(--card,#fff);border:1px solid var(--border,#e2e2dc);border-radius:12px;padding:14px;display:grid;gap:10px;grid-template-columns:minmax(0,1fr)}',
'.sv2r-card h3{margin:0;font:600 17px var(--font-display,inherit)}',
'.sv2r-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center}',
'.sv2r-bar input,.sv2r-bar select,.sv2r-tbl input[type=text],.sv2r-tbl select{background:var(--card,#fff);border:1px solid var(--border2,#ccd);border-radius:8px;padding:7px 10px;font:13px var(--font-body,inherit);color:var(--text,#222);min-height:36px}',
'.sv2r-bar input[type=search]{flex:1 1 220px}.sv2r-fi+.sv2r-fi,.sv2r-fi+.sv2r-sw{margin-top:4px}.sv2r-fi input{width:min(280px,100%)}',
'.sv2r-btn{font:500 13px var(--font-body,inherit);border-radius:var(--r,8px);padding:7px 14px;border:1px solid var(--accent,#1c5c3c);background:var(--accent,#1c5c3c);color:#fff;cursor:pointer;white-space:nowrap}.sv2r-btn.sm{padding:4px 10px;font-size:12px;min-height:32px}',
'.sv2r-btn:hover{background:var(--accent2,#4a8c62);border-color:var(--accent2,#4a8c62)}',
'.sv2r-link{background:none;border:none;color:var(--accent,#1c5c3c);text-decoration:underline;cursor:pointer;font:500 12.5px var(--font-body,inherit);min-height:32px;padding:0 4px}',
'.sv2r-tw{overflow-x:auto}',
'.sv2r-tbl{border-collapse:collapse;width:100%;min-width:560px}',
'.sv2r-tbl th{font-size:10.5px;letter-spacing:.06em;text-transform:uppercase;color:var(--text3,#777);text-align:left;padding:7px 8px;border-bottom:2px solid var(--border2,#ccd)}',
'.sv2r-tbl td{padding:7px 8px;border-bottom:1px solid var(--bg2,#eee);vertical-align:middle}',
'.sv2r-tbl tr.off td.v{color:var(--text3,#888);text-decoration:line-through}',
'.sv2r-pill{font-size:11px;padding:1px 8px;border-radius:20px;background:#efeafd;color:#5b3cc4;border:1px solid #d8cdfa;display:inline-block;white-space:nowrap}',
'.sv2r-sw{display:inline-flex;align-items:center;gap:6px;cursor:pointer;min-height:32px}',
'.sv2r-lbl{font-size:12px;color:#6b7280}',
'.sv2r-msg{font-size:12.5px}.sv2r-msg:empty{display:none}.sv2r-msg.err{color:var(--red,#b42318)}.sv2r-msg.ok{color:var(--green,#1c7c3c)}.sv2r-msg.info{color:var(--text2,#555)}',
'.sv2r-count{font-size:12px;color:var(--text3,#777)}',
'.sv2r-ovl{position:fixed;inset:0;background:rgba(10,20,15,.35);z-index:9000;display:flex;align-items:flex-start;justify-content:center;padding:4vh 12px;overflow:auto}',
'.sv2r-panel{background:#f7f7f4;color:var(--text,#222);border-radius:14px;box-shadow:0 12px 40px rgba(0,0,0,.25);width:min(1100px,100%);max-height:92vh;display:flex;flex-direction:column;font:13px var(--font-body,inherit)}',
'.sv2r-ph{display:flex;align-items:center;gap:10px;padding:14px 18px;border-bottom:1px solid var(--border,#e2e2dc)}.sv2r-ph h2{font:600 18px var(--font-display,inherit);margin:0;flex:1}',
'.sv2r-pb{padding:14px 18px;overflow:auto}',
'.sv2r-x{border:1px solid var(--border2,#ccd);background:var(--card,#fff);border-radius:8px;min-width:36px;min-height:36px;cursor:pointer;font-size:15px}',
'.sv2r-chip:focus-visible,.sv2r-btn:focus-visible,.sv2r-link:focus-visible,.sv2r-x:focus-visible{outline:2px solid var(--accent,#1c5c3c);outline-offset:2px}',
'@media (max-width:700px){.sv2r-ovl{padding:0}.sv2r-panel{border-radius:0;max-height:100vh;min-height:100vh}.sv2r-bar input,.sv2r-bar select,.sv2r-tbl input[type=text],.sv2r-tbl select{font-size:16px;min-height:44px}.sv2r-chip,.sv2r-btn.sm,.sv2r-link{min-height:44px}}'
].join('\n');
function css(){if(document.getElementById('sv2r-css'))return;var s=document.createElement('style');s.id='sv2r-css';s.textContent=CSS;document.head.appendChild(s);}
function mk(tag,cls,text){var e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=String(text);return e;}
function clear(n){while(n&&n.firstChild)n.removeChild(n.firstChild);}
function listLabel(k){for(var i=0;i<LISTS.length;i++)if(LISTS[i][0]===k)return LISTS[i];return [k,k,k];}
/* the server error text is shown when it is one of ours (22023 / 23505 raised by the RPCs); never raw SQL */
function errText(e){
  if(!e)return 'Something went wrong. Try again.';
  if(e.code==='42501')return /linked to the master list/.test(String(e.message||''))?'This name is linked to System config, so it can\u2019t be changed here yet. Ask an admin.':'Only admins and this list\u2019s editor can change it.';
  if(e.code==='23505')return 'That name is already in this list (matching ignores case, hidden characters and extra spaces).';
  if(e.code==='22023'||e.code==='23514'){var m=String(e.message||'');return m&&m.length<200?m:'That value is not allowed.';}
  if(/Failed to fetch|NetworkError/i.test(String(e.message||'')))return 'No connection. Nothing was saved.';
  return 'Couldn\u2019t save. Try again.';
}
/* read every option of the 7 lists (RLS: users who can read other crops shipments) */
function seedData(){var rows=SEED.map(function(x,i){return {code:x[1],list_key:x[0],label_ar:x[2],label_en:x[3],active:true,is_bulk:!!x[4],sort_order:i+1};});
  var byList={},byCode={};rows.forEach(function(o){(byList[o.list_key]=byList[o.list_key]||[]).push(o);byCode[o.code]=o;});
  return {rows:rows,byList:byList,byCode:byCode,seed:true};}
/* table not there yet (PostgREST PGRST205 / 42P01 / 404) -> the built-in seed; a permission error stays an error */
function isMissing(e){if(!e)return false;var c=String(e.code||''),st=e.status||(e.context&&e.context.status);
  return c==='PGRST205'||c==='42P01'||c==='PGRST202'||st===404||/does not exist|Could not find the table/i.test(String(e.message||''));}
function load(sb,product){
  var p=prodOf(product);
  return loadDb(sb,p).catch(function(e){if(p===PRODUCT&&isMissing(e))return seedData();throw e;});
}
function loadDb(sb,p){
  return Promise.resolve(sb.from('ref_options').select('code,list_key,label_ar,label_en,active,is_bulk,sort_order')
      .eq('product_id',p||PRODUCT).order('sort_order').order('label_ar')).then(function(r){
    if(!r||r.error)throw (r&&r.error)||new Error('read failed');
    var byList={},byCode={};
    (r.data||[]).forEach(function(o){(byList[o.list_key]=byList[o.list_key]||[]).push(o);byCode[o.code]=o;});
    return {rows:r.data||[],byList:byList,byCode:byCode};
  });
}
/* 2026-12-24 (Tarek): the Orchards Configurations design (shipments_lists_config.js): grouped list chips, search + product filter +
   Add value, table Value / Applies to product / Active / Edit. ONE window for all 8 Field crops (Potatoes included); it opens on the
   product it was opened from. Writes are the same 3 RPCs; the server decides who may write. */
var GROUPS=[['Clients & markets',['client','country']],['Packing',['packing_type','brand','bag_colour','size','grade']],
  ['Farming',['crop','farm','pivot','sector','crop_type','crop_season']],['Logistics',['packing_station','port','transport','operation','condition']]];
/* one list (product other_crops) for Potatoes and every other Field crop */
var SHARED={client:1,country:1,packing_station:1,port:1,farm:1,pivot:1,sector:1,crop_season:1,crop_type:1,packing_type:1,brand:1,bag_colour:1,operation:1,condition:1};
var EN_FIRST={client:1,country:1};    /* the English name is the main one; every other list shows the Arabic (sheet) label first */
var BY_CODE={crop:1,packing_station:1,client:1,port:1,farm:1,transport:1,packing_type:1};   /* Other Field crops shipments save the code; the rest save the name */
var PILL={other_crops:'Other Field crops',potatoes:'Potatoes'};
var NOTES={client:'One list for Potatoes and every other Field crop, linked to the Admin \u201cField crops clients\u201d card: a change here changes it there too.',
  country:'One list for Potatoes and every other Field crop. Shipments save the English name, so a rename only changes new shipments. Separate from System config \u203a Countries.',
  packing_station:'One list for Potatoes and every other Field crop. Used by shipments only: turning a station on or off here doesn\u2019t change packhouses in System config or inspections.'};
var NOTE_SHARED='One list for Potatoes and every other Field crop: a value turned off here is off for all of them.';
function inPT(k){return PT_LISTS_KEYS.indexOf(k)>=0;}
function hasBoth(k){return !SHARED[k]&&inPT(k);}
function renameText(k,p){
  if(SHARED[k]&&BY_CODE[k])return 'Renamed. Other Field crops shipments show the new name; saved Potatoes shipments keep the old one.';
  if(p!=='potatoes'&&BY_CODE[k])return 'Renamed. Saved shipments show the new name too.';
  return 'Renamed. New shipments get the new name; saved ones keep the old one.';}
function mountEditor(root,opts){
  css();opts=opts||{};var sb=opts.sb,P=prodOf(opts.product),dead=false;
  var st={key:opts.listKey||'client',prod:P,q:'',data:null,mp:null,msg:null,editing:null,busy:false};
  var box=mk('div','sv2r');root.appendChild(box);
  var note=mk('div','sv2r-note');
  note.appendChild(mk('b',null,'Admins and the list editor add, rename or turn off values for all Field crops, Potatoes included. '));
  note.appendChild(document.createTextNode('Intake editors pick values only. Turning off a value never changes shipments that already have it saved.'));
  box.appendChild(note);
  var groups=mk('div','sv2r-groups');box.appendChild(groups);
  var card=mk('div','sv2r-card');box.appendChild(card);
  function can(p){return !st.mp||st.mp.indexOf(p)>=0;}
  function drawGroups(){clear(groups);GROUPS.forEach(function(g){var b=mk('div');b.appendChild(mk('div','sv2r-gt',g[0]));var cs=mk('div','sv2r-chips');cs.setAttribute('role','group');cs.setAttribute('aria-label',g[0]);
    g[1].forEach(function(k){var c=mk('button','sv2r-chip',listLabel(k)[1]);c.type='button';c.setAttribute('data-list',k);c.setAttribute('aria-pressed',st.key===k?'true':'false');
      c.addEventListener('click',function(){if(st.busy)return;st.key=k;st.prod=P;st.editing=null;st.msg=null;st.q='';drawGroups();if(st.data)draw();
        var n=groups.querySelector('[data-list="'+k+'"]');if(n)n.focus();});cs.appendChild(c);});
    b.appendChild(cs);groups.appendChild(b);});}
  function reload(){if(!st.data){clear(card);card.appendChild(mk('div','sv2r-count','Loading\u2026'));}
    var rights=st.mp?Promise.resolve(null):Promise.resolve(sb.rpc('get_shipment_list_rights')).then(function(r){return r&&!r.error&&r.data&&Array.isArray(r.data.manage_products)?r.data.manage_products:null;},function(){return null;});
    return Promise.all([load(sb,PRODUCT),load(sb,'potatoes'),rights]).then(function(d){if(dead)return;st.data={other_crops:d[0],potatoes:d[1]};if(d[2])st.mp=d[2];draw();},
      function(e){if(dead)return;st.data=null;clear(card);card.appendChild(mk('div','sv2r-msg err',e&&e.code==='42501'?'You don\u2019t have access to these lists.':'These lists could not load. Close and try again.'));});}
  function rpc(name,args,okText){
    if(!WRITES){st.msg={info:true,t:PENDING+'. Nothing was changed.'};draw();return;}
    if(st.busy)return;st.busy=true;st.msg=null;
    Promise.resolve(sb.rpc(name,args)).then(function(r){return r;},function(e){return {error:e||{}};}).then(function(r){if(dead)return;st.busy=false;
      if(r&&r.error){st.msg={err:true,t:errText(r.error)};draw();return;}
      st.msg={t:okText};st.editing=null;if(opts.onChange)try{opts.onChange();}catch(_e){}reload();});}
  function rowsNow(){var out=[],k=st.key,add=function(p){((st.data[p].byList[k])||[]).forEach(function(o){out.push({p:p,o:o});});};
    if(!hasBoth(k)||st.prod!=='potatoes')add(PRODUCT);
    if(hasBoth(k)&&st.prod!==PRODUCT)add('potatoes');
    return out;}
  function pill(p){return mk('span','sv2r-pill',SHARED[st.key]?'All Field crops':PILL[p]);}
  function draw(){
    clear(card);var k=st.key,L=listLabel(k),both=hasBoth(k),h=mk('h3',null,L[1]+' \u00b7 ');
    h.appendChild(mk('bdi',null,L[2]));if(SHARED[k])h.appendChild(document.createTextNode(' \u00b7 all Field crops'));card.appendChild(h);
    if(NOTES[k]||SHARED[k])card.appendChild(mk('div','sv2r-note',NOTES[k]||NOTE_SHARED));
    card.appendChild(mk('div','sv2r-count','Used in: New shipment \u2192 '+L[1]+' (active values only)'));
    var bar=mk('div','sv2r-bar'),s=mk('input');s.type='search';s.placeholder='Search values\u2026';s.setAttribute('aria-label','Search values');s.value=st.q;
    s.addEventListener('input',function(){st.q=s.value;table();});bar.appendChild(s);
    if(both){var ps=mk('select');ps.setAttribute('aria-label','Filter by product');
      [['','All products'],[PRODUCT,PILL.other_crops],['potatoes',PILL.potatoes]].forEach(function(x){var o=mk('option',null,x[1]);o.value=x[0];ps.appendChild(o);});
      ps.value=st.prod;ps.addEventListener('change',function(){st.prod=ps.value;st.editing=null;st.msg=null;table();});bar.appendChild(ps);}
    if(can(PRODUCT)||(both&&can('potatoes'))){var ab=mk('button','sv2r-btn sm','+ Add value');ab.type='button';ab.setAttribute('data-act','openAdd');
      ab.addEventListener('click',function(){if(st.busy)return;st.editing={code:null,ar:'',en:'',bulk:false,p:both&&(st.prod==='potatoes'||(!st.prod&&P==='potatoes')||!can(PRODUCT))?'potatoes':PRODUCT};st.msg=null;table(true);});bar.appendChild(ab);}
    card.appendChild(bar);
    var msg=mk('div','sv2r-msg');msg.setAttribute('role','status');msg.setAttribute('aria-live','polite');card.appendChild(msg);
    var tw=mk('div','sv2r-tw');card.appendChild(tw);var cnt=mk('div','sv2r-count sv2r-n');card.appendChild(cnt);
    function drawMsg(){msg.className='sv2r-msg'+(st.msg?(st.msg.info?' info':st.msg.err?' err':' ok'):'');msg.textContent=st.msg?st.msg.t:'';}
    /* the add / rename row. What was typed stays in st.editing, so an error never clears it */
    function form(o,p){
      var E=st.editing,CO=k==='country',tr=mk('tr'),td=mk('td');tr.setAttribute('data-form',o?'rename':'add');
      function inp(f,ph,ar){var i=mk('input');i.type='text';i.maxLength=120;i.placeholder=ph;i.value=E[f];i.setAttribute('data-f',f==='ar'?'label_ar':'label_en');i.setAttribute('aria-label',ar?'Arabic name':'English name');i.setAttribute('dir','auto');
        i.addEventListener('input',function(){E[f]=i.value;});i.addEventListener('keydown',function(e){if(e.key==='Enter'){e.preventDefault();go();}});return i;}
      var ia=inp('ar','Arabic name',true),ie=inp('en',CO?'English name':'English name (optional)',false);
      (EN_FIRST[k]?[ie,ia]:[ia,ie]).forEach(function(i){var w=mk('div','sv2r-fi');w.appendChild(i);td.appendChild(w);});
      if(!o&&k==='packing_type'){var bl=mk('label','sv2r-sw'),bc=mk('input');bc.type='checkbox';bc.checked=E.bulk;bc.setAttribute('data-f','is_bulk');bc.addEventListener('change',function(){E.bulk=bc.checked;});bl.appendChild(bc);bl.appendChild(mk('span',null,'Bulk (bags, bins)'));td.appendChild(bl);}
      tr.appendChild(td);
      var tp=mk('td');
      if(!o&&both&&can(PRODUCT)&&can('potatoes')){var sp=mk('select');sp.setAttribute('aria-label','Product');[PRODUCT,'potatoes'].forEach(function(x){var op=mk('option',null,PILL[x]);op.value=x;sp.appendChild(op);});sp.value=E.p;sp.addEventListener('change',function(){E.p=sp.value;});tp.appendChild(sp);}
      else tp.appendChild(pill(o?p:E.p));
      tr.appendChild(tp);tr.appendChild(mk('td',null,!o||o.active?'Active':'Off'));
      var te=mk('td'),ok=mk('button','sv2r-btn sm',o?'Save':'Add'),cx=mk('button','sv2r-link','Cancel');ok.type=cx.type='button';ok.setAttribute('data-act',o?'saveRename':'add');
      function stop(t,i){st.msg={err:true,t:t};drawMsg();i.focus();}
      function go(){var a=E.ar.trim(),e=E.en.trim();
        if(!a)return stop('Type the Arabic name'+(k==='client'?' (or repeat the English one).':'.'),ia);
        if(CO&&!e)return stop('Type the English name: it is what shipments save.',ie);
        if(o){if(a===o.label_ar&&e===(o.label_en||'')){st.editing=null;st.msg=null;table();return;}
          rpc('ref_option_update',{p_code:o.code,p_label_ar:a,p_label_en:e,p_sort_order:null,p_is_bulk:null},renameText(k,p));}
        else {if(both&&st.prod&&st.prod!==E.p)st.prod=E.p;st.q='';
          rpc('ref_option_add',{p_product:E.p,p_list_key:k,p_label_ar:a,p_label_en:e||null,p_code:null,p_is_bulk:!!E.bulk,p_sort_order:null},'Added.');}}
      ok.addEventListener('click',go);cx.addEventListener('click',function(){st.editing=null;st.msg=null;table();});
      te.appendChild(ok);te.appendChild(cx);tr.appendChild(te);return tr;}
    function table(focus){
      drawMsg();clear(tw);var t=mk('table','sv2r-tbl'),th=mk('thead'),hr=mk('tr');
      ['Value','Applies to product','Active','Edit'].forEach(function(x){hr.appendChild(mk('th',null,x));});th.appendChild(hr);t.appendChild(th);
      var tb=mk('tbody'),q=st.q.trim().toLowerCase(),all=rowsNow(),n=0;
      if(st.editing&&!st.editing.code)tb.appendChild(form(null));
      all.forEach(function(x){var o=x.o,p=x.p;
        if(st.editing&&st.editing.code===o.code){n++;tb.appendChild(form(o,p));return;}
        if(q&&(o.label_ar+' '+(o.label_en||'')).toLowerCase().indexOf(q)<0)return;n++;
        var main=EN_FIRST[k]&&o.label_en?o.label_en:o.label_ar,sub=main===o.label_ar?o.label_en:o.label_ar;
        var r=mk('tr',o.active?null:'off'),v=mk('td','v'),b=mk('bdi',null,main);r.setAttribute('data-code',o.code);b.setAttribute('dir','auto');v.appendChild(b);
        if(sub&&sub!==main){var d=mk('div','sv2r-lbl'),sb2=mk('bdi',null,sub);sb2.setAttribute('dir','auto');d.appendChild(sb2);v.appendChild(d);}
        r.appendChild(v);var tp=mk('td');tp.appendChild(pill(p));r.appendChild(tp);
        if(!can(p)){r.appendChild(mk('td',null,o.active?'Active':'Off'));r.appendChild(mk('td','sv2r-count','Admins'));tb.appendChild(r);return;}
        var at=mk('td'),lab=mk('label','sv2r-sw'),cb=mk('input');cb.type='checkbox';cb.checked=!!o.active;cb.setAttribute('data-act','toggle');cb.setAttribute('aria-label',(o.active?'Turn off ':'Turn on ')+main);
        cb.addEventListener('change',function(){if(st.busy){cb.checked=!cb.checked;return;}
          /* v0.2 P3 (Pixel): confirm before turning an option off */
          if(!cb.checked&&!window.confirm('Turn off \u201c'+main+'\u201d? Saved shipments keep it; new shipments can\u2019t pick it.')){cb.checked=true;return;}
          rpc('ref_option_set_active',{p_code:o.code,p_active:cb.checked},cb.checked?'Turned on.':'Turned off. Old shipments keep it; new ones can\u2019t pick it.');});
        lab.appendChild(cb);lab.appendChild(mk('span',null,o.active?'Active':'Off'));at.appendChild(lab);r.appendChild(at);
        var et=mk('td'),eb=mk('button','sv2r-link','Rename');eb.type='button';eb.setAttribute('data-act','rename');eb.setAttribute('aria-label','Rename '+main);
        eb.addEventListener('click',function(){if(st.busy)return;st.editing={code:o.code,ar:o.label_ar,en:o.label_en||''};st.msg=null;table(true);});et.appendChild(eb);r.appendChild(et);
        tb.appendChild(r);});
      if(!n&&!(st.editing&&!st.editing.code)){var er=mk('tr'),ed=mk('td','sv2r-count',all.length?'No values match.':'No values yet.');ed.colSpan=4;er.appendChild(ed);tb.appendChild(er);}
      t.appendChild(tb);tw.appendChild(t);
      cnt.textContent=all.length+' value'+(all.length===1?'':'s')+' \u00b7 '+all.filter(function(x){return x.o.active;}).length+' on'+(q?' \u00b7 '+n+' shown':'');
      if(focus){var f=tw.querySelector('[data-form] input');if(f)f.focus();}
    }
    table();
  }
  drawGroups();reload();
  return {reload:reload,detach:function(){dead=true;clear(root);}};
}
/* stand-alone window (Configurations button on the Field crops shipment lists), same shell as the Orchards one */
function openPanel(opts){
  css();opts=opts||{};
  var ovl=mk('div','sv2r-ovl'),p=mk('div','sv2r-panel');p.setAttribute('role','dialog');p.setAttribute('aria-modal','true');p.setAttribute('aria-labelledby','sv2r-title');
  var h=mk('div','sv2r-ph'),t=mk('h2',null,'Configurations \u00b7 Field crops lists');t.id='sv2r-title';
  var x=mk('button','sv2r-x','\u2715');x.type='button';x.setAttribute('aria-label','Close');
  h.appendChild(t);h.appendChild(x);p.appendChild(h);var body=mk('div','sv2r-pb');p.appendChild(body);ovl.appendChild(p);var last=document.activeElement;document.body.appendChild(ovl);
  var ed;
  function close(){document.removeEventListener('keydown',key,true);if(ed)ed.detach();if(ovl.parentNode)ovl.parentNode.removeChild(ovl);if(opts.onClose)try{opts.onClose();}catch(_e){}if(last&&last.focus)try{last.focus();}catch(_e){}}
  function key(e){if(e.key==='Escape'){e.preventDefault();close();}}
  x.addEventListener('click',close);ovl.addEventListener('mousedown',function(e){if(e.target===ovl)close();});document.addEventListener('keydown',key,true);
  ed=mountEditor(body,{sb:opts.sb,product:opts.product,listKey:opts.listKey,onChange:opts.onChange});x.focus();
  return {close:close,editor:ed};
}
window.SV2Ref={LISTS:LISTS,PRODUCT:PRODUCT,WRITES:WRITES,PENDING:PENDING,SEED:SEED,load:load,mountEditor:mountEditor,openPanel:openPanel,errText:errText};
})();
