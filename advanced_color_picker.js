/**
 * ComfyUI-AdvancedColorPicker v17.0.0
 *
 * ╔══════════════════════════════════════════════════════════════╗
 * ║           ADVANCED COLOR PICKER — ComfyUI Custom Node       ║
 * ║                                                              ║
 * ║  Built by : SAYED ABDULL BIYA BANI                          ║
 * ║  Contact  : abdulbiyabani7934@gmail.com                     ║
 * ╚══════════════════════════════════════════════════════════════╝
 */

const { app } = window.comfyAPI.app;

// ─── COLOR MATH ────────────────────────────────────────────────────────────

function hexToRgb(hex) {
  let h = String(hex).replace(/^\s*#?\s*/, "").trim();
  if (h.length === 3) h = h[0]+h[0]+h[1]+h[1]+h[2]+h[2];
  if (!/^[0-9a-fA-F]{6}$/.test(h)) return { r:255, g:0, b:0 };
  return { r:parseInt(h.slice(0,2),16), g:parseInt(h.slice(2,4),16), b:parseInt(h.slice(4,6),16) };
}
function rgbToHex(r,g,b) {
  const f = v => Math.max(0,Math.min(255,Math.round(v))).toString(16).padStart(2,"0");
  return ("#"+f(r)+f(g)+f(b)).toUpperCase();
}
function rgbToHsv(r,g,b) {
  r/=255; g/=255; b/=255;
  const mx=Math.max(r,g,b), mn=Math.min(r,g,b), d=mx-mn;
  let h=0;
  if (d>1e-10) {
    if      (mx===r) h=((g-b)/d+(g<b?6:0))/6;
    else if (mx===g) h=((b-r)/d+2)/6;
    else             h=((r-g)/d+4)/6;
  }
  return { h:Math.round(h*360), s:Math.round(mx<1e-10?0:(d/mx)*100), v:Math.round(mx*100) };
}
function hsvToRgb(h,s,v) {
  h=((h%360)+360)%360; s/=100; v/=100;
  const i=Math.floor(h/60), f=h/60-i;
  const p=v*(1-s), q=v*(1-s*f), t=v*(1-s*(1-f));
  const lut=[[v,t,p],[q,v,p],[p,v,t],[p,q,v],[t,p,v],[v,p,q]];
  const [r2,g2,b2]=lut[i%6];
  return { r:Math.round(r2*255), g:Math.round(g2*255), b:Math.round(b2*255) };
}
function clamp(v,lo,hi){ return v<lo?lo:v>hi?hi:v; }
function hueStr(h){ const {r,g,b}=hsvToRgb(h,100,100); return `rgb(${r},${g},${b})`; }

// ─── RECENT COLORS ─────────────────────────────────────────────────────────

const LS_KEY = "acp_recent_v13";
const MAX_SW = 20;
function loadRecent() { try { return (JSON.parse(localStorage.getItem(LS_KEY))||[]).slice(0,MAX_SW); } catch(_){ return []; } }
function saveRecent(a) { try { localStorage.setItem(LS_KEY, JSON.stringify(a.slice(0,MAX_SW))); } catch(_){} }
function pushRecent(hex,arr) { const u=hex.toUpperCase(); return [u,...arr.filter(c=>c.toUpperCase()!==u)].slice(0,MAX_SW); }

// ─── TOAST ─────────────────────────────────────────────────────────────────

function showToast(msg, ms=2500) {
  document.querySelectorAll(".acp-toast").forEach(el=>el.remove());
  const el=document.createElement("div");
  el.className="acp-toast"; el.textContent=msg;
  document.body.appendChild(el);
  requestAnimationFrame(()=>el.classList.add("acp-toast-show"));
  setTimeout(()=>{ el.classList.remove("acp-toast-show"); setTimeout(()=>el.remove(),300); },ms);
}

// ─── WIDGET HIDER ──────────────────────────────────────────────────────────

function hideWidget(node, widget) {
  if (!widget) return;
  widget.type="hidden"; widget.hidden=true; widget.computeSize=()=>[0,-4];
  if (widget.linkedWidgets) widget.linkedWidgets.forEach(w=>hideWidget(node,w));
}
function hideColorWidgets(node) {
  if (!node.widgets) return;
  const names=["hex_color","r","g","b","h","s","v","alpha"];
  for (const w of node.widgets) if (names.includes(w.name)) hideWidget(node,w);
}

// ─── DRAG ENGINE ───────────────────────────────────────────────────────────

function makeDraggable(el, onDrag, onEnd) {
  function getPos(e) {
    const t=e.touches?.[0]??e, rect=el.getBoundingClientRect();
    return { x:clamp(t.clientX-rect.left,0,rect.width), y:clamp(t.clientY-rect.top,0,rect.height), w:rect.width, h:rect.height };
  }
  let active=false;
  function start(e){ e.preventDefault(); e.stopPropagation(); active=true; onDrag(getPos(e));
    window.addEventListener("mousemove",move,{passive:false}); window.addEventListener("mouseup",end);
    window.addEventListener("touchmove",move,{passive:false}); window.addEventListener("touchend",end); }
  function move(e){ if(!active)return; e.preventDefault(); onDrag(getPos(e)); }
  function end(){ if(!active)return; active=false; onEnd?.();
    window.removeEventListener("mousemove",move); window.removeEventListener("mouseup",end);
    window.removeEventListener("touchmove",move); window.removeEventListener("touchend",end); }
  el.addEventListener("mousedown",start,{passive:false});
  el.addEventListener("touchstart",start,{passive:false});
  return ()=>{ el.removeEventListener("mousedown",start); el.removeEventListener("touchstart",start); };
}

// ─── ENHANCED EYEDROPPER WITH MAGNIFIER ────────────────────────────────────

function launchMagnifierEyedropper(onPick) {
  const overlay = document.createElement("div");
  overlay.className = "acp-mag-overlay";
  overlay.title = "Click to pick color — Esc to cancel";

  const loupe = document.createElement("div");
  loupe.className = "acp-mag-loupe";

  const loupeCanvas = document.createElement("canvas");
  loupeCanvas.width = 120; loupeCanvas.height = 120;
  loupe.appendChild(loupeCanvas);

  const info = document.createElement("div");
  info.className = "acp-mag-info";
  loupe.appendChild(info);

  overlay.appendChild(loupe);
  document.body.appendChild(overlay);

  const LOUPE_R = 60, OFFSET_X = 20, OFFSET_Y = 20;

  function samplePixelAt(x, y) {
    const el = document.elementFromPoint(x, y);
    if (el && el.tagName === "CANVAS") {
      try {
        const rect = el.getBoundingClientRect();
        const cx = Math.round((x - rect.left) * (el.width / rect.width));
        const cy = Math.round((y - rect.top)  * (el.height / rect.height));
        const ctx = el.getContext("2d");
        if (ctx) { const d = ctx.getImageData(cx, cy, 1, 1).data; return { r:d[0], g:d[1], b:d[2] }; }
      } catch(_) {}
    }
    return null;
  }

  function drawLoupe(mx, my) {
    const ctx = loupeCanvas.getContext("2d");
    const W = loupeCanvas.width, H = loupeCanvas.height;
    ctx.clearRect(0, 0, W, H);
    const px = samplePixelAt(mx, my);
    const hexVal = px ? rgbToHex(px.r, px.g, px.b) : "---";
    const rgbVal = px ? `${px.r}, ${px.g}, ${px.b}` : "?, ?, ?";
    if (px) {
      ctx.fillStyle = `rgb(${px.r},${px.g},${px.b})`;
      ctx.beginPath(); ctx.arc(W/2, H/2-10, LOUPE_R-4, 0, Math.PI*2); ctx.fill();
    }
    ctx.strokeStyle = "rgba(255,255,255,0.9)"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(W/2, H/2-22); ctx.lineTo(W/2, H/2+2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(W/2-12, H/2-10); ctx.lineTo(W/2+12, H/2-10); ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,0.7)"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(W/2, H/2-10, LOUPE_R-4, 0, Math.PI*2); ctx.stroke();
    info.innerHTML = `<span style="font-weight:700;letter-spacing:1px">${hexVal}</span><br><span style="opacity:0.8">rgb(${rgbVal})</span>`;
  }

  function moveLoupe(e) {
    const mx = e.clientX, my = e.clientY;
    let lx = mx + OFFSET_X, ly = my + OFFSET_Y;
    if (lx + 130 > window.innerWidth)  lx = mx - 130 - OFFSET_X;
    if (ly + 110 > window.innerHeight) ly = my - 110 - OFFSET_Y;
    loupe.style.left = lx + "px"; loupe.style.top = ly + "px";
    drawLoupe(mx, my);
  }

  function cleanup() {
    overlay.removeEventListener("mousemove", moveLoupe);
    overlay.removeEventListener("click", pick);
    document.removeEventListener("keydown", onKey);
    overlay.remove();
  }

  async function pick(e) {
    e.stopPropagation(); cleanup();
    if (window.EyeDropper) {
      try { const res = await new EyeDropper().open(); if (res?.sRGBHex) onPick(res.sRGBHex); } catch(_) {}
    } else { showToast("EyeDropper needs Chrome/Edge 95+"); }
  }

  function onKey(e) { if (e.key === "Escape") cleanup(); }

  overlay.addEventListener("mousemove", moveLoupe);
  overlay.addEventListener("click", pick);
  document.addEventListener("keydown", onKey);
}

// ─── UPDATE OUTPUT PIN NAMES ────────────────────────────────────────────────
// Pin name format:  "value  LABEL"  — value on left, label on right next to dot.
// This is rendered natively by ComfyUI — no canvas drawing needed, zero overlap.

function updatePinNames(node, hex, r, g, b, h, s, v) {
  if (!node.outputs) return;
  const names = [
    `${hex}  HEX`,
    `${r}  R`,
    `${g}  G`,
    `${b}  B`,
    `${h}°  H`,
    `${s}%  S`,
    `${v}%  V`,
    "IMAGE",
    "MASK",
  ];
  names.forEach((name, i) => {
    if (node.outputs[i]) node.outputs[i].name = name;
  });
}

// ─── BUILD PICKER DOM ──────────────────────────────────────────────────────

function buildPickerDOM(onChange) {

  let H=0, S=100, V=100, A=1.0, prevHex="#FF0000";
  let recentColors=loadRecent();

  const getRgb=()=>hsvToRgb(H,S,V);
  const getHex=()=>{ const {r,g,b}=getRgb(); return rgbToHex(r,g,b); };
  function setFromHex(hex){ const {r,g,b}=hexToRgb(hex); const hsv=rgbToHsv(r,g,b); H=hsv.h;S=hsv.s;V=hsv.v; }
  function setFromRgb(r,g,b){ const hsv=rgbToHsv(clamp(Math.round(r),0,255),clamp(Math.round(g),0,255),clamp(Math.round(b),0,255)); H=hsv.h;S=hsv.s;V=hsv.v; }
  function commit(){ recentColors=pushRecent(getHex(),recentColors); saveRecent(recentColors); prevHex=getHex(); }
  function fire(){ const {r,g,b}=getRgb(); onChange({hex:getHex(),r,g,b,h:H,s:S,v:V,alpha:A}); }

  function mk(tag,cls,parent){
    const e=document.createElement(tag);
    if(cls) e.className=cls;
    if(parent) parent.appendChild(e);
    return e;
  }

  const root = mk("div","acp-root");

  const svWrap   = mk("div","acp-sv-wrap",root);
  const svCanvas = mk("canvas","acp-sv-canvas",svWrap);
  const svHandle = mk("div","acp-sv-handle",svWrap);

  const hueRow    = mk("div","acp-slider-row",root);
  mk("span","acp-slider-lbl",hueRow).textContent = "Hue";
  const hueTrack  = mk("div","acp-track",hueRow);
  const hueCanvas = mk("canvas","acp-track-canvas",hueTrack);
  const hueHandle = mk("div","acp-track-handle",hueTrack);

  const alphaRow    = mk("div","acp-slider-row",root);
  mk("span","acp-slider-lbl",alphaRow).textContent = "Alpha";
  const alphaTrack  = mk("div","acp-track",alphaRow);
  const alphaCanvas = mk("canvas","acp-track-canvas",alphaTrack);
  const alphaHandle = mk("div","acp-track-handle",alphaTrack);

  const previewRow = mk("div","acp-preview-row",root);
  const prevBox    = mk("div","acp-prev-box",previewRow);
  prevBox.title    = "Click to revert";
  mk("span","acp-preview-lbl",prevBox).textContent = "PREV";
  const newBox     = mk("div","acp-new-box",previewRow);
  mk("span","acp-preview-lbl",newBox).textContent  = "NEW";

  const fieldsDiv = mk("div","acp-fields",root);
  function makeField(lbl){
    const row = mk("div","acp-field-row",fieldsDiv);
    mk("span","acp-field-lbl",row).textContent = lbl;
    const inp = mk("input","acp-field-inp",row);
    inp.type="text"; inp.spellcheck=false; inp.autocomplete="off";
    return inp;
  }
  const hexInp   = makeField("HEX");
  const rgbInp   = makeField("RGB");
  const hsvInp   = makeField("HSV");
  const alphaInp = makeField("A");

  const swRow   = mk("div","acp-sw-row",root);
  const swInner = mk("div","acp-sw-inner",swRow);
  mk("span","acp-sw-lbl",swInner).textContent = "Recent";
  const swGrid  = mk("div","acp-sw-grid",swInner);

  const eyeBtn  = mk("button","acp-eye-btn",swInner);
  eyeBtn.title  = "Eyedropper — pick color from screen";
  eyeBtn.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
    <path d="M20.71 5.63l-2.34-2.34a1 1 0 0 0-1.41 0l-3.12 3.12-1.41-1.42-1.42 1.42 1.41 1.41-6.6 6.6A2 2 0 0 0 5 16v3h3a2 2 0 0 0 1.42-.59l6.6-6.6 1.41 1.42 1.42-1.42-1.42-1.41 3.12-3.12a1 1 0 0 0 0-1.65zM8 17H7v-1l6.6-6.58 1 1zm8.61-9.19l-1-1 1.37-1.37 1 1z"/>
    <path d="M4 20 Q3 22 2 22 Q2 21 4 20z"/>
  </svg>`;

  function drawSV() {
    const w = svWrap.offsetWidth||280, h = svWrap.offsetHeight||280;
    if (svCanvas.width!==w) svCanvas.width=w;
    if (svCanvas.height!==h) svCanvas.height=h;
    const ctx = svCanvas.getContext("2d");
    const gH = ctx.createLinearGradient(0,0,w,0);
    gH.addColorStop(0,"#fff"); gH.addColorStop(1,hueStr(H));
    ctx.fillStyle=gH; ctx.fillRect(0,0,w,h);
    const gV = ctx.createLinearGradient(0,0,0,h);
    gV.addColorStop(0,"rgba(0,0,0,0)"); gV.addColorStop(1,"rgba(0,0,0,1)");
    ctx.fillStyle=gV; ctx.fillRect(0,0,w,h);
    svHandle.style.left=`${clamp(S/100,0,1)*100}%`;
    svHandle.style.top=`${clamp(1-V/100,0,1)*100}%`;
  }
  function drawHue() {
    const w=hueTrack.offsetWidth||260, h=hueTrack.offsetHeight||22;
    if (hueCanvas.width!==w) hueCanvas.width=w;
    if (hueCanvas.height!==h) hueCanvas.height=h;
    const ctx=hueCanvas.getContext("2d");
    const g=ctx.createLinearGradient(0,0,w,0);
    [0,60,120,180,240,300,360].forEach(d=>g.addColorStop(d/360,hueStr(d)));
    ctx.fillStyle=g; ctx.fillRect(0,0,w,h);
    hueHandle.style.left=`${clamp(H/360,0,1)*100}%`;
  }
  function drawAlpha() {
    const w=alphaTrack.offsetWidth||260, h=alphaTrack.offsetHeight||22;
    if (alphaCanvas.width!==w) alphaCanvas.width=w;
    if (alphaCanvas.height!==h) alphaCanvas.height=h;
    const ctx=alphaCanvas.getContext("2d");
    const sz=7;
    for(let row=0;row*sz<h;row++)
      for(let col=0;col*sz<w;col++){
        ctx.fillStyle=(row+col)%2===0?"#999":"#ccc";
        ctx.fillRect(col*sz,row*sz,sz,sz);
      }
    const {r,g,b}=getRgb();
    const grad=ctx.createLinearGradient(0,0,w,0);
    grad.addColorStop(0,`rgba(${r},${g},${b},0)`);
    grad.addColorStop(1,`rgba(${r},${g},${b},1)`);
    ctx.fillStyle=grad; ctx.fillRect(0,0,w,h);
    alphaHandle.style.left=`${clamp(A,0,1)*100}%`;
  }
  function drawPreviews() {
    const {r,g,b}=getRgb();
    prevBox.style.background=prevHex;
    newBox.style.background=`rgba(${r},${g},${b},${A})`;
  }
  function drawFields() {
    const {r,g,b}=getRgb();
    hexInp.value=getHex(); rgbInp.value=`${r}, ${g}, ${b}`;
    hsvInp.value=`${H}°  ${S}%  ${V}%`; alphaInp.value=`${Math.round(A*100)}%`;
  }
  function drawSwatches() {
    swGrid.innerHTML="";
    recentColors.forEach(c=>{
      const sw=mk("div","acp-swatch",swGrid);
      sw.style.background=c; sw.title=c;
      sw.addEventListener("click",e=>{ e.stopPropagation(); setFromHex(c); commit(); renderAll(); fire(); });
    });
  }
  function renderAll() {
    drawSV(); drawHue(); drawAlpha(); drawPreviews(); drawFields(); drawSwatches();
  }

  const cleanSV=makeDraggable(svWrap,({x,y,w,h})=>{
    S=Math.round(clamp(x/w,0,1)*100); V=Math.round(clamp(1-y/h,0,1)*100);
    renderAll(); fire();
  },()=>{ commit(); renderAll(); fire(); });
  const cleanHue=makeDraggable(hueTrack,({x,w})=>{
    H=Math.round(clamp(x/w,0,1)*360); renderAll(); fire();
  },()=>{ commit(); renderAll(); fire(); });
  const cleanAlpha=makeDraggable(alphaTrack,({x,w})=>{
    A=Math.round(clamp(x/w,0,1)*100)/100; renderAll(); fire();
  },()=>{ commit(); renderAll(); fire(); });

  function bindField(inp, parser) {
    inp.addEventListener("mousedown",e=>e.stopPropagation());
    inp.addEventListener("click",e=>e.stopPropagation());
    inp.addEventListener("keydown",e=>{
      e.stopPropagation();
      if(e.key==="Enter"){ e.preventDefault(); inp.blur(); }
      if(e.key==="Escape"){ e.preventDefault(); renderAll(); inp.blur(); }
    });
    inp.addEventListener("change",()=>{ parser(inp.value.trim()); commit(); renderAll(); fire(); });
    inp.addEventListener("focus",()=>inp.select());
  }
  bindField(hexInp,   val=>{ if(/^#?[0-9a-fA-F]{3,6}$/.test(val)) setFromHex(val); });
  bindField(rgbInp,   val=>{ const p=val.split(/[\s,]+/).map(Number); if(p.length===3&&p.every(n=>!isNaN(n))) setFromRgb(p[0],p[1],p[2]); });
  bindField(hsvInp,   val=>{ const p=val.replace(/[°%]/g,"").split(/[\s,]+/).map(Number); if(p.length===3&&p.every(n=>!isNaN(n))){ H=clamp(Math.round(p[0]),0,360);S=clamp(Math.round(p[1]),0,100);V=clamp(Math.round(p[2]),0,100); } });
  bindField(alphaInp, val=>{ const n=parseFloat(val.replace("%","")); if(!isNaN(n)) A=clamp(n/100,0,1); });

  prevBox.addEventListener("click",e=>{ e.stopPropagation(); setFromHex(prevHex); renderAll(); fire(); });

  // 💧 Eyedropper — native EyeDropper API
  eyeBtn.addEventListener("click", async e => {
    e.stopPropagation();
    if (!window.EyeDropper) { showToast("EyeDropper needs Chrome/Edge 95+"); return; }
    try {
      const res = await new EyeDropper().open();
      if (res?.sRGBHex) { setFromHex(res.sRGBHex); commit(); renderAll(); fire(); }
    } catch(_) {}
  });

  let roTimer=null;
  const ro=new ResizeObserver(()=>{ clearTimeout(roTimer); roTimer=setTimeout(()=>renderAll(),16); });
  ro.observe(root);

  function setColor(hex,alpha){
    if(hex&&/^#?[0-9a-fA-F]{6}$/.test(String(hex).trim())) setFromHex(String(hex).trim());
    if(alpha!==undefined&&!isNaN(parseFloat(alpha))) A=clamp(parseFloat(alpha),0,1);
    prevHex=getHex(); renderAll();
  }
  function getState(){ return {h:H,s:S,v:V,alpha:A,prevHex,recentColors}; }
  function setState(o){
    if(!o)return;
    H=o.h??0; S=o.s??100; V=o.v??100; A=o.alpha??1;
    prevHex=o.prevHex??getHex();
    if(Array.isArray(o.recentColors)) recentColors=o.recentColors;
    renderAll();
  }
  function destroy(){ cleanSV(); cleanHue(); cleanAlpha(); clearTimeout(roTimer); ro.disconnect(); }

  requestAnimationFrame(()=>requestAnimationFrame(()=>renderAll()));
  return { root, setColor, getState, setState, destroy };
}

// ─── COMFYUI EXTENSION ─────────────────────────────────────────────────────

app.registerExtension({
  name: "ComfyUI.AdvancedColorPicker",

  async setup() {
    const link=document.createElement("link");
    link.rel="stylesheet";
    link.href="/extensions/ComfyUI-AdvancedColorPicker/css/advanced_color_picker.css";
    document.head.appendChild(link);
  },

  async beforeRegisterNodeDef(nodeType, nodeData) {
    if (nodeData.name !== "AdvancedColorPicker") return;

    const _onNodeCreated=nodeType.prototype.onNodeCreated;
    nodeType.prototype.onNodeCreated=function(){
      _onNodeCreated?.call(this);
      const node=this;
      hideColorWidgets(node);

      const getW=name=>node.widgets?.find(w=>w.name===name);
      const setW=(name,val)=>{ const w=getW(name); if(w) w.value=val; };

      const picker=buildPickerDOM(({hex,r,g,b,h,s,v,alpha})=>{
        setW("hex_color",hex); setW("r",r); setW("g",g); setW("b",b);
        setW("h",h); setW("s",s); setW("v",v);
        setW("alpha",parseFloat(alpha.toFixed(3)));
        // Update pin names — ComfyUI renders these natively, perfectly aligned
        node._acpColor = {hex,r,g,b,h,s,v,alpha};
        updatePinNames(node, hex, r, g, b, h, s, v);
        node.setDirtyCanvas(true, true);
      });

      const clipWrap = document.createElement("div");
      clipWrap.style.cssText = "width:100%;max-width:100%;overflow:visible;box-sizing:border-box;";
      clipWrap.appendChild(picker.root);

      // Node wide enough so "0° 100% 100%  HSV" fits without truncation
      const WIDGET_H = 580;
      const NODE_W   = 560;
      const NODE_H   = WIDGET_H + 90;

      node.addDOMWidget("acp_color_picker","ACP_PICKER",clipWrap,{
        serialize:false, hideOnZoom:false,
        getMinHeight:()=>WIDGET_H,
        getMaxHeight:()=>WIDGET_H,
        getHeight:()=>WIDGET_H,
      });

      node.computeSize = ()=>[NODE_W, NODE_H];
      node.size = [NODE_W, NODE_H];

      node._acpPicker = picker;
      node._acpColor = { hex:"#FF0000", r:255, g:0, b:0, h:0, s:100, v:100, alpha:1 };

      picker.setColor(getW("hex_color")?.value??"#FF0000", getW("alpha")?.value??1.0);

      // ── Draw values beside output pins using onDrawForeground ──────────
      // onDrawForeground: ctx is in NODE-LOCAL space (origin = node top-left).
      // node.getConnectionPos(false, i) returns GRAPH-SPACE [x, y].
      // So localY = graphY - node.pos[1].
      // We draw value text right-aligned, ending 20px before the right edge
      // (the pin dot sits at node.size[0], label text ends ~18px from edge).
      // We place our value text ending at (node.size[0] - labelWidth - 24).

      const _onDrawFg = node.onDrawForeground?.bind(node);
      node.onDrawForeground = function(ctx) {
        _onDrawFg?.(ctx);
        const c = node._acpColor;
        if (!c || !node.outputs?.length) return;

        const entries = [
          { i:0, text: c.hex,                      swatch: c.hex },
          { i:1, text: String(c.r) },
          { i:2, text: String(c.g) },
          { i:3, text: String(c.b) },
          { i:4, text: `${c.h}°` },
          { i:5, text: `${c.s}%` },
          { i:6, text: `${c.v}%` },
        ];

        ctx.save();
        ctx.font = "bold 10px monospace";
        ctx.textBaseline = "middle";

        // ── Measure all labels to find the widest output label ──────────
        const outLabels = ["HEX","R","G","B","H","S","V"];
        let maxLabelW = 0;
        outLabels.forEach(l => {
          const w = ctx.measureText(l).width;
          if (w > maxLabelW) maxLabelW = w;
        });

        // ── Find the widest value string to size all boxes equally ───────
        let maxValW = 0;
        entries.forEach(e => {
          const w = ctx.measureText(e.text).width;
          if (w > maxValW) maxValW = w;
        });

        const PAD_X   = 8;   // horizontal padding inside box
        const PAD_Y   = 3;   // vertical padding inside box
        const SW      = 10;  // swatch size
        const SW_GAP  = 5;   // gap between swatch and text
        const BOX_GAP = 16;  // gap between box right edge and label left edge
        const BOX_H   = 18;  // fixed box height

        // box width = swatch (only on HEX row, but we reserve space for all so they align)
        const BOX_W = PAD_X + SW + SW_GAP + maxValW + PAD_X;

        // All boxes share the same right edge = pinX - 14 - maxLabelW - BOX_GAP
        const pinX     = node.size[0];
        const boxRight = pinX - 14 - maxLabelW - BOX_GAP;
        const boxLeft  = boxRight - BOX_W;

        for (const item of entries) {
          const pos = node.getConnectionPos(false, item.i);
          if (!pos) continue;
          const cy = pos[1] - node.pos[1]; // center Y of this slot
          const boxTop = cy - BOX_H / 2;

          // ── Draw box background ─────────────────────────────────────
          ctx.fillStyle = "rgba(30,30,30,0.85)";
          ctx.strokeStyle = "rgba(100,100,100,0.6)";
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          if (ctx.roundRect) ctx.roundRect(boxLeft, boxTop, BOX_W, BOX_H, 3);
          else ctx.rect(boxLeft, boxTop, BOX_W, BOX_H);
          ctx.fill();
          ctx.stroke();

          // ── Draw color swatch (HEX row only) ────────────────────────
          let textX = boxLeft + PAD_X;
          if (item.swatch) {
            ctx.fillStyle = item.swatch;
            ctx.beginPath();
            if (ctx.roundRect) ctx.roundRect(textX, cy - SW/2, SW, SW, 2);
            else ctx.rect(textX, cy - SW/2, SW, SW);
            ctx.fill();
            ctx.strokeStyle = "rgba(255,255,255,0.2)";
            ctx.lineWidth = 0.5;
            ctx.stroke();
            textX += SW + SW_GAP;
          } else {
            // no swatch — offset text by same amount so values align vertically
            textX += SW + SW_GAP;
          }

          // ── Draw value text ─────────────────────────────────────────
          ctx.fillStyle = "rgba(220,220,220,0.95)";
          ctx.textAlign = "left";
          ctx.fillText(item.text, textX, cy);
        }

        ctx.restore();
      };

      const _onRemoved=node.onRemoved?.bind(node);
      node.onRemoved=function(){ _onRemoved?.(); picker.destroy(); node._acpPicker=null; };
    };

    const _serialize=nodeType.prototype.serialize;
    nodeType.prototype.serialize=function(){
      const data=_serialize?_serialize.call(this):{};
      if(this._acpPicker) data.acp_state=this._acpPicker.getState();
      return data;
    };

    const _configure=nodeType.prototype.configure;
    nodeType.prototype.configure=function(data){
      _configure?.call(this,data);
      setTimeout(()=>{
        if(this._acpPicker&&data?.acp_state) this._acpPicker.setState(data.acp_state);
      },0);
    };
  },
});
