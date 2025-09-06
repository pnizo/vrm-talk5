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

        // Event listeners
        scenarioFile.addEventListener('change', (e) => this.vrmTalkSystem.loadScenarioFile(e));
        playBtn.addEventListener('click', () => this.vrmTalkSystem.playScenario());
        stopBtn.addEventListener('click', () => this.vrmTalkSystem.stopScenario());
        recordBtn.addEventListener('click', () => this.vrmTalkSystem.recordScenario());
        buildVoiceCacheBtn.addEventListener('click', () => this.vrmTalkSystem.buildVoiceCache());
        clearVoiceCacheBtn.addEventListener('click', () => this.vrmTalkSystem.clearVoiceCache());

        animationSpeed.addEventListener('input', (e) => {
            this.vrmTalkSystem.animationManager.animationSpeed = parseFloat(e.target.value);
            speedValue.textContent = this.vrmTalkSystem.animationManager.animationSpeed + 'x';
        });

        // Handle VRM file uploads
        vrmAFile.addEventListener('change', (e) => this.vrmTalkSystem.handleVRMUpload(e, 'A'));
        vrmBFile.addEventListener('change', (e) => this.vrmTalkSystem.handleVRMUpload(e, 'B'));
        backgroundFile.addEventListener('change', (e) => this.vrmTalkSystem.handleBackgroundUpload(e));
        vrmaFiles.addEventListener('change', (e) => {
            console.log('VRMA file input changed, event:', e);
            console.log('Files selected:', e.target.files);
            console.log('Files length:', e.target.files ? e.target.files.length : 'null');
            this.vrmTalkSystem.handleVRMAUpload(e);
        });

        // Add click handler for debugging
        vrmaFiles.addEventListener('click', () => {
            console.log('VRMA file input clicked');
        });

        // Animation controls
        playAnimationBtn.addEventListener('click', () => {
            this.vrmTalkSystem.animationManager.playSelectedAnimation(this.vrmTalkSystem.vrmaPlayerA, this.vrmTalkSystem.vrmaPlayerB);
        });
        stopAnimationBtn.addEventListener('click', () => {
            this.vrmTalkSystem.animationManager.stopSelectedAnimation(this.vrmTalkSystem.vrmaPlayerA, this.vrmTalkSystem.vrmaPlayerB);
        });
        animationSelect.addEventListener('change', () => {
            this.vrmTalkSystem.animationManager.updateAnimationButtons();
        });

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
        const setExpressionBtn = document.getElementById('set-expression');
        const phonemeSelect = document.getElementById('phoneme-select');
        const setPhonemeBtn = document.getElementById('set-phoneme');
        const characterSelect = document.getElementById('character-select');

        setExpressionBtn.addEventListener('click', () => {
            const expression = expressionSelect.value;
            const character = characterSelect.value === 'A' ? 'character_a' : 'character_b';
            this.vrmTalkSystem.setCharacterExpression(character, expression);
        });

        setPhonemeBtn.addEventListener('click', () => {
            const phoneme = phonemeSelect.value || null;
            const character = characterSelect.value === 'A' ? 'character_a' : 'character_b';
            const vrm = character === 'character_a' ? this.vrmTalkSystem.vrmA : this.vrmTalkSystem.vrmB;
            const lipSync = character === 'character_a' ? this.vrmTalkSystem.lipSyncA : this.vrmTalkSystem.lipSyncB;
            
            if (lipSync && vrm) {
                lipSync.setPhonemeManually(vrm, phoneme);
            }
        });
    }

    setupSpringBoneControls() {
        const dampingSlider = document.getElementById('damping-slider');
        const dampingValue = document.getElementById('damping-value');
        const stiffnessSlider = document.getElementById('stiffness-slider');
        const stiffnessValue = document.getElementById('stiffness-value');
        const gravitySlider = document.getElementById('gravity-slider');
        const gravityValue = document.getElementById('gravity-value');
        const applySpringBoneBtn = document.getElementById('apply-springbone');
        const characterSelect = document.getElementById('character-select');

        dampingSlider.addEventListener('input', (e) => {
            dampingValue.textContent = e.target.value;
        });

        stiffnessSlider.addEventListener('input', (e) => {
            stiffnessValue.textContent = e.target.value;
        });

        gravitySlider.addEventListener('input', (e) => {
            gravityValue.textContent = e.target.value;
        });

        applySpringBoneBtn.addEventListener('click', () => {
            const settings = {
                dampingRatio: parseFloat(dampingSlider.value),
                stiffness: parseFloat(stiffnessSlider.value),
                gravityPower: parseFloat(gravitySlider.value),
                enabled: true
            };

            const character = characterSelect.value === 'A' ? 'character_a' : 'character_b';
            const vrm = character === 'character_a' ? this.vrmTalkSystem.vrmA : this.vrmTalkSystem.vrmB;
            
            if (vrm) {
                this.vrmTalkSystem.adjustSpringBoneSettings(vrm, settings);
            }
        });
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
            const fontType = document.getElementById('media-text-fonttype');
            const offsetX = document.getElementById('media-text-offsetx');
            const offsetY = document.getElementById('media-text-offsety');

            const text = textInput.value.trim();
            if (!text) {
                alert('Please enter text to display');
                return;
            }

            const options = {
                fontType: fontType.value,
                offsetX: parseFloat(offsetX.value) || 0,
                offsetY: parseFloat(offsetY.value) || 0
            };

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
            const imageFile = document.getElementById('media-image-file');
            const scale = document.getElementById('media-image-scale');
            const offsetX = document.getElementById('media-image-offsetx');
            const offsetY = document.getElementById('media-image-offsety');

            if (!imageFile.files[0]) {
                alert('Please select an image file');
                return;
            }

            const options = {
                scale: parseFloat(scale.value) || 1.0,
                offsetX: parseFloat(offsetX.value) || 0,
                offsetY: parseFloat(offsetY.value) || 0
            };

            this.vrmTalkSystem.mediaDisplaySystem.addImageDisplay(imageFile.files[0], options)
                .then(() => {
                    imageFile.value = '';
                    this.updateMediaDisplayList();
                })
                .catch(error => {
                    alert('Error loading image: ' + error.message);
                });
        });

        addVideoBtn.addEventListener('click', () => {
            const videoFile = document.getElementById('media-video-file');
            const scale = document.getElementById('media-video-scale');
            const offsetX = document.getElementById('media-video-offsetx');
            const offsetY = document.getElementById('media-video-offsety');
            const autoplay = document.getElementById('media-video-autoplay');
            const loop = document.getElementById('media-video-loop');

            if (!videoFile.files[0]) {
                alert('Please select a video file');
                return;
            }

            const options = {
                scale: parseFloat(scale.value) || 1.0,
                offsetX: parseFloat(offsetX.value) || 0,
                offsetY: parseFloat(offsetY.value) || 0,
                autoplay: autoplay.checked,
                loop: loop.checked
            };

            this.vrmTalkSystem.mediaDisplaySystem.addVideoDisplay(videoFile.files[0], options)
                .then(() => {
                    videoFile.value = '';
                    this.updateMediaDisplayList();
                    this.updateVideoControls();
                })
                .catch(error => {
                    alert('Error loading video: ' + error.message);
                });
        });

        playVideoBtn.addEventListener('click', () => {
            this.vrmTalkSystem.mediaDisplaySystem.playVideo();
        });

        pauseVideoBtn.addEventListener('click', () => {
            this.vrmTalkSystem.mediaDisplaySystem.pauseVideo();
        });

        stopVideoBtn.addEventListener('click', () => {
            this.vrmTalkSystem.mediaDisplaySystem.stopVideo();
        });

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
        const playBtn = document.getElementById('play-video-display');
        const pauseBtn = document.getElementById('pause-video-display');
        const stopBtn = document.getElementById('stop-video-display');

        const hasVideo = this.vrmTalkSystem.mediaDisplaySystem.videoDisplay !== null;
        playBtn.disabled = !hasVideo;
        pauseBtn.disabled = !hasVideo;
        stopBtn.disabled = !hasVideo;
    }

    enableMediaDisplayControls() {
        // Enable 3D media display buttons
        const buttons = [
            'add-text-display',
            'add-image-display', 
            'add-video-display',
            'clear-all-displays'
        ];
        
        buttons.forEach(id => {
            const button = document.getElementById(id);
            if (button) {
                button.disabled = false;
            }
        });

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
        const setExpressionBtn = document.getElementById('set-expression');
        const setPhonemeBtn = document.getElementById('set-phoneme');
        
        // Enable buttons if either VRM is loaded
        const hasVRM = this.vrmTalkSystem.vrmA || this.vrmTalkSystem.vrmB;
        
        if (setExpressionBtn) {
            setExpressionBtn.disabled = !hasVRM;
        }
        if (setPhonemeBtn) {
            setPhonemeBtn.disabled = !hasVRM;
        }
        
        console.log(`Facial animation buttons updated: hasVRM=${hasVRM}, set-expression disabled=${!hasVRM}, set-phoneme disabled=${!hasVRM}`);
    }
}