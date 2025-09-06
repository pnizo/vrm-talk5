// Voice and Lip-Sync System for VRM Talk
export class VoiceManager {
    constructor(vrmTalkSystem) {
        this.vrmTalkSystem = vrmTalkSystem;
    }

    // Get character voice settings from scenario
    getCharacterVoiceSettings(character) {
        return this._getCharacterVoiceConfig(character);
    }

    async buildVoiceCache() {
        if (!this.vrmTalkSystem.currentScenario) {
            this.vrmTalkSystem.updateStatus('Please load a scenario first', 'error');
            return;
        }

        if (!this.vrmTalkSystem.voiceSynthesizer.isVoicevoxAvailable()) {
            this.vrmTalkSystem.updateStatus('VOICEVOX not available - cannot build voice cache', 'error');
            return;
        }

        this.vrmTalkSystem.updateStatus('Building voice cache...', 'loading');
        console.log('Starting voice cache build...');

        try {
            // Collect all text from scenes
            const voiceTasks = [];
            
            if (this.vrmTalkSystem.currentScenario.scenes) {
                for (const scene of this.vrmTalkSystem.currentScenario.scenes) {
                    if (scene.speaker && scene.text) {
                        // Get character voice settings
                        const { speakerId, speed } = this._getCharacterVoiceConfig(scene.speaker);
                        
                        voiceTasks.push({
                            text: scene.text,
                            speakerId: speakerId,
                            speed: speed,
                            speaker: scene.speaker
                        });
                    }
                }
            }

            console.log(`Found ${voiceTasks.length} voice tasks to process`);
            
            let processed = 0;
            let skipped = 0;
            let failed = 0;

            // Process each voice task
            for (const task of voiceTasks) {
                const result = await this._processVoiceTask(task, processed, voiceTasks.length);
                
                if (result.processed) processed++;
                if (result.skipped) skipped++;
                if (result.failed) failed++;
            }

            this.vrmTalkSystem.updateStatus(`Voice cache built: ${processed} processed, ${skipped} skipped, ${failed} failed`, 'ready');
            console.log(`Voice cache build complete: ${processed} processed, ${skipped} skipped, ${failed} failed`);

        } catch (error) {
            this._updateStatusWithError('building voice cache', error);
        }
    }

    async clearVoiceCache() {
        try {
            this.vrmTalkSystem.updateStatus('Clearing voice cache...', 'loading');
            
            // Clear the cache
            await this.vrmTalkSystem.voiceSynthesizer.clearAllCache();
            
            this.vrmTalkSystem.updateStatus('Voice cache cleared', 'ready');
            console.log('Voice cache cleared successfully');
            
        } catch (error) {
            this._updateStatusWithError('clearing voice cache', error);
        }
    }

    setCharacterExpression(speaker, expression, intensity = 1.0) {
        const { vrm } = this._getCharacterObjects(speaker);
        if (vrm && this.vrmTalkSystem.facialAnimation) {
            this.vrmTalkSystem.facialAnimation.transitionToExpression(vrm, expression, 0.3);
        }
    }

    // Voice with lip-sync playback
    async playVoiceWithLipSync(text, speakerId = 0, speed = 1.0, speaker = 'character_a') {
        console.log(`Playing voice with lip-sync: "${text}" (speaker: ${speakerId}, character: ${speaker})`);
        
        const { vrm, lipSync } = this._getCharacterObjects(speaker);
        
        if (!vrm || !lipSync) {
            console.warn('VRM or LipSync system not available');
            return this.vrmTalkSystem.voiceSynthesizer.synthesizeAndPlay(text, speakerId, speed);
        }

        try {
            // Initialize audio context for lip-sync
            await lipSync.initializeAudioContext();
            
            // Get audio buffer
            const audioBuffer = await this.vrmTalkSystem.voiceSynthesizer.synthesizeVoice(text, speakerId, speed);
            
            if (audioBuffer) {
                // Play with lip-sync
                return this.playAudioWithLipSync(audioBuffer, vrm, lipSync);
            } else {
                // Fallback without audio
                const estimatedDuration = text.length * 100;
                await new Promise(resolve => setTimeout(resolve, estimatedDuration));
            }
        } catch (error) {
            console.error('Error playing voice with lip-sync:', error);
            // Fallback to regular voice synthesis
            return this.vrmTalkSystem.voiceSynthesizer.synthesizeAndPlay(text, speakerId, speed);
        }
    }

    async playAudioWithLipSync(audioBuffer, vrm, lipSync) {
        try {
            // Initialize lip-sync audio context first
            await lipSync.initializeAudioContext();
            
            const audioContext = new (window.AudioContext || window.webkitAudioContext)();
            const decodedAudio = await audioContext.decodeAudioData(audioBuffer.slice(0));
            
            // Setup audio playback
            const { audioElement, audioUrl } = await this._setupAudioPlayback(audioBuffer);
            
            // Connect audio for analysis
            const connected = lipSync.connectAudioSource(audioElement);
            
            if (connected) {
                // Start lip-sync analysis and play audio
                lipSync.startAnalysis(vrm);
                audioElement.play();
                
                // Wait for playback to complete with lip-sync
                return this._createAudioPromise(audioElement, audioUrl, lipSync, true);
            } else {
                // Fallback without lip-sync
                console.warn('Could not connect audio for lip-sync, playing without lip-sync');
                audioElement.play();
                
                return this._createAudioPromise(audioElement, audioUrl, null, false);
            }
            
        } catch (error) {
            console.error('Error in playAudioWithLipSync:', error);
            // Fallback to regular voice playback
            return this._fallbackToVoicePlayback(audioBuffer);
        }
    }

    // Recording時のリップシンク付き音声再生（統一されたメソッド）
    async playVoiceWithLipSyncForRecording(audioBuffer, speaker) {
        const { vrm, lipSync } = this._getCharacterObjects(speaker);
        
        if (!vrm || !lipSync) {
            return this._fallbackToVoicePlayback(audioBuffer);
        }

        try {
            console.log(`Starting recording lip-sync playback for ${speaker}`);
            return await this.playAudioWithLipSync(audioBuffer, vrm, lipSync);
        } catch (error) {
            console.error('Error in playVoiceWithLipSyncForRecording:', error);
            return this._fallbackToVoicePlayback(audioBuffer);
        }
    }

    // Helper methods for consolidating duplicate logic
    _getCharacterObjects(speaker) {
        const isCharacterA = speaker === 'character_a';
        return {
            vrm: isCharacterA ? this.vrmTalkSystem.vrmA : this.vrmTalkSystem.vrmB,
            lipSync: isCharacterA ? this.vrmTalkSystem.lipSyncA : this.vrmTalkSystem.lipSyncB
        };
    }

    _getCharacterVoiceConfig(character) {
        if (this.vrmTalkSystem.currentScenario?.characters?.[character]?.voice) {
            const voice = this.vrmTalkSystem.currentScenario.characters[character].voice;
            return {
                speakerId: voice.speaker_id || 0,
                speed: voice.speed || 1.0
            };
        }
        return { speakerId: 0, speed: 1.0 };
    }

    _fallbackToVoicePlayback(audioBuffer) {
        if (audioBuffer) {
            return this.vrmTalkSystem.voiceSynthesizer.playVoice(audioBuffer);
        }
        return Promise.resolve();
    }

    async _setupAudioPlayback(audioBuffer) {
        const audioBlob = new Blob([audioBuffer], { type: 'audio/wav' });
        const audioUrl = URL.createObjectURL(audioBlob);
        const audioElement = new Audio(audioUrl);
        return { audioElement, audioUrl };
    }

    _createAudioPromise(audioElement, audioUrl, lipSync = null, withLipSync = false) {
        return new Promise((resolve) => {
            const cleanup = () => {
                if (withLipSync && lipSync) {
                    lipSync.stopAnalysis();
                }
                URL.revokeObjectURL(audioUrl);
                resolve();
            };

            audioElement.addEventListener('ended', cleanup);
            audioElement.addEventListener('error', (e) => {
                console.error('Audio playback error:', e);
                cleanup();
            });
        });
    }

    async _processVoiceTask(task, processed, total) {
        try {
            // Check if already in cache
            const filename = await this.vrmTalkSystem.voiceSynthesizer.generateVoiceFilename(task.speakerId, task.speed, task.text);
            const isInCache = await this.vrmTalkSystem.voiceSynthesizer.checkCachedVoice(filename);
            
            if (isInCache) {
                console.log(`Skipped (already cached): "${task.text}"`);
                return { processed: false, skipped: true, failed: false };
            }

            console.log(`Processing: "${task.text}" (speaker: ${task.speakerId}, speed: ${task.speed})`);
            
            // Synthesize and cache the voice
            await this.vrmTalkSystem.voiceSynthesizer.synthesizeVoice(task.text, task.speakerId, task.speed);
            
            // Update status
            this.vrmTalkSystem.updateStatus(`Building voice cache... ${processed + 1}/${total}`, 'loading');
            
            // Small delay to prevent overwhelming the API
            await new Promise(resolve => setTimeout(resolve, 100));
            
            return { processed: true, skipped: false, failed: false };
        } catch (error) {
            console.error(`Failed to process voice task for "${task.text}":`, error);
            return { processed: false, skipped: false, failed: true };
        }
    }

    _updateStatusWithError(operation, error) {
        this.vrmTalkSystem.updateStatus(`Error ${operation}: ${error.message}`, 'error');
        console.error(`Error ${operation}:`, error);
    }
}