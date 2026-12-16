$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$tempDir = Join-Path $projectRoot '.tmp'
$browserDir = Join-Path $projectRoot '.browsers'
[IO.Directory]::CreateDirectory($tempDir) | Out-Null
[IO.Directory]::CreateDirectory($browserDir) | Out-Null
$env:TEMP = $tempDir
$env:TMP = $tempDir
$env:npm_config_cache = Join-Path $projectRoot '.npm-cache'
$env:PLAYWRIGHT_BROWSERS_PATH = $browserDir
$localNode = Join-Path $projectRoot 'node_modules\node\bin'
if (Test-Path (Join-Path $localNode 'node.exe')) {
 $env:PATH = $localNode + [IO.Path]::PathSeparator + $env:PATH
}