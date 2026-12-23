# Prepares everything that run.bat needs. Safe to run again at any time.
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$api = Join-Path $root 'api'
$web = Join-Path $root 'web'
$python = Join-Path $api '.venv\Scripts\python.exe'
$utf8 = New-Object Text.UTF8Encoding $false

function New-Secret {
    $bytes = New-Object byte[] 32
    [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    return ($bytes | ForEach-Object { $_.ToString('x2') }) -join ''
}

function Test-Stale([string]$Stamp, [string[]]$Sources) {
    if (-not (Test-Path $Stamp)) { return $true }
    $built = (Get-Item $Stamp).LastWriteTimeUtc
    foreach ($source in $Sources) { if ((Get-Item $source).LastWriteTimeUtc -gt $built) { return $true } }
    return $false
}

try {
    foreach ($tool in 'node', 'npm', 'python') {
        if (-not (Get-Command $tool -ErrorAction SilentlyContinue)) { throw "$tool is not installed. See README.md, Prerequisites." }
    }

    foreach ($port in 3000, 8000) {
        if ([Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners() | Where-Object Port -eq $port) {
            throw "Port $port is already in use. Nexora AI may already be running, or another program uses that port."
        }
    }

    $envFile = Join-Path $root '.env'
    if (-not (Test-Path $envFile)) {
        Write-Host 'Creating .env with random local secrets...'
        $app = New-Secret; $owner = New-Secret
        $text = [IO.File]::ReadAllText((Join-Path $root '.env.example'))
        $text = $text.Replace('nexora_app:password', "nexora_app:$app").Replace('nexora_owner:password', "nexora_owner:$owner")
        $text = $text -replace '(?m)^SECRET_KEY=\r?$', "SECRET_KEY=$(New-Secret)"
        $text = $text -replace '(?m)^TEST_DATABASE_URL=\r?$', "TEST_DATABASE_URL=postgresql+asyncpg://nexora_app:$app@127.0.0.1:5432/nexora_test"
        $text = $text -replace '(?m)^TEST_MIGRATION_DATABASE_URL=\r?$', "TEST_MIGRATION_DATABASE_URL=postgresql+asyncpg://nexora_owner:$owner@127.0.0.1:5432/nexora_test"
        [IO.File]::WriteAllText($envFile, $text, $utf8)
    }
    $webEnv = Join-Path $web '.env.local'
    if (-not (Test-Path $webEnv)) {
        $text = [IO.File]::ReadAllText((Join-Path $web '.env.example'))
        $text = $text -replace '(?m)^AUTH_SECRET=\r?$', "AUTH_SECRET=$(New-Secret)"
        [IO.File]::WriteAllText($webEnv, $text, $utf8)
    }

    if (Select-String -Path $envFile -Pattern '^DATABASE_URL=.*@127\.0\.0\.1:5432/' -Quiet) {
        & (Join-Path $PSScriptRoot 'db.ps1')
    }

    $requirements = Join-Path $api 'requirements\base.txt'
    $stamp = Join-Path $api '.venv\.installed'
    if (Test-Stale $stamp @($requirements)) {
        Write-Host 'Installing API packages...'
        if (-not (Test-Path $python)) { python -m venv (Join-Path $api '.venv') }
        & $python -m pip install -q --disable-pip-version-check --timeout 60 --retries 10 -r $requirements
        if ($LASTEXITCODE -ne 0) { throw 'Installing the API packages failed. Check your internet connection and run again.' }
        [IO.File]::WriteAllText($stamp, '')
    }

    if (Test-Stale (Join-Path $web 'node_modules\.package-lock.json') @((Join-Path $web 'package-lock.json'))) {
        Write-Host 'Installing web packages...'
        Push-Location $web
        try { cmd /c 'npm ci --no-audit --no-fund' } finally { Pop-Location }
        if ($LASTEXITCODE -ne 0) { throw 'Installing the web packages failed. Check your internet connection and run again.' }
    }

    Write-Host 'Applying database migrations...'
    Push-Location $api
    try { & $python -m alembic upgrade head } finally { Pop-Location }
    if ($LASTEXITCODE -ne 0) { throw 'Database migration failed.' }
    Write-Host 'Setup complete.'
    exit 0
}
catch {
    Write-Host "Setup failed: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}
