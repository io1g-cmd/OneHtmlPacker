#!/usr/bin/env node

/**
 * HTML Packer - 將網頁應用打包成單一自包含HTML文件
 * 適用於受限環境如 SharePoint、NetSuite 等
 * 
 * 功能：
 * - 內聯所有CSS和JavaScript
 * - 將圖片轉換為Base64
 * - 移除外部引用（manifest、favicon、maps等）
 * - 保持功能完整性
 */

const fs = require('fs');
const path = require('path');
const https = require('https');
const http = require('http');
const { URL } = require('url');

class HTMLPacker {
    constructor() {
        this.processedUrls = new Set();
        this.baseDir = '';
        this.verbose = false;
    }

    /**
     * 主要打包函數
     * @param {string} inputFile - 輸入HTML文件路徑
     * @param {string} outputFile - 輸出文件路徑
     * @param {object} options - 選項
     */
    async pack(inputFile, outputFile, options = {}) {
        this.verbose = options.verbose || false;
        this.baseDir = path.dirname(path.resolve(inputFile));
        
        this.log(`開始打包: ${inputFile}`);
        
        try {
            let html = fs.readFileSync(inputFile, 'utf8');
            
            // 處理各種資源
            html = await this.inlineCSS(html);
            html = await this.inlineJavaScript(html);
            html = await this.inlineImages(html);
            html = this.removeExternalReferences(html);
            html = this.addPackerComment(html);
            
            // 寫入輸出文件
            fs.writeFileSync(outputFile, html, 'utf8');
            
            this.log(`✅ 打包完成: ${outputFile}`);
            this.log(`📊 文件大小: ${this.formatBytes(Buffer.byteLength(html, 'utf8'))}`);
            
        } catch (error) {
            console.error('❌ 打包失敗:', error.message);
            throw error;
        }
    }

    /**
     * 內聯CSS文件
     */
    async inlineCSS(html) {
        this.log('🎨 處理CSS文件...');
        
        // 處理 <link rel="stylesheet">
        const cssLinkRegex = /<link[^>]*rel=["']stylesheet["'][^>]*>/gi;
        const matches = html.match(cssLinkRegex) || [];
        
        for (const match of matches) {
            const hrefMatch = match.match(/href=["']([^"']+)["']/i);
            if (hrefMatch) {
                const cssUrl = hrefMatch[1];
                try {
                    const cssContent = await this.loadResource(cssUrl);
                    const processedCSS = await this.processCSSContent(cssContent, cssUrl);
                    const styleTag = `<style>\n${processedCSS}\n</style>`;
                    html = html.replace(match, styleTag);
                    this.log(`  ✓ 內聯CSS: ${cssUrl}`);
                } catch (error) {
                    this.log(`  ❌ CSS載入失敗: ${cssUrl} - ${error.message}`);
                }
            }
        }
        
        return html;
    }

    /**
     * 內聯JavaScript文件
     */
    async inlineJavaScript(html) {
        this.log('📜 處理JavaScript文件...');
        
        // 處理 <script src="">
        const scriptRegex = /<script[^>]*src=["']([^"']+)["'][^>]*><\/script>/gi;
        const matches = html.match(scriptRegex) || [];
        
        for (const match of matches) {
            const srcMatch = match.match(/src=["']([^"']+)["']/i);
            if (srcMatch) {
                const jsUrl = srcMatch[1];
                try {
                    const jsContent = await this.loadResource(jsUrl);
                    const scriptTag = `<script>\n${jsContent}\n</script>`;
                    html = html.replace(match, scriptTag);
                    this.log(`  ✓ 內聯JS: ${jsUrl}`);
                } catch (error) {
                    this.log(`  ❌ JS載入失敗: ${jsUrl} - ${error.message}`);
                }
            }
        }
        
        return html;
    }

    /**
     * 內聯圖片為Base64
     */
    async inlineImages(html) {
        this.log('🖼️ 處理圖片文件...');
        
        // 處理 <img src="">
        const imgRegex = /<img[^>]*src=["']([^"']+)["'][^>]*>/gi;
        let match;
        
        while ((match = imgRegex.exec(html)) !== null) {
            const imgUrl = match[1];
            if (!imgUrl.startsWith('data:')) {
                try {
                    const imgData = await this.loadResourceAsBase64(imgUrl);
                    const newImgTag = match[0].replace(imgUrl, imgData);
                    html = html.replace(match[0], newImgTag);
                    this.log(`  ✓ 內聯圖片: ${imgUrl}`);
                } catch (error) {
                    this.log(`  ❌ 圖片載入失敗: ${imgUrl} - ${error.message}`);
                }
            }
        }
        
        return html;
    }

    /**
     * 處理CSS中的資源引用
     */
    async processCSSContent(cssContent, cssUrl) {
        // 處理CSS中的url()引用
        const urlRegex = /url\(['"]?([^'")\s]+)['"]?\)/gi;
        let match;
        
        while ((match = urlRegex.exec(cssContent)) !== null) {
            const resourceUrl = match[1];
            if (!resourceUrl.startsWith('data:') && !resourceUrl.startsWith('http')) {
                try {
                    const resourcePath = this.resolveUrl(resourceUrl, cssUrl);
                    const base64Data = await this.loadResourceAsBase64(resourcePath);
                    cssContent = cssContent.replace(match[0], `url(${base64Data})`);
                    this.log(`    ✓ CSS資源: ${resourceUrl}`);
                } catch (error) {
                    this.log(`    ❌ CSS資源失敗: ${resourceUrl} - ${error.message}`);
                }
            }
        }
        
        return cssContent;
    }

    /**
     * 移除外部引用
     */
    removeExternalReferences(html) {
        this.log('🧹 清理外部引用...');
        
        // 移除 manifest
        html = html.replace(/<link[^>]*rel=["']manifest["'][^>]*>/gi, '');
        
        // 移除 favicon
        html = html.replace(/<link[^>]*rel=["'](?:icon|shortcut icon)["'][^>]*>/gi, '');
        
        // 移除 source maps
        html = html.replace(/\/\/# sourceMappingURL=[^\s]*/g, '');
        html = html.replace(/\/\*# sourceMappingURL=[^*]*\*\//g, '');
        
        // 移除 preload/prefetch
        html = html.replace(/<link[^>]*rel=["'](?:preload|prefetch|dns-prefetch|preconnect)["'][^>]*>/gi, '');
        
        return html;
    }

    /**
     * 載入資源文件
     */
    async loadResource(url) {
        if (this.processedUrls.has(url)) {
            throw new Error('循環引用');
        }
        this.processedUrls.add(url);

        if (url.startsWith('http://') || url.startsWith('https://')) {
            return await this.loadFromUrl(url);
        } else {
            const filePath = path.resolve(this.baseDir, url);
            return fs.readFileSync(filePath, 'utf8');
        }
    }

    /**
     * 載入資源為Base64
     */
    async loadResourceAsBase64(url) {
        let buffer;
        let mimeType = 'application/octet-stream';

        if (url.startsWith('http://') || url.startsWith('https://')) {
            buffer = await this.loadFromUrlAsBuffer(url);
        } else {
            const filePath = path.resolve(this.baseDir, url);
            buffer = fs.readFileSync(filePath);
        }

        // 根據文件擴展名確定MIME類型
        const ext = path.extname(url).toLowerCase();
        const mimeTypes = {
            '.png': 'image/png',
            '.jpg': 'image/jpeg',
            '.jpeg': 'image/jpeg',
            '.gif': 'image/gif',
            '.svg': 'image/svg+xml',
            '.webp': 'image/webp',
            '.woff': 'font/woff',
            '.woff2': 'font/woff2',
            '.ttf': 'font/ttf',
            '.eot': 'application/vnd.ms-fontobject'
        };
        
        mimeType = mimeTypes[ext] || mimeType;
        
        return `data:${mimeType};base64,${buffer.toString('base64')}`;
    }

    /**
     * 從URL載入資源
     */
    loadFromUrl(url) {
        return new Promise((resolve, reject) => {
            const client = url.startsWith('https:') ? https : http;
            client.get(url, (res) => {
                let data = '';
                res.on('data', chunk => data += chunk);
                res.on('end', () => resolve(data));
            }).on('error', reject);
        });
    }

    /**
     * 從URL載入資源為Buffer
     */
    loadFromUrlAsBuffer(url) {
        return new Promise((resolve, reject) => {
            const client = url.startsWith('https:') ? https : http;
            client.get(url, (res) => {
                const chunks = [];
                res.on('data', chunk => chunks.push(chunk));
                res.on('end', () => resolve(Buffer.concat(chunks)));
            }).on('error', reject);
        });
    }

    /**
     * 解析相對URL
     */
    resolveUrl(url, baseUrl) {
        if (url.startsWith('http://') || url.startsWith('https://')) {
            return url;
        }
        
        if (baseUrl.startsWith('http://') || baseUrl.startsWith('https://')) {
            return new URL(url, baseUrl).href;
        }
        
        return path.resolve(path.dirname(baseUrl), url);
    }

    /**
     * 添加打包器註釋
     */
    addPackerComment(html) {
        const comment = `<!-- 
HTML Packer
created: ${new Date().toISOString()}

-->`;
        
        return comment + '\n' + html;
    }

    /**
     * 日誌輸出
     */
    log(message) {
        if (this.verbose) {
            console.log(message);
        }
    }

    /**
     * 格式化文件大小
     */
    formatBytes(bytes) {
        if (bytes === 0) return '0 Bytes';
        const k = 1024;
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    }
}

// 命令行界面
if (require.main === module) {
    const args = process.argv.slice(2);
    
    if (args.length < 2) {
        console.log(`
HTML Packer - 網頁應用單文件打包工具

使用方法:
  node html-packer.js <input.html> <output.html> [選項]

選項:
  --verbose, -v    顯示詳細處理過程

範例:
  node html-packer.js index.html packed.html --verbose
  node html-packer.js myapp/index.html single-file-app.html
        `);
        process.exit(1);
    }

    const inputFile = args[0];
    const outputFile = args[1];
    const options = {
        verbose: args.includes('--verbose') || args.includes('-v')
    };

    const packer = new HTMLPacker();
    packer.pack(inputFile, outputFile, options)
        .then(() => {
            console.log('🎉 打包成功完成！');
        })
        .catch(error => {
            console.error('💥 打包失敗:', error.message);
            process.exit(1);
        });
}

module.exports = HTMLPacker;