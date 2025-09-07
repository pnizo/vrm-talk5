// Scene Execution Engine for VRM Talk
export class SceneExecutor {
    constructor(vrmTalkSystem) {
        this.vrmTalkSystem = vrmTalkSystem;
        this.isPlaying = false;
        this._currentSceneIndex = 0;
        this.activeSounds = new Set(); // Track multiple active sounds
    }

    async playScenario() {
        if (!this.vrmTalkSystem.currentScenario || !this.vrmTalkSystem.vrmA || !this.vrmTalkSystem.vrmB) {
            this.vrmTalkSystem.updateStatus('Please load scenario and both VRM models first', 'error');
            return;
        }

        // Wait for fonts to be ready before starting scenario
        this.vrmTalkSystem.updateStatus('Ensuring fonts are ready...', 'loading');
        await this.ensureFontsReady();

        this.isPlaying = true;
        this._currentSceneIndex = 0;
        
        // Update play button state through main system
        this.vrmTalkSystem.updatePlayButtonState();
        
        const stopBtn = document.getElementById('stop-scenario');
        if (stopBtn) stopBtn.disabled = false;
        
        this.vrmTalkSystem.updateStatus('Playing scenario...', 'loading');
        this.playNextScene();
    }

    async playNextScene() {
        if (!this.isPlaying || this._currentSceneIndex >= this.vrmTalkSystem.currentScenario.scenes.length) {
            this.stopScenario();
            return;
        }

        const scene = this.vrmTalkSystem.currentScenario.scenes[this._currentSceneIndex];
        console.log('Playing scene:', scene);

        await this.executeScene(scene, { isRecording: false });

        this._currentSceneIndex++;
        
        if (this.isPlaying) {
            this.playNextScene();
        }
    }

    stopScenario() {
        this.isPlaying = false;
        this.vrmTalkSystem.isPlaying = false; // Sync with main system
        console.log('Scenario playback stopped');
        
        // Stop all active sounds
        for (const audio of this.activeSounds) {
            audio.pause();
        }
        this.activeSounds.clear();
        
        // Update play button state through main system
        this.vrmTalkSystem.updatePlayButtonState();
        
        const stopBtn = document.getElementById('stop-scenario');
        if (stopBtn) stopBtn.disabled = true;
        
        this.vrmTalkSystem.updateStatus('Scenario stopped', 'ready');
    }

    // 統合されたシーン実行関数
    async executeScene(scene, options = {}) {
        const { 
            isRecording = false, 
            sceneNumber = this._currentSceneIndex + 1,
            recordingStartTime = null 
        } = options;

        // Handle camera focus
        if (this.vrmTalkSystem.cameraController) {
            // Use pause_after as camera movement duration if specified
            const cameraDuration = scene.pause_after || 1.0;
            this.vrmTalkSystem.cameraController.setCameraFocus(scene.camera_focus, this.vrmTalkSystem.currentScenario?.camera_sequences, cameraDuration);
        }
        
        // Handle telop font settings if specified
        if (scene.speaker && this.vrmTalkSystem.telopSystem) {
            // Update font settings for this character if specified
            if (scene.font_type || scene.font) {
                this.vrmTalkSystem.telopSystem.updateFontSettings(scene.speaker, scene.font, scene.font_type);
            }
        }

        // Handle scene based on type
        if (scene.type === 'wait') {
            await this.wait(scene.duration || 1.0);
            return;
        }
        
        // Handle camera command
        if (scene.type === 'camera') {
            // For camera commands, pause_after is used as movement duration, not wait time
            // The camera transition itself handles the timing
            return;
        }
        
        // Handle media commands
        if (scene.type === 'media_add') {
            await this.executeMediaAdd(scene);
            return;
        }
        
        if (scene.type === 'media_del') {
            await this.executeMediaDel(scene);
            return;
        }
        
        if (scene.type === 'media_clear') {
            await this.executeMediaClear(scene);
            return;
        }
        
        // Handle sound command
        if (scene.type === 'sound') {
            await this.executeSound(scene, options);
            return;
        }

        // Handle speaking scene - require speaker
        if (!scene.speaker) return;

        // Handle speaking scene
        if (!isRecording) {
            this.vrmTalkSystem.updateStatus(`${scene.speaker}: ${scene.text}`, 'loading');
        }
        
        // Get character voice settings with ID mapping
        const characterKey = this._resolveCharacterKey(scene.speaker);
        const { speakerId, speed } = this._getVoiceSettings(characterKey);
        
        // Start animation and voice synthesis in parallel
        const animationPromises = [];
        const voicePromises = [];
        
        // Play animation if specified
        if (scene.animation) {
            animationPromises.push(this.vrmTalkSystem.animationManager.playSceneAnimation(scene, this.vrmTalkSystem.vrmaPlayerA, this.vrmTalkSystem.vrmaPlayerB));
        }
        
        // Set facial expression if specified
        if (scene.expression) {
            this.vrmTalkSystem.setCharacterExpression(scene.speaker, scene.expression);
        }
        
        // Display telop if text is provided (will be hidden when voice completes)
        if (scene.text && this.vrmTalkSystem.telopSystem) {
            console.log(`[SCENE] Showing telop for speaker: ${scene.speaker}, text: "${scene.text}"`);
            this.vrmTalkSystem.telopSystem.showTelopForCharacter(scene.speaker, scene.text, 0); // No auto-hide timeout
        }
        
        // Play voice if text is provided
        if (scene.text) {
            if (isRecording) {
                // Recording mode: handle audio buffer storage and timing
                voicePromises.push(this.vrmTalkSystem.recordingManager.handleVoiceForRecording(scene.text, speakerId, speed, scene.speaker, sceneNumber, recordingStartTime));
            } else {
                // Normal playback mode: use unified voice playback
                voicePromises.push(this.vrmTalkSystem.playVoiceWithLipSync(scene.text, speakerId, speed, scene.speaker));
            }
        }
        
        // Handle waiting based on command type
        if (scene.command === 'talk_nowait') {
            // For talk_nowait, start voice and animation in parallel but only wait for animation
            if (animationPromises.length > 0) {
                await Promise.all(animationPromises);
            }
            
            // For talk_nowait, hide telop when voice completes (but don't wait for voice)
            if (scene.text && this.vrmTalkSystem.telopSystem && voicePromises.length > 0) {
                voicePromises[0].then(() => {
                    this.vrmTalkSystem.telopSystem.hideTelopForCharacter(scene.speaker);
                }).catch(() => {
                    // Voice failed, still hide telop
                    this.vrmTalkSystem.telopSystem.hideTelopForCharacter(scene.speaker);
                });
            }
            
            // Only wait for scene.pause_after if specified (not for voice completion)
            if (scene.pause_after > 0) {
                await this.wait(scene.pause_after);
            }
            
        } else {
            // For regular talk commands, wait for both voice and animation completion
            const allPromises = [...voicePromises, ...animationPromises];
            if (allPromises.length > 0) {
                await Promise.all(allPromises);
            }
            
            // Hide telop when voice playback completes (before pause_after)
            if (scene.text && this.vrmTalkSystem.telopSystem) {
                this.vrmTalkSystem.telopSystem.hideTelopForCharacter(scene.speaker);
            }
            
            // Wait for additional pause time after voice+animation complete
            if (scene.pause_after > 0) {
                await this.wait(scene.pause_after);
            } else {
                // Default pause for talk commands if not specified
                const additionalPause = 1.0; // 1 second default pause for better pacing
                await this.wait(additionalPause);
            }
        }
    }

    wait(seconds) {
        return new Promise(resolve => {
            const duration = seconds * 1000;
            setTimeout(resolve, duration);
        });
    }

    async executeMediaAdd(scene) {
        await this._executeMediaOperation(scene, 'media_add');
    }

    async executeMediaDel(scene) {
        await this._executeMediaOperation(scene, 'media_del');
    }

    async executeMediaClear(scene) {
        try {
            console.log('Executing media_clear');
            
            this.vrmTalkSystem.mediaDisplaySystem.clearAll();
            this.vrmTalkSystem.uiManager.updateMediaDisplayList();
            this.vrmTalkSystem.uiManager.updateVideoControls();
            
            console.log('All media displays cleared');
            
        } catch (error) {
            console.error('Error in executeMediaClear:', error);
        }
    }

    async executeSound(scene, options = {}) {
        try {
            console.log('Executing sound:', scene);
            
            // Handle recording mode
            if (options.isRecording && this.vrmTalkSystem.recordingManager) {
                return await this.vrmTalkSystem.recordingManager.handleSoundForRecording(
                    scene.sound_file,
                    options.sceneNumber || 1,
                    options.recordingStartTime,
                    scene.volume_scale || 1.0
                );
            }
            
            if (!scene.sound_file) {
                console.warn('Sound command missing sound_file parameter');
                return;
            }
            
            // Load sound file from assets folder
            const soundPath = scene.sound_file.startsWith('./') ? scene.sound_file : `./assets/${scene.sound_file}`;
            console.log(`Loading sound file: ${soundPath}`);
            
            // Load audio file
            const soundBlob = await this.vrmTalkSystem.assetLoader.loadMediaFile(scene.sound_file);
            const soundUrl = URL.createObjectURL(soundBlob);
            
            // Create and configure audio element
            const audio = new Audio(soundUrl);
            audio.preload = 'auto';
            
            // Set volume (clamp between 0.0 and 2.0)
            const volumeScale = Math.max(0.0, Math.min(2.0, scene.volume_scale || 0.5));
            
            let gainNode = null;
            let audioContext = null;
            
            // Use Web Audio API for volume control > 1.0
            if (volumeScale > 1.0) {
                try {
                    audioContext = new (window.AudioContext || window.webkitAudioContext)();
                    const source = audioContext.createMediaElementSource(audio);
                    gainNode = audioContext.createGain();
                    
                    source.connect(gainNode);
                    gainNode.connect(audioContext.destination);
                    gainNode.gain.value = volumeScale;
                    
                    console.log(`Using Web Audio API for volume scale: ${volumeScale}`);
                } catch (error) {
                    console.warn('Web Audio API not available, limiting volume to 1.0:', error);
                    audio.volume = 1.0;
                }
            } else {
                // Use standard HTML5 audio volume control
                audio.volume = volumeScale;
                console.log(`Setting standard audio volume to: ${volumeScale}`);
            }
            
            // Add to active sounds for tracking
            this.activeSounds.add(audio);
            
            // Start waiting immediately (like talk_nowait)
            const waitPromise = scene.pause_after ? this.wait(scene.pause_after) : Promise.resolve();
            
            // Play sound
            const playPromise = new Promise((resolve, reject) => {
                audio.addEventListener('canplaythrough', () => {
                    console.log(`Playing sound: ${scene.sound_file}`);
                    audio.play().then(() => {
                        console.log(`Sound started: ${scene.sound_file}`);
                        resolve();
                    }).catch(reject);
                });
                
                audio.addEventListener('ended', () => {
                    console.log(`Sound finished: ${scene.sound_file}`);
                    this._cleanupAudioResources(soundUrl, audioContext, audio);
                });
                
                audio.addEventListener('error', (error) => {
                    console.error(`Error playing sound ${scene.sound_file}:`, error);
                    this._cleanupAudioResources(soundUrl, audioContext, audio);
                    reject(error);
                });
                
                // Start loading
                audio.load();
            });
            
            // Wait for sound to start playing, then continue with wait time
            await playPromise;
            await waitPromise;
            
        } catch (error) {
            console.error('Error in executeSound:', error);
        }
    }

    /**
     * Ensure all fonts are ready before starting scenario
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
            
            console.log('Fonts are ready for scenario execution');
        } catch (error) {
            console.warn('Error waiting for fonts to be ready:', error);
            // Continue anyway - don't block scenario execution
        }
    }

    // Helper methods for consolidating duplicate logic
    _resolveCharacterKey(speaker) {
        // Try direct match first
        if (this.vrmTalkSystem.currentScenario.characters && this.vrmTalkSystem.currentScenario.characters[speaker]) {
            return speaker;
        }
        
        // Try common mappings
        const mappings = {
            'char_a': 'character_a',
            'char_b': 'character_b',
            'character_a': 'character_a',
            'character_b': 'character_b',
            'A': 'character_a',
            'B': 'character_b'
        };
        
        return mappings[speaker] || speaker;
    }

    _getVoiceSettings(characterKey) {
        const character = this.vrmTalkSystem.currentScenario.characters[characterKey];
        let speakerId = 0;
        let speed = 1.0;
        
        if (character && character.voice) {
            speakerId = character.voice.speaker_id || 0;
            speed = character.voice.speed || 1.0;
        }
        
        return { speakerId, speed };
    }

    _updateMediaUI(success, mediaType) {
        if (success) {
            this.vrmTalkSystem.uiManager.updateMediaDisplayList();
            if (mediaType === 'movie') {
                this.vrmTalkSystem.uiManager.updateVideoControls();
            }
        }
    }

    _createMediaOptions(scene) {
        return {
            scale: scene.scale || 1.0,
            offsetX: scene.offset_x || 0,
            offsetY: scene.offset_y || 0,
            ...(scene.media_type === 'movie' && {
                autoplay: true,
                loop: scene.loop || false
            }),
            ...(scene.media_type?.startsWith('text') && {
                fontType: scene.font_type,
                textId: scene.media_type
            })
        };
    }

    async _executeMediaOperation(scene, operation) {
        try {
            console.log(`Executing ${operation}:`, scene);
            let success = false;
            
            switch (scene.media_type) {
                case 'movie':
                    success = await this._handleMovieOperation(scene, operation);
                    break;
                case 'image':
                    success = await this._handleImageOperation(scene, operation);
                    break;
                case 'text_0':
                case 'text_1':
                case 'text_2':
                    success = await this._handleTextOperation(scene, operation);
                    break;
                default:
                    console.warn(`Unknown media type: ${scene.media_type}`);
            }
            
            this._updateMediaUI(success, scene.media_type);
            console.log(`Media ${operation} ${success ? 'successful' : 'failed'} for type: ${scene.media_type}`);
            
        } catch (error) {
            console.error(`Error in execute${operation}:`, error);
        }
    }

    async _handleMovieOperation(scene, operation) {
        if (operation === 'media_add' && scene.content) {
            const videoBlob = await this.vrmTalkSystem.assetLoader.loadMediaFile(scene.content);
            const options = this._createMediaOptions(scene);
            return await this.vrmTalkSystem.mediaDisplaySystem.addVideoDisplayFromBlob(videoBlob, options);
        } else if (operation === 'media_del') {
            return this.vrmTalkSystem.mediaDisplaySystem.removeVideoDisplay();
        }
        return false;
    }

    async _handleImageOperation(scene, operation) {
        if (operation === 'media_add' && scene.content) {
            const imageBlob = await this.vrmTalkSystem.assetLoader.loadMediaFile(scene.content);
            const options = this._createMediaOptions(scene);
            return await this.vrmTalkSystem.mediaDisplaySystem.addImageDisplayFromBlob(imageBlob, options);
        } else if (operation === 'media_del') {
            return this.vrmTalkSystem.mediaDisplaySystem.removeImageDisplay();
        }
        return false;
    }

    async _handleTextOperation(scene, operation) {
        const textId = scene.media_type;
        
        if (operation === 'media_add' && scene.content) {
            const options = this._createMediaOptions(scene);
            try {
                return await this.vrmTalkSystem.mediaDisplaySystem.addTextDisplay(scene.content, options);
            } catch (error) {
                console.error('Error adding text display in scene:', error);
                return false;
            }
        } else if (operation === 'media_del') {
            const existingDisplays = this.vrmTalkSystem.mediaDisplaySystem.textDisplays;
            console.log(`Attempting to delete text display ID: ${textId}`);
            console.log(`Existing text displays:`, Array.from(existingDisplays.keys()));
            
            if (existingDisplays.has(textId)) {
                const success = this.vrmTalkSystem.mediaDisplaySystem.removeTextDisplay(textId);
                console.log(`Text display ${textId} removal result: ${success}`);
                return success;
            } else {
                console.warn(`Text display ID ${textId} does not exist, cannot delete`);
                return false;
            }
        }
        return false;
    }

    _cleanupAudioResources(soundUrl, audioContext, audio = null) {
        if (soundUrl) {
            URL.revokeObjectURL(soundUrl);
        }
        if (audio) {
            this.activeSounds.delete(audio);
        }
        if (audioContext && audioContext.state !== 'closed') {
            audioContext.close().catch(err => console.warn('Error closing audio context:', err));
        }
    }

    // Get current playback state
    get isPlayingScenario() {
        return this.isPlaying;
    }

    get currentSceneIndex() {
        return this._currentSceneIndex || 0;
    }

    set currentSceneIndex(value) {
        this._currentSceneIndex = value;
        // No need to sync back to main system as it uses this getter
    }
}