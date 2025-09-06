export class LipSyncSystem {
    constructor(facialAnimation) {
        this.facialAnimation = facialAnimation;
        this.audioContext = null;
        this.analyzer = null;
        this.dataArray = null;
        this.isAnalyzing = false;
        
        this.phonemeThresholds = {
            a: { freq: [700, 1100], intensity: 0.3 },
            i: { freq: [200, 400], intensity: 0.3 },
            u: { freq: [200, 500], intensity: 0.2 },
            e: { freq: [400, 600], intensity: 0.3 },
            o: { freq: [400, 800], intensity: 0.3 }
        };
        
        this.currentPhoneme = null;
        this.phonemeHistory = [];
        this.smoothingFactor = 0.3;
        this.silenceThreshold = 0.01;
        this.phonemeChangeThreshold = 0.1;
        this.phonemeTransitionDuration = 0.08; // 80ms for smooth transitions
        
        this.frameCount = 0;
        this.analysisInterval = 2;
    }

    async initializeAudioContext() {
        if (!this.audioContext) {
            this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
            this.analyzer = this.audioContext.createAnalyser();
            this.analyzer.fftSize = 2048;
            this.analyzer.smoothingTimeConstant = 0.3;
            
            const bufferLength = this.analyzer.frequencyBinCount;
            this.dataArray = new Uint8Array(bufferLength);
        }
        
        if (this.audioContext.state === 'suspended') {
            await this.audioContext.resume();
        }
    }

    connectAudioSource(audioElement) {
        if (!this.audioContext || !this.analyzer) {
            console.warn('Missing audioContext or analyzer - cannot connect audio source');
            return false;
        }
        
        try {
            const source = this.audioContext.createMediaElementSource(audioElement);
            source.connect(this.analyzer);
            this.analyzer.connect(this.audioContext.destination);
            return true;
        } catch (error) {
            console.warn('Failed to connect audio source:', error);
            return false;
        }
    }

    startAnalysis(vrm) {
        if (!this.audioContext || !this.analyzer || this.isAnalyzing) return;
        
        this.isAnalyzing = true;
        this.frameCount = 0;
        this.analyzeAudio(vrm);
    }

    stopAnalysis(vrm) {
        this.isAnalyzing = false;
        if (vrm && this.facialAnimation) {
            this.facialAnimation.clearPhonemes(vrm);
        }
        this.currentPhoneme = null;
        this.phonemeHistory = [];
    }

    analyzeAudio(vrm) {
        if (!this.isAnalyzing || !this.analyzer) return;

        this.frameCount++;
        
        if (this.frameCount % this.analysisInterval === 0) {
            this.analyzer.getByteFrequencyData(this.dataArray);
            
            const volume = this.calculateVolume();
            
            if (volume > this.silenceThreshold) {
                const detectedPhoneme = this.detectPhoneme();
                this.updatePhoneme(vrm, detectedPhoneme);
            } else {
                this.updatePhoneme(vrm, null);
            }
        }

        if (this.isAnalyzing) {
            requestAnimationFrame(() => this.analyzeAudio(vrm));
        }
    }

    calculateVolume() {
        let sum = 0;
        for (let i = 0; i < this.dataArray.length; i++) {
            sum += this.dataArray[i];
        }
        return sum / this.dataArray.length / 255.0;
    }

    detectPhoneme() {
        const phonemeScores = this._calculatePhonemeScores();
        return this._findBestPhoneme(phonemeScores);
    }

    updatePhoneme(vrm, newPhoneme) {
        this._updatePhonemeHistory(newPhoneme);
        
        const smoothedPhoneme = this.getSmoothedPhoneme();
        
        if (smoothedPhoneme !== this.currentPhoneme) {
            this.currentPhoneme = smoothedPhoneme;
            this._applyPhonemeToVRM(vrm, smoothedPhoneme);
        }
    }

    getSmoothedPhoneme() {
        if (this.phonemeHistory.length === 0) return null;
        
        const phonemeCounts = this._countPhonemes();
        const mostFrequent = this._findMostFrequentPhoneme(phonemeCounts);
        
        const threshold = Math.ceil(this.phonemeHistory.length * this.smoothingFactor);
        return phonemeCounts[mostFrequent] >= threshold ? mostFrequent : null;
    }

    setPhonemeManually(vrm, phoneme) {
        if (this.facialAnimation) {
            const validPhoneme = phoneme && this.facialAnimation.phonemes[phoneme] ? phoneme : null;
            this._applyPhonemeToVRM(vrm, validPhoneme);
        }
    }

    // Helper methods to reduce code duplication
    _calculatePhonemeScores() {
        const sampleRate = this.audioContext.sampleRate;
        const binSize = sampleRate / this.analyzer.fftSize;
        const phonemeScores = {};
        
        Object.entries(this.phonemeThresholds).forEach(([phoneme, config]) => {
            const startBin = Math.floor(config.freq[0] / binSize);
            const endBin = Math.floor(config.freq[1] / binSize);
            
            let energy = 0;
            let count = 0;
            
            for (let i = startBin; i <= endBin && i < this.dataArray.length; i++) {
                energy += this.dataArray[i];
                count++;
            }
            
            phonemeScores[phoneme] = count > 0 ? (energy / count / 255.0) : 0;
        });
        
        return phonemeScores;
    }

    _findBestPhoneme(phonemeScores) {
        let bestPhoneme = null;
        let bestScore = 0;
        
        Object.entries(phonemeScores).forEach(([phoneme, score]) => {
            if (score > bestScore && score > this.phonemeThresholds[phoneme].intensity) {
                bestScore = score;
                bestPhoneme = phoneme;
            }
        });
        
        return bestPhoneme;
    }

    _updatePhonemeHistory(newPhoneme) {
        this.phonemeHistory.push(newPhoneme);
        if (this.phonemeHistory.length > 5) {
            this.phonemeHistory.shift();
        }
    }

    _countPhonemes() {
        const phonemeCounts = {};
        this.phonemeHistory.forEach(phoneme => {
            if (phoneme) {
                phonemeCounts[phoneme] = (phonemeCounts[phoneme] || 0) + 1;
            }
        });
        return phonemeCounts;
    }

    _findMostFrequentPhoneme(phonemeCounts) {
        let mostFrequent = null;
        let maxCount = 0;
        
        Object.entries(phonemeCounts).forEach(([phoneme, count]) => {
            if (count > maxCount) {
                maxCount = count;
                mostFrequent = phoneme;
            }
        });
        
        return mostFrequent;
    }

    _applyPhonemeToVRM(vrm, phoneme) {
        if (!this.facialAnimation) return;
        
        if (phoneme) {
            this.facialAnimation.transitionToPhoneme(vrm, phoneme, 0.8, this.phonemeTransitionDuration);
        } else {
            this.facialAnimation.clearPhonemes(vrm);
        }
    }

}