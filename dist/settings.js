// settings.js — one dialog with tabs; it replaces the old right-hand icons (view mode, theme, translation, surah list, reciters)
const MUSIC=`<svg viewBox="0 0 24 24"><path d="M9 18V6l10-2v12"/><circle cx="7" cy="18" r="2.5"/><circle cx="17" cy="16" r="2.5"/></svg>`;
const INFO=`<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/></svg>`;
const MOON=`<svg viewBox="0 0 24 24"><path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/></svg>`;
const TABS=[["appearance","assets/icons/theme.png","appearance"],["translation","assets/icons/language.png","translation"],["tafsir","assets/icons/tafsir.png","tafsir"],
            ["surahs","assets/icons/mushaf.png","surahs"],["reciters","assets/icons/02.svg","reciter"],["general","assets/icons/settings.png","general"],["about","assets/icons/01.svg","about"]];
const TAF_ED=TAF_BASE+"/editions.json";   // free, no login, no rate limit (MIT)
let showTip=LS("showTip",false);
const SIZES=[12,13,14,15,16,17,18,20,22,24,26,28,30,32];
/** <option>s for the Translation / Tafsir drop-downs: uploaded files + whatever is ticked; "⋯" opens the tab for more */
const srcOptions=kind=>{ const sel=kind==="tr"?selTr:selTaf, ids=[...new Set([...USRC.filter(u=>u.kind===kind).map(u=>u.id),...sel])];
  return `<option value="">${t("none")}</option>`+(sel.length>1?`<option value="__multi__" selected>${t("several")} (${sel.length})</option>`:"")
    +ids.map(id=>`<option value="${esc0(id)}"${sel.length===1&&sel[0]===id?" selected":""}>${esc0(srcName(kind,id))}</option>`).join("")+`<option value="__more__">⋯ ${t("online")}</option>`; };
let setTab="appearance";

function openSettings(tab){
  if(tab) setTab=tab;
  const box=modal(`<nav class="tabs">${TABS.map(([k,ic,lb])=>`<button class="tab${k===setTab?" sel":""}" data-k="${k}">${ic?`<img src="${ic}" alt="">`:(k==="about"?INFO:MUSIC)}<span>${t(lb)}</span></button>`).join("")}</nav><section class="tbody" id="tbody"></section>`,"set");
  box.querySelector(".tabs").onclick=e=>{ const k=e.target.closest(".tab")?.dataset.k; if(k) showTab(k); };
  showTab(setTab);
}
function showTab(k){
  setTab=k; document.querySelectorAll(".tab").forEach(b=>b.classList.toggle("sel",b.dataset.k===k));
  const body=$("#tbody"); body.innerHTML=""; body.scrollTop=0;
  const fail=e=>{ reportError("tab "+k+": "+errText(e)); if($("#tbody")) $("#tbody").innerHTML=`<pre class="err">${esc0(errText(e))}</pre>`; };
  try{ const r=({appearance:tabAppearance,translation:b=>tabSources(b,"tr"),tafsir:b=>tabSources(b,"taf"),surahs:tabSurahs,reciters:tabReciters,general:tabGeneral,about:tabAbout})[k](body); if(r&&r.catch) r.catch(fail); }catch(e){ fail(e); }
}

let SYSFONTS=null;
async function listSystemFonts(){                 // the fonts installed on this computer (Rust asks fontconfig; a Chromium browser has queryLocalFonts)
  if(SYSFONTS) return SYSFONTS;
  try{ if(TAURI) SYSFONTS=await TAURI.invoke("list_fonts");
       else if(window.queryLocalFonts) SYSFONTS=[...new Set((await window.queryLocalFonts()).map(f=>f.family))].sort((x,y)=>x.localeCompare(y)); }
  catch(e){ console.warn("system fonts:",errText(e)); }
  return SYSFONTS||(SYSFONTS=[]);
}
const SAMPLE_FONTS=["Noto Naskh Arabic","Noto Sans Arabic","Amiri","Lateef","Scheherazade New","Vazirmatn","IBM Plex Sans Arabic","DejaVu Sans","Tahoma","Arial"];

function tabAppearance(b){
  b.innerHTML=`<h3>${t("appearance")}</h3>
   <label>${t("view")}</label>
   <div class="seg" id="sView"><button data-m="spread" class="${mode==="spread"?"sel":""}"><img src="assets/icons/mushaf.png" alt=""><span>${t("spread")}</span></button>
     <button data-m="single" class="${mode==="single"?"sel":""}"><img src="assets/icons/tafsir.png" alt=""><span>${t("single")}</span></button></div>
   <label>${t("theme")}</label>
   <div class="seg" id="sTheme"><button data-d="0" class="${dark?"":"sel"}"><img src="assets/icons/theme.png" alt=""><span>${t("light")}</span></button>
     <button data-d="1" class="${dark?"sel":""}">${MOON}<span>${t("dark")}</span></button></div>
   <fieldset class="sidecfg"><legend>${t("surahQuranSettings")}</legend>
     <div class="row"><label for="sSurahColor">${t("surahColor")}</label><input id="sSurahColor" type="color" value="${LS("surahColor","#1f6b45")}"></div>
     <div class="row"><label for="sQuranSize">${t("quranTextSize")}</label><input id="sQuranSize" type="range" min="20" max="44" step="1" value="${LS("quranFontSize",29)}"><output id="sQuranSizeVal">${LS("quranFontSize",29)}px</output></div>
   </fieldset>
   <label>${t("paper")}</label>
   <div class="papers" id="sPaper">${Object.keys(PAPER).map(k=>`<button class="pt${pageTheme===k?" sel":""}" data-p="${k}"><i style="background:${PAPER[k]}"></i><span>${t(PAPER_KEY[k])}</span></button>`).join("")}</div>
   <label class="chk"><input type="checkbox" id="sPattern"${showPattern?" checked":""}> ${t("pattern")}</label>
   <fieldset class="sidecfg"><legend>${t("sideContent")}</legend>
     <div class="row"><label>${t("fontFamily")}</label><select id="sdFont"><option value="">${t("sysDefault")}</option></select>
       <label>${t("size")}</label><select id="sdSize" class="narrow">${SIZES.map(n=>`<option${n===trSize?" selected":""}>${n}</option>`).join("")}</select></div>
     <div class="row"><label>${t("translation")}</label><select id="sdTr">${srcOptions("tr")}</select></div>
     <div class="row"><label>${t("tafsir")}</label><select id="sdTaf">${srcOptions("taf")}</select></div>
     <div class="row checks"><label><input type="checkbox" id="sdShowTr"${showTrBox?" checked":""}> ${t("translation")}</label><label><input type="checkbox" id="sdShowTaf"${showTafBox?" checked":""}> ${t("tafsir")}</label></div>
     <div class="fprev" id="fPrev" dir="rtl">بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ — به نام خداوند بخشنده مهربان · In the name of God</div><small class="err" id="fMsg"></small>
   </fieldset>
   <label>${t("hl")}</label><div class="sw">${HL.map(c=>`<i data-c="${c}" style="background:${c}"${c===hl?' class="sel"':""}></i>`).join("")}</div>`;
  $("#sView").onclick=e=>{ const m=e.target.closest("button")?.dataset.m; if(!m) return; mode=m; render();
    document.querySelectorAll("#sView button").forEach(x=>x.classList.toggle("sel",x.dataset.m===m)); };
  $("#sTheme").onclick=e=>{ const d=e.target.closest("button")?.dataset.d; if(d===undefined) return; dark=d==="1"; SV("dark",dark); render();
    document.querySelectorAll("#sTheme button").forEach(x=>x.classList.toggle("sel",(x.dataset.d==="1")===dark)); };
  $("#sPaper").onclick=e=>{ const p=e.target.closest("button")?.dataset.p; if(!p) return; pageTheme=p; SV("pageTheme",p); applyPageTheme();
    document.querySelectorAll("#sPaper .pt").forEach(x=>x.classList.toggle("sel",x.dataset.p===p)); };
  $("#sPattern").onchange=e=>{ showPattern=e.target.checked; SV("pattern",showPattern); applyPageTheme(); };
  $("#sSurahColor").oninput=e=>{ const c=e.target.value; SV("surahColor",c); document.documentElement.style.setProperty("--surah-color",c); };
  $("#sQuranSize").oninput=e=>{ const n=+e.target.value; SV("quranFontSize",n); document.documentElement.style.setProperty("--qfs",n+"px"); $("#sQuranSizeVal").textContent=n+"px"; document.querySelectorAll(".rpage,.leaf").forEach(fitLines); };
  // translation / tafsir text uses a font installed on this computer
  const showFont=()=>{ const f=$("#fPrev"); if(!f) return; f.style.fontFamily=trFont?`"${trFont}",system-ui`:"system-ui"; f.style.fontSize=trSize+"px"; };
  listSystemFonts().then(list=>{ const sel=$("#sdFont"); if(!sel) return;
    const names=list.length?list:SAMPLE_FONTS; if(!list.length) $("#fMsg").textContent=t("noFonts");
    const all=trFont&&!names.includes(trFont)?[trFont,...names]:names;
    sel.innerHTML=`<option value="">${t("sysDefault")}</option>`+all.map(n=>`<option value="${esc0(n)}"${n===trFont?" selected":""}>${esc0(n)}</option>`).join(""); });
  $("#sdFont").onchange=e=>{ trFont=e.target.value; SV("trFont",trFont); applyTrFont(); showFont(); };
  $("#sdSize").onchange=e=>{ trSize=+e.target.value; SV("trSize",trSize); applyTrFont(); showFont(); };
  const onSrc=kind=>e=>{ const v=e.target.value; if(v==="__more__"){ openSettings(kind==="tr"?"translation":"tafsir"); return; } if(v==="__multi__") return;
    if(kind==="tr"){ selTr=v?[v]:[]; SV("selTr",selTr); } else { selTaf=v?[v]:[]; SV("selTaf",selTaf); } refreshTrans(); };
  $("#sdTr").onchange=onSrc("tr"); $("#sdTaf").onchange=onSrc("taf");
  $("#sdShowTr").onchange=e=>{ showTrBox=e.target.checked; SV("showTrBox",showTrBox); buildTransBar(); refreshTrans(); };
  $("#sdShowTaf").onchange=e=>{ showTafBox=e.target.checked; SV("showTafBox",showTafBox); buildTransBar(); refreshTrans(); };
  showFont();
  b.querySelector(".sw").onclick=e=>{ const c=e.target.dataset.c; if(!c) return; hl=c; SV("hl",hl); setHl(); document.querySelectorAll(".sw i").forEach(i=>i.classList.toggle("sel",i.dataset.c===c)); };
}

// ===== Translation / Tafsir tabs: upload your own JSON + online sources (Tanzil first, jsDelivr second). The lists never block the UI. =====
const withTimeout=(p,ms,label)=>Promise.race([p,new Promise((_,rej)=>setTimeout(()=>rej(new Error((label||"request")+" timed out ("+ms/1000+" s)")),ms))]);
const TZ_LANG={fa:"Persian",ku:"Kurdish",en:"English",ar:"Arabic",tr:"Turkish",ur:"Urdu",az:"Azerbaijani",ru:"Russian",id:"Indonesian",de:"German",fr:"French",es:"Spanish",bn:"Bengali",hi:"Hindi",zh:"Chinese",ms:"Malay",nl:"Dutch",it:"Italian",sv:"Swedish",sq:"Albanian",bs:"Bosnian",ps:"Pashto",sd:"Sindhi",ta:"Tamil",th:"Thai",tg:"Tajik",tt:"Tatar",uz:"Uzbek",ug:"Uyghur",so:"Somali",sw:"Swahili",ha:"Hausa",ml:"Malayalam",ja:"Japanese",ko:"Korean",pt:"Portuguese",pl:"Polish",ro:"Romanian",no:"Norwegian",cs:"Czech",dv:"Divehi",ber:"Berber"};
const TZ_FALLBACK=[["fa.makarem","Makarem Shirazi"],["fa.ansarian","Ansarian"],["fa.fooladvand","Fooladvand"],["fa.khorramdel","Khorramdel"],["fa.ayati","Ayati"],["fa.gharaati","Gharaati"],["fa.mojtabavi","Mojtabavi"],["fa.sadeqi","Sadeqi"],["fa.bahrampour","Bahrampour"],["fa.hedayatfar","Hedayatfar"],["fa.safavi","Safavi"],
  ["ku.asan","Kurdish — Asan"],["en.sahih","Saheeh International"],["en.yusufali","Yusuf Ali"],["en.pickthall","Pickthall"],["en.shakir","Shakir"],["en.arberry","Arberry"],["en.hilali","Hilali & Khan"],["en.itani","Talal Itani"],
  ["tr.diyanet","Diyanet İşleri"],["tr.yazir","Elmalılı Hamdi Yazır"],["ur.jalandhry","Jalandhry"],["ur.maududi","Maududi"],["az.mammadaliyev","Mammadaliyev & Bunyadov"],["ar.muyassar","Tafsir Al-Muyassar"],["ar.jalalayn","Tafsir Al-Jalalayn"]];
const isTzTafsir=(id,name)=>/^ar\.(muyassar|jalalayn)$/.test(id)||/tafs[ei]r/i.test(name||"");
const tzEntry=([id,name])=>({k:"tz:"+id,name,author:"Tanzil",language:TZ_LANG[id.split(".")[0]]||id.split(".")[0].toUpperCase(),taf:isTzTafsir(id,name)});
const tzFallbackEntries=()=>TZ_FALLBACK.map(tzEntry);                       // available instantly, no network needed
async function tzLiveEntries(){                                             // the real list from tanzil.net/trans/ (may take a while or fail)
  const html=await (await cfetch(TZ_LIST)).text(), seen={}, out=[]; let m;
  const re=/href="[^"]*?(?:\/trans\/|transID=)([a-z]{2,3}\.[\w-]+)[^"]*"[^>]*>([^<]*)</gi;
  while((m=re.exec(html))) if(!seen[m[1]]){ seen[m[1]]=1; out.push([m[1],m[2].trim()||m[1]]); }
  if(out.length<10){ await cdel(TZ_LIST); throw new Error("unexpected page format"); }
  return out.map(tzEntry);
}
async function dlTafsir(slug,st){
  let f=0,first=""; for(let n=1;n<=114;n++){ try{ await cfetch(`${TAF_BASE}/${slug}/${n}.json`); }catch(e){ f++; first=first||errText(e); } st.textContent=`${ar(n)}/${ar(114)}`; }
  st.textContent=f?`${t("failed")} ${ar(f)}`:t("done"); if(f){ st.title=first; console.error("tafsir download",first); }
}
/** Translation (kind "tr") and Tafsir (kind "taf") tabs */
async function tabSources(b,kind){
  const tr=kind==="tr", sel=()=>tr?selTr:selTaf, key=tr?"selTr":"selTaf";
  const save=()=>{ SV(key,sel()); SV("srcname",SRCNAME); refreshTrans(); };
  b.innerHTML=`<h3>${t(tr?"translation":"tafsir")}</h3>
   <div class="upbar"><button class="pri" id="upBtn">⬆ ${t("upload")}</button><input type="file" id="upIn" accept=".json,.txt,application/json,text/plain" multiple hidden><small>${t("uploadHint")}</small></div>
   <small class="err" id="upErr"></small>
   <label>${t("myFiles")}</label><div id="myList"></div>
   <label>${t("online")}</label><select id="lg"></select><div id="eds" class="list"></div><small class="err" id="edNote"></small>`;
  const row=(id,name,sub,extra="")=>`<label class="src" data-name="${esc0(name)}"><input type="checkbox" class="cb" data-id="${esc0(id)}"${sel().includes(id)?" checked":""}><span class="rl">${esc0(name)} <small>${sub}</small></span>${extra}</label>`;
  const drawMine=()=>{ const mine=USRC.filter(u=>u.kind===kind);
    $("#myList").innerHTML=mine.length?mine.map(u=>row(u.id,u.name,`${ar(u.n)} ${t("ayahs")}`,`<button class="x" data-rm="${u.id}" title="${t("del")}">×</button>`)).join(""):`<div class="hint2">${t("empty")}</div>`; };
  drawMine();
  $("#upBtn").onclick=()=>$("#upIn").click();
  $("#upIn").onchange=async e=>{ const bad=await importSourceFiles([...e.target.files],kind); e.target.value=""; $("#upErr").textContent=bad.join("\n"); drawMine(); refreshTrans(); };
  const onTick=e=>{ const cb=e.target.closest(".cb"); if(!cb) return; const id=cb.dataset.id, l=sel();
    if(cb.checked){ if(!l.includes(id)) l.push(id); const o=cb.closest(".src").dataset.name; if(o) SRCNAME[kind+":"+id]=o; } else { const i=l.indexOf(id); if(i>=0) l.splice(i,1); }
    save(); };
  $("#myList").onclick=async e=>{ const rm=e.target.closest("[data-rm]"); if(!rm) return; e.preventDefault(); await removeUserSource(rm.dataset.rm); drawMine(); refreshTrans(); };
  $("#myList").onchange=onTick;

  // ---- online list: shown at once from the built-in Tanzil list, then extended from the network ----
  let eds=tzFallbackEntries().filter(e=>e.taf===!tr), curLang=null;
  const pref=["Persian","Kurdish","English","Arabic","Urdu","Turkish","Azerbaijani"];
  const draw=()=>{ const l=$("#lg")?.value; if(!l) return;
    $("#eds").innerHTML=eds.filter(e=>e.language===l).map(e=>row(e.k,e.name,e.author,`<button class="dli" data-dl="${e.k}" title="${t("dl")}">${DL_ICON}</button><small class="st"></small>`)).join(""); };
  const refresh=()=>{ const lg=$("#lg"); if(!lg) return; const prev=lg.value||curLang;
    const langs=[...new Set(eds.map(e=>e.language))].sort((x,y)=>(pref.indexOf(x)<0?99:pref.indexOf(x))-(pref.indexOf(y)<0?99:pref.indexOf(y)));
    lg.innerHTML=langs.map(l=>`<option>${l}</option>`).join("");
    const chosen=eds.find(e=>sel().includes(e.k));
    lg.value=langs.includes(prev)?prev:(chosen?chosen.language:langs[0]); curLang=lg.value; draw(); };
  const merge=list=>{ for(const e of list) if(!eds.some(x=>x.k===e.k)) eds.push(e); refresh(); };
  refresh();
  $("#lg").onchange=()=>{ curLang=$("#lg").value; draw(); };
  $("#eds").onchange=onTick;
  $("#eds").onclick=e=>{ const d=e.target.closest(".dli"); if(!d) return; e.preventDefault(); const k=d.dataset.dl;
    (tr||k.startsWith("tz:")?dlEdition:dlTafsir)(k,d.parentNode.querySelector(".st")); };
  (async()=>{                                                              // never blocks the UI
    const notes=[]; $("#edNote").textContent="…";
    try{ merge((await withTimeout(tzLiveEntries(),10000,"tanzil.net list")).filter(e=>e.taf===!tr)); }catch(e){ notes.push("tanzil.net: "+errText(e)); }
    try{
      if(!tr){ const j=await withTimeout((async()=>(await cfetch(TAF_ED)).json())(),10000,"jsDelivr list"); const arr=Array.isArray(j)?j:(j.editions||Object.values(j));
        merge(arr.map(x=>({k:x.slug,name:x.name||x.slug,author:x.author_name||"",language:(x.language_name||"other").replace(/^./,c=>c.toUpperCase())}))); }
      else { const all=await withTimeout((async()=>(await cfetch(ED_LIST)).json())(),10000,"jsDelivr list"); merge(Object.entries(all).map(([k,v])=>({k,name:v.name||k,author:v.author||"",language:v.language}))); }
    }catch(e){ notes.push("jsDelivr: "+errText(e)); }
    const n=$("#edNote"); if(n) n.textContent=notes.join("\n");
  })();
}

const normAr=s=>String(s).replace(/[\u064B-\u065F\u0670\u0640]/g,"").replace(/[أإآٱ]/g,"ا").replace(/ى/g,"ي").replace(/ة/g,"ه");
const juzOfPage=p=>Math.min(30,p<22?1:Math.floor((p-2)/20)+1);
const ROSETTE=`<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 2l5.5 7.2 8.9-1.9 1.9 8.9L47 22l-7.2 5.5 1.9 8.9-8.9 1.9L24 46l-5.5-7.2-8.9 1.9-1.9-8.9L1 26l7.2-5.5-1.9-8.9 8.9-1.9z"/><circle cx="24" cy="24" r="15"/></svg>`;
/** the surah list: search + juz filter + ornamental cards. Used by the Settings tab and by the stand-alone window opened from the player title */
function surahPicker(b){
  b.innerHTML=`<div class="sp-top"><label class="sp-search"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M16.5 16.5L21 21"/></svg><input id="sq" type="search" placeholder="${t("search")}…" autocomplete="off"></label>
    <select id="sjz"><option value="0">${t("allJuz")}</option>${Array.from({length:30},(_,i)=>`<option value="${i+1}">${t("juzW")} ${ar(i+1)}</option>`).join("")}</select><span class="sp-count" id="spc"></span></div><div id="sg" class="sgrid"></div>`;
  const playing=()=>!audio.paused;
  const draw=()=>{ const q=normAr($("#sq").value.trim()), jz=+$("#sjz").value;
    const items=SURAHS.map((s,i)=>({s,i:i+1})).filter(({s,i})=>(!jz||juzOfPage(s.p)===jz)&&(!q||normAr(s.n).includes(q)||String(i)===q||ar(i)===q));
    $("#spc").textContent=ar(items.length)+" / "+ar(114);
    $("#sg").innerHTML=items.map(({s,i})=>`<button class="scard${i===cur.s?" cur":""}${i===cur.s&&playing()?" playing":""}" data-n="${i}"><span class="rosette">${ROSETTE}<b>${ar(i)}</b></span>
      <span class="sc-name"><span class="lig">surah${String(i).padStart(3,"0")}</span><span class="txt">${s.n}</span></span>
      <span class="sc-meta">${ar(s.v)} ${t("ayahs")} · ${t("pageAbbr")} ${ar(s.p)}</span></button>`).join("")||`<div class="hint2">${t("empty")}</div>`; };
  draw(); $("#sq").oninput=draw; $("#sjz").onchange=draw; $("#sq").focus();
  $("#sg .cur")?.scrollIntoView({block:"center"});
  $("#sg").onclick=e=>{ const c=e.target.closest(".scard"); if(!c) return; const n=+c.dataset.n;
    cur={s:n,a:1}; autoCur=false; hlOn=false; markCur(); closeModal(); go(SURAHS[n-1].p,false); syncNav();
    $("#pTitle").textContent=`${SURAHS[n-1].n} · ${ar(n)}:${ar(1)} · ${RECITERS[rIdx].ar}`; };
}
function tabSurahs(b){ b.innerHTML=`<h3>${t("surahs")}</h3><div id="spBody" class="spwrap"></div>`; surahPicker($("#spBody")); }
function openSurahModal(){                                    // click on the surah name in the player bar
  modal(`<div class="sp-head"><h3>${t("surahs")}</h3><button class="x" id="spX" title="×">×</button></div><div id="spBody" class="spwrap"></div>`,"wide sp");
  $("#spX").onclick=closeModal; surahPicker($("#spBody"));
}

/** reciters: one framed card per reciter, the qualities (different sizes) are ticked with check boxes */
const fmtMB=mb=>mb>=1000?(mb/1000).toFixed(1)+" GB":Math.round(mb)+" MB";
function reciterGroups(){
  const g=new Map(); RECITERS.forEach((r,i)=>{ if(!g.has(r.ar)) g.set(r.ar,[]); g.get(r.ar).push(i); });
  return [...g].map(([name,idx])=>({name,idx:idx.sort((x,y)=>(+RECITERS[y].kb||0)-(+RECITERS[x].kb||0))}));
}
function tabReciters(b){
  b.innerHTML=`<h3>${t("reciter")}</h3><small class="cr">${t("quality")} · ≈ MB — ${t("est")}</small><div id="rcs" class="rgrid">`+reciterGroups().map(g=>`<div class="rcard${g.idx.includes(rIdx)?" cur":""}">
      <div class="rc-h"><span class="rc-ico">${MUSIC}</span><span class="rc-name">${g.name}</span></div>`+
      g.idx.map(i=>{ const kb=+RECITERS[i].kb||0;
        return `<label class="rq${i===rIdx?" on":""}"><input type="checkbox" class="cb" data-i="${i}"${i===rIdx?" checked":""}><span class="rq-kb">${kb?kb+" kbps":"—"}</span><small title="${t("est")}">${kb?"≈ "+fmtMB(kb*3.6):""}</small>
          <button class="dli" data-dl="${i}" title="${t("dlRec")}">${DL_ICON}</button><small class="st"></small></label>`; }).join("")+`</div>`).join("")+`</div>`;
  $("#rcs").onchange=e=>{ const cb=e.target.closest(".cb"); if(!cb) return; rIdx=+cb.dataset.i; SV("reciter",rIdx);        // one quality is always selected
    $("#pTitle").textContent=`${SURAHS[cur.s-1].n} · ${ar(cur.s)}:${ar(cur.a)} · ${RECITERS[rIdx].ar}`; tabReciters(b); if(!audio.paused) play(cur.s,cur.a); };
  $("#rcs").onclick=e=>{ const d=e.target.closest(".dli"); if(!d) return; e.preventDefault(); dlReciter(RECITERS[+d.dataset.dl].dir,n=>d.parentNode.querySelector(".st").textContent=n); };
}

const pool=async(items,n,fn)=>{ let i=0; await Promise.all(Array.from({length:n},async()=>{ while(i<items.length) await fn(items[i++]); })); };
async function diag(url){
  try{ if(TAURI) return await TAURI.invoke("net_diag",{url});
       const r=await fetch(url); return `HTTP ${r.status}`; }
  catch(e){ return errText(e)+(TAURI?"":" — browser (CORS/network)"); }
}
const PAGE_URL=p=>`${API}/verses/by_page/${p}?words=true&word_fields=code_v1,line_number&per_page=50&mushaf=2`;
async function downloadAll(say){
  const pages=[...Array(604).keys()].map(i=>i+1); let fOk=0,fBad=0,pOk=0,pBad=0,fErr="",pErr="",dead=false;
  const show=()=>say(`${t("fonts")}: ${ar(fOk)}/${ar(604)}${fBad?` (${t("failed")} ${ar(fBad)})`:""}  ·  ${t("pages")}: ${ar(pOk)}/${ar(604)}${pBad?` (${t("failed")} ${ar(pBad)})`:""}`,(fOk+fBad+pOk+pBad)/12.08,fErr||pErr);
  await pool(pages,6,async p=>{ try{ await cfetch(FONT_CDN(p)); fOk++; }catch(e){ fBad++; fErr=fErr||errText(e); } show(); });   // fonts never depend on the page data
  let streak=0;
  for(const p of pages){
    try{ const l=await fetch(`data/pages/${p}.json`); if(l.ok){ pOk++; show(); continue; } }catch(e){}
    try{ await cfetch(PAGE_URL(p)); pOk++; streak=0; }catch(e){ pBad++; pErr=pErr||errText(e); if(++streak>=3&&pOk===0){ dead=true; break; } }
    show(); await sleep(120);
  }
  say(`${t("fonts")}: ${ar(fOk)}/${ar(604)}${fBad?` (${t("failed")} ${ar(fBad)})`:""}  ·  ${t("pages")}: ${ar(pOk)}/${ar(604)}${pBad?` (${t("failed")} ${ar(pBad)})`:""}`,100,(dead?t("noData")+"\n":"")+(fErr||pErr));
}
function tabAbout(b){
  b.innerHTML=`<h3>${t("about")}</h3>
   <div class="about">
     
     <div class="ab-name">القرآن الكريم</div><div class="ab-version">${t("version")}: Quran_V0.1.0</div>
     <div class="ab-body" id="abBody">
       <p class="ab-credit">${t("designer")}: <b>کورد لینوکس</b> (<a href="https://www.linux.krd" target="_blank" rel="noopener noreferrer">www.linux.krd</a>)</p>
       <p class="ab-telegram">${t("telegramAddress")}:</p>
       <div class="ab-contacts">
         <a class="ab-contact" href="https://t.me/qezwan" target="_blank" rel="noopener noreferrer"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21.5 3.5 18.3 20c-.2 1.2-.9 1.5-1.8 1l-5-3.7-2.4 2.3c-.3.3-.6.6-1.1.6l.4-5.1 9.3-8.4c.4-.4-.1-.6-.6-.2L5.6 13.7.7 12.2c-1.1-.3-1.1-1 .2-1.5L20 3.2c.9-.3 1.7.2 1.5.3Z"/></svg><span>قەزوان</span></a>
         <a class="ab-contact" href="https://t.me/aga_ismael" target="_blank" rel="noopener noreferrer"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21.5 3.5 18.3 20c-.2 1.2-.9 1.5-1.8 1l-5-3.7-2.4 2.3c-.3.3-.6.6-1.1.6l.4-5.1 9.3-8.4c.4-.4-.1-.6-.6-.2L5.6 13.7.7 12.2c-1.1-.3-1.1-1 .2-1.5L20 3.2c.9-.3 1.7.2 1.5.3Z"/></svg><span>ئاگا</span></a>
       </div>
       <img class="ab-art" src="assets/about-calligraphy.webp" alt="نشان خوشنویسی الله">
     </div>
   </div>
   <label>${t("credits")}</label>
   <ul class="credits"><li>Tanzil.net — translations, tafsir, Quran text (non-commercial)</li><li>Quran Foundation — QCF page fonts</li><li>QUL / Tarteel — surah name font, mushaf layout data (<a href="https://qul.tarteel.ai/resources/font/surah-header-font" target="_blank" rel="noopener noreferrer">Surah header font</a>)</li>
     <li>EveryAyah.com — recitations</li><li>turn.js (non-commercial BSD) · jQuery (MIT)</li><li>fawazahmed0/quran-api · spa5k/tafsir_api — optional online sources</li></ul>`;
}
function tabGeneral(b){
  b.innerHTML=`<h3>${t("general")}</h3>
   <label>${t("lang")}</label><div class="chips" id="sLang">${Object.entries(LANGS).map(([k,v])=>`<button class="chip${k===lang?" sel":""}" data-k="${k}">${v}</button>`).join("")}</div>
   <label>${t("offline")}</label><button class="pri" id="sDl" style="align-self:flex-start">${t("dlAll")}</button><div id="sPg" class="prog"><i></i></div><small id="sTx"></small><pre id="sEr" class="err"></pre>
   <small class="cr">Translations &amp; tafsir: <b>Tanzil.net</b> (non-commercial, CC&nbsp;BY&nbsp;3.0) · Quran fonts: Quran Foundation · audio: EveryAyah.com</small>
   <label>${t("diag")}</label><button class="chip" id="sDiag" style="align-self:flex-start">${t("diag")}</button><div id="sDo" class="diag"></div>`;
  $("#sLang").onclick=e=>{ const k=e.target.dataset.k; if(!k) return; lang=k; SV("lang",lang); applyLang(); openSettings("general"); };
  $("#sDl").onclick=async e=>{ e.currentTarget.disabled=true;
    await downloadAll((txt,pct,err)=>{ if(!$("#sTx")) return; $("#sTx").textContent=txt; $("#sPg i").style.width=Math.min(100,pct)+"%"; $("#sEr").textContent=err||""; });
    const bt=$("#sDl"); if(bt) bt.disabled=false; };
  $("#sDiag").onclick=async()=>{
    const tests=[["everyayah (audio)","https://everyayah.com/data/MaherAlMuaiqly128kbps/001001.mp3"],["QCF fonts",FONT_CDN(1)],["Tanzil (translations)",TZ_URLS("en.sahih")[0]],["translations (jsDelivr)",ED_LIST],["tafsir",TAF_ED],["page data (quran.com v4)",PAGE_URL(1)]];
    $("#sDo").innerHTML=tests.map(([n])=>`<div>… ${n}</div>`).join("");
    const out=[]; for(const [n,u] of tests){ const r=await diag(u); out.push(`<div class="${/^(OK|HTTP 2)/.test(r)?"ok":"bad"}"><b>${/^(OK|HTTP 2)/.test(r)?"✓":"✗"} ${n}</b><br><small>${esc0(r)}</small></div>`); $("#sDo").innerHTML=out.join(""); } };
}

$("#btnSettings").onclick=()=>openSettings();
$("#pReciter").onclick=()=>openSettings("reciters");
$("#pTitle").onclick=openSurahModal;
applyLang();
