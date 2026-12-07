(async()=>{
  const T = window.__TAURI__ && window.__TAURI__.core;
  if(T){ try{ const all=await T.invoke("settings_all"); for(const [k,v] of Object.entries(all)) localStorage[k]=v; }catch(e){} }
  const load=src=>new Promise(r=>{ const s=document.createElement("script"); s.src=src; s.onload=r; s.onerror=r; document.body.appendChild(s); });   // a missing optional file must not stop the app
  await load("lib/jquery.min.js"); await load("lib/turn.min.js"); await load("app.js"); await load("features.js"); await load("settings.js"); await load("tip.js"); await load("flip.js");
})();
