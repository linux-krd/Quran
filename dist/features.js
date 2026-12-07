// features.js — page-turn navigation, ayah highlight, khatm statistics, bookmarks, search, favourites, notes
let hl = LS("hl","#0f7a4f"); const HL=["#0f7a4f","#1d5fd1","#0f766e","#b4232a"];   // text colours
const setHl=()=>document.documentElement.style.setProperty("--hl",hl); setHl();
let hlOn=false, autoCur=true, busy=false;
let visSel=()=>"";                       // flip.js sets ".leaf.vis " so only the pages in view count
const names=s=>SURAHS[s-1]?.n||"";
const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const dkey=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
const CH_R=`<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>`, CH_L=`<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>`;
const label=(s,a)=>`${names(s)} · ${ar(s)}:${ar(a)}`;

// ---------- reading log (stored in the SQLite settings table as JSON) ----------
let RL=LS("rlog",[]);
(function(){ const ck=dkey(new Date(Date.now()-8*864e5)), m=new Map();     // keep hours for ~a week, older days are summed
  for(const [d,h,n] of RL){ const k=d+"|"+(d<ck?0:h); m.set(k,(m.get(k)||0)+n); }
  RL=[...m].map(([k,n])=>{ const [d,h]=k.split("|"); return [d,+h,n]; }); })();
function logRead(n){ if(!(n>0)) return; const now=new Date(), d=dkey(now), h=now.getHours();
  const e=RL.find(x=>x[0]===d&&x[1]===h); e?e[2]+=n:RL.push([d,h,n]); SV("rlog",RL); }

// ---------- ayah -> page ----------
async function pageOfAyah(s,a){
  try{ const j=await (await cfetch(`${API}/verses/by_key/${s}:${a}?mushaf=2`)).json(); if(j.verse?.page_number) return j.verse.page_number; }catch(e){}
  return SURAHS[s-1].p;
}

// ---------- page-turn animation ----------
const P="perspective(2200px) ";
const reduced=()=>matchMedia("(prefers-reduced-motion: reduce)").matches;
function paper(el,on){ el.style.background=on?getComputedStyle(document.body).backgroundColor:""; el.style.boxShadow=on?"inset 0 0 50px #0003":""; }
async function go(np,log){
  np=Math.max(1,Math.min(mode==="spread"?603:604,np)); if(mode==="spread"&&np%2===0) np--;
  while(busy) await sleep(40);
  if(np===page){ markCur(); syncNav(); return; }
  busy=true; const fwd=np>page, R=$("#pageR"), L=$("#pageL");
  if(log&&fwd) logRead(new Set([...document.querySelectorAll(".w")].map(w=>w.dataset.s+":"+w.dataset.a)).size);
  const anim=!reduced(); let out=null;
  if(anim){
    const leaf = mode==="spread" ? (fwd?L:R) : R;
    leaf.style.transformOrigin = mode==="spread" ? (fwd?"100% 50%":"0% 50%") : "0% 50%";
    paper(leaf,true);
    const ang = mode==="spread" ? (fwd?90:-90) : (fwd?-90:90);
    out=leaf.animate([{transform:P+"rotateY(0deg)",filter:"brightness(1)"},{transform:P+`rotateY(${ang}deg)`,filter:"brightness(.82)"}],{duration:260,easing:"ease-in",fill:"forwards"});
    await out.finished;
  }
  page=np; await render();
  if(out){ out.cancel(); [R,L].forEach(e=>paper(e,false));
    if(mode==="spread"){
      const inn = fwd?R:L; inn.style.transformOrigin=fwd?"0% 50%":"100% 50%"; paper(inn,true);
      const other = fwd?L:R;
      other.animate([{opacity:0},{opacity:1}],{duration:260,easing:"ease-out"});
      await inn.animate([{transform:P+`rotateY(${fwd?-90:90}deg)`,filter:"brightness(.82)"},{transform:P+"rotateY(0deg)",filter:"brightness(1)"}],{duration:300,easing:"ease-out"}).finished;
      paper(inn,false);
    }else{
      R.style.transformOrigin="100% 50%"; paper(R,true);
      await R.animate([{transform:P+`rotateY(${fwd?90:-90}deg)`,filter:"brightness(.82)"},{transform:P+"rotateY(0deg)",filter:"brightness(1)"}],{duration:300,easing:"ease-out"}).finished;
      paper(R,false);
    }
  }
  busy=false;
}
turn=function(dir){ go(page+dir*(mode==="spread"?2:1),true); };

// ---------- current ayah highlight (dark colour behind the Quran words being read) ----------
let lastScrollKey="";
function markCur(){
  document.querySelectorAll(".on").forEach(x=>x.classList.remove("on")); if(!hlOn){ lastScrollKey=""; return; }
  const sel=`[data-s="${cur.s}"][data-a="${cur.a}"]`;
  document.querySelectorAll(sel).forEach(x=>x.classList.add("on"));
  const tv=document.querySelector("#transBody .tv.on"), key=cur.s+":"+cur.a;     // the translation / tafsir block follows the recitation
  if(tv&&key!==lastScrollKey){ lastScrollKey=key; tv.scrollIntoView({block:"center",behavior:"smooth"}); }
}
async function ensureVisible(s,a){
  if(document.querySelector(`${visSel()}.w[data-s="${s}"][data-a="${a}"]`)) return;
  await go(await pageOfAyah(s,a),false);
}
const _play=play;
play=async function(s,a){
  if(a>(SURAHS[s-1]?.v||0)){ s=Math.min(114,s+1); a=1; } else if(a<1){ s=Math.max(1,s-1); a=SURAHS[s-1].v; }
  autoCur=false; hlOn=true; await _play(s,a); await ensureVisible(s,a); markCur(); syncNav();
};
const _oe=audio.onended; audio.onended=()=>{ logRead(1); _oe(); };
async function goToAyah(s,a){
  cur={s,a}; autoCur=false; hlOn=true; markCur(); await go(await pageOfAyah(s,a),false); markCur(); syncNav();
  setTimeout(()=>{ if(audio.paused&&!audio.currentTime){ hlOn=false; markCur(); } },3000);
}
const _render=render;
render=async function(){
  await _render();
  if(autoCur){ const w=document.querySelector("#pageR .w"); if(w) cur={s:+w.dataset.s,a:+w.dataset.a}; }
  markCur(); syncNav();
};

// ---------- bottom navigation inside the page frame ----------
function buildNav(){
  $("#pgnav").innerHTML=`<button class="nb" id="nPrev" title="${t("prevPage")}">${CH_R}</button>
   <label>${t("surahW")}<input id="nSurah" type="number" min="1" max="114"></label>
   <label>${t("ayahW")}<input id="nAyah" type="number" min="1"></label>
   <label>${t("page")}<input id="nPage" type="number" min="1" max="604"></label>
   <button class="nb" id="nNext" title="${t("nextPage")}">${CH_L}</button>`;
  $("#nPrev").onclick=()=>turn(-1); $("#nNext").onclick=()=>turn(1);
  const jump=()=>{ const s=Math.max(1,Math.min(114,+$("#nSurah").value||1)), a=Math.max(1,Math.min(SURAHS[s-1].v,+$("#nAyah").value||1)); goToAyah(s,a); };
  for(const id of ["#nSurah","#nAyah"]) $(id).onkeydown=e=>{ if(e.key==="Enter") jump(); };
  $("#nSurah").onchange=()=>{ $("#nAyah").value=1; jump(); }; $("#nAyah").onchange=jump;
  $("#nPage").onkeydown=e=>{ if(e.key==="Enter") go(+e.target.value||1,false); }; $("#nPage").onchange=e=>go(+e.target.value||1,false);
  syncNav();
}
function syncNav(){ if(!$("#nSurah")) return; $("#nSurah").value=cur.s; $("#nAyah").value=cur.a; $("#nAyah").max=SURAHS[cur.s-1]?.v||286; $("#nPage").value=page; }
const _al=applyLang; applyLang=function(){ _al(); buildNav(); };

// ---------- khatm: 3D column / bar charts ----------
let goal=LS("goal",20), kRange="week", kType="col";
const LOC={ckb:"ckb",fa:"fa",ar:"ar",en:"en",tr:"tr",ur:"ur"};
function fmtName(date,opt){ try{ return date.toLocaleDateString(LOC[lang]||"ar",opt); }catch(e){ return date.toLocaleDateString("ar",opt); } }
function aggregate(range){
  const now=new Date(), by={}; for(const [d,h,n] of RL) by[d]=(by[d]||0)+n;
  const labels=[], vals=[];
  if(range==="day"){ const td=dkey(now); for(let h=0;h<24;h++){ labels.push(ar(h)); vals.push(RL.filter(x=>x[0]===td&&x[1]===h).reduce((s,x)=>s+x[2],0)); } }
  else if(range==="week"){ for(let i=6;i>=0;i--){ const d=new Date(now); d.setDate(now.getDate()-i); labels.push(fmtName(d,{weekday:"short"})); vals.push(by[dkey(d)]||0); } }
  else if(range==="month"){ const y=now.getFullYear(), m=now.getMonth(), n=new Date(y,m+1,0).getDate();
    for(let d=1;d<=n;d++){ labels.push(ar(d)); vals.push(by[dkey(new Date(y,m,d))]||0); } }
  else { const y=now.getFullYear(); for(let m=0;m<12;m++){ const pre=`${y}-${String(m+1).padStart(2,"0")}`;
    labels.push(fmtName(new Date(y,m,1),{month:"short"})); vals.push(Object.entries(by).filter(([k])=>k.startsWith(pre)).reduce((s,[,v])=>s+v,0)); } }
  return {labels,vals};
}
function chart(labels,vals,type,g){
  const n=vals.length, max=Math.max(1,...vals,g||0), step=Math.ceil(n/12);
  if(type==="col"){
    const W=680,H=280,L=40,B=34,T=22,R=18,pw=W-L-R,ph=H-T-B,slot=pw/n,bw=Math.min(30,slot*.58),dx=bw*.42,dy=bw*.3;
    let s=`<svg viewBox="0 0 ${W} ${H}" class="ch">`;
    for(let i=0;i<=4;i++){ const y=T+ph-ph*i/4; s+=`<line x1="${L}" x2="${W-R}" y1="${y}" y2="${y}" class="gl"/><text x="${L-6}" y="${y+4}" class="al" text-anchor="end">${ar(Math.round(max*i/4))}</text>`; }
    vals.forEach((v,i)=>{ const h=ph*v/max, x=L+slot*i+(slot-bw)/2, y=T+ph-h, base=T+ph;
      s+=`<g class="bar"><polygon points="${x+bw},${y} ${x+bw+dx},${y-dy} ${x+bw+dx},${base-dy} ${x+bw},${base}" style="fill:var(--b-side)"/>
        <rect x="${x}" y="${y}" width="${bw}" height="${Math.max(h,0)}" style="fill:var(--b-front)"/>
        <polygon points="${x},${y} ${x+dx},${y-dy} ${x+bw+dx},${y-dy} ${x+bw},${y}" style="fill:var(--b-top)"/></g>`;
      if(i%step===0) s+=`<text x="${x+bw/2}" y="${H-12}" class="al" text-anchor="middle">${labels[i]}</text>`;
      if(v>0&&n<=12) s+=`<text x="${x+bw/2+dx/2}" y="${y-dy-5}" class="av" text-anchor="middle">${ar(v)}</text>`; });
    if(g){ const y=T+ph-ph*g/max; s+=`<line x1="${L}" x2="${W-R}" y1="${y}" y2="${y}" class="goal"/>`; }
    return s+"</svg>";
  }
  const rh=n>14?22:30, L=70, T=16, B=14, W=680, R=40, H=T+B+rh*n, pw=W-L-R, bh=rh*.55, dx=bh*.55, dy=bh*.5;
  let s=`<svg viewBox="0 0 ${W} ${H}" class="ch">`;
  if(g){ const x=L+pw*g/max; s+=`<line x1="${x}" x2="${x}" y1="${T-6}" y2="${H-B}" class="goal"/>`; }
  vals.forEach((v,i)=>{ const w=pw*v/max, y=T+rh*i+(rh-bh)/2+dy/2;
    s+=`<text x="${L-8}" y="${y+bh*.7}" class="al" text-anchor="end">${labels[i]}</text>
      <polygon points="${L},${y} ${L+dx},${y-dy} ${L+w+dx},${y-dy} ${L+w},${y}" style="fill:var(--b-top)"/>
      <rect x="${L}" y="${y}" width="${Math.max(w,0)}" height="${bh}" style="fill:var(--b-front)"/>
      <polygon points="${L+w},${y} ${L+w+dx},${y-dy} ${L+w+dx},${y+bh-dy} ${L+w},${y+bh}" style="fill:var(--b-side)"/>`;
    if(v>0) s+=`<text x="${L+w+dx+6}" y="${y+bh*.7}" class="av">${ar(v)}</text>`; });
  return s+"</svg>";
}
function khatmModal(){
  const total=RL.reduce((s,x)=>s+x[2],0), done=Math.floor(total/6236), pct=((total%6236)/6236*100);
  const td=dkey(new Date()), today=RL.filter(x=>x[0]===td).reduce((s,x)=>s+x[2],0), gp=Math.min(100,goal?today/goal*100:0);
  modal(`<h3>${t("khatm")}</h3>
   <div class="kh-top"><div class="ring" style="--p:${pct}"><b>${ar(Math.round(pct))}%</b></div>
     <div class="kh-st"><div>${t("total")}: <b>${ar(total)}</b> / ${ar(6236)}</div><div>${t("completions")}: <b>${ar(done)}</b></div></div></div>
   <div class="kh-goal"><label>${t("goal")}</label><input id="kGoal" type="number" min="0" max="6236" value="${goal}">
     <div class="gbar"><i style="width:${gp}%"></i></div><small>${t("today")}: ${ar(today)} / ${ar(goal)}</small></div>
   <div class="kh-tabs"><div class="seg" id="kTabs">${["day","week","month","year"].map(r=>`<button data-r="${r}" class="${r===kRange?"sel":""}">${t(r)}</button>`).join("")}</div>
     <div class="seg" id="kType"><button data-y="col" class="${kType==="col"?"sel":""}" title="column"><svg viewBox="0 0 24 24"><path d="M5 20V11M12 20V4M19 20v-6"/></svg></button><button data-y="bar" class="${kType==="bar"?"sel":""}" title="bar"><svg viewBox="0 0 24 24"><path d="M4 5h11M4 12h16M4 19h8"/></svg></button></div></div>
   <div id="kChart"></div>
   <div class="kh-add"><input id="kAdd" type="number" min="1" placeholder="${t("addRead")}"><button id="kAddBtn" class="pri">+</button></div>`,true);
  const draw=()=>{ const {labels,vals}=aggregate(kRange); $("#kChart").innerHTML=chart(labels,vals,kType,kRange==="week"||kRange==="month"?goal:0); };
  draw();
  $("#kTabs").onclick=e=>{ const r=e.target.dataset.r; if(!r) return; kRange=r; document.querySelectorAll("#kTabs button").forEach(b=>b.classList.toggle("sel",b.dataset.r===r)); draw(); };
  $("#kType").onclick=e=>{ const y=e.target.closest("button")?.dataset.y; if(!y) return; kType=y; document.querySelectorAll("#kType button").forEach(b=>b.classList.toggle("sel",b.dataset.y===y)); draw(); };
  $("#kGoal").onchange=e=>{ goal=Math.max(0,+e.target.value||0); SV("goal",goal); khatmModal(); };
  $("#kAddBtn").onclick=()=>{ const n=Math.floor(+$("#kAdd").value); if(n>0){ logRead(n); khatmModal(); } };
}
$("#btnKhatm").onclick=khatmModal;

// ---------- bookmarks ----------
let BM=LS("bookmarks",[]);
function bookmarksModal(){
  modal(`<h3>${t("bookmarks")}</h3><button id="bAdd" class="pri">${t("addHere")} — ${label(cur.s,cur.a)}</button><div id="bl" class="list"></div>`,true);
  const draw=()=>{ $("#bl").innerHTML=BM.length?BM.map((b,i)=>`<div class="res" data-i="${i}"><b>${label(b.s,b.a)}</b><small>${t("page")} ${ar(b.p)}</small><button class="x" data-x="${i}">×</button></div>`).join(""):`<div class="hint2">${t("empty")}</div>`; };
  draw();
  $("#bAdd").onclick=()=>{ if(!BM.some(b=>b.s===cur.s&&b.a===cur.a)){ BM.push({s:cur.s,a:cur.a,p:page}); SV("bookmarks",BM); } draw(); };
  $("#bl").onclick=e=>{ const x=e.target.dataset.x; if(x!==undefined){ BM.splice(+x,1); SV("bookmarks",BM); draw(); return; }
    const r=e.target.closest(".res"); if(r){ const b=BM[+r.dataset.i]; closeModal(); goToAyah(b.s,b.a); } };
}
$("#btnMark").onclick=bookmarksModal;

// ---------- search in the ayahs: offline, in the Arabic text (Tanzil "simple-clean") and in the ticked translations / tafsirs ----------
const SEARCH_AR_URLS=["https://tanzil.net/pub/download/index.php?quranType=simple-clean&outType=txt-2&agree=true","https://raw.githubusercontent.com/quran2019/Quran19/master/quran-simple-clean.txt"];
const normSearch=s=>String(s).toLowerCase().replace(/[\u064B-\u065F\u0670\u0640\u0654\u0655\u06D6-\u06ED\u200c-\u200f]/g,"")
  .replace(/[أإآٱ]/g,"ا").replace(/[ىیي]/g,"ي").replace(/[کك]/g,"ك").replace(/[ةہھۀ]/g,"ه").replace(/ؤ/g,"و").replace(/ئ/g,"ي").replace(/[^\p{L}\p{N}\s]/gu," ").replace(/\s+/g," ").trim();
const CHARSETS={"ا":"اأإآٱ","ي":"يىیئ","ك":"كک","ه":"هةہھۀ","و":"وؤ"};
const hlRegex=words=>{ const dia="[\\u064B-\\u065F\\u0670\\u0640]*", cls=c=>CHARSETS[c]?`[${CHARSETS[c]}]`:c.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
  return new RegExp(words.map(w=>[...w].map(cls).join(dia)).join("|"),"giu"); };
let arClean=null;
function arabicClean(){                                              // the plain Arabic Quran text, downloaded once and cached in SQLite
  return arClean ||= (async()=>{ let last=null;
    for(const u of SEARCH_AR_URLS){ try{ const txt=await (await cfetch(u)).text(), {map,n}=parseSource(txt); if(n>=6000) return map; await cdel(u); last=new Error("unexpected file ("+n+" ayahs)"); }catch(e){ last=e; } }
    throw last||new Error("Quran text not available"); })().catch(e=>{ arClean=null; throw e; });
}
const searchIdx={};
async function searchIndex(scopeId,loader){                          // [{s,a,t,n}] with the normalised text
  if(searchIdx[scopeId]) return searchIdx[scopeId];
  const map=await loader(), out=[]; for(const s in map) for(const a in map[s]) out.push({s:+s,a:+a,t:map[s][a],n:normSearch(map[s][a])});
  return searchIdx[scopeId]=out;
}
async function runSearch(q,scopes){
  const words=normSearch(q).split(" ").filter(w=>w.length>0), res=[], notes=[];
  if(!words.length) return {res,notes,words};
  const sets=[];
  if(scopes.ar){ try{ sets.push({label:t("searchAr"),idx:await searchIndex("ar",arabicClean)}); }catch(e){ notes.push(t("searchNoAr")+"  ("+errText(e)+")"); } }
  if(scopes.tr) for(const id of selTr) try{ if(id.startsWith("u:")) sets.push({label:srcName("tr",id),idx:await searchIndex("tr:"+id,()=>userLoad(id))}); else if(id.startsWith("tz:")) sets.push({label:srcName("tr",id),idx:await searchIndex("tr:"+id,()=>tzLoad(id.slice(3)))}); }catch(e){ notes.push(srcName("tr",id)+": "+errText(e)); }
  if(scopes.taf) for(const id of selTaf) try{ if(id.startsWith("u:")) sets.push({label:srcName("taf",id),idx:await searchIndex("taf:"+id,()=>userLoad(id))}); else if(id.startsWith("tz:")) sets.push({label:srcName("taf",id),idx:await searchIndex("taf:"+id,()=>tzLoad(id.slice(3)))}); }catch(e){ notes.push(srcName("taf",id)+": "+errText(e)); }
  for(const set of sets) for(const r of set.idx){ if(words.every(w=>r.n.includes(w))){ res.push({s:r.s,a:r.a,t:r.t,label:set.label}); if(res.length>=200) break; } if(res.length>=200) break; }
  res.sort((x,y)=>x.s-y.s||x.a-y.a);
  return {res,notes,words};
}
$("#btnSearch").onclick=()=>{
  const sc={ar:true,tr:true,taf:true}, lang1=t;
  modal(`<h3>${t("search")}</h3><input id="qi" type="search" placeholder="${t("search")}…" autocomplete="off">
    <div class="scopes"><label><input type="checkbox" class="cb" data-k="ar" checked> ${t("searchAr")}</label><label><input type="checkbox" class="cb" data-k="tr" checked> ${t("translation")}${selTr.length?" ("+selTr.length+")":""}</label><label><input type="checkbox" class="cb" data-k="taf" checked> ${t("tafsir")}${selTaf.length?" ("+selTaf.length+")":""}</label></div>
    <small class="sstat" id="qs">${t("searchHint")}</small><div id="qr" class="list"></div>`,true);
  let tm,seq=0; $("#qi").focus();
  const go=async()=>{ const q=$("#qi").value.trim(), my=++seq, box=$("#qr"); if(!box) return;
    if(normSearch(q).length<2){ box.innerHTML=""; $("#qs").textContent=t("searchHint"); return; }
    $("#qs").textContent="…";
    const {res,notes,words}=await runSearch(q,sc); if(my!==seq||!$("#qr")) return;
    const rx=hlRegex(words), esc=x=>esc0(x).replace(rx,m=>`<em>${m}</em>`);
    $("#qs").innerHTML=`${ar(res.length)}${res.length>=200?"+":""} ${t("results")}`+(notes.length?`<br><span class="err">${esc0(notes.join(" · "))}</span>`:"");
    box.innerHTML=res.length?res.map(r=>`<div class="res" data-s="${r.s}" data-a="${r.a}"><b>${label(r.s,r.a)}</b><small>${esc0(r.label)}</small><div class="rt" dir="${isRtl(r.t)?"rtl":"ltr"}">${esc(r.t)}</div></div>`).join(""):`<div class="hint2">${t("empty")}</div>`; };
  $("#qi").oninput=()=>{ clearTimeout(tm); tm=setTimeout(go,250); };
  document.querySelector(".scopes").onchange=e=>{ const cb=e.target.closest(".cb"); if(cb){ sc[cb.dataset.k]=cb.checked; go(); } };
  $("#qr").onclick=e=>{ const r=e.target.closest(".res"); if(r){ closeModal(); goToAyah(+r.dataset.s,+r.dataset.a); } };
};

// ---------- favourites ----------
function favsModal(){
  modal(`<h3>${t("fav")}</h3><div id="fl" class="list"></div>`,true);
  const draw=()=>{ const items=[...favs].map(k=>k.split(":").map(Number)).sort((x,y)=>x[0]-y[0]||x[1]-y[1]);
    $("#fl").innerHTML=items.length?items.map(([s,a])=>`<div class="res" data-s="${s}" data-a="${a}"><b>${label(s,a)}</b><button class="x" data-x="${s}:${a}">×</button></div>`).join(""):`<div class="hint2">${t("empty")}</div>`; };
  draw();
  $("#fl").onclick=async e=>{ const x=e.target.dataset.x;
    if(x){ const [s,a]=x.split(":").map(Number); if(TAURI) await TAURI.invoke("fav_toggle",{surah:s,ayah:a}); else SV("favs",[...favs].filter(k=>k!==x)); favs.delete(x); showFav(); draw(); return; }
    const r=e.target.closest(".res"); if(r){ closeModal(); goToAyah(+r.dataset.s,+r.dataset.a); } };
}
$("#btnFav").onclick=favsModal;

// ---------- notes / reflections on an ayah ----------
let NOTES=LS("notes",{});
function notesModal(){
  const k=cur.s+":"+cur.a;
  modal(`<h3>${t("notes")}</h3><div class="cap">${label(cur.s,cur.a)}</div><textarea id="nt" rows="4">${esc(NOTES[k]||"")}</textarea><button id="nSave" class="pri">${t("save")}</button><div id="nl" class="list"></div>`,true);
  const draw=()=>{ const items=Object.keys(NOTES).map(x=>x.split(":").map(Number)).sort((x,y)=>x[0]-y[0]||x[1]-y[1]);
    $("#nl").innerHTML=items.map(([s,a])=>`<div class="res" data-s="${s}" data-a="${a}"><b>${label(s,a)}</b><div class="rt">${esc(NOTES[s+":"+a])}</div><button class="x" data-x="${s}:${a}">×</button></div>`).join(""); };
  draw(); $("#nt").focus();
  $("#nSave").onclick=()=>{ const v=$("#nt").value.trim(); v?NOTES[k]=v:delete NOTES[k]; SV("notes",NOTES); draw(); };
  $("#nl").onclick=e=>{ const x=e.target.dataset.x; if(x){ delete NOTES[x]; SV("notes",NOTES); draw(); return; }
    const r=e.target.closest(".res"); if(r){ closeModal(); goToAyah(+r.dataset.s,+r.dataset.a); } };
}
$("#btnNotes").onclick=notesModal;

buildNav(); render();
