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
            this.vrmTalkSystem.cameraController.setCameraFocus(scene.camera_focus, this.vrmTalkSystem.currentScenario?.camera_sequences);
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
            if (scene.pause_after) {
                await this.wait(scene.pause_after);
            }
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
        let characterKey = scene.speaker;
        
        // Try direct match first
        if (this.vrmTalkSystem.currentScenario.characters && this.vrmTalkSystem.currentScenario.characters[scene.speaker]) {
            characterKey = scene.speaker;
        } else {
            // Try common mappings
            const mappings = {
                'char_a': 'character_a',
                'char_b': 'character_b',
                'character_a': 'character_a',
                'character_b': 'character_b',
                'A': 'character_a',
                'B': 'character_b'
            };
            
            characterKey = mappings[scene.speaker] || scene.speaker;
        }
        
        const character = this.vrmTalkSystem.currentScenario.characters[characterKey];
        let speakerId = 0;
        let speed = 1.0;
        
        if (character && character.voice) {
            speakerId = character.voice.speaker_id || 0;
            speed = character.voice.speed || 1.0;
        }
        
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
        
        // Display telop if text is provided
        if (scene.text && this.vrmTalkSystem.telopSystem) {
            let telopDuration = 3000; // Default duration
            if (scene.text.length > 0) {
                telopDuration = Math.max(2000, scene.text.length * 150); // 150ms per character
            }
            console.log(`[SCENE] Showing telop for speaker: ${scene.speaker}, text: "${scene.text}", duration: ${telopDuration}`);
            this.vrmTalkSystem.telopSystem.showTelopForCharacter(scene.speaker, scene.text, telopDuration);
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
        try {
            console.log('Executing media_add:', scene);
            
            let success = false;
            
            switch (scene.media_type) {
                case 'movie':
                    if (scene.content) {
                        // Load video file
                        const videoBlob = await this.vrmTalkSystem.assetLoader.loadMediaFile(scene.content);
                        const options = {
                            scale: scene.scale || 1.0,
                            offsetX: scene.offset_x || 0,
                            offsetY: scene.offset_y || 0,
                            autoplay: true,
                            loop: scene.loop || false
                        };
                        
                        success = await this.vrmTalkSystem.mediaDisplaySystem.addVideoDisplayFromBlob(videoBlob, options);
                        if (success) {
                            this.vrmTalkSystem.uiManager.updateMediaDisplayList();
                            this.vrmTalkSystem.uiManager.updateVideoControls();
                        }
                    }
                    break;
                    
                case 'image':
                    if (scene.content) {
                        // Load image file
                        const imageBlob = await this.vrmTalkSystem.assetLoader.loadMediaFile(scene.content);
                        const options = {
                            scale: scene.scale || 1.0,
                            offsetX: scene.offset_x || 0,
                            offsetY: scene.offset_y || 0
                        };
                        
                        success = await this.vrmTalkSystem.mediaDisplaySystem.addImageDisplayFromBlob(imageBlob, options);
                        if (success) {
                            this.vrmTalkSystem.uiManager.updateMediaDisplayList();
                        }
                    }
                    break;
                    
                case 'text_0':
                case 'text_1':  
                case 'text_2':
                    if (scene.content) {
                        const options = {
                            fontType: scene.font_type,
                            offsetX: scene.offset_x || 0,
                            offsetY: scene.offset_y || 0,
                            textId: scene.media_type // Use media_type (e.g., 'text_0') as ID
                        };
                        
                        try {
                            success = await this.vrmTalkSystem.mediaDisplaySystem.addTextDisplay(scene.content, options);
                            if (success) {
                                this.vrmTalkSystem.uiManager.updateMediaDisplayList();
                            }
                        } catch (error) {
                            console.error('Error adding text display in scene:', error);
                            success = null;
                        }
                    }
                    break;
                    
                default:
                    console.warn(`Unknown media type: ${scene.media_type}`);
            }
            
            console.log(`Media add ${success ? 'successful' : 'failed'} for type: ${scene.media_type}`);
            
        } catch (error) {
            console.error('Error in executeMediaAdd:', error);
        }
    }

    async executeMediaDel(scene) {
        try {
            console.log('Executing media_del:', scene);
            
            let success = false;
            
            switch (scene.media_type) {
                case 'movie':
                    success = this.vrmTalkSystem.mediaDisplaySystem.removeVideoDisplay();
                    if (success) {
                        this.vrmTalkSystem.uiManager.updateMediaDisplayList();
                        this.vrmTalkSystem.uiManager.updateVideoControls();
                    }
                    break;
                    
                case 'image':
                    success = this.vrmTalkSystem.mediaDisplaySystem.removeImageDisplay();
                    if (success) {
                        this.vrmTalkSystem.uiManager.updateMediaDisplayList();
                    }
                    break;
                    
                case 'text_0':
                case 'text_1':
                case 'text_2':
                    const textId = scene.media_type; // Use media_type directly (e.g., 'text_0')
                    console.log(`Attempting to delete text display ID: ${textId}`);
                    
                    // Check if the text display exists before attempting to remove
                    const existingDisplays = this.vrmTalkSystem.mediaDisplaySystem.textDisplays;
                    console.log(`Existing text displays:`, Array.from(existingDisplays.keys()));
                    
                    if (existingDisplays.has(textId)) {
                        success = this.vrmTalkSystem.mediaDisplaySystem.removeTextDisplay(textId);
                        console.log(`Text display ${textId} removal result: ${success}`);
                        if (success) {
                            this.vrmTalkSystem.uiManager.updateMediaDisplayList();
                        }
                    } else {
                        console.warn(`Text display ID ${textId} does not exist, cannot delete`);
                        success = false;
                    }
                    break;
                    
                default:
                    console.warn(`Unknown media type for deletion: ${scene.media_type}`);
            }
            
            console.log(`Media delete ${success ? 'successful' : 'failed'} for type: ${scene.media_type}`);
            
        } catch (error) {
            console.error('Error in executeMediaDel:', error);
        }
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
                    URL.revokeObjectURL(soundUrl);
                    this.activeSounds.delete(audio);
                    
                    // Clean up Web Audio API context if used
                    if (audioContext && audioContext.state !== 'closed') {
                        audioContext.close().catch(err => console.warn('Error closing audio context:', err));
                    }
                });
                
                audio.addEventListener('error', (error) => {
                    console.error(`Error playing sound ${scene.sound_file}:`, error);
                    URL.revokeObjectURL(soundUrl);
                    this.activeSounds.delete(audio);
                    
                    // Clean up Web Audio API context if used
                    if (audioContext && audioContext.state !== 'closed') {
                        audioContext.close().catch(err => console.warn('Error closing audio context:', err));
                    }
                    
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