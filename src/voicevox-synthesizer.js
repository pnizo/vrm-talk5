export class VoicevoxSynthesizer {
    constructor() {
        this.baseUrl = 'http://127.0.0.1:50021';
        this.voiceCache = new Map();
        this.isAvailable = false;
        this.dbName = 'VoiceCache';
        this.dbVersion = 1;
        this.db = null;
    }

    async initialize() {
        // Initialize IndexedDB for persistent cache
        await this.initializeDB();
        
        try {
            const response = await fetch(`${this.baseUrl}/speakers`);
            if (response.ok) {
                this.isAvailable = true;
                console.log('VOICEVOX engine is available');
                return true;
            }
        } catch (error) {
            console.warn('VOICEVOX engine not available:', error);
        }
        this.isAvailable = false;
        return false;
    }

    // IndexedDBの初期化
    async initializeDB() {
        return new Promise((resolve, reject) => {
            const request = indexedDB.open(this.dbName, this.dbVersion);
            
            request.onerror = () => {
                console.error('Failed to open IndexedDB:', request.error);
                reject(request.error);
            };
            
            request.onsuccess = () => {
                this.db = request.result;
                console.log('IndexedDB initialized successfully');
                resolve(this.db);
            };
            
            request.onupgradeneeded = (event) => {
                const db = event.target.result;
                
                // Create object store for voice cache
                if (!db.objectStoreNames.contains('voices')) {
                    const store = db.createObjectStore('voices', { keyPath: 'filename' });
                    console.log('Voice cache object store created');
                }
            };
        });
    }

    // IndexedDBから音声キャッシュを取得
    async getCachedVoiceFromDB(filename) {
        if (!this.db) return null;
        
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction(['voices'], 'readonly');
            const store = transaction.objectStore('voices');
            const request = store.get(filename);
            
            request.onsuccess = () => {
                if (request.result && request.result.audioBuffer) {
                    console.log(`Found cached voice in IndexedDB: ${filename}`);
                    resolve(request.result.audioBuffer);
                } else {
                    resolve(null);
                }
            };
            
            request.onerror = () => {
                console.error('Error reading from IndexedDB:', request.error);
                resolve(null);
            };
        });
    }

    // IndexedDBに音声キャッシュを保存
    async saveCachedVoiceToDB(filename, audioBuffer) {
        if (!this.db) return false;
        
        return new Promise((resolve) => {
            const transaction = this.db.transaction(['voices'], 'readwrite');
            const store = transaction.objectStore('voices');
            
            const voiceData = {
                filename: filename,
                audioBuffer: audioBuffer,
                timestamp: Date.now()
            };
            
            const request = store.put(voiceData);
            
            request.onsuccess = () => {
                console.log(`Voice saved to IndexedDB: ${filename}`);
                resolve(true);
            };
            
            request.onerror = () => {
                console.error('Error saving to IndexedDB:', request.error);
                resolve(false);
            };
        });
    }

    // テキストからハッシュ値を生成（音声ファイル名用）
    async generateTextHash(text) {
        const encoder = new TextEncoder();
        const data = encoder.encode(text);
        const hashBuffer = await crypto.subtle.digest('SHA-256', data);
        const hashArray = Array.from(new Uint8Array(hashBuffer));
        const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
        return hashHex.substring(0, 16); // 16文字に短縮
    }

    // 音声ファイル名を生成
    async generateVoiceFilename(speakerId, speed, text) {
        const hash = await this.generateTextHash(text);
        // 速度を%形式に変換（小数点を除去: 1.0 -> 100, 1.2 -> 120）
        const speedPercent = Math.round(speed * 100);
        return `${speakerId}_${speedPercent}pct_${hash}.wav`;
    }

    // キャッシュされた音声ファイルの存在確認（IndexedDBベース）
    async checkCachedVoice(filename) {
        try {
            // メモリキャッシュをチェック
            if (this.voiceCache.has(filename)) {
                console.log(`Found in memory cache: ${filename}`);
                return true;
            }
            
            // IndexedDBキャッシュをチェック
            const audioBuffer = await this.getCachedVoiceFromDB(filename);
            if (audioBuffer) {
                // メモリキャッシュにも保存
                this.voiceCache.set(filename, audioBuffer);
                console.log(`Found in IndexedDB cache: ${filename}`);
                return true;
            }
            
            console.log(`Not found in cache: ${filename}`);
            return false;
        } catch (error) {
            console.log(`Error checking cached voice ${filename}:`, error);
            return false;
        }
    }

    // 音声合成を実行
    async synthesizeVoice(text, speakerId = 0, speed = 1.0) {
        if (!this.isAvailable) {
            console.warn('VOICEVOX not available, skipping voice synthesis');
            return null;
        }

        try {
            // ファイル名を生成
            const filename = await this.generateVoiceFilename(speakerId, speed, text);

            // メモリキャッシュをチェック
            if (this.voiceCache.has(filename)) {
                console.log(`Using memory cached voice: ${filename}`);
                return this.voiceCache.get(filename);
            }

            // IndexedDBキャッシュをチェック
            const cachedAudioBuffer = await this.getCachedVoiceFromDB(filename);
            if (cachedAudioBuffer) {
                console.log(`Using IndexedDB cached voice: ${filename}`);
                this.voiceCache.set(filename, cachedAudioBuffer);
                return cachedAudioBuffer;
            }

            // 新規音声合成
            console.log(`Synthesizing new voice: ${filename}`);
            return await this.createNewVoice(text, speakerId, speed, filename);

        } catch (error) {
            console.error('Error in voice synthesis:', error);
            return null;
        }
    }

    // 新しい音声を合成してキャッシュに保存
    async createNewVoice(text, speakerId, speed, filename) {
        try {
            // Step 1: 音声クエリを作成
            console.log(`Creating audio query for speaker ${speakerId}, speed ${speed}`);
            const queryResponse = await fetch(`${this.baseUrl}/audio_query?text=${encodeURIComponent(text)}&speaker=${speakerId}`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                }
            });

            if (!queryResponse.ok) {
                throw new Error(`Audio query failed: ${queryResponse.statusText}`);
            }

            const audioQuery = await queryResponse.json();
            
            // スピード設定を適用
            audioQuery.speedScale = speed;

            // Step 2: 音声合成
            console.log('Synthesizing audio with VOICEVOX...');
            const synthesisResponse = await fetch(`${this.baseUrl}/synthesis?speaker=${speakerId}`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(audioQuery)
            });

            if (!synthesisResponse.ok) {
                throw new Error(`Synthesis failed: ${synthesisResponse.statusText}`);
            }

            const audioBuffer = await synthesisResponse.arrayBuffer();
            
            // メモリキャッシュに保存
            this.voiceCache.set(filename, audioBuffer);
            
            // IndexedDBに永続保存
            await this.saveCachedVoiceToDB(filename, audioBuffer);
            console.log(`Voice synthesized and cached successfully: ${filename}`);
            
            return audioBuffer;

        } catch (error) {
            console.error('Error creating new voice:', error);
            return null;
        }
    }

    // 音声を再生
    async playVoice(audioBuffer) {
        if (!audioBuffer) return;

        try {
            const audioContext = new (window.AudioContext || window.webkitAudioContext)();
            const decodedAudio = await audioContext.decodeAudioData(audioBuffer.slice(0));
            const source = audioContext.createBufferSource();
            source.buffer = decodedAudio;
            source.connect(audioContext.destination);
            source.start(0);

            return new Promise((resolve) => {
                source.onended = resolve;
            });

        } catch (error) {
            console.error('Error playing voice:', error);
        }
    }

    // 音声合成とテキスト表示を同時実行
    async synthesizeAndPlay(text, speakerId = 0, speed = 1.0) {
        console.log(`Synthesizing voice: "${text}" (speaker: ${speakerId}, speed: ${speed})`);
        
        const audioBuffer = await this.synthesizeVoice(text, speakerId, speed);
        
        if (audioBuffer) {
            await this.playVoice(audioBuffer);
        } else {
            // VOICEVOX が利用できない場合は、テキスト表示のみで時間調整
            const estimatedDuration = text.length * 100; // 文字数 * 100ms の概算
            await new Promise(resolve => setTimeout(resolve, estimatedDuration));
        }
    }

    // キャッシュクリア機能
    async clearAllCache() {
        // メモリキャッシュをクリア
        this.voiceCache.clear();
        console.log('Voice memory cache cleared');
        
        // IndexedDBキャッシュをクリア
        if (this.db) {
            try {
                const transaction = this.db.transaction(['voices'], 'readwrite');
                const store = transaction.objectStore('voices');
                await new Promise((resolve, reject) => {
                    const request = store.clear();
                    request.onsuccess = () => {
                        console.log('IndexedDB voice cache cleared');
                        resolve();
                    };
                    request.onerror = () => {
                        console.error('Error clearing IndexedDB cache:', request.error);
                        reject(request.error);
                    };
                });
                return true;
            } catch (error) {
                console.error('Error clearing IndexedDB cache:', error);
                return false;
            }
        }
        
        return true;
    }

    // IndexedDBキャッシュサイズを取得
    async getCacheInfo() {
        if (!this.db) return { count: 0, memoryCount: this.voiceCache.size };
        
        try {
            const transaction = this.db.transaction(['voices'], 'readonly');
            const store = transaction.objectStore('voices');
            
            const count = await new Promise((resolve, reject) => {
                const request = store.count();
                request.onsuccess = () => resolve(request.result);
                request.onerror = () => reject(request.error);
            });
            
            return {
                indexedDBCount: count,
                memoryCount: this.voiceCache.size
            };
        } catch (error) {
            console.error('Error getting cache info:', error);
            return { indexedDBCount: 0, memoryCount: this.voiceCache.size };
        }
    }

    // 開発用：メモリキャッシュのみクリア
    clearMemoryCache() {
        this.voiceCache.clear();
        console.log('Voice memory cache cleared');
    }

    // VOICEVOX の利用可能性を取得
    isVoicevoxAvailable() {
        return this.isAvailable;
    }
}