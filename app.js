const state = {
  pages: [], stream: null, facingMode: 'environment', installPrompt: null,
  sourceCanvas: null, editorScale: 1, crop: [], dragging: null, lastPdfBlob: null, lastPdfName: '',
  currentProjectId: null
};
const $ = id => document.getElementById(id);
const els = {
  installBtn:$('installBtn'), themeBtn:$('themeBtn'), startCameraBtn:$('startCameraBtn'), cameraPanel:$('cameraPanel'), cameraVideo:$('cameraVideo'), captureCanvas:$('captureCanvas'), captureBtn:$('captureBtn'), switchCameraBtn:$('switchCameraBtn'), stopCameraBtn:$('stopCameraBtn'), fileInput:$('fileInput'), pagesGrid:$('pagesGrid'), pageCounter:$('pageCounter'), exportBtn:$('exportBtn'), shareBtn:$('shareBtn'), clearBtn:$('clearBtn'), toast:$('toast'), qualitySelect:$('qualitySelect'), fileNameInput:$('fileNameInput'), pageSizeSelect:$('pageSizeSelect'), defaultFilterSelect:$('defaultFilterSelect'), saveProjectBtn:$('saveProjectBtn'), clearHistoryBtn:$('clearHistoryBtn'), historyList:$('historyList'), editorDialog:$('editorDialog'), editorCanvas:$('editorCanvas'), cropStage:$('cropStage'), cropOverlay:$('cropOverlay'), cropSvg:$('cropSvg'), autoDetectBtn:$('autoDetectBtn'), resetCropBtn:$('resetCropBtn'), previewBtn:$('previewBtn'), addEditedPageBtn:$('addEditedPageBtn'), filterSelect:$('filterSelect'), previewCanvas:$('previewCanvas'), rotateLeftBtn:$('rotateLeftBtn'), rotateRightBtn:$('rotateRightBtn'), loupe:$('loupe')
};
const DB = 'scanLivreProjectsV3';
const MAX_HISTORY = 12;
function toast(msg){ els.toast.textContent=msg; els.toast.classList.add('show'); clearTimeout(toast.t); toast.t=setTimeout(()=>els.toast.classList.remove('show'),2800); }
function safeFileName(name){ return (name||'documento-scan').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9-_]+/g,'-').replace(/^-+|-+$/g,'') || 'documento-scan'; }
function clamp(v,min,max){ return Math.max(min,Math.min(max,v)); }

if ('serviceWorker' in navigator) window.addEventListener('load',()=>navigator.serviceWorker.register('./service-worker.js').catch(console.warn));
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); state.installPrompt=e; els.installBtn.classList.remove('hidden'); });
els.installBtn.addEventListener('click', async()=>{ if(!state.installPrompt) return; state.installPrompt.prompt(); await state.installPrompt.userChoice; state.installPrompt=null; els.installBtn.classList.add('hidden'); });
function initTheme(){ const saved=localStorage.getItem('scanLivreTheme'); if(saved==='dark') document.body.classList.add('dark'); }
initTheme();
els.themeBtn.onclick=()=>{ document.body.classList.toggle('dark'); localStorage.setItem('scanLivreTheme',document.body.classList.contains('dark')?'dark':'light'); };

async function startCamera(){
  if(!navigator.mediaDevices?.getUserMedia){ toast('Câmera indisponível neste navegador.'); return; }
  stopCamera(false);
  try{
    state.stream = await navigator.mediaDevices.getUserMedia({ audio:false, video:{ facingMode:{ideal:state.facingMode}, width:{ideal:1920}, height:{ideal:1080} } });
    els.cameraVideo.srcObject = state.stream; els.cameraPanel.classList.remove('hidden'); await els.cameraVideo.play(); toast('Câmera aberta.');
  }catch(e){ console.error(e); toast('Use HTTPS ou localhost para liberar a câmera.'); }
}
function stopCamera(show=true){ if(state.stream){ state.stream.getTracks().forEach(t=>t.stop()); state.stream=null; } els.cameraPanel.classList.add('hidden'); if(show) toast('Câmera fechada.'); }
async function switchCamera(){ state.facingMode = state.facingMode === 'environment' ? 'user' : 'environment'; await startCamera(); }
function capturePage(){ const v=els.cameraVideo; if(!v.videoWidth){ toast('A câmera ainda está carregando.'); return; } const c=els.captureCanvas; c.width=v.videoWidth; c.height=v.videoHeight; const ctx=c.getContext('2d'); ctx.drawImage(v,0,0,c.width,c.height); openEditorFromCanvas(c); }
async function importFiles(ev){ const files=Array.from(ev.target.files||[]).filter(f=>f.type.startsWith('image/')); if(!files.length) return; for(const file of files){ const img=await loadImageFromFile(file); const c=document.createElement('canvas'); const max=2600; const scale=Math.min(1,max/Math.max(img.width,img.height)); c.width=Math.round(img.width*scale); c.height=Math.round(img.height*scale); c.getContext('2d').drawImage(img,0,0,c.width,c.height); openEditorFromCanvas(c); if(files.length>1) break; } if(files.length>1) toast('Ajuste uma imagem por vez. Depois importe as próximas.'); ev.target.value=''; }
function loadImageFromFile(file){ return new Promise((resolve,reject)=>{ const url=URL.createObjectURL(file); const img=new Image(); img.onload=()=>{URL.revokeObjectURL(url); resolve(img);}; img.onerror=reject; img.src=url; }); }

function openEditorFromCanvas(canvas){
  state.sourceCanvas = document.createElement('canvas'); state.sourceCanvas.width=canvas.width; state.sourceCanvas.height=canvas.height; state.sourceCanvas.getContext('2d').drawImage(canvas,0,0);
  state.crop = autoDetectCrop(state.sourceCanvas); els.filterSelect.value=els.defaultFilterSelect.value || 'document'; els.editorDialog.showModal();
  requestAnimationFrame(()=>{ drawEditor(); updateOverlay(); renderPreview(); });
}
function drawEditor(){
  const src=state.sourceCanvas; if(!src) return; const maxW=Math.min(els.cropStage.clientWidth-24||900, 980), maxH=Math.min(window.innerHeight*.64, 720); const scale=Math.min(1,maxW/src.width,maxH/src.height); state.editorScale=scale; els.editorCanvas.width=Math.max(1,Math.round(src.width*scale)); els.editorCanvas.height=Math.max(1,Math.round(src.height*scale)); els.editorCanvas.style.width=els.editorCanvas.width+'px'; els.editorCanvas.style.height=els.editorCanvas.height+'px'; els.editorCanvas.getContext('2d').drawImage(src,0,0,els.editorCanvas.width,els.editorCanvas.height);
}
function setDefaultCrop(){ const w=state.sourceCanvas.width,h=state.sourceCanvas.height,mx=w*.025,my=h*.025; state.crop=[{x:mx,y:my},{x:w-mx,y:my},{x:w-mx,y:h-my},{x:mx,y:h-my}]; }
function autoDetectCrop(canvas){
  const w=canvas.width,h=canvas.height, sampleW=420, scale=sampleW/w, sw=sampleW, sh=Math.max(1,Math.round(h*scale));
  const tmp=document.createElement('canvas'); tmp.width=sw; tmp.height=sh; const t=tmp.getContext('2d',{willReadFrequently:true}); t.drawImage(canvas,0,0,sw,sh); const data=t.getImageData(0,0,sw,sh), img=data.data;
  const border=[]; const step=Math.max(1,Math.round(Math.min(sw,sh)/80));
  for(let x=0;x<sw;x+=step){ border.push(rgbAt(img,sw,x,0),rgbAt(img,sw,x,sh-1)); }
  for(let y=0;y<sh;y+=step){ border.push(rgbAt(img,sw,0,y),rgbAt(img,sw,sw-1,y)); }
  const bg=medianColor(border); const bgLum=lum(bg[0],bg[1],bg[2]);
  let minX=sw,minY=sh,maxX=0,maxY=0,count=0; const margin=Math.round(Math.min(sw,sh)*.025);
  for(let y=margin;y<sh-margin;y+=2){
    for(let x=margin;x<sw-margin;x+=2){
      const i=(y*sw+x)*4, r=img[i],g=img[i+1],b=img[i+2], l=lum(r,g,b);
      const colorDist=Math.abs(r-bg[0]) + Math.abs(g-bg[1]) + Math.abs(b-bg[2]);
      const edge = localEdge(img,sw,sh,x,y);
      const paperLike = l>135 && (bgLum<120 || Math.abs(l-bgLum)>28);
      if(colorDist>78 || edge>42 || paperLike){ minX=Math.min(minX,x); minY=Math.min(minY,y); maxX=Math.max(maxX,x); maxY=Math.max(maxY,y); count++; }
    }
  }
  if(count<350 || maxX-minX<sw*.28 || maxY-minY<sh*.28){ const mx=w*.05,my=h*.05; return [{x:mx,y:my},{x:w-mx,y:my},{x:w-mx,y:h-my},{x:mx,y:h-my}]; }
  const pad=14; minX=Math.max(0,minX-pad); minY=Math.max(0,minY-pad); maxX=Math.min(sw-1,maxX+pad); maxY=Math.min(sh-1,maxY+pad);
  return [{x:minX/scale,y:minY/scale},{x:maxX/scale,y:minY/scale},{x:maxX/scale,y:maxY/scale},{x:minX/scale,y:maxY/scale}];
}
function rgbAt(img,w,x,y){ const i=(y*w+x)*4; return [img[i],img[i+1],img[i+2]]; }
function medianColor(arr){ return [0,1,2].map(c=>arr.map(v=>v[c]).sort((a,b)=>a-b)[Math.floor(arr.length/2)]); }
function lum(r,g,b){ return .299*r+.587*g+.114*b; }
function localEdge(img,w,h,x,y){ const i=(y*w+x)*4, l=lum(img[i],img[i+1],img[i+2]); let m=0; for(const [dx,dy] of [[2,0],[-2,0],[0,2],[0,-2]]){ const xx=clamp(x+dx,0,w-1), yy=clamp(y+dy,0,h-1), j=(yy*w+xx)*4; m=Math.max(m,Math.abs(l-lum(img[j],img[j+1],img[j+2]))); } return m; }
function updateOverlay(){
  const rect=els.editorCanvas.getBoundingClientRect(), stage=els.cropStage.getBoundingClientRect(); const left=rect.left-stage.left, top=rect.top-stage.top;
  els.cropOverlay.style.left=left+'px'; els.cropOverlay.style.top=top+'px'; els.cropOverlay.style.width=rect.width+'px'; els.cropOverlay.style.height=rect.height+'px'; els.cropSvg.setAttribute('viewBox',`0 0 ${rect.width} ${rect.height}`);
  els.cropSvg.innerHTML=`<polygon points="${state.crop.map(p=>`${p.x*state.editorScale},${p.y*state.editorScale}`).join(' ')}"></polygon>`;
  document.querySelectorAll('.handle').forEach(btn=>{ const p=state.crop[Number(btn.dataset.point)]; btn.style.left=(p.x*state.editorScale)+'px'; btn.style.top=(p.y*state.editorScale)+'px'; });
}
function pointFromEvent(e){ const rect=els.cropOverlay.getBoundingClientRect(); const touch=e.touches?.[0] || e; return { x:(touch.clientX-rect.left)/state.editorScale, y:(touch.clientY-rect.top)/state.editorScale, clientX:touch.clientX, clientY:touch.clientY }; }
document.querySelectorAll('.handle').forEach(btn=>{ const start=e=>{ e.preventDefault(); state.dragging=Number(btn.dataset.point); showLoupe(pointFromEvent(e)); btn.setPointerCapture?.(e.pointerId); }; btn.addEventListener('pointerdown',start); btn.addEventListener('touchstart',start,{passive:false}); });
window.addEventListener('pointermove',e=>{ if(state.dragging===null) return; const p=pointFromEvent(e); moveCropPoint(p); showLoupe(p); });
window.addEventListener('touchmove',e=>{ if(state.dragging===null) return; e.preventDefault(); const p=pointFromEvent(e); moveCropPoint(p); showLoupe(p); },{passive:false});
window.addEventListener('pointerup',endDrag); window.addEventListener('touchend',endDrag);
function endDrag(){ if(state.dragging!==null) renderPreview(); state.dragging=null; els.loupe.classList.add('hidden'); }
function moveCropPoint(p){ const w=state.sourceCanvas.width,h=state.sourceCanvas.height; state.crop[state.dragging]={x:clamp(p.x,0,w),y:clamp(p.y,0,h)}; updateOverlay(); }
function showLoupe(p){
  const scale=state.editorScale, src=state.sourceCanvas; if(!src) return; els.loupe.classList.remove('hidden'); els.loupe.style.left=(p.x*scale)+'px'; els.loupe.style.top=(p.y*scale)+'px';
  els.loupe.style.backgroundImage=`url(${src.toDataURL('image/jpeg',0.65)})`; els.loupe.style.backgroundSize=`${src.width*scale*2.2}px ${src.height*scale*2.2}px`; els.loupe.style.backgroundPosition=`${52 - p.x*scale*2.2}px ${52 - p.y*scale*2.2}px`;
}
function rotateSource(deg){
  const src=state.sourceCanvas; const out=document.createElement('canvas'); const right=((deg%360)+360)%360===90; out.width=src.height; out.height=src.width; const ctx=out.getContext('2d'); if(right){ ctx.translate(out.width,0); ctx.rotate(Math.PI/2); } else { ctx.translate(0,out.height); ctx.rotate(-Math.PI/2); } ctx.drawImage(src,0,0); state.sourceCanvas=out; state.crop=autoDetectCrop(out); drawEditor(); updateOverlay(); renderPreview();
}

function cropAndFilter(){
  const src=state.sourceCanvas, pts=orderPoints(state.crop); const top=dist(pts[0],pts[1]), bottom=dist(pts[3],pts[2]), left=dist(pts[0],pts[3]), right=dist(pts[1],pts[2]); const outW=Math.max(360,Math.round(Math.max(top,bottom))), outH=Math.max(360,Math.round(Math.max(left,right))); const out=document.createElement('canvas'); const max=2400; const sc=Math.min(1,max/Math.max(outW,outH)); out.width=Math.round(outW*sc); out.height=Math.round(outH*sc); perspectiveWarp(src,out,pts); applyFilter(out,els.filterSelect.value); return out;
}
function orderPoints(pts){ return pts.map(p=>({x:p.x,y:p.y})); }
function dist(a,b){ return Math.hypot(a.x-b.x,a.y-b.y); }
function perspectiveWarp(src,out,pts){
  const ctx=src.getContext('2d',{willReadFrequently:true}), srcData=ctx.getImageData(0,0,src.width,src.height), od=out.getContext('2d',{willReadFrequently:true}), outImg=od.createImageData(out.width,out.height); const H=getHomography([{x:0,y:0},{x:out.width-1,y:0},{x:out.width-1,y:out.height-1},{x:0,y:out.height-1}], pts);
  for(let y=0;y<out.height;y++){ for(let x=0;x<out.width;x++){ const d=H[6]*x+H[7]*y+1; const sx=(H[0]*x+H[1]*y+H[2])/d, sy=(H[3]*x+H[4]*y+H[5])/d; sample(srcData,src.width,src.height,sx,sy,outImg.data,(y*out.width+x)*4); } }
  od.putImageData(outImg,0,0);
}
function sample(img,w,h,x,y,out,i){ if(x<0||y<0||x>=w-1||y>=h-1){ out[i]=out[i+1]=out[i+2]=255; out[i+3]=255; return; } const x0=Math.floor(x),y0=Math.floor(y),dx=x-x0,dy=y-y0; for(let c=0;c<3;c++){ const i00=(y0*w+x0)*4+c,i10=i00+4,i01=((y0+1)*w+x0)*4+c,i11=i01+4; out[i+c]=img.data[i00]*(1-dx)*(1-dy)+img.data[i10]*dx*(1-dy)+img.data[i01]*(1-dx)*dy+img.data[i11]*dx*dy; } out[i+3]=255; }
function getHomography(src,dst){ const A=[],b=[]; for(let i=0;i<4;i++){ const x=src[i].x,y=src[i].y,u=dst[i].x,v=dst[i].y; A.push([x,y,1,0,0,0,-u*x,-u*y]); b.push(u); A.push([0,0,0,x,y,1,-v*x,-v*y]); b.push(v); } const h=solve(A,b); return [h[0],h[1],h[2],h[3],h[4],h[5],h[6],h[7],1]; }
function solve(A,b){ const n=8; for(let i=0;i<n;i++){ let max=i; for(let r=i+1;r<n;r++) if(Math.abs(A[r][i])>Math.abs(A[max][i])) max=r; [A[i],A[max]]=[A[max],A[i]]; [b[i],b[max]]=[b[max],b[i]]; const pivot=A[i][i]||1e-12; for(let c=i;c<n;c++) A[i][c]/=pivot; b[i]/=pivot; for(let r=0;r<n;r++){ if(r===i) continue; const f=A[r][i]; for(let c=i;c<n;c++) A[r][c]-=f*A[i][c]; b[r]-=f*b[i]; } } return b; }
function applyFilter(canvas,type){
  if(type==='original') return; const ctx=canvas.getContext('2d',{willReadFrequently:true}); let img=ctx.getImageData(0,0,canvas.width,canvas.height), d=img.data;
  if(type==='sharp') sharpen(img,canvas.width,canvas.height);
  for(let i=0;i<d.length;i+=4){ const r=d[i],g=d[i+1],b=d[i+2]; let gray=lum(r,g,b); if(type==='bw'){ const v=gray>155?255:0; d[i]=d[i+1]=d[i+2]=v; } else if(type==='softbw'){ const v=gray>170?255:(gray<105?0:Math.round((gray-105)*255/65)); d[i]=d[i+1]=d[i+2]=v; } else if(type==='gray'){ gray=clamp((gray-128)*1.16+136,0,255); d[i]=d[i+1]=d[i+2]=gray; } else if(type==='shadow'){ const lift=Math.max(0,120-gray)*.32; d[i]=clamp((r+lift-128)*1.10+132,0,255); d[i+1]=clamp((g+lift-128)*1.10+132,0,255); d[i+2]=clamp((b+lift-128)*1.10+132,0,255); } else { d[i]=clamp((r-128)*1.14+136,0,255); d[i+1]=clamp((g-128)*1.14+136,0,255); d[i+2]=clamp((b-128)*1.14+136,0,255); } }
  ctx.putImageData(img,0,0);
}
function sharpen(img,w,h){ const src=new Uint8ClampedArray(img.data); const d=img.data; for(let y=1;y<h-1;y++){ for(let x=1;x<w-1;x++){ const i=(y*w+x)*4; for(let c=0;c<3;c++){ const v=src[i+c]*5-src[i-4+c]-src[i+4+c]-src[i-w*4+c]-src[i+w*4+c]; d[i+c]=clamp(v,0,255); } } } }
function renderPreview(){ try{ const out=cropAndFilter(); els.previewCanvas.width=out.width; els.previewCanvas.height=out.height; els.previewCanvas.getContext('2d').drawImage(out,0,0); }catch(e){ console.error(e); toast('Não foi possível gerar a prévia.'); } }
function addEditedPage(){ const c=cropAndFilter(); const quality=Number(els.qualitySelect.value||.88); const dataUrl=c.toDataURL('image/jpeg',quality); state.pages.push({id:crypto.randomUUID?.()||String(Date.now()+Math.random()),dataUrl,width:c.width,height:c.height,createdAt:Date.now()}); state.currentProjectId=null; els.editorDialog.close(); renderPages(); autosaveDraft(); toast('Página adicionada ao PDF.'); }
function rotatePage(i){ const p=state.pages[i], img=new Image(); img.onload=()=>{ const c=document.createElement('canvas'); c.width=p.height; c.height=p.width; const ctx=c.getContext('2d'); ctx.translate(c.width,0); ctx.rotate(Math.PI/2); ctx.drawImage(img,0,0); p.dataUrl=c.toDataURL('image/jpeg',Number(els.qualitySelect.value||.88)); p.width=c.width; p.height=c.height; renderPages(); autosaveDraft(); }; img.src=p.dataUrl; }

function renderPages(){
  els.pagesGrid.innerHTML=''; els.pagesGrid.classList.toggle('empty',state.pages.length===0); els.exportBtn.disabled=state.pages.length===0; els.shareBtn.disabled=state.pages.length===0; els.pageCounter.textContent = state.pages.length ? `${state.pages.length} página${state.pages.length>1?'s':''} adicionada${state.pages.length>1?'s':''}.` : 'Nenhuma página adicionada ainda.';
  if(!state.pages.length){ els.pagesGrid.innerHTML='<div class="empty-state"><img src="assets/logo.svg" alt=""><h3>Capture ou importe uma imagem</h3><p>Depois ajuste bordas, gire, aplique filtro e adicione ao PDF.</p></div>'; return; }
  state.pages.forEach((p,i)=>{ const card=document.createElement('article'); card.className='page-card'; card.draggable=true; card.dataset.index=i; card.innerHTML=`<img src="${p.dataUrl}" alt="Página ${i+1}"><div class="page-body"><strong>Página ${i+1}</strong><div class="page-actions"><button data-act="up" ${i===0?'disabled':''}>↑</button><button data-act="down" ${i===state.pages.length-1?'disabled':''}>↓</button><button data-act="rot">Girar</button><button data-act="del">Excluir</button></div></div>`; card.querySelector('[data-act="up"]').onclick=()=>{ swap(i,i-1); }; card.querySelector('[data-act="down"]').onclick=()=>{ swap(i,i+1); }; card.querySelector('[data-act="rot"]').onclick=()=>rotatePage(i); card.querySelector('[data-act="del"]').onclick=()=>{ state.pages.splice(i,1); state.currentProjectId=null; renderPages(); autosaveDraft(); }; card.addEventListener('dragstart',e=>e.dataTransfer.setData('text/plain',i)); card.addEventListener('dragover',e=>e.preventDefault()); card.addEventListener('drop',e=>{ e.preventDefault(); const from=Number(e.dataTransfer.getData('text/plain')), to=i; if(Number.isFinite(from)&&from!==to){ const [m]=state.pages.splice(from,1); state.pages.splice(to,0,m); state.currentProjectId=null; renderPages(); autosaveDraft(); } }); els.pagesGrid.appendChild(card); });
}
function swap(a,b){ [state.pages[a],state.pages[b]]=[state.pages[b],state.pages[a]]; state.currentProjectId=null; renderPages(); autosaveDraft(); }
function clearPages(){ if(!state.pages.length) return; if(confirm('Remover todas as páginas do documento atual?')){ state.pages=[]; state.currentProjectId=null; state.lastPdfBlob=null; renderPages(); autosaveDraft(); toast('Documento limpo.'); } }

function dataUrlToBytes(dataUrl){ const b64=dataUrl.split(',')[1], bin=atob(b64), bytes=new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) bytes[i]=bin.charCodeAt(i); return bytes; }
function makePdf(){
  const encoder = new TextEncoder(); const parts = []; const offsets = [0]; let pos = 0;
  function add(part){ parts.push(part); pos += typeof part === 'string' ? encoder.encode(part).length : part.length; }
  function startObj(id){ offsets[id] = pos; add(`${id} 0 obj\n`); } function endObj(){ add('\nendobj\n'); }
  const count = state.pages.length, catalogId = 1, pagesId = 2; const ids = state.pages.map((_, i) => ({ page: 3 + i*3, image: 4 + i*3, content: 5 + i*3 })); const maxObj = 2 + count*3; add('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  startObj(catalogId); add(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`); endObj();
  startObj(pagesId); add(`<< /Type /Pages /Kids [${ids.map(o => o.page + ' 0 R').join(' ')}] /Count ${count} >>`); endObj();
  state.pages.forEach((p, idx) => {
    const pageSize = els.pageSizeSelect.value; let pw = p.width, ph = p.height, x = 0, y = 0, w = p.width, h = p.height;
    if (pageSize === 'a4') { pw = 595; ph = 842; if(p.width>p.height){ pw=842; ph=595; } const sc = Math.min((pw-24) / p.width, (ph-24) / p.height); w = p.width * sc; h = p.height * sc; x = (pw - w) / 2; y = (ph - h) / 2; }
    const { page, image, content } = ids[idx]; const bytes = dataUrlToBytes(p.dataUrl);
    startObj(image); add(`<< /Type /XObject /Subtype /Image /Width ${p.width} /Height ${p.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${bytes.length} >>\nstream\n`); add(bytes); add('\nendstream'); endObj();
    const stream = `q\n${w.toFixed(2)} 0 0 ${h.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)} cm\n/Im${idx+1} Do\nQ\n`;
    startObj(content); add(`<< /Length ${encoder.encode(stream).length} >>\nstream\n${stream}endstream`); endObj();
    startObj(page); add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${pw.toFixed(2)} ${ph.toFixed(2)}] /Resources << /XObject << /Im${idx+1} ${image} 0 R >> >> /Contents ${content} 0 R >>`); endObj();
  });
  const xrefPos = pos; let xref = `xref\n0 ${maxObj + 1}\n0000000000 65535 f \n`; for (let i = 1; i <= maxObj; i++) xref += String(offsets[i]).padStart(10, '0') + ' 00000 n \n'; xref += `trailer\n<< /Size ${maxObj + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefPos}\n%%EOF`; add(xref); return new Blob(parts, { type: 'application/pdf' });
}
function exportPdf(download=true){ if(!state.pages.length) return null; try{ const blob=makePdf(); const name=safeFileName(els.fileNameInput.value)+'.pdf'; state.lastPdfBlob=blob; state.lastPdfName=name; if(download){ const url=URL.createObjectURL(blob); const a=document.createElement('a'); a.href=url; a.download=name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(url),1000); toast('PDF gerado.'); } return {blob,name}; }catch(e){ console.error(e); toast('Não foi possível gerar o PDF.'); return null; } }
async function sharePdf(){ const result=exportPdf(false); if(!result) return; const file=new File([result.blob],result.name,{type:'application/pdf'}); if(navigator.canShare?.({files:[file]})){ try{ await navigator.share({files:[file],title:'PDF escaneado'}); toast('PDF compartilhado.'); }catch(e){ if(e.name!=='AbortError') toast('Compartilhamento cancelado ou indisponível.'); } } else { exportPdf(true); toast('Compartilhamento direto indisponível. Baixei o PDF.'); } }

function getProjects(){ try{return JSON.parse(localStorage.getItem(DB)||'[]');}catch{return [];} }
function setProjects(list){ localStorage.setItem(DB,JSON.stringify(list.slice(0,MAX_HISTORY))); renderHistory(); }
function projectSnapshot(){ return { id:state.currentProjectId||String(Date.now()), name:els.fileNameInput.value||'documento-scan', updatedAt:Date.now(), pageSize:els.pageSizeSelect.value, quality:els.qualitySelect.value, defaultFilter:els.defaultFilterSelect.value, pages:state.pages }; }
function saveProject(show=true){ if(!state.pages.length){ toast('Adicione páginas antes de salvar.'); return; } const snap=projectSnapshot(); state.currentProjectId=snap.id; const list=getProjects().filter(p=>p.id!==snap.id); list.unshift(snap); setProjects(list); if(show) toast('Projeto salvo no histórico local.'); }
function autosaveDraft(){ if(state.pages.length) saveProject(false); }
function loadProject(id){ const p=getProjects().find(x=>x.id===id); if(!p) return; state.pages=p.pages||[]; state.currentProjectId=p.id; els.fileNameInput.value=p.name||'documento-scan'; els.pageSizeSelect.value=p.pageSize||'a4'; els.qualitySelect.value=p.quality||'0.88'; els.defaultFilterSelect.value=p.defaultFilter||'document'; renderPages(); toast('Projeto carregado.'); }
function deleteProject(id){ setProjects(getProjects().filter(p=>p.id!==id)); toast('Projeto removido.'); }
function renderHistory(){ const list=getProjects(); els.historyList.innerHTML=''; if(!list.length){ els.historyList.innerHTML='<p class="muted">Nenhum projeto salvo ainda.</p>'; return; } list.forEach(p=>{ const item=document.createElement('div'); item.className='history-item'; const date=new Date(p.updatedAt).toLocaleString('pt-BR'); item.innerHTML=`<div><strong>${p.name||'documento-scan'}</strong><br><small>${(p.pages||[]).length} página(s) • ${date}</small></div><div class="mini-actions"><button class="secondary" data-act="load">Abrir</button><button class="danger" data-act="del">Excluir</button></div>`; item.querySelector('[data-act="load"]').onclick=()=>loadProject(p.id); item.querySelector('[data-act="del"]').onclick=()=>deleteProject(p.id); els.historyList.appendChild(item); }); }
function clearHistory(){ if(confirm('Apagar todo o histórico local?')){ localStorage.removeItem(DB); renderHistory(); toast('Histórico apagado.'); } }

els.startCameraBtn.onclick=startCamera; els.stopCameraBtn.onclick=()=>stopCamera(true); els.switchCameraBtn.onclick=switchCamera; els.captureBtn.onclick=capturePage; els.fileInput.onchange=importFiles; els.clearBtn.onclick=clearPages; els.exportBtn.onclick=()=>exportPdf(true); els.shareBtn.onclick=sharePdf; els.saveProjectBtn.onclick=()=>saveProject(true); els.clearHistoryBtn.onclick=clearHistory;
els.autoDetectBtn.onclick=()=>{ state.crop=autoDetectCrop(state.sourceCanvas); updateOverlay(); renderPreview(); toast('Bordas detectadas. Ajuste se necessário.'); };
els.resetCropBtn.onclick=()=>{ setDefaultCrop(); updateOverlay(); renderPreview(); toast('Recorte total aplicado.'); };
els.rotateLeftBtn.onclick=()=>rotateSource(-90); els.rotateRightBtn.onclick=()=>rotateSource(90); els.previewBtn.onclick=renderPreview; els.addEditedPageBtn.onclick=addEditedPage; els.filterSelect.onchange=renderPreview;
window.addEventListener('resize',()=>{ if(els.editorDialog.open){ drawEditor(); updateOverlay(); }});
renderPages(); renderHistory();
