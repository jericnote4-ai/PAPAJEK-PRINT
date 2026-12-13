export interface WindowsDownloadProgress {
  percent: number;
  loadedBytes: number;
  totalBytes: number;
}

const CHUNK_SIZE = 4 * 1024 * 1024; // 4 MB per request to stay well under proxy size limits
const MAX_CHUNK_RETRIES = 3;

export class InstallerLockedError extends Error {
  constructor(message = 'Password unlock required to download Windows Setup (.exe).') {
    super(message);
    this.name = 'InstallerLockedError';
  }
}

export async function unlockWindowsSetupInstaller(password: string): Promise<string> {
  const res = await fetch('/api/installer/unlock', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify({ password }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    token?: string;
    error?: string;
  };
  if (!res.ok || !data.ok || !data.token) {
    throw new Error(data.error || 'Incorrect password.');
  }
  return data.token;
}

export async function verifyWindowsSetupUnlockToken(token: string): Promise<boolean> {
  if (!token) return false;
  try {
    const res = await fetch('/api/installer/verify', {
      headers: { 'x-installer-token': token },
      credentials: 'same-origin',
      cache: 'no-store',
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { unlocked?: boolean };
    return Boolean(data.unlocked);
  } catch {
    return false;
  }
}

async function fetchInstallerChunk(
  offset: number,
  reqLen: number,
  unlockToken: string
): Promise<Uint8Array> {
  let lastErr: unknown = null;
  for (let attempt = 1; attempt <= MAX_CHUNK_RETRIES; attempt += 1) {
    try {
      const res = await fetch(
        `/api/download/windows-setup-chunk?offset=${offset}&length=${reqLen}`,
        {
          headers: unlockToken ? { 'x-installer-token': unlockToken } : undefined,
          credentials: 'same-origin',
          cache: 'no-store',
        }
      );
      if (res.status === 401 || res.status === 403) {
        throw new InstallerLockedError();
      }
      if (!res.ok) {
        throw new Error(`Installer download failed (HTTP ${res.status}).`);
      }

      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (contentType.includes('text/html') || contentType.includes('application/json')) {
        throw new Error(
          'Proxy returned a web response instead of the installer binary. Open this app in a new browser tab and try again.'
        );
      }

      const buf = await res.arrayBuffer();
      if (buf.byteLength !== reqLen) {
        throw new Error(`Chunk size mismatch (${buf.byteLength} / ${reqLen} bytes).`);
      }
      return new Uint8Array(buf);
    } catch (err) {
      if (err instanceof InstallerLockedError) {
        throw err;
      }
      lastErr = err;
      if (attempt < MAX_CHUNK_RETRIES) {
        await new Promise((r) => setTimeout(r, 400 * attempt));
      }
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('Failed to download installer chunk.');
}

function toHex(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

export async function downloadWindowsSetupExe(
  onProgress?: (progress: WindowsDownloadProgress) => void,
  unlockToken = ''
): Promise<void> {
  if (!unlockToken) {
    throw new InstallerLockedError();
  }
  const statusRes = await fetch('/api/installer/status', {
    credentials: 'same-origin',
    cache: 'no-store',
  });
  if (!statusRes.ok) {
    throw new Error('Could not reach installer status endpoint.');
  }
  const statusData = (await statusRes.json()) as {
    available?: boolean;
    fileName?: string;
    sizeBytes?: number;
    sha256?: string;
  };
  if (!statusData.available || !statusData.sizeBytes) {
    throw new Error('Windows Setup (.exe) is not available on this server yet.');
  }

  const totalBytes = statusData.sizeBytes;
  const fileName = statusData.fileName || 'Simple-Rush-ID-Print-Setup-1.0.0.exe';
  const assembled = new Uint8Array(totalBytes);
  let loadedBytes = 0;

  onProgress?.({ percent: 0, loadedBytes: 0, totalBytes });

  while (loadedBytes < totalBytes) {
    const reqLen = Math.min(CHUNK_SIZE, totalBytes - loadedBytes);
    const chunk = await fetchInstallerChunk(loadedBytes, reqLen, unlockToken);

    if (loadedBytes === 0 && (chunk[0] !== 0x4d || chunk[1] !== 0x5a)) {
      throw new Error(
        'Downloaded file is not a valid Windows executable. Try opening in a new tab first.'
      );
    }

    assembled.set(chunk, loadedBytes);
    loadedBytes += chunk.byteLength;
    const percent = Math.min(100, Math.round((loadedBytes / totalBytes) * 100));
    onProgress?.({ percent, loadedBytes, totalBytes });
  }

  if (loadedBytes !== totalBytes) {
    throw new Error(`Incomplete installer download (${loadedBytes} / ${totalBytes} bytes).`);
  }

  if (statusData.sha256 && typeof crypto !== 'undefined' && crypto.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', assembled.buffer);
    const actualSha = toHex(digest);
    if (actualSha !== statusData.sha256.toLowerCase()) {
      throw new Error(
        'Installer integrity check failed during download. Please try again from a direct browser tab.'
      );
    }
  }

  const blob = new Blob([assembled], { type: 'application/octet-stream' });
  const blobUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = blobUrl;
  a.download = fileName;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(blobUrl);
  }, 120000);
}
