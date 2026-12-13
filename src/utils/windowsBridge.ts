import { WindowsHotspotStatus } from '../types/rushId';

const BRIDGE_URL = 'http://127.0.0.1:38450';
const BRIDGE_TOKEN_STORAGE_KEY = 'simple_rush_id_windows_bridge_token_v1';

export function getOrCreateBridgeToken(): string {
  try {
    const existing = localStorage.getItem(BRIDGE_TOKEN_STORAGE_KEY);
    if (existing && /^[a-f0-9]{32}$/.test(existing)) {
      return existing;
    }
  } catch {
    // ignore
  }
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  const token = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  try {
    localStorage.setItem(BRIDGE_TOKEN_STORAGE_KEY, token);
  } catch {
    // ignore
  }
  return token;
}

function sanitizeAllowedOrigin(origin: string): string {
  return /^https?:\/\/[^\s"'<>]+$/i.test(origin) ? origin : 'http://localhost:3000';
}

/**
 * Generates a self-contained polyglot .bat file that extracts the embedded
 * PowerShell WinRT listener to %TEMP% and runs it with -File.
 * This avoids cmd.exe's 8,191-character command-line limit that breaks -EncodedCommand.
 */
export function buildWindowsBridgeBatchFile(): string {
  const token = getOrCreateBridgeToken();
  const origin =
    typeof window !== 'undefined'
      ? sanitizeAllowedOrigin(window.location.origin)
      : 'http://localhost:3000';

  const psLines = [
    "$ErrorActionPreference = 'Stop'",
    'Add-Type -AssemblyName System.Runtime.WindowsRuntime',
    '',
    `$ExpectedToken = '${token}'`,
    `$AllowedOrigin = '${origin}'`,
    '$Port = 38450',
    '',
    '$asTaskGeneric = @([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {',
    "  $_.Name -eq 'AsTask' -and",
    '  $_.IsGenericMethod -and',
    '  $_.GetParameters().Count -eq 1 -and',
    "  $_.GetParameters()[0].ParameterType.Name -like 'IAsyncOperation*' -and",
    "  $_.GetParameters()[0].ParameterType.Name -notlike '*Progress*'",
    '})[0]',
    '',
    'function Await-WinRt([object]$WinRtTask, [Type]$ResultType) {',
    '  $asTask = $asTaskGeneric.MakeGenericMethod($ResultType)',
    '  $netTask = $asTask.Invoke($null, @($WinRtTask))',
    '  $netTask.Wait(-1) | Out-Null',
    '  return $netTask.Result',
    '}',
    '',
    'function Wait-NotInTransition($mgr) {',
    '  for ($i = 0; $i -lt 20; $i++) {',
    "    if ($mgr.TetheringOperationalState.ToString() -ne 'InTransition') { break }",
    '    Start-Sleep -Milliseconds 300',
    '  }',
    '}',
    '',
    '$netInfoType = [Windows.Networking.Connectivity.NetworkInformation, Windows.Networking.Connectivity, ContentType = WindowsRuntime]',
    '$tetherType = [Windows.Networking.NetworkOperators.NetworkOperatorTetheringManager, Windows.Networking.NetworkOperators, ContentType = WindowsRuntime]',
    '$resultType = [Windows.Networking.NetworkOperators.NetworkOperatorTetheringOperationResult, Windows.Networking.NetworkOperators, ContentType = WindowsRuntime]',
    '',
    'function Select-TetheringProfile {',
    '  $internetProfile = $netInfoType::GetInternetConnectionProfile()',
    '  if ($null -ne $internetProfile) {',
    '    try {',
    "      if ($tetherType::GetTetheringCapabilityFromConnectionProfile($internetProfile).ToString() -eq 'Enabled') {",
    '        return $internetProfile',
    '      }',
    '    } catch {}',
    '  }',
    '  $profiles = $netInfoType::GetConnectionProfiles()',
    '  foreach ($p in $profiles) {',
    '    try {',
    "      if ($tetherType::GetTetheringCapabilityFromConnectionProfile($p).ToString() -eq 'Enabled') {",
    '        return $p',
    '      }',
    '    } catch {}',
    '  }',
    '  if ($null -ne $internetProfile) { return $internetProfile }',
    '  foreach ($p in $profiles) {',
    "    if ($p.GetNetworkConnectivityLevel().ToString() -ne 'None') { return $p }",
    '  }',
    '  if ($profiles.Count -gt 0) { return $profiles[0] }',
    '  return $null',
    '}',
    '',
    'function Get-LanUrls {',
    '  try {',
    '    $ips = @(Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |',
    "      Where-Object { $_.IPAddress -ne '127.0.0.1' -and $_.IPAddress -notlike '169.254.*' } |",
    "      Sort-Object { if ($_.IPAddress -like '192.168.137.*') { 0 } elseif ($_.IPAddress -like '192.168.*') { 1 } else { 2 } } |",
    '      Select-Object -ExpandProperty IPAddress -Unique)',
    "    $hotspotIp = ($ips | Where-Object { $_ -like '192.168.137.*' } | Select-Object -First 1)",
    '    if (-not $hotspotIp -and $ips.Count -gt 0) { $hotspotIp = $ips[0] }',
    '    $urls = @()',
    '    foreach ($ip in $ips) { $urls += "http://$($ip):3000" }',
    '    return @{ hotspotIp = $hotspotIp; lanUrls = @($urls) }',
    '  } catch {',
    '    return @{ hotspotIp = $null; lanUrls = @() }',
    '  }',
    '}',
    '',
    'function Format-OpError([string]$statusText, [string]$extra) {',
    '  if ($extra) { return $extra }',
    '  switch ($statusText) {',
    "    'WiFiDeviceOff' { return 'Windows Wi-Fi adapter is turned OFF. Turn on Wi-Fi on your PC first.' }",
    "    'DisabledByHardwareLimitation' { return 'This Windows PC Wi-Fi adapter does not support Mobile Hotspot.' }",
    "    'DisabledByGroupPolicy' { return 'Windows Mobile Hotspot is disabled by system policy.' }",
    "    'OperationInProgress' { return 'Windows Mobile Hotspot is busy switching. Please try again.' }",
    "    'NetworkLimitedConnectivity' { return 'Selected network has limited connectivity for sharing.' }",
    '    default { return ("Windows Mobile Hotspot returned " + $statusText + ".") }',
    '  }',
    '}',
    '',
    'function Get-HotspotPayload([bool]$ok, [string]$errMsg) {',
    '  $profile = Select-TetheringProfile',
    '  $net = Get-LanUrls',
    '  if ($null -eq $profile) {',
    '    return @{',
    '      ok = $false',
    "      error = 'No active Windows network connection profile found for Mobile Hotspot.'",
    '      status = @{',
    '        supported = $true',
    "        platform = 'win32-bridge'",
    "        operationalState = 'Unknown'",
    '        enabled = $false',
    "        ssid = ''",
    "        password = ''",
    '        clientCount = 0',
    '        maxClientCount = 8',
    '        hotspotIp = $net.hotspotIp',
    '        lanUrls = @($net.lanUrls)',
    "        message = 'No active Windows network connection profile found for Mobile Hotspot.'",
    '      }',
    '    }',
    '  }',
    '  $mgr = $tetherType::CreateFromConnectionProfile($profile)',
    '  $cfg = $mgr.GetCurrentAccessPointConfiguration()',
    '  $state = $mgr.TetheringOperationalState.ToString()',
    '  return @{',
    '    ok = $ok',
    '    error = $errMsg',
    '    status = @{',
    '      supported = $true',
    "      platform = 'win32-bridge'",
    '      operationalState = $state',
    "      enabled = ($state -eq 'On')",
    '      ssid = [string]$cfg.Ssid',
    '      password = [string]$cfg.Passphrase',
    '      clientCount = [int]$mgr.ClientCount',
    '      maxClientCount = [int]$mgr.MaxClientCount',
    '      hotspotIp = $net.hotspotIp',
    '      lanUrls = @($net.lanUrls)',
    '      message = $errMsg',
    '    }',
    '  }',
    '}',
    '',
    '$listener = New-Object System.Net.HttpListener',
    '$listener.Prefixes.Add("http://127.0.0.1:$($Port)/")',
    'try {',
    '  $listener.Start()',
    '} catch {',
    '  Write-Host ("Could not listen on port " + $Port + ". Another bridge window may already be running.") -ForegroundColor Red',
    '  Write-Host $_.Exception.Message -ForegroundColor DarkYellow',
    '  exit 1',
    '}',
    '',
    'Write-Host "==========================================================" -ForegroundColor Cyan',
    'Write-Host " Simple Rush ID Print - Windows Mobile Hotspot Bridge" -ForegroundColor Cyan',
    'Write-Host " Listening on http://127.0.0.1:$($Port)" -ForegroundColor Green',
    'Write-Host " Keep this window open while controlling Hotspot from browser." -ForegroundColor Yellow',
    'Write-Host "==========================================================" -ForegroundColor Cyan',
    '',
    '$initInfo = Get-HotspotPayload $true ""',
    'if ($initInfo.status.ssid) {',
    '  Write-Host (" Current Windows Hotspot: " + $initInfo.status.ssid + " (" + $initInfo.status.operationalState + ")") -ForegroundColor White',
    '}',
    '',
    'while ($listener.IsListening) {',
    '  $res = $null',
    '  try {',
    '    $ctx = $listener.GetContext()',
    '    $req = $ctx.Request',
    '    $res = $ctx.Response',
    '',
    "    $reqOrigin = $req.Headers['Origin']",
    "    if ($reqOrigin -eq $AllowedOrigin -or $reqOrigin -eq 'http://localhost:3000' -or $reqOrigin -eq 'http://127.0.0.1:3000') {",
    "      $res.Headers.Add('Access-Control-Allow-Origin', $reqOrigin)",
    '    } else {',
    "      $res.Headers.Add('Access-Control-Allow-Origin', $AllowedOrigin)",
    '    }',
    "    $res.Headers.Add('Vary', 'Origin')",
    "    $res.Headers.Add('Access-Control-Allow-Private-Network', 'true')",
    "    $res.Headers.Add('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')",
    "    $res.Headers.Add('Access-Control-Allow-Headers', 'Content-Type, X-Bridge-Token')",
    '',
    "    if ($req.HttpMethod -eq 'OPTIONS') {",
    '      $res.StatusCode = 204',
    '      $res.Close()',
    '      continue',
    '    }',
    '',
    "    if ($req.Headers['X-Bridge-Token'] -ne $ExpectedToken) {",
    '      $res.StatusCode = 403',
    '      $bytes = [System.Text.Encoding]::UTF8.GetBytes(\'{"ok":false,"error":"Bridge token mismatch. Download a fresh bridge script from the app."}\')',
    "      $res.ContentType = 'application/json; charset=utf-8'",
    '      $res.ContentLength64 = $bytes.Length',
    '      $res.OutputStream.Write($bytes, 0, $bytes.Length)',
    '      $res.Close()',
    '      continue',
    '    }',
    '',
    "    $path = $req.Url.AbsolutePath.TrimEnd('/')",
    "    $bodyText = ''",
    '    if ($req.HasEntityBody) {',
    '      $reader = New-Object System.IO.StreamReader($req.InputStream, [System.Text.Encoding]::UTF8)',
    '      $bodyText = $reader.ReadToEnd()',
    '      $reader.Close()',
    '    }',
    '    $body = if ($bodyText) { $bodyText | ConvertFrom-Json } else { $null }',
    '',
    '    $code = 200',
    '    $payload = $null',
    '',
    "    if ($req.HttpMethod -eq 'GET' -and $path -eq '/status') {",
    "      $payload = Get-HotspotPayload $true ''",
    "    } elseif ($req.HttpMethod -eq 'POST' -and $path -eq '/power') {",
    '      $profile = Select-TetheringProfile',
    '      if ($null -eq $profile) {',
    '        $code = 422',
    "        $payload = Get-HotspotPayload $false 'No active Windows network connection profile.'",
    '      } else {',
    '        $mgr = $tetherType::CreateFromConnectionProfile($profile)',
    '        Wait-NotInTransition $mgr',
    '        $wantOn = [bool]$body.enabled',
    '        $opStatus = "Success"',
    '        $opExtra = ""',
    "        if ($wantOn -and $mgr.TetheringOperationalState.ToString() -ne 'On') {",
    '          $op = Await-WinRt ($mgr.StartTetheringAsync()) $resultType',
    '          $opStatus = $op.Status.ToString()',
    '          $opExtra = [string]$op.AdditionalErrorMessage',
    '          Wait-NotInTransition $mgr',
    "        } elseif (-not $wantOn -and $mgr.TetheringOperationalState.ToString() -ne 'Off') {",
    '          $op = Await-WinRt ($mgr.StopTetheringAsync()) $resultType',
    '          $opStatus = $op.Status.ToString()',
    '          $opExtra = [string]$op.AdditionalErrorMessage',
    '          Wait-NotInTransition $mgr',
    '        }',
    "        $ok = ($opStatus -eq 'Success')",
    "        $err = if ($ok) { '' } else { Format-OpError $opStatus $opExtra }",
    '        if (-not $ok) { $code = 422 }',
    '        Write-Host ("[" + (Get-Date -Format "HH:mm:ss") + "] Hotspot Power -> " + $(if ($wantOn) {"ON"} else {"OFF"}) + " (" + $opStatus + ")")',
    '        $payload = Get-HotspotPayload $ok $err',
    '      }',
    "    } elseif ($req.HttpMethod -eq 'POST' -and $path -eq '/config') {",
    '      $ssid = [string]$body.ssid',
    '      $pass = [string]$body.password',
    '      if ($ssid.Trim().Length -lt 1 -or $ssid.Trim().Length -gt 32 -or $pass.Length -lt 8 -or $pass.Length -gt 63) {',
    '        $code = 400',
    "        $payload = Get-HotspotPayload $false 'SSID must be 1-32 chars and password must be 8-63 chars.'",
    '      } else {',
    '        $profile = Select-TetheringProfile',
    '        if ($null -eq $profile) {',
    '          $code = 422',
    "          $payload = Get-HotspotPayload $false 'No active Windows network connection profile.'",
    '        } else {',
    '          $mgr = $tetherType::CreateFromConnectionProfile($profile)',
    '          Wait-NotInTransition $mgr',
    "          $wasOn = ($mgr.TetheringOperationalState.ToString() -eq 'On')",
    '          $ok = $true',
    "          $err = ''",
    '          if ($wasOn) {',
    '            $stopOp = Await-WinRt ($mgr.StopTetheringAsync()) $resultType',
    "            if ($stopOp.Status.ToString() -ne 'Success') {",
    '              $ok = $false',
    '              $err = Format-OpError $stopOp.Status.ToString() ([string]$stopOp.AdditionalErrorMessage)',
    '            } else {',
    '              Wait-NotInTransition $mgr',
    '              Start-Sleep -Milliseconds 600',
    '            }',
    '          }',
    '          if ($ok) {',
    '            $cfg = $mgr.GetCurrentAccessPointConfiguration()',
    '            $cfg.Ssid = $ssid.Trim()',
    '            $cfg.Passphrase = $pass',
    '            $cfgOp = Await-WinRt ($mgr.ConfigureAccessPointAsync($cfg)) $resultType',
    "            $ok = ($cfgOp.Status.ToString() -eq 'Success')",
    '            if (-not $ok) {',
    '              $err = Format-OpError $cfgOp.Status.ToString() ([string]$cfgOp.AdditionalErrorMessage)',
    '            } elseif ($wasOn -or ($null -ne $body.enabled -and [bool]$body.enabled)) {',
    '              Wait-NotInTransition $mgr',
    '              Start-Sleep -Milliseconds 400',
    '              $startOp = Await-WinRt ($mgr.StartTetheringAsync()) $resultType',
    "              $ok = ($startOp.Status.ToString() -eq 'Success')",
    '              if (-not $ok) {',
    '                $err = Format-OpError $startOp.Status.ToString() ([string]$startOp.AdditionalErrorMessage)',
    '              }',
    '              Wait-NotInTransition $mgr',
    '            }',
    '          }',
    '          if (-not $ok) { $code = 422 }',
    '          Write-Host ("[" + (Get-Date -Format "HH:mm:ss") + "] Hotspot Config -> SSID: " + $ssid.Trim() + " (ok=" + $ok + ") " + $err)',
    '          $payload = Get-HotspotPayload $ok $err',
    '        }',
    '      }',
    '    } else {',
    '      $code = 404',
    "      $payload = @{ ok = $false; error = 'Not found' }",
    '    }',
    '',
    '    $jsonOut = $payload | ConvertTo-Json -Depth 4 -Compress',
    '    $outBytes = [System.Text.Encoding]::UTF8.GetBytes($jsonOut)',
    '    $res.StatusCode = $code',
    "    $res.ContentType = 'application/json; charset=utf-8'",
    '    $res.ContentLength64 = $outBytes.Length',
    '    $res.OutputStream.Write($outBytes, 0, $outBytes.Length)',
    '    $res.Close()',
    '  } catch {',
    '    $msg = [string]$_.Exception.Message',
    '    Write-Host ("[ERROR] " + $msg) -ForegroundColor Red',
    '    if ($null -ne $res) {',
    '      try {',
    '        $res.StatusCode = 500',
    '        $errJson = @{ ok = $false; error = $msg } | ConvertTo-Json -Compress',
    '        $errBytes = [System.Text.Encoding]::UTF8.GetBytes($errJson)',
    "        $res.ContentType = 'application/json; charset=utf-8'",
    '        $res.ContentLength64 = $errBytes.Length',
    '        $res.OutputStream.Write($errBytes, 0, $errBytes.Length)',
    '        $res.Close()',
    '      } catch {}',
    '    }',
    '  }',
    '}',
  ];

  const batHeader = [
    '@echo off',
    'setlocal',
    'title Simple Rush ID Print - Windows Mobile Hotspot Bridge',
    'set "BAT_FILE=%~f0"',
    'set "PS_FILE=%TEMP%\\SimpleRushID-Hotspot-Bridge.ps1"',
    'echo Starting Windows Mobile Hotspot Bridge on http://127.0.0.1:38450 ...',
    'powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "$lines = Get-Content -LiteralPath $env:BAT_FILE -Encoding UTF8; $idx = [Array]::IndexOf($lines, \'::___PS_SCRIPT_BELOW___\'); if ($idx -lt 0) { throw \'Script marker missing\' }; $lines[($idx+1)..($lines.Length-1)] | Set-Content -LiteralPath $env:PS_FILE -Encoding UTF8"',
    'if errorlevel 1 (',
    '  echo Failed to extract bridge script. Please try re-downloading.',
    '  pause',
    '  exit /b 1',
    ')',
    'powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%PS_FILE%"',
    'echo.',
    'pause',
    'exit /b %ERRORLEVEL%',
    '::___PS_SCRIPT_BELOW___',
  ];

  return [...batHeader, ...psLines].join('\r\n') + '\r\n';
}

export function downloadWindowsBridgeBatchFile(): void {
  const content = buildWindowsBridgeBatchFile();
  const blob = new Blob([content], { type: 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'SimpleRushID-Hotspot-Bridge.bat';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

interface BridgeResponse {
  ok: boolean;
  error?: string;
  status?: WindowsHotspotStatus;
}

export async function probeWindowsBridge(): Promise<WindowsHotspotStatus | null> {
  const token = getOrCreateBridgeToken();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    const res = await fetch(`${BRIDGE_URL}/status`, {
      method: 'GET',
      headers: { 'X-Bridge-Token': token },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as BridgeResponse;
    return data?.status ?? null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function setWindowsBridgePower(
  enabled: boolean
): Promise<{ ok: boolean; status?: WindowsHotspotStatus; error?: string }> {
  const token = getOrCreateBridgeToken();
  const res = await fetch(`${BRIDGE_URL}/power`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Bridge-Token': token,
    },
    body: JSON.stringify({ enabled }),
  });
  const data = (await res.json()) as BridgeResponse;
  return { ok: Boolean(data?.ok), status: data?.status, error: data?.error };
}

export async function configureWindowsBridge(
  ssid: string,
  password: string,
  enabled?: boolean
): Promise<{ ok: boolean; status?: WindowsHotspotStatus; error?: string }> {
  const token = getOrCreateBridgeToken();
  const res = await fetch(`${BRIDGE_URL}/config`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Bridge-Token': token,
    },
    body: JSON.stringify({ ssid, password, enabled }),
  });
  const data = (await res.json()) as BridgeResponse;
  return { ok: Boolean(data?.ok), status: data?.status, error: data?.error };
}
