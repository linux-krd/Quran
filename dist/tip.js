// tip.js — with the leaf icon (bottom-right) switched on, hovering an ayah shows its translation and tafsir
let tipTab="tr", tipKey="", tipT=null, tipH=null, tipEl=null;
function placeTip(anchor){
  if(!tipEl||!anchor) return;
  const r=anchor.getBoundingClientRect(), w=tipEl.offsetWidth, h=tipEl.offsetHeight, m=12;
  let x=Math.min(innerWidth-w-m,Math.max(m,r.left+r.width/2-w/2));
  let y=r.bottom+8; if(y+h>innerHeight-8) y=Math.max(m,r.top-h-8);
  tipEl.style.left=x+"px"; tipEl.style.top=y+"px";
}
async function fillTip(anchor){
  const [s,a]=tipKey.split(":").map(Number), key=tipKey, body=tipEl.querySelector(".tip-b"), kind=tipTab==="tr"?"tr":"taf";
  tipEl.querySelectorAll(".seg button").forEach(b=>b.classList.toggle("sel",b.dataset.k===tipTab));
  body.textContent="…"; placeTip(anchor);
  let html="";
  if(!(kind==="tr"?selTr:selTaf).length) html=`<div class="hint2">${t("tipHint")}<br><button class="pri" id="tipSet">${t(kind==="tr"?"translation":"tafsir")}</button></div>`;
  else html=srcHtml(await srcAll(kind,s,a));
  if(key!==tipKey||!tipEl) return;                          // the mouse has moved on
  body.innerHTML=html; placeTip(anchor);
  const b=body.querySelector("#tipSet"); if(b) b.onclick=()=>{ hideTip(); openSettings(kind==="tr"?"translation":"tafsir"); };
}
function openTip(anchor){
  const k=anchor.dataset.s+":"+anchor.dataset.a; if(tipEl&&k===tipKey) return;
  tipKey=k; const [s,a]=k.split(":").map(Number);
  if(!tipEl){ tipEl=document.createElement("div"); tipEl.id="tip"; document.body.appendChild(tipEl);
    tipEl.onmouseenter=()=>clearTimeout(tipH); tipEl.onmouseleave=()=>{ tipH=setTimeout(hideTip,350); };
    tipEl.onclick=e=>{ const b=e.target.closest(".seg button"); if(b){ tipTab=b.dataset.k; fillTip(tipEl._anchor); } }; }
  tipEl._anchor=anchor;
  tipEl.innerHTML=`<div class="tip-h"><span>${label(s,a)}</span><div class="seg"><button data-k="tr">${t("translation")}</button><button data-k="taf">${t("tafsir")}</button></div></div><div class="tip-b" dir="auto"></div>`;
  fillTip(anchor);
}
function hideTip(){ clearTimeout(tipT); clearTimeout(tipH); if(tipEl){ tipEl.remove(); tipEl=null; } tipKey=""; document.querySelectorAll(".hv").forEach(x=>x.classList.remove("hv")); }
function markHover(k){ document.querySelectorAll(".hv").forEach(x=>x.classList.remove("hv"));
  if(k) document.querySelectorAll(`.w[data-s="${k.split(":")[0]}"][data-a="${k.split(":")[1]}"]`).forEach(x=>x.classList.add("hv")); }

document.addEventListener("mouseover",e=>{
  if(!showTip) return;
  const w=e.target.closest(".w");
  if(w){ clearTimeout(tipH); markHover(w.dataset.s+":"+w.dataset.a); clearTimeout(tipT); tipT=setTimeout(()=>openTip(w),180); }
  else if(!e.target.closest("#tip")){ clearTimeout(tipT); markHover(null); clearTimeout(tipH); tipH=setTimeout(hideTip,350); }
});
addEventListener("keydown",e=>{ if(e.key==="Escape") hideTip(); });
function setTipMode(on){ showTip=on; SV("showTip",on); $("#btnFlame").classList.toggle("act",on); if(!on){ hideTip(); markHover(null); } }
$("#btnFlame").onclick=()=>setTipMode(!showTip);
$("#btnFlame").classList.toggle("act",showTip);
