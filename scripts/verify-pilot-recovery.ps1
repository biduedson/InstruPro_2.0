#requires -Version 5.1
[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$OutputEncoding = [Text.UTF8Encoding]::new($false)
$root = Split-Path -Parent $PSScriptRoot
$image = 'supabase/postgres:17.6.1.136'
$database = 'instrupro_pilot'
$runId = [Guid]::NewGuid().ToString('N')
$archive = Join-Path ([IO.Path]::GetTempPath()) "instrupro-pilot-$runId.dump"
$started = [Collections.Generic.List[string]]::new()

function Invoke-Docker([string[]]$Arguments) {
    docker @Arguments
    if ($LASTEXITCODE -ne 0) { throw "Docker failed: $($Arguments[0])." }
}

function Start-PilotDatabase([string]$Side) {
    $name = "instrupro-pilot-$runId-$Side"
    $id = Invoke-Docker @('run', '--rm', '--detach', '--name', $name, '--network', 'none',
        '--env', 'POSTGRES_HOST_AUTH_METHOD=trust', $image)
    $started.Add($id)
    for ($attempt = 0; $attempt -lt 60; $attempt++) {
        docker exec $id pg_isready -h 127.0.0.1 -p 5432 -U postgres -q
        if ($LASTEXITCODE -eq 0) {
            Invoke-Docker @('exec', $id, 'createdb', '-U', 'postgres', '-T', 'template0', $database)
            return $id
        }
        Start-Sleep -Seconds 1
    }
    throw "Pilot database did not become ready: $Side."
}

function Invoke-PilotSql([string]$Container, [string]$Sql, [string]$Context) {
    $Sql | docker exec -i $Container psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d $database
    if ($LASTEXITCODE -ne 0) { throw "SQL failed: $Context." }
}

function Invoke-PilotFixture([string]$Container, [string]$Name, [switch]$Persist) {
    $sql = [IO.File]::ReadAllText((Join-Path $PSScriptRoot $Name))
    if ($Persist) {
        if ($sql -cnotmatch 'ROLLBACK;\s*\z') { throw "Unexpected fixture ending: $Name." }
        $sql = $sql -creplace 'ROLLBACK;\s*\z', 'COMMIT;'
    }
    Invoke-PilotSql $Container $sql $Name
}

try {
    $source = Start-PilotDatabase 'source'
    Invoke-PilotSql $source @'
CREATE SCHEMA auth;
GRANT USAGE ON SCHEMA auth TO PUBLIC;
CREATE TABLE auth.users (id uuid PRIMARY KEY, email text, email_confirmed_at timestamptz);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
    SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
CREATE SCHEMA extensions;
'@ 'synthetic authentication'
    $migrations = @(Get-ChildItem -LiteralPath (Join-Path $root 'prisma/migrations') -Directory | Sort-Object Name)
    foreach ($migration in $migrations) {
        $sql = [IO.File]::ReadAllText((Join-Path $migration.FullName 'migration.sql'))
        Invoke-PilotSql $source $sql $migration.Name
    }

    $seedFiles = @('work-orders.sql', 'certificate-editions.sql', 'offline-calibration-drafts.sql')
    foreach ($file in $seedFiles) { Invoke-PilotFixture $source $file -Persist }
    Invoke-PilotSql $source @'
INSERT INTO auth.users (id, email, email_confirmed_at)
  SELECT id, id || '@example.test', statement_timestamp() FROM public.profiles;
'@ 'synthetic account records'
    $snapshotSql = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'pilot-recovery-snapshot.sql'))
    $before = Invoke-PilotSql $source $snapshotSql 'snapshot before backup'
    $counts = $before | ConvertFrom-Json
    foreach ($key in @('calibrations', 'editions', 'attachments', 'audit_events', 'offline_receipts')) {
        if ($counts.$key -lt 1) { throw "The pilot fixture has no rows for $key." }
    }

    Invoke-Docker @('exec', $source, 'pg_dump', '-U', 'postgres', '-Fc', '-f', '/tmp/pilot.dump', $database)
    Invoke-Docker @('cp', "${source}:/tmp/pilot.dump", $archive) | Out-Null
    $backupHash = (Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash
    $archiveSize = (Get-Item -LiteralPath $archive).Length

    # Simulate a write after the recovery point and loss of the source.
    Invoke-PilotSql $source "INSERT INTO public.profiles (id, display_name) VALUES ('defa0170-0000-4000-8000-000000000001', 'after-backup');" 'post-backup write'
    Invoke-Docker @('stop', '--time', '2', $source) | Out-Null
    [void]$started.Remove($source)

    $recoveryTime = [Diagnostics.Stopwatch]::StartNew()
    $target = Start-PilotDatabase 'restore'
    if ((Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash -cne $backupHash) { throw 'Backup hash changed.' }
    Invoke-Docker @('cp', $archive, "${target}:/tmp/pilot.dump") | Out-Null
    Invoke-Docker @('exec', $target, 'pg_restore', '-U', 'postgres', '--exit-on-error', '--single-transaction',
        '-d', $database, '/tmp/pilot.dump')
    $after = Invoke-PilotSql $target $snapshotSql 'restored snapshot'
    if ($after -cne $before) { throw 'Restored data, attachment bytes or sequence differ from the backup point.' }
    $recoveryTime.Stop()

    # Exercising the restored schema also checks it can resume normal writes.
    $checks = @('pilot-recovery-access.sql', 'work-orders.sql', 'certificate-verification.sql', 'offline-calibration-drafts.sql',
        'integration-api.sql', 'calibration-alerts.sql', 'reference-certificate-pdf.sql')
    foreach ($file in $checks) { Invoke-PilotFixture $target $file }
    Write-Output ([pscustomobject]@{
        databaseImage = $image
        migrations = $migrations.Count
        committedFixtures = $seedFiles.Count
        postRestoreChecks = $checks.Count
        restoredAuthUsers = $counts.auth_users
        restoredCalibrations = $counts.calibrations
        restoredCertificateEditions = $counts.editions
        restoredAttachments = $counts.attachments
        restoredAuditEvents = $counts.audit_events
        restoredOfflineReceipts = $counts.offline_receipts
        archiveBytes = $archiveSize
        recoverySeconds = [Math]::Round($recoveryTime.Elapsed.TotalSeconds, 1)
        snapshotMatched = $true
    } | ConvertTo-Json)
} finally {
    foreach ($id in $started) { docker stop --time 2 $id | Out-Null }
    if ([IO.File]::Exists($archive)) { [IO.File]::Delete($archive) }
}
