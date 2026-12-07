[CmdletBinding()]
param(
    [switch]$Lan,
    [switch]$RepairDatabasePassword = $true
)

$ErrorActionPreference = 'Stop'

function Invoke-Compose {
    & docker compose @args
    if ($LASTEXITCODE -ne 0) {
        throw "Docker Compose failed: docker compose $($args[0])."
    }
}

function New-ProjectEnv {
    $envFile = Join-Path (Get-Location).Path '.env'
    if ((Test-Path -LiteralPath $envFile) -or $env:POSTGRES_PASSWORD) {
        return
    }

    $bytes = New-Object byte[] 32
    $random = [Security.Cryptography.RandomNumberGenerator]::Create()
    try {
        $random.GetBytes($bytes)
    } finally {
        $random.Dispose()
    }
    $password = [BitConverter]::ToString($bytes).Replace('-', '').ToLowerInvariant()

    $file = [IO.File]::Open($envFile, 'CreateNew', 'Write', 'None')
    try {
        $contents = [Text.Encoding]::ASCII.GetBytes("POSTGRES_PASSWORD=$password`n")
        $file.Write($contents, 0, $contents.Length)
    } finally {
        $file.Dispose()
    }
    Write-Host 'Created .env with a generated PostgreSQL password.'
}

$project = Split-Path -Parent $PSScriptRoot
$previousHost = $env:APP_HOST
Push-Location -LiteralPath $project
try {
    if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
        throw 'Docker is not on PATH. Install Docker Desktop and reopen PowerShell.'
    }
    & docker info --format '{{.ServerVersion}}' 2>$null | Out-Null
    if ($LASTEXITCODE -ne 0) {
        throw 'Start Docker Desktop, wait for the engine, then run this script again.'
    }

    New-ProjectEnv
    if ($Lan) {
        $env:APP_HOST = '0.0.0.0'
    }

    Invoke-Compose up -d --wait --wait-timeout 60 db

    # Use the network address so the check requires the same password as Express.
    $checkPassword = "LC_ALL=C PGPASSWORD=`$POSTGRES_PASSWORD psql -X -w -h db -U task_manager -d task_manager -Atqc 'SELECT 1' 2>&1"
    $databaseCheck = (& docker compose exec -T db sh -c $checkPassword) -join "`n"
    if ($LASTEXITCODE -ne 0) {
        if ($databaseCheck -notmatch '(?m)FATAL:\s+password authentication failed for user "task_manager"') {
            throw "Could not check the database connection.`n$databaseCheck"
        }
        if (-not $RepairDatabasePassword) {
            throw 'Database password does not match the project settings. Run again with password repair enabled.'
        }

        # psql hashes the new password before sending it to the database.
        Write-Host 'The existing database has a different password. Synchronizing it with the project settings.'
        $repairPassword = '(printenv POSTGRES_PASSWORD; printenv POSTGRES_PASSWORD) | psql -X -w -U task_manager -d task_manager -v ON_ERROR_STOP=1 -c ''\password'''
        Invoke-Compose exec -T db sh -c $repairPassword
        Invoke-Compose exec -T db sh -c $checkPassword | Out-Null
        Write-Host 'PostgreSQL password synchronized. The data volume was kept.'
    }

    Invoke-Compose up --build --wait --wait-timeout 90
    $address = Invoke-Compose port web 80 | Select-Object -First 1
    if ($address -match '^0\.0\.0\.0:(\d+)$') {
        $port = $Matches[1]
        Write-Host "On this PC: http://127.0.0.1:$port/"
        if (Get-Command Get-NetIPConfiguration -ErrorAction SilentlyContinue) {
            $physical = (Get-NetAdapter -Physical).InterfaceIndex
            $networks = Get-NetIPConfiguration | Where-Object { $_.IPv4DefaultGateway -and $_.InterfaceIndex -in $physical }
            foreach ($network in $networks) {
                foreach ($ip in $network.IPv4Address.IPAddress) {
                    Write-Host "On the same network ($($network.InterfaceAlias)): http://${ip}:$port/"
                }
            }
        }
    } else {
        Write-Host "Open http://$address/"
    }
} finally {
    $env:APP_HOST = $previousHost
    Pop-Location
}
