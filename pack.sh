#!/bin/bash
# HTML Packer 快速打包腳本 (Linux/Mac)
# 使用方法: ./pack.sh input.html output.html

if [ $# -eq 0 ]; then
    echo ""
    echo "HTML Packer - 網頁應用單文件打包工具"
    echo ""
    echo "使用方法:"
    echo "  ./pack.sh input.html output.html"
    echo ""
    echo "範例:"
    echo "  ./pack.sh index.html map-app-packed.html"
    echo "  ./pack.sh myapp/dashboard.html dashboard-single.html"
    echo ""
    exit 1
fi

if [ -z "$2" ]; then
    echo "錯誤: 請指定輸出文件名"
    echo "使用方法: ./pack.sh input.html output.html"
    exit 1
fi

echo "🚀 開始打包 $1 ..."
node html-packer.js "$1" "$2" --verbose

if [ $? -eq 0 ]; then
    echo ""
    echo "✅ 打包成功完成！"
    echo "📁 輸出文件: $2"
    echo "🌐 現在可以上傳到受限環境使用"
else
    echo ""
    echo "❌ 打包過程中發生錯誤"
    exit 1
fi