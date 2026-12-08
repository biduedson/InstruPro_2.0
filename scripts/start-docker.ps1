$ErrorActionPreference = "Stop"

$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
Set-Location -LiteralPath $projectRoot

$envFile = Join-Path $projectRoot ".env"

Write-Host "Preparando .env local sem exibir chaves..."
& node (Join-Path $PSScriptRoot "prepare-docker-env.mjs")

if ($LASTEXITCODE -ne 0) {
  throw "Falha ao preparar a configuração local."
}

Write-Host "Construindo a aplicação e iniciando os serviços do Compose..."
& docker compose --env-file $envFile up --build --detach

if ($LASTEXITCODE -ne 0) {
  exit $LASTEXITCODE
}

& docker compose --env-file $envFile ps
