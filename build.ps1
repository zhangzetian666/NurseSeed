param([string]$OutputDirectory=(Join-Path $PSScriptRoot '交付'))
$ErrorActionPreference='Stop'
$project=Join-Path $PSScriptRoot 'src/Studio.csproj'
$staging=Join-Path $PSScriptRoot 'build/release'
dotnet restore $project --locked-mode
if($LASTEXITCODE){throw 'Restore failed.'}
dotnet publish $project --configuration Release --runtime win-x64 --self-contained true --no-restore --output $staging -p:DebugType=embedded -p:PublishSingleFile=true
if($LASTEXITCODE){throw 'Publish failed.'}
$notices=Join-Path $OutputDirectory 'Licenses'
New-Item -ItemType Directory -Path $notices -Force | Out-Null
$exe=Join-Path $OutputDirectory '护研智核 1.1.exe'
Copy-Item -LiteralPath (Join-Path $staging '护研智核.exe') -Destination $exe -Force
Copy-Item -Path "$PSScriptRoot/src/vendor/*-LICENSE.txt" -Destination $notices -Force
$packages=if($env:NUGET_PACKAGES){$env:NUGET_PACKAGES}else{Join-Path $env:USERPROFILE '.nuget/packages'}
$deps=Get-Content -LiteralPath "$PSScriptRoot/src/bin/Release/net10.0-windows/win-x64/护研智核.deps.json" -Raw -Encoding utf8 | ConvertFrom-Json
foreach($item in $deps.libraries.PSObject.Properties.Name){
    if($item -match '^runtimepack\.(Microsoft\.(NETCore|WindowsDesktop)\.App\.Runtime\.win-x64)/(.*)$'){
        $name=$Matches[1];$version=$Matches[3]
        Get-ChildItem -Path "$packages/$name/$version/*" -Include 'LICENSE*','THIRD-PARTY-NOTICES*' -File | ForEach-Object {Copy-Item -LiteralPath $_.FullName -Destination (Join-Path $notices "$name-$($_.Name)") -Force}
    }
}
Copy-Item -LiteralPath "$PSScriptRoot/src/ui/buddy.png" -Destination (Join-Path $OutputDirectory 'nursebuddy-资料网页码.png') -Force
Get-Item -LiteralPath $exe | Select-Object Name,Length
Get-FileHash -Algorithm SHA256 -LiteralPath $exe | Format-List
