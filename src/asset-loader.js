import * as THREE from 'three';
import { CSVParser } from './csv-parser.js';

// Asset Loading System for VRM Talk
export class AssetLoader {
    constructor(vrmTalkSystem) {
        this.vrmTalkSystem = vrmTalkSystem;
    }

    // Helper methods for path processing
    addFileExtension(path, extension) {
        if (!path.includes('/') && !path.includes('.')) {
            const fullPath = `${path}${extension}`;
            console.log(`Converted path from ${path} to ${fullPath}`);
            return fullPath;
        }
        return path;
    }

    createFullPath(assetPath) {
        return assetPath.startsWith('./') ? assetPath : `./assets/${assetPath}`;
    }

    calculatePlaneSize(aspectRatio, maxWidth = 20, maxHeight = 12) {
        if (aspectRatio > maxWidth / maxHeight) {
            return { width: maxWidth, height: maxWidth / aspectRatio };
        } else {
            return { width: maxHeight * aspectRatio, height: maxHeight };
        }
    }

    async loadScenarioFile(event) {
        const file = event.target.files[0];
        if (!file) return;

        try {
            // Reset everything before loading new scenario
            this.vrmTalkSystem.resetScene();
            
            const text = await file.text();
            
            // Reload initial settings before parsing/merging
            await this.vrmTalkSystem.loadInitialSettings();
            
            let sceneData;
            
            // Determine file type and parse accordingly
            if (file.name.toLowerCase().endsWith('.csv')) {
                // Parse CSV format
                sceneData = CSVParser.parse(text);
            } else {
                // Legacy JSON format (should not be used but kept for safety)
                sceneData = JSON.parse(text);
            }
            
            // Merge initial settings with scene data
            this.vrmTalkSystem.currentScenario = this.vrmTalkSystem.mergeScenarioData(sceneData);
            
            // Update play button state after scenario is loaded
            this.vrmTalkSystem.updatePlayButtonState();
            
            this.vrmTalkSystem.updateStatus('Scenario loaded, loading assets...', 'loading');
            console.log('Scenario merged and loaded:', this.vrmTalkSystem.currentScenario);
            
            // Auto-load assets from scenario
            await this.loadScenarioAssets();
            
            // Initialize telop system with merged scenario data
            if (this.vrmTalkSystem.telopSystem && this.vrmTalkSystem.currentScenario) {
                this.vrmTalkSystem.telopSystem.initializeFromScenario(this.vrmTalkSystem.currentScenario);
            }
            
        } catch (error) {
            this.vrmTalkSystem.updateStatus('Error loading scenario: ' + error.message, 'error');
            console.error('Error loading scenario file:', error);
        }
    }

    async loadScenarioAssets() {
        if (!this.vrmTalkSystem.currentScenario) {
            console.warn('No scenario loaded');
            return;
        }
        
        try {
            // Load background image if specified
            if (this.vrmTalkSystem.currentScenario.settings?.background?.path) {
                console.log('Loading background from scenario:', this.vrmTalkSystem.currentScenario.settings.background.path);
                await this.loadAssetFile(this.vrmTalkSystem.currentScenario.settings.background.path, 'background');
            }
            
            // Load VRM files for characters
            if (this.vrmTalkSystem.currentScenario.characters) {
                for (const [charId, charData] of Object.entries(this.vrmTalkSystem.currentScenario.characters)) {
                    if (charData.vrm_path) {
                        const vrmPath = this.addFileExtension(charData.vrm_path, '.vrm');
                        const character = charId === 'character_a' ? 'A' : 'B';
                        console.log(`Loading VRM for ${charId}:`, vrmPath);
                        await this.loadAssetFile(vrmPath, 'vrm', character);
                    }
                }
            }
            
            // Collect all unique animation paths using animation manager
            const animationPaths = this.vrmTalkSystem.animationManager.collectAnimationPaths(this.vrmTalkSystem.currentScenario);
            
            // Load all animations
            for (const animPath of animationPaths) {
                const fullAnimPath = this.addFileExtension(animPath, '.vrma');
                console.log('Loading animation:', fullAnimPath);
                await this.loadAssetFile(fullAnimPath, 'animation');
            }
            
            // Apply scenario settings (camera and character positioning)
            this.vrmTalkSystem.applyScenarioSettings();
            
            this.vrmTalkSystem.playInitialMotions(); 
            
            this.vrmTalkSystem.updateStatus('All scenario assets loaded and scene configured', 'ready');
            console.log('All scenario assets loaded and scene configured');
            
        } catch (error) {
            this.vrmTalkSystem.updateStatus('Error loading scenario assets: ' + error.message, 'error');
            console.error('Error loading scenario assets:', error);
        }
    }

    async loadAssetFile(assetPath, assetType, character = null) {
        try {
            const fullPath = this.createFullPath(assetPath);
            const blob = await this.fetchAsBlob(fullPath);
            const mockEvent = this.createMockFileEvent(assetPath, blob);
            
            const handlers = {
                'background': () => this.vrmTalkSystem.handleBackgroundUpload(mockEvent),
                'vrm': () => this.vrmTalkSystem.handleVRMUpload(mockEvent, character),
                'animation': () => this.vrmTalkSystem.handleVRMAUpload(mockEvent)
            };
            
            const handler = handlers[assetType];
            if (handler) {
                await handler();
            } else {
                console.warn(`Unknown asset type: ${assetType}`);
            }
            
        } catch (error) {
            const fullPath = this.createFullPath(assetPath);
            console.error(`Error loading asset ${assetPath} (full path: ${fullPath}):`, error);
            throw error;
        }
    }

    async fetchAsBlob(fullPath) {
        const response = await fetch(fullPath);
        if (!response.ok) {
            throw new Error(`Failed to load ${fullPath}: ${response.statusText}`);
        }
        return response.blob();
    }

    createMockFileEvent(assetPath, blob) {
        const fileName = assetPath.split('/').pop();
        const file = new File([blob], fileName, { type: blob.type });
        return { target: { files: [file] } };
    }

    async loadMediaFile(mediaPath) {
        try {
            console.log(`Loading media file: ${mediaPath}`);
            
            // Handle data URLs (base64 encoded data)
            if (mediaPath.startsWith('data:')) {
                console.log('Loading data URL as media file');
                return this.fetchAsBlob(mediaPath);
            }
            
            // Use the same logic as loadAssetFile
            const fullPath = this.createFullPath(mediaPath);
            const blob = await this.fetchAsBlob(fullPath);
            console.log(`Successfully loaded media file: ${fullPath}`, blob);
            return blob;
            
        } catch (error) {
            console.error(`Error loading media file ${mediaPath}:`, error);
            throw error;
        }
    }

    async handleVRMUpload(event, character) {
        const file = event.target.files[0];
        if (!file) return;

        try {
            this.vrmTalkSystem.updateStatus('Loading VRM...', 'loading');
            console.log(`Loading VRM file for character ${character}:`, file.name);

            const gltf = await this.vrmTalkSystem.vrmLoader.loadVRM(URL.createObjectURL(file));
            const vrm = gltf.userData.vrm;

            // Store and setup VRM
            this.setupVRMCharacter(vrm, character);
            
            // Update systems after VRM loading
            this.updateSystemsAfterVRMLoad();
            
            this.vrmTalkSystem.updateStatus('VRM loaded successfully', 'ready');
            console.log(`VRM character ${character} loaded successfully`);

        } catch (error) {
            console.error(`Error loading VRM for character ${character}:`, error);
            this.vrmTalkSystem.updateStatus(`Error loading VRM: ${error.message}`, 'error');
        }
    }

    setupVRMCharacter(vrm, character) {
        // Store the VRM
        if (character === 'A') {
            this.vrmTalkSystem.vrmA = vrm;
        } else if (character === 'B') {
            this.vrmTalkSystem.vrmB = vrm;
        }

        // Get character data from scenario for positioning
        const scenarioCharacterData = this.getScenarioCharacterData(character);

        // Setup VRM using VRMLoader
        this.vrmTalkSystem.vrmLoader.setupVRMCharacter(vrm, character, scenarioCharacterData);

        // Set up animation player
        const animationPlayer = this.vrmTalkSystem.animationManager.createVRMAnimationPlayer(vrm);
        if (character === 'A') {
            this.vrmTalkSystem.vrmaPlayerA = animationPlayer;
        } else if (character === 'B') {
            this.vrmTalkSystem.vrmaPlayerB = animationPlayer;
        }
        
        this.vrmTalkSystem.animationManager.setLastLoadedCharacter(character);
    }

    getScenarioCharacterData(character) {
        if (!this.vrmTalkSystem.currentScenario?.characters) return null;
        
        const characterKey = character === 'A' ? 'character_a' : 'character_b';
        return this.vrmTalkSystem.currentScenario.characters[characterKey];
    }

    updateSystemsAfterVRMLoad() {
        const animationManager = this.vrmTalkSystem.animationManager;
        animationManager.updateAnimationButtons();
        animationManager.updateAnimationList();
        
        // Update telop system if both VRMs are loaded
        const { telopSystem, vrmA, vrmB } = this.vrmTalkSystem;
        if (telopSystem && vrmA && vrmB) {
            telopSystem.setVRMObjects(vrmA, vrmB);
            console.log('Telop system updated with VRM objects');
        }
        
        // Update UI controls
        if (this.vrmTalkSystem.uiManager) {
            this.vrmTalkSystem.uiManager.updateFacialAnimationButtons();
        }
    }

    async handleBackgroundUpload(event) {
        const file = event.target.files[0];
        if (!file) return;

        try {
            this.vrmTalkSystem.updateStatus('Loading background...', 'loading');

            const url = URL.createObjectURL(file);
            
            // Remove existing background
            if (this.vrmTalkSystem.backgroundPlane) {
                this.vrmTalkSystem.scene.remove(this.vrmTalkSystem.backgroundPlane);
            }

            const texture = new THREE.TextureLoader().load(
                url,
                (texture) => {
                    console.log('Background texture loaded successfully');
                    texture.colorSpace = THREE.SRGBColorSpace;
                    
                    const { width: imageWidth, height: imageHeight } = texture.image;
                    const aspectRatio = imageWidth / imageHeight;
                    console.log(`Image dimensions: ${imageWidth}x${imageHeight}, aspect ratio: ${aspectRatio}`);
                    
                    const { width: planeWidth, height: planeHeight } = this.calculatePlaneSize(aspectRatio);
                    console.log(`Plane size: ${planeWidth}x${planeHeight}`);
                    
                    const geometry = new THREE.PlaneGeometry(planeWidth, planeHeight);
                    const material = new THREE.MeshBasicMaterial({ map: texture, transparent: false });
                    
                    this.vrmTalkSystem.backgroundPlane = new THREE.Mesh(geometry, material);
                    this.vrmTalkSystem.backgroundPlane.position.z = -9;
                    this.vrmTalkSystem.scene.add(this.vrmTalkSystem.backgroundPlane);
                    
                    this.vrmTalkSystem.updateStatus('Background loaded with correct aspect ratio', 'ready');
                    console.log('Background image loaded:', file.name);
                    URL.revokeObjectURL(url);
                },
                undefined,
                (error) => {
                    console.error('Error loading background texture:', error);
                    this.vrmTalkSystem.updateStatus('Error loading background texture', 'error');
                    URL.revokeObjectURL(url);
                }
            );

        } catch (error) {
            console.error('Error loading background:', error);
            this.vrmTalkSystem.updateStatus(`Error loading background: ${error.message}`, 'error');
        }
    }

    async handleVRMAUpload(event) {
        console.log('VRMA upload handler called');
        const result = await this.vrmTalkSystem.animationManager.handleVRMAUpload(event, (message, type) => {
            this.vrmTalkSystem.updateStatus(message, type);
        });
        
        // Ensure UI is updated after loading
        if (result && result.loadedCount > 0) {
            this.vrmTalkSystem.animationManager.updateAnimationList();
            this.vrmTalkSystem.animationManager.updateAnimationButtons();
        }
        
        return result;
    }
}