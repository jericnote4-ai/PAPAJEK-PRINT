import JSZip from 'jszip';

const OFFLINE_APP_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Simple Rush ID Print</title>
  <style>
    :root {
      --bg: #f8fafc;
      --panel: #ffffff;
      --border: #e2e8f0;
      --text: #0f172a;
      --muted: #64748b;
      --accent: #2563eb;
      --accent-hover: #1d4ed8;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: "Segoe UI", system-ui, -apple-system, sans-serif;
      background: var(--bg);
      color: var(--text);
      height: 100vh;
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }
    header {
      height: 56px;
      background: var(--panel);
      border-bottom: 1px solid var(--border);
      padding: 0 20px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-shrink: 0;
    }
    .brand { font-size: 16px; font-weight: 700; letter-spacing: -0.01em; }
    .actions { display: flex; gap: 10px; align-items: center; }
    button, .btn {
      font-family: inherit;
      font-size: 13px;
      font-weight: 600;
      border-radius: 8px;
      padding: 8px 14px;
      cursor: pointer;
      border: 1px solid var(--border);
      background: var(--panel);
      color: var(--text);
      display: inline-flex;
      align-items: center;
      gap: 6px;
      white-space: nowrap;
    }
    button:hover { background: #f1f5f9; }
    .btn-primary {
      background: var(--accent);
      color: #fff;
      border-color: var(--accent);
    }
    .btn-primary:hover { background: var(--accent-hover); }
    main {
      flex: 1;
      display: grid;
      grid-template-columns: 340px 1fr 300px;
      min-height: 0;
    }
    aside {
      background: var(--panel);
      border-right: 1px solid var(--border);
      overflow-y: auto;
      padding: 16px;
    }
    aside.right { border-right: none; border-left: 1px solid var(--border); }
    .section { margin-bottom: 18px; padding-bottom: 16px; border-bottom: 1px solid var(--border); }
    .section:last-child { border-bottom: none; margin-bottom: 0; }
    .section-title { font-size: 12px; font-weight: 700; color: var(--muted); margin: 0 0 10px 0; text-transform: uppercase; letter-spacing: 0.04em; }
    .row { display: flex; gap: 8px; align-items: center; margin-bottom: 8px; }
    .col { flex: 1; }
    label { display: flex; justify-content: space-between; font-size: 12px; font-weight: 600; color: #334155; margin-bottom: 4px; }
    input[type="range"] { width: 100%; accent-color: var(--accent); }
    select, input[type="text"], input[type="number"] {
      width: 100%; padding: 7px 10px; border: 1px solid var(--border); border-radius: 6px; font-size: 13px; background: #fff;
    }
    .crop-wrap {
      width: 220px; margin: 10px auto; position: relative; border: 1px solid #cbd5e1; border-radius: 8px; overflow: hidden; background: #f1f5f9;
    }
    #cropCanvas { width: 100%; height: auto; display: block; cursor: grab; }
    #cropCanvas:active { cursor: grabbing; }
    .guide-svg { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
    .stage {
      display: flex; flex-direction: column; align-items: center; justify-content: center; overflow: auto; padding: 24px; background: #e2e8f0;
    }
    .sheet-frame {
      background: #fff; box-shadow: 0 14px 36px rgba(15,23,42,0.18); line-height: 0;
    }
    #sheetCanvas { display: block; max-width: 100%; max-height: calc(100vh - 140px); width: auto; height: auto; }
    .pkg-btn {
      width: 100%; text-align: left; display: block; padding: 9px 10px; margin-bottom: 6px; border-radius: 8px; border: 1px solid var(--border); background: #fff;
    }
    .pkg-btn.active { border-color: var(--accent); background: #eff6ff; }
    .pkg-name { font-size: 13px; font-weight: 600; color: var(--text); }
    .pkg-sub { font-size: 11px; color: var(--muted); margin-top: 2px; }
    .swatches { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 6px; }
    .swatch {
      width: 26px; height: 26px; border-radius: 6px; border: 2px solid #cbd5e1; cursor: pointer; padding: 0;
    }
    .swatch.active { border-color: var(--accent); outline: 2px solid #bfdbfe; }
    .mix-row { display: flex; align-items: center; justify-content: space-between; padding: 5px 0; font-size: 13px; }
    .mix-ctrl { display: flex; align-items: center; gap: 6px; }
    .mix-ctrl button { padding: 3px 9px; font-size: 13px; }
    .mix-val { width: 24px; text-align: center; font-variant-numeric: tabular-nums; font-weight: 600; }
    .status-note { font-size: 12px; color: var(--muted); margin-top: 10px; font-variant-numeric: tabular-nums; }
    #printTarget { display: none; }
    @media print {
      @page { margin: 0; }
      body { background: #fff; height: auto; overflow: visible; }
      header, main { display: none !important; }
      #printTarget { display: block !important; position: fixed; inset: 0; margin: 0; padding: 0; }
      #printTarget img { display: block; }
    }
  </style>
  <style id="dynamicPageRule"></style>
</head>
<body>
  <header>
    <div class="brand">Simple Rush ID Print</div>
    <div class="actions">
      <button type="button" id="btnExportPng">Save 300 DPI PNG</button>
      <button type="button" id="btnExportJpg">Save 300 DPI JPG</button>
      <button type="button" class="btn-primary" id="btnPrint">Print Sheet</button>
    </div>
  </header>

  <main>
    <aside>
      <div class="section">
        <p class="section-title">1. Portrait Photo</p>
        <div class="row">
          <button type="button" class="col" id="btnUpload">Upload Photo</button>
          <button type="button" class="col" id="btnCam">Use Webcam</button>
        </div>
        <input type="file" id="fileInput" accept="image/*" hidden />
        <div class="crop-wrap">
          <canvas id="cropCanvas" width="240" height="240"></canvas>
          <svg class="guide-svg" viewBox="0 0 100 100" preserveAspectRatio="none">
            <line x1="50" y1="6" x2="50" y2="94" stroke="rgba(37,99,235,0.45)" stroke-width="0.7" stroke-dasharray="2 2"/>
            <line x1="20" y1="12" x2="80" y2="12" stroke="rgba(37,99,235,0.6)" stroke-width="0.7"/>
            <line x1="20" y1="42" x2="80" y2="42" stroke="rgba(37,99,235,0.6)" stroke-width="0.7"/>
            <ellipse cx="50" cy="42" rx="22" ry="27" fill="none" stroke="rgba(37,99,235,0.5)" stroke-width="0.7" stroke-dasharray="3 2"/>
          </svg>
        </div>
        <div style="text-align:center;font-size:11px;color:#64748b;margin-bottom:8px;">Drag portrait to center · Scroll to zoom</div>
        <label><span>Zoom</span><span id="lblZoom">100%</span></label>
        <input type="range" id="rngZoom" min="1" max="2.5" step="0.02" value="1" />
        <label><span>Straighten</span><span id="lblRot">0°</span></label>
        <input type="range" id="rngRot" min="-15" max="15" step="0.5" value="0" />
        <div style="margin-top:8px;text-align:right;">
          <button type="button" id="btnResetCrop" style="padding:5px 10px;font-size:12px;">Reset Crop</button>
        </div>
      </div>

      <div class="section">
        <p class="section-title">2. Tone & Background</p>
        <label><span>Brightness</span><span id="lblBright">100%</span></label>
        <input type="range" id="rngBright" min="70" max="130" step="1" value="100" />
        <label><span>Contrast</span><span id="lblContrast">100%</span></label>
        <input type="range" id="rngContrast" min="70" max="130" step="1" value="100" />
        <div style="margin-top:10px;">
          <label><span>Background Replace</span></label>
          <select id="selBgMode">
            <option value="original">Keep Original Background</option>
            <option value="replace">Replace Studio Backdrop</option>
          </select>
        </div>
        <div id="bgOptions" style="display:none;margin-top:8px;">
          <div class="swatches" id="bgSwatches"></div>
          <label style="margin-top:8px;"><span>Color Tolerance</span><span id="lblTol">36</span></label>
          <input type="range" id="rngTol" min="12" max="75" step="1" value="36" />
        </div>
      </div>
    </aside>

    <section class="stage">
      <div class="sheet-frame">
        <canvas id="sheetCanvas"></canvas>
      </div>
      <div class="status-note" id="sheetStats"></div>
    </section>

    <aside class="right">
      <div class="section">
        <p class="section-title">3. Paper & Orientation</p>
        <label><span>Paper Size</span></label>
        <select id="selPaper">
          <option value="4r">4R (4 × 6 in)</option>
          <option value="3r">3R (3.5 × 5 in)</option>
          <option value="5r">5R (5 × 7 in)</option>
          <option value="a4">A4 (210 × 297 mm)</option>
          <option value="letter">US Letter (8.5 × 11 in)</option>
        </select>
        <label style="margin-top:8px;"><span>Orientation</span></label>
        <select id="selOrient">
          <option value="auto">Auto Best Fit</option>
          <option value="portrait">Portrait</option>
          <option value="landscape">Landscape</option>
        </select>
        <label style="margin-top:8px;"><span>Cut Guides</span></label>
        <select id="selGuides">
          <option value="corner-marks">Corner Crop Marks</option>
          <option value="thin-border">Thin Gray Border</option>
          <option value="none">None</option>
        </select>
        <label style="margin-top:8px;"><span>Photo Spacing</span><span id="lblGap">2 mm</span></label>
        <input type="range" id="rngGap" min="0" max="6" step="1" value="2" />
      </div>

      <div class="section">
        <p class="section-title">4. Rush ID Packages</p>
        <div id="pkgList"></div>
      </div>

      <div class="section">
        <p class="section-title">Custom Photo Mix</p>
        <div id="customMix"></div>
      </div>
    </aside>
  </main>

  <div id="printTarget"><img id="printImg" alt="Print Sheet" /></div>

  <script>
    const DPI = 300, MM_IN = 25.4;
    const PAPERS = {
      '4r': { w: 4, h: 6, label: '4R (4×6 in)' },
      '3r': { w: 3.5, h: 5, label: '3R (3.5×5 in)' },
      '5r': { w: 5, h: 7, label: '5R (5×7 in)' },
      'a4': { w: 210 / MM_IN, h: 297 / MM_IN, label: 'A4' },
      'letter': { w: 8.5, h: 11, label: 'Letter' }
    };
    const FORMATS = {
      '2x2': { label: '2×2" ID', w: 2, h: 2 },
      '1x1': { label: '1×1" ID', w: 1, h: 1 },
      'passport': { label: 'Passport 35×45mm', w: 35 / MM_IN, h: 45 / MM_IN },
      '1.5x1.5': { label: '1.5×1.5" ID', w: 1.5, h: 1.5 },
      'wallet': { label: 'Wallet 2.5×3.5"', w: 2.5, h: 3.5 }
    };
    const PACKAGES = [
      { id: 'a', name: 'Package A · Classic Mix', sub: '4 pcs 2×2" + 4 pcs 1×1"', counts: { '2x2': 4, '1x1': 4, passport: 0, '1.5x1.5': 0, wallet: 0 } },
      { id: 'b', name: 'Package B · 1×1 Value', sub: '12 pcs 1×1"', counts: { '2x2': 0, '1x1': 12, passport: 0, '1.5x1.5': 0, wallet: 0 } },
      { id: 'c', name: 'Package C · 2×2 Six-Pack', sub: '6 pcs 2×2"', counts: { '2x2': 6, '1x1': 0, passport: 0, '1.5x1.5': 0, wallet: 0 } },
      { id: 'd', name: 'Package D · Passport Set', sub: '8 pcs 35×45 mm', counts: { '2x2': 0, '1x1': 0, passport: 8, '1.5x1.5': 0, wallet: 0 } },
      { id: 'e', name: 'Package E · Wallet + 1×1', sub: '2 pcs Wallet + 4 pcs 1×1"', counts: { '2x2': 0, '1x1': 4, passport: 0, '1.5x1.5': 0, wallet: 2 } }
    ];
    const COLORS = ['#FFFFFF', '#1D4ED8', '#2563EB', '#38BDF8', '#DC2626', '#E2E8F0'];

    let state = {
      img: null,
      zoom: 1, panX: 0, panY: 0, rot: 0, bright: 100, contrast: 100,
      bgMode: 'original', bgColor: '#FFFFFF', bgTol: 36,
      paper: '4r', orient: 'auto', guides: 'corner-marks', gapMm: 2,
      activePkg: 'a',
      counts: { ...PACKAGES[0].counts }
    };

    const $ = (id) => document.getElementById(id);

    function hexRgb(hex) {
      const n = parseInt(hex.replace('#', ''), 16);
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    }

    function renderPortrait(img, w, h) {
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const ctx = c.getContext('2d');
      ctx.fillStyle = state.bgMode === 'replace' ? state.bgColor : '#FFFFFF';
      ctx.fillRect(0, 0, w, h);
      if (!img) return c;
      ctx.save();
      ctx.filter = 'brightness(' + state.bright + '%) contrast(' + state.contrast + '%)';
      const ia = img.naturalWidth / img.naturalHeight, ta = w / h;
      let bw = ia > ta ? h * ia : w, bh = ia > ta ? h : w / ia;
      const sw = bw * state.zoom, sh = bh * state.zoom;
      ctx.translate(w / 2 + state.panX * w * 0.45, h / 2 + state.panY * h * 0.45);
      ctx.rotate((state.rot * Math.PI) / 180);
      ctx.drawImage(img, -sw / 2, -sh / 2, sw, sh);
      ctx.restore();

      if (state.bgMode === 'replace') {
        const d = ctx.getImageData(0, 0, w, h), p = d.data;
        const pts = [[2,2],[w-3,2],[2,Math.floor(h*0.2)],[w-3,Math.floor(h*0.2)]];
        let rr=0, rg=0, rb=0;
        pts.forEach(([sx,sy]) => { const i=(sy*w+sx)*4; rr+=p[i]; rg+=p[i+1]; rb+=p[i+2]; });
        rr/=pts.length; rg/=pts.length; rb/=pts.length;
        const [tr,tg,tb] = hexRgb(state.bgColor);
        const maxD = Math.max(12, state.bgTol * 1.9), fR = 18;
        const vis = new Uint8Array(w*h), mask = new Float32Array(w*h).fill(1), q = new Int32Array(w*h);
        let hd=0, tl=0;
        const push = (x,y) => {
          const pos = y*w+x; if (vis[pos]) return; vis[pos]=1;
          const i=pos*4, dist=Math.hypot(p[i]-rr, p[i+1]-rg, p[i+2]-rb);
          if (dist <= maxD) { mask[pos]=0; q[tl++]=pos; }
          else if (dist <= maxD+fR) { mask[pos]=(dist-maxD)/fR; }
        };
        for (let x=0;x<w;x++) push(x,0);
        for (let y=0;y<Math.floor(h*0.88);y++) { push(0,y); push(w-1,y); }
        while (hd<tl) {
          const pos=q[hd++], x=pos%w, y=(pos-x)/w;
          if(x>0)push(x-1,y); if(x<w-1)push(x+1,y); if(y>0)push(x,y-1); if(y<h-1)push(x,y+1);
        }
        for (let pos=0;pos<w*h;pos++) {
          const a=mask[pos];
          if(a<0.999){ const i=pos*4; p[i]=Math.round(p[i]*a+tr*(1-a)); p[i+1]=Math.round(p[i+1]*a+tg*(1-a)); p[i+2]=Math.round(p[i+2]*a+tb*(1-a)); }
        }
        ctx.putImageData(d,0,0);
      }
      return c;
    }

    function packSheet() {
      const p = PAPERS[state.paper];
      const gapIn = state.gapMm / MM_IN, marIn = 4 / MM_IN;
      const reqs = [];
      Object.keys(state.counts).forEach(k => {
        for (let i=0;i<(state.counts[k]||0);i++) reqs.push({ k, w: FORMATS[k].w, h: FORMATS[k].h });
      });
      const run = (sw, sh) => {
        const uw = sw - marIn*2, uh = sh - marIn*2;
        const sorted = [...reqs].sort((a,b) => b.h - a.h || b.w - a.w);
        const rows = []; let ov = 0;
        sorted.forEach(r => {
          let ok = false;
          for (const row of rows) {
            const nx = row.items.length ? row.wUsed + gapIn : 0;
            if (nx + r.w <= uw + 0.002 && r.h <= row.h + 0.002) {
              row.items.push({ ...r, x: nx, y: row.y });
              row.wUsed = nx + r.w; ok = true; break;
            }
          }
          if (!ok) {
            const prev = rows[rows.length-1];
            const ny = prev ? prev.y + prev.h + gapIn : 0;
            if (r.w <= uw + 0.002 && ny + r.h <= uh + 0.002) rows.push({ y: ny, h: r.h, wUsed: r.w, items: [{ ...r, x: 0, y: ny }] });
            else ov++;
          }
        });
        const all = rows.flatMap(r => r.items);
        if (!all.length) return { sw, sh, items: [], ov };
        const mx = Math.max(...all.map(i=>i.x+i.w)), my = Math.max(...all.map(i=>i.y+i.h));
        const ox = Math.max(marIn, (sw-mx)/2), oy = Math.max(marIn, (sh-my)/2);
        return { sw, sh, items: all.map(i => ({ ...i, x: i.x+ox, y: i.y+oy })), ov };
      };
      const pw = Math.min(p.w, p.h), ph = Math.max(p.w, p.h);
      if (state.orient === 'portrait') return run(pw, ph);
      if (state.orient === 'landscape') return run(ph, pw);
      const pr = run(pw, ph), lr = run(ph, pw);
      return lr.items.length > pr.items.length ? lr : pr;
    }

    function renderSheet(dpi) {
      const packed = packSheet();
      const c = document.createElement('canvas');
      c.width = Math.round(packed.sw * dpi);
      c.height = Math.round(packed.sh * dpi);
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, c.width, c.height);
      const cache = {};
      packed.items.forEach(it => {
        const x = Math.round(it.x * dpi), y = Math.round(it.y * dpi), w = Math.round(it.w * dpi), h = Math.round(it.h * dpi);
        if (state.img) {
          const key = it.k + '-' + w + 'x' + h;
          if (!cache[key]) cache[key] = renderPortrait(state.img, w, h);
          ctx.drawImage(cache[key], x, y, w, h);
        } else {
          ctx.fillStyle = '#f1f5f9'; ctx.fillRect(x, y, w, h);
        }
        if (state.guides === 'thin-border') {
          ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = Math.max(1, dpi/150); ctx.strokeRect(x+0.5, y+0.5, w-1, h-1);
        } else if (state.guides === 'corner-marks') {
          ctx.strokeStyle = '#334155'; ctx.lineWidth = Math.max(1, dpi/140);
          const t = Math.round(dpi * 0.07);
          [[x,y,1,1],[x+w,y,-1,1],[x,y+h,1,-1],[x+w,y+h,-1,-1]].forEach(([cx,cy,dx,dy]) => {
            ctx.beginPath(); ctx.moveTo(cx, cy+dy*t); ctx.lineTo(cx,cy); ctx.lineTo(cx+dx*t,cy); ctx.stroke();
          });
        }
      });
      return { canvas: c, packed };
    }

    function refresh() {
      const crop = $('cropCanvas');
      const renderedCrop = renderPortrait(state.img, 240, 240);
      crop.getContext('2d').drawImage(renderedCrop, 0, 0);

      const { canvas, packed } = renderSheet(140);
      const sc = $('sheetCanvas');
      sc.width = canvas.width; sc.height = canvas.height;
      sc.getContext('2d').drawImage(canvas, 0, 0);

      const ovNote = packed.ov > 0 ? ' · ' + packed.ov + ' photo(s) did not fit on paper' : '';
      $('sheetStats').textContent = packed.sw.toFixed(2) + ' × ' + packed.sh.toFixed(2) + ' in · ' + packed.items.length + ' photos placed @ 300 DPI' + ovNote;
      $('dynamicPageRule').textContent = '@media print { @page { size: ' + packed.sw.toFixed(2) + 'in ' + packed.sh.toFixed(2) + 'in; margin: 0; } }';
    }

    function buildUI() {
      const sw = $('bgSwatches');
      sw.innerHTML = '';
      COLORS.forEach(hex => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'swatch' + (state.bgColor === hex ? ' active' : '');
        b.style.background = hex;
        b.onclick = () => { state.bgColor = hex; buildUI(); refresh(); };
        sw.appendChild(b);
      });

      const pl = $('pkgList');
      pl.innerHTML = '';
      PACKAGES.forEach(p => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'pkg-btn' + (state.activePkg === p.id ? ' active' : '');
        b.innerHTML = '<div class="pkg-name">' + p.name + '</div><div class="pkg-sub">' + p.sub + '</div>';
        b.onclick = () => { state.activePkg = p.id; state.counts = { ...p.counts }; buildUI(); refresh(); };
        pl.appendChild(b);
      });

      const mx = $('customMix');
      mx.innerHTML = '';
      Object.keys(FORMATS).forEach(k => {
        const row = document.createElement('div');
        row.className = 'mix-row';
        row.innerHTML = '<span>' + FORMATS[k].label + '</span>';
        const ctrl = document.createElement('div');
        ctrl.className = 'mix-ctrl';
        const dec = document.createElement('button'); dec.type='button'; dec.textContent='-';
        const val = document.createElement('span'); val.className='mix-val'; val.textContent = state.counts[k] || 0;
        const inc = document.createElement('button'); inc.type='button'; inc.textContent='+';
        dec.onclick = () => { state.activePkg='custom'; state.counts[k]=Math.max(0,(state.counts[k]||0)-1); buildUI(); refresh(); };
        inc.onclick = () => { state.activePkg='custom'; state.counts[k]=Math.min(40,(state.counts[k]||0)+1); buildUI(); refresh(); };
        ctrl.append(dec, val, inc);
        row.appendChild(ctrl);
        mx.appendChild(row);
      });
    }

    $('btnUpload').onclick = () => $('fileInput').click();
    $('fileInput').onchange = (e) => {
      const f = e.target.files[0]; if (!f) return;
      const r = new FileReader();
      r.onload = () => {
        const im = new Image();
        im.onload = () => { state.img = im; state.zoom=1; state.panX=0; state.panY=0; state.rot=0; $('rngZoom').value=1; $('rngRot').value=0; $('lblZoom').textContent='100%'; $('lblRot').textContent='0°'; refresh(); };
        im.src = r.result;
      };
      r.readAsDataURL(f);
    };

    $('btnCam').onclick = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true });
        const ov = document.createElement('div');
        ov.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,0.75);display:flex;align-items:center;justify-content:center;z-index:99;';
        ov.innerHTML = '<div style="background:#fff;padding:16px;border-radius:12px;width:460px;max-width:95vw;"><video id="camVid" autoplay playsinline style="width:100%;border-radius:8px;transform:scaleX(-1);"></video><div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;"><button id="camCancel">Cancel</button><button id="camSnap" class="btn-primary">Take Photo</button></div></div>';
        document.body.appendChild(ov);
        const vid = ov.querySelector('#camVid');
        vid.srcObject = stream;
        ov.querySelector('#camCancel').onclick = () => { stream.getTracks().forEach(t=>t.stop()); ov.remove(); };
        ov.querySelector('#camSnap').onclick = () => {
          const c = document.createElement('canvas'); c.width = vid.videoWidth||1280; c.height = vid.videoHeight||960;
          const x = c.getContext('2d'); x.translate(c.width,0); x.scale(-1,1); x.drawImage(vid,0,0);
          const im = new Image(); im.onload = () => { state.img = im; refresh(); }; im.src = c.toDataURL('image/png');
          stream.getTracks().forEach(t=>t.stop()); ov.remove();
        };
      } catch { alert('Camera unavailable or permission denied.'); }
    };

    let drag = false, sx = 0, sy = 0, opx = 0, opy = 0;
    $('cropCanvas').onpointerdown = (e) => { if (!state.img) return; drag=true; sx=e.clientX; sy=e.clientY; opx=state.panX; opy=state.panY; e.target.setPointerCapture(e.pointerId); };
    $('cropCanvas').onpointermove = (e) => {
      if (!drag) return;
      const r = e.target.getBoundingClientRect();
      state.panX = Math.max(-1, Math.min(1, opx + (e.clientX-sx)/(r.width*0.45)));
      state.panY = Math.max(-1, Math.min(1, opy + (e.clientY-sy)/(r.height*0.45)));
      refresh();
    };
    $('cropCanvas').onpointerup = () => { drag = false; };
    $('cropCanvas').onwheel = (e) => {
      if (!state.img) return; e.preventDefault();
      state.zoom = Math.max(1, Math.min(2.5, +(state.zoom + (e.deltaY<0?0.06:-0.06)).toFixed(2)));
      $('rngZoom').value = state.zoom; $('lblZoom').textContent = Math.round(state.zoom*100)+'%'; refresh();
    };

    $('rngZoom').oninput = (e) => { state.zoom=+e.target.value; $('lblZoom').textContent=Math.round(state.zoom*100)+'%'; refresh(); };
    $('rngRot').oninput = (e) => { state.rot=+e.target.value; $('lblRot').textContent=state.rot+'°'; refresh(); };
    $('btnResetCrop').onclick = () => { state.zoom=1; state.panX=0; state.panY=0; state.rot=0; $('rngZoom').value=1; $('rngRot').value=0; $('lblZoom').textContent='100%'; $('lblRot').textContent='0°'; refresh(); };
    $('rngBright').oninput = (e) => { state.bright=+e.target.value; $('lblBright').textContent=state.bright+'%'; refresh(); };
    $('rngContrast').oninput = (e) => { state.contrast=+e.target.value; $('lblContrast').textContent=state.contrast+'%'; refresh(); };
    $('selBgMode').onchange = (e) => { state.bgMode=e.target.value; $('bgOptions').style.display=state.bgMode==='replace'?'block':'none'; refresh(); };
    $('rngTol').oninput = (e) => { state.bgTol=+e.target.value; $('lblTol').textContent=state.bgTol; refresh(); };
    $('selPaper').onchange = (e) => { state.paper=e.target.value; refresh(); };
    $('selOrient').onchange = (e) => { state.orient=e.target.value; refresh(); };
    $('selGuides').onchange = (e) => { state.guides=e.target.value; refresh(); };
    $('rngGap').oninput = (e) => { state.gapMm=+e.target.value; $('lblGap').textContent=state.gapMm+' mm'; refresh(); };

    const downloadSheet = (mime, ext) => {
      const { canvas } = renderSheet(DPI);
      const a = document.createElement('a');
      a.download = 'rush-id-' + state.paper + '-300dpi.' + ext;
      a.href = canvas.toDataURL(mime, 0.96);
      a.click();
    };
    $('btnExportPng').onclick = () => downloadSheet('image/png', 'png');
    $('btnExportJpg').onclick = () => downloadSheet('image/jpeg', 'jpg');
    $('btnPrint').onclick = () => {
      const { canvas, packed } = renderSheet(DPI);
      const img = $('printImg');
      img.style.width = packed.sw + 'in';
      img.style.height = packed.sh + 'in';
      img.onload = () => window.print();
      img.src = canvas.toDataURL('image/png');
    };

    buildUI();
    refresh();
  </script>
</body>
</html>`;

const SETUP_BAT = [
  '@echo off',
  'setlocal',
  'title Simple Rush ID Print - Windows Installer',
  'echo.',
  'echo  ====================================================',
  'echo    Simple Rush ID Print - Windows Setup',
  'echo  ====================================================',
  'echo.',
  'powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1"',
  'if %ERRORLEVEL% NEQ 0 (',
  '  echo.',
  '  echo  Installation encountered an error. Press any key to exit.',
  '  pause >nul',
  '  exit /b %ERRORLEVEL%',
  ')',
  'echo.',
  'pause',
].join('\r\n');

const UNINSTALL_BAT = [
  '@echo off',
  'setlocal',
  'title Simple Rush ID Print - Uninstaller',
  'powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Uninstall-SimpleRushIDPrint.ps1"',
  'pause',
].join('\r\n');

const INSTALL_PS1 = [
  '$ErrorActionPreference = "Stop"',
  '$AppName = "Simple Rush ID Print"',
  '$InstallDir = Join-Path $env:LOCALAPPDATA "SimpleRushIDPrint"',
  '$AppHtmlDir = Join-Path $InstallDir "app"',
  '$SourceAppHtml = Join-Path $PSScriptRoot "app\\index.html"',
  '',
  'if (-not (Test-Path $SourceAppHtml)) {',
  '    Write-Error "Missing app\\index.html next to installer script. Please extract the entire ZIP folder before running Setup."',
  '}',
  '',
  'Write-Host "Installing $AppName to $InstallDir ..." -ForegroundColor Cyan',
  'New-Item -ItemType Directory -Force -Path $AppHtmlDir | Out-Null',
  'Copy-Item -Path $SourceAppHtml -Destination (Join-Path $AppHtmlDir "index.html") -Force',
  'Copy-Item -Path (Join-Path $PSScriptRoot "Uninstall-SimpleRushIDPrint.ps1") -Destination (Join-Path $InstallDir "Uninstall-SimpleRushIDPrint.ps1") -Force',
  '',
  '# Generate crisp Windows .ico icon using System.Drawing',
  '$IconPath = Join-Path $InstallDir "app.ico"',
  'try {',
  '    Add-Type -AssemblyName System.Drawing',
  '    $bmp = New-Object System.Drawing.Bitmap 64, 64',
  '    $g = [System.Drawing.Graphics]::FromImage($bmp)',
  '    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias',
  '    $bgBrush = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(37, 99, 235))',
  '    $g.FillRectangle($bgBrush, 0, 0, 64, 64)',
  '    $whiteBrush = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::White)',
  '    $g.FillRectangle($whiteBrush, 12, 10, 40, 44)',
  '    $blueBrush = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(37, 99, 235))',
  '    $g.FillEllipse($blueBrush, 24, 18, 16, 16)',
  '    $g.FillRectangle($blueBrush, 18, 37, 28, 11)',
  '    $g.Dispose()',
  '    $hIcon = $bmp.GetHicon()',
  '    $ico = [System.Drawing.Icon]::FromHandle($hIcon)',
  '    $fs = [System.IO.File]::Create($IconPath)',
  '    $ico.Save($fs)',
  '    $fs.Close()',
  '    $bmp.Dispose()',
  '} catch {',
  '    Write-Host "Using default shell icon." -ForegroundColor Yellow',
  '}',
  '',
  '# Find Microsoft Edge or Chrome for standalone desktop app window mode',
  '$BrowserCandidates = @(',
  '    "$env:ProgramFiles (x86)\\Microsoft\\Edge\\Application\\msedge.exe",',
  '    "$env:ProgramFiles\\Microsoft\\Edge\\Application\\msedge.exe",',
  '    "$env:LOCALAPPDATA\\Microsoft\\Edge\\Application\\msedge.exe",',
  '    "$env:ProgramFiles\\Google\\Chrome\\Application\\chrome.exe",',
  '    "$env:ProgramFiles (x86)\\Google\\Chrome\\Application\\chrome.exe"',
  ')',
  '$BrowserExe = $BrowserCandidates | Where-Object { Test-Path $_ } | Select-Object -First 1',
  '$TargetHtml = Join-Path $AppHtmlDir "index.html"',
  '$TargetUri = ([System.Uri]$TargetHtml).AbsoluteUri',
  '',
  '$WshShell = New-Object -ComObject WScript.Shell',
  '$DesktopLink = Join-Path ([Environment]::GetFolderPath("Desktop")) "$AppName.lnk"',
  '$StartMenuDir = Join-Path $env:APPDATA "Microsoft\\Windows\\Start Menu\\Programs"',
  '$StartMenuLink = Join-Path $StartMenuDir "$AppName.lnk"',
  '',
  'foreach ($LinkPath in @($DesktopLink, $StartMenuLink)) {',
  '    $Shortcut = $WshShell.CreateShortcut($LinkPath)',
  '    if ($BrowserExe) {',
  '        $Shortcut.TargetPath = $BrowserExe',
  '        $Shortcut.Arguments = "--app=`"$TargetUri`" --window-size=1280,840"',
  '    } else {',
  '        $Shortcut.TargetPath = $TargetHtml',
  '    }',
  '    $Shortcut.WorkingDirectory = $InstallDir',
  '    $Shortcut.Description = "Offline Rush ID Photo & Sheet Printing Studio"',
  '    if (Test-Path $IconPath) { $Shortcut.IconLocation = $IconPath }',
  '    $Shortcut.Save()',
  '}',
  '',
  '# Register Windows Add/Remove Programs uninstaller (per-user, no admin required)',
  '$UninstallReg = "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\SimpleRushIDPrint"',
  'New-Item -Path $UninstallReg -Force | Out-Null',
  'Set-ItemProperty -Path $UninstallReg -Name "DisplayName" -Value $AppName',
  'Set-ItemProperty -Path $UninstallReg -Name "DisplayVersion" -Value "1.0.0"',
  'Set-ItemProperty -Path $UninstallReg -Name "Publisher" -Value "Simple Rush ID Print"',
  'Set-ItemProperty -Path $UninstallReg -Name "InstallLocation" -Value $InstallDir',
  'Set-ItemProperty -Path $UninstallReg -Name "UninstallString" -Value "powershell.exe -NoProfile -ExecutionPolicy Bypass -File `"$InstallDir\\Uninstall-SimpleRushIDPrint.ps1`""',
  'if (Test-Path $IconPath) { Set-ItemProperty -Path $UninstallReg -Name "DisplayIcon" -Value $IconPath }',
  '',
  'Write-Host ""',
  'Write-Host "Installation complete!" -ForegroundColor Green',
  'Write-Host "  - Desktop shortcut created: $DesktopLink"',
  'Write-Host "  - Start Menu shortcut created: $StartMenuLink"',
  'Write-Host "  - Works 100% offline with zero internet required." -ForegroundColor Gray',
  'Write-Host ""',
  '$Launch = Read-Host "Launch Simple Rush ID Print now? (Y/N)"',
  'if ($Launch -match "^[Yy]") {',
  '    if ($BrowserExe) {',
  '        Start-Process -FilePath $BrowserExe -ArgumentList "--app=`"$TargetUri`" --window-size=1280,840"',
  '    } else {',
  '        Start-Process -FilePath $TargetHtml',
  '    }',
  '}',
].join('\r\n');

const UNINSTALL_PS1 = [
  '$AppName = "Simple Rush ID Print"',
  '$InstallDir = Join-Path $env:LOCALAPPDATA "SimpleRushIDPrint"',
  '$DesktopLink = Join-Path ([Environment]::GetFolderPath("Desktop")) "$AppName.lnk"',
  '$StartMenuLink = Join-Path $env:APPDATA "Microsoft\\Windows\\Start Menu\\Programs\\$AppName.lnk"',
  '$UninstallReg = "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\SimpleRushIDPrint"',
  '',
  'Write-Host "Uninstalling $AppName..." -ForegroundColor Yellow',
  'if (Test-Path $DesktopLink) { Remove-Item $DesktopLink -Force }',
  'if (Test-Path $StartMenuLink) { Remove-Item $StartMenuLink -Force }',
  'if (Test-Path $UninstallReg) { Remove-Item $UninstallReg -Recurse -Force }',
  'if (Test-Path $InstallDir) { Remove-Item $InstallDir -Recurse -Force }',
  'Write-Host "$AppName has been removed cleanly." -ForegroundColor Green',
].join('\r\n');

const README_TXT = [
  'SIMPLE RUSH ID PRINT - WINDOWS INSTALLER',
  '========================================',
  '',
  'Works on Windows 10 & Windows 11 (No admin rights required, runs 100% offline).',
  '',
  'HOW TO INSTALL:',
  '1. Extract ALL files from this ZIP archive to a folder (right-click -> Extract All...).',
  '2. Double-click "Setup-SimpleRushIDPrint.bat".',
  '   (If Windows SmartScreen shows a prompt, click "More info" -> "Run anyway".)',
  '3. Shortcuts are added to your Desktop and Start Menu.',
  '   It opens in a clean standalone desktop window using Microsoft Edge or Chrome.',
  '',
  'PRINTING TIPS FOR EXACT 1:1 ID SIZES:',
  '- When the Windows print dialog opens, select your paper size (e.g., 4x6 in / 4R or A4).',
  '- Set Scale to "100%" or "Actual Size" (disable "Fit to page" if unchecked).',
  '- Set Margins to "None" for borderless photo paper.',
  '- Or click "Save 300 DPI PNG" / "Save 300 DPI JPG" to print from Epson Easy Photo Print,',
  '  Canon Easy-PhotoPrint, or any photo lab kiosk.',
  '',
  'HOW TO UNINSTALL:',
  '- Open Windows Settings -> Apps -> Installed Apps -> Simple Rush ID Print -> Uninstall,',
  '  or double-click "Uninstall-SimpleRushIDPrint.bat".',
].join('\r\n');

export async function downloadWindowsInstallerZip(): Promise<void> {
  const zip = new JSZip();
  const root = zip.folder('SimpleRushIDPrint-Windows-Setup');
  if (!root) throw new Error('Unable to create ZIP archive');

  root.file('Setup-SimpleRushIDPrint.bat', SETUP_BAT);
  root.file('install.ps1', INSTALL_PS1);
  root.file('Uninstall-SimpleRushIDPrint.bat', UNINSTALL_BAT);
  root.file('Uninstall-SimpleRushIDPrint.ps1', UNINSTALL_PS1);
  root.file('README-WINDOWS.txt', README_TXT);

  const appFolder = root.folder('app');
  if (appFolder) {
    appFolder.file('index.html', OFFLINE_APP_HTML);
  }

  const blob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'SimpleRushIDPrint-Windows-Installer.zip';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
