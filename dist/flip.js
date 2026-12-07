// flip.js — "book" page turning with turn.js (http://www.turnjs.com/). Used only when Settings → Appearance → Page turning = Book
// and lib/jquery.min.js + lib/turn.min.js are present; otherwise the normal view updates immediately without a page-turn animation.
//
// Mapping (no `direction:'rtl'` needed, so it works with turn.js 3 and 4): turn.js pages run left→right, the mushaf runs
// right→left, so the book is built in reverse:   turn page t = 606 − q     (q = mushaf page 1..604, q=0 and q=605 are blank end pages)
//   spread (t=604,605) = mushaf pages 2 | 1 ;  spread (2,3) = 604 | 603 ;  "forward in the Quran" = turn.js "previous".
const FLIP_WANTED = true;
const TURN_OK = !!(window.jQuery && jQuery.fn && jQuery.fn.turn);
const HAS_TURN = FLIP_WANTED && TURN_OK;
const TURN_MISSING = FLIP_WANTED && !TURN_OK;
const NT = 606, tOf = q => NT - q, qOf = t => NT - t;

if(HAS_TURN){
  const $j = window.jQuery;
  let $book = null; const leafD = {}, filled = {};
  document.body.classList.add("turnjs");
  visSel = () => ".leaf.vis ";

  const bookDims = () => {
    const r = $("#spread").getBoundingClientRect();
    const single = mode==="single";
    let pw = single ? Math.floor(r.width) : Math.min(Math.floor(r.width/2), Math.round(680*fscale/100));   // single page: as wide as the translation column
    pw = Math.max(260, pw);
    return { pw, w: single?pw:pw*2, H: Math.max(320, Math.floor(r.height) - 54) };
  };

  async function fillLeaf(q){
    if(q<1||q>604||filled[q]) return; filled[q]=true;
    const el = $j(`#book .leaf[data-q="${q}"]`)[0] || leafEls[q]; if(!el) return;
    const {d,lines,side} = await pageParts(q); leafD[q]=d;
    el.innerHTML = lines + `<div class="lside">${side}</div>`;
    if(el.offsetWidth>0 && d) fitLines(el); else el.dataset.fit="0";
    markCur(); syncNav();
  }
  const leafEls = {};
  const near = (ts, r=2) => { const qs=new Set(); ts.filter(Boolean).forEach(t=>{ for(let k=-r;k<=r;k++) qs.add(qOf(t)+k); }); return [...qs].filter(q=>q>=1&&q<=604); };
  const refitVisible = () => document.querySelectorAll(".leaf.vis").forEach(el=>{ if(el.dataset.fit==="0" || true) fitLines(el); el.dataset.fit="1"; });

  function initBook(){
    const {w,H} = bookDims();
    $book = $j("<div id='book'></div>");
    for(let t=1;t<=NT;t++){                                   // every page exists up-front (empty); content is filled on demand
      const q = qOf(t), el = document.createElement("div");
      el.className = "leaf " + (q<1||q>604?"cover":(q%2?"odd":"even")); el.dataset.q = q; leafEls[q] = el; $book.append(el);
    }
    $j("#spread").append($book);
    $book.turn({
      width:w, height:H, display: mode==="single"?"single":"double", pages:NT, page:tOf(page),
      duration:650, gradients:true, acceleration:true, autoCenter:true, elevation:50,
      when:{
        // dragging a page corner toward a blank end page (turn page 1 or 606) is refused
        start:(e,o)=>{ if(o && (o.page<=1||o.page>=NT||o.next<=1||o.next>=NT)) e.preventDefault(); },
        turning:(e,pg,view)=>{
          if(autoReadLog){ const cur=$book.turn("view"); if(cur && pg<Math.max(...cur)) logRead(new Set([...document.querySelectorAll(".leaf.vis .w")].map(x=>x.dataset.s+":"+x.dataset.a)).size); }
          near(view||[pg],1).forEach(fillLeaf); },
        turned:(e,pg,view)=>{ onTurned(view||[pg]); }
      }
    });
    near([tOf(page)],3).forEach(fillLeaf); onTurned($book.turn("view")||[tOf(page)]);
  }
  let autoReadLog = true;

  function onTurned(view){
    const qs = view.filter(Boolean).map(qOf).filter(q=>q>=1&&q<=604); if(!qs.length) return;
    page = mode==="single" ? qs[0] : (Math.min(...qs)%2 ? Math.min(...qs) : Math.min(...qs)-1);
    SV("page",page);
    document.querySelectorAll(".leaf.vis").forEach(el=>el.classList.remove("vis"));
    qs.forEach(q=>{ const el=leafEls[q]; if(el) el.classList.add("vis"); });
    near(view,2).forEach(fillLeaf);
    requestAnimationFrame(()=>{ refitVisible(); });
    if(autoCur){ const w=document.querySelector(`.leaf[data-q="${page}"] .w`); if(w) cur={s:+w.dataset.s,a:+w.dataset.a}; }
    markCur(); syncNav();
    if(mode==="single") renderTransFor(page);
  }
  async function renderTransFor(q){ const d = leafD[q] || await loadPage(q); await renderTrans(d); }

  function applyBookMode(){
    const want = mode==="single" ? "single" : "double", {w,H} = bookDims();
    if($book.turn("display")!==want) $book.turn("display",want);
    $book.turn("size",w,H);
    const t = tOf(page); if(!view$().includes(t)) $book.turn("page",t);
    fitStage();
  }
  const view$ = () => ($book.turn("view")||[]);

  // ---- hooks used by the rest of the app ----
  go = async function(np){
    np = Math.max(1,Math.min(604,np)); if(mode==="spread"&&np%2===0) np--;
    near([tOf(np)],2).forEach(fillLeaf);
    if(view$().includes(tOf(np))){ markCur(); syncNav(); return; }
    $book.turn("page", tOf(np));
  };
  turn = function(dir){                                                       // forward in the Quran = previous in turn.js (reversed book)
    const v=view$().filter(Boolean); if(!v.length) return;
    const target = dir>0 ? Math.min(...v)-1 : Math.max(...v)+1;
    if(target<2||target>NT-1) return;                                         // never open the blank end pages
    $book.turn("page",target); };
  render = async function(){
    document.body.dataset.mode = mode; document.body.classList.toggle("dark",dark); SV("mode",mode);
    applyBookMode(); markCur(); syncNav();
    if(mode==="single") renderTransFor(page);
  };
  let rt; addEventListener("resize",()=>{ clearTimeout(rt); rt=setTimeout(()=>{ const {w,H}=bookDims(); $book.turn("size",w,H); fitStage(); },120); });

  initBook(); markCur();
}
