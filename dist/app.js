// Mushaf viewer (QCF v1): two-page / single-page+translation, dark mode, ayah player, in-app data download
const $ = s => document.querySelector(s);
const ar = n => String(n).replace(/\d/g, d => "٠١٢٣٤٥٦٧٨٩"[d]);
const pad = (n,w=3)=>String(n).padStart(w,"0");
const LS = (k,d)=> localStorage[k]===undefined ? d : JSON.parse(localStorage[k]);
const TAURI = window.__TAURI__ && window.__TAURI__.core;
const SV = (k,v)=>{ localStorage[k]=JSON.stringify(v); if(TAURI) TAURI.invoke("set_setting",{key:k,value:JSON.stringify(v)}).catch(()=>{}); };
const API = "https://api.quran.com/api/v4";
const FONT_CDN = p => `https://verses.quran.foundation/fonts/quran/hafs/v1/woff2/p${p}.woff2`;
const ED_LIST = "https://cdn.jsdelivr.net/gh/fawazahmed0/quran-api@1/editions.json";
const TZ_LIST="https://tanzil.net/trans/", TZ_URLS=id=>[`https://tanzil.net/trans/${id}`,`https://tanzil.net/trans/?transID=${id}&type=txt-2`];
const ED_URL = (ed,s) => `https://cdn.jsdelivr.net/gh/fawazahmed0/quran-api@1/editions/${ed}/${s}.json`;

let lang = LS("lang","ckb");
if(lang==="kmr"){ lang="ckb"; SV("lang",lang); }              // Badini was removed
const t = k => (I18N[lang]&&I18N[lang][k]) || I18N.en[k] || k;
function applyLang(){
  document.documentElement.lang = lang;
  document.body.classList.toggle("uiltr", !RTL_LANGS.includes(lang));
  document.querySelectorAll("[data-t]").forEach(e=>e.title=t(e.dataset.t));
  buildTransBar();
  const pt=$("#pTitle"); if(pt) pt.title=t("surahs");
}
const DL_ICON = `<svg viewBox="0 0 24 24"><path d="M12 4v11m0 0l-4-4m4 4l4-4M5 20h14"/></svg>`;
let surahColor=LS("surahColor","#1f6b45"), quranFontSize=LS("quranFontSize",29);
document.documentElement.style.setProperty("--surah-color",surahColor);
document.documentElement.style.setProperty("--qfs",quranFontSize+"px");
let mode = LS("mode","spread");           // "spread" | "single"
let page = LS("page",1);                // spread: right (odd) page; single: current page
let dark = LS("dark",false), fscale = LS("fscale",100);
// translation / tafsir sources the user ticked (ids: "u:…" = own uploaded file, "tz:…" = Tanzil, anything else = jsDelivr lists)
let USRC=LS("usrc",[]), selTr=LS("selTr",null), selTaf=LS("selTaf",null), SRCNAME=LS("srcname",{}), trFont=LS("trFont",""), pageTheme=LS("pageTheme","cream"), showPattern=LS("pattern",true);
if(["vazirmatn","plex","lateef","amiri","scheherazade","naskh","system"].includes(trFont)){ trFont=""; SV("trFont",""); }   // old bundled-font choices -> system default
if(selTr===null){ const e=LS("edition",null); selTr=e?[e]:[]; SV("selTr",selTr); }          // migrate the old single choice
if(selTaf===null){ const e=LS("tafsir",null); selTaf=e?[e]:[]; SV("selTaf",selTaf); }
let showTrBox=LS("showTrBox",true), showTafBox=LS("showTafBox",true), trSize=LS("trSize",16), lastTransD=null;
function reportError(msg){                                  // never fail silently: log it (app.log in the data folder) and show a small notice
  console.error(msg); try{ if(TAURI) TAURI.invoke("log_line",{text:String(msg).slice(0,2000)}).catch(()=>{}); }catch(e){}
  let el=document.getElementById("errToast"); if(!el){ el=document.createElement("div"); el.id="errToast"; document.body.appendChild(el); }
  el.textContent="⚠ "+String(msg).slice(0,300); el.classList.add("show"); clearTimeout(el._h); el._h=setTimeout(()=>el.classList.remove("show"),9000);
}
addEventListener("error",e=>reportError(e.message+" ("+String(e.filename||"").split("/").pop()+":"+e.lineno+")"));
addEventListener("unhandledrejection",e=>reportError(String((e.reason&&e.reason.message)||e.reason)));
const TAF_BASE="https://cdn.jsdelivr.net/gh/spa5k/tafsir_api@main/tafsir";
if(LS("ver",0)<7){ page=1; fscale=100; SV("page",1); SV("fscale",100); }   // new design: start from al-Fatiha
if(LS("ver",0)<8){ SV("hl","#0f7a4f"); }
if(LS("ver",0)<9){ fscale=100; SV("fscale",100); SV("ver",9); }                 // the text-size slider is gone: pages are fitted automatically                       // highlight is now a text colour
let RECITERS=RECITERS_DATA, rIdx = LS("reciter",0);
let cur={s:1,a:1}, repeat=false, speeds=[1,1.25,1.5,.75], si=0, audio=new Audio();
if(rIdx>=RECITERS.length) rIdx=0;

// ---------- cached fetch (Cache Storage = offline) ----------
const HAS_CACHE = typeof caches!=="undefined";
async function cpeek(url){            // cached copy only (no network)
  if(TAURI){ const b=await TAURI.invoke("cache_get",{url}); return b.byteLength? new Response(b):null; }
  return HAS_CACHE ? (await caches.open("quran-v1")).match(url) : null;
}
const errText=e=>String((e&&e.message)||e);
async function cfetch(url, local){
  if(TAURI){ return new Response(await TAURI.invoke("fetch_cached",{url})); }   // Rust: SQLite cache, else download+store (rejects with a readable message)
  const c = HAS_CACHE ? await caches.open("quran-v1") : null;
  let r = c && await c.match(url); if(r) return r;
  if(local){ try{ const l = await fetch(local); if(l.ok) return l; }catch(e){} }
  try{ r = await fetch(url); }catch(e){ throw new Error(`${url}: ${errText(e)} (a plain browser blocks cross-site downloads; use the desktop app)`); }
  if(!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  if(c) c.put(url, r.clone()); return r;
}
// ---------- page data ----------
let chapters=null;
async function loadChapters(){
  if(!chapters){ try{ const j=await (await cfetch(API+"/chapters?language=ar")).json(); chapters=Object.fromEntries(j.chapters.map(c=>[c.id,{n:c.name_arabic,v:c.verses_count}])); }catch(e){chapters={}} }
  return chapters;
}
async function chapName(id){ return (await loadChapters())[id]?.n||""; }
let pageErr="";
async function loadPage(p){
  try{ const l = await fetch(`data/pages/${p}.json`); if(l.ok) return await l.json(); }catch(e){}
  try{
    const j = await (await cfetch(`${API}/verses/by_page/${p}?words=true&word_fields=code_v1,line_number&per_page=50&mushaf=2`)).json();
    const lines={}, ss=[];
    for(const v of j.verses){ const [s,a]=v.verse_key.split(":").map(Number); if(!ss.includes(s)) ss.push(s);
      for(const w of v.words) (lines[w.line_number] ||= []).push({s,a,c:w.code_v1}); }
    const v0=j.verses[0];
    return {page:p, surah:"سورة "+await chapName(ss[0]), juz:v0.juz_number, juzName:ar(v0.juz_number), hizb:v0.hizb_number, rub:(v0.rub_el_hizb_number-1)%4+1, lines};
  }catch(e){ pageErr=errText(e); console.error("page data",p,e); return null; }
}
const fonts=new Set();
async function ensureFont(p){
  if(fonts.has(p)) return;
  for(const ext of ["woff2","woff","ttf","TTF"]){
    try{ const f=new FontFace("QCF"+p,`url(data/fonts/p${p}.${ext})`); await f.load(); document.fonts.add(f); fonts.add(p); return; }catch(e){}
  }
  try{ const r=await cfetch(FONT_CDN(p)); const f=new FontFace("QCF"+p, await r.arrayBuffer()); await f.load(); document.fonts.add(f); fonts.add(p); }catch(e){}
}
// ---------- translation ----------
const trCache={};
const tzMem={};
async function cdel(url){ try{ if(TAURI) await TAURI.invoke("cache_delete",{prefix:url}); else if(HAS_CACHE) await (await caches.open("quran-v1")).delete(url); }catch(e){} }
/** Tanzil text files are "surah|ayah|text" lines (+ a licence footer starting with #). */
function tzLoad(id){                                   // one download/parse per file, even when 20 ayahs ask at the same time
  return tzMem[id] ||= tzLoad1(id).catch(e=>{ delete tzMem[id]; throw e; });
}
async function tzLoad1(id){
  let lastErr="";
  for(const url of TZ_URLS(id)){
    try{
      const txt=await (await cfetch(url)).text(), m={}, n=0;
      for(const line of txt.split(/\r?\n/)){ const x=/^(\d+)\|(\d+)\|(.*)$/.exec(line); if(x) (m[x[1]] ||= {})[x[2]]=x[3]; }
      if(Object.keys(m).length>100) return m;
      await cdel(url); lastErr=url+": not a Tanzil text file";            // never keep an HTML error page in the cache
    }catch(e){ lastErr=errText(e); }
  }
  throw new Error(lastErr);
}
const stripHtml=h=>new DOMParser().parseFromString(String(h||""),"text/html").body.textContent.trim();
const userMem={}, userKey=id=>`https://user.local/${id}`;
async function cput(key,text){                                   // store a text blob in the SQLite cache (browser: Cache Storage / localStorage)
  if(TAURI) return TAURI.invoke("cache_put",{url:key,text});
  if(HAS_CACHE) return (await caches.open("quran-v1")).put(key,new Response(text));
  localStorage["usrc_"+key]=text;
}
function userLoad(id){
  if(userMem[id] && typeof userMem[id].then==="function") return userMem[id];                 // already loading
  if(userMem[id]) return Promise.resolve(userMem[id]);
  return userMem[id]=(async()=>{
    const r=await cpeek(userKey(id)); let txt=r?await r.text():(typeof localStorage!=="undefined"?localStorage["usrc_"+userKey(id)]:null);
    if(!txt) throw new Error("uploaded file not found in storage");
    return userMem[id]=JSON.parse(txt);
  })().catch(e=>{ delete userMem[id]; throw e; });
}
async function srcText(kind,id,s,a){
  let txt="";
  if(id.startsWith("u:")) txt=((await userLoad(id))[s]||{})[a]||"";
  else if(id.startsWith("tz:")) txt=((await tzLoad(id.slice(3)))[s]||{})[a]||"";
  else if(kind==="tr"){ const k=id+s; if(!trCache[k]) try{ trCache[k]=(await (await cfetch(ED_URL(id,s))).json()).chapter; }catch(e){ trCache[k]=[]; }
    const v=trCache[k].find(x=>x.verse===a); txt=v?v.text:""; }
  else { const j=await (await cfetch(`${TAF_BASE}/${id}/${s}/${a}.json`)).json(); txt=j.text ?? (j.ayahs&&j.ayahs[0]&&j.ayahs[0].text) ?? (j.tafsir&&j.tafsir.text) ?? ""; }
  return /<[a-z][\s\S]*>/i.test(txt)?stripHtml(txt):String(txt);
}
const srcName=(kind,id)=>(USRC.find(u=>u.id===id)||{}).name||SRCNAME[kind+":"+id]||id;
/** the text of one ayah from every ticked source: [{id,name,text,err?}] */
async function srcAll(kind,s,a){
  return Promise.all((kind==="tr"?selTr:selTaf).map(async id=>{
    try{ return {id,name:srcName(kind,id),text:await srcText(kind,id,s,a)}; }
    catch(e){ return {id,name:srcName(kind,id),text:"",err:errText(e)}; } }));
}
const isRtl=s=>{ const str=String(s||""), L=(str.match(/\p{L}/gu)||[]).length||1, A=(str.match(/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/g)||[]).length; return A/L>.3; };   // Persian / Kurdish / Arabic / Urdu text runs right-to-left
const srcHtml=(rs,cls="")=>rs.map(r=>`<div class="ts ${cls}" dir="${r.err?"ltr":(isRtl(r.text)?"rtl":"ltr")}">${rs.length>1?`<small class="tn">${esc0(r.name)}</small>`:""}${r.err?`<span class="err">${esc0(r.err)}</span>`:esc0(r.text||"—")}</div>`).join("");

/** Reads a user's file: JSON as {surah:{ayah:text}} / [{surah,ayah,text}] / {"1:1":text} / nested lists, or text lines "surah|ayah|text". */
function parseSource(raw){
  const out={}; let n=0;
  const put=(s,a,t)=>{ s=+s; a=+a; if(!(s>=1&&s<=114&&a>=1&&a<=286)||t===undefined||t===null||typeof t==="object") return;
    t=String(t).trim(); if(!t) return; (out[s]||(out[s]={}))[a]=t; n++; };
  let j=null; try{ j=JSON.parse(raw); }catch(e){}
  if(j===null){ for(const line of raw.split(/\r?\n/)){ const m=/^\s*(\d+)\s*[|:\t,]\s*(\d+)\s*[|:\t,]\s*(.+)$/.exec(line); if(m) put(m[1],m[2],m[3]); } return {map:out,n}; }
  const F={s:["surah","sura","sora","chapter","chapter_id","chapterid","surah_number","surahnumber","surah_id","sura_no","suranumber"],
           a:["ayah","aya","ayat","verse","verse_id","verseid","verse_number","ayah_number","ayahnumber","ayah_id","aya_no","verse_no","numberinsurah"],
           t:["text","translation","tafsir","content","body","value","ayah_text","verse_text","tafseer"]};
  const pick=(o,keys)=>{ for(const k of Object.keys(o)) if(keys.includes(k.toLowerCase())) return o[k]; return undefined; };
  const walk=(node,ctx)=>{
    if(Array.isArray(node)){
      node.forEach((x,i)=>{
        if(typeof x==="string"||typeof x==="number"){ if(ctx.s) put(ctx.s,i+1,x); return; }
        if(Array.isArray(x)){ walk(x,{s:ctx.s??(i+1)}); return; }
        if(!x||typeof x!=="object") return;
        const s=pick(x,F.s)??ctx.s, a=pick(x,F.a), t=pick(x,F.t), key=x.verse_key||x.key||x.location;
        if(typeof key==="string"&&/^\d+[:|_.-]\d+/.test(key)&&t!==undefined){ const m=key.split(/[:|_.-]/); put(m[0],m[1],t); return; }
        if(t!==undefined&&typeof t!=="object"&&s!==undefined&&a!==undefined){ put(s,a,t); return; }
        if(t!==undefined&&typeof t!=="object"&&ctx.s&&a===undefined){ put(ctx.s,i+1,t); return; }
        const kids=Object.values(x).find(v=>Array.isArray(v)&&v.length);
        if(kids) walk(kids,{s:s??pick(x,["number","index","id"])??(i+1)});
      });
      return;
    }
    if(node&&typeof node==="object"){
      for(const [k,v] of Object.entries(node)){
        if(/^\d+[:|_.-]\d+$/.test(k)){                                   // "1:1": "text"   or   "1:1": {"text": "..."}
          const m=k.split(/[:|_.-]/), val=(v&&typeof v==="object"&&!Array.isArray(v))?pick(v,F.t):v;
          if(Array.isArray(val)) put(m[0],m[1],val.join(" ")); else put(m[0],m[1],val); continue; }
        if(/^\d+$/.test(k)){
          if(typeof v==="string"||typeof v==="number"){ if(ctx.s) put(ctx.s,k,v); continue; }
          if(Array.isArray(v)){ walk(v,{s:ctx.s??+k}); continue; }
          if(v&&typeof v==="object"){ if(ctx.s){ const t=pick(v,F.t); if(t!==undefined) put(ctx.s,k,t); } else walk(v,{s:+k}); continue; }
        } else if(v&&typeof v==="object") walk(v,ctx);
      }
    }
  };
  walk(j,{});
  return {map:out,n};
}
function describeShape(raw){                              // short hint about the file structure, shown when it cannot be read
  try{ const j=JSON.parse(raw), sh=x=>Array.isArray(x)?`list(${x.length})`:(x&&typeof x==="object"?`object(${Object.keys(x).length}) {${Object.keys(x).slice(0,4).join(", ")}}`:typeof x);
    const k=Array.isArray(j)?0:Object.keys(j)[0]; return "→ "+sh(j)+(k!==undefined&&j[k]!==undefined?" · first value: "+sh(j[k]):""); }
  catch(e){ return "→ not JSON; first line: "+raw.split(/\r?\n/)[0].slice(0,60); }
}
async function importSourceFiles(files,kind){            // returns a list of error strings (empty = all good)
  const bad=[];
  for(const f of files){
    try{
      const raw=await f.text(), {map,n}=parseSource(raw); if(n<10) throw new Error(t("uploadBad")+" ("+n+")  "+describeShape(raw));
      const id="u:"+Date.now().toString(36)+Math.random().toString(36).slice(2,5);
      await cput(userKey(id),JSON.stringify(map)); userMem[id]=map;
      USRC.push({id,name:f.name.replace(/\.(json|txt)$/i,""),kind,n}); SV("usrc",USRC);
      if(kind==="tr"){ selTr.push(id); SV("selTr",selTr); } else { selTaf.push(id); SV("selTaf",selTaf); }
    }catch(e){ bad.push(`${f.name}: ${errText(e)}`); }
  }
  return bad;
}
async function removeUserSource(id){
  USRC=USRC.filter(u=>u.id!==id); SV("usrc",USRC); selTr=selTr.filter(x=>x!==id); selTaf=selTaf.filter(x=>x!==id); SV("selTr",selTr); SV("selTaf",selTaf);
  delete userMem[id]; await cdel(userKey(id)); try{ delete localStorage["usrc_"+userKey(id)]; }catch(e){}
}

// ---------- fonts for translation / tafsir text: always the user's SYSTEM fonts ----------
function applyTrFont(){
  const r=document.documentElement.style, fam=String(trFont||"").replace(/["\\]/g,"");
  r.setProperty("--tr-size",trSize+"px");
  r.setProperty("--tr-font",fam?`"${fam}",system-ui,"Noto Naskh Arabic","Noto Sans Arabic",sans-serif`:'system-ui,"Noto Naskh Arabic","Noto Sans Arabic",sans-serif');
}
// ---------- paper / page theme ----------
const PAPER={cream:"#f8ecd9",white:"#ffffff",gray:"#eceef0",sky:"#e2f0fb",purple:"#efe5f7"};
const PAPER_KEY={cream:"pCream",white:"pWhite",gray:"pGray",sky:"pSky",purple:"pPurple"};
function applyPageTheme(){ if(!PAPER[pageTheme]) pageTheme="cream"; document.documentElement.dataset.paper=pageTheme; document.documentElement.dataset.pattern=showPattern?"on":"off"; }

// ---------- rendering ----------
// every page is 650 x 670 px (see style.css); choose one font size so the widest line just fits
const JUZ="الأول الثاني الثالث الرابع الخامس السادس السابع الثامن التاسع العاشر|الحادي عشر|الثاني عشر|الثالث عشر|الرابع عشر|الخامس عشر|السادس عشر|السابع عشر|الثامن عشر|التاسع عشر|العشرون|الحادي والعشرون|الثاني والعشرون|الثالث والعشرون|الرابع والعشرون|الخامس والعشرون|السادس والعشرون|السابع والعشرون|الثامن والعشرون|التاسع والعشرون|الثلاثون".split("|").flatMap((x,i)=>i?[x]:x.split(" "));
const juzWord=d=>{ const n=d.juz||+String(d.juzName||"").replace(/[٠-٩]/g,x=>"٠١٢٣٤٥٦٧٨٩".indexOf(x)); return JUZ[n-1]||ar(n); };
const BASM="بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ";
// lines that carry no words in the QCF data are surah banners / basmalah (or blank, e.g. on pages 1-2)
function extraKinds(d){
  const k={};
  for(let l=1;l<=15;l++){ if(d.lines[l]) continue;
    let n=l+1; while(n<=15&&!d.lines[n]) n++;
    const w=d.lines[n]&&d.lines[n][0]; if(!w||w.a!==1) continue;
    const bas=(w.s!==1&&w.s!==9);
    if(n-1===l) k[l]=bas?{t:"bas"}:{t:"ban",s:w.s}; else if(n-2===l&&bas) k[l]={t:"ban",s:w.s};
  }
  return k;
}
// choose ONE font size so the fullest line fits the page width; short lines are centred like in the printed mushaf
function fitLines(el){
  const box=el.querySelector(".lines"); if(!box) return;
  const lines=[...box.children].filter(l=>l.classList.contains("line")); if(!lines.length) return;
  // Mushaf typography is fixed: never shrink/grow individual pages. Preserve the same
  // 15-row grid on every page and only center naturally short lines.
  const fs=29; box.style.setProperty("--fs",fs+"px");
  const W=box.clientWidth;
  const naturalWidth=l=>[...l.children].reduce((sum,c)=>sum+c.offsetWidth,0)+Math.max(0,l.children.length-1)*fs*.2;
  const centered=box.dataset.centered?JSON.parse(box.dataset.centered):null;
  lines.filter(l=>l.classList.contains("tx")).forEach(l=>l.classList.toggle("center",centered?centered.includes(+l.dataset.n):naturalWidth(l)<W*.8));
}
const esc0=s=>String(s).replace(/[&<>]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;"}[c]));
function applyScale(){ document.documentElement.style.setProperty("--k",fscale/100); }
let _rt; function fitStage(){ clearTimeout(_rt); _rt=setTimeout(()=>document.querySelectorAll(".rpage,.leaf").forEach(fitLines),60); }
addEventListener("resize",fitStage);
// Surah banner: ornamental end pieces + cartouche. QUL resource reference:
 // https://qul.tarteel.ai/resources/font/surah-header-font (download requires a QUL account).
 // The bundled app continues to use the compatible QUL/Tarteel surah-name v4 ligature font as fallback.
 // The name uses the QUL "surah name v4" ligature font when it can be loaded
// (https://static-cdn.tarteel.ai/qul/fonts/surah-names/v4/surah-name-v4.ttf, ligatures surah001..114 and surah-icon = "سورة"), else plain text.
const bannerHtml=(s,p,d)=>{ const n=String(s).padStart(3,"0");
  return `<div class="line ban"><div class="bnr"><div class="mid"><span class="sname" lang="ar" dir="rtl"><span class="lig">surah-icon</span> <span class="lig">surah${n}</span><span class="txt">سورة ${SURAHS[s-1].n}</span></span></div></div></div>`; };
const SN_URLS=["fonts/surah-name-v4.ttf","https://static-cdn.tarteel.ai/qul/fonts/surah-names/v4/surah-name-v4.ttf"];
let snState=null;
function loadSurahNameFont(){
  return snState ||= (async()=>{
    for(const url of SN_URLS){
      try{ let buf; if(url.startsWith("fonts/")){ const r=await fetch(url); if(!r.ok) throw new Error("HTTP "+r.status); buf=await r.arrayBuffer(); } else buf=await (await cfetch(url)).arrayBuffer();
        const ff=new FontFace("surah-name-v4-icon",buf); await ff.load(); document.fonts.add(ff); document.documentElement.classList.add("snfont"); return true; }
      catch(e){ console.warn("surah name font:",errText(e)); }
    }
    return false; })();
}
/** builds everything one mushaf page needs; used by renderPage (normal view) and by the turn.js leaves */
async function pageParts(p){
  const [d]=await Promise.all([loadPage(p), ensureFont(p)]);
  const kinds=d?(d.kinds||extraKinds(d)):{}; let body="";
  for(let l=1;l<=15;l++){
    const ws=d&&d.lines[l];
    if(ws) body+=`<div class="line tx" data-n="${l}" style="font-family:QCF${p},serif">`+ws.map(w=>`<span class="w" data-s="${w.s}" data-a="${w.a}">${w.c}</span>`).join("")+`</div>`;
    else if(!d) body+=`<div class="line sk"><div class="skel"></div></div>`;
    else if(kinds[l]&&kinds[l].t==="ban") body+=bannerHtml(kinds[l].s,p,d);
    else if(kinds[l]&&kinds[l].t==="bas") body+=`<div class="line bas">${BASM}</div>`;
    else body+=`<div class="line blank"></div>`;
  }
  const lines=`<div class="lines"${d&&d.centered?` data-centered='${JSON.stringify(d.centered)}'`:""}>${body}</div>`+(!d?`<div class="notice">${t("noData")}<br><small>${esc0(pageErr)}</small></div>`:"");
  const info=d?[d.surah,[`الجزء ${juzWord(d)}`,d.rub?`الربع ${ar(d.rub)}`:"",d.hizb?`الحزب ${ar(d.hizb)}`:""].filter(Boolean).join(" | ")]:null;   // line 1: surah · line 2: juz | rub | hizb
  const side=(info?`<div class="sinfo v" lang="ar" dir="rtl"><div>${info[0]}</div><div>${info[1]}</div></div>`:"")+`<div class="spn" lang="ar" dir="rtl">${ar(p)}</div>`;
  return {d,lines,side};
}
async function renderPage(el,p){
  const sideEl=$("#side"+el.id.slice(-1));            // pageR -> sideR, pageL -> sideL
  if(p<1||p>604){ el.innerHTML=""; sideEl.innerHTML=""; return null; }
  const {d,lines,side}=await pageParts(p);
  el.innerHTML=el.id==="pageR"?lines:lines.replace(/<div class="notice">[\s\S]*$/,"");
  sideEl.innerHTML=side;
  if(d) fitLines(el);
  return d;
}
async function render(){
  SV("page",page); SV("mode",mode);
  document.body.dataset.mode=mode; document.body.classList.toggle("dark",dark);
  if(mode==="spread"){
    if(page%2===0) page--;
    await Promise.all([renderPage($("#pageR"),page), renderPage($("#pageL"),page+1)]); $("#transBody").innerHTML=""; lastTransD=null;
  }else{
    const d=await renderPage($("#pageR"),page); $("#pageL").innerHTML=""; $("#sideL").innerHTML="";
    await renderTrans(d);
  }
  fitStage();
}
function buildTransBar(){                      // single-page panel: tick what should be shown
  const bar=$("#transBar"); if(!bar) return;
  bar.innerHTML=`<label><input type="checkbox" id="cbTr"${showTrBox?" checked":""}> ${t("translation")}</label><label><input type="checkbox" id="cbTaf"${showTafBox?" checked":""}> ${t("tafsir")}</label>`;
  $("#cbTr").onchange=e=>{ showTrBox=e.target.checked; SV("showTrBox",showTrBox); refreshTrans(); };
  $("#cbTaf").onchange=e=>{ showTafBox=e.target.checked; SV("showTafBox",showTafBox); refreshTrans(); };
}
const refreshTrans=()=>{ if(lastTransD) renderTrans(lastTransD); };
async function renderTrans(d){ try{ await renderTrans1(d); }catch(e){ reportError("translation panel: "+errText(e)); } }
async function renderTrans1(d){
  const box=$("#transBody"); lastTransD=d; if(!d){ box.innerHTML=""; return; }
  if(!selTr.length&&!selTaf.length){ box.innerHTML=`<div class="hint">${t("pickTr")}</div>`; return; }
  const useTr=showTrBox&&selTr.length, useTaf=showTafBox&&selTaf.length;
  if(!useTr&&!useTaf){ box.innerHTML=`<div class="hint">☐</div>`; return; }
  const seen=[]; for(let l=1;l<=15;l++) for(const w of d.lines[l]||[]){ const k=w.s+":"+w.a; if(!seen.includes(k)) seen.push(k); }
  const rows=await Promise.all(seen.map(async k=>{ const [s,a]=k.split(":").map(Number);
    const [tr,tf]=await Promise.all([useTr?srcAll("tr",s,a):[],useTaf?srcAll("taf",s,a):[]]);
    return `<div class="tv" data-s="${s}" data-a="${a}"><b>${ar(s)}:${ar(a)}</b>${srcHtml(tr)}${tf.length?`<div class="tfh">${t("tafsir")}</div>${srcHtml(tf,"taf")}`:""}</div>`; }));
  if(lastTransD===d){ box.innerHTML=rows.join(""); if(typeof markCur==="function") markCur(); }
}
function turn(dir){ // dir=+1 next
  const step = mode==="spread"?2:1;
  page=Math.max(1,Math.min(mode==="spread"?603:604,page+dir*step)); render();
}
addEventListener("keydown",e=>{
  if((e.ctrlKey||e.metaKey)&&(e.key==="+"||e.key==="="||e.key==="-")){ e.preventDefault(); fscale=Math.max(70,Math.min(170,fscale+(e.key==="-"?-5:5))); SV("fscale",fscale); applyScale(); fitStage(); return; } if(e.target.tagName==="INPUT"||e.target.tagName==="SELECT") return; if(e.key==="ArrowLeft") turn(1); if(e.key==="ArrowRight") turn(-1); });
document.addEventListener("click",e=>{
  const w=e.target.closest(".w,.tv"); if(w) play(+w.dataset.s,+w.dataset.a);
});

// ---------- toolbar ----------
$("#btnFull").onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();

// ---------- modal helper ----------
function modal(html,wide){ closeModal(); const m=document.createElement("div"); m.id="modal"; m.innerHTML=`<div class="mb${wide===true?" wide":(wide?" "+wide:"")}">${html}</div>`;
  m.onclick=e=>{ if(e.target===m) closeModal(); }; document.body.appendChild(m); return m.firstChild; }
const closeModal=()=>$("#modal")?.remove();

// list rows with a download icon
const row=(key,label,extra="")=>`<div class="ri" data-k="${key}"><span class="rl">${label}${extra}</span><button class="dli" data-dl="${key}" title="${t("dl")}">${DL_ICON}</button><small class="st"></small></div>`;
async function dlEdition(ed,st){
  if(ed.startsWith("tz:")){ try{ await tzLoad(ed.slice(3)); st.textContent=t("done"); }catch(e){ st.textContent=t("failed"); st.title=errText(e); console.error("tanzil download",errText(e)); } return; }
  let ok=0,f=0,first=""; for(let s=1;s<=114;s++){ try{ await cfetch(ED_URL(ed,s)); ok++; }catch(e){ f++; first=first||errText(e); } st.textContent=`${ar(s)}/${ar(114)}`; }
  st.textContent=f?`${t("failed")} ${ar(f)}`:t("done"); if(f){ st.title=first; console.error("translation download",first); }
}
async function dlReciter(dir,say){   // downloads every ayah of the current surah for this reciter
  const ch=await loadChapters(), n=ch[cur.s]?.v||SURAHS[cur.s-1].v; let f=0,first="";
  for(let a=1;a<=n;a++){ try{ await cfetch("https://everyayah.com/data/"+dir+"/"+pad(cur.s)+pad(a)+".mp3"); }catch(e){ f++; first=first||errText(e); } say(`${ar(a)}/${ar(n)}`); }
  say(f?`${t("failed")} ${ar(f)}`:t("done")); if(f){ console.error("audio download",first); lastDlError=first; } return !f;
}
let lastDlError="";
// ---------- player ----------
const AUDIO=()=>"https://everyayah.com/data/"+RECITERS[rIdx].dir+"/";
let audioPageToken=0;
let audioPlayToken=0, audioObjectUrl=null;
async function syncAudioPage(s,a){
  const token=++audioPageToken;
  try{
    const response=await cfetch(`${API}/verses/by_key/${s}:${a}?fields=page_number&words=false`);
    const payload=await response.json();
    const target=Number(payload.verse?.page_number||payload.verse?.page||0);
    if(token!==audioPageToken) return;
    if(target&&target!==page){
      if(typeof go==="function") await go(target); else { page=target; await render(); }
    }
    requestAnimationFrame(()=>{
      document.querySelectorAll(".w.on").forEach(x=>x.classList.remove("on"));
      const active=document.querySelector(`[data-s="${s}"][data-a="${a}"]`);
      if(active){ active.classList.add("on"); }
    });
  }catch(e){ console.warn("audio/page sync",e); }
}
async function play(s,a){
  const token=++audioPlayToken;
  cur={s,a}; syncAudioPage(s,a);
  const url=AUDIO()+pad(s)+pad(a)+".mp3";
  try{
    // Stop the previous request before replacing its source. A pending play()
    // can otherwise reject with AbortError when the next ayah is selected.
    audio.pause();
    const hit=await cpeek(url);
    if(token!==audioPlayToken) return;
    if(audioObjectUrl){ URL.revokeObjectURL(audioObjectUrl); audioObjectUrl=null; }
    if(hit){ audioObjectUrl=URL.createObjectURL(await hit.blob()); audio.src=audioObjectUrl; }
    else audio.src=url;
    audio.playbackRate=speeds[si];
    audio.load();
    await audio.play();
  }catch(e){
    const aborted=e?.name==="AbortError" || /operation was aborted|play\(\) request was interrupted/i.test(String(e?.message||e));
    if(token!==audioPlayToken || aborted) return;
    setPlayIcon(false);
    reportError("پخش صوت ناموفق بود: "+(e?.message||e));
    return;
  }
  if(token!==audioPlayToken) return;
  $("#pTitle").textContent=`${SURAHS[s-1]?.n||""} · ${ar(s)}:${ar(a)} · ${RECITERS[rIdx].ar}`; showFav();
  document.querySelectorAll(".on").forEach(x=>x.classList.remove("on"));
  document.querySelectorAll(`[data-s="${s}"][data-a="${a}"]`).forEach(x=>x.classList.add("on"));
}
const ICON_PLAY='<path d="M8 5v14l11-7z"/>', ICON_PAUSE='<path d="M7 5h4v14H7zM13 5h4v14h-4z"/>';
function setPlayIcon(playing){ const b=$("#pPlay"); if(!b) return; b.querySelector("svg").innerHTML=playing?ICON_PAUSE:ICON_PLAY; b.dataset.t=playing?"pause":"play"; b.title=t(playing?"pause":"play"); b.classList.toggle("is-playing",playing); }
audio.addEventListener("play",()=>setPlayIcon(true)); audio.addEventListener("playing",()=>setPlayIcon(true));
audio.addEventListener("pause",()=>setPlayIcon(false)); audio.addEventListener("ended",()=>setPlayIcon(false)); audio.addEventListener("error",()=>setPlayIcon(false));
const fmt=t=>isFinite(t)?ar(Math.floor(t/60)+":"+pad(Math.floor(t%60),2)):"٠:٠٠";
$("#pPlay").onclick=async()=>{ if(!audio.paused){ audio.pause(); return; } if(audio.src){ try{ await audio.play(); }catch(e){ if(e?.name!=="AbortError") reportError("ادامهٔ پخش ممکن نشد: "+(e?.message||e)); } } else await play(cur.s,cur.a); };
$("#pNext").onclick=()=>play(cur.s,cur.a+1);
$("#pPrev").onclick=()=>play(cur.s,Math.max(1,cur.a-1));
$("#pRepeat").onclick=e=>{ repeat=!repeat; e.currentTarget.classList.toggle("act",repeat); };
$("#pSpeed").onclick=e=>{ si=(si+1)%speeds.length; audio.playbackRate=speeds[si]; e.currentTarget.textContent=speeds[si]+"×"; };
$("#pVol").oninput=e=>audio.volume=+e.target.value; audio.volume=.6;
audio.ontimeupdate=()=>{ $("#tCur").textContent=fmt(audio.currentTime); $("#tDur").textContent=fmt(audio.duration); if(audio.duration) $("#pSeek").value=audio.currentTime/audio.duration*1000; };
$("#pSeek").oninput=e=>{ if(audio.duration) audio.currentTime=e.target.value/1000*audio.duration; };
audio.onended=()=>{ if(repeat){ audio.currentTime=0; audio.play().catch(e=>{ if(e?.name!=="AbortError") reportError("تکرار پخش ناموفق بود: "+(e?.message||e)); }); } else play(cur.s,cur.a+1); };
$("#pDl").onclick=async e=>{ const b=e.currentTarget, ttl=$("#pTitle"), keep=ttl.textContent; b.disabled=true;
  const ok=await dlReciter(RECITERS[rIdx].dir,n=>ttl.textContent=`${t("dl")} · ${n}`);
  b.disabled=false; b.classList.toggle("act",ok); setTimeout(()=>ttl.textContent=keep,1800); };
applyScale(); applyTrFont(); applyPageTheme(); loadSurahNameFont(); applyLang(); render();

$("#pDel").onclick=async()=>{ const pre=AUDIO()+pad(cur.s);
  if(TAURI) await TAURI.invoke("cache_delete",{prefix:pre}); else { const c=await caches.open("quran-v1"); for(const k of await c.keys()) if(k.url.startsWith(pre)) c.delete(k); } };
let favs=new Set(LS("favs",[]));
if(TAURI) TAURI.invoke("fav_list").then(l=>{ favs=new Set(l.map(([s,a])=>s+":"+a)); showFav(); }).catch(()=>{});
function showFav(){ $("#pFav").classList.toggle("act",favs.has(cur.s+":"+cur.a)); }
$("#pFav").onclick=async()=>{ const k=cur.s+":"+cur.a;
  if(TAURI){ const on=await TAURI.invoke("fav_toggle",{surah:cur.s,ayah:cur.a}); on?favs.add(k):favs.delete(k); }
  else { favs.has(k)?favs.delete(k):favs.add(k); SV("favs",[...favs]); }
  showFav(); };
