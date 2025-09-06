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
        const transaction = this._createDBTransaction('voices', 'readonly');
        if (!transaction) return null;
        
        const store = transaction.objectStore('voices');
        const request = store.get(filename);
        
        const result = await this._createDBPromise(
            request,
            null,
            'Error reading from IndexedDB:'
        );
        
        if (result && result.audioBuffer) {
            console.log(`Found cached voice in IndexedDB: ${filename}`);
            return result.audioBuffer;
        }
        return null;
    }

    // IndexedDBに音声キャッシュを保存
    async saveCachedVoiceToDB(filename, audioBuffer) {
        const transaction = this._createDBTransaction('voices', 'readwrite');
        if (!transaction) return false;
        
        const store = transaction.objectStore('voices');
        const voiceData = {
            filename: filename,
            audioBuffer: audioBuffer,
            timestamp: Date.now()
        };
        
        const request = store.put(voiceData);
        
        return await this._createSimpleDBPromise(
            request,
            () => console.log(`Voice saved to IndexedDB: ${filename}`),
            (error) => console.error('Error saving to IndexedDB:', error)
        );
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
            // Check memory cache first
            const memoryResult = await this._checkMemoryCache(filename);
            if (memoryResult) return true;
            
            // Check IndexedDB cache
            const indexedDBResult = await this._checkAndLoadFromIndexedDB(filename);
            if (indexedDBResult) return true;
            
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
            const filename = await this.generateVoiceFilename(speakerId, speed, text);

            // Check memory cache first
            const memoryResult = await this._checkMemoryCache(filename);
            if (memoryResult) {
                console.log(`Using memory cached voice: ${filename}`);
                return memoryResult;
            }

            // Check IndexedDB cache
            const indexedDBResult = await this._checkAndLoadFromIndexedDB(filename);
            if (indexedDBResult) {
                console.log(`Using IndexedDB cached voice: ${filename}`);
                return indexedDBResult;
            }

            // Synthesize new voice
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
            // Step 1: Create audio query
            console.log(`Creating audio query for speaker ${speakerId}, speed ${speed}`);
            const queryResponse = await this._makeVoicevoxRequest(
                `/audio_query?text=${encodeURIComponent(text)}&speaker=${speakerId}`
            );

            const audioQuery = await queryResponse.json();
            audioQuery.speedScale = speed; // Apply speed setting

            // Step 2: Synthesize audio
            console.log('Synthesizing audio with VOICEVOX...');
            const synthesisResponse = await this._makeVoicevoxRequest(
                `/synthesis?speaker=${speakerId}`,
                { body: JSON.stringify(audioQuery) }
            );

            const audioBuffer = await synthesisResponse.arrayBuffer();
            
            // Cache in memory and IndexedDB
            this.voiceCache.set(filename, audioBuffer);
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
            const audioContext = this._createAudioContext();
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
            // Fallback timing when VOICEVOX is not available
            await this._estimatePlaybackTime(text);
        }
    }

    // キャッシュクリア機能
    async clearAllCache() {
        // Clear memory cache
        this.clearMemoryCache();
        
        // Clear IndexedDB cache
        const transaction = this._createDBTransaction('voices', 'readwrite');
        if (!transaction) return true;
        
        const store = transaction.objectStore('voices');
        const request = store.clear();
        
        const success = await this._createSimpleDBPromise(
            request,
            () => console.log('IndexedDB voice cache cleared'),
            (error) => console.error('Error clearing IndexedDB cache:', error)
        );
        
        return success;
    }

    // IndexedDBキャッシュサイズを取得
    async getCacheInfo() {
        const memoryCount = this.voiceCache.size;
        
        const transaction = this._createDBTransaction('voices', 'readonly');
        if (!transaction) return { indexedDBCount: 0, memoryCount };
        
        try {
            const store = transaction.objectStore('voices');
            const request = store.count();
            
            const count = await this._createDBPromise(
                request,
                null,
                'Error getting cache info:'
            );
            
            return {
                indexedDBCount: count || 0,
                memoryCount: memoryCount
            };
        } catch (error) {
            console.error('Error getting cache info:', error);
            return { indexedDBCount: 0, memoryCount };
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

    // Helper methods for consolidating duplicate logic
    _createDBTransaction(storeName, mode = 'readonly') {
        if (!this.db) return null;
        return this.db.transaction([storeName], mode);
    }

    _createDBPromise(request, successMessage = null, errorMessage = null) {
        return new Promise((resolve, reject) => {
            request.onsuccess = () => {
                if (successMessage && request.result) {
                    console.log(successMessage);
                }
                resolve(request.result);
            };
            request.onerror = () => {
                if (errorMessage) {
                    console.error(errorMessage, request.error);
                }
                resolve(null);
            };
        });
    }

    _createSimpleDBPromise(request, successCallback = null, errorCallback = null) {
        return new Promise((resolve) => {
            request.onsuccess = () => {
                if (successCallback) successCallback();
                resolve(true);
            };
            request.onerror = () => {
                if (errorCallback) errorCallback(request.error);
                resolve(false);
            };
        });
    }

    async _checkMemoryCache(filename) {
        if (this.voiceCache.has(filename)) {
            console.log(`Found in memory cache: ${filename}`);
            return this.voiceCache.get(filename);
        }
        return null;
    }

    async _checkAndLoadFromIndexedDB(filename) {
        const audioBuffer = await this.getCachedVoiceFromDB(filename);
        if (audioBuffer) {
            // Cache in memory for faster access
            this.voiceCache.set(filename, audioBuffer);
            console.log(`Found in IndexedDB cache: ${filename}`);
            return audioBuffer;
        }
        return null;
    }

    async _makeVoicevoxRequest(endpoint, options = {}) {
        const url = `${this.baseUrl}${endpoint}`;
        console.log(`Making VOICEVOX request: ${endpoint}`);
        
        const response = await fetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                ...options.headers
            },
            ...options
        });

        if (!response.ok) {
            throw new Error(`VOICEVOX request failed (${endpoint}): ${response.statusText}`);
        }

        return response;
    }

    _createAudioContext() {
        return new (window.AudioContext || window.webkitAudioContext)();
    }

    async _estimatePlaybackTime(text) {
        // Fallback timing estimation based on text length
        const estimatedDuration = text.length * 100; // 文字数 * 100ms の概算
        await new Promise(resolve => setTimeout(resolve, estimatedDuration));
    }
}