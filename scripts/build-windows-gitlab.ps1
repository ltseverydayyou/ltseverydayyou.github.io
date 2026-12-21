#requires -Version 5.1
$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$repo = Split-Path -Parent $PSScriptRoot
Set-Location $repo
$env:DOTNET_CLI_TELEMETRY_OPTOUT = "1"
$env:DOTNET_NOLOGO = "1"
$sdks = if (Get-Command dotnet.exe -ErrorAction SilentlyContinue) { (& dotnet.exe --list-sdks | Out-String) } else { "" }
if ($sdks -notmatch '(?m)^(8|9|1[0-9])\.') {
    $install = Join-Path $env:TEMP "hub-dotnet-install.ps1"
    $dotnetDir = Join-Path $env:TEMP "hub-dotnet"
    Invoke-WebRequest -UseBasicParsing -Uri "https://dot.net/v1/dotnet-install.ps1" -OutFile $install
    & $install -Channel 8.0 -InstallDir $dotnetDir -NoPath
    $env:PATH = "$dotnetDir;$env:PATH"
}
& dotnet.exe run --project tests/windows-update/UpdateChecks.csproj -c Release
if ($LASTEXITCODE -ne 0) { throw "Windows release parser checks failed." }

$assets = Join-Path $repo "windows\Assets"
New-Item -ItemType Directory -Path $assets -Force | Out-Null
$profile = Join-Path $assets "profile.png"
Invoke-WebRequest -UseBasicParsing -Uri "https://gitlab.com/uploads/-/system/user/avatar/22199783/avatar.png" -OutFile $profile
Add-Type -AssemblyName System.Drawing
Add-Type -TypeDefinition 'public static class HubIconNative { [System.Runtime.InteropServices.DllImport("user32.dll")] public static extern bool DestroyIcon(System.IntPtr value); }'
$image = [Drawing.Bitmap]::FromFile($profile)
$resized = New-Object Drawing.Bitmap 256,256
$graphics = [Drawing.Graphics]::FromImage($resized)
$handle = [IntPtr]::Zero
$icon = $null
$output = $null
try {
    $graphics.DrawImage($image, 0, 0, 256, 256)
    $handle = $resized.GetHicon()
    $icon = [Drawing.Icon]::FromHandle($handle)
    $output = [IO.File]::Create((Join-Path $assets "app.ico"))
    $icon.Save($output)
} finally {
    if ($output) { $output.Dispose() }
    if ($icon) { $icon.Dispose() }
    if ($handle -ne [IntPtr]::Zero) { [HubIconNative]::DestroyIcon($handle) | Out-Null }
    $graphics.Dispose()
    $resized.Dispose()
    $image.Dispose()
}

& dotnet.exe publish windows/ltseverydayyou.Hub.csproj -c Release -r win-x64 --self-contained true -p:PublishSingleFile=true -p:IncludeNativeLibrariesForSelfExtract=true -p:EnableCompressionInSingleFile=true -o dist/windows
if ($LASTEXITCODE -ne 0) { throw "Windows publish failed." }
$release = Join-Path $repo "dist\release"
New-Item -ItemType Directory -Path $release -Force | Out-Null
$exe = Join-Path $release "ltseverydayyou-Hub-Windows.exe"
Copy-Item -LiteralPath (Join-Path $repo "dist\windows\ltseverydayyou Hub.exe") -Destination $exe -Force
$bytes = [IO.File]::ReadAllBytes($exe)
if ($bytes.Length -lt 1000000 -or $bytes[0] -ne 0x4d -or $bytes[1] -ne 0x5a) { throw "The Windows release executable is invalid." }
if (-not [Diagnostics.FileVersionInfo]::GetVersionInfo($exe).ProductVersion.StartsWith("1.1.2")) { throw "The Windows release version is invalid." }
Get-Item -LiteralPath $exe | Select-Object Name, Length
Get-FileHash -LiteralPath $exe -Algorithm SHA256
