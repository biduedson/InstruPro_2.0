$ErrorActionPreference = "Stop"

$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
Set-Location -LiteralPath $projectRoot

$envFile = Join-Path $projectRoot ".env"

& docker compose --env-file $envFile down

if ($LASTEXITCODE -ne 0) {
  exit $LASTEXITCODE
}

Write-Host "Containers stopped; the db_data volume was preserved."
