param([switch]$Internet)
$ErrorActionPreference = "Stop"
Push-Location $PSScriptRoot
try {
    if (!(Test-Path .env)) {
        $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
        function New-Secret {
            $bytes = New-Object byte[] 32
            $rng.GetBytes($bytes)
            [Convert]::ToBase64String($bytes)
        }
        @("DB_PASSWORD=$(New-Secret)", "DEVICE_KEY=$(New-Secret)") | Set-Content .env -Encoding ascii
        $rng.Dispose()
    }
    if ($Internet) {
        docker compose -p estacion-iot --profile internet up -d --build
    } else {
        docker compose -p estacion-iot up -d --build
    }
    if ($LASTEXITCODE -ne 0) { throw "Docker Compose no pudo iniciar la estación." }
    Write-Output "Dashboard http://localhost:8088"
    if ($Internet) { docker compose -p estacion-iot logs tunel --tail 20 }
} finally { Pop-Location }
