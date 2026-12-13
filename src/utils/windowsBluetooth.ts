import { execFile } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { promisify } from 'util';
import { BluetoothSettings, WindowsBluetoothStatus } from '../types/rushId';

const execFileAsync = promisify(execFile);

export const DEFAULT_BLUETOOTH_SETTINGS: BluetoothSettings = {
  deviceName: '',
  receiveFolder: '',
  autoLaunchFsquirt: true,
  autoImportReceived: true,
};

export function normalizeBluetoothSettings(raw: unknown): BluetoothSettings {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const deviceName =
    typeof obj.deviceName === 'string'
      ? obj.deviceName.replace(/[\x00-\x1f\x7f]/g, '').trim().slice(0, 64)
      : '';
  const receiveFolder = sanitizeReceiveFolderPath(obj.receiveFolder);
  return {
    deviceName,
    receiveFolder,
    autoLaunchFsquirt:
      typeof obj.autoLaunchFsquirt === 'boolean' ? obj.autoLaunchFsquirt : true,
    autoImportReceived:
      typeof obj.autoImportReceived === 'boolean' ? obj.autoImportReceived : true,
  };
}

export function sanitizeReceiveFolderPath(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const cleaned = raw.replace(/[\x00-\x1f\x7f]/g, '').trim().slice(0, 260);
  if (!cleaned) return '';
  const resolved = path.resolve(cleaned);
  const lower = resolved.toLowerCase();
  if (
    lower === '/' ||
    /^[a-z]:\\?$/i.test(resolved) ||
    lower.startsWith('c:\\windows') ||
    lower.startsWith('/etc') ||
    lower.startsWith('/bin') ||
    lower.startsWith('/usr') ||
    lower.startsWith('/sys') ||
    lower.startsWith('/proc')
  ) {
    return '';
  }
  return resolved;
}

export function resolveEffectiveReceiveFolder(configuredFolder?: string, fallbackDataDir?: string): string {
  const safeConfigured = sanitizeReceiveFolderPath(configuredFolder);
  if (safeConfigured) {
    return safeConfigured;
  }
  const homeDownloads = path.join(os.homedir(), 'Downloads');
  if (fs.existsSync(homeDownloads)) {
    return path.join(homeDownloads, 'SimpleRushID-Bluetooth');
  }
  if (fallbackDataDir) {
    return path.join(path.resolve(fallbackDataDir), 'bluetooth-inbox');
  }
  return path.join(os.tmpdir(), 'SimpleRushID-Bluetooth');
}

function resolveWindowsPowerShellExe(): string {
  const winDir = process.env.SystemRoot || process.env.WINDIR || 'C:\\Windows';
  const sysnative = path.join(winDir, 'Sysnative', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  if (fs.existsSync(sysnative)) return sysnative;
  const sys32 = path.join(winDir, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  if (fs.existsSync(sys32)) return sys32;
  return 'powershell.exe';
}

const WIN_BLUETOOTH_STATUS_PS = `
$ErrorActionPreference = 'SilentlyContinue'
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
  $netTask.Wait(8000) | Out-Null
  return $netTask.Result
}

$radioState = 'Unknown'
$adapterPresent = $false

try {
  $radioType = [Windows.Devices.Radios.Radio, Windows.Devices.Radios, ContentType = WindowsRuntime]
  $radioListType = [System.Collections.Generic.IReadOnlyList[Windows.Devices.Radios.Radio]]
  $radios = Await-WinRt ($radioType::GetRadiosAsync()) $radioListType
  $btRadio = $null
  foreach ($r in $radios) {
    if ($r.Kind.ToString() -eq 'Bluetooth') {
      $btRadio = $r
      break
    }
  }
  if ($null -ne $btRadio) {
    $adapterPresent = $true
    if ($env:BT_ACTION -eq 'power-on' -or $env:BT_ACTION -eq 'power-off') {
      $targetState = if ($env:BT_ACTION -eq 'power-on') {
        [Windows.Devices.Radios.RadioState]::On
      } else {
        [Windows.Devices.Radios.RadioState]::Off
      }
      $accessType = [Windows.Devices.Radios.RadioAccessStatus]
      Await-WinRt ($btRadio.SetStateAsync($targetState)) $accessType | Out-Null
    }
    $radioState = $btRadio.State.ToString()
  }
} catch {}

$paired = @()
try {
  $devs = Get-PnpDevice -Class Bluetooth | Where-Object {
    $_.FriendlyName -and
    $_.FriendlyName -notmatch 'Bluetooth Radio|Enumerator|Transport|RFCOMM|Protocol|Avrcp'
  }
  foreach ($d in $devs) {
    if (-not ($paired | Where-Object { $_.name -eq $d.FriendlyName })) {
      $paired += @{
        name = [string]$d.FriendlyName
        connected = ($d.Status -eq 'OK')
      }
    }
  }
} catch {}

$fsquirtRunning = $false
try {
  $p = Get-Process -Name fsquirt -ErrorAction SilentlyContinue
  if ($p) { $fsquirtRunning = $true }
} catch {}

@{
  computerName = [string]$env:COMPUTERNAME
  adapterPresent = $adapterPresent -or ($paired.Count -gt 0)
  radioState = $radioState
  fsquirtActive = $fsquirtRunning
  pairedDevices = $paired
} | ConvertTo-Json -Compress
`;

interface RawBtPsResult {
  computerName?: string;
  adapterPresent?: boolean;
  radioState?: string;
  fsquirtActive?: boolean;
  pairedDevices?: Array<{ name?: string; connected?: boolean }>;
}

async function runWindowsBluetoothScript(
  action: 'status' | 'power-on' | 'power-off'
): Promise<RawBtPsResult> {
  const tempScriptPath = path.join(
    os.tmpdir(),
    `simple-rush-bt-${process.pid}-${crypto.randomBytes(6).toString('hex')}.ps1`
  );
  await fs.promises.writeFile(tempScriptPath, WIN_BLUETOOTH_STATUS_PS, 'utf8');
  try {
    const { stdout } = await execFileAsync(
      resolveWindowsPowerShellExe(),
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', tempScriptPath],
      {
        timeout: 15000,
        windowsHide: true,
        env: {
          ...process.env,
          BT_ACTION: action,
        },
      }
    );
    const trimmed = stdout.trim();
    if (!trimmed) return {};
    const lastLine = trimmed.split(/\r?\n/).pop() || trimmed;
    return JSON.parse(lastLine) as RawBtPsResult;
  } finally {
    fs.promises.unlink(tempScriptPath).catch(() => {});
  }
}

function mapRadioState(raw?: string): WindowsBluetoothStatus['radioState'] {
  if (raw === 'On' || raw === 'Off' || raw === 'Disabled') return raw;
  return 'Unknown';
}

export async function getWindowsBluetoothStatus(params: {
  deviceName?: string;
  receiveFolder: string;
  listening: boolean;
  receivedCount: number;
  lastReceivedName?: string;
}): Promise<WindowsBluetoothStatus> {
  const fallbackName = params.deviceName?.trim() || os.hostname() || 'SimpleRushID-PC';
  if (process.platform !== 'win32') {
    return {
      supported: false,
      platform: process.platform,
      adapterPresent: false,
      radioState: 'Simulated',
      deviceName: fallbackName,
      receiveFolder: params.receiveFolder,
      listening: params.listening,
      fsquirtActive: false,
      receivedCount: params.receivedCount,
      lastReceivedName: params.lastReceivedName,
      pairedDevices: [],
      message:
        'Cloud preview runs on Linux. Live Windows Bluetooth File Transfer (fsquirt) activates automatically inside the Windows Desktop App (.exe).',
    };
  }

  try {
    const raw = await runWindowsBluetoothScript('status');
    const pairedDevices = Array.isArray(raw.pairedDevices)
      ? raw.pairedDevices
          .filter((d) => typeof d?.name === 'string' && d.name.trim())
          .slice(0, 12)
          .map((d) => ({ name: String(d.name).trim(), connected: Boolean(d.connected) }))
      : [];
    return {
      supported: true,
      platform: process.platform,
      adapterPresent: Boolean(raw.adapterPresent),
      radioState: mapRadioState(raw.radioState),
      deviceName: params.deviceName?.trim() || raw.computerName || fallbackName,
      receiveFolder: params.receiveFolder,
      listening: params.listening,
      fsquirtActive: Boolean(raw.fsquirtActive),
      receivedCount: params.receivedCount,
      lastReceivedName: params.lastReceivedName,
      pairedDevices,
      message: !raw.adapterPresent
        ? 'No active Bluetooth adapter detected on this PC.'
        : undefined,
    };
  } catch (err) {
    return {
      supported: true,
      platform: process.platform,
      adapterPresent: false,
      radioState: 'Unknown',
      deviceName: fallbackName,
      receiveFolder: params.receiveFolder,
      listening: params.listening,
      fsquirtActive: false,
      receivedCount: params.receivedCount,
      lastReceivedName: params.lastReceivedName,
      pairedDevices: [],
      message: err instanceof Error ? err.message : 'Failed to inspect Windows Bluetooth.',
    };
  }
}

export async function setWindowsBluetoothPower(
  enabled: boolean,
  params: {
    deviceName?: string;
    receiveFolder: string;
    listening: boolean;
    receivedCount: number;
    lastReceivedName?: string;
  }
): Promise<{ ok: boolean; status: WindowsBluetoothStatus; error?: string }> {
  if (process.platform !== 'win32') {
    const status = await getWindowsBluetoothStatus(params);
    return {
      ok: false,
      status,
      error: 'Bluetooth radio control requires the Windows Desktop App (.exe).',
    };
  }

  try {
    await runWindowsBluetoothScript(enabled ? 'power-on' : 'power-off');
    const status = await getWindowsBluetoothStatus(params);
    const ok = enabled ? status.radioState === 'On' : status.radioState !== 'On';
    return {
      ok,
      status,
      error: ok
        ? undefined
        : 'Windows could not switch Bluetooth radio state. Use Windows Bluetooth Settings.',
    };
  } catch (err) {
    const status = await getWindowsBluetoothStatus(params);
    return {
      ok: false,
      status,
      error: err instanceof Error ? err.message : 'Failed to toggle Bluetooth radio.',
    };
  }
}

export function launchWindowsBluetoothReceiveWizard(): { launched: boolean; error?: string } {
  if (process.platform !== 'win32') {
    return { launched: false, error: 'fsquirt.exe is only available on Windows.' };
  }
  const winDir = process.env.SystemRoot || process.env.WINDIR || 'C:\\Windows';
  const candidates = [
    path.join(winDir, 'System32', 'fsquirt.exe'),
    path.join(winDir, 'Sysnative', 'fsquirt.exe'),
    'fsquirt.exe',
  ];
  const exePath = candidates.find((p) => p === 'fsquirt.exe' || fs.existsSync(p)) || 'fsquirt.exe';
  try {
    const child = execFile(exePath, ['-receive'], { windowsHide: false });
    child.unref?.();
    return { launched: true };
  } catch (err) {
    return {
      launched: false,
      error: err instanceof Error ? err.message : 'Could not launch Bluetooth File Transfer.',
    };
  }
}
