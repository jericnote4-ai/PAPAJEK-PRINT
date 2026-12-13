import { execFile } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { promisify } from 'util';
import { WindowsHotspotStatus } from '../types/rushId';

const execFileAsync = promisify(execFile);

/**
 * Static PowerShell script using Windows 10/11 WinRT NetworkOperatorTetheringManager.
 * All dynamic values are read strictly from environment variables (never interpolated).
 */
export const WINRT_HOTSPOT_PS = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime

$asTaskGeneric = @([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and
  $_.IsGenericMethod -and
  $_.GetParameters().Count -eq 1 -and
  $_.GetParameters()[0].ParameterType.Name -like 'IAsyncOperation*' -and
  $_.GetParameters()[0].ParameterType.Name -notlike '*Progress*'
})[0]

function Await-WinRt([object]$WinRtTask, [Type]$ResultType) {
  $asTask = $asTaskGeneric.MakeGenericMethod($ResultType)
  $netTask = $asTask.Invoke($null, @($WinRtTask))
  $netTask.Wait(-1) | Out-Null
  return $netTask.Result
}

function Wait-NotInTransition($mgr) {
  for ($i = 0; $i -lt 20; $i++) {
    if ($mgr.TetheringOperationalState.ToString() -ne 'InTransition') { break }
    Start-Sleep -Milliseconds 300
  }
}

$netInfoType = [Windows.Networking.Connectivity.NetworkInformation, Windows.Networking.Connectivity, ContentType = WindowsRuntime]
$tetherType = [Windows.Networking.NetworkOperators.NetworkOperatorTetheringManager, Windows.Networking.NetworkOperators, ContentType = WindowsRuntime]
$resultType = [Windows.Networking.NetworkOperators.NetworkOperatorTetheringOperationResult, Windows.Networking.NetworkOperators, ContentType = WindowsRuntime]

function Select-TetheringProfile {
  $internetProfile = $netInfoType::GetInternetConnectionProfile()
  if ($null -ne $internetProfile) {
    try {
      $cap = $tetherType::GetTetheringCapabilityFromConnectionProfile($internetProfile).ToString()
      if ($cap -eq 'Enabled') { return $internetProfile }
    } catch {}
  }

  $profiles = $netInfoType::GetConnectionProfiles()
  foreach ($p in $profiles) {
    try {
      $cap = $tetherType::GetTetheringCapabilityFromConnectionProfile($p).ToString()
      if ($cap -eq 'Enabled') { return $p }
    } catch {}
  }

  if ($null -ne $internetProfile) { return $internetProfile }
  foreach ($p in $profiles) {
    if ($p.GetNetworkConnectivityLevel().ToString() -ne 'None') { return $p }
  }
  if ($profiles.Count -gt 0) { return $profiles[0] }
  return $null
}

$profile = Select-TetheringProfile
if ($null -eq $profile) {
  @{
    ok = $false
    opStatus = 'NoConnectionProfile'
    error = 'No active network connection profile found on Windows for Mobile Hotspot sharing.'
  } | ConvertTo-Json -Compress
  exit 0
}

$capability = 'Unknown'
try {
  $capability = $tetherType::GetTetheringCapabilityFromConnectionProfile($profile).ToString()
} catch {}

$mgr = $tetherType::CreateFromConnectionProfile($profile)
$action = $env:HOTSPOT_ACTION
$opStatus = 'Success'
$opError = ''

Wait-NotInTransition $mgr

if ($action -eq 'configure') {
  $wasOn = ($mgr.TetheringOperationalState.ToString() -eq 'On')
  if ($wasOn) {
    $stopRes = Await-WinRt ($mgr.StopTetheringAsync()) $resultType
    if ($stopRes.Status.ToString() -ne 'Success') {
      $opStatus = $stopRes.Status.ToString()
      $opError = [string]$stopRes.AdditionalErrorMessage
    } else {
      Wait-NotInTransition $mgr
      Start-Sleep -Milliseconds 600
    }
  }

  if ($opStatus -eq 'Success') {
    $cfg = $mgr.GetCurrentAccessPointConfiguration()
    if ($env:HOTSPOT_SSID) { $cfg.Ssid = $env:HOTSPOT_SSID }
    if ($env:HOTSPOT_PASS) { $cfg.Passphrase = $env:HOTSPOT_PASS }
    $cfgRes = Await-WinRt ($mgr.ConfigureAccessPointAsync($cfg)) $resultType
    $opStatus = $cfgRes.Status.ToString()
    $opError = [string]$cfgRes.AdditionalErrorMessage

    if ($opStatus -eq 'Success' -and ($wasOn -or $env:HOTSPOT_START_AFTER -eq '1')) {
      Wait-NotInTransition $mgr
      Start-Sleep -Milliseconds 400
      $startRes = Await-WinRt ($mgr.StartTetheringAsync()) $resultType
      $opStatus = $startRes.Status.ToString()
      $opError = [string]$startRes.AdditionalErrorMessage
    }
  }
} elseif ($action -eq 'start') {
  if ($mgr.TetheringOperationalState.ToString() -ne 'On') {
    $res = Await-WinRt ($mgr.StartTetheringAsync()) $resultType
    $opStatus = $res.Status.ToString()
    $opError = [string]$res.AdditionalErrorMessage
    Wait-NotInTransition $mgr
  }
} elseif ($action -eq 'stop') {
  if ($mgr.TetheringOperationalState.ToString() -ne 'Off') {
    $res = Await-WinRt ($mgr.StopTetheringAsync()) $resultType
    $opStatus = $res.Status.ToString()
    $opError = [string]$res.AdditionalErrorMessage
    Wait-NotInTransition $mgr
  }
}

$currentCfg = $mgr.GetCurrentAccessPointConfiguration()
@{
  ok = ($opStatus -eq 'Success')
  opStatus = $opStatus
  capability = $capability
  error = $opError
  operationalState = $mgr.TetheringOperationalState.ToString()
  ssid = [string]$currentCfg.Ssid
  passphrase = [string]$currentCfg.Passphrase
  clientCount = [int]$mgr.ClientCount
  maxClientCount = [int]$mgr.MaxClientCount
} | ConvertTo-Json -Compress
`;

interface RawPsResult {
  ok?: boolean;
  opStatus?: string;
  capability?: string;
  error?: string;
  operationalState?: string;
  ssid?: string;
  passphrase?: string;
  clientCount?: number;
  maxClientCount?: number;
}

function formatWinRtFailure(res: RawPsResult): string {
  if (res.error) return res.error;
  switch (res.opStatus) {
    case 'WiFiDeviceOff':
      return 'Windows Wi-Fi adapter is turned OFF. Turn on Wi-Fi on your PC first.';
    case 'DisabledByHardwareLimitation':
      return 'This Windows PC Wi-Fi adapter does not support Mobile Hotspot.';
    case 'DisabledByGroupPolicy':
      return 'Windows Mobile Hotspot is disabled by system policy.';
    case 'OperationInProgress':
      return 'Windows Mobile Hotspot is busy switching state. Please try again in a moment.';
    case 'NetworkLimitedConnectivity':
      return 'Selected network has limited connectivity for sharing.';
    default:
      if (res.capability && res.capability !== 'Enabled' && res.capability !== 'Unknown') {
        return `Windows Hotspot unavailable (${res.capability}).`;
      }
      return `Windows Mobile Hotspot returned ${res.opStatus || 'an error'}.`;
  }
}

export function detectLocalNetworkUrls(port: number): {
  hotspotIp: string | null;
  lanUrls: string[];
} {
  const interfaces = os.networkInterfaces();
  const candidates: { ip: string; priority: number }[] = [];

  for (const [ifaceName, addrs] of Object.entries(interfaces)) {
    if (!addrs) continue;
    for (const addr of addrs) {
      if (addr.family !== 'IPv4' || addr.internal) continue;
      const ip = addr.address;
      let priority = 3;
      if (ip === '192.168.137.1' || ip.startsWith('192.168.137.')) {
        priority = 0; // Windows Mobile Hotspot ICS default gateway
      } else if (/wi-fi direct|hotspot|local area connection\*/i.test(ifaceName)) {
        priority = 1;
      } else if (ip.startsWith('192.168.') || ip.startsWith('10.')) {
        priority = 2;
      }
      candidates.push({ ip, priority });
    }
  }

  candidates.sort((a, b) => a.priority - b.priority);
  const uniqueIps = Array.from(new Set(candidates.map((c) => c.ip)));
  const hotspotIp = uniqueIps.find((ip) => ip.startsWith('192.168.137.')) ?? uniqueIps[0] ?? null;
  const lanUrls = uniqueIps.map((ip) => `http://${ip}:${port}`);
  return { hotspotIp, lanUrls };
}

export function validateHotspotCredentials(
  ssid: unknown,
  password: unknown
): { ok: true; ssid: string; password: string } | { ok: false; error: string } {
  if (typeof ssid !== 'string') {
    return { ok: false, error: 'Hotspot network name (SSID) is required.' };
  }
  const cleanSsid = ssid.trim();
  if (cleanSsid.length < 1 || cleanSsid.length > 32) {
    return { ok: false, error: 'Hotspot name (SSID) must be 1 to 32 characters.' };
  }
  if (/[\x00-\x1f\x7f]/.test(cleanSsid)) {
    return { ok: false, error: 'Hotspot name cannot contain control characters.' };
  }

  if (typeof password !== 'string') {
    return { ok: false, error: 'Wi-Fi password is required.' };
  }
  if (password.length < 8 || password.length > 63) {
    return {
      ok: false,
      error: 'Windows Mobile Hotspot requires a Wi-Fi password between 8 and 63 characters.',
    };
  }
  if (/[\x00-\x1f\x7f]/.test(password)) {
    return { ok: false, error: 'Wi-Fi password cannot contain control characters.' };
  }

  return { ok: true, ssid: cleanSsid, password };
}

function resolveWindowsPowerShellExe(): string {
  const winDir = process.env.SystemRoot || process.env.WINDIR || 'C:\\Windows';
  const sysnative = path.join(winDir, 'Sysnative', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  if (fs.existsSync(sysnative)) return sysnative;
  const sys32 = path.join(winDir, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  if (fs.existsSync(sys32)) return sys32;
  return 'powershell.exe';
}

async function runWindowsPowerShell(
  action: 'status' | 'start' | 'stop' | 'configure',
  options?: { ssid?: string; password?: string; startAfter?: boolean }
): Promise<RawPsResult> {
  const tempScriptPath = path.join(
    os.tmpdir(),
    `simple-rush-hotspot-${process.pid}-${crypto.randomBytes(6).toString('hex')}.ps1`
  );
  await fs.promises.writeFile(tempScriptPath, WINRT_HOTSPOT_PS, 'utf8');

  try {
    const { stdout } = await execFileAsync(
      resolveWindowsPowerShellExe(),
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', tempScriptPath],
      {
        timeout: 30000,
        windowsHide: true,
        env: {
          ...process.env,
          HOTSPOT_ACTION: action,
          HOTSPOT_SSID: options?.ssid ?? '',
          HOTSPOT_PASS: options?.password ?? '',
          HOTSPOT_START_AFTER: options?.startAfter ? '1' : '0',
        },
      }
    );

    const trimmed = stdout.trim();
    if (!trimmed) {
      throw new Error('PowerShell returned an empty response.');
    }
    const lastLine = trimmed.split(/\r?\n/).pop() || trimmed;
    return JSON.parse(lastLine) as RawPsResult;
  } finally {
    fs.promises.unlink(tempScriptPath).catch(() => {});
  }
}

function mapOperationalState(
  raw?: string
): WindowsHotspotStatus['operationalState'] {
  if (raw === 'On' || raw === 'Off' || raw === 'InTransition') return raw;
  return 'Unknown';
}

export async function getWindowsHotspotStatus(fallback: {
  enabled: boolean;
  ssid: string;
  password: string;
  port: number;
}): Promise<WindowsHotspotStatus> {
  const netInfo = detectLocalNetworkUrls(fallback.port);
  if (process.platform !== 'win32') {
    return {
      supported: false,
      platform: process.platform,
      operationalState: 'Simulated',
      enabled: fallback.enabled,
      ssid: fallback.ssid,
      password: fallback.password,
      clientCount: 0,
      maxClientCount: 8,
      hotspotIp: netInfo.hotspotIp,
      lanUrls: netInfo.lanUrls,
      message:
        'Cloud preview is running on Linux and cannot reach your Windows PC directly. Start the Local Windows Hotspot Bridge or run the app on Windows.',
    };
  }

  try {
    const res = await runWindowsPowerShell('status');
    const state = mapOperationalState(res.operationalState);
    return {
      supported: true,
      platform: process.platform,
      operationalState: state,
      enabled: state === 'On',
      ssid: res.ssid || fallback.ssid,
      password: res.passphrase || fallback.password,
      clientCount: typeof res.clientCount === 'number' ? res.clientCount : 0,
      maxClientCount: typeof res.maxClientCount === 'number' ? res.maxClientCount : 8,
      hotspotIp: netInfo.hotspotIp,
      lanUrls: netInfo.lanUrls,
      message: res.ok === false ? formatWinRtFailure(res) : undefined,
    };
  } catch (err) {
    return {
      supported: false,
      platform: process.platform,
      operationalState: 'Unknown',
      enabled: fallback.enabled,
      ssid: fallback.ssid,
      password: fallback.password,
      clientCount: 0,
      maxClientCount: 8,
      hotspotIp: netInfo.hotspotIp,
      lanUrls: netInfo.lanUrls,
      message: err instanceof Error ? err.message : 'Could not query Windows Mobile Hotspot.',
    };
  }
}

export async function setWindowsHotspotPower(
  enabled: boolean,
  fallback: { ssid: string; password: string; port: number }
): Promise<{ ok: boolean; status: WindowsHotspotStatus; error?: string }> {
  const netInfo = detectLocalNetworkUrls(fallback.port);
  if (process.platform !== 'win32') {
    return {
      ok: false,
      error:
        'Cloud server is running on Linux, not your Windows PC. Connect the Local Windows Hotspot Bridge or run the app on Windows to control Windows Mobile Hotspot.',
      status: {
        supported: false,
        platform: process.platform,
        operationalState: 'Simulated',
        enabled,
        ssid: fallback.ssid,
        password: fallback.password,
        clientCount: 0,
        maxClientCount: 8,
        hotspotIp: netInfo.hotspotIp,
        lanUrls: netInfo.lanUrls,
        message:
          'Cloud preview cannot directly change your Windows PC Mobile Hotspot. Use the Local Windows Hotspot Bridge below.',
      },
    };
  }

  try {
    const res = await runWindowsPowerShell(enabled ? 'start' : 'stop');
    const postNet = detectLocalNetworkUrls(fallback.port);
    const state = mapOperationalState(res.operationalState);
    const errorMsg = res.ok === false ? formatWinRtFailure(res) : undefined;
    return {
      ok: res.ok !== false,
      error: errorMsg,
      status: {
        supported: true,
        platform: process.platform,
        operationalState: state,
        enabled: state === 'On',
        ssid: res.ssid || fallback.ssid,
        password: res.passphrase || fallback.password,
        clientCount: typeof res.clientCount === 'number' ? res.clientCount : 0,
        maxClientCount: typeof res.maxClientCount === 'number' ? res.maxClientCount : 8,
        hotspotIp: postNet.hotspotIp,
        lanUrls: postNet.lanUrls,
        message: errorMsg,
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to toggle Windows Mobile Hotspot.';
    return {
      ok: false,
      error: msg,
      status: {
        supported: true,
        platform: process.platform,
        operationalState: 'Unknown',
        enabled: !enabled,
        ssid: fallback.ssid,
        password: fallback.password,
        clientCount: 0,
        maxClientCount: 8,
        hotspotIp: netInfo.hotspotIp,
        lanUrls: netInfo.lanUrls,
        message: msg,
      },
    };
  }
}

export async function configureWindowsHotspot(params: {
  ssid: string;
  password: string;
  enabled?: boolean;
  port: number;
  currentFallback?: { ssid: string; password: string; enabled: boolean };
}): Promise<{ ok: boolean; status: WindowsHotspotStatus; error?: string }> {
  const safeFallback = params.currentFallback ?? {
    ssid: params.ssid,
    password: params.password,
    enabled: Boolean(params.enabled),
  };

  const valid = validateHotspotCredentials(params.ssid, params.password);
  if (!valid.ok) {
    const current = await getWindowsHotspotStatus({
      enabled: safeFallback.enabled,
      ssid: safeFallback.ssid,
      password: safeFallback.password,
      port: params.port,
    });
    return { ok: false, error: valid.error, status: current };
  }

  const netInfo = detectLocalNetworkUrls(params.port);
  if (process.platform !== 'win32') {
    return {
      ok: false,
      error:
        'Cloud server is running on Linux, not your Windows PC. Connect the Local Windows Hotspot Bridge or run the app on Windows to apply changes to Windows Mobile Hotspot.',
      status: {
        supported: false,
        platform: process.platform,
        operationalState: 'Simulated',
        enabled: params.enabled ?? safeFallback.enabled,
        ssid: valid.ssid,
        password: valid.password,
        clientCount: 0,
        maxClientCount: 8,
        hotspotIp: netInfo.hotspotIp,
        lanUrls: netInfo.lanUrls,
        message:
          'Saved for QR display, but Windows Mobile Hotspot was not changed because this server is in Linux cloud preview.',
      },
    };
  }

  try {
    const res = await runWindowsPowerShell('configure', {
      ssid: valid.ssid,
      password: valid.password,
      startAfter: params.enabled === true,
    });
    const postNet = detectLocalNetworkUrls(params.port);

    if (res.ok === false) {
      const state = mapOperationalState(res.operationalState);
      const errMsg = formatWinRtFailure(res);
      return {
        ok: false,
        error: errMsg,
        status: {
          supported: true,
          platform: process.platform,
          operationalState: state,
          enabled: state === 'On',
          ssid: res.ssid || safeFallback.ssid,
          password: res.passphrase || safeFallback.password,
          clientCount: typeof res.clientCount === 'number' ? res.clientCount : 0,
          maxClientCount: typeof res.maxClientCount === 'number' ? res.maxClientCount : 8,
          hotspotIp: postNet.hotspotIp,
          lanUrls: postNet.lanUrls,
          message: errMsg,
        },
      };
    }

    if (params.enabled === false && res.operationalState === 'On') {
      return setWindowsHotspotPower(false, {
        ssid: res.ssid || valid.ssid,
        password: res.passphrase || valid.password,
        port: params.port,
      });
    }

    const state = mapOperationalState(res.operationalState);
    return {
      ok: true,
      status: {
        supported: true,
        platform: process.platform,
        operationalState: state,
        enabled: state === 'On',
        ssid: res.ssid || valid.ssid,
        password: res.passphrase || valid.password,
        clientCount: typeof res.clientCount === 'number' ? res.clientCount : 0,
        maxClientCount: typeof res.maxClientCount === 'number' ? res.maxClientCount : 8,
        hotspotIp: postNet.hotspotIp,
        lanUrls: postNet.lanUrls,
      },
    };
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : 'Failed to configure Windows Mobile Hotspot.';
    return {
      ok: false,
      error: msg,
      status: {
        supported: true,
        platform: process.platform,
        operationalState: 'Unknown',
        enabled: safeFallback.enabled,
        ssid: safeFallback.ssid,
        password: safeFallback.password,
        clientCount: 0,
        maxClientCount: 8,
        hotspotIp: netInfo.hotspotIp,
        lanUrls: netInfo.lanUrls,
        message: msg,
      },
    };
  }
}
