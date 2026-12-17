@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ==========================================
echo   Fotos Salve - Enviar tudo para GitHub
echo ==========================================
echo.
echo 1) Crie um repositorio no GitHub (vazio, sem README).
echo 2) Cole a URL abaixo (ex: https://github.com/seuusuario/fotos-salve.git)
echo.
set /p REPO=URL do repositorio: 
if "%REPO%"=="" (
  echo URL vazia.
  pause
  exit /b 1
)

if not exist ".git" (
  git init
  git config user.email "fotos-salve@local"
  git config user.name "Fotos Salve"
  git add -A
  git commit -m "Fotos Salve - deploy online"
)

git remote remove origin 2>nul
git remote add origin %REPO%
git branch -M main
git push -u origin main

echo.
if errorlevel 1 (
  echo [ERRO] Nao foi possivel enviar. Confira a URL e seu login no GitHub.
) else (
  echo [OK] Projeto enviado com sucesso!
)
echo.
pause
