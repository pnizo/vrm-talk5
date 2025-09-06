// Voice and Lip-Sync System for VRM Talk
export class VoiceManager {
    constructor(vrmTalkSystem) {
        this.vrmTalkSystem = vrmTalkSystem;
    }

    // Get character voice settings from scenario
    getCharacterVoiceSettings(character) {
        if (this.vrmTalkSystem.currentScenario?.characters?.[character]?.voice) {
            const voice = this.vrmTalkSystem.currentScenario.characters[character].voice;
            return {
                speakerId: voice.speaker_id || 0,
                speed: voice.speed || 1.0
            };
        }
        return { speakerId: 0, speed: 1.0 };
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
                        const character = this.vrmTalkSystem.currentScenario.characters[scene.speaker];
                        let speakerId = 0;
                        let speed = 1.0;
                        
                        if (character && character.voice) {
                            speakerId = character.voice.speaker_id || 0;
                            speed = character.voice.speed || 1.0;
                        }
                        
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
                try {
                    // Check if already in cache
                    const filename = await this.vrmTalkSystem.voiceSynthesizer.generateVoiceFilename(task.speakerId, task.speed, task.text);
                    const isInCache = await this.vrmTalkSystem.voiceSynthesizer.checkCachedVoice(filename);
                    if (isInCache) {
                        skipped++;
                        console.log(`Skipped (already cached): "${task.text}"`);
                        continue;
                    }

                    console.log(`Processing: "${task.text}" (speaker: ${task.speakerId}, speed: ${task.speed})`);
                    
                    // Synthesize and cache the voice
                    await this.vrmTalkSystem.voiceSynthesizer.synthesizeVoice(task.text, task.speakerId, task.speed);
                    processed++;
                    
                    // Update status
                    this.vrmTalkSystem.updateStatus(`Building voice cache... ${processed}/${voiceTasks.length}`, 'loading');
                    
                    // Small delay to prevent overwhelming the API
                    await new Promise(resolve => setTimeout(resolve, 100));
                    
                } catch (error) {
                    console.error(`Failed to process voice task for "${task.text}":`, error);
                    failed++;
                }
            }

            this.vrmTalkSystem.updateStatus(`Voice cache built: ${processed} processed, ${skipped} skipped, ${failed} failed`, 'ready');
            console.log(`Voice cache build complete: ${processed} processed, ${skipped} skipped, ${failed} failed`);

        } catch (error) {
            this.vrmTalkSystem.updateStatus('Error building voice cache: ' + error.message, 'error');
            console.error('Error building voice cache:', error);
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
            this.vrmTalkSystem.updateStatus('Error clearing voice cache: ' + error.message, 'error');
            console.error('Error clearing voice cache:', error);
        }
    }

    setCharacterExpression(speaker, expression, intensity = 1.0) {
        const vrm = speaker === 'character_a' ? this.vrmTalkSystem.vrmA : this.vrmTalkSystem.vrmB;
        if (vrm && this.vrmTalkSystem.facialAnimation) {
            this.vrmTalkSystem.facialAnimation.transitionToExpression(vrm, expression, 0.3);
        } else {
        }
    }

    // Voice with lip-sync playback
    async playVoiceWithLipSync(text, speakerId = 0, speed = 1.0, speaker = 'character_a') {
        console.log(`Playing voice with lip-sync: "${text}" (speaker: ${speakerId}, character: ${speaker})`);
        
        const vrm = speaker === 'character_a' ? this.vrmTalkSystem.vrmA : this.vrmTalkSystem.vrmB;
        const lipSync = speaker === 'character_a' ? this.vrmTalkSystem.lipSyncA : this.vrmTalkSystem.lipSyncB;
        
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
            
            // Create audio element for lip-sync analysis
            const audioBlob = new Blob([audioBuffer], { type: 'audio/wav' });
            const audioUrl = URL.createObjectURL(audioBlob);
            const audioElement = new Audio(audioUrl);
            
            // Connect audio for analysis
            const connected = lipSync.connectAudioSource(audioElement);
            
            if (connected) {
                // Start lip-sync analysis
                lipSync.startAnalysis(vrm);
                
                // Play audio
                audioElement.play();
                
                // Wait for playback to complete
                return new Promise((resolve) => {
                    audioElement.addEventListener('ended', () => {
                        // Stop analysis and clean up
                        lipSync.stopAnalysis();
                        URL.revokeObjectURL(audioUrl);
                        resolve();
                    });
                    
                    audioElement.addEventListener('error', (e) => {
                        console.error('Audio playback error:', e);
                        lipSync.stopAnalysis();
                        URL.revokeObjectURL(audioUrl);
                        resolve();
                    });
                });
            } else {
                // Fallback without lip-sync
                console.warn('Could not connect audio for lip-sync, playing without lip-sync');
                audioElement.play();
                
                return new Promise((resolve) => {
                    audioElement.addEventListener('ended', () => {
                        URL.revokeObjectURL(audioUrl);
                        resolve();
                    });
                    
                    audioElement.addEventListener('error', (e) => {
                        console.error('Audio playback error:', e);
                        URL.revokeObjectURL(audioUrl);
                        resolve();
                    });
                });
            }
            
        } catch (error) {
            console.error('Error in playAudioWithLipSync:', error);
            // Fallback to regular voice playback
            return this.vrmTalkSystem.voiceSynthesizer.playVoice(audioBuffer);
        }
    }

    // Recording時のリップシンク付き音声再生（統一されたメソッド）
    async playVoiceWithLipSyncForRecording(audioBuffer, speaker) {
        const vrm = speaker === 'character_a' ? this.vrmTalkSystem.vrmA : this.vrmTalkSystem.vrmB;
        const lipSync = speaker === 'character_a' ? this.vrmTalkSystem.lipSyncA : this.vrmTalkSystem.lipSyncB;
        
        if (!vrm || !lipSync) {
            // Fallback to regular voice playback
            return this.vrmTalkSystem.voiceSynthesizer.playVoice(audioBuffer);
        }

        try {
            console.log(`Starting recording lip-sync playback for ${speaker}`);
            
            // Use the same method as normal playback for consistency
            return await this.playAudioWithLipSync(audioBuffer, vrm, lipSync);
            
        } catch (error) {
            console.error('Error in playVoiceWithLipSyncForRecording:', error);
            // Fallback to regular audio playback
            if (audioBuffer) {
                return this.vrmTalkSystem.voiceSynthesizer.playVoice(audioBuffer);
            }
        }
    }
}