# Creates the Nexora roles and databases on the local PostgreSQL server.
# It only touches: roles nexora_owner and nexora_app, databases nexora and nexora_test.
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$envFile = Join-Path $root '.env'

function Find-Psql {
    $onPath = Get-Command psql.exe -ErrorAction SilentlyContinue
    if ($onPath) { return $onPath.Source }
    $installs = Get-ChildItem 'C:\Program Files\PostgreSQL' -Directory -ErrorAction SilentlyContinue |
        Where-Object { Test-Path (Join-Path $_.FullName 'bin\psql.exe') } |
        Sort-Object { [int]($_.Name -replace '\D', '') } -Descending
    if ($installs) { return Join-Path @($installs)[0].FullName 'bin\psql.exe' }
    throw 'PostgreSQL was not found. Install PostgreSQL 16 or later. See README.md, Prerequisites.'
}

function Read-Env([string]$Name) {
    $line = Get-Content $envFile | Where-Object { $_ -like "$Name=*" } | Select-Object -First 1
    if ($line) { return $line.Substring($Name.Length + 1).Trim() }
    return ''
}

function Read-Url([string]$Name) {
    if ((Read-Env $Name) -match '://([^:]+):([^@]+)@([^:/]+):(\d+)/(\w+)') {
        return @{ User = $Matches[1]; Password = $Matches[2]; Host = $Matches[3]; Port = $Matches[4]; Database = $Matches[5] }
    }
    throw "$Name in .env is missing or not in the expected format"
}

function Invoke-Psql([string]$User, [string]$Password, [string]$Database, [string]$Sql, [switch]$Quiet) {
    $env:PGPASSWORD = $Password
    $env:PGCONNECT_TIMEOUT = '5'
    $previous = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        $arguments = @('-w', '-h', $app.Host, '-p', $app.Port, '-U', $User, '-d', $Database, '-X', '-q', '-t', '-v', 'ON_ERROR_STOP=1')
        if ($Quiet) { $Sql | & $psql @arguments 2>$null | Out-Null } else { $Sql | & $psql @arguments | Out-Null }
        return $LASTEXITCODE -eq 0
    }
    finally {
        $env:PGPASSWORD = $null
        $ErrorActionPreference = $previous
    }
}

$psql = Find-Psql
$app = Read-Url 'DATABASE_URL'
$owner = Read-Url 'MIGRATION_DATABASE_URL'

# Everything is already in place on most runs.
if ((Invoke-Psql $app.User $app.Password $app.Database 'SELECT 1;' -Quiet) -and
    (Invoke-Psql $owner.User $owner.Password $owner.Database 'SELECT 1;' -Quiet)) {
    Write-Host 'Database ready.'
    return
}

$adminUser = Read-Env 'POSTGRES_ADMIN_USER'
if (-not $adminUser) { $adminUser = 'postgres' }
$adminPassword = Read-Env 'POSTGRES_ADMIN_PASSWORD'
if (-not $adminPassword) {
    $secure = Read-Host "Password for the PostgreSQL user '$adminUser' (used once, not saved)" -AsSecureString
    $adminPassword = (New-Object Net.NetworkCredential '', $secure).Password
}

Write-Host 'Creating the Nexora database (first run only)...'
$sql = @"
SELECT 'CREATE ROLE nexora_owner' WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'nexora_owner') \gexec
SELECT 'CREATE ROLE nexora_app' WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'nexora_app') \gexec
ALTER ROLE nexora_owner LOGIN NOSUPERUSER PASSWORD '$($owner.Password)';
ALTER ROLE nexora_app LOGIN NOSUPERUSER NOBYPASSRLS PASSWORD '$($app.Password)';
SELECT 'CREATE DATABASE nexora OWNER nexora_owner ENCODING ''UTF8'' TEMPLATE template0' WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'nexora') \gexec
SELECT 'CREATE DATABASE nexora_test OWNER nexora_owner ENCODING ''UTF8'' TEMPLATE template0' WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'nexora_test') \gexec
"@
if (-not (Invoke-Psql $adminUser $adminPassword 'postgres' $sql)) {
    throw "Could not create the database. Check that PostgreSQL is running on port $($app.Port) and that POSTGRES_ADMIN_PASSWORD in .env is right."
}
Write-Host 'Database ready.'
