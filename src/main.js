console.log('Loading imports...');
import * as THREE from 'three';
console.log('THREE loaded:', !!THREE);
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
console.log('GLTFLoader loaded:', !!GLTFLoader);
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';
console.log('VRM modules loaded:', !!VRMLoaderPlugin, !!VRMUtils);
import { VoicevoxSynthesizer } from './voicevox-synthesizer.js';
console.log('VoicevoxSynthesizer loaded:', !!VoicevoxSynthesizer);
import JSZip from 'jszip';
console.log('JSZip loaded:', !!JSZip);
import { FacialAnimationSystem } from './facial-animation.js';
console.log('FacialAnimationSystem loaded:', !!FacialAnimationSystem);
import { LipSyncSystem } from './lip-sync.js';
console.log('LipSyncSystem loaded:', !!LipSyncSystem);
import { TelopSystem } from './telop-system.js';
import { MediaDisplaySystem } from './media-display-system.js';
console.log('TelopSystem loaded:', !!TelopSystem);
console.log('MediaDisplaySystem loaded:', !!MediaDisplaySystem);
// Ensure JSZip is available globally for the recording function
globalThis.JSZip = JSZip;


console.log('Defining VRMTalkSystem class...');
class VRMTalkSystem {
    constructor() {
        console.log('VRMTalkSystem constructor called');
        this.scene = null;
        this.camera = null;
        this.renderer = null;
        this.clock = new THREE.Clock();
        
        this.vrmA = null;
        this.vrmB = null;
        this.vrmaPlayerA = null;
        this.vrmaPlayerB = null;
        this.currentScenario = null;
        this.initialSettings = null;
        this.backgroundPlane = null;
        this.loadedAnimations = new Map(); // Store loaded VRMA animations
        
        this.isPlaying = false;
        this.currentSceneIndex = 0;
        this.animationSpeed = 1.0;
        
        // Recording properties
        this.isRecording = false;
        this.mediaRecorder = null;
        this.recordedChunks = [];
        this.recordingStartTime = 0;
        this.audioTimings = [];
        this.sceneAudioBuffers = new Map();
        this.recordingMimeType = '';
        
        // Voice synthesis
        this.voiceSynthesizer = new VoicevoxSynthesizer();
        
        // Facial animation and lip-sync systems
        this.facialAnimation = new FacialAnimationSystem();
        this.lipSyncA = new LipSyncSystem(this.facialAnimation);
        this.lipSyncB = new LipSyncSystem(this.facialAnimation);
        
        // Telop system (will be initialized after renderer is ready)
        this.telopSystem = null;

        // Camera control system
        this.cameraTargetPosition = new THREE.Vector3(0, 1.5, 3.5);
        this.cameraTargetLookAt = new THREE.Vector3(0, 1.2, 0);
        this.currentLookAtTarget = new THREE.Vector3(0, 1.2, 0);
        this.cameraTransitionDuration = 1.0; // 1 second transition
        this.cameraTransitionTime = 0; // current transition time
        this.cameraStartPosition = new THREE.Vector3();
        this.cameraStartLookAt = new THREE.Vector3();
        this.isTransitioning = false;
        
        // Will be loaded dynamically
        this.VRMAnimationLoaderPlugin = null;
        this.createVRMAnimationClip = null;
        this.VRMAnimationPlayer = null;
        this.VRMLookAtQuaternionProxy = null;
        
        this.init().catch(error => {
            console.error('Initialization failed:', error);
            const status = document.getElementById('status');
            if (status) {
                status.innerHTML = `<div class="error">Initialization failed: ${error.message}</div>`;
            }
        });
    }

    async init() {
        console.log('Starting initialization...');
        const canvas = document.getElementById('webgl-canvas');
        
        // Scene setup
        console.log('Setting up Three.js scene...');
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x212121);

        // Video output dimensions
        this.videoWidth = 1920;
        this.videoHeight = 1080;
        this.displayWidth = 1280;
        this.displayHeight = 720;

        // Camera setup for 16:9 aspect ratio (1920x1080)
        this.camera = new THREE.PerspectiveCamera(45, this.videoWidth / this.videoHeight, 0.1, 1000);
        this.camera.position.set(0, 1.5, 3.5);
        this.camera.lookAt(0, 1.2, 0);

        // Renderer setup - render at video resolution but display scaled down
        this.renderer = new THREE.WebGLRenderer({
            canvas: canvas,
            antialias: true,
            alpha: true
        });
        this.renderer.setSize(this.videoWidth, this.videoHeight);
        this.renderer.setPixelRatio(1); // Don't use device pixel ratio for video output
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;
        
        // Set canvas display size via CSS (scaled down from video resolution)
        canvas.style.width = this.displayWidth + 'px';
        canvas.style.height = this.displayHeight + 'px';
        canvas.style.display = 'block';
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

        // Initialize telop system
        this.telopSystem = new TelopSystem(this.renderer, this.camera, this.scene);
        
        // Initialize media display system (will be updated with initial settings later)
        this.mediaDisplaySystem = new MediaDisplaySystem(this.scene, this.renderer);

        // Lighting setup
        const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
        this.scene.add(ambientLight);

        const directionalLight = new THREE.DirectionalLight(0xffffff, 2.5);
        directionalLight.position.set(1, 2, 1);
        directionalLight.castShadow = true;
        directionalLight.shadow.mapSize.width = 2048;
        directionalLight.shadow.mapSize.height = 2048;
        this.scene.add(directionalLight);

        // Setup GLTFLoader with VRM support
        console.log('Setting up GLTF loader...');
        this.loader = new GLTFLoader();
        this.loader.register((parser) => {
            return new VRMLoaderPlugin(parser);
        });

        // Try to load VRM Animation modules
        console.log('Loading VRM Animation modules...');
        try {
            await this.loadVRMAnimationModules();
            console.log('VRM Animation modules loaded successfully');
        } catch (error) {
            console.error('Error loading VRM Animation modules:', error);
        }

        // Setup VRMA loader if modules are available
        if (this.VRMAnimationLoaderPlugin) {
            this.vrmaLoader = new GLTFLoader();
            this.vrmaLoader.register((parser) => {
                return new this.VRMAnimationLoaderPlugin(parser);
            });
            console.log('VRMA loader initialized successfully');
        } else {
            console.warn('VRM Animation modules not available');
        }

        // Handle window resize
        console.log('Setting up window resize handler...');
        window.addEventListener('resize', () => this.onWindowResize());

        console.log('Setting up UI...');
        this.setupUI();
        
        console.log('Starting animation loop...');
        this.animate();
        
        // Initialize VOICEVOX
        console.log('Initializing VOICEVOX...');
        try {
            await this.voiceSynthesizer.initialize();
            console.log('VOICEVOX initialized successfully');
        } catch (error) {
            console.error('Error initializing VOICEVOX:', error);
        }
        
        // Load initial settings
        await this.loadInitialSettings();

        console.log('Initialization complete');
        this.updateStatus('Ready', 'ready');
        
        // Enable 3D media display controls
        this.enableMediaDisplayControls();
        
        // Set global reference for HTML onclick handlers
        window.vrmTalkSystem = this;
    }
    
    async loadInitialSettings() {
        try {
            console.log('Loading initial settings...');
            const response = await fetch('./initial_setting.json');
            if (!response.ok) {
                throw new Error(`Failed to load initial settings: ${response.statusText}`);
            }
            
            this.initialSettings = await response.json();
            console.log('Initial settings loaded successfully');
            
            // Update media display system with initial settings
            if (this.mediaDisplaySystem) {
                this.mediaDisplaySystem.updateInitialSettings(this.initialSettings);
            }
            
            // Update font type dropdown
            this.updateFontTypeDropdown();
        } catch (error) {
            console.error('Error loading initial settings:', error);
            // Create default settings if file doesn't exist
            this.initialSettings = {
                settings: {
                    video: { width: 1920, height: 1080, fps: 30 },
                    camera: { initial_position: [0, 1.5, 3.5], initial_target: [0, 1.2, 0], fov: 45 }
                },
                characters: {},
                font_types: {},
                camera_sequences: {},
                animation_settings: {}
            };
        }
    }

    async loadVRMAnimationModules() {
        try {
            const animationModule = await import('@pixiv/three-vrm-animation');
            this.VRMAnimationLoaderPlugin = animationModule.VRMAnimationLoaderPlugin;
            this.createVRMAnimationClip = animationModule.createVRMAnimationClip;
            this.VRMLookAtQuaternionProxy = animationModule.VRMLookAtQuaternionProxy;
            console.log('VRM Animation module loaded successfully');
        } catch (error) {
            console.error('Failed to load VRM Animation module:', error);
        }

        try {
            const playerModule = await import('./vrm-animation-player.js');
            this.VRMAnimationPlayer = playerModule.VRMAnimationPlayer;
            console.log('VRM Animation Player loaded successfully');
        } catch (error) {
            console.error('Failed to load VRM Animation Player:', error);
        }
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
        scenarioFile.addEventListener('change', (e) => this.loadScenarioFile(e));
        playBtn.addEventListener('click', () => this.playScenario());
        stopBtn.addEventListener('click', () => this.stopScenario());
        recordBtn.addEventListener('click', () => this.recordScenario());
        buildVoiceCacheBtn.addEventListener('click', () => this.buildVoiceCache());
        clearVoiceCacheBtn.addEventListener('click', () => this.clearVoiceCache());

        animationSpeed.addEventListener('input', (e) => {
            this.animationSpeed = parseFloat(e.target.value);
            speedValue.textContent = this.animationSpeed + 'x';
        });

        // Handle VRM file uploads
        vrmAFile.addEventListener('change', (e) => this.handleVRMUpload(e, 'A'));
        vrmBFile.addEventListener('change', (e) => this.handleVRMUpload(e, 'B'));
        backgroundFile.addEventListener('change', (e) => this.handleBackgroundUpload(e));
        vrmaFiles.addEventListener('change', (e) => {
            console.log('VRMA file input changed, event:', e);
            console.log('Files selected:', e.target.files);
            console.log('Files length:', e.target.files ? e.target.files.length : 'null');
            this.handleVRMAUpload(e);
        });

        // Add click handler for debugging
        vrmaFiles.addEventListener('click', () => {
            console.log('VRMA file input clicked');
        });

        // Animation controls
        playAnimationBtn.addEventListener('click', () => this.playSelectedAnimation());
        stopAnimationBtn.addEventListener('click', () => this.stopSelectedAnimation());
        animationSelect.addEventListener('change', () => this.updateAnimationButtons());

        // Facial animation controls
        const expressionSelect = document.getElementById('expression-select');
        const setExpressionBtn = document.getElementById('set-expression');
        const phonemeSelect = document.getElementById('phoneme-select');
        const setPhonemeBtn = document.getElementById('set-phoneme');

        setExpressionBtn.addEventListener('click', () => {
            const expression = expressionSelect.value;
            const character = characterSelect.value === 'A' ? 'character_a' : 'character_b';
            this.setCharacterExpression(character, expression);
        });

        setPhonemeBtn.addEventListener('click', () => {
            const phoneme = phonemeSelect.value || null;
            const character = characterSelect.value === 'A' ? 'character_a' : 'character_b';
            const vrm = character === 'character_a' ? this.vrmA : this.vrmB;
            const lipSync = character === 'character_a' ? this.lipSyncA : this.lipSyncB;
            
            if (lipSync && vrm) {
                lipSync.setPhonemeManually(vrm, phoneme);
            }
        });

        // SpringBone controls
        const dampingSlider = document.getElementById('damping-slider');
        const dampingValue = document.getElementById('damping-value');
        const stiffnessSlider = document.getElementById('stiffness-slider');
        const stiffnessValue = document.getElementById('stiffness-value');
        const gravitySlider = document.getElementById('gravity-slider');
        const gravityValue = document.getElementById('gravity-value');
        const applySpringBoneBtn = document.getElementById('apply-springbone');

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
            const vrm = character === 'character_a' ? this.vrmA : this.vrmB;
            
            if (vrm) {
                this.adjustSpringBoneSettings(vrm, settings);
            }
        });

        // 3D Media Display Event Listeners
        const addTextBtn = document.getElementById('add-text-display');
        const addImageBtn = document.getElementById('add-image-display');
        const addVideoBtn = document.getElementById('add-video-display');
        const playVideoBtn = document.getElementById('play-video-display');
        const pauseVideoBtn = document.getElementById('pause-video-display');
        const stopVideoBtn = document.getElementById('stop-video-display');
        const clearAllBtn = document.getElementById('clear-all-displays');

        addTextBtn.addEventListener('click', () => {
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

            const textId = this.mediaDisplaySystem.addTextDisplay(text, options);
            if (textId) {
                textInput.value = '';
                this.updateMediaDisplayList();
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

            this.mediaDisplaySystem.addImageDisplay(imageFile.files[0], options)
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

            this.mediaDisplaySystem.addVideoDisplay(videoFile.files[0], options)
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
            this.mediaDisplaySystem.playVideo();
        });

        pauseVideoBtn.addEventListener('click', () => {
            this.mediaDisplaySystem.pauseVideo();
        });

        stopVideoBtn.addEventListener('click', () => {
            this.mediaDisplaySystem.stopVideo();
        });

        clearAllBtn.addEventListener('click', () => {
            if (confirm('Clear all displays?')) {
                this.mediaDisplaySystem.clearAll();
                this.updateMediaDisplayList();
                this.updateVideoControls();
            }
        });
    }

    updateMediaDisplayList() {
        const listContainer = document.getElementById('media-display-list');
        const displays = this.mediaDisplaySystem.getAllDisplays();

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
        const success = this.mediaDisplaySystem.removeDisplay(id);
        if (success) {
            this.updateMediaDisplayList();
            this.updateVideoControls();
        }
    }

    updateVideoControls() {
        const playBtn = document.getElementById('play-video-display');
        const pauseBtn = document.getElementById('pause-video-display');
        const stopBtn = document.getElementById('stop-video-display');

        const hasVideo = this.mediaDisplaySystem.videoDisplay !== null;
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
        if (!fontTypeSelect || !this.initialSettings || !this.initialSettings.font_types) {
            return;
        }

        // Clear existing options
        fontTypeSelect.innerHTML = '';

        // Add font types from initial_setting.json
        Object.keys(this.initialSettings.font_types).forEach(fontTypeKey => {
            const fontTypeData = this.initialSettings.font_types[fontTypeKey];
            const option = document.createElement('option');
            option.value = fontTypeKey;
            
            // Create display name with font info
            const displayName = `${fontTypeKey} (${fontTypeData.family}, ${fontTypeData.size}px)`;
            option.textContent = displayName;
            
            fontTypeSelect.appendChild(option);
        });

        console.log('Font type dropdown updated with', Object.keys(this.initialSettings.font_types).length, 'font types');
    }

    resetScene() {
        console.log('Resetting scene...');
        
        // Stop any playing scenario
        if (this.isPlaying) {
            this.stopScenario();
        }
        
        // Clear 3D media displays
        if (this.mediaDisplaySystem) {
            this.mediaDisplaySystem.clearAll();
            this.updateMediaDisplayList();
            this.updateVideoControls();
        }
        
        // Stop animations
        if (this.vrmaPlayerA) {
            this.vrmaPlayerA.stopAnimation();
        }
        if (this.vrmaPlayerB) {
            this.vrmaPlayerB.stopAnimation();
        }
        
        // Remove VRM models from scene
        if (this.vrmA) {
            this.scene.remove(this.vrmA.scene);
            if (this.vrmaPlayerA) {
                this.vrmaPlayerA.dispose();
                this.vrmaPlayerA = null;
            }
            this.vrmA = null;
        }
        
        if (this.vrmB) {
            this.scene.remove(this.vrmB.scene);
            if (this.vrmaPlayerB) {
                this.vrmaPlayerB.dispose();
                this.vrmaPlayerB = null;
            }
            this.vrmB = null;
        }
        
        // Remove background plane
        if (this.backgroundPlane) {
            this.scene.remove(this.backgroundPlane);
            // Dispose geometry and material
            if (this.backgroundPlane.geometry) {
                this.backgroundPlane.geometry.dispose();
            }
            if (this.backgroundPlane.material) {
                if (this.backgroundPlane.material.map) {
                    this.backgroundPlane.material.map.dispose();
                }
                this.backgroundPlane.material.dispose();
            }
            this.backgroundPlane = null;
        }
        
        // Clear loaded animations
        this.loadedAnimations.clear();
        
        // Reset camera to default position using smooth transition system
        const defaultPos = new THREE.Vector3(0, 1.5, 3.5);
        const defaultLookAt = new THREE.Vector3(0, 1.2, 0);
        this.setCameraTarget(defaultPos, defaultLookAt);
        this.camera.fov = 45;
        this.camera.updateProjectionMatrix();
        
        // Clear scenario
        this.currentScenario = null;
        this.currentSceneIndex = 0;
        
        // Reset UI elements
        const playBtn = document.getElementById('play-scenario');
        const stopBtn = document.getElementById('stop-scenario');
        const buildVoiceCacheBtn = document.getElementById('build-voice-cache');
        const animationSelect = document.getElementById('animation-select');
        
        if (playBtn) playBtn.disabled = true;
        if (stopBtn) stopBtn.disabled = true;
        if (buildVoiceCacheBtn) buildVoiceCacheBtn.disabled = true;
        
        // Clear animation dropdown
        if (animationSelect) {
            animationSelect.innerHTML = '<option value="">Select Animation</option>';
        }
        
        // Update animation buttons
        this.updateAnimationButtons();
        
        // Clear file input values to allow re-selection of same files
        const fileInputs = [
            'scenario-file',
            'vrm-a-file', 
            'vrm-b-file',
            'background-file',
            'vrma-files'
        ];
        
        fileInputs.forEach(inputId => {
            const input = document.getElementById(inputId);
            if (input) {
                input.value = '';
            }
        });
        
        console.log('Scene reset completed');
    }

    async buildVoiceCache() {
        if (!this.currentScenario) {
            this.updateStatus('Please load a scenario first', 'error');
            return;
        }

        if (!this.voiceSynthesizer.isVoicevoxAvailable()) {
            this.updateStatus('VOICEVOX not available - cannot build voice cache', 'error');
            return;
        }

        this.updateStatus('Building voice cache...', 'loading');
        console.log('Starting voice cache build...');

        try {
            // Collect all text from scenes
            const voiceTasks = [];
            
            if (this.currentScenario.scenes) {
                for (const scene of this.currentScenario.scenes) {
                    if (scene.speaker && scene.text) {
                        // Get character voice settings
                        const character = this.currentScenario.characters[scene.speaker];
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
                    // Generate filename to check if already cached
                    const filename = await this.voiceSynthesizer.generateVoiceFilename(
                        task.speakerId, 
                        task.speed, 
                        task.text
                    );
                    
                    // Check if already cached
                    const isCached = await this.voiceSynthesizer.checkCachedVoice(filename);
                    
                    if (isCached) {
                        console.log(`Skipping cached voice: ${filename}`);
                        skipped++;
                    } else {
                        // Generate new voice
                        console.log(`Generating voice: ${task.speaker} - "${task.text.substring(0, 30)}..."`);
                        this.updateStatus(`Building cache: ${processed + 1}/${voiceTasks.length} - ${task.speaker}`, 'loading');
                        
                        const audioBuffer = await this.voiceSynthesizer.synthesizeVoice(
                            task.text, 
                            task.speakerId, 
                            task.speed
                        );
                        
                        if (audioBuffer) {
                            processed++;
                            console.log(`Successfully generated: ${filename}`);
                        } else {
                            failed++;
                            console.warn(`Failed to generate: ${filename}`);
                        }
                    }
                } catch (error) {
                    console.error(`Error processing voice task:`, task, error);
                    failed++;
                }
            }

            const message = `Voice cache build complete! Generated: ${processed}, Skipped: ${skipped}, Failed: ${failed}`;
            console.log(message);
            this.updateStatus(message, processed > 0 || skipped > 0 ? 'ready' : 'error');

        } catch (error) {
            console.error('Error building voice cache:', error);
            this.updateStatus('Error building voice cache: ' + error.message, 'error');
        }
    }

    async clearVoiceCache() {
        this.updateStatus('Clearing voice cache...', 'loading');
        console.log('Starting voice cache clear...');

        try {
            // キャッシュ情報を取得
            const cacheInfo = await this.voiceSynthesizer.getCacheInfo();
            console.log('Current cache info:', cacheInfo);

            // 確認ダイアログを表示
            const confirmMessage = `Clear voice cache?\n\nIndexedDB: ${cacheInfo.indexedDBCount || 0} files\nMemory: ${cacheInfo.memoryCount || 0} files\n\nThis action cannot be undone.`;
            
            if (!confirm(confirmMessage)) {
                this.updateStatus('Cache clear cancelled', 'ready');
                return;
            }

            // キャッシュクリア実行
            const success = await this.voiceSynthesizer.clearAllCache();
            
            if (success) {
                const message = `Voice cache cleared successfully! Removed ${(cacheInfo.indexedDBCount || 0) + (cacheInfo.memoryCount || 0)} cached files.`;
                console.log(message);
                this.updateStatus(message, 'ready');
            } else {
                throw new Error('Failed to clear cache');
            }

        } catch (error) {
            console.error('Error clearing voice cache:', error);
            this.updateStatus('Error clearing voice cache: ' + error.message, 'error');
        }
    }

    async loadScenarioFile(event) {
        const file = event.target.files[0];
        if (!file) return;

        try {
            // Reset everything before loading new scenario
            this.resetScene();
            
            const text = await file.text();
            
            // Reload initial settings before parsing/merging
            await this.loadInitialSettings();
            
            let sceneData;
            
            // Determine file type and parse accordingly
            if (file.name.toLowerCase().endsWith('.csv')) {
                // Parse CSV format
                sceneData = this.parseCSVScenario(text);
            } else {
                // Legacy JSON format (should not be used but kept for safety)
                sceneData = JSON.parse(text);
            }
            
            // Merge initial settings with scene data
            this.currentScenario = this.mergeScenarioData(sceneData);
            
            this.updateStatus('Scenario loaded, loading assets...', 'loading');
            console.log('Scenario merged and loaded:', this.currentScenario);
            
            // Auto-load assets from scenario
            await this.loadScenarioAssets();
            
            // Initialize telop system with merged scenario data
            if (this.telopSystem && this.currentScenario) {
                this.telopSystem.initializeFromScenario(this.currentScenario);
            }
            
        } catch (error) {
            this.updateStatus('Error loading scenario: ' + error.message, 'error');
        }
    }
    
    parseCSVScenario(csvText) {
        const lines = csvText.trim().split('\n');
        if (lines.length < 2) {
            throw new Error('CSV must have at least a header row and one data row');
        }
        
        // Parse header
        const headers = lines[0].split(',').map(h => h.trim());
        const expectedHeaders = ['command', 'target', 'scale', 'offset_x', 'offset_y', 'font_type', 'text', 'pause_after', 'animation', 'expression'];
        
        // Validate headers
        for (const header of expectedHeaders) {
            if (!headers.includes(header)) {
                throw new Error(`Missing required header: ${header}`);
            }
        }
        
        const scenes = [];
        let currentTarget = null;
        
        for (let i = 1; i < lines.length; i++) {
            const line = lines[i].trim();
            if (!line) continue; // Skip empty lines
            
            // Parse CSV line (handle quoted fields with commas and newlines)
            const fields = this.parseCSVLine(line);
            if (fields.length !== headers.length) {
                console.warn(`Line ${i + 1} has ${fields.length} fields, expected ${headers.length}. Skipping.`);
                continue;
            }
            
            const row = {};
            headers.forEach((header, index) => {
                row[header] = fields[index].trim();
            });
            
            // Handle target inheritance for talk and talk_nowait commands
            if ((row.command === 'talk' || row.command === 'talk_nowait') && row.target === '') {
                row.target = currentTarget;
            } else if (row.target) {
                currentTarget = row.target;
            }
            
            // Build scene object based on command
            const scene = {
                command: row.command || 'talk' // Default to talk for backward compatibility
            };
            
            switch (row.command) {
                case 'nop':
                    scene.type = 'wait';
                    if (row.pause_after) {
                        scene.duration = parseFloat(row.pause_after);
                    } else {
                        scene.duration = this.initialSettings?.settings?.animation?.default_pause || 1.0;
                    }
                    break;
                    
                case 'talk':
                    if (row.target) scene.speaker = row.target;
                    if (row.text) {
                        // Handle escaped newlines and backslashes
                        scene.text = row.text.replace(/\\n/g, '\n');
                    }
                    if (row.animation) scene.animation = row.animation;
                    if (row.expression) scene.expression = row.expression;
                    if (row.font_type) scene.font_type = row.font_type;
                    
                    // Handle pause_after
                    if (row.pause_after) {
                        scene.pause_after = parseFloat(row.pause_after);
                    } else {
                        scene.pause_after = this.initialSettings?.settings?.animation?.default_pause || 1.0;
                    }
                    break;
                    
                case 'talk_nowait':
                    if (row.target) scene.speaker = row.target;
                    if (row.text) {
                        // Handle escaped newlines and backslashes
                        scene.text = row.text.replace(/\\n/g, '\n');
                    }
                    if (row.animation) scene.animation = row.animation;
                    if (row.expression) scene.expression = row.expression;
                    if (row.font_type) scene.font_type = row.font_type;
                    
                    // Handle pause_after for timing-based transitions
                    scene.pause_after = row.pause_after ? parseFloat(row.pause_after) : 0;
                    break;
                    
                case 'camera':
                    scene.type = 'camera';
                    if (row.target) scene.camera_focus = row.target;
                    if (row.pause_after) {
                        scene.pause_after = parseFloat(row.pause_after);
                    }
                    break;
                    
                case 'media_add':
                    scene.type = 'media_add';
                    scene.media_type = row.target; // movie, image, text_0, text_1, text_2
                    if (row.text) scene.content = row.text;
                    if (row.scale) scene.scale = parseFloat(row.scale);
                    if (row.offset_x) scene.offset_x = parseFloat(row.offset_x);
                    if (row.offset_y) scene.offset_y = parseFloat(row.offset_y);
                    if (row.font_type) scene.font_type = row.font_type;
                    break;
                    
                case 'media_del':
                    scene.type = 'media_del';
                    scene.media_type = row.target; // movie, image, text_0, text_1, text_2
                    break;
                    
                case 'media_clear':
                    scene.type = 'media_clear';
                    break;
                    
                default:
                    console.warn(`Unknown command: ${row.command} at line ${i + 1}`);
                    continue;
            }
            
            scenes.push(scene);
        }
        
        return {
            title: 'CSV Scenario',
            description: 'Scenario loaded from CSV file',
            scenes: scenes
        };
    }
    
    parseCSVLine(line) {
        const fields = [];
        let current = '';
        let inQuotes = false;
        let i = 0;
        
        while (i < line.length) {
            const char = line[i];
            
            if (char === '"') {
                if (inQuotes && i + 1 < line.length && line[i + 1] === '"') {
                    // Escaped quote
                    current += '"';
                    i += 2;
                } else {
                    // Toggle quote mode
                    inQuotes = !inQuotes;
                    i++;
                }
            } else if (char === ',' && !inQuotes) {
                // Field separator
                fields.push(current);
                current = '';
                i++;
            } else {
                current += char;
                i++;
            }
        }
        
        // Add the last field
        fields.push(current);
        
        return fields;
    }
    
    mergeScenarioData(sceneData) {
        if (!this.initialSettings) {
            console.warn('Initial settings not loaded, using scene data only');
            return sceneData;
        }
        
        // Deep merge initial settings with scene data
        // Scene data takes priority over initial settings
        const merged = {
            title: sceneData.title || this.initialSettings.title || 'VRM Talk 5 Scenario',
            description: sceneData.description || this.initialSettings.description || '',
            settings: { ...this.initialSettings.settings, ...(sceneData.settings || {}) },
            characters: { ...this.initialSettings.characters, ...(sceneData.characters || {}) },
            font_types: { ...this.initialSettings.font_types, ...(sceneData.font_types || {}) },
            camera_sequences: { ...this.initialSettings.camera_sequences, ...(sceneData.camera_sequences || {}) },
            animation_settings: { ...this.initialSettings.animation_settings, ...(sceneData.animation_settings || {}) },
            scenes: sceneData.scenes || [] // Scenes come only from scene data
        };
        
        console.log('Merged scenario data:', merged);
        return merged;
    }
    
    async loadScenarioAssets() {
        if (!this.currentScenario) {
            console.warn('No scenario loaded');
            return;
        }
        
        try {
            // Load background image if specified
            if (this.currentScenario.settings?.background?.path) {
                console.log('Loading background from scenario:', this.currentScenario.settings.background.path);
                await this.loadAssetFile(this.currentScenario.settings.background.path, 'background');
            }
            
            // Load VRM files for characters
            if (this.currentScenario.characters) {
                for (const [charId, charData] of Object.entries(this.currentScenario.characters)) {
                    if (charData.vrm_path) {
                        let vrmPath = charData.vrm_path;
                        // If vrm_path doesn't contain '/' or '.', add .vrm extension
                        if (!vrmPath.includes('/') && !vrmPath.includes('.')) {
                            vrmPath = vrmPath + '.vrm';
                            console.log(`Converted VRM path from ${charData.vrm_path} to ${vrmPath}`);
                        }
                        console.log(`Loading VRM for ${charId}:`, vrmPath);
                        const character = charId === 'character_a' ? 'A' : 'B';
                        await this.loadAssetFile(vrmPath, 'vrm', character);
                    }
                }
            }
            
            // Collect all unique animation paths
            const animationPaths = new Set();
            
            // Add initial animations
            if (this.currentScenario.characters) {
                for (const charData of Object.values(this.currentScenario.characters)) {
                    if (charData.initial_animation) {
                        let animPath = charData.initial_animation;
                        // If doesn't contain '/' or '.', add .vrma extension
                        if (!animPath.includes('/') && !animPath.includes('.')) {
                            animPath = animPath + '.vrma';
                        }
                        animationPaths.add(animPath);
                    }
                    // Also check vrma_path for character initial motion
                    if (charData.vrma_path) {
                        let animPath = charData.vrma_path;
                        // If doesn't contain '/' or '.', add .vrma extension
                        if (!animPath.includes('/') && !animPath.includes('.')) {
                            animPath = animPath + '.vrma';
                        }
                        animationPaths.add(animPath);
                    }
                }
            }
            
            // Add scene animations
            if (this.currentScenario.scenes) {
                for (const scene of this.currentScenario.scenes) {
                    if (scene.animation) {
                        let animPath = scene.animation;
                        // If doesn't contain '/' or '.', add .vrma extension
                        if (!animPath.includes('/') && !animPath.includes('.')) {
                            animPath = animPath + '.vrma';
                        }
                        animationPaths.add(animPath);
                    }
                }
            }
            
            // Load all animations
            for (let animPath of animationPaths) {
                console.log('Loading animation:', animPath);
                
                // If animPath doesn't contain '/' or '.', treat it as filename prefix and add .vrma extension
                if (!animPath.includes('/') && !animPath.includes('.')) {
                    animPath = animPath + '.vrma';
                    console.log('Converted animation path to:', animPath);
                }
                
                await this.loadAssetFile(animPath, 'animation');
            }
            
            // Apply scenario settings (camera and character positioning)
            this.applyScenarioSettings();
            
            this.playInitialMotions(); 
            
            this.updateStatus('All scenario assets loaded and scene configured', 'ready');
            console.log('All scenario assets loaded and scene configured');
            
        } catch (error) {
            this.updateStatus('Error loading scenario assets: ' + error.message, 'error');
            console.error('Error loading scenario assets:', error);
        }
    }
    
    applyScenarioSettings() {
        if (!this.currentScenario) {
            console.warn('No scenario loaded');
            return;
        }

        // Apply scenario settings
        if (this.currentScenario.settings) {
            const settings = this.currentScenario.settings;
            
            // Camera settings
            if (settings.camera) {
                const cam = settings.camera;
                if (cam.initial_position && cam.initial_target) {
                    // Set camera targets for smooth transition
                    const position = new THREE.Vector3().fromArray(cam.initial_position);
                    const target = new THREE.Vector3().fromArray(cam.initial_target);
                    this.setCameraTarget(position, target);
                }
                if (cam.fov) {
                    this.camera.fov = cam.fov;
                    this.camera.updateProjectionMatrix();
                }
            }
        }

        // Position characters based on scenario
        if (this.currentScenario.characters) {
            const chars = this.currentScenario.characters;
            
            if (chars.character_a && this.vrmA) {
                const pos = chars.character_a.position || [-0.8, 0, 0];
                this.vrmA.scene.position.fromArray(pos);
                
                // Handle rotation - support both rotation array and rotation_y number
                if (chars.character_a.rotation && Array.isArray(chars.character_a.rotation)) {
                    this.vrmA.scene.rotation.fromArray(chars.character_a.rotation.map(deg => THREE.MathUtils.degToRad(deg)));
                } else if (chars.character_a.rotation_y !== undefined) {
                    this.vrmA.scene.rotation.y = THREE.MathUtils.degToRad(chars.character_a.rotation_y);
                } else {
                    this.vrmA.scene.rotation.y = THREE.MathUtils.degToRad(15); // default
                }
            }

            if (chars.character_b && this.vrmB) {
                const pos = chars.character_b.position || [0.8, 0, 0];
                this.vrmB.scene.position.fromArray(pos);
                
                // Handle rotation - support both rotation array and rotation_y number
                if (chars.character_b.rotation && Array.isArray(chars.character_b.rotation)) {
                    this.vrmB.scene.rotation.fromArray(chars.character_b.rotation.map(deg => THREE.MathUtils.degToRad(deg)));
                } else if (chars.character_b.rotation_y !== undefined) {
                    this.vrmB.scene.rotation.y = THREE.MathUtils.degToRad(chars.character_b.rotation_y);
                } else {
                    this.vrmB.scene.rotation.y = THREE.MathUtils.degToRad(-15); // default
                }
            }
        }

        // Enable the play scenario, record scenario and build voice cache buttons
        const playBtn = document.getElementById('play-scenario');
        const recordBtn = document.getElementById('record-scenario');
        const buildVoiceCacheBtn = document.getElementById('build-voice-cache');
        if (playBtn) {
            playBtn.disabled = false;
        }
        if (recordBtn) {
            recordBtn.disabled = false;
        }
        if (buildVoiceCacheBtn) {
            buildVoiceCacheBtn.disabled = false;
        }
        
        console.log('Scenario settings applied');
    }

    async playInitialMotions() {
        if (!this.currentScenario || !this.currentScenario.characters) {
            return;
        }

        console.log('Playing initial motions for characters...');
        console.log('Current state:', {
            vrmA: !!this.vrmA,
            vrmB: !!this.vrmB,
            vrmaPlayerA: !!this.vrmaPlayerA,
            vrmaPlayerB: !!this.vrmaPlayerB,
            VRMAnimationPlayer: !!this.VRMAnimationPlayer
        });

        // Play initial motion for character A
        if (this.currentScenario.characters.character_a?.vrma_path && this.vrmA && this.VRMAnimationPlayer) {
            try {
                // Ensure player is initialized
                if (!this.vrmaPlayerA) {
                    this.vrmaPlayerA = new this.VRMAnimationPlayer(this.vrmA, this.createVRMAnimationClip, this.VRMLookAtQuaternionProxy);
                    console.log('VRM Animation Player A initialized in playInitialMotions');
                }
                
                const vrmaPath = this.currentScenario.characters.character_a.vrma_path;
                // If vrma_path doesn't contain '/' or '.', treat it as filename prefix
                let animationFilename;
                if (vrmaPath.includes('/') || vrmaPath.includes('.')) {
                    // Traditional path format - extract filename without extension
                    animationFilename = vrmaPath.split('/').pop().replace(/\.[^/.]+$/, "");
                } else {
                    // Direct filename prefix format
                    animationFilename = vrmaPath;
                }
                const animationData = this.loadedAnimations.get(animationFilename);
                
                if (animationData) {
                    console.log(`Playing initial motion for character A: ${animationFilename}`);
                    this.playVRMAAnimation(this.vrmaPlayerA, animationData.data, false); // No looping
                } else {
                    console.log(`Initial animation not loaded for character A: ${animationFilename} - will use default pose`);
                }
            } catch (error) {
                console.error('Error playing initial motion for character A:', error);
            }
        } else {
            console.warn('Cannot play initial motion for character A - missing dependencies:', {
                vrmaPath: !!this.currentScenario.characters.character_a?.vrma_path,
                vrmA: !!this.vrmA,
                VRMAnimationPlayer: !!this.VRMAnimationPlayer
            });
        }

        // Play initial motion for character B
        if (this.currentScenario.characters.character_b?.vrma_path && this.vrmB && this.VRMAnimationPlayer) {
            try {
                // Ensure player is initialized
                if (!this.vrmaPlayerB) {
                    this.vrmaPlayerB = new this.VRMAnimationPlayer(this.vrmB, this.createVRMAnimationClip, this.VRMLookAtQuaternionProxy);
                    console.log('VRM Animation Player B initialized in playInitialMotions');
                }
                
                const vrmaPath = this.currentScenario.characters.character_b.vrma_path;
                // If vrma_path doesn't contain '/' or '.', treat it as filename prefix
                let animationFilename;
                if (vrmaPath.includes('/') || vrmaPath.includes('.')) {
                    // Traditional path format - extract filename without extension
                    animationFilename = vrmaPath.split('/').pop().replace(/\.[^/.]+$/, "");
                } else {
                    // Direct filename prefix format
                    animationFilename = vrmaPath;
                }
                const animationData = this.loadedAnimations.get(animationFilename);
                
                if (animationData) {
                    console.log(`Playing initial motion for character B: ${animationFilename}`);
                    this.playVRMAAnimation(this.vrmaPlayerB, animationData.data, false); // No looping
                } else {
                    console.log(`Initial animation not loaded for character B: ${animationFilename} - will use default pose`);
                }
            } catch (error) {
                console.error('Error playing initial motion for character B:', error);
            }
        } else {
            console.warn('Cannot play initial motion for character B - missing dependencies:', {
                vrmaPath: !!this.currentScenario.characters.character_b?.vrma_path,
                vrmB: !!this.vrmB,
                VRMAnimationPlayer: !!this.VRMAnimationPlayer
            });
        }
    }

    // Play initial motion for a specific character when VRM is loaded
    playInitialMotionForCharacter(character, vrm) {
        if (!this.currentScenario || !this.currentScenario.characters || !this.VRMAnimationPlayer) {
            return;
        }

        const characterKey = character === 'A' ? 'character_a' : 'character_b';
        const characterData = this.currentScenario.characters[characterKey];
        
        if (characterData?.vrma_path) {
            try {
                // Initialize player if needed
                const player = character === 'A' ? 'vrmaPlayerA' : 'vrmaPlayerB';
                if (!this[player]) {
                    this[player] = new this.VRMAnimationPlayer(vrm, this.createVRMAnimationClip, this.VRMLookAtQuaternionProxy);
                    console.log(`VRM Animation Player ${character} initialized in playInitialMotionForCharacter`);
                }
                
                const vrmaPath = characterData.vrma_path;
                // If vrma_path doesn't contain '/' or '.', treat it as filename prefix
                let animationFilename;
                if (vrmaPath.includes('/') || vrmaPath.includes('.')) {
                    // Traditional path format - extract filename without extension
                    animationFilename = vrmaPath.split('/').pop().replace(/\.[^/.]+$/, "");
                } else {
                    // Direct filename prefix format
                    animationFilename = vrmaPath;
                }
                const animationData = this.loadedAnimations.get(animationFilename);
                
                if (animationData) {
                    console.log(`Playing initial motion for character ${character}: ${animationFilename}`);
                    this.playVRMAAnimation(this[player], animationData.data, false);
                } else {
                    console.log(`Initial animation not loaded for character ${character}: ${animationFilename} - will use default pose`);
                }
            } catch (error) {
                console.error(`Error playing initial motion for character ${character}:`, error);
            }
        }
    }
    
    async loadAssetFile(assetPath, assetType, character = null) {
        try {
            // Convert relative path to full path with assets folder
            const fullPath = assetPath.startsWith('./') ? assetPath : `./assets/${assetPath}`;
            const response = await fetch(fullPath);
            if (!response.ok) {
                throw new Error(`Failed to load ${fullPath}: ${response.statusText}`);
            }
            
            const blob = await response.blob();
            
            // Create a File object to simulate file input
            const fileName = assetPath.split('/').pop();
            const file = new File([blob], fileName, { type: blob.type });
            
            // Create a mock event object
            const mockEvent = {
                target: {
                    files: [file]
                }
            };
            
            // Route to appropriate handler based on asset type
            switch (assetType) {
                case 'background':
                    await this.handleBackgroundUpload(mockEvent);
                    break;
                case 'vrm':
                    await this.handleVRMUpload(mockEvent, character);
                    break;
                case 'animation':
                    await this.handleVRMAUpload(mockEvent);
                    break;
                default:
                    console.warn(`Unknown asset type: ${assetType}`);
            }
            
        } catch (error) {
            console.error(`Error loading asset ${assetPath} (full path: ./assets/${assetPath}):`, error);
            throw error;
        }
    }
    
    async loadMediaFile(mediaPath) {
        try {
            console.log(`Loading media file using same method as VRM/VRMA: ${mediaPath}`);
            
            // Handle data URLs (base64 encoded data)
            if (mediaPath.startsWith('data:')) {
                console.log('Loading data URL as media file');
                const response = await fetch(mediaPath);
                const blob = await response.blob();
                const fileName = 'data_url_file';
                const file = new File([blob], fileName, { type: blob.type });
                console.log(`Created file from data URL: ${fileName} (${blob.type}, ${blob.size} bytes)`);
                return file;
            }
            
            // Use the same logic as loadAssetFile for VRM/VRMA files
            const fullPath = mediaPath.startsWith('./') ? mediaPath : `./assets/${mediaPath}`;
            console.log(`Trying path: ${fullPath}`);
            
            const response = await fetch(fullPath);
            if (!response.ok) {
                throw new Error(`Failed to load media file ${mediaPath} from ${fullPath}: ${response.statusText}`);
            }
            
            const blob = await response.blob();
            console.log(`Blob type: ${blob.type}, size: ${blob.size}`);
            
            // Check if we got HTML instead of media file
            if (blob.type === 'text/html' || blob.type === 'text/plain') {
                throw new Error(`Media file not found: ${mediaPath}. Server returned HTML instead of media file. Make sure the file exists in the assets folder.`);
            }
            
            // Create a File object to simulate file input
            const fileName = mediaPath.split('/').pop();
            const file = new File([blob], fileName, { type: blob.type });
            
            console.log(`Successfully loaded media file: ${fileName} (${blob.type}, ${blob.size} bytes)`);
            return file;
            
        } catch (error) {
            console.error(`Error loading media file ${mediaPath}:`, error);
            throw error;
        }
    }

    async handleVRMUpload(event, character) {
        const file = event.target.files[0];
        if (!file) return;

        this.updateStatus(`Loading VRM ${character}...`, 'loading');

        try {
            const url = URL.createObjectURL(file);
            const gltf = await this.loadVRM(url);
            
            if (character === 'A') {
                if (this.vrmA) {
                    this.scene.remove(this.vrmA.scene);
                    if (this.vrmaPlayerA) {
                        this.vrmaPlayerA.dispose();
                    }
                }
                this.vrmA = gltf.userData.vrm;
                if (this.VRMAnimationPlayer) {
                    this.vrmaPlayerA = new this.VRMAnimationPlayer(this.vrmA, this.createVRMAnimationClip, this.VRMLookAtQuaternionProxy);
                }
                // Apply scenario positioning if available
                const characterKey = 'character_a';
                const scenarioPosition = this.currentScenario?.characters?.[characterKey];
                this.setupVRMCharacter(this.vrmA, 'A', scenarioPosition);
                this.setLastLoadedCharacter('A');
                this.updateAnimationButtons();
                
                // Update telop system with VRM objects
                if (this.telopSystem) {
                    this.telopSystem.setVRMObjects(this.vrmA, this.vrmB);
                }
            } else {
                if (this.vrmB) {
                    this.scene.remove(this.vrmB.scene);
                    if (this.vrmaPlayerB) {
                        this.vrmaPlayerB.dispose();
                    }
                }
                this.vrmB = gltf.userData.vrm;
                if (this.VRMAnimationPlayer) {
                    this.vrmaPlayerB = new this.VRMAnimationPlayer(this.vrmB, this.createVRMAnimationClip, this.VRMLookAtQuaternionProxy);
                }
                // Apply scenario positioning if available
                const characterKey = 'character_b';
                const scenarioPosition = this.currentScenario?.characters?.[characterKey];
                this.setupVRMCharacter(this.vrmB, 'B', scenarioPosition);
                this.setLastLoadedCharacter('B');
                this.updateAnimationButtons();
                
                // Update telop system with VRM objects
                if (this.telopSystem) {
                    this.telopSystem.setVRMObjects(this.vrmA, this.vrmB);
                }
            }

            URL.revokeObjectURL(url);
            this.updateStatus(`VRM ${character} loaded`, 'ready');
            
        } catch (error) {
            this.updateStatus(`Error loading VRM ${character}: ${error.message}`, 'error');
        }
    }

    async loadVRM(url) {
        return new Promise((resolve, reject) => {
            this.loader.load(
                url,
                (gltf) => {
                    const vrm = gltf.userData.vrm;
                    
                    // Check VRM version and apply Z-axis flip for VRM 0.x
                    const vrmVersion = this.getVRMVersion(vrm);
                    console.log('VRM version detected:', vrmVersion);
                    
                    // Apply VRM utils first
                    VRMUtils.removeUnnecessaryVertices(gltf.scene);
                    VRMUtils.combineSkeletons(gltf.scene); // Use the new recommended method
                    
                    // Apply VRM 0.x fix after VRM utils to prevent override
                    if (vrmVersion && (vrmVersion.startsWith('0.') || vrmVersion === '0' || vrmVersion.startsWith('0x'))) {
                        console.log('VRM 0.x detected, applying Z-axis flip after VRM utils');
                        gltf.scene.scale.z = -1; // Z-axis flip (front/back inversion)
                        console.log('Applied scale:', gltf.scene.scale);
                        console.log('Current rotation:', gltf.scene.rotation);
                    }
                    
                    resolve(gltf);
                },
                (progress) => {
                    //console.log('Loading progress:', (progress.loaded / progress.total) * 100 + '%');
                },
                reject
            );
        });
    }

    // Helper method to detect VRM version
    getVRMVersion(vrm) {
        try {
            // Check for VRM 1.0 properties (newer format)
            if (vrm.meta && vrm.meta.metaVersion) {
                return vrm.meta.metaVersion;
            }
            
            // Check for VRM 0.x properties (legacy format)
            if (vrm.meta && vrm.meta.version) {
                return vrm.meta.version;
            }
            
            // Try to detect based on VRM object structure
            if (vrm.humanoid && vrm.humanoid.humanBones) {
                // VRM 1.0 structure
                return '1.0';
            } else if (vrm.humanoid && vrm.humanoid.humanDescription) {
                // VRM 0.x structure  
                return '0.x';
            }
            
            // Fallback: assume VRM 1.0 if uncertain
            console.warn('Could not determine VRM version, assuming VRM 1.0');
            return '1.0';
            
        } catch (error) {
            console.error('Error detecting VRM version:', error);
            return '1.0'; // Safe fallback
        }
    }

    setupVRMCharacter(vrm, character, scenarioCharacterData = null) {
        // Default positions based on scenario format
        const defaultPositions = {
            'A': { x: -0.8, y: 0, z: 0, rotationY: 15 },
            'B': { x: 0.8, y: 0, z: 0, rotationY: -15 }
        };

        let pos = defaultPositions[character];
        
        // Use scenario position if available
        if (scenarioCharacterData) {
            if (scenarioCharacterData.position) {
                pos = {
                    x: scenarioCharacterData.position[0],
                    y: scenarioCharacterData.position[1],
                    z: scenarioCharacterData.position[2],
                    rotationY: scenarioCharacterData.rotation ? scenarioCharacterData.rotation[1] : pos.rotationY
                };
            }
        }

        vrm.scene.position.set(pos.x, pos.y, pos.z);
        vrm.scene.rotation.y = THREE.MathUtils.degToRad(pos.rotationY);

        // Enable shadows
        vrm.scene.traverse((obj) => {
            if (obj.isMesh) {
                obj.castShadow = true;
                obj.receiveShadow = true;
            }
        });

        // Create VRMLookAtQuaternionProxy to suppress warnings
        this.setupVRMLookAtProxy(vrm);

        // Initialize SpringBones to prevent initial instability
        this.initializeSpringBones(vrm);
        
        // Apply SpringBone dampening settings
        this.adjustSpringBoneSettings(vrm, {
            dampingRatio: 0.7,   // 動きを70%に抑制
            stiffness: 0.6,      // 少し硬めに
            gravityPower: 0.4,   // 重力の影響を40%に
            enabled: true
        });

        // Debug: Log VRM bone structure
        // console.log(`=== VRM ${character} Bone Structure ===`);
        // if (vrm.humanoid) {
        //     console.log('Humanoid bones available:');
        //     const humanoidBones = vrm.humanoid.humanBones;
        //     for (const boneName in humanoidBones) {
        //         const bone = humanoidBones[boneName];
        //         if (bone && bone.node) {
        //             console.log(`  ${boneName}: ${bone.node.name}`);
        //         }
        //     }
        // }

        // Also log the scene hierarchy for bone names
        // console.log('Scene bone names:');
        // vrm.scene.traverse((obj) => {
        //     if (obj.isBone || obj.type === 'Bone') {
        //         console.log(`  Bone: ${obj.name}`);
        //     }
        // });
        // console.log('=================================');

        // Debug: Log available expressions
        if (vrm.expressionManager) {
            console.log(`=== VRM ${character} Expression Manager ===`);
            console.log('Expression Manager object:', vrm.expressionManager);
            console.log('Expression Map object:', vrm.expressionManager.expressionMap);
            
            // Try different ways to access expression names
            let expressionNames = [];
            
            if (vrm.expressionManager.expressionMap) {
                // Try different approaches
                if (typeof vrm.expressionManager.expressionMap.keys === 'function') {
                    expressionNames = Array.from(vrm.expressionManager.expressionMap.keys());
                } else if (vrm.expressionManager.expressionMap instanceof Map) {
                    expressionNames = Array.from(vrm.expressionManager.expressionMap.keys());
                } else if (typeof vrm.expressionManager.expressionMap === 'object') {
                    expressionNames = Object.keys(vrm.expressionManager.expressionMap);
                }
            }
            
            console.log('Available expressions:', expressionNames);
            
            // Test all expressions that were reported as available
            const commonExpressions = [
                'neutral', 'happy', 'angry', 'sad', 'relaxed', 'surprised',
                'blink', 'blinkLeft', 'blinkRight',
                'aa', 'ih', 'ou', 'ee', 'oh'
                // Also test our original names to confirm they don't exist
                //'fun', 'sorrow', 'joy', 'close', 'close_r', 'close_l'
            ];
            
            console.log('Testing common expression names:');
            commonExpressions.forEach(expr => {
                const expression = vrm.expressionManager.getExpression(expr);
                if (expression) {
                    console.log(`  ✓ Found: ${expr}`);
                } else {
                    console.log(`  ✗ Not found: ${expr}`);
                }
            });
            console.log('=======================================');
        }

        this.scene.add(vrm.scene);
        
        // Debug available expressions using FacialAnimationSystem
        if (this.facialAnimation) {
            const availableExpressions = this.facialAnimation.getAvailableExpressions(vrm);
            const availablePhonemes = this.facialAnimation.getAvailablePhonemes(vrm);
            console.log(`${character} - Available expressions:`, availableExpressions);
            console.log(`${character} - Available phonemes:`, availablePhonemes);
        }
        
        // Note: Initial motion will be set when scenario is played
        // No need to set initial motion here as animations may not be loaded yet
        console.log(`VRM character ${character} setup complete - initial motion will be set during scenario playback`);
    }

    setupVRMLookAtProxy(vrm) {
        // Create VRMLookAtQuaternionProxy if the class is available
        if (this.VRMLookAtQuaternionProxy && vrm.lookAt) {
            // Check if VRMLookAtQuaternionProxy already exists in scene children
            let proxy = vrm.scene.children.find((obj) => obj instanceof this.VRMLookAtQuaternionProxy);
            
            if (!proxy) {
                try {
                    // Create the proxy and add it to the scene as a child object
                    proxy = new this.VRMLookAtQuaternionProxy(vrm.lookAt);
                    proxy.name = 'VRMLookAtQuaternionProxy';
                    vrm.scene.add(proxy);
                    
                    // Also set it as quaternionProxy for compatibility
                    vrm.lookAt.quaternionProxy = proxy;
                    
                    console.log(`VRMLookAtQuaternionProxy created and added to VRM scene`);
                } catch (error) {
                    console.warn('Failed to create VRMLookAtQuaternionProxy:', error);
                }
            }
        }
    }

    initializeSpringBones(vrm) {
        // Initialize SpringBones to prevent initial instability
        if (vrm.springBoneManager) {
            // Reset all spring bones to their rest positions
            const springBones = vrm.springBoneManager.joints;
            if (springBones) {
                springBones.forEach((joint) => {
                    // Reset joint to initial rotation
                    if (joint.bone) {
                        joint.bone.rotation.set(0, 0, 0);
                    }
                    
                    // Reset velocities and other internal state
                    if (joint._currentTail) {
                        joint._currentTail.copy(joint._initialLocalChildPosition);
                    }
                    if (joint._prevTail) {
                        joint._prevTail.copy(joint._initialLocalChildPosition);
                    }
                    
                    // Reset any accumulated spring forces
                    joint._worldPosition = joint._worldPosition || new THREE.Vector3();
                    joint._centerSpacePosition = joint._centerSpacePosition || new THREE.Vector3();
                    joint._nextTail = joint._nextTail || new THREE.Vector3();
                });
                
                console.log(`Initialized ${springBones.length} SpringBone joints`);
            }
            
            // Force an update cycle to stabilize the physics
            vrm.springBoneManager.reset();
            
            // Run a few update cycles with zero delta time to let physics settle
            for (let i = 0; i < 3; i++) {
                vrm.springBoneManager.update(0.0);
            }
        }
    }

    // SpringBone動作を抑制する設定
    adjustSpringBoneSettings(vrm, settings = {}) {
        if (!vrm.springBoneManager) return;

        const {
            dampingRatio = 0.8,     // 減衰率 (0.0-1.0, 高いほど動きが抑制される)
            stiffness = 0.5,        // 剛性 (0.0-1.0, 低いほど柔らかく)
            gravityPower = 0.3,     // 重力の影響 (0.0-1.0, 低いほど重力が弱い)
            enabled = true          // SpringBone全体の有効/無効
        } = settings;

        console.log(`Adjusting SpringBone settings: damping=${dampingRatio}, stiffness=${stiffness}, gravity=${gravityPower}`);

        const springBones = vrm.springBoneManager.joints;
        if (springBones) {
            springBones.forEach((joint) => {
                // 各ジョイントの設定を調整
                if (joint.settings) {
                    // 減衰率を調整 (動きの抑制)
                    joint.settings.dragForce = Math.min(joint.settings.dragForce * dampingRatio, 1.0);
                    
                    // 剛性を調整 (SpringBoneの硬さ)
                    joint.settings.stiffiness = joint.settings.stiffiness * stiffness;
                    
                    // 重力の影響を調整
                    if (joint.settings.gravityPower !== undefined) {
                        joint.settings.gravityPower = joint.settings.gravityPower * gravityPower;
                    }
                }
            });
        }

        // SpringBone全体の有効/無効を制御
        if (!enabled) {
            vrm.springBoneManager.joints = [];
        }
    }

    async handleBackgroundUpload(event) {
        const file = event.target.files[0];
        if (!file) return;

        try {
            const url = URL.createObjectURL(file);
            
            // Remove existing background
            if (this.backgroundPlane) {
                this.scene.remove(this.backgroundPlane);
            }

            // Load texture with proper callback handling
            const texture = new THREE.TextureLoader().load(
                url,
                // onLoad callback
                (texture) => {
                    console.log('Background texture loaded successfully');
                    
                    // Get image dimensions from the texture
                    const imageWidth = texture.image.width;
                    const imageHeight = texture.image.height;
                    const aspectRatio = imageWidth / imageHeight;
                    
                    console.log(`Image dimensions: ${imageWidth}x${imageHeight}, aspect ratio: ${aspectRatio}`);
                    
                    // Calculate plane size to fit screen while maintaining aspect ratio
                    const maxWidth = 20;  // Maximum width
                    const maxHeight = 12; // Maximum height
                    
                    let planeWidth, planeHeight;
                    
                    if (aspectRatio > maxWidth / maxHeight) {
                        // Image is wider - fit to width
                        planeWidth = maxWidth;
                        planeHeight = maxWidth / aspectRatio;
                    } else {
                        // Image is taller - fit to height  
                        planeHeight = maxHeight;
                        planeWidth = maxHeight * aspectRatio;
                    }
                    
                    console.log(`Plane size: ${planeWidth}x${planeHeight}`);
                    
                    // Create background plane with proper aspect ratio
                    const geometry = new THREE.PlaneGeometry(planeWidth, planeHeight);
                    const material = new THREE.MeshBasicMaterial({
                        map: texture,
                        transparent: false
                    });
                    
                    this.backgroundPlane = new THREE.Mesh(geometry, material);
                    this.backgroundPlane.position.z = -9;
                    this.scene.add(this.backgroundPlane);
                    
                    this.updateStatus('Background loaded with correct aspect ratio', 'ready');
                    // Clean up blob URL after successful loading
                    URL.revokeObjectURL(url);
                },
                // onProgress callback
                undefined,
                // onError callback
                (error) => {
                    console.error('Error loading background texture:', error);
                    this.updateStatus('Error loading background texture', 'error');
                    URL.revokeObjectURL(url);
                }
            );
            
        } catch (error) {
            this.updateStatus('Error loading background: ' + error.message, 'error');
        }
    }

    async handleVRMAUpload(event) {
        const files = event.target.files;
        if (!files || files.length === 0) return;

        console.log(`Attempting to load ${files.length} VRMA files`);
        this.updateStatus('Loading VRMA animations...', 'loading');

        try {
            let loadedCount = 0;

            for (const file of files) {
                const url = URL.createObjectURL(file);
                const filename = file.name.replace(/\.[^/.]+$/, ""); // Remove extension
                
                console.log(`Loading file: ${file.name} (${file.size} bytes)`);
                
                try {
                    // Use the official VRM Animation loader
                    const gltf = await this.loadVRMA(url);
                    
                    console.log('VRMA GLTF loaded:', gltf);
                    console.log('VRMA userData:', gltf.userData);
                    console.log('VRMA animations:', gltf.animations);
                    
                    // Get VRM animation data from userData.vrmAnimations (the correct location)
                    let vrmAnimation = null;
                    
                    if (gltf.userData.vrmAnimations && gltf.userData.vrmAnimations.length > 0) {
                        // Use the VRM Animation object from userData
                        vrmAnimation = gltf.userData.vrmAnimations[0];
                        console.log('Using vrmAnimations from userData:', vrmAnimation);
                    } else if (gltf.animations && gltf.animations.length > 0) {
                        // Fallback to raw animations
                        vrmAnimation = gltf.animations[0];
                        console.log('Using fallback animations:', vrmAnimation);
                    }
                    
                    if (vrmAnimation) {
                        const animationData = vrmAnimation;
                        
                        console.log(`Successfully loaded VRMA:`, animationData);
                        
                        this.loadedAnimations.set(filename, {
                            data: animationData,
                            gltf: gltf, // Store full GLTF for debugging
                            url: url,
                            filename: filename
                        });
                        loadedCount++;
                        console.log(`Successfully stored animation: ${filename}`);
                    } else {
                        console.warn(`No VRM animation data found in ${filename}`);
                        console.log('Available data:', {
                            userData: Object.keys(gltf.userData),
                            hasAnimations: gltf.animations?.length,
                            vrmAnimationsCount: gltf.userData.vrmAnimations?.length
                        });
                    }
                } catch (error) {
                    console.error(`Error loading ${filename}:`, error);
                    console.error('File details:', {
                        name: file.name,
                        size: file.size,
                        type: file.type
                    });
                }
                
                URL.revokeObjectURL(url);
            }

            console.log(`Total animations loaded: ${loadedCount}, stored animations:`, this.loadedAnimations);
            this.updateAnimationList();
            
            // Set last loaded animation as selected
            if (loadedCount > 0) {
                this.setLastLoadedAnimation();
            }
            
            this.updateStatus(`Loaded ${loadedCount}/${files.length} animations`, loadedCount > 0 ? 'ready' : 'error');

        } catch (error) {
            console.error('Error in handleVRMAUpload:', error);
            this.updateStatus('Error loading VRMA animations: ' + error.message, 'error');
        }
    }

    async loadVRMA(url) {
        return new Promise((resolve, reject) => {
            this.vrmaLoader.load(
                url,
                (gltf) => {
                    resolve(gltf);
                },
                (progress) => {
                    console.log('VRMA loading progress:', Math.round((progress.loaded / progress.total) * 100) + '%');
                },
                reject
            );
        });
    }

    updateAnimationList() {
        console.log('updateAnimationList: Starting update, loadedAnimations size:', this.loadedAnimations.size);
        
        const animationSelect = document.getElementById('animation-select');

        if (!animationSelect) {
            console.error('updateAnimationList: animation-select element not found');
            return;
        }

        // Clear existing options
        animationSelect.innerHTML = '<option value="">Select Animation</option>';

        // Add loaded animations to select
        for (const [name, animation] of this.loadedAnimations) {
            console.log('updateAnimationList: Adding animation to select:', name);
            const option = document.createElement('option');
            option.value = name;
            option.textContent = name;
            animationSelect.appendChild(option);
        }

        // Enable/disable animation select based on loaded animations
        if (this.loadedAnimations.size > 0) {
            animationSelect.disabled = false;
            console.log('updateAnimationList: Animation select enabled with', this.loadedAnimations.size, 'animations');
        } else {
            animationSelect.disabled = true;
            console.log('updateAnimationList: No animations to display');
        }

        this.updateAnimationButtons();
    }
    
    setLastLoadedCharacter(character) {
        const characterSelect = document.getElementById('character-select');
        if (characterSelect) {
            characterSelect.value = character;
            console.log(`Set character selection to: ${character}`);
        }
    }
    
    setLastLoadedAnimation() {
        const animationSelect = document.getElementById('animation-select');
        if (animationSelect && this.loadedAnimations.size > 0) {
            // Get the last loaded animation name
            const animationNames = Array.from(this.loadedAnimations.keys());
            const lastAnimation = animationNames[animationNames.length - 1];
            
            animationSelect.value = lastAnimation;
            console.log(`Set animation selection to: ${lastAnimation}`);
            
            // Update animation buttons after selection change
            this.updateAnimationButtons();
        }
    }

    updateAnimationButtons() {
        const animationSelect = document.getElementById('animation-select');
        const playAnimationBtn = document.getElementById('play-animation');
        const stopAnimationBtn = document.getElementById('stop-animation');
        const setExpressionBtn = document.getElementById('set-expression');
        const setPhonemeBtn = document.getElementById('set-phoneme');
        const applySpringBoneBtn = document.getElementById('apply-springbone');

        const hasSelection = animationSelect.value !== '';
        const hasVRM = this.vrmA || this.vrmB;
        
        playAnimationBtn.disabled = !hasSelection || !hasVRM;
        stopAnimationBtn.disabled = !hasSelection || !hasVRM;
        setExpressionBtn.disabled = !hasVRM;
        setPhonemeBtn.disabled = !hasVRM;
        applySpringBoneBtn.disabled = !hasVRM;
    }

    playSelectedAnimation() {
        const animationSelect = document.getElementById('animation-select');
        const characterSelect = document.getElementById('character-select');

        const animationName = animationSelect.value;
        const character = characterSelect.value;

        if (!animationName) {
            this.updateStatus('Please select an animation', 'error');
            return;
        }

        const player = character === 'A' ? this.vrmaPlayerA : this.vrmaPlayerB;
        const characterName = character === 'A' ? 'Character A' : 'Character B';

        if (!player) {
            this.updateStatus(`${characterName} not loaded`, 'error');
            return;
        }

        const animation = this.loadedAnimations.get(animationName);
        if (!animation) {
            this.updateStatus('Animation not found', 'error');
            return;
        }

        try {
            this.playVRMAAnimation(player, animation.data, false); // Disable looping - return to default pose
            this.updateStatus(`Playing ${animationName} on ${characterName}`, 'loading');
        } catch (error) {
            this.updateStatus('Error playing animation: ' + error.message, 'error');
        }
    }

    stopSelectedAnimation() {
        const characterSelect = document.getElementById('character-select');
        const character = characterSelect.value;
        const player = character === 'A' ? this.vrmaPlayerA : this.vrmaPlayerB;
        const characterName = character === 'A' ? 'Character A' : 'Character B';

        if (player) {
            player.stopAnimation();
            this.updateStatus(`Stopped animation on ${characterName}`, 'ready');
        }
    }

    playVRMAAnimation(player, vrma, loop = false) {
        if (!player || !vrma) return;

        // Use the official createVRMAnimationClip function with smooth blending
        player.playVRMAnimation(vrma, loop);
    }


    playScenario() {
        if (!this.currentScenario || !this.vrmA || !this.vrmB) {
            this.updateStatus('Please load scenario and both VRM models first', 'error');
            return;
        }

        this.isPlaying = true;
        this.currentSceneIndex = 0;
        
        const playBtn = document.getElementById('play-scenario');
        const stopBtn = document.getElementById('stop-scenario');
        
        playBtn.disabled = true;
        stopBtn.disabled = false;
        
        this.updateStatus('Playing scenario...', 'loading');
        this.playNextScene();
    }

    async playNextScene() {
        if (!this.isPlaying || this.currentSceneIndex >= this.currentScenario.scenes.length) {
            this.stopScenario();
            return;
        }

        const scene = this.currentScenario.scenes[this.currentSceneIndex];
        console.log('Playing scene:', scene);

        await this.executeScene(scene, { isRecording: false });

        this.currentSceneIndex++;
        
        if (this.isPlaying) {
            this.playNextScene();
        }
    }

    // 統合されたシーン実行関数
    async executeScene(scene, options = {}) {
        const { 
            isRecording = false, 
            sceneNumber = this.currentSceneIndex + 1,
            recordingStartTime = null 
        } = options;

        // Handle camera focus
        this.setCameraFocus(scene.camera_focus);
        
        // Handle telop font settings if specified
        if (scene.speaker && this.telopSystem) {
            // Update font settings for this character if specified
            if (scene.font_type || scene.font) {
                this.telopSystem.updateFontSettings(scene.speaker, scene.font, scene.font_type);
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

        // Handle speaking scene - require speaker
        if (!scene.speaker) return;

        // Handle speaking scene
        if (!isRecording) {
            this.updateStatus(`${scene.speaker}: ${scene.text}`, 'loading');
        }
        
        // Get character voice settings
        const character = this.currentScenario.characters[scene.speaker];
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
            animationPromises.push(this.playSceneAnimation(scene));
        }
        
        // Set facial expression if specified
        if (scene.expression) {
            this.setCharacterExpression(scene.speaker, scene.expression);
        }
        
        // Show telop if text is provided
        if (scene.text && this.telopSystem) {
            // Calculate telop duration based on voice duration or text length
            let telopDuration = 3000; // Default duration
            if (scene.text.length > 0) {
                telopDuration = Math.max(2000, scene.text.length * 150); // 150ms per character
            }
            this.telopSystem.showTelop(scene.text, scene.speaker, telopDuration);
        }
        
        // Play voice if text is provided
        if (scene.text) {
            if (isRecording) {
                // Recording mode: handle audio buffer storage and timing
                voicePromises.push(this.handleVoiceForRecording(scene.text, speakerId, speed, scene.speaker, sceneNumber, recordingStartTime));
            } else {
                // Normal playback mode: use lip-sync
                voicePromises.push(this.playVoiceWithLipSync(scene.text, speakerId, speed, scene.speaker));
            }
        }
        
        // Handle waiting based on command type
        if (scene.command === 'talk_nowait') {
            // For talk_nowait, start voice and animation in parallel but only wait for animation
            Promise.all(voicePromises); // Start voice but don't await
            await Promise.all(animationPromises);
            
            // For talk_nowait, pause_after is used for timing-based transitions
            if (scene.pause_after > 0) {
                await this.wait(scene.pause_after);
            }
            
            // For talk_nowait, telop will remain visible for concurrent speech
            // It will be managed by the next scene or manual clearing
        } else {
            // For regular talk, wait for both animation and voice to complete
            await Promise.all([...animationPromises, ...voicePromises]);
            
            // Hide telop after scene completion (only for regular talk)
            if (scene.text && this.telopSystem) {
                this.telopSystem.hideTelopForCharacter(scene.speaker);
            }
            
            // Additional pause after scene
            const additionalPause = scene.pause_after || 0;
            if (additionalPause > 0) {
                await this.wait(additionalPause);
            }
        }
    }

    // Recording用の音声処理（リップシンク付き）
    async handleVoiceForRecording(text, speakerId, speed, speaker, sceneNumber, recordingStartTime) {
        console.log(`Recording voice with lip-sync: "${text}" (speaker: ${speakerId}, character: ${speaker})`);

        const audioBuffer = await this.voiceSynthesizer.synthesizeVoice(text, speakerId, speed);
        
        if (audioBuffer) {
            // Store audio buffer for later export
            const audioFileName = `scene_${sceneNumber}_${speaker}.wav`;
            this.sceneAudioBuffers.set(audioFileName, audioBuffer);

            // Get audio duration and record timing
            const audioContext = new (window.AudioContext || window.webkitAudioContext)();
            const decodedAudio = await audioContext.decodeAudioData(audioBuffer.slice(0));
            const duration = decodedAudio.duration;

            if (recordingStartTime) {
                const relativeStartTime = (performance.now() - recordingStartTime) / 1000;
                this.audioTimings.push({
                    audioFile: audioFileName,
                    startTime: relativeStartTime,
                    text: text,
                    duration: duration,
                    index: sceneNumber
                });
            }

            // Play with lip-sync during recording
            return this.playVoiceWithLipSyncForRecording(audioBuffer, speaker);
        } else {
            // Fallback timing if no voice synthesis
            const estimatedDuration = text.length * 100;
            await new Promise(resolve => setTimeout(resolve, estimatedDuration));
        }
    }

    // Recording時のリップシンク付き音声再生
    async playVoiceWithLipSyncForRecording(audioBuffer, speaker) {
        const vrm = speaker === 'character_a' ? this.vrmA : this.vrmB;
        const lipSync = speaker === 'character_a' ? this.lipSyncA : this.lipSyncB;
        
        if (!vrm || !lipSync) {
            // Fallback to regular voice playback
            return this.voiceSynthesizer.playVoice(audioBuffer);
        }

        try {
            // Initialize audio context for lip-sync
            await lipSync.initializeAudioContext();
            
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
                        lipSync.stopAnalysis(vrm);
                        URL.revokeObjectURL(audioUrl);
                        resolve();
                    });
                    
                    audioElement.addEventListener('error', (error) => {
                        console.error('Audio playback error during recording:', error);
                        lipSync.stopAnalysis(vrm);
                        URL.revokeObjectURL(audioUrl);
                        resolve();
                    });
                });
            } else {
                // Fallback to regular audio playback
                return this.voiceSynthesizer.playVoice(audioBuffer);
            }
            
        } catch (error) {
            console.error('Error in playVoiceWithLipSyncForRecording:', error);
            return this.voiceSynthesizer.playVoice(audioBuffer);
        }
    }

    setCameraFocus(focus) {
        if (!focus || !this.currentScenario.camera_sequences) return;

        const cameraSeq = this.currentScenario.camera_sequences[focus];
        if (!cameraSeq) return;

        // Use the new smooth camera system
        const targetPos = new THREE.Vector3().fromArray(cameraSeq.position);
        const targetLookAt = new THREE.Vector3().fromArray(cameraSeq.target);
        
        this.setCameraTarget(targetPos, targetLookAt);
        console.log(`Camera focus changed to: ${focus}`);
    }

    async playSceneAnimation(scene) {
        const player = scene.speaker === 'character_a' ? this.vrmaPlayerA : this.vrmaPlayerB;
        
        if (player && scene.animation) {
            try {
                // No looping - play animation once
                const shouldLoop = false;
                
                // Try to find animation by filename first
                // If scene.animation doesn't contain '/' or '.', treat it as filename prefix
                let animationFilename;
                if (scene.animation.includes('/') || scene.animation.includes('.')) {
                    // Traditional path format - extract filename without extension
                    animationFilename = scene.animation.split('/').pop().replace(/\.[^/.]+$/, "");
                } else {
                    // Direct filename prefix format
                    animationFilename = scene.animation;
                }
                let animationData = this.loadedAnimations.get(animationFilename);
                
                if (animationData) {
                    // Use loaded animation with scene loop setting
                    this.playVRMAAnimation(player, animationData.data, shouldLoop);
                    console.log(`Playing loaded animation: ${animationFilename} for ${scene.speaker} (loop: ${shouldLoop})`);
                } else {
                    // Try to load animation from URL/path if not already loaded
                    console.log(`Animation ${animationFilename} not found in loaded animations, trying to load from: ${scene.animation}`);
                    
                    try {
                        const vrmaLoader = new VRMALoader();
                        const vrma = await vrmaLoader.load(scene.animation);
                        
                        // Cache the loaded animation
                        this.loadedAnimations.set(animationFilename, {
                            data: vrma,
                            filename: animationFilename
                        });
                        
                        this.updateAnimationList();
                        this.playVRMAAnimation(player, vrma, shouldLoop);
                        console.log(`Loaded and playing animation: ${animationFilename} for ${scene.speaker} (loop: ${shouldLoop})`);
                        
                    } catch (loadError) {
                        console.log(`Could not load animation from ${scene.animation}, using idle animation`);
                        player.playIdleAnimation();
                    }
                }
                
            } catch (error) {
                console.error('Error playing animation:', error);
                player.playIdleAnimation();
            }
        }
    }

    wait(seconds) {
        return new Promise(resolve => {
            setTimeout(resolve, seconds * 1000 / this.animationSpeed);
        });
    }
    
    // Media command execution functions
    async executeMediaAdd(scene) {
        const { media_type, content, scale, offset_x, offset_y, font_type } = scene;
        
        console.log(`Adding media: ${media_type}, content: ${content}`);
        
        try {
            if (media_type === 'movie') {
                // Load video file from assets
                console.log(`Loading video file: ${content}`);
                const videoFile = await this.loadMediaFile(content);
                
                const options = {
                    scale: scale || 1.0,
                    offsetX: offset_x || 0,
                    offsetY: offset_y || 0,
                    autoplay: true, // Auto-play for scenario videos
                    loop: false
                };
                
                const videoId = await this.mediaDisplaySystem.addVideoDisplay(videoFile, options);
                if (videoId) {
                    console.log(`Added video display: ${videoId}`);
                    this.updateMediaDisplayList();
                    this.updateVideoControls();
                }
                
            } else if (media_type === 'image') {
                // Load image file from assets
                console.log(`Loading image file: ${content}`);
                const imageFile = await this.loadMediaFile(content);
                
                const options = {
                    scale: scale || 1.0,
                    offsetX: offset_x || 0,
                    offsetY: offset_y || 0
                };
                
                const imageId = await this.mediaDisplaySystem.addImageDisplay(imageFile, options);
                if (imageId) {
                    console.log(`Added image display: ${imageId}`);
                    this.updateMediaDisplayList();
                }
                
            } else if (media_type.startsWith('text_')) {
                // Text display
                const textIndex = parseInt(media_type.split('_')[1]);
                if (textIndex >= 0 && textIndex <= 2) {
                    const options = {
                        fontType: font_type || 'a',
                        offsetX: offset_x || 0,
                        offsetY: offset_y || 0,
                        textId: media_type // Use the CSV media_type as textId
                    };
                    
                    const textId = this.mediaDisplaySystem.addTextDisplay(content, options);
                    if (textId) {
                        console.log(`Added text display: ${textId}`);
                        this.updateMediaDisplayList();
                    }
                }
            }
        } catch (error) {
            console.error('Error adding media:', error);
            // Continue execution even if media loading fails
        }
    }
    
    async executeMediaDel(scene) {
        const { media_type } = scene;
        
        console.log(`Removing media: ${media_type}`);
        
        try {
            if (media_type === 'movie') {
                const success = this.mediaDisplaySystem.removeVideoDisplay();
                if (success) {
                    console.log('Removed video display');
                    this.updateMediaDisplayList();
                    this.updateVideoControls();
                }
            } else if (media_type === 'image') {
                const success = this.mediaDisplaySystem.removeImageDisplay();
                if (success) {
                    console.log('Removed image display');
                    this.updateMediaDisplayList();
                }
            } else if (media_type.startsWith('text_')) {
                // Find and remove specific text display
                const displays = this.mediaDisplaySystem.getAllDisplays();
                const textDisplays = displays.filter(d => d.type === 'text');
                
                // For now, remove the first text display (simple implementation)
                if (textDisplays.length > 0) {
                    const success = this.mediaDisplaySystem.removeDisplay(textDisplays[0].id);
                    if (success) {
                        console.log(`Removed text display: ${textDisplays[0].id}`);
                        this.updateMediaDisplayList();
                    }
                }
            }
        } catch (error) {
            console.error('Error removing media:', error);
        }
    }
    
    async executeMediaClear(scene) {
        console.log('Clearing all media displays');
        
        try {
            this.mediaDisplaySystem.clearAll();
            this.updateMediaDisplayList();
            this.updateVideoControls();
            console.log('Cleared all media displays');
        } catch (error) {
            console.error('Error clearing media:', error);
        }
    }

    stopScenario() {
        this.isPlaying = false;
        this.currentSceneIndex = 0;
        
        const playBtn = document.getElementById('play-scenario');
        const stopBtn = document.getElementById('stop-scenario');
        
        playBtn.disabled = false;
        stopBtn.disabled = true;
        
        this.updateStatus('Scenario stopped', 'ready');
    }

    async recordScenario() {
        if (!this.currentScenario || this.isPlaying || this.isRecording) {
            console.warn('Cannot record: scenario not loaded or already playing/recording');
            return;
        }

        this.isRecording = true;
        this.recordedChunks = [];
        this.audioTimings = [];
        this.sceneAudioBuffers.clear();

        // Setup canvas recording
        const canvas = document.getElementById('webgl-canvas');
        const stream = canvas.captureStream(30); // 30 FPS

                // this.scenarioRecorder = new MediaRecorder(stream, {
                //     mimeType: 'video/mp4;codecs=avc1.42E01E',
                //     videoBitsPerSecond: 5000000 // 5Mbps
                // });
        // Try MP4 format first, fallback to WebM if not supported
        let mimeType = 'video/mp4;codecs=avc1.42E01E';
        if (!MediaRecorder.isTypeSupported(mimeType)) {
            mimeType = 'video/webm;codecs=vp8,opus';
            console.warn('MP4 not supported, falling back to WebM');
        }

        this.mediaRecorder = new MediaRecorder(stream, {
            mimeType: mimeType,
            videoBitsPerSecond: 2500000  // 2.5 Mbps for good quality
        });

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

        // Disable record button, enable during recording UI
        const recordBtn = document.getElementById('record-scenario');
        recordBtn.disabled = true;
        recordBtn.textContent = 'Recording...';

        this.updateStatus('Recording scenario...', 'loading');

        // Start recording
        this.mediaRecorder.start();
        this.recordingStartTime = performance.now();

        // Start scenario playback
        await this.playScenarioForRecording();
    }

    async playScenarioForRecording() {
        this.isPlaying = true;
        this.currentSceneIndex = 0;

        console.log('Starting scenario recording playback...');

        for (let i = 0; i < this.currentScenario.scenes.length; i++) {
            if (!this.isRecording) break; // Stop if recording was cancelled

            const scene = this.currentScenario.scenes[i];
            this.currentSceneIndex = i;

            console.log(`Recording scene ${i + 1}:`, scene);

            // Execute scene with recording options
            await this.executeScene(scene, {
                isRecording: true,
                sceneNumber: i + 1,
                recordingStartTime: this.recordingStartTime
            });
        }

        // Recording complete
        this.stopRecording();
    }

    stopRecording() {
        if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
            this.mediaRecorder.stop();
        }

        this.isRecording = false;
        this.isPlaying = false;

        // Reset record button
        const recordBtn = document.getElementById('record-scenario');
        recordBtn.disabled = false;
        recordBtn.textContent = 'Record Scenario';

        this.updateStatus('Processing recording...', 'loading');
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
            audioTimings: this.audioTimings
        };

        // Create scenario.json (copy of current scenario)
        const scenarioData = JSON.stringify(this.currentScenario, null, 2);

        // Generate ZIP file
        await this.createRecordingZip(videoBlob, timingData, scenarioData);

        this.updateStatus('Recording completed and downloaded', 'ready');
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
        
        // Add README.txt with instructions
        const readmeContent = `VRM Talk 5 Recording Export
Generated: ${new Date().toISOString()}

Files included:
- scenario_video.${videoExtension}: Recorded video of the scenario
- scenario.json: Original scenario configuration
- timing.json: Audio timing information for synchronization
- audio/: Folder containing individual voice audio files

Recording Format: ${this.recordingMimeType}

To merge video and audio:
Use the auto_merge_video_audio.py script from vrm-talk4 project.

Audio files format: scene_N_character_X.wav
Where N is scene number and X is character (character_a or character_b)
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
            this.updateStatus('Error creating ZIP archive: ' + error.message, 'error');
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

    updateStatus(message, type) {
        const status = document.getElementById('status');
        status.innerHTML = `<div class="${type}">${message}</div>`;
    }

    animate() {
        requestAnimationFrame(() => this.animate());

        const deltaTime = this.clock.getDelta();

        // Update VRM models
        if (this.vrmA) {
            this.vrmA.update(deltaTime * this.animationSpeed);
        }
        if (this.vrmB) {
            this.vrmB.update(deltaTime * this.animationSpeed);
        }

        // Update facial animations
        if (this.facialAnimation) {
            if (this.vrmA) {
                this.facialAnimation.update(this.vrmA);
            }
            if (this.vrmB) {
                this.facialAnimation.update(this.vrmB);
            }
        }

        // Update VRMA players
        if (this.vrmaPlayerA) {
            this.vrmaPlayerA.update(deltaTime * this.animationSpeed);
        }
        if (this.vrmaPlayerB) {
            this.vrmaPlayerB.update(deltaTime * this.animationSpeed);
        }

        // Update camera smooth transition
        this.updateCameraTransition(deltaTime);

        // Update telop system
        if (this.telopSystem) {
            this.telopSystem.update();
        }

        this.renderer.render(this.scene, this.camera);
    }

    // Ease-in interpolation function (quadratic)
    easeInQuad(t) {
        return t * t;
    }

    updateCameraTransition(deltaTime) {
        if (!this.isTransitioning) return;

        // Update transition time
        this.cameraTransitionTime += deltaTime;
        
        // Calculate progress (0 to 1)
        const progress = Math.min(this.cameraTransitionTime / this.cameraTransitionDuration, 1.0);
        
        // Apply ease-in curve
        const easedProgress = this.easeInQuad(progress);
        
        // Interpolate camera position
        this.camera.position.lerpVectors(this.cameraStartPosition, this.cameraTargetPosition, easedProgress);
        
        // Interpolate lookAt target
        this.currentLookAtTarget.lerpVectors(this.cameraStartLookAt, this.cameraTargetLookAt, easedProgress);
        
        // Apply the interpolated lookAt
        this.camera.lookAt(this.currentLookAtTarget);
        
        // Check if transition is complete
        if (progress >= 1.0) {
            this.isTransitioning = false;
            console.log('Camera transition completed');
        }
    }

    setCameraTarget(position, lookAt) {
        // Record current positions as start positions
        this.cameraStartPosition.copy(this.camera.position);
        this.cameraStartLookAt.copy(this.currentLookAtTarget);
        
        // Set new target positions
        if (position) {
            this.cameraTargetPosition.copy(position);
        }
        if (lookAt) {
            this.cameraTargetLookAt.copy(lookAt);
        }
        
        // Start transition
        this.cameraTransitionTime = 0;
        this.isTransitioning = true;
        
        console.log(`Camera transition started - From: ${this.cameraStartPosition.toArray()} to ${this.cameraTargetPosition.toArray()}`);
        console.log(`LookAt transition - From: ${this.cameraStartLookAt.toArray()} to ${this.cameraTargetLookAt.toArray()}`);
    }

    onWindowResize() {
        // Keep camera aspect ratio fixed to video output (16:9)
        this.camera.aspect = this.videoWidth / this.videoHeight;
        this.camera.updateProjectionMatrix();
        
        // Keep renderer size fixed to video resolution
        this.renderer.setSize(this.videoWidth, this.videoHeight);
        
        // Update display size if needed (could be responsive)
        const canvas = this.renderer.domElement;
        canvas.style.width = this.displayWidth + 'px';
        canvas.style.height = this.displayHeight + 'px';
    }

    // Character expression control
    setCharacterExpression(speaker, expression, intensity = 1.0) {
        const vrm = speaker === 'character_a' ? this.vrmA : this.vrmB;
        if (vrm && this.facialAnimation) {
            this.facialAnimation.transitionToExpression(vrm, expression, 0.3);
        }
    }

    // Voice with lip-sync playback
    async playVoiceWithLipSync(text, speakerId = 0, speed = 1.0, speaker = 'character_a') {
        console.log(`Playing voice with lip-sync: "${text}" (speaker: ${speakerId}, character: ${speaker})`);
        
        const vrm = speaker === 'character_a' ? this.vrmA : this.vrmB;
        const lipSync = speaker === 'character_a' ? this.lipSyncA : this.lipSyncB;
        
        if (!vrm || !lipSync) {
            console.warn('VRM or LipSync system not available');
            return this.voiceSynthesizer.synthesizeAndPlay(text, speakerId, speed);
        }

        try {
            // Initialize audio context for lip-sync
            await lipSync.initializeAudioContext();
            
            // Get audio buffer
            const audioBuffer = await this.voiceSynthesizer.synthesizeVoice(text, speakerId, speed);
            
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
            return this.voiceSynthesizer.synthesizeAndPlay(text, speakerId, speed);
        }
    }

    async playAudioWithLipSync(audioBuffer, vrm, lipSync) {
        try {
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
                        // Stop lip-sync analysis
                        lipSync.stopAnalysis(vrm);
                        URL.revokeObjectURL(audioUrl);
                        resolve();
                    });
                    
                    audioElement.addEventListener('error', (error) => {
                        console.error('Audio playback error:', error);
                        lipSync.stopAnalysis(vrm);
                        URL.revokeObjectURL(audioUrl);
                        resolve();
                    });
                });
            } else {
                // Fallback to regular audio playback
                const source = audioContext.createBufferSource();
                source.buffer = decodedAudio;
                source.connect(audioContext.destination);
                source.start(0);
                
                return new Promise((resolve) => {
                    source.onended = resolve;
                });
            }
            
        } catch (error) {
            console.error('Error in playAudioWithLipSync:', error);
        }
    }
}

// Initialize the system when the page loads
console.log('Setting up DOMContentLoaded listener...');
document.addEventListener('DOMContentLoaded', () => {
    console.log('DOMContentLoaded event fired, creating VRMTalkSystem...');
    new VRMTalkSystem();
});