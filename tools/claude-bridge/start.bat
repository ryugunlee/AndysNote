@echo off
chcp 65001 >nul
title AndysNote Claude
start "" "https://ryugunlee.github.io/AndysNote/"
python "%~dp0bridge.py"
pause
