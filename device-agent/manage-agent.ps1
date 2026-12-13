#requires -Version 5.1
[CmdletBinding()]
param(
    [Parameter(Mandatory)][ValidateSet('Install', 'Status', 'Run', 'Rollback', 'Uninstall')][string]$Action,
    [string]$PackagePath,
    [ValidatePattern('^[a-fA-F0-9]{64}$')][string]$PublisherSha256,
    [hashtable]$AgentOptions = @{}
)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
if (!$env:LOCALAPPDATA -or ![IO.Path]::IsPathRooted($env:LOCALAPPDATA)) { throw 'LOCALAPPDATA is unavailable.' }
$root = Join-Path $env:LOCALAPPDATA 'CalibSys\DeviceBridge'
$versions = Join-Path $root 'versions'
$stateFile = Join-Path $root 'active.json'
$packageFiles = @('agent.ps1', 'release.json', 'release.sig', 'publisher.json')
$versionPattern = '\A(0|[1-9][0-9]{0,8})\.(0|[1-9][0-9]{0,8})\.(0|[1-9][0-9]{0,8})\z'

function Read-PackageFile([string]$Folder, [string]$Name) {
    $file = Get-Item -LiteralPath (Join-Path $Folder $Name)
    if ($file.PSIsContainer -or $file.Length -lt 1 -or $file.Length -gt 1048576) { throw "Invalid file: $Name" }
    ,([IO.File]::ReadAllBytes($file.FullName))
}

function Get-Sha256([byte[]]$Bytes) {
    $sha = [Security.Cryptography.SHA256]::Create()
    try { [BitConverter]::ToString($sha.ComputeHash($Bytes)).Replace('-', '').ToLowerInvariant() } finally { $sha.Dispose() }
}

function Get-VersionPath([string]$Name) {
    if ($Name -cnotmatch $versionPattern) { throw 'Invalid installed version.' }
    Join-Path $versions $Name
}

function Read-VerifiedPackage([string]$Folder, [string]$TrustedPublisher) {
    $publisherBytes = Read-PackageFile $Folder 'publisher.json'
    if ((Get-Sha256 $publisherBytes) -ne $TrustedPublisher) { throw 'Publisher fingerprint mismatch.' }
    $publisher = [Text.Encoding]::UTF8.GetString($publisherBytes) | ConvertFrom-Json
    $parameters = New-Object Security.Cryptography.RSAParameters
    $parameters.Modulus = [Convert]::FromBase64String($publisher.modulus)
    $parameters.Exponent = [Convert]::FromBase64String($publisher.exponent)
    $manifestBytes = Read-PackageFile $Folder 'release.json'
    $signature = Read-PackageFile $Folder 'release.sig'
    $rsa = [Security.Cryptography.RSA]::Create()
    try {
        $rsa.ImportParameters($parameters)
        if ($rsa.KeySize -lt 3072 -or !$rsa.VerifyData($manifestBytes, $signature,
            [Security.Cryptography.HashAlgorithmName]::SHA256, [Security.Cryptography.RSASignaturePadding]::Pkcs1)) {
            throw 'Invalid release signature.'
        }
    } finally { $rsa.Dispose() }

    $manifest = [Text.Encoding]::UTF8.GetString($manifestBytes) | ConvertFrom-Json
    if ($manifest.format -ne 1 -or $manifest.product -cne 'calibsys-device-agent' -or
        $manifest.version -cnotmatch $versionPattern -or $manifest.commit -cnotmatch '\A[a-f0-9]{40}\z') {
        throw 'Invalid release manifest.'
    }
    $script = Read-PackageFile $Folder 'agent.ps1'
    if ((Get-Sha256 $script) -cne $manifest.sha256) { throw 'Agent checksum mismatch.' }
    [pscustomobject]@{ manifest = $manifest; script = $script; publisher = $publisherBytes; release = $manifestBytes; signature = $signature }
}

function Read-ActivePackage($State, [string]$VersionToRead) {
    $folder = Get-VersionPath $VersionToRead
    $package = Read-VerifiedPackage $folder $State.publisherSha256
    if ($package.manifest.version -cne $VersionToRead) { throw 'Installed version does not match its signed manifest.' }
    $package
}

function Write-ActiveState($State) {
    $tempFile = Join-Path $root ('active-' + [guid]::NewGuid() + '.tmp')
    try {
        [IO.File]::WriteAllText($tempFile, ($State | ConvertTo-Json -Compress), [Text.Encoding]::UTF8)
        if ([IO.File]::Exists($stateFile)) {
            [IO.File]::Replace($tempFile, $stateFile, [NullString]::Value)
        } else {
            [IO.File]::Move($tempFile, $stateFile)
        }
    } finally {
        if ([IO.File]::Exists($tempFile)) { [IO.File]::Delete($tempFile) }
    }
}

function Remove-ManagedPackage([string]$Folder) {
    if (!(Test-Path -LiteralPath $Folder -PathType Container)) { return }
    $directory = Get-Item -LiteralPath $Folder
    if ($directory.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Refusing to remove a directory link.' }
    foreach ($name in $packageFiles) {
        $file = Join-Path $Folder $name
        if ([IO.File]::Exists($file)) { [IO.File]::Delete($file) }
    }
    if (@([IO.Directory]::EnumerateFileSystemEntries($Folder)).Count -eq 0) { [IO.Directory]::Delete($Folder) }
}

function Install-DeviceAgent($State) {
    if (!$PackagePath) { throw 'Provide PackagePath.' }
    $pin = $PublisherSha256
    if ($State) {
        if ($pin -and $pin -ne $State.publisherSha256) { throw 'The installed publisher cannot change during an update.' }
        $pin = $State.publisherSha256
    }
    if (!$pin) { throw 'Provide the publisher SHA-256 fingerprint from your release administrator.' }
    $package = Read-VerifiedPackage (Resolve-Path -LiteralPath $PackagePath).ProviderPath $pin
    $release = $package.manifest
    $target = Get-VersionPath $release.version
    if ($State -and ([version]$release.version -lt [version]$State.active)) { throw 'Use Rollback to recover the previous version.' }

    [void][IO.Directory]::CreateDirectory($versions)
    if (Test-Path -LiteralPath $target) {
        $installed = Read-VerifiedPackage $target $pin
        if ((Get-Sha256 $package.release) -cne (Get-Sha256 $installed.release)) { throw 'This version already has a different release.' }
    } else {
        $staging = Join-Path $root ('staging-' + [guid]::NewGuid())
        [void][IO.Directory]::CreateDirectory($staging)
        try {
            [IO.File]::WriteAllBytes((Join-Path $staging 'agent.ps1'), $package.script)
            [IO.File]::WriteAllBytes((Join-Path $staging 'release.json'), $package.release)
            [IO.File]::WriteAllBytes((Join-Path $staging 'release.sig'), $package.signature)
            [IO.File]::WriteAllBytes((Join-Path $staging 'publisher.json'), $package.publisher)
            [IO.Directory]::Move($staging, $target)
        } finally { Remove-ManagedPackage $staging }
    }

    if (!$State -or $State.active -ne $release.version) {
        $previous = if ($State) { $State.active } else { $null }
        Write-ActiveState @{ active = $release.version; previous = $previous; publisherSha256 = $pin.ToLowerInvariant() }
    }
    $release | ConvertTo-Json -Compress
}

$lockName = 'Local\CalibSys.DeviceBridge.' + (Get-Sha256 ([Text.Encoding]::UTF8.GetBytes($root.ToUpperInvariant())))
$mutex = New-Object Threading.Mutex($false, $lockName)
$locked = $false
try {
    try { $locked = $mutex.WaitOne(15000) } catch [Threading.AbandonedMutexException] { $locked = $true }
    if (!$locked) { throw 'Another Device Bridge operation is active.' }
    $state = if ($Action -ne 'Uninstall' -and [IO.File]::Exists($stateFile)) {
        Get-Content -LiteralPath $stateFile -Raw -Encoding UTF8 | ConvertFrom-Json
    }
    if ($state -and $state.publisherSha256 -cnotmatch '\A[a-f0-9]{64}\z') { throw 'Invalid publisher in local state.' }
    switch ($Action) {
        'Install' { Install-DeviceAgent $state }
        'Status' {
            if (!$state) { '{"installed":false}'; break }
            $package = Read-ActivePackage $state $state.active
            [pscustomobject]@{ installed = $true; version = $state.active; previous = $state.previous; commit = $package.manifest.commit } |
                ConvertTo-Json -Compress
        }
        'Run' {
            if (!$state) { throw 'Install the agent first.' }
            $null = Read-ActivePackage $state $state.active
            & (Join-Path (Get-VersionPath $state.active) 'agent.ps1') @AgentOptions
        }
        'Rollback' {
            if (!$state -or !$state.previous) { throw 'No previous version is available.' }
            $null = Read-ActivePackage $state $state.previous
            Write-ActiveState @{ active = $state.previous; previous = $state.active; publisherSha256 = $state.publisherSha256 }
        }
        'Uninstall' {
            if ([IO.File]::Exists($stateFile)) { [IO.File]::Delete($stateFile) }
            if (Test-Path -LiteralPath $versions -PathType Container) {
                foreach ($folder in Get-ChildItem -LiteralPath $versions -Directory) {
                    if ($folder.Name -cmatch $versionPattern) { Remove-ManagedPackage $folder.FullName }
                }
            }
            if (Test-Path -LiteralPath $root -PathType Container) {
                foreach ($folder in Get-ChildItem -LiteralPath $root -Directory -Filter 'staging-*') {
                    if ($folder.Name -cmatch '\Astaging-[0-9a-f-]{36}\z') { Remove-ManagedPackage $folder.FullName }
                }
            }
        }
    }
} finally {
    if ($locked) { $mutex.ReleaseMutex() }
    $mutex.Dispose()
}
