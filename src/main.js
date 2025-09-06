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
import { CSVParser } from './csv-parser.js';
import { CameraController } from './camera-controller.js';
import { VRMLoader } from './vrm-loader.js';
import { AnimationManager } from './animation-manager.js';
import { UIManager } from './ui-manager.js';
import { RecordingManager } from './recording-manager.js';
import { FontLoader } from './font-loader.js';
import { AssetLoader } from './asset-loader.js';
import { VoiceManager } from './voice-manager.js';
import { SceneExecutor } from './scene-executor.js';
console.log('TelopSystem loaded:', !!TelopSystem);
console.log('MediaDisplaySystem loaded:', !!MediaDisplaySystem);
console.log('CSVParser loaded:', !!CSVParser);
console.log('CameraController loaded:', !!CameraController);
console.log('VRMLoader loaded:', !!VRMLoader);
console.log('AnimationManager loaded:', !!AnimationManager);
console.log('UIManager loaded:', !!UIManager);
console.log('RecordingManager loaded:', !!RecordingManager);
console.log('AssetLoader loaded:', !!AssetLoader);
console.log('VoiceManager loaded:', !!VoiceManager);
console.log('SceneExecutor loaded:', !!SceneExecutor);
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
        
        // isPlaying and currentSceneIndex are managed by SceneExecutor
        // this.isPlaying = false;
        // this.currentSceneIndex = 0;

        // Animation manager
        this.animationManager = new AnimationManager();
        
        // Recording manager
        this.recordingManager = new RecordingManager(this);
        this.fontLoader = new FontLoader();
        
        // Font loading state
        this.isFontLoading = false;
        
        // Asset loader
        this.assetLoader = new AssetLoader(this);
        
        // Voice manager
        this.voiceManager = new VoiceManager(this);
        
        // Scene executor
        this.sceneExecutor = new SceneExecutor(this);
        
        // Voice synthesis
        this.voiceSynthesizer = new VoicevoxSynthesizer();
        
        // Facial animation and lip-sync systems
        this.facialAnimation = new FacialAnimationSystem();
        this.lipSyncA = new LipSyncSystem(this.facialAnimation);
        this.lipSyncB = new LipSyncSystem(this.facialAnimation);
        
        // Telop system (will be initialized after renderer is ready)
        this.telopSystem = null;

        // Camera controller (will be initialized after camera is ready)
        this.cameraController = null;

        // VRM loader (will be initialized after scene setup)
        this.vrmLoader = null;

        // UI manager (will be initialized after init())
        this.uiManager = null;
        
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

        // Initialize camera controller
        this.cameraController = new CameraController(this.camera);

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
            await this.animationManager.loadVRMAnimationModules();
            console.log('VRM Animation modules loaded successfully');
        } catch (error) {
            console.error('Error loading VRM Animation modules:', error);
        }

        // Handle window resize
        console.log('Setting up window resize handler...');
        window.addEventListener('resize', () => this.onWindowResize());

        console.log('Setting up UI...');
        this.uiManager = new UIManager(this);
        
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
        
        // Make system globally accessible for FontLoader integration and HTML onclick handlers
        window.vrmTalkSystem = this;
        
        // Enable 3D media display controls
        this.uiManager.enableMediaDisplayControls();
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
            
            // Load Google Fonts from settings
            if (this.initialSettings.font_types) {
                this.isFontLoading = true;
                this.updatePlayButtonState(); // Play ボタンを無効化
                
                await this.fontLoader.loadFontsFromSettings(this.initialSettings.font_types);
                
                this.isFontLoading = false;
                this.updatePlayButtonState(); // Play ボタンを再有効化
            }
            
            // Clear all existing media displays when loading initial settings
            if (this.mediaDisplaySystem) {
                console.log('Clearing all media displays due to initial settings reload');
                this.mediaDisplaySystem.clearAll();
                this.uiManager.updateMediaDisplayList();
                this.uiManager.updateVideoControls();
                
                // Update media display system with initial settings
                this.mediaDisplaySystem.updateInitialSettings(this.initialSettings);
            }
            
            // Update font type dropdown
            this.uiManager.updateFontTypeDropdown();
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

        // Initialize VRM loader after all dependencies are ready
        if (this.loader && this.scene && this.facialAnimation) {
            this.vrmLoader = new VRMLoader(this.loader, this.scene, this.facialAnimation, this.animationManager.VRMLookAtQuaternionProxy);
            console.log('VRM Loader initialized');
        }
    }

    // UI wrapper methods (for HTML onclick handlers)
    removeMediaDisplay(id) {
        return this.uiManager.removeMediaDisplay(id);
    }

    // Recording wrapper methods
    async recordScenario() {
        return this.recordingManager.recordScenario();
    }

    // Recording state accessors
    get isRecording() {
        return this.recordingManager.isRecording;
    }

    // Asset loading wrapper methods
    async loadScenarioFile(event) {
        return this.assetLoader.loadScenarioFile(event);
    }

    async handleVRMUpload(event, character) {
        return this.assetLoader.handleVRMUpload(event, character);
    }

    async handleBackgroundUpload(event) {
        return this.assetLoader.handleBackgroundUpload(event);
    }

    async handleVRMAUpload(event) {
        return this.assetLoader.handleVRMAUpload(event);
    }

    // Voice and lip-sync wrapper methods
    async buildVoiceCache() {
        return this.voiceManager.buildVoiceCache();
    }

    async clearVoiceCache() {
        return this.voiceManager.clearVoiceCache();
    }

    setCharacterExpression(speaker, expression, intensity = 1.0) {
        return this.voiceManager.setCharacterExpression(speaker, expression, intensity);
    }

    async playVoiceWithLipSync(text, speakerId = 0, speed = 1.0, speaker = 'character_a') {
        return this.voiceManager.playVoiceWithLipSync(text, speakerId, speed, speaker);
    }

    async playAudioWithLipSync(audioBuffer, vrm, lipSync) {
        return this.voiceManager.playAudioWithLipSync(audioBuffer, vrm, lipSync);
    }

    // Scene execution wrapper methods
    playScenario() {
        return this.sceneExecutor.playScenario();
    }

    stopScenario() {
        return this.sceneExecutor.stopScenario();
    }

    async executeScene(scene, options = {}) {
        return this.sceneExecutor.executeScene(scene, options);
    }

    // Property accessors for backward compatibility
    get isPlaying() {
        return this.sceneExecutor.isPlaying;
    }

    set isPlaying(value) {
        this.sceneExecutor.isPlaying = value;
    }

    get currentSceneIndex() {
        return this.sceneExecutor.currentSceneIndex;
    }

    set currentSceneIndex(value) {
        this.sceneExecutor.currentSceneIndex = value;
    }

    resetScene() {
        console.log('Resetting scene...');
        
        // Stop any playing scenario
        if (this.sceneExecutor.isPlaying) {
            this.stopScenario();
        }
        
        // Clear 3D media displays
        if (this.mediaDisplaySystem) {
            this.mediaDisplaySystem.clearAll();
            this.uiManager.updateMediaDisplayList();
            this.uiManager.updateVideoControls();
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
        this.animationManager.clear();
        
        // Reset camera to default position using smooth transition system
        if (this.cameraController) {
            this.cameraController.resetToDefault();
        }
        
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
        
        // Animation manager will handle clearing animation dropdown and updating buttons
        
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
        
        // Update play button state after reset
        this.updatePlayButtonState();
    }

    // Play button state management
    updatePlayButtonState() {
        const playButton = document.getElementById('play-scenario');
        if (!playButton) return;

        const shouldDisable = this.isFontLoading || !this.currentScenario || this.isPlaying;
        
        if (shouldDisable) {
            playButton.disabled = true;
            if (this.isFontLoading) {
                playButton.textContent = 'Loading Fonts...';
                playButton.title = 'Please wait while fonts are being loaded';
            } else if (!this.currentScenario) {
                playButton.textContent = 'Play Scenario';
                playButton.title = 'Please load a scenario first';
            } else if (this.isPlaying) {
                playButton.textContent = 'Playing...';
                playButton.title = 'Scenario is currently playing';
            }
        } else {
            playButton.disabled = false;
            playButton.textContent = 'Play Scenario';
            playButton.title = 'Play the loaded scenario';
        }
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
    
    
    applyScenarioSettings() {
        if (!this.currentScenario) {
            console.warn('No scenario loaded');
            return;
        }

        // Apply scenario settings
        if (this.currentScenario.settings) {
            const settings = this.currentScenario.settings;
            
            // Camera settings
            if (settings.camera && this.cameraController) {
                this.cameraController.applySettings(settings.camera);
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
                
                // Handle scale setting
                if (chars.character_a.scale !== undefined) {
                    const scaleValue = parseFloat(chars.character_a.scale);
                    if (!isNaN(scaleValue) && scaleValue > 0) {
                        this.vrmA.scene.scale.setScalar(scaleValue);
                        console.log(`Applied scale ${scaleValue} to character A`);
                    }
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
                
                // Handle scale setting
                if (chars.character_b.scale !== undefined) {
                    const scaleValue = parseFloat(chars.character_b.scale);
                    if (!isNaN(scaleValue) && scaleValue > 0) {
                        this.vrmB.scene.scale.setScalar(scaleValue);
                        console.log(`Applied scale ${scaleValue} to character B`);
                    }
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
        const results = this.animationManager.playInitialMotions(
            this.currentScenario, 
            this.vrmA, 
            this.vrmB, 
            this.vrmaPlayerA, 
            this.vrmaPlayerB
        );
        
        // Update players with any newly created ones
        this.vrmaPlayerA = results.vrmaPlayerA;
        this.vrmaPlayerB = results.vrmaPlayerB;
    }

    // Play initial motion for a specific character when VRM is loaded
    playInitialMotionForCharacter(character, vrm) {
        const player = this.animationManager.playInitialMotionForCharacter(character, vrm, this.currentScenario);
        if (player) {
            // Update the player reference
            if (character === 'A') {
                this.vrmaPlayerA = player;
            } else {
                this.vrmaPlayerB = player;
            }
        }
    }



    updateStatus(message, type) {
        const status = document.getElementById('status');
        status.innerHTML = `<div class="${type}">${message}</div>`;
    }

    animate() {
        requestAnimationFrame(() => this.animate());

        const deltaTime = this.clock.getDelta();

        // Update all animations via animation manager
        this.animationManager.updateAnimations(
            deltaTime,
            this.vrmA,
            this.vrmB, 
            this.vrmaPlayerA,
            this.vrmaPlayerB,
            this.facialAnimation
        );

        // Update camera smooth transition
        if (this.cameraController) {
            this.cameraController.updateCameraTransition(deltaTime);
        }

        // Update telop system
        if (this.telopSystem) {
            this.telopSystem.update();
        }

        this.renderer.render(this.scene, this.camera);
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
}

// Initialize the system when the page loads
console.log('Setting up DOMContentLoaded listener...');
document.addEventListener('DOMContentLoaded', () => {
    console.log('DOMContentLoaded event fired, creating VRMTalkSystem...');
    new VRMTalkSystem();
});