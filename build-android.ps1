#requires -Version 7.0
# Windows 上运行。首次构建为当前 Windows 帐户创建正式签名，后续更新复用同一证书。
[CmdletBinding(DefaultParameterSetName='Production')]
param(
    [Parameter(Mandatory, ParameterSetName='Production')][string]$AuthUrl,
    [Parameter(Mandatory, ParameterSetName='Demo')][switch]$LocalDemo,
    [switch]$CheckOnly,
    [string]$OutputDirectory,
    [string]$SdkRoot = (Join-Path $PSScriptRoot 'build/android-sdk'),
    [string]$SourceDirectory = (Join-Path $PSScriptRoot 'android/src')
)
$ErrorActionPreference = 'Stop'
if (-not $IsWindows) { throw '签名保护需要 Windows DPAPI。' }
$origin = $null
if ($LocalDemo) {
    # USB 调试时在电脑上运行 adb reverse tcp:18787 tcp:18787，监听地址保持为本机回环。
    $AuthUrl = 'http://127.0.0.1:18787'
} elseif ($AuthUrl -cnotmatch '^https://[a-z0-9.-]+(:[0-9]{1,5})?$' -or
    -not [Uri]::TryCreate($AuthUrl, [UriKind]::Absolute, [ref]$origin) -or
    $origin.Port -lt 1) { throw '请使用 -AuthUrl https://服务器域名，可带端口，请勿包含路径或结尾斜杠。' }
if (-not $OutputDirectory) {
    $OutputDirectory = Join-Path $PSScriptRoot ($LocalDemo ? '交付/本机联调 1.8' : '交付')
}

function Invoke-AndroidTool([string]$Executable, [string[]]$Arguments, [string]$SigningPassword) {
    $start = [Diagnostics.ProcessStartInfo]::new($Executable)
    $start.UseShellExecute = $false
    $start.CreateNoWindow = $true
    # Windows 版 aapt2 和 zipalign 对包含中文的绝对路径支持不完整。
    $start.WorkingDirectory = $PSScriptRoot
    foreach ($argument in $Arguments) {
        if ([IO.Path]::IsPathFullyQualified($argument)) {
            $argument = [IO.Path]::GetRelativePath($PSScriptRoot, $argument)
        }
        $start.ArgumentList.Add($argument)
    }
    # 仅在 keytool 或 apksigner 子进程中设置，避免口令进入参数、构建日志和父进程环境。
    if ($SigningPassword) { $start.Environment['NURSESEED_KEY_PASSWORD'] = $SigningPassword }
    $process = [Diagnostics.Process]::Start($start)
    try {
        $process.WaitForExit()
        if ($process.ExitCode) { throw "$([IO.Path]::GetFileName($Executable)) 执行失败，退出码 $($process.ExitCode)。" }
    } finally {
        $process.Dispose()
    }
}

function Protect-AndroidPackage([string]$Aligned, [string]$Signed) {
    $dir = Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'NurseSeedSigning'
    [IO.Directory]::CreateDirectory($dir) | Out-Null
    $store = Join-Path $dir 'nurseseed.p12'
    $protected = Join-Path $dir 'nurseseed.dpapi'
    $scope = [Security.Cryptography.DataProtectionScope]::CurrentUser
    $newKey = -not (Test-Path -LiteralPath $store)
    if ($newKey -eq (Test-Path -LiteralPath $protected)) {
        throw "签名文件不完整，请在原 Windows 帐户恢复 $dir 里的密钥及口令文件。"
    }
    if ($newKey) {
        $secret = [byte[]]::new(32)
        [Security.Cryptography.RandomNumberGenerator]::Fill($secret)
        $bytes = [Security.Cryptography.ProtectedData]::Protect($secret, $null, $scope)
        # 独占创建，禁止并发构建覆盖原有签名。
        $out = [IO.File]::Open($protected, [IO.FileMode]::CreateNew)
        try { $out.Write($bytes, 0, $bytes.Length) } finally { $out.Dispose() }
    } else {
        $secret = [Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($protected), $null, $scope)
    }
    try {
        $password = [Convert]::ToBase64String($secret)
        if ($newKey) {
            Invoke-AndroidTool $keytool @(
                '-J-Dfile.encoding=UTF-8', '-genkeypair', '-keystore', $store, '-storetype', 'PKCS12', '-alias', 'nurseseed',
                '-keyalg', 'RSA', '-keysize', '3072', '-validity', '15000', '-dname', 'CN=NurseSeed Studio',
                '-storepass:env', 'NURSESEED_KEY_PASSWORD', '-keypass:env', 'NURSESEED_KEY_PASSWORD', '-noprompt'
            ) $password
        }
        Invoke-AndroidTool $java @(
            '-jar', $apksigner, 'sign', '--ks', $store, '--ks-key-alias', 'nurseseed',
            '--ks-pass', 'env:NURSESEED_KEY_PASSWORD', '--key-pass', 'env:NURSESEED_KEY_PASSWORD',
            '--v4-signing-enabled', 'false', '--out', $Signed, $Aligned
        ) $password
    } finally {
        [Array]::Clear($secret, 0, $secret.Length)
        $password = $null
    }
}

$SdkRoot = (Resolve-Path -LiteralPath $SdkRoot).Path
$tools = Join-Path $SdkRoot 'android-15'
if (-not (Test-Path -LiteralPath $tools)) { $tools = Join-Path $SdkRoot 'build-tools/35.0.0' }
$androidJar = Join-Path $SdkRoot 'android-35/android.jar'
if (-not (Test-Path -LiteralPath $androidJar)) { $androidJar = Join-Path $SdkRoot 'platforms/android-35/android.jar' }
$jdk = Get-ChildItem -LiteralPath $SdkRoot -Directory -Filter 'jdk-17*' | Select-Object -First 1 -ExpandProperty FullName
if (-not $jdk) { $jdk = $env:JAVA_HOME }
if (-not $jdk) { throw '请将 JDK 17 解压到 SDK 目录或配置 JAVA_HOME。' }
$java = Join-Path $jdk 'bin/java.exe'
$javac = Join-Path $jdk 'bin/javac.exe'
$jar = Join-Path $jdk 'bin/jar.exe'
$keytool = Join-Path $jdk 'bin/keytool.exe'
$aapt = Join-Path $tools 'aapt2.exe'
$d8 = Join-Path $tools 'lib/d8.jar'
$zipalign = Join-Path $tools 'zipalign.exe'
$apksigner = Join-Path $tools 'lib/apksigner.jar'
foreach ($path in @($androidJar, $java, $javac, $jar, $keytool, $aapt, $d8, $zipalign, $apksigner)) {
    if (-not (Test-Path -LiteralPath $path -PathType Leaf)) { throw "缺少构建工具或平台文件 $path" }
}
$sources = @(Get-ChildItem -LiteralPath $SourceDirectory -Recurse -Filter '*.java' -File)
if ('MainActivity.java' -notin $sources.Name) { throw '找不到 MainActivity.java。' }

$buildRoot = Join-Path $PSScriptRoot 'build/android-package'
$work = Join-Path $buildRoot ([Guid]::NewGuid().ToString('N'))
foreach ($dir in @('assets/ui', 'assets/licenses', 'src/com/nurseseed/studio', 'classes', 'dex')) {
    [IO.Directory]::CreateDirectory((Join-Path $work $dir)) | Out-Null
}
$ui = Join-Path $work 'assets/ui'
$licenses = Join-Path $work 'assets/licenses'
# Package only explicitly selected files. Never copy a directory or a photo-* glob
# from a working tree that may also contain private imports or local experiments.
$photos = [xml][IO.File]::ReadAllText("$PSScriptRoot/src/DeckPhotos.props")
$photoNames = @($photos.Project.ItemGroup.DeckPhoto.Include)
if (-not $photoNames.Count -or ($photoNames -cnotmatch '^photo-[a-z0-9_-]+\.jpg$')) {
    throw 'Invalid presentation photo manifest.'
}
$uiFiles = @(
    'index.html','style.css','access.css','mobile.css','resources.css','search.css','deck-studio.css',
    'android.js','boot.js','catalog.js','core.js','data.js','evidence.js','imports.js','learn.js',
    'mobile.js','outputs.js','quality.js','research.js','resources.js','search.js','templates.js',
    'deck-content.js','deck-credits.js','deck-export.js','deck-figures.js','deck-render.js','deck-studio.js',
    'mark.svg','hero.svg','yixiao.png','buddy.png'
) + $photoNames
$vendors = @('lucide','jstat','jszip','pptxgenjs')
foreach ($file in $uiFiles) {
    $source = Get-Item -LiteralPath "$PSScriptRoot/src/ui/$file"
    if ($source.PSIsContainer -or $source.LinkType) { throw "界面资源必须是常规文件 $file" }
    Copy-Item -LiteralPath $source.FullName -Destination $ui
}
foreach ($lib in $vendors) {
    Copy-Item -LiteralPath "$PSScriptRoot/src/vendor/$lib.js" -Destination $ui
    Copy-Item -LiteralPath "$PSScriptRoot/src/vendor/$lib-LICENSE.txt" -Destination $licenses
}
Copy-Item -LiteralPath "$PSScriptRoot/docs/photo-sources.md" -Destination $licenses
$sharedLibrary = @('buddy-data.js','retrieval.js','clinical-library.js','clinical-more.js','clinical-scales.js','clinical-forms.js','clinical.js','library.js')
foreach ($item in $sharedLibrary) {
    Copy-Item -LiteralPath "$PSScriptRoot/nursebuddy/lib/$item" -Destination $ui
}
$html = [IO.File]::ReadAllText("$ui/index.html") -replace '<script\s+src="qa\.js"\s*>\s*</script>', ''
if ($html.Contains('qa.js') -or (Test-Path -LiteralPath "$ui/qa.js")) { throw '正式包不应包含 qa.js。' }
$utf8 = [Text.UTF8Encoding]::new($false)
[IO.File]::WriteAllText("$ui/index.html", $html, $utf8)
[IO.File]::WriteAllText("$work/assets/auth.txt", $AuthUrl, $utf8)

$mode = $LocalDemo ? 'true' : 'false'
[IO.File]::WriteAllText("$work/src/com/nurseseed/studio/BuildMode.java", @"
package com.nurseseed.studio;
final class BuildMode {
    static final boolean LOCAL_DEMO = $mode;
}
"@, $utf8)

$manifest = Join-Path $PSScriptRoot 'android/AndroidManifest.xml'
if ($LocalDemo) {
    # 只修改本次构建的清单，不改变源清单和 Java 类所在包。
    [xml]$demo = [IO.File]::ReadAllText($manifest)
    $ns = 'http://schemas.android.com/apk/res/android'
    $demo.manifest.package = 'com.nurseseed.studio.demo'
    $demo.manifest.application.SetAttribute('label', $ns, '护研智核联调') | Out-Null
    $demo.manifest.application.activity.SetAttribute('name', $ns, 'com.nurseseed.studio.MainActivity') | Out-Null
    $manifest = Join-Path $work 'AndroidManifest.xml'
    $demo.Save($manifest)
}
foreach ($resource in @('drawable/seed.xml','drawable/seed_background.xml','mipmap-anydpi-v26/launcher.xml',
                         'values-v27/colors.xml','values/app.xml','xml/data_extraction_rules.xml','xml/network_security_config.xml')) {
    $destination = Join-Path "$work/res" $resource
    [IO.Directory]::CreateDirectory((Split-Path -Parent $destination)) | Out-Null
    Copy-Item -LiteralPath "$PSScriptRoot/android/res/$resource" -Destination $destination
}
Invoke-AndroidTool $aapt @('compile', '--dir', "$work/res", '-o', "$work/res.zip")
Invoke-AndroidTool $aapt @(
    'link', '-I', $androidJar, '--manifest', $manifest, '--custom-package', 'com.nurseseed.studio',
    '--java', "$work/src", '-o', "$work/base.apk", "$work/res.zip"
)
$sourceFiles = @($sources.FullName) + @(Get-ChildItem -LiteralPath "$work/src" -Recurse -Filter '*.java' -File | Select-Object -ExpandProperty FullName)
Invoke-AndroidTool $javac (@(
    '-J-Dfile.encoding=UTF-8', '-encoding', 'UTF-8', '-source', '8', '-target', '8', '-Xlint:-options',
    '-classpath', $androidJar, '-d', "$work/classes"
) + $sourceFiles)
Invoke-AndroidTool $jar @('--create', '--file', "$work/classes.jar", '-C', "$work/classes", '.')
Invoke-AndroidTool $java @('-cp', $d8, 'com.android.tools.r8.D8', '--min-api', '26', '--lib', $androidJar, '--output', "$work/dex", "$work/classes.jar")
if (-not (Test-Path -LiteralPath "$work/dex/classes.dex")) { throw 'D8 未生成 classes.dex。' }
$apk = [IO.Compression.ZipFile]::Open("$work/base.apk", [IO.Compression.ZipArchiveMode]::Update)
try {
    # The Windows build of aapt2 can emit backslashes for nested -A assets.
    # AssetManager resolves paths with POSIX separators even when built on Windows.
    foreach ($asset in Get-ChildItem -LiteralPath "$work/assets" -Recurse -File) {
        $entry = [IO.Path]::GetRelativePath($work, $asset.FullName).Replace('\','/')
        [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($apk, $asset.FullName, $entry, [IO.Compression.CompressionLevel]::Optimal) | Out-Null
    }
    foreach ($dex in Get-ChildItem -LiteralPath "$work/dex" -Filter 'classes*.dex' -File) {
        [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($apk, $dex.FullName, $dex.Name, [IO.Compression.CompressionLevel]::NoCompression) | Out-Null
    }
} finally {
    $apk.Dispose()
}
Invoke-AndroidTool $zipalign @('-f', '4', "$work/base.apk", "$work/aligned.apk")
$candidate = "$work/aligned.apk"
if (-not $CheckOnly) {
    $candidate = "$work/signed.apk"
    Protect-AndroidPackage "$work/aligned.apk" $candidate
    Invoke-AndroidTool $java @('-jar', $apksigner, 'verify', '--verbose', '--print-certs', $candidate)
}
Invoke-AndroidTool $zipalign @('-c', '4', $candidate)
$check = [IO.Compression.ZipFile]::OpenRead($candidate)
try {
    if ($check.Entries.FullName.Where({$_.Contains('\')}).Count) {throw 'APK 中存在无法解析的路径。'}
    $expected = @('assets/auth.txt','assets/licenses/photo-sources.md') +
        @($sharedLibrary | ForEach-Object { "assets/ui/$_" }) +
        @($uiFiles | ForEach-Object { "assets/ui/$_" }) +
        @($vendors | ForEach-Object { "assets/ui/$_.js"; "assets/licenses/$_-LICENSE.txt" })
    $found = @($check.Entries.FullName.Where({ $_.StartsWith('assets/') }))
    if (Compare-Object -ReferenceObject $expected -DifferenceObject $found -CaseSensitive) {
        throw 'APK 静态资源与指定文件清单不符。'
    }
    foreach ($entry in @('classes.dex') + $expected +
       @([regex]::Matches($html, '(?:src|href)="([a-z0-9_.-]+)"') | ForEach-Object {'assets/ui/' + $_.Groups[1].Value})) {
        if (!$check.GetEntry($entry).Length) {throw "APK 缺失 $entry"}
    }
} finally { $check.Dispose() }
if ($CheckOnly) {
    Write-Output "Android 编译及 $($expected.Count) 项资源检查通过。未签名，未输出安装包。"
} else {
    New-Item -ItemType Directory -Force -Path $OutputDirectory | Out-Null
    $target = Join-Path $OutputDirectory ($LocalDemo ? '护研智核 本机联调.apk' : '护研智核 1.8.apk')
    Copy-Item -LiteralPath $candidate -Destination $target -Force
    Get-FileHash -Algorithm SHA256 -LiteralPath $target | Format-List
}
if ((Resolve-Path -LiteralPath $work).Path -eq $work -and (Split-Path -Parent $work) -eq $buildRoot) {
    Remove-Item -LiteralPath $work -Recurse -Force
}
