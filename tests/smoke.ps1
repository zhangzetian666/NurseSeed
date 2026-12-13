param([switch]$Online,[switch]$Published,[string]$ExePath)
$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot
if($ExePath){$exe=$ExePath}elseif(!$Published){
 dotnet build "$root/src/Studio.csproj" --configuration Release --nologo
 if($LASTEXITCODE){throw 'Build failed'}
 $exe="$root/src/bin/Release/net10.0-windows/win-x64/护研智核.exe"
}else{$exe="$root/交付/护研智核 1.2.exe"}
$opts=@('--self-test')
if($Online){$opts+='--network-test'}
$proc=Start-Process -FilePath $exe -ArgumentList $opts -WindowStyle Hidden -PassThru
if(!$proc.WaitForExit(240000)){throw 'Test timeout'}
$out=Get-ChildItem $env:TEMP -Directory -Filter 'NurseSeed-QA-*' | Sort-Object CreationTime -Descending | Select-Object -First 1
Write-Output $out.FullName
Get-Content -LiteralPath (Join-Path $out.FullName 'qa.log')
if($proc.ExitCode -ne 0){throw "Windows smoke test returned $($proc.ExitCode)"}
if($Online){
 $report=Get-Content -LiteralPath (Join-Path $out.FullName 'qa.log') -Raw
 foreach($pattern in @('PubMed [1-9]','Europe PMC (title pressure injury preview )?[1-9]','OpenAlex author 李小妹 preview [1-9]','Crossref match true')){
  if($report -notmatch $pattern){throw "No successful response for $pattern"}
 }
}
dotnet run --project "$root/tests/OfficeCheck" -- $out.FullName "$root/nursebuddy/resources"
if($LASTEXITCODE){throw 'Invalid Office files'}
