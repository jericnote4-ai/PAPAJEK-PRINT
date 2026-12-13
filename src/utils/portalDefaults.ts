export const DEFAULT_PORTAL_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>{{SHOP_NAME}} — Send File to Print</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: #f1f5f9;
      color: #0f172a;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
    }
    .card {
      width: 100%;
      max-width: 440px;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 16px;
      padding: 24px;
      box-shadow: 0 12px 30px -10px rgba(15, 23, 42, 0.14);
    }
    .shop-name {
      font-size: 13px;
      font-weight: 600;
      color: #2563eb;
      margin: 0 0 4px;
    }
    h1 {
      font-size: 22px;
      line-height: 1.25;
      margin: 0 0 8px;
    }
    .subtitle {
      font-size: 14px;
      color: #475569;
      margin: 0 0 20px;
      line-height: 1.45;
    }
    .drop-area {
      display: block;
      border: 2px dashed #cbd5e1;
      border-radius: 12px;
      background: #f8fafc;
      padding: 22px 16px;
      text-align: center;
      cursor: pointer;
      margin-bottom: 14px;
    }
    .drop-area strong {
      display: block;
      font-size: 14px;
      color: #0f172a;
      margin-bottom: 4px;
    }
    .drop-area span {
      font-size: 12px;
      color: #64748b;
    }
    #portal-file-input {
      display: block;
      width: 100%;
      margin-top: 12px;
      font-size: 13px;
    }
    #portal-file-list {
      list-style: none;
      padding: 0;
      margin: 0 0 14px;
      font-size: 13px;
      color: #334155;
    }
    #portal-file-list li {
      padding: 6px 10px;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      background: #f8fafc;
      margin-bottom: 6px;
      word-break: break-word;
    }
    #portal-upload-btn {
      width: 100%;
      border: 0;
      border-radius: 10px;
      background: #2563eb;
      color: #ffffff;
      font-size: 15px;
      font-weight: 600;
      padding: 13px 16px;
      cursor: pointer;
    }
    #portal-upload-btn:disabled {
      opacity: 0.55;
      cursor: not-allowed;
    }
    #portal-status {
      margin-top: 12px;
      font-size: 13px;
      font-weight: 500;
      min-height: 20px;
      text-align: center;
    }
  </style>
</head>
<body>
  <main class="card">
    <p class="shop-name">{{SHOP_NAME}}</p>
    <h1>Send Your Photos or Documents</h1>
    <p class="subtitle">Select photos, PDFs, or text files from your phone to send straight to our print station.</p>
    <form id="portal-upload-form">
      <label class="drop-area" for="portal-file-input">
        <strong>Tap to Choose Files</strong>
        <span>Supports JPG, PNG, WebP, PDF, and TXT</span>
        <input id="portal-file-input" type="file" multiple accept="image/*,.pdf,.txt,application/pdf,text/plain" />
      </label>
      <ul id="portal-file-list"></ul>
      <button id="portal-upload-btn" type="submit">Send to Print Shop</button>
      <div id="portal-status" role="status" aria-live="polite"></div>
    </form>
  </main>
</body>
</html>`;

export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Strips potentially unsafe script/event/embed constructs from shop-customized
 * HTML while preserving all layout markup, CSS <style> blocks, forms, and inputs.
 */
export function sanitizePortalHtml(rawHtml: string): string {
  return rawHtml
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<(iframe|object|embed|base)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<(iframe|object|embed|base)\b[^>]*\/?>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href|src|action|formaction)\s*=\s*(['"])\s*javascript:[\s\S]*?\2/gi, '$1=$2#$2');
}

function buildPortalBridgeScript(nonce?: string): string {
  const nonceAttr = nonce ? ` nonce="${escapeHtml(nonce)}"` : '';
  return `<script${nonceAttr}>
(function () {
  if (window.__PORTAL_UPLOAD_ACTIVE__) return;
  window.__PORTAL_UPLOAD_ACTIVE__ = true;

  var form = document.getElementById('portal-upload-form') || document.querySelector('form');
  var input = document.getElementById('portal-file-input') || document.querySelector('input[type="file"]');
  var listEl = document.getElementById('portal-file-list');
  var statusEl = document.getElementById('portal-status');
  var submitBtn = document.getElementById('portal-upload-btn') || (form ? form.querySelector('button[type="submit"], input[type="submit"]') : null);

  if (!input) {
    var fallbackWrap = document.createElement('div');
    fallbackWrap.style.cssText = 'max-width:440px;margin:20px auto;padding:18px;background:#fff;border:1px solid #cbd5e1;border-radius:12px;font-family:sans-serif;';
    var fallbackForm = document.createElement('form');
    input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.accept = 'image/*,.pdf,.txt,application/pdf,text/plain';
    input.style.cssText = 'display:block;width:100%;margin-bottom:12px;';
    submitBtn = document.createElement('button');
    submitBtn.type = 'submit';
    submitBtn.textContent = 'Send to Print Shop';
    submitBtn.style.cssText = 'width:100%;padding:12px;border:0;border-radius:8px;background:#2563eb;color:#fff;font-weight:600;cursor:pointer;';
    statusEl = document.createElement('div');
    statusEl.style.cssText = 'margin-top:10px;font-size:13px;text-align:center;';
    fallbackForm.appendChild(input);
    fallbackForm.appendChild(submitBtn);
    fallbackForm.appendChild(statusEl);
    fallbackWrap.appendChild(fallbackForm);
    document.body.appendChild(fallbackWrap);
    form = fallbackForm;
  }

  function formatSize(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
  }

  function setStatus(text, color) {
    if (!statusEl) return;
    statusEl.textContent = text;
    statusEl.style.color = color || '#334155';
  }

  function renderSelectedFiles() {
    if (!listEl || !input) return;
    while (listEl.firstChild) listEl.removeChild(listEl.firstChild);
    var files = Array.prototype.slice.call(input.files || []);
    files.forEach(function (f) {
      var li = document.createElement('li');
      li.textContent = f.name + ' (' + formatSize(f.size) + ')';
      listEl.appendChild(li);
    });
  }

  input.addEventListener('change', function () {
    renderSelectedFiles();
    setStatus('', '#334155');
  });

  function readAsDataUrl(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () {
        resolve({
          name: file.name,
          mimeType: file.type || 'application/octet-stream',
          sizeBytes: file.size || 0,
          dataUrl: String(reader.result || '')
        });
      };
      reader.onerror = function () { reject(new Error('Failed to read ' + file.name)); };
      reader.readAsDataURL(file);
    });
  }

  function handleSend(ev) {
    if (ev) ev.preventDefault();
    var files = Array.prototype.slice.call((input && input.files) || []);
    if (!files.length) {
      setStatus('Please choose at least one photo or document first.', '#dc2626');
      return;
    }
    if (submitBtn) submitBtn.disabled = true;
    setStatus('Uploading ' + files.length + ' file(s)...', '#2563eb');

    Promise.all(files.map(readAsDataUrl))
      .then(function (payloadFiles) {
        return fetch('/api/portal/upload', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ files: payloadFiles })
        });
      })
      .then(function (res) {
        if (!res.ok) {
          return res.json().catch(function () { return {}; }).then(function (err) {
            throw new Error(err.error || 'Upload failed');
          });
        }
        return res.json();
      })
      .then(function (data) {
        var count = (data && data.added && data.added.length) || files.length;
        setStatus('Sent ' + count + ' file(s) to the print desk!', '#16a34a');
        if (input) input.value = '';
        renderSelectedFiles();
      })
      .catch(function (err) {
        setStatus((err && err.message) || 'Could not upload files.', '#dc2626');
      })
      .finally(function () {
        if (submitBtn) submitBtn.disabled = false;
      });
  }

  if (form) {
    form.addEventListener('submit', handleSend);
  } else if (submitBtn) {
    submitBtn.addEventListener('click', handleSend);
  }
})();
</script>`;
}

export function buildPortalDocument(options: {
  customHtml: string;
  shopName: string;
  nonce?: string;
  includeUploadScript?: boolean;
}): string {
  const safeShop = escapeHtml(options.shopName.trim() || 'Simple Rush ID Print');
  const cleaned = sanitizePortalHtml(options.customHtml.trim() || DEFAULT_PORTAL_HTML).replace(
    /\{\{\s*SHOP_NAME\s*\}\}/g,
    safeShop
  );

  const hasDocShell = /<html[\s>]/i.test(cleaned) && /<body[\s>]/i.test(cleaned);
  const fullDoc = hasDocShell
    ? cleaned
    : `<!doctype html><html lang="en"><head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /><title>${safeShop} — Send File</title></head><body>${cleaned}</body></html>`;

  if (!options.includeUploadScript) {
    return fullDoc;
  }

  const scriptTag = buildPortalBridgeScript(options.nonce);
  if (/<\/body>/i.test(fullDoc)) {
    return fullDoc.replace(/<\/body>/i, `${scriptTag}</body>`);
  }
  return `${fullDoc}${scriptTag}`;
}
