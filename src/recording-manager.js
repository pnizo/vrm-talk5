// Recording System for VRM Talk
export class RecordingManager {
    constructor(vrmTalkSystem) {
        this.vrmTalkSystem = vrmTalkSystem;
        
        // Recording properties
        this.isRecording = false;
        this.mediaRecorder = null;
        this.recordedChunks = [];
        this.recordingStartTime = 0;
        this.audioTimings = [];
        this.sceneAudioBuffers = new Map();
        this.soundEffectTimings = [];
        this.soundEffectBuffers = new Map();
        this.recordingMimeType = '';
    }

    async recordScenario() {
        if (!this.vrmTalkSystem.currentScenario || this.vrmTalkSystem.isPlaying || this.isRecording) {
            console.warn('Cannot record: scenario not loaded or already playing/recording');
            return;
        }

        // Wait for fonts to be ready before starting recording
        this.vrmTalkSystem.updateStatus('Ensuring fonts are ready...', 'loading');
        await this.ensureFontsReady();

        this.isRecording = true;
        this.recordedChunks = [];
        this.audioTimings = [];
        this.sceneAudioBuffers.clear();
        this.soundEffectTimings = [];
        this.soundEffectBuffers.clear();

        // Setup canvas recording
        const canvas = document.getElementById('webgl-canvas');
        const stream = canvas.captureStream(30); // 30 FPS

        // Try MP4 format first, fallback to WebM if not supported
        // let mimeType = 'video/mp4;codecs=avc1.42E01E';
        // if (!MediaRecorder.isTypeSupported(mimeType)) {
        //     mimeType = 'video/webm;codecs=vp8,opus';
        //     console.warn('MP4 not supported, falling back to WebM');
        // }
        
        // Use WebM with VP9 codec
        let mimeType = 'video/webm;codecs=vp9,opus';
        if (!MediaRecorder.isTypeSupported(mimeType)) {
            mimeType = 'video/webm;codecs=vp8,opus';
            console.warn('VP9 not supported, falling back to VP8');
        }

        this.mediaRecorder = new MediaRecorder(stream, {
            mimeType: mimeType,
            videoBitsPerSecond: 2500000  // 2.5 Mbps for good quality
        });
        
        // Note: MediaRecorder WebM output may not be seekable by default
        // Use auto_merge_video_audio.py for proper seekable WebM conversion

        // Store the recording format for later use
        this.recordingMimeType = mimeType;
        console.log('Recording with MIME type:', mimeType);

        this.mediaRecorder.ondataavailable = (event) => {
            if (event.data.size > 0) {
                this.recordedChunks.push(event.data);
            }
        };

        this.mediaRecorder.onstop = () => {
            this.processRecordedVideo();
        };

        // Update recording button state
        this._updateRecordingButton(true);

        this.vrmTalkSystem.updateStatus('Recording scenario...', 'loading');

        // Start recording with periodic data collection (every 1 second)
        // This helps prevent memory issues and ensures data is collected regularly
        this.mediaRecorder.start(1000);
        this.recordingStartTime = performance.now();
        
        // Monitor MediaRecorder state
        this.recordingMonitor = setInterval(() => {
            if (this.mediaRecorder && this.isRecording) {
                
                // Check if MediaRecorder stopped unexpectedly
                if (this.mediaRecorder.state === 'inactive' && this.isRecording) {
                    console.error('MediaRecorder stopped unexpectedly!');
                    this.isRecording = false;
                }
            }
        }, 2000); // Check every 2 seconds

        // Start scenario playback
        await this.playScenarioForRecording();
    }

    async playScenarioForRecording() {
        this.vrmTalkSystem.isPlaying = true;
        this.vrmTalkSystem.currentSceneIndex = 0;

        console.log('Starting scenario recording playback...');

        for (let i = 0; i < this.vrmTalkSystem.currentScenario.scenes.length; i++) {
            if (!this.isRecording) break; // Stop if recording was cancelled

            const scene = this.vrmTalkSystem.currentScenario.scenes[i];
            this.vrmTalkSystem.currentSceneIndex = i;

            console.log(`Recording scene ${i + 1}:`, scene);

            // Execute scene with recording options
            await this.vrmTalkSystem.executeScene(scene, {
                isRecording: true,
                sceneNumber: i + 1,
                recordingStartTime: this.recordingStartTime
            });
        }

        // Recording complete
        this.stopRecording();
    }

    stopRecording() {
        // Clear monitoring interval
        if (this.recordingMonitor) {
            clearInterval(this.recordingMonitor);
            this.recordingMonitor = null;
        }
        
        if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
            this.mediaRecorder.stop();
        }

        this.isRecording = false;
        this.vrmTalkSystem.isPlaying = false;

        // Reset record button
        this._updateRecordingButton(false);

        this.vrmTalkSystem.updateStatus('Processing recording...', 'loading');
    }

    async processRecordedVideo() {
        console.log('Processing recorded video and audio...');

        // Create video blob with the correct MIME type
        const videoBlob = new Blob(this.recordedChunks, { type: this.recordingMimeType });

        // Convert video to MP4 format (if needed, can be done in post-processing)
        const recordingEndTime = performance.now();
        const totalDuration = (recordingEndTime - this.recordingStartTime) / 1000;

        // Create timing.json
        const timingData = {
            timestamp: new Date().toISOString().replace(/[:.]/g, '-').slice(0, -5),
            recordingStartTime: this.recordingStartTime,
            totalDuration: totalDuration,
            audioTimings: this.audioTimings,
            soundEffectTimings: this.soundEffectTimings
        };

        // Create scenario.json (copy of current scenario)
        const scenarioData = JSON.stringify(this.vrmTalkSystem.currentScenario, null, 2);

        // Generate ZIP file
        await this.createRecordingZip(videoBlob, timingData, scenarioData);

        this.vrmTalkSystem.updateStatus('Recording completed and downloaded', 'ready');
    }

    async createRecordingZip(videoBlob, timingData, scenarioData) {
        console.log('Creating ZIP archive...');
        
        const timestamp = timingData.timestamp;
        const zip = new JSZip();
        
        // Add video file with appropriate extension
        const videoExtension = this.recordingMimeType.includes('mp4') ? 'mp4' : 'webm';
        zip.file(`scenario_video.${videoExtension}`, videoBlob);
        
        // Add timing.json
        zip.file('timing.json', JSON.stringify(timingData, null, 2));
        
        // Add scenario.json
        zip.file('scenario.json', scenarioData);
        
        // Create audio folder and add audio files
        const audioFolder = zip.folder('audio');
        for (const [filename, audioBuffer] of this.sceneAudioBuffers) {
            audioFolder.file(filename, audioBuffer);
        }
        
        // Create sound effects folder and add SE files
        const soundFolder = zip.folder('sound');
        for (const [filename, soundBuffer] of this.soundEffectBuffers) {
            soundFolder.file(filename, soundBuffer);
        }
        
        // Add README.txt with instructions
        const readmeContent = `VRM Talk 5 Recording Export
Generated: ${new Date().toISOString()}

Files included:
- scenario_video.${videoExtension}: Recorded video of the scenario
- scenario.json: Original scenario configuration
- timing.json: Audio timing information for synchronization
- audio/: Folder containing individual voice audio files
- sound/: Folder containing sound effect files

Recording Format: ${this.recordingMimeType}

To merge video and audio:
Use the auto_merge_video_audio.py script from vrm-talk5 project.

Audio files format: scene_N_character_X.wav
Where N is scene number and X is character (character_a or character_b)

Sound effect files format: se_N_soundfile.wav
Where N is scene number and soundfile is the original filename
`;
        zip.file('README.txt', readmeContent);
        
        try {
            // Generate ZIP file
            const zipBlob = await zip.generateAsync({
                type: 'blob',
                compression: 'DEFLATE',
                compressionOptions: {
                    level: 6
                }
            });
            
            // Download ZIP file
            const zipUrl = URL.createObjectURL(zipBlob);
            this.downloadFile(zipUrl, `vrm-talk5-recording-${timestamp}.zip`);
            
            // Clean up URL
            setTimeout(() => {
                URL.revokeObjectURL(zipUrl);
            }, 1000);
            
            console.log('ZIP archive created and download initiated');
            
        } catch (error) {
            console.error('Error creating ZIP archive:', error);
            this.vrmTalkSystem.updateStatus('Error creating ZIP archive: ' + error.message, 'error');
        }
    }

    downloadFile(url, filename) {
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
    }

    // Helper methods for consolidating duplicate logic
    _calculateRelativeStartTime(recordingStartTime) {
        return recordingStartTime ? (performance.now() - recordingStartTime) / 1000 : 0;
    }

    _generateAudioFileName(sceneNumber, speaker) {
        return `scene_${sceneNumber}_${speaker}.wav`;
    }

    _generateSoundFileName(sceneNumber, soundFile) {
        return `se_${sceneNumber}_${soundFile.replace(/[^a-zA-Z0-9.]/g, '_')}`;
    }

    _storeAudioTiming(audioFileName, relativeStartTime, text, duration, sceneNumber) {
        this.audioTimings.push({
            audioFile: audioFileName,
            startTime: relativeStartTime,
            text: text,
            duration: duration,
            index: sceneNumber
        });
    }

    _storeSoundTiming(seFileName, originalFile, relativeStartTime, volumeScale, sceneNumber) {
        this.soundEffectTimings.push({
            soundFile: seFileName,
            originalFile: originalFile,
            startTime: relativeStartTime,
            volumeScale: volumeScale,
            index: sceneNumber
        });
    }

    _updateRecordingButton(isRecording) {
        const recordBtn = document.getElementById('record-scenario');
        recordBtn.disabled = isRecording;
        recordBtn.textContent = isRecording ? 'Recording...' : 'Record Scenario';
    }

    async _decodeAudioBuffer(audioBuffer) {
        const audioContext = new (window.AudioContext || window.webkitAudioContext)();
        return await audioContext.decodeAudioData(audioBuffer.slice(0));
    }

    async _playAudioWithCleanup(audioBlob, volumeScale = 1.0) {
        const soundUrl = URL.createObjectURL(audioBlob);
        const audio = new Audio(soundUrl);
        audio.volume = Math.min(volumeScale, 1.0);
        
        return new Promise((resolve) => {
            const cleanup = () => {
                URL.revokeObjectURL(soundUrl);
                resolve();
            };
            
            audio.addEventListener('ended', cleanup);
            audio.addEventListener('error', (error) => {
                console.error('Audio playback error:', error);
                cleanup();
            });
            
            audio.play();
        });
    }

    async handleVoiceForRecording(text, speakerId, speed, speaker, sceneNumber, recordingStartTime) {
        console.log(`Recording voice with lip-sync: "${text}" (speaker: ${speakerId}, character: ${speaker})`);

        const audioBuffer = await this.vrmTalkSystem.voiceSynthesizer.synthesizeVoice(text, speakerId, speed);
        
        if (audioBuffer) {
            // Store audio buffer for later export
            const audioFileName = this._generateAudioFileName(sceneNumber, speaker);
            this.sceneAudioBuffers.set(audioFileName, audioBuffer);

            // Get audio duration and record timing
            const decodedAudio = await this._decodeAudioBuffer(audioBuffer);
            const duration = decodedAudio.duration;

            const relativeStartTime = this._calculateRelativeStartTime(recordingStartTime);
            if (relativeStartTime > 0) {
                this._storeAudioTiming(audioFileName, relativeStartTime, text, duration, sceneNumber);
            }

            // Play with lip-sync during recording
            const vrm = speaker === 'character_a' ? this.vrmTalkSystem.vrmA : this.vrmTalkSystem.vrmB;
            const lipSync = speaker === 'character_a' ? this.vrmTalkSystem.lipSyncA : this.vrmTalkSystem.lipSyncB;
            return this.playVoiceWithLipSyncForRecording(audioBuffer, speaker);
        } else {
            // Fallback timing if no voice synthesis
            const estimatedDuration = text.length * 100;
            await new Promise(resolve => setTimeout(resolve, estimatedDuration));
        }
    }

    // Recording時のリップシンク付き音声再生（通常再生と統一）
    async playVoiceWithLipSyncForRecording(audioBuffer, speaker) {
        const vrm = speaker === 'character_a' ? this.vrmTalkSystem.vrmA : this.vrmTalkSystem.vrmB;
        const lipSync = speaker === 'character_a' ? this.vrmTalkSystem.lipSyncA : this.vrmTalkSystem.lipSyncB;
        
        
        if (!vrm || !lipSync) {
            console.warn(`Missing VRM or LipSync for ${speaker} - falling back to regular playback`);
            // Fallback to regular voice playback
            return this.vrmTalkSystem.voiceSynthesizer.playVoice(audioBuffer);
        }

        try {
            console.log(`Starting recording lip-sync playback for ${speaker}`);
            
            // Use the same method as normal playback for consistency
            const result = await this.vrmTalkSystem.voiceManager.playAudioWithLipSync(audioBuffer, vrm, lipSync);
            return result;
            
        } catch (error) {
            console.error('Error in playVoiceWithLipSyncForRecording:', error);
            // Fallback to regular audio playback
            if (audioBuffer) {
                return this.vrmTalkSystem.voiceSynthesizer.playVoice(audioBuffer);
            }
        }
    }

    // Recording時のSE音声処理
    async handleSoundForRecording(soundFile, sceneNumber, recordingStartTime, volumeScale = 1.0) {
        console.log(`Recording SE: "${soundFile}" (scene: ${sceneNumber})`);

        try {
            // Load sound file
            const soundBlob = await this.vrmTalkSystem.assetLoader.loadMediaFile(soundFile);
            const soundArrayBuffer = await soundBlob.arrayBuffer();
            
            // Store sound effect for later export
            const seFileName = this._generateSoundFileName(sceneNumber, soundFile);
            this.soundEffectBuffers.set(seFileName, soundArrayBuffer);
            
            // Record timing
            const relativeStartTime = this._calculateRelativeStartTime(recordingStartTime);
            if (relativeStartTime > 0) {
                this._storeSoundTiming(seFileName, soundFile, relativeStartTime, volumeScale, sceneNumber);
            }
            
            // Play sound during recording with cleanup handling
            return await this._playAudioWithCleanup(soundBlob, volumeScale);
            
        } catch (error) {
            console.error(`Error handling SE for recording ${soundFile}:`, error);
        }
    }

    /**
     * Ensure all fonts are ready before starting recording
     */
    async ensureFontsReady() {
        try {
            // Wait for document fonts to be ready
            await document.fonts.ready;
            
            // Additionally wait for FontLoader to complete if available
            if (this.vrmTalkSystem.fontLoader && this.vrmTalkSystem.isFontLoading) {
                // Wait for font loading to complete
                let attempts = 0;
                const maxAttempts = 50; // 5 seconds max wait
                while (this.vrmTalkSystem.isFontLoading && attempts < maxAttempts) {
                    await new Promise(resolve => setTimeout(resolve, 100));
                    attempts++;
                }
            }
            
            // Force a small additional delay to ensure fonts are fully applied
            await new Promise(resolve => setTimeout(resolve, 200));
            
            console.log('Fonts are ready for recording');
        } catch (error) {
            console.warn('Error waiting for fonts to be ready:', error);
            // Continue anyway - don't block recording
        }
    }
}