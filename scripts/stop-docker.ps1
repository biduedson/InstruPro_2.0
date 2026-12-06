$ErrorActionPreference = "Stop"

$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
Set-Location -LiteralPath $projectRoot

$envFile = Join-Path $projectRoot ".env"

& docker compose --env-file $envFile down

if ($LASTEXITCODE -ne 0) {
  exit $LASTEXITCODE
}

& npx supabase stop

if ($LASTEXITCODE -ne 0) {
  exit $LASTEXITCODE
}
