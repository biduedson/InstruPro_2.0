$ErrorActionPreference = "Stop"

$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
Set-Location -LiteralPath $projectRoot

$envFile = Join-Path $projectRoot ".env"
$exampleFile = Join-Path $projectRoot ".env.example"

if (-not (Test-Path -LiteralPath $envFile)) {
  Copy-Item -LiteralPath $exampleFile -Destination $envFile
}

Write-Host "Iniciando Supabase local no Docker..."
$startOutput = & npx supabase start
$startExitCode = $LASTEXITCODE

if ($startExitCode -ne 0) {
  $startOutput | ForEach-Object { Write-Output $_ }
  exit $startExitCode
}

$startOutput |
  Where-Object { $_ -notmatch '"(SECRET_KEY|JWT_SECRET|SERVICE_ROLE_KEY|S3_PROTOCOL_ACCESS_KEY_SECRET)"' } |
  ForEach-Object { Write-Output $_ }

$statusLines = & npx supabase status -o env

if ($LASTEXITCODE -ne 0) {
  exit $LASTEXITCODE
}

$publishableKeyLine = $statusLines |
  Where-Object { $_ -match "^(PUBLISHABLE_KEY|ANON_KEY|SUPA_ANON_KEY)=" } |
  Select-Object -First 1

if (-not $publishableKeyLine) {
  throw "O Supabase local nao retornou a chave publica."
}

$publishableKey = ($publishableKeyLine -split "=", 2)[1].Trim().Trim('"')

if ([string]::IsNullOrWhiteSpace($publishableKey)) {
  throw "O Supabase local retornou uma chave publica vazia."
}

$managedValues = [ordered]@{
  DATABASE_URL = "postgresql://postgres:postgres@127.0.0.1:55322/postgres?schema=public"
  DATABASE_URL_DOCKER = "postgresql://postgres:postgres@host.docker.internal:55322/postgres?schema=public"
  NEXT_PUBLIC_SITE_URL = "http://localhost:3000"
  NEXT_PUBLIC_SUPABASE_URL = "http://localhost:55321"
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = $publishableKey
  SUPABASE_INTERNAL_URL = ""
}

$lines = [System.IO.File]::ReadAllLines($envFile)

foreach ($name in $managedValues.Keys) {
  $updatedLines = New-Object "System.Collections.Generic.List[string]"
  $found = $false

  foreach ($line in $lines) {
    if ($line -match "^\s*$([regex]::Escape($name))\s*=") {
      $updatedLines.Add("$name=`"$($managedValues[$name])`"")
      $found = $true
    } else {
      $updatedLines.Add($line)
    }
  }

  if (-not $found) {
    $updatedLines.Add("$name=`"$($managedValues[$name])`"")
  }

  $lines = $updatedLines.ToArray()
}

[System.IO.File]::WriteAllLines(
  $envFile,
  $lines,
  [System.Text.UTF8Encoding]::new($false)
)

Write-Host "Configuracao local preparada. Iniciando migracao e aplicacao..."
& docker compose --env-file $envFile up --build --detach

if ($LASTEXITCODE -ne 0) {
  exit $LASTEXITCODE
}

& docker compose --env-file $envFile ps
