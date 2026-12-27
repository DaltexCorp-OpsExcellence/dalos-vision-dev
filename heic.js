/* HEIC photos (2026-12-27): phones save photos as HEIC and only Safari can draw them. DalosHeic.Img is an <img> that converts a HEIC
   photo to JPG in the viewer's browser. Nothing changes at upload, and the stored file is never touched.
   Any other photo renders as a plain <img>. The converter (vendor/, ~0.8 MB zipped, runs in a worker) loads only when a photo needs it. */
(function(){
'use strict';
var h=React.createElement,LIB='vendor/heic-to-1.6.7.js',KEEP=40,TIMEOUT=120000;   /* a 12-megapixel photo takes about 6 s on a laptop, longer on a phone */
var jobs={},queue=[],busy=false,lib=null;
function isHeic(x){return /hei[cf]/i.test(x.mime||'')||/\.hei[cf]$/i.test(x.name||'')||/\.hei[cf](\?|$)/i.test(x.src||'');}
function keyOf(u){return String(u||'').split('?')[0];}   /* signed links change every few minutes, the photo does not */
function loadLib(){
  if(!lib)lib=new Promise(function(ok,no){
    if(window.HeicTo){ok(window.HeicTo);return;}
    var s=document.createElement('script');s.src=LIB;
    s.onload=function(){window.HeicTo?ok(window.HeicTo):no(new Error('converter missing'));};
    s.onerror=function(){s.remove();no(new Error('converter did not load'));};
    document.head.appendChild(s);
  }).catch(function(e){lib=null;throw e;});   /* a failed download can be tried again */
  return lib;
}
function limit(p){var t;return Promise.race([p,new Promise(function(_,no){t=setTimeout(function(){no(new Error('timed out'));},TIMEOUT);})]).finally(function(){clearTimeout(t);});}
/* Safari draws it as it is; so does a photo that is named .heic but was already saved as JPG */
function draws(url){return new Promise(function(ok){var i=new Image();i.onload=function(){ok(true);};i.onerror=function(){ok(false);};i.src=url;});}
/* each photo is downloaded once; the next one in line downloads while this one is converted */
function load(j){if(!j.blob){j.blob=fetch(j.src).then(function(r){if(!r.ok)throw new Error('HTTP '+r.status);return r.blob();});j.blob.catch(function(){});}return j.blob;}
function convert(j){
  return load(j).then(function(b){
    var u=URL.createObjectURL(b);
    return draws(u).then(function(yes){
      if(yes)return {url:u};
      URL.revokeObjectURL(u);
      return loadLib().then(function(lib){return lib({blob:b,type:'image/jpeg',quality:0.85});}).then(function(out){return {url:URL.createObjectURL(out)};});
    });
  });
}
function tell(j){j.subs.slice().forEach(function(f){f();});}
function trim(){
  var idle=Object.keys(jobs).filter(function(k){return jobs[k].url&&!jobs[k].subs.length;});
  idle.slice(0,Math.max(0,idle.length-KEEP)).forEach(function(k){URL.revokeObjectURL(jobs[k].url);delete jobs[k];});
}
/* one photo at a time, so a phone is not asked to hold several full-size photos at once */
function next(){
  if(busy)return;
  var j=queue.shift();if(!j)return;
  if(!j.subs.length){delete jobs[j.key];next();return;}   /* the page was closed meanwhile */
  busy=true;if(queue[0])load(queue[0]);
  limit(convert(j)).then(function(r){j.state='ok';j.url=r.url;},
    function(e){j.state='bad';console.warn('[HEIC] could not show the photo:',e&&e.message||e);}).then(function(){busy=false;j.blob=null;tell(j);trim();next();});
}
function want(src){
  var k=keyOf(src),j=jobs[k];
  if(!j||(j.state==='bad'&&!j.subs.length)){j=jobs[k]={key:k,src:src,state:'wait',subs:[]};queue.push(j);}
  else if(j.state==='wait')j.src=src;
  return j;
}
function downloadUrl(src,name){return /^http/.test(src)?src+(src.indexOf('?')<0?'?':'&')+'download='+encodeURIComponent(name||''):src;}
function Img(props){
  var heic=!!props.src&&isHeic(props),key=heic?keyOf(props.src):'',tick=React.useState(0)[1];
  React.useEffect(function(){
    if(!key)return;
    var j=want(props.src),f=function(){tick(function(n){return n+1;});};
    j.subs.push(f);f();setTimeout(next,0);
    return function(){j.subs=j.subs.filter(function(x){return x!==f;});};
  },[key]);
  var p=Object.assign({},props);delete p.mime;delete p.name;var small=!!props['data-small'];   /* thumbnail: short text. Large ones always sit on the dark viewer */
  if(!heic)return h('img',p);
  var j=jobs[key];
  if(j&&j.state==='ok'){p.src=j.url;return h('img',p);}
  var box={display:'flex',flexDirection:'column',gap:8,alignItems:'center',justifyContent:'center',textAlign:'center',width:'100%',height:'100%',lineHeight:1.3,
    color:small?'inherit':'#fff',fontSize:small?10.5:14,padding:small?3:20,boxSizing:'border-box'};
  if(j&&j.state==='bad')return h('span',{style:box,role:'img','aria-label':'Photo can’t be shown'},small?'Can’t show photo':'This photo can’t be shown in this browser.',
    small?null:h('a',{href:downloadUrl(props.src,props.name),style:{color:'inherit',textDecoration:'underline'},onClick:function(e){e.stopPropagation();}},'Download the photo'));
  return h('span',{style:box,'aria-busy':true},'Loading photo…');
}
window.DalosHeic={Img:Img,isHeic:isHeic};
})();
