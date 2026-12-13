# Compile nursebuddy's WXML and WXSS locally using WeChat DevTools for Windows.
# Use -ToolsRoot to specify a custom directory containing the DevTools installation.
param([string] $ToolsRoot)

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $false
$roots = if ($ToolsRoot) { $ToolsRoot } else {
    foreach ($dir in ${env:ProgramFiles(x86)}, $env:ProgramFiles) {
        if ($dir) { Join-Path $dir 'Tencent\微信web开发者工具' }
    }
}
$compiler = foreach ($root in $roots) {
    $path = Join-Path $root 'resources\app.asar.unpacked\node_modules\wcc-exec'
    if ((Test-Path -LiteralPath "$path\wcc.exe") -and (Test-Path -LiteralPath "$path\wcsc.exe")) {
        $path
        break
    }
}
if (!$compiler) { throw 'Cannot find wcc.exe and wcsc.exe. Specify -ToolsRoot with your WeChat DevTools installation.' }

function Invoke-BuddyCompiler([string] $Name, [string[]] $Arguments) {
    # Windows PowerShell reports stderr from a native process as ErrorRecord objects.
    # Keep diagnostics short and discard the generated JavaScript after checking it.
    $ErrorActionPreference = 'Continue'
    $output = & (Join-Path $compiler "$Name.exe") @Arguments 2>&1
    $code = $LASTEXITCODE
    if ($code -ne 0 -or !$output) {
        $diagnostic = ($output | Select-Object -First 5) -join "`n"
        throw "$Name failed ($code). $($diagnostic.Substring(0, [Math]::Min(700, $diagnostic.Length)))"
    }
}

# The CLI expects forward slashes and project-relative paths, including the leading "./".
Push-Location -LiteralPath (Join-Path $PSScriptRoot '..\nursebuddy')
try {
    $config = Get-Content -LiteralPath 'app.json' -Raw -Encoding UTF8 | ConvertFrom-Json
    $templates = @()
    $styles = @()
    if (Test-Path -LiteralPath 'app.wxss') { $styles += './app.wxss' }
    foreach ($page in $config.pages) {
        if ($page -notmatch '^[a-zA-Z0-9_/-]+$') { throw "Unexpected page path: $page" }
        $templates += "./$page.wxml"
        $styles += "./$page.wxss"
    }
    if (!$templates) { throw 'No pages found in nursebuddy/app.json.' }
    foreach ($file in $templates + $styles) {
        if (!(Test-Path -LiteralPath $file -PathType Leaf)) { throw "Missing source: $file" }
    }
    Invoke-BuddyCompiler 'wcc' $templates
    Invoke-BuddyCompiler 'wcsc' (@('-lc', '-js', '-pc', $styles.Count) + $styles)
    Write-Output "PASS nursebuddy: $($templates.Count) WXML and $($styles.Count) WXSS compiled offline."
} finally {
    Pop-Location
}
