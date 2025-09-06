// UI Management System for VRM Talk
export class UIManager {
    constructor(vrmTalkSystem) {
        this.vrmTalkSystem = vrmTalkSystem;
        this.setupUI();
    }

    setupUI() {
        // File inputs
        const scenarioFile = document.getElementById('scenario-file');
        const vrmAFile = document.getElementById('vrm-a-file');
        const vrmBFile = document.getElementById('vrm-b-file');
        const backgroundFile = document.getElementById('background-file');
        const vrmaFiles = document.getElementById('vrma-files');

        // Buttons
        const playBtn = document.getElementById('play-scenario');
        const stopBtn = document.getElementById('stop-scenario');
        const recordBtn = document.getElementById('record-scenario');
        const buildVoiceCacheBtn = document.getElementById('build-voice-cache');
        const clearVoiceCacheBtn = document.getElementById('clear-voice-cache');
        const playAnimationBtn = document.getElementById('play-animation');
        const stopAnimationBtn = document.getElementById('stop-animation');

        // Controls
        const animationSpeed = document.getElementById('animation-speed');
        const speedValue = document.getElementById('speed-value');
        const animationSelect = document.getElementById('animation-select');
        const characterSelect = document.getElementById('character-select');

        // Main control event listeners
        this._addEventListeners([
            { id: 'scenario-file', event: 'change', handler: (e) => this.vrmTalkSystem.loadScenarioFile(e) },
            { id: 'play-scenario', event: 'click', handler: () => this.vrmTalkSystem.playScenario() },
            { id: 'stop-scenario', event: 'click', handler: () => this.vrmTalkSystem.stopScenario() },
            { id: 'record-scenario', event: 'click', handler: () => this.vrmTalkSystem.recordScenario() },
            { id: 'build-voice-cache', event: 'click', handler: () => this.vrmTalkSystem.buildVoiceCache() },
            { id: 'clear-voice-cache', event: 'click', handler: () => this.vrmTalkSystem.clearVoiceCache() }
        ]);

        // Animation speed control with custom callback
        this._setupSliderControl('animation-speed', 'speed-value', (value) => {
            this.vrmTalkSystem.animationManager.animationSpeed = parseFloat(value);
            document.getElementById('speed-value').textContent = parseFloat(value) + 'x';
        });

        // File upload event listeners
        this._addEventListeners([
            { id: 'vrm-a-file', event: 'change', handler: (e) => this.vrmTalkSystem.handleVRMUpload(e, 'A') },
            { id: 'vrm-b-file', event: 'change', handler: (e) => this.vrmTalkSystem.handleVRMUpload(e, 'B') },
            { id: 'background-file', event: 'change', handler: (e) => this.vrmTalkSystem.handleBackgroundUpload(e) },
            { id: 'vrma-files', event: 'change', handler: (e) => {
                console.log('VRMA file input changed, event:', e);
                console.log('Files selected:', e.target.files);
                console.log('Files length:', e.target.files ? e.target.files.length : 'null');
                this.vrmTalkSystem.handleVRMAUpload(e);
            }},
            { id: 'vrma-files', event: 'click', handler: () => console.log('VRMA file input clicked') }
        ]);

        // Animation control event listeners
        this._addEventListeners([
            { id: 'play-animation', event: 'click', handler: () => 
                this.vrmTalkSystem.animationManager.playSelectedAnimation(this.vrmTalkSystem.vrmaPlayerA, this.vrmTalkSystem.vrmaPlayerB)
            },
            { id: 'stop-animation', event: 'click', handler: () => 
                this.vrmTalkSystem.animationManager.stopSelectedAnimation(this.vrmTalkSystem.vrmaPlayerA, this.vrmTalkSystem.vrmaPlayerB)
            },
            { id: 'animation-select', event: 'change', handler: () => 
                this.vrmTalkSystem.animationManager.updateAnimationButtons()
            }
        ]);

        // Facial animation controls
        this.setupFacialAnimationControls();

        // SpringBone controls
        this.setupSpringBoneControls();

        // 3D Media Display Event Listeners
        this.setupMediaDisplayControls();
        
        // Initial button state update
        this.updateFacialAnimationButtons();
    }

    setupFacialAnimationControls() {
        const expressionSelect = document.getElementById('expression-select');
        const phonemeSelect = document.getElementById('phoneme-select');

        this._addEventListeners([
            {
                id: 'set-expression',
                event: 'click',
                handler: () => {
                    const expression = expressionSelect.value;
                    const character = this._getSelectedCharacter();
                    this.vrmTalkSystem.setCharacterExpression(character, expression);
                }
            },
            {
                id: 'set-phoneme',
                event: 'click',
                handler: () => {
                    const phoneme = phonemeSelect.value || null;
                    const character = this._getSelectedCharacter();
                    const vrm = this._getVRMByCharacter(character);
                    const lipSync = this._getLipSyncByCharacter(character);
                    
                    if (lipSync && vrm) {
                        lipSync.setPhonemeManually(vrm, phoneme);
                    }
                }
            }
        ]);
    }

    setupSpringBoneControls() {
        // Setup slider controls with value displays
        this._setupSliderControl('damping-slider', 'damping-value');
        this._setupSliderControl('stiffness-slider', 'stiffness-value');
        this._setupSliderControl('gravity-slider', 'gravity-value');

        // Setup apply button
        this._addEventListeners([
            {
                id: 'apply-springbone',
                event: 'click',
                handler: () => {
                    const settings = this._getSpringBoneSettings();
                    const character = this._getSelectedCharacter();
                    const vrm = this._getVRMByCharacter(character);
                    
                    if (vrm) {
                        this.vrmTalkSystem.adjustSpringBoneSettings(vrm, settings);
                    }
                }
            }
        ]);
    }

    setupMediaDisplayControls() {
        const addTextBtn = document.getElementById('add-text-display');
        const addImageBtn = document.getElementById('add-image-display');
        const addVideoBtn = document.getElementById('add-video-display');
        const playVideoBtn = document.getElementById('play-video-display');
        const pauseVideoBtn = document.getElementById('pause-video-display');
        const stopVideoBtn = document.getElementById('stop-video-display');
        const clearAllBtn = document.getElementById('clear-all-displays');

        addTextBtn.addEventListener('click', async () => {
            const textInput = document.getElementById('media-text-input');
            const text = textInput.value.trim();
            if (!text) {
                alert('Please enter text to display');
                return;
            }

            const options = this._gatherMediaOptions('media-text');

            try {
                const textId = await this.vrmTalkSystem.mediaDisplaySystem.addTextDisplay(text, options);
                if (textId) {
                    textInput.value = '';
                    this.updateMediaDisplayList();
                }
            } catch (error) {
                console.error('Error adding text display:', error);
            }
        });

        addImageBtn.addEventListener('click', () => {
            const imageFile = this._validateFileInput('media-image-file', 'Please select an image file');
            if (!imageFile) return;

            const options = this._gatherMediaOptions('media-image');

            this.vrmTalkSystem.mediaDisplaySystem.addImageDisplay(imageFile.files[0], options)
                .then(() => {
                    this._clearFileInput(imageFile);
                    this.updateMediaDisplayList();
                })
                .catch(error => {
                    alert('Error loading image: ' + error.message);
                });
        });

        addVideoBtn.addEventListener('click', () => {
            const videoFile = this._validateFileInput('media-video-file', 'Please select a video file');
            if (!videoFile) return;

            const options = this._gatherMediaOptions('media-video');

            this.vrmTalkSystem.mediaDisplaySystem.addVideoDisplay(videoFile.files[0], options)
                .then(() => {
                    this._clearFileInput(videoFile);
                    this.updateMediaDisplayList();
                    this.updateVideoControls();
                })
                .catch(error => {
                    alert('Error loading video: ' + error.message);
                });
        });

        // Setup video control buttons
        this._addEventListeners([
            { id: 'play-video-display', event: 'click', handler: () => this.vrmTalkSystem.mediaDisplaySystem.playVideo() },
            { id: 'pause-video-display', event: 'click', handler: () => this.vrmTalkSystem.mediaDisplaySystem.pauseVideo() },
            { id: 'stop-video-display', event: 'click', handler: () => this.vrmTalkSystem.mediaDisplaySystem.stopVideo() }
        ]);

        clearAllBtn.addEventListener('click', () => {
            if (confirm('Clear all displays?')) {
                this.vrmTalkSystem.mediaDisplaySystem.clearAll();
                this.updateMediaDisplayList();
                this.updateVideoControls();
            }
        });
    }

    updateMediaDisplayList() {
        const listContainer = document.getElementById('media-display-list');
        const displays = this.vrmTalkSystem.mediaDisplaySystem.getAllDisplays();

        if (displays.length === 0) {
            listContainer.innerHTML = '<small style="color: #ccc;">No displays active</small>';
            return;
        }

        let html = '';
        displays.forEach(display => {
            html += `
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 5px; padding: 5px; background: rgba(255,255,255,0.1); border-radius: 3px;">
                    <span style="color: #ccc; font-size: 12px;">
                        <strong>${display.type.toUpperCase()}:</strong> ${display.content}
                    </span>
                    <button onclick="window.vrmTalkSystem.removeMediaDisplay('${display.id}')" style="background: #f44336; color: white; border: none; padding: 2px 6px; border-radius: 2px; font-size: 10px; cursor: pointer;">✕</button>
                </div>
            `;
        });
        listContainer.innerHTML = html;
    }

    removeMediaDisplay(id) {
        const success = this.vrmTalkSystem.mediaDisplaySystem.removeDisplay(id);
        if (success) {
            this.updateMediaDisplayList();
            this.updateVideoControls();
        }
    }

    updateVideoControls() {
        const hasVideo = this.vrmTalkSystem.mediaDisplaySystem.videoDisplay !== null;
        this._updateButtonStates(
            ['play-video-display', 'pause-video-display', 'stop-video-display'],
            !hasVideo
        );
    }

    enableMediaDisplayControls() {
        // Enable 3D media display buttons
        this._updateButtonStates([
            'add-text-display',
            'add-image-display', 
            'add-video-display',
            'clear-all-displays'
        ], false);

        // Video controls are managed by updateVideoControls()
        this.updateVideoControls();
    }

    updateFontTypeDropdown() {
        const fontTypeSelect = document.getElementById('media-text-fonttype');
        if (!fontTypeSelect || !this.vrmTalkSystem.initialSettings || !this.vrmTalkSystem.initialSettings.font_types) {
            return;
        }

        // Clear existing options
        fontTypeSelect.innerHTML = '';

        // Add font types from initial_setting.json
        Object.keys(this.vrmTalkSystem.initialSettings.font_types).forEach(fontTypeKey => {
            const fontTypeData = this.vrmTalkSystem.initialSettings.font_types[fontTypeKey];
            const option = document.createElement('option');
            option.value = fontTypeKey;
            
            // Create display name with font info
            const displayName = `${fontTypeKey} (${fontTypeData.family}, ${fontTypeData.size}px)`;
            option.textContent = displayName;
            
            fontTypeSelect.appendChild(option);
        });

        console.log('Font type dropdown updated with', Object.keys(this.vrmTalkSystem.initialSettings.font_types).length, 'font types');
    }

    updateFacialAnimationButtons() {
        const hasVRM = this.vrmTalkSystem.vrmA || this.vrmTalkSystem.vrmB;
        this._updateButtonStates(['set-expression', 'set-phoneme'], !hasVRM);
        
        console.log(`Facial animation buttons updated: hasVRM=${hasVRM}`);
    }

    // Helper methods for consolidating duplicate logic
    _getSelectedCharacter() {
        const characterSelect = document.getElementById('character-select');
        return characterSelect.value === 'A' ? 'character_a' : 'character_b';
    }

    _getVRMByCharacter(character) {
        return character === 'character_a' ? this.vrmTalkSystem.vrmA : this.vrmTalkSystem.vrmB;
    }

    _getLipSyncByCharacter(character) {
        return character === 'character_a' ? this.vrmTalkSystem.lipSyncA : this.vrmTalkSystem.lipSyncB;
    }

    _gatherMediaOptions(formPrefix) {
        const options = {};
        
        // Common options for all media types
        const offsetX = document.getElementById(`${formPrefix}-offsetx`);
        const offsetY = document.getElementById(`${formPrefix}-offsety`);
        
        if (offsetX) options.offsetX = parseFloat(offsetX.value) || 0;
        if (offsetY) options.offsetY = parseFloat(offsetY.value) || 0;
        
        // Media-specific options
        if (formPrefix === 'media-image' || formPrefix === 'media-video') {
            const scale = document.getElementById(`${formPrefix}-scale`);
            if (scale) options.scale = parseFloat(scale.value) || 1.0;
        }
        
        if (formPrefix === 'media-video') {
            const autoplay = document.getElementById(`${formPrefix}-autoplay`);
            const loop = document.getElementById(`${formPrefix}-loop`);
            if (autoplay) options.autoplay = autoplay.checked;
            if (loop) options.loop = loop.checked;
        }
        
        if (formPrefix === 'media-text') {
            const fontType = document.getElementById(`${formPrefix}-fonttype`);
            if (fontType) options.fontType = fontType.value;
        }
        
        return options;
    }

    _validateFileInput(fileInputId, errorMessage) {
        const fileInput = document.getElementById(fileInputId);
        if (!fileInput.files[0]) {
            alert(errorMessage);
            return null;
        }
        return fileInput;
    }

    _clearFileInput(fileInput) {
        if (fileInput) {
            fileInput.value = '';
        }
    }

    _updateButtonStates(buttonIds, disabled) {
        buttonIds.forEach(id => {
            const button = document.getElementById(id);
            if (button) {
                button.disabled = disabled;
            }
        });
    }

    _setupSliderControl(sliderId, valueId, callback = null) {
        const slider = document.getElementById(sliderId);
        const valueDisplay = document.getElementById(valueId);
        
        if (slider && valueDisplay) {
            slider.addEventListener('input', (e) => {
                valueDisplay.textContent = e.target.value;
                if (callback) callback(e.target.value);
            });
        }
    }

    _addEventListeners(elementConfigs) {
        elementConfigs.forEach(config => {
            const element = document.getElementById(config.id);
            if (element) {
                element.addEventListener(config.event, config.handler);
            }
        });
    }

    _getSpringBoneSettings() {
        return {
            dampingRatio: parseFloat(document.getElementById('damping-slider').value),
            stiffness: parseFloat(document.getElementById('stiffness-slider').value),
            gravityPower: parseFloat(document.getElementById('gravity-slider').value),
            enabled: true
        };
    }
}