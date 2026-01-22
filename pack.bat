@echo off
REM HTML Packer 快速打包腳本 (Windows)
REM 使用方法: pack.bat input.html output.html

if "%~1"=="" (
    echo.
    echo HTML Packer - 網頁應用單文件打包工具
    echo.
    echo 使用方法:
    echo   pack.bat input.html output.html
    echo.
    echo 範例:
    echo   pack.bat index.html map-app-packed.html
    echo   pack.bat myapp/dashboard.html dashboard-single.html
    echo.
    pause
    exit /b 1
)

if "%~2"=="" (
    echo 錯誤: 請指定輸出文件名
    echo 使用方法: pack.bat input.html output.html
    pause
    exit /b 1
)

echo 🚀 開始打包 %1 ...
node html-packer.js "%~1" "%~2" --verbose

if %ERRORLEVEL% EQU 0 (
    echo.
    echo ✅ 打包成功完成！
    echo 📁 輸出文件: %~2
    echo 🌐 現在可以上傳到受限環境使用
) else (
    echo.
    echo ❌ 打包過程中發生錯誤
)

pause