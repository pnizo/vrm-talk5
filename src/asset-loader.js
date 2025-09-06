import * as THREE from 'three';
import { CSVParser } from './csv-parser.js';

// Asset Loading System for VRM Talk
export class AssetLoader {
    constructor(vrmTalkSystem) {
        this.vrmTalkSystem = vrmTalkSystem;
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
            
            // Collect all unique animation paths using animation manager
            const animationPaths = this.vrmTalkSystem.animationManager.collectAnimationPaths(this.vrmTalkSystem.currentScenario);
            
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
                    await this.vrmTalkSystem.handleBackgroundUpload(mockEvent);
                    break;
                case 'vrm':
                    await this.vrmTalkSystem.handleVRMUpload(mockEvent, character);
                    break;
                case 'animation':
                    await this.vrmTalkSystem.handleVRMAUpload(mockEvent);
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
                
                // Convert data URL to blob
                const response = await fetch(mediaPath);
                const blob = await response.blob();
                
                return blob;
            }
            
            // Use the same logic as loadAssetFile for VRM/VRMA files
            const fullPath = mediaPath.startsWith('./') ? mediaPath : `./assets/${mediaPath}`;
            const response = await fetch(fullPath);
            if (!response.ok) {
                throw new Error(`Failed to load ${fullPath}: ${response.statusText}`);
            }
            
            const blob = await response.blob();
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

            // Store the VRM
            if (character === 'A') {
                this.vrmTalkSystem.vrmA = vrm;
            } else if (character === 'B') {
                this.vrmTalkSystem.vrmB = vrm;
            }

            // Get character data from current scenario for positioning
            let scenarioCharacterData = null;
            if (this.vrmTalkSystem.currentScenario?.characters) {
                const characterKey = character === 'A' ? 'character_a' : 'character_b';
                scenarioCharacterData = this.vrmTalkSystem.currentScenario.characters[characterKey];
            }

            // Setup VRM using VRMLoader
            this.vrmTalkSystem.vrmLoader.setupVRMCharacter(vrm, character, scenarioCharacterData);

            // Set up animation player
            if (character === 'A') {
                this.vrmTalkSystem.vrmaPlayerA = this.vrmTalkSystem.animationManager.createVRMAnimationPlayer(vrm);
                this.vrmTalkSystem.animationManager.setLastLoadedCharacter('A');
            } else if (character === 'B') {
                this.vrmTalkSystem.vrmaPlayerB = this.vrmTalkSystem.animationManager.createVRMAnimationPlayer(vrm);
                this.vrmTalkSystem.animationManager.setLastLoadedCharacter('B');
            }

            this.vrmTalkSystem.animationManager.updateAnimationButtons();
            this.vrmTalkSystem.animationManager.updateAnimationList();
            
            // Update telop system with VRM objects
            if (this.vrmTalkSystem.telopSystem && this.vrmTalkSystem.vrmA && this.vrmTalkSystem.vrmB) {
                this.vrmTalkSystem.telopSystem.setVRMObjects(this.vrmTalkSystem.vrmA, this.vrmTalkSystem.vrmB);
                console.log('Telop system updated with VRM objects');
            }
            
            this.vrmTalkSystem.updateStatus('VRM loaded successfully', 'ready');
            console.log(`VRM character ${character} loaded successfully`);
            
            // Update UI controls now that VRM is loaded
            if (this.vrmTalkSystem.uiManager) {
                this.vrmTalkSystem.uiManager.updateFacialAnimationButtons();
            }

        } catch (error) {
            console.error(`Error loading VRM for character ${character}:`, error);
            this.vrmTalkSystem.updateStatus(`Error loading VRM: ${error.message}`, 'error');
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

            // Load texture with proper callback handling
            const texture = new THREE.TextureLoader().load(
                url,
                // onLoad callback
                (texture) => {
                    console.log('Background texture loaded successfully');
                    
                    texture.colorSpace = THREE.SRGBColorSpace;
                    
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
                        // Image is wider relative to max dimensions
                        planeWidth = maxWidth;
                        planeHeight = maxWidth / aspectRatio;
                    } else {
                        // Image is taller relative to max dimensions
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
                    
                    this.vrmTalkSystem.backgroundPlane = new THREE.Mesh(geometry, material);
                    this.vrmTalkSystem.backgroundPlane.position.z = -9;
                    this.vrmTalkSystem.scene.add(this.vrmTalkSystem.backgroundPlane);
                    
                    this.vrmTalkSystem.updateStatus('Background loaded with correct aspect ratio', 'ready');
                    console.log('Background image loaded:', file.name);
                    
                    // Clean up blob URL after successful loading
                    URL.revokeObjectURL(url);
                },
                // onProgress callback
                undefined,
                // onError callback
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