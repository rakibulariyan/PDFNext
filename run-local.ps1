# PDFFlow Local Development Launcher (Windows PowerShell)
Write-Host "==================================================" -ForegroundColor Cyan
Write-Host "       PDFFlow Local Development Launcher         " -ForegroundColor Cyan
Write-Host "==================================================" -ForegroundColor Cyan
Write-Host ""

$RootPath = Split-Path -Parent $MyInvocation.MyCommand.Path

# 1. Check Python Virtual Environment
$VenvPython = Join-Path $RootPath "apps\api\.venv\Scripts\python.exe"
if (-not (Test-Path $VenvPython)) {
    Write-Host "[!] Python virtual environment not found in apps/api/.venv" -ForegroundColor Yellow
    Write-Host "[*] Creating virtual environment..." -ForegroundColor White
    python -m venv (Join-Path $RootPath "apps\api\.venv")
    & (Join-Path $RootPath "apps\api\.venv\Scripts\pip.exe") install -r (Join-Path $RootPath "apps\api\requirements.txt")
}

# 2. Check node_modules in apps/web
$WebNodeModules = Join-Path $RootPath "apps\web\node_modules"
if (-not (Test-Path $WebNodeModules)) {
    Write-Host "[!] Node modules not found in apps/web" -ForegroundColor Yellow
    Write-Host "[*] Installing web dependencies..." -ForegroundColor White
    npm --prefix (Join-Path $RootPath "apps\web") install
}

# 3. Instructions
Write-Host "[+] Local environment is ready!" -ForegroundColor Green
Write-Host ""
Write-Host "To start the services locally in separate terminal windows:" -ForegroundColor White
Write-Host ""
Write-Host "  Terminal 1 (Next.js Web - http://localhost:3000):" -ForegroundColor Yellow
Write-Host "    npm run dev:web" -ForegroundColor Cyan
Write-Host ""
Write-Host "  Terminal 2 (FastAPI Backend - http://127.0.0.1:8000):" -ForegroundColor Yellow
Write-Host "    npm run dev:api" -ForegroundColor Cyan
Write-Host ""
Write-Host "==================================================" -ForegroundColor Cyan
