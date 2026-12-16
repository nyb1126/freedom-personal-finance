@echo off
setlocal
for %%I in ("%~dp0..") do set "FREEDOM_ROOT=%%~fI"
endlocal & set "FREEDOM_ROOT=%FREEDOM_ROOT%"
if not exist "%FREEDOM_ROOT%\.tmp" mkdir "%FREEDOM_ROOT%\.tmp"
if not exist "%FREEDOM_ROOT%\.browsers" mkdir "%FREEDOM_ROOT%\.browsers"
set "TEMP=%FREEDOM_ROOT%\.tmp"
set "TMP=%FREEDOM_ROOT%\.tmp"
set "npm_config_cache=%FREEDOM_ROOT%\.npm-cache"
set "PLAYWRIGHT_BROWSERS_PATH=%FREEDOM_ROOT%\.browsers"
if exist "%FREEDOM_ROOT%\node_modules\node\bin\node.exe" set "PATH=%FREEDOM_ROOT%\node_modules\node\bin;%PATH%"
echo Project environment ready: %FREEDOM_ROOT%
