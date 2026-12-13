#requires -Version 5.1
[CmdletBinding(DefaultParameterSetName = 'Version')]
param(
    [Parameter(ParameterSetName = 'Version')][switch]$Version,
    [Parameter(Mandatory, ParameterSetName = 'Ports')][switch]$ListPorts,
    [Parameter(Mandatory, ParameterSetName = 'SelfTest')][switch]$SelfTest,
    [Parameter(Mandatory, ParameterSetName = 'Capture')][ValidatePattern('^COM[1-9][0-9]{0,3}$')][string]$PortName,
    [Parameter(ParameterSetName = 'Capture')][ValidateRange(250, 10000)][int]$TimeoutMs = 2500,
    [Parameter(ParameterSetName = 'Capture')][ValidatePattern('\.csv$')][string]$OutputCsv,
    [Parameter(ParameterSetName = 'Capture')][ValidateSet('As Found', 'As Left')][string]$Phase = 'As Found',
    [Parameter(ParameterSetName = 'Capture')][ValidateSet('Ascendente', 'Descendente')][string]$Cycle = 'Ascendente',
    [Parameter(ParameterSetName = 'Capture')][double]$Reference,
    [Parameter(ParameterSetName = 'Capture')][ValidateRange(1, 100)][int]$Point,
    [Parameter(ParameterSetName = 'Capture')][ValidateRange(1, 100)][int]$Repetition
)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$agentVersion = '0.1.0'
$culture = [Globalization.CultureInfo]::InvariantCulture
$units = @{ PA = 'Pa'; KPA = 'kPa'; MPA = 'MPa'; BAR = 'bar'; MBAR = 'mbar'; PSI = 'psi' }

function Convert-Cpg2500Reading([string]$Frame) {
    $match = [regex]::Match($Frame, '\A[ \t]*([+-]?\d+(?:\.\d+)?[Ee][+-]?\d+)[ \t]*,[ \t]*([A-Za-z]+)[ \t]*\r\n\z')
    if (!$match.Success) { throw 'Invalid CPG2500 response. Verify Mensor output format 2.' }
    $unit = $units[$match.Groups[2].Value]
    $value = 0.0
    if (!$unit -or ![double]::TryParse($match.Groups[1].Value, [Globalization.NumberStyles]::Float, $culture, [ref]$value) -or
        [double]::IsNaN($value) -or [double]::IsInfinity($value)) {
        throw 'Unsupported pressure unit or invalid numeric value.'
    }
    [pscustomobject]@{ value = $value; unit = $unit }
}

function Read-SerialPressure {
    $port = New-Object IO.Ports.SerialPort($PortName, 57600, [IO.Ports.Parity]::None, 8, [IO.Ports.StopBits]::One)
    try {
        $port.WriteTimeout = $TimeoutMs
        $port.Open()
        $port.DiscardInBuffer()
        $port.Write("?`r")
        $elapsed = [Diagnostics.Stopwatch]::StartNew()
        $buffer = New-Object Text.StringBuilder
        while ($buffer.Length -lt 256) {
            $remaining = $TimeoutMs - [int]$elapsed.ElapsedMilliseconds
            if ($remaining -le 0) { throw 'CPG2500 read timed out.' }
            $port.ReadTimeout = $remaining
            $byte = $port.ReadByte()
            if ($byte -lt 0 -or $byte -gt 127) { throw 'Invalid byte in the CPG2500 response.' }
            [void]$buffer.Append([char]$byte)
            if ($byte -eq 10) { return Convert-Cpg2500Reading $buffer.ToString() }
        }
        throw 'CPG2500 response exceeds 256 bytes.'
    } finally {
        $port.Dispose()
    }
}

function Write-MeasurementCsv($Reading, [string]$CapturedAt, [bool]$HasReference) {
    $row = [ordered]@{
        Fase = $Phase
        Sentido = $Cycle
        Referencia = if ($HasReference) { $Reference.ToString('R', $culture) } else { '' }
        Ponto = if ($Point) { $Point } else { '' }
        Repeticao = if ($Repetition) { $Repetition } else { '' }
        Indicacao = $Reading.value.ToString('R', $culture)
        Unidade = $Reading.unit
        'Data e hora da captura' = $CapturedAt
    }
    $lines = [pscustomobject]$row | ConvertTo-Csv -NoTypeInformation
    $path = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($OutputCsv)
    $bytes = [Text.Encoding]::UTF8.GetBytes(($lines -join "`r`n") + "`r`n")
    $file = [IO.File]::Open($path, [IO.FileMode]::CreateNew)
    try { $file.Write($bytes, 0, $bytes.Length) } finally { $file.Dispose() }
}

switch ($PSCmdlet.ParameterSetName) {
    'Version' { $agentVersion; return }
    'Ports' {
        [pscustomobject]@{ version = $agentVersion; ports = @([IO.Ports.SerialPort]::GetPortNames() | Sort-Object) } | ConvertTo-Json -Compress
        return
    }
    'SelfTest' {
        $reading = Convert-Cpg2500Reading "1.25E+02,kPa`r`n"
        [pscustomobject]@{ version = $agentVersion; source = 'simulator'; reading = $reading } | ConvertTo-Json -Compress
        return
    }
    'Capture' {
        $hasReference = $PSBoundParameters.ContainsKey('Reference')
        if ($OutputCsv -and (!$hasReference -and !($Point -and $Repetition) -or [bool]$Point -ne [bool]$Repetition)) {
            throw 'CSV capture needs Reference or both Point and Repetition.'
        }
        if ($hasReference -and ([double]::IsNaN($Reference) -or [double]::IsInfinity($Reference))) {
            throw 'Reference must be finite.'
        }
        $reading = Read-SerialPressure
        $capturedAt = [DateTime]::UtcNow.ToString('o', $culture)
        if ($OutputCsv) { Write-MeasurementCsv $reading $capturedAt $hasReference }
        [pscustomobject]@{ version = $agentVersion; source = 'native-serial'; capturedAt = $capturedAt; reading = $reading } |
            ConvertTo-Json -Compress
    }
}
