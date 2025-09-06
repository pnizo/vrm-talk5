/**
 * Google Fonts Loader for VRM Talk
 */
export class FontLoader {
    constructor() {
        this.loadedFonts = new Set();
        this.fontCache = new Map();
    }

    /**
     * Google Fonts APIからフォント情報を取得してロード
     * @param {Object} fontTypes - initial_setting.jsonのfont_types設定
     */
    async loadFontsFromSettings(fontTypes) {
        console.log('Loading fonts from settings with FontFace API');
        const uniqueFamilies = new Set();
        
        // すべてのフォントファミリーを収集
        for (const [key, fontConfig] of Object.entries(fontTypes)) {
            const family = fontConfig.family;
            if (family && family !== 'Arial' && !this.loadedFonts.has(family)) {
                uniqueFamilies.add(family);
            }
        }

        if (uniqueFamilies.size === 0) {
            console.log('No custom fonts to load');
            return;
        }

        console.log('Font families to load:', Array.from(uniqueFamilies));

        // 各フォントを順次ロード (並行処理だと競合状態になる可能性があるため)
        for (const family of uniqueFamilies) {
            await this.loadFontWithFontFaceAPI(family);
        }

        console.log('All fonts loaded from settings with FontFace API');
    }

    /**
     * FontFace APIを使用してフォントをロード
     * @param {string} fontFamily - フォントファミリー名  
     */
    async loadFontWithFontFaceAPI(fontFamily) {
        try {
            if (this.loadedFonts.has(fontFamily)) {
                console.log(`Font ${fontFamily} already loaded, ensuring document.fonts availability`);
                await this.ensureFontInDocumentFonts(fontFamily);
                return true;
            }
            
            console.log(`Loading font with FontFace API: ${fontFamily}`);
            
            // Generate Google Fonts CSS URL
            const googleFontsUrl = this.generateGoogleFontsUrl(fontFamily);
            
            // Load CSS first
            await this.loadFontCSS(googleFontsUrl);
            console.log(`CSS loaded for ${fontFamily}`);
            
            // Extract actual font URLs from CSS
            const fontUrls = await this.extractFontUrlsFromCSS(googleFontsUrl);
            console.log(`Found ${fontUrls.length} font URLs for ${fontFamily}`);
            
            // Create FontFace objects and load them
            const fontFaces = [];
            for (const fontUrl of fontUrls) {
                try {
                    //console.log(`Creating FontFace for ${fontFamily} from ${fontUrl}`);
                    const fontFace = new FontFace(fontFamily, `url(${fontUrl})`);
                    
                    await fontFace.load();
                    //console.log(`FontFace loaded: ${fontFamily}`);
                    
                    document.fonts.add(fontFace);
                    //console.log(`FontFace added to document.fonts: ${fontFamily}`);
                    
                    fontFaces.push(fontFace);
                } catch (error) {
                    console.warn(`Failed to load FontFace for ${fontFamily} from ${fontUrl}:`, error);
                }
            }
            
            if (fontFaces.length === 0) {
                console.warn(`No FontFace objects created for ${fontFamily}, using fallback method`);
                await this.loadFontFallback(fontFamily);
                return false;
            }
            
            // Wait for fonts to be ready
            await document.fonts.ready;
            console.log(`document.fonts.ready completed for ${fontFamily}`);
            
            // Verify font availability
            await this.verifyFontAvailability(fontFamily);
            
            this.loadedFonts.add(fontFamily);
            console.log(`Font ${fontFamily} successfully loaded with FontFace API`);
            
            return true;
            
        } catch (error) {
            console.error(`Failed to load font ${fontFamily} with FontFace API:`, error);
            await this.loadFontFallback(fontFamily);
            return false;
        }
    }

    /**
     * Extract font URLs from Google Fonts CSS
     * @param {string} cssUrl - CSS URL
     */
    async extractFontUrlsFromCSS(cssUrl) {
        try {
            const response = await fetch(cssUrl);
            const cssText = await response.text();
            
            // Extract URLs from CSS
            const urlMatches = cssText.match(/url\([^)]+\)/g) || [];
            return urlMatches
                .map(match => match.slice(4, -1).replace(/['"]/g, ''))
                .filter(url => url.includes('.woff') || url.includes('.ttf') || url.includes('.otf'));
        } catch (error) {
            console.warn(`Failed to extract font URLs from CSS: ${cssUrl}`, error);
            return [];
        }
    }

    /**
     * Ensure font is properly added to document.fonts
     * @param {string} fontFamily - Font family name
     */
    async ensureFontInDocumentFonts(fontFamily) {
        if (document.fonts.check(`16px "${fontFamily}"`)) {
            return true;
        }
        
        // Try to re-add to document.fonts if not found
        console.log(`Re-ensuring font availability: ${fontFamily}`);
        await document.fonts.ready;
        return document.fonts.check(`16px "${fontFamily}"`);
    }

    /**
     * Verify font is actually available for canvas operations
     * @param {string} fontFamily - Font family name
     */
    async verifyFontAvailability(fontFamily) {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        
        // Test with different sizes to ensure font is properly loaded
        const testSizes = [16, 24, 32, 48];
        
        for (const size of testSizes) {
            ctx.font = `${size}px "${fontFamily}", serif`;
            const testText = 'あいうえお漢字テスト';
            
            // Force a layout by measuring text
            const metrics = ctx.measureText(testText);
            
            // Small delay to allow font rendering to settle
            await new Promise(resolve => setTimeout(resolve, 10));
            
            console.log(`Font verification for ${fontFamily} ${size}px: width=${metrics.width.toFixed(2)}`);
        }
    }

    /**
     * Fallback font loading method (original approach)
     * @param {string} fontFamily - Font family name
     */
    async loadFontFallback(fontFamily) {
        try {
            const googleFontsUrl = this.generateGoogleFontsUrl(fontFamily);
            await this.loadFontCSS(googleFontsUrl);
            await this.waitForFontLoad(fontFamily);
            
            this.loadedFonts.add(fontFamily);
            console.log(`Font ${fontFamily} loaded with fallback method`);
            return true;
        } catch (error) {
            console.error(`Fallback font loading failed for ${fontFamily}:`, error);
            return false;
        }
    }

    /**
     * 単一のGoogle Fontをロード
     * @param {string} fontFamily - フォントファミリー名
     */
    async loadGoogleFont(fontFamily) {
        if (this.loadedFonts.has(fontFamily)) {
            return;
        }

        try {
            // 複数のGoogle Fonts URL形式を試行
            const fontUrls = this.generateAlternativeGoogleFontsUrls(fontFamily);
            
            let loaded = false;
            for (const fontUrl of fontUrls) {
                try {
                    // フォントをプリロード
                    await this.loadFontCSS(fontUrl);
                    
                    // フォントがロードされるまで待機
                    await this.waitForFontLoad(fontFamily);
                    
                    loaded = true;
                    break;
                } catch (urlError) {
                    continue;
                }
            }
            
            if (!loaded) {
                throw new Error(`All font URL formats failed for: ${fontFamily}`);
            }
            
            this.loadedFonts.add(fontFamily);
            
        } catch (error) {
            // エラーでもロードした扱いにして、フォールバックフォントを使用
            this.loadedFonts.add(fontFamily);
        }
    }

    /**
     * Google Fonts CSS URLを生成
     * @param {string} fontFamily - フォントファミリー名
     */
    generateGoogleFontsUrl(fontFamily) {
        // スペースを+に変換してURL用にエンコード
        const encodedFamily = encodeURIComponent(fontFamily).replace(/%20/g, '+');
        
        // フォント固有の利用可能ウェイトを確認
        const availableWeights = this.getAvailableWeights(fontFamily);
        const weightsParam = availableWeights.length > 0 ? `:wght@${availableWeights.join(';')}` : '';
        
        const url = `https://fonts.googleapis.com/css2?family=${encodedFamily}${weightsParam}&display=swap`;
        
        return url;
    }

    /**
     * フォントごとの利用可能なウェイトを取得
     * @param {string} fontFamily - フォントファミリー名
     */
    getAvailableWeights(fontFamily) {
        // 一般的なGoogle Fontsのウェイト情報
        const fontWeights = {
            'Shippori Antique': ['400'], // Shippori Antiqueは400のみ
            'Yuji Boku': ['400'],        // Yuji Bokuは400のみ
            'Noto Sans JP': ['100', '300', '400', '500', '700', '900'],
            'M PLUS 1p': ['100', '300', '400', '500', '700', '800', '900'],
            'Kosugi': ['400'],
            'Kosugi Maru': ['400']
        };

        return fontWeights[fontFamily] || ['400']; // デフォルトは400のみ
    }

    /**
     * 日本語フォントかどうかを判定
     * @param {string} fontFamily - フォントファミリー名
     */
    isJapaneseFont(fontFamily) {
        // 日本語フォントとして知られているフォント一覧
        const japaneseFonts = [
            'Shippori Antique',
            'Yuji Boku',
            'Noto Sans JP',
            'Noto Serif JP',
            'M PLUS 1p',
            'M PLUS Rounded 1c',
            'Kosugi',
            'Kosugi Maru',
            'Sawarabi Gothic',
            'Sawarabi Mincho',
            'Zen Maru Gothic',
            'Zen Old Mincho'
        ];

        return japaneseFonts.includes(fontFamily) || fontFamily.includes('JP');
    }

    /**
     * Google Fonts URLからフォントファミリー名を抽出
     * @param {string} url - Google Fonts CSS URL
     */
    extractFontFamily(url) {
        try {
            const match = url.match(/family=([^&:]+)/);
            if (match) {
                return decodeURIComponent(match[1].replace(/\+/g, ' '));
            }
        } catch (error) {
            console.warn('Failed to extract font family from URL:', url, error);
        }
        return null;
    }

    /**
     * 複数のGoogle Fonts URL形式を生成
     * @param {string} fontFamily - フォントファミリー名
     */
    generateAlternativeGoogleFontsUrls(fontFamily) {
        const encodedFamily = encodeURIComponent(fontFamily).replace(/%20/g, '+');
        const availableWeights = this.getAvailableWeights(fontFamily);
        
        const urls = [];
        
        // 日本語フォントの場合は包括的なサブセット指定
        const isJapaneseFont = this.isJapaneseFont(fontFamily);
        
        if (isJapaneseFont) {
            // より包括的な日本語文字セット対応
            const japaneseSubsets = [
                // 1. 全文字セットを指定（最も包括的）
                '&subset=latin,latin-ext,cyrillic,cyrillic-ext,greek,greek-ext,vietnamese,japanese',
                // 2. 日本語メイン + 拡張文字
                '&subset=japanese,latin-ext,cyrillic-ext',
                // 3. 包括的な日本語サブセット
                '&subset=japanese',
                // 4. 個別サブセット組み合わせ
                '&subset=latin,latin-ext,cyrillic,japanese',
            ];
            
            // 各サブセットパターンでURLを生成
            for (const subsetParam of japaneseSubsets) {
                // フォント固有のウェイト指定
                if (availableWeights.length > 0) {
                    const weightsParam = `:wght@${availableWeights.join(';')}`;
                    urls.push(`https://fonts.googleapis.com/css2?family=${encodedFamily}${weightsParam}&display=swap${subsetParam}`);
                }
                
                // シンプルな400ウェイトのみ
                urls.push(`https://fonts.googleapis.com/css2?family=${encodedFamily}:wght@400&display=swap${subsetParam}`);
            }
            
            // CSS v1 API（旧形式）でもjapanese指定
            urls.push(`https://fonts.googleapis.com/css?family=${encodedFamily}:400&display=swap&subset=japanese`);
            
            // サブセット指定なし（最終フォールバック）
            urls.push(`https://fonts.googleapis.com/css2?family=${encodedFamily}:wght@400&display=swap`);
            urls.push(`https://fonts.googleapis.com/css?family=${encodedFamily}:400&display=swap`);
            
        } else {
            // 非日本語フォントの場合は従来通り
            if (availableWeights.length > 0) {
                const weightsParam = `:wght@${availableWeights.join(';')}`;
                urls.push(`https://fonts.googleapis.com/css2?family=${encodedFamily}${weightsParam}&display=swap`);
            }
            
            urls.push(`https://fonts.googleapis.com/css2?family=${encodedFamily}:wght@400&display=swap`);
            urls.push(`https://fonts.googleapis.com/css?family=${encodedFamily}:400&display=swap`);
            urls.push(`https://fonts.googleapis.com/css2?family=${encodedFamily}&display=swap`);
        }
        
        return urls;
    }

    /**
     * フォントCSSをロード
     * @param {string} url - Google Fonts CSS URL
     */
    async loadFontCSS(url) {
        return new Promise((resolve, reject) => {
            // 既存のlinkタグをチェック
            const existingLink = document.querySelector(`link[href="${url}"]`);
            if (existingLink) {
                resolve();
                return;
            }

            // linkタグを作成してヘッドに追加
            const link = document.createElement('link');
            link.rel = 'stylesheet';
            link.href = url;
            link.crossOrigin = 'anonymous'; // CORS対応
            
            // 日本語フォントの場合はより包括的な設定
            const fontFamily = this.extractFontFamily(url);
            if (fontFamily && this.isJapaneseFont(fontFamily)) {
                link.setAttribute('hreflang', 'ja');
                link.setAttribute('data-font-subset', 'japanese-extended');
                // より多くの日本語文字をカバーするためのメタ情報
                link.setAttribute('data-unicode-range', 'U+3000-30FF,U+4E00-9FAF,U+FF00-FFEF');
            }
            
            // タイムアウト設定
            const timeout = setTimeout(() => {
                document.head.removeChild(link);
                reject(new Error(`Font CSS load timeout: ${url}`));
            }, 10000); // 10秒でタイムアウト
            
            link.onload = () => {
                clearTimeout(timeout);
                
                // 日本語フォントの場合、JIS第2水準文字の利用可能性を事前チェック
                if (fontFamily && this.isJapaneseFont(fontFamily)) {
                    setTimeout(() => {
                        this.testJISLevel2Support(fontFamily);
                    }, 100); // CSS読み込み直後に少し待ってからテスト
                }
                
                resolve();
            };
            
            link.onerror = () => {
                clearTimeout(timeout);
                document.head.removeChild(link);
                reject(new Error(`Failed to load font CSS: ${url}`));
            };
            
            document.head.appendChild(link);
        });
    }

    /**
     * フォントがロードされるまで待機
     * @param {string} fontFamily - フォントファミリー名
     */
    async waitForFontLoad(fontFamily) {
        
        // FontFace APIが利用可能な場合
        if ('FontFace' in window && document.fonts) {
            try {
                // 複数のサイズでフォントをロード
                const sizes = ['16px', '32px', '72px'];
                const loadPromises = sizes.map(size => 
                    document.fonts.load(`${size} "${fontFamily}"`)
                );
                
                await Promise.all(loadPromises);
                
                // 追加確認: 実際にCanvasで描画できるかテスト
                await this.waitForCanvasRendering(fontFamily);
                
                return;
            } catch (error) {
            }
        }

        // フォールバック: タイムアウト付きでフォント確認
        return this.waitForFontWithTimeout(fontFamily, 5000); // 5秒に延長
    }

    /**
     * タイムアウト付きでフォントの可用性を確認
     * @param {string} fontFamily - フォントファミリー名
     * @param {number} timeout - タイムアウト時間（ms）
     */
    waitForFontWithTimeout(fontFamily, timeout = 3000) {
        return new Promise((resolve) => {
            const startTime = Date.now();
            
            const checkFont = () => {
                // フォントが利用可能かテスト
                if (this.isFontAvailable(fontFamily)) {
                    resolve();
                    return;
                }
                
                // タイムアウトチェック
                if (Date.now() - startTime > timeout) {
                    resolve(); // タイムアウトでも続行
                    return;
                }
                
                // 50ms後に再チェック
                setTimeout(checkFont, 50);
            };
            
            checkFont();
        });
    }

    /**
     * Canvas上でのフォント描画可能性を確認
     * @param {string} fontFamily - フォントファミリー名
     */
    async waitForCanvasRendering(fontFamily) {
        return new Promise((resolve) => {
            const checkCanvasRendering = () => {
                if (this.isFontAvailable(fontFamily)) {
                    resolve();
                } else {
                    // 50ms後に再チェック
                    setTimeout(checkCanvasRendering, 50);
                }
            };
            
            checkCanvasRendering();
        });
    }

    /**
     * フォントが利用可能かテスト（JIS第2水準漢字も含む）
     * @param {string} fontFamily - フォントファミリー名
     */
    isFontAvailable(fontFamily) {
        // Canvas APIを使用してフォントの可用性をテスト
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        
        // JIS第2水準漢字を含む包括的なテスト文字
        const testTexts = [
            'Test', // 英数字
            'テスト', // ひらがな・カタカナ
            '漢字', // JIS第1水準漢字
            '齊藤', // JIS第2水準漢字の例
            '𠮷野', // JIS第3水準・第4水準の例（サロゲートペア）
            'Mmm', '|' // フォント測定用
        ];
        
        const results = [];
        
        for (const testText of testTexts) {
            try {
                // 指定フォントでの測定
                ctx.font = `32px "${fontFamily}", serif`;
                const withFont = ctx.measureText(testText).width;
                
                // デフォルトフォントでの測定
                ctx.font = '32px serif';
                const withoutFont = ctx.measureText(testText).width;
                
                // 違いがあればフォントが利用可能
                const hasDifference = Math.abs(withFont - withoutFont) > 0.5;
                results.push({ text: testText, available: hasDifference, withFont, withoutFont });
                
                // JIS第2水準漢字のテスト結果をログ出力
            } catch (error) {
                results.push({ text: testText, available: false, error });
            }
        }
        
        // 基本的なテストが通っているかチェック
        const basicAvailable = results.some(result => result.available);
        
        return basicAvailable;
    }


    /**
     * JIS第2水準漢字サポートをテスト
     * @param {string} fontFamily - フォントファミリー名
     */
    testJISLevel2Support(fontFamily) {
        // Always return full support - character support checking removed as requested
        const jisLevel2Chars = [
            '齊', '濳', '橫', '檢', '營', '癢', '祿', '綠', '繳', '讀',
            '齋', '濱', '橫', '檢', '營', '癢', '祿', '綠', '繳', '讀'
        ];
        
        const results = jisLevel2Chars.map(char => ({ char, supported: true }));
        
        return { 
            coverage: 100, 
            supportedCount: jisLevel2Chars.length, 
            total: jisLevel2Chars.length, 
            results 
        };
    }

    /**
     * 特定のテキストが指定フォントでサポートされているかチェック
     * @param {string} fontFamily - フォントファミリー名
     * @param {string} text - チェックするテキスト
     */
    isTextSupportedByFont(fontFamily, text) {
        // Always return true - character support checking removed as requested
        return true;
    }

    /**
     * ロードされたフォント一覧を取得
     */
    getLoadedFonts() {
        return Array.from(this.loadedFonts);
    }

    /**
     * フォントがロード済みかチェック
     * @param {string} fontFamily - フォントファミリー名
     */
    isFontLoaded(fontFamily) {
        // ロード済みリストにある場合は、Canvas描画可能性に関係なくtrueを返す
        // これによりフォールバックフォントが使用される
        const isInLoadedList = this.loadedFonts.has(fontFamily);
        
        if (isInLoadedList) {
            return true; // フォールバックを使用するためtrue
        }
        
        return false;
    }
}