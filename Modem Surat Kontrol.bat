@echo off
rem Modem Surat kontrol merkezi: cift tikla, tarayicida panel acilir. Bu pencere acik kaldikca panel calisir.
title Modem Surat - Kontrol Merkezi
cd /d "%~dp0"
python kontrol_merkezi.py
pause
