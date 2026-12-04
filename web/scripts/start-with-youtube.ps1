# Starts Surround Sound on this computer with full YouTube search turned on.
# The key is only held in this window's memory while it runs. It is never saved to a file.
param([switch]$SkipCheck, [int]$Port = 4174)

$ErrorActionPreference = 'Stop'
$web = Split-Path -Parent $PSScriptRoot

function Stop-WithMessage($text) {
  Write-Host ''
  Write-Host "  $text" -ForegroundColor Yellow
  Write-Host ''
  Read-Host '  Press Enter to close this window' | Out-Null
  exit 1
}

Write-Host ''
Write-Host '  Surround Sound - start with YouTube search' -ForegroundColor Green
Write-Host '  ------------------------------------------'
Write-Host ''

# Pop-up window that asks for the key (hidden as dots). Returns '' if cancelled, $null if no window could be shown.
function Read-KeyWindow {
  try {
    Add-Type -AssemblyName System.Windows.Forms, System.Drawing
    [System.Windows.Forms.Application]::EnableVisualStyles()
    $form = New-Object System.Windows.Forms.Form
    $form.Text = 'Surround Sound - YouTube search'
    $form.Size = New-Object System.Drawing.Size(480, 230)
    $form.StartPosition = 'CenterScreen'
    $form.FormBorderStyle = 'FixedDialog'
    $form.MaximizeBox = $false
    $form.MinimizeBox = $false
    $form.TopMost = $true
    $label = New-Object System.Windows.Forms.Label
    $label.Text = "Paste your YouTube API key below, then click Start.`n(Right-click > Paste, or Ctrl+V. It shows as dots.)"
    $label.Location = New-Object System.Drawing.Point(16, 16)
    $label.Size = New-Object System.Drawing.Size(440, 44)
    $box = New-Object System.Windows.Forms.TextBox
    $box.Location = New-Object System.Drawing.Point(16, 70)
    $box.Size = New-Object System.Drawing.Size(432, 24)
    $box.UseSystemPasswordChar = $true
    $start = New-Object System.Windows.Forms.Button
    $start.Text = 'Start'
    $start.Location = New-Object System.Drawing.Point(262, 120)
    $start.Size = New-Object System.Drawing.Size(90, 32)
    $start.DialogResult = [System.Windows.Forms.DialogResult]::OK
    $cancel = New-Object System.Windows.Forms.Button
    $cancel.Text = 'Cancel'
    $cancel.Location = New-Object System.Drawing.Point(358, 120)
    $cancel.Size = New-Object System.Drawing.Size(90, 32)
    $cancel.DialogResult = [System.Windows.Forms.DialogResult]::Cancel
    $form.Controls.AddRange(@($label, $box, $start, $cancel))
    $form.AcceptButton = $start
    $form.CancelButton = $cancel
    $form.Add_Shown({ $form.Activate(); $box.Focus() })
    $result = $form.ShowDialog()
    $text = $box.Text
    $form.Dispose()
    if ($result -eq [System.Windows.Forms.DialogResult]::OK) { return $text }
    return ''
  } catch {
    return $null
  }
}

# 1. Get the key (hidden while you paste it)
if (-not $env:YOUTUBE_API_KEY -and [Environment]::UserInteractive) {
  Write-Host '  A small window is asking for your key. Paste it there and click Start.'
  $fromWindow = Read-KeyWindow
  if ($fromWindow -eq '') { Stop-WithMessage 'Cancelled. Double-click the file again when you have your key.' }
  if ($fromWindow) { $env:YOUTUBE_API_KEY = $fromWindow.Trim().Trim('"').Trim("'") }
}
if (-not $env:YOUTUBE_API_KEY) {
  Write-Host '  Paste your YouTube API key and press Enter.'
  Write-Host '  (Right-click or Ctrl+V to paste. It shows as **** so nobody can read it.)'
  $secure = Read-Host '  Key' -AsSecureString
  $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  try { $key = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer) }
  finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer) }
  $key = $key.Trim().Trim('"').Trim("'")
  if (-not $key) { Stop-WithMessage 'No key was entered. Close this window and double-click the file again.' }
  $env:YOUTUBE_API_KEY = $key
}

# 2. Check the key with one tiny request (costs 1 of your 10,000 daily units)
if (-not $SkipCheck) {
  Write-Host ''
  Write-Host '  Checking the key with Google...'
  try {
    $uri = 'https://www.googleapis.com/youtube/v3/videos?part=id&id=QtXby3twMmI&key=' + [uri]::EscapeDataString($env:YOUTUBE_API_KEY)
    Invoke-RestMethod -Uri $uri -TimeoutSec 15 | Out-Null
    Write-Host '  The key works.' -ForegroundColor Green
  } catch {
    # Windows PowerShell 5.1 often leaves ErrorDetails empty, so read Google's reply directly.
    $status = 0
    $body = "$($_.ErrorDetails.Message)"
    $response = $_.Exception.Response
    if ($response) {
      $status = [int]$response.StatusCode
      if (-not $body) {
        try { $body = (New-Object IO.StreamReader($response.GetResponseStream())).ReadToEnd() } catch { }
      }
    }
    $detail = ''
    try { $detail = ($body | ConvertFrom-Json).error.message } catch { $detail = $body }
    if (-not $detail -and $status) { $detail = "HTTP $status" }
    if ($status -eq 400 -or $detail -match 'not valid|API key not valid|keyInvalid') {
      Stop-WithMessage 'Google says this key is not valid. Copy it again from Google Cloud > APIs & Services > Credentials and retry.'
    } elseif ($detail -match 'has not been used|disabled|accessNotConfigured|SERVICE_DISABLED') {
      Stop-WithMessage 'The key is fine, but YouTube Data API v3 is not enabled for its project yet. Enable it in Google Cloud > APIs & Services > Library, wait 2 minutes, then retry.'
    } elseif ($detail -match 'quota') {
      Stop-WithMessage 'Today''s free YouTube quota is used up. It resets at midnight Pacific time. Pasting links still works in the normal app.'
    } elseif ($detail -match 'restrict|blocked|referer|not authorized') {
      Stop-WithMessage "Google blocked this key because of its restrictions: $detail  Set Application restrictions to None and API restrictions to YouTube Data API v3."
    } elseif ($detail) {
      Stop-WithMessage "Google returned an error: $detail"
    } else {
      Write-Host '  Could not reach Google to check the key (no internet?). Starting anyway.' -ForegroundColor Yellow
    }
  }
}

# 3. Build the app if it has not been built yet
Set-Location $web
if (-not (Test-Path (Join-Path $web 'dist\client\index.html'))) {
  Write-Host ''
  Write-Host '  Building the app (first time only)...'
  & npm.cmd run build
  if ($LASTEXITCODE -ne 0) { Stop-WithMessage 'The build failed. Copy the red error text (not your key) and ask for help.' }
}

# 4. Use the next free port if this one is busy
while (Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue) { $Port++ }
$address = "http://localhost:$Port/"

# 5. Open the browser as soon as the app answers
Start-Job -ArgumentList $address -ScriptBlock {
  param($url)
  for ($i = 0; $i -lt 60; $i++) {
    try { Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 2 | Out-Null; Start-Process $url; break }
    catch { Start-Sleep -Milliseconds 500 }
  }
} | Out-Null

Write-Host ''
Write-Host "  Starting Surround Sound at $address" -ForegroundColor Green
Write-Host '  Your browser will open by itself. Go to the YouTube tab and search.'
Write-Host '  Keep this window open while you use the app. Close it (or press Ctrl+C) to stop.'
Write-Host ''
& npx.cmd vite preview --port $Port --strictPort
