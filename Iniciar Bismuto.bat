@echo off
chcp 65001 >nul
title Bismuto
cd /d "%~dp0"
where node >nul 2>nul || (echo Falta o Node.js 22 ou mais novo. Baixe em https://nodejs.org & pause & exit /b 1)
if not exist node_modules\ws (echo Preparando na primeira vez... & call npm ci --omit=dev || (pause & exit /b 1))
if not exist bismuto.config.json (copy bismuto.config.example.json bismuto.config.json >nul & echo Criei o bismuto.config.json. Preencha com os dados do Firebase, como explica o README, e abra de novo. & notepad bismuto.config.json & exit /b 0)
node iniciar.js
pause
