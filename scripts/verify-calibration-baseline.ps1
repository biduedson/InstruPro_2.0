# Runs against an isolated, disposable PostgreSQL instance.
$ErrorActionPreference = 'Stop'
$OutputEncoding = [Text.UTF8Encoding]::new($false)
$container = 'instrupro-calibration-' + [Guid]::NewGuid().ToString('N').Substring(0, 8)
$root = Split-Path -Parent $PSScriptRoot

function Invoke-Docker([string[]] $arguments) {
    docker @arguments
    if ($LASTEXITCODE -ne 0) { throw "Docker failed: $($arguments[0])." }
}

function Invoke-Database([string] $database, [string] $sql) {
    $sql | docker exec -i $container psql -X -q -v ON_ERROR_STOP=1 -U postgres -d $database
    if ($LASTEXITCODE -ne 0) { throw "SQL failed in $database." }
}

Invoke-Docker @('run', '--rm', '--detach', '--name', $container, '--env', 'POSTGRES_HOST_AUTH_METHOD=trust', '--network', 'none', 'postgres:16') | Out-Null
try {
    for ($attempt = 1; $attempt -le 30; $attempt++) {
        docker exec $container pg_isready -h 127.0.0.1 -U postgres -q
        if ($LASTEXITCODE -eq 0) { break }
        if ($attempt -eq 30) { throw 'Test PostgreSQL did not become ready.' }
        Start-Sleep -Seconds 1
    }
    Invoke-Database 'postgres' @'
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role;
CREATE DATABASE baseline;
CREATE DATABASE restored;
'@
    Invoke-Database 'baseline' @'
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
GRANT USAGE ON SCHEMA auth TO authenticated;
'@
    foreach ($version in @('20261206150500_initial_schema', '20261208180000_profile_roles')) {
        Invoke-Database 'baseline' ([IO.File]::ReadAllText((Join-Path $root "prisma/migrations/$version/migration.sql")))
    }

    $cases = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'calibration-baseline.sql'))
    Invoke-Database 'baseline' ("\set expected_result Aprovado" + [Environment]::NewLine + $cases)
    Write-Output 'Baseline verified: decision boundary, rejection, RLS and original retroactive behavior.'
    Invoke-Docker @('exec', $container, 'pg_dump', '-U', 'postgres', '-Fc', '-f', '/tmp/baseline.dump', 'baseline')
    Invoke-Docker @('exec', $container, 'pg_restore', '-U', 'postgres', '--exit-on-error', '-d', 'restored', '/tmp/baseline.dump')
    Invoke-Database 'restored' @'
DO $$ BEGIN
    IF (SELECT count(*) FROM public.calibrations) <> 3 THEN
        RAISE EXCEPTION 'Restored calibration count differs from baseline.';
    END IF;
END $$;
'@
    Write-Output 'Backup and restore verified against the synthetic records.'
    $migration = Join-Path $root 'prisma/migrations/20261210183000_order_calibration_by_execution_date/migration.sql'
    Invoke-Database 'restored' ([IO.File]::ReadAllText($migration))
    Invoke-Database 'restored' ("\set expected_result Reprovado" + [Environment]::NewLine + $cases)
    Write-Output 'Migration verified: older approval remains in history and newer rejection remains operational.'

    $registryMigration = Join-Path $root 'prisma/migrations/20261210193000_extend_instrument_registry/migration.sql'
    Invoke-Database 'restored' ([IO.File]::ReadAllText($registryMigration))
    $registryCases = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'instrument-registry.sql'))
    Invoke-Database 'restored' $registryCases
    Write-Output 'Instrument registry verified: legacy records, validation, persistence and owner isolation.'

    foreach ($version in @('20261210200000_track_instrument_events', '20261210201000_protect_profile_roles')) {
        Invoke-Database 'restored' ([IO.File]::ReadAllText((Join-Path $root "prisma/migrations/$version/migration.sql")))
    }
    foreach ($fixture in @('instrument-events.sql', 'calibration-chronology.sql')) {
        Invoke-Database 'restored' ([IO.File]::ReadAllText((Join-Path $PSScriptRoot $fixture)))
    }
    Write-Output 'Stage one verified: instrument history, role grants, retroactive rejection and same-day ordering.'

    $standardsMigration = Join-Path $root 'prisma/migrations/20261210210000_add_reference_standards/migration.sql'
    Invoke-Database 'restored' ([IO.File]::ReadAllText($standardsMigration))
    Invoke-Database 'restored' ([IO.File]::ReadAllText((Join-Path $PSScriptRoot 'reference-standards.sql')))
    Write-Output 'Reference standards verified: owner isolation, independent revisions and certificate grants.'

    $referenceMigration = Join-Path $root 'prisma/migrations/20261210220000_link_calibration_reference/migration.sql'
    Invoke-Database 'restored' ([IO.File]::ReadAllText($referenceMigration))
    Invoke-Database 'restored' ([IO.File]::ReadAllText((Join-Path $PSScriptRoot 'calibration-reference.sql')))
    Write-Output 'Calibration reference verified: validity, coverage, standard status, canonical history and legacy records.'

    $reviewMigration = Join-Path $root 'prisma/migrations/20261210223000_review_reference_certificates/migration.sql'
    Invoke-Database 'restored' ([IO.File]::ReadAllText($reviewMigration))
    Invoke-Database 'restored' ([IO.File]::ReadAllText((Join-Path $PSScriptRoot 'reference-certificate-review.sql')))
    Write-Output 'Reference review verified: authorization, immutable evidence and linked calibration impact.'

    $pdfMigration = Join-Path $root 'prisma/migrations/20261210230000_add_reference_certificate_pdfs/migration.sql'
    Invoke-Database 'restored' ([IO.File]::ReadAllText($pdfMigration))
    Invoke-Database 'restored' ([IO.File]::ReadAllText((Join-Path $PSScriptRoot 'reference-certificate-pdf.sql')))
    Write-Output 'Certificate PDFs verified: original bytes, size and signature, immutability and owner isolation.'

    $impactMigration = Join-Path $root 'prisma/migrations/20261210233000_track_reference_impact/migration.sql'
    Invoke-Database 'restored' ([IO.File]::ReadAllText($impactMigration))
    Invoke-Database 'restored' ([IO.File]::ReadAllText((Join-Path $PSScriptRoot 'reference-impact.sql')))
    Write-Output 'Impact reviews verified: owner isolation, administrator closure, evidence and immutable history.'

    $procedureMigration = Join-Path $root 'prisma/migrations/20261210234500_add_versioned_procedures/migration.sql'
    Invoke-Database 'restored' ([IO.File]::ReadAllText($procedureMigration))
    Invoke-Database 'restored' ([IO.File]::ReadAllText((Join-Path $PSScriptRoot 'procedure-revisions.sql')))
    Write-Output 'Procedures verified: draft lifecycle, publication, history and owner isolation.'

    $measurementMigration = Join-Path $root 'prisma/migrations/20261210235500_configure_procedure_measurements/migration.sql'
    Invoke-Database 'restored' ([IO.File]::ReadAllText($measurementMigration))
    Invoke-Database 'restored' ([IO.File]::ReadAllText((Join-Path $PSScriptRoot 'procedure-measurement-plan.sql')))
    Write-Output 'Procedure plans verified: validation, inheritance and preserved historical versions.'

    $uncertaintyMigration = Join-Path $root 'prisma/migrations/20261211000000_add_procedure_uncertainty_budget/migration.sql'
    Invoke-Database 'restored' ([IO.File]::ReadAllText($uncertaintyMigration))
    Invoke-Database 'restored' ([IO.File]::ReadAllText((Join-Path $PSScriptRoot 'procedure-uncertainty-budget.sql')))
    Write-Output 'Procedure uncertainty verified: canonical calculation, invalid inputs, inheritance and historical snapshots.'

    $electricalMigration = Join-Path $root 'prisma/migrations/20261211003000_add_electrical_quantities/migration.sql'
    Invoke-Database 'restored' ([IO.File]::ReadAllText($electricalMigration))
    $executionMigration = Join-Path $root 'prisma/migrations/20261211010000_execute_procedure_revisions/migration.sql'
    Invoke-Database 'restored' ([IO.File]::ReadAllText($executionMigration))
    Invoke-Database 'restored' ([IO.File]::ReadAllText((Join-Path $PSScriptRoot 'calibration-procedure-execution.sql')))
    Write-Output 'Procedure execution verified: exact reading grid, electrical quantity, linked evidence, owner isolation and legacy records.'

    $draftMigration = Join-Path $root 'prisma/migrations/20261211020000_add_calibration_execution_drafts/migration.sql'
    Invoke-Database 'restored' ([IO.File]::ReadAllText($draftMigration))
    Invoke-Database 'restored' ([IO.File]::ReadAllText((Join-Path $PSScriptRoot 'calibration-execution-drafts.sql')))
    Write-Output 'Execution drafts verified: isolation, version conflicts, atomic rollback, finalization and safe retries.'

    $deviceReviewMigration = Join-Path $root 'prisma/migrations/20261211030000_review_device_indications/migration.sql'
    Invoke-Database 'restored' ([IO.File]::ReadAllText($deviceReviewMigration))
    Invoke-Database 'restored' ([IO.File]::ReadAllText((Join-Path $PSScriptRoot 'device-reading-reviews.sql')))
    Write-Output 'Device reading review verified: normalization, owner scope, quality, deduplication, confirmation, rejection and final certificate evidence.'
} finally {
    docker stop --time 2 $container | Out-Null
}
