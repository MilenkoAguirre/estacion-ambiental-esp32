param([ValidateSet('semana','demo','simulada')][string]$Modo='semana')
$ErrorActionPreference='Stop'
$registro = docker logs estacion-iot-tunel-1 2>&1 | Out-String
$url = [regex]::Match($registro,'https://[a-z0-9-]+\.trycloudflare\.com').Value
if (!$url) { throw 'Inicia el servidor con iniciar.ps1 -Internet y espera la URL del túnel.' }
$linea = Get-Content (Join-Path $PSScriptRoot '.env') | Where-Object { $_ -like 'DEVICE_KEY=*' }
if (!$linea) { throw 'Falta la clave del dispositivo.' }
Set-Clipboard -Value "$url $($linea.Substring(11)) $Modo"
Write-Output "Pega en el monitor serie de Wokwi y pulsa Enter. Modo $Modo. Dashboard $url"
