import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// Animation Management System
export class AnimationManager {
    constructor() {
        this.loadedAnimations = new Map(); // Store loaded VRMA animations
        this.animationSpeed = 1.0;
        
        // Will be loaded dynamically
        this.VRMAnimationLoaderPlugin = null;
        this.createVRMAnimationClip = null;
        this.VRMAnimationPlayer = null;
        this.VRMLookAtQuaternionProxy = null;
        this.vrmaLoader = null;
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
    }

    async handleVRMAUpload(event, updateStatusCallback) {
        const files = event.target.files;
        if (!files || files.length === 0) return;

        updateStatusCallback('Loading VRMA animations...', 'loading');

        try {
            console.log(`Processing ${files.length} VRMA files...`);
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
            
            // Update UI elements after loading animations
            this.updateAnimationList();
            this.updateAnimationButtons();
            
            updateStatusCallback(`Loaded ${loadedCount}/${files.length} animations`, loadedCount > 0 ? 'ready' : 'error');
            
            return { loadedCount, totalFiles: files.length };

        } catch (error) {
            console.error('Error in handleVRMAUpload:', error);
            updateStatusCallback('Error loading VRMA animations: ' + error.message, 'error');
            throw error;
        }
    }

    async loadVRMA(url) {
        return new Promise((resolve, reject) => {
            this.vrmaLoader.load(
                url,
                resolve,
                (progress) => {
                    // Progress callback - optional
                },
                reject
            );
        });
    }

    updateAnimationList(animationSelect) {
        if (!animationSelect) {
            animationSelect = document.getElementById('animation-select');
        }
        
        if (!animationSelect) {
            console.warn('Animation select element not found');
            return;
        }

        animationSelect.innerHTML = '<option value="">Select Animation</option>';

        for (const [name] of this.loadedAnimations) {
            const option = document.createElement('option');
            option.value = name;
            option.textContent = name;
            animationSelect.appendChild(option);
        }

        animationSelect.disabled = this.loadedAnimations.size === 0;
        console.log(`Animation list updated: ${this.loadedAnimations.size} animations`);
    }

    setLastLoadedCharacter(character) {
        const characterSelect = document.getElementById('character-select');
        if (characterSelect) {
            characterSelect.value = character;
        }
    }

    updateAnimationButtons() {
        const elements = {
            playBtn: document.getElementById('play-animation'),
            stopBtn: document.getElementById('stop-animation'),
            animationSelect: document.getElementById('animation-select')
        };
        
        const hasAnimations = this.loadedAnimations.size > 0;
        
        if (elements.animationSelect) {
            elements.animationSelect.disabled = !hasAnimations;
        }
        
        if (elements.playBtn && elements.animationSelect) {
            elements.playBtn.disabled = !elements.animationSelect.value || !hasAnimations;
        }
        
        if (elements.stopBtn) {
            elements.stopBtn.disabled = !hasAnimations;
        }
        
        console.log(`Animation buttons updated: ${this.loadedAnimations.size} animations loaded`);
    }

    getSelectedAnimation() {
        const animationSelect = document.getElementById('animation-select');
        const characterSelect = document.getElementById('character-select');
        
        if (!animationSelect) {
            console.error('Animation select not found');
            return { animationName: null, player: null };
        }

        const animationName = animationSelect.value;
        const character = characterSelect ? characterSelect.value : 'A';
        
        return { animationName, character };
    }

    playSelectedAnimation(vrmaPlayerA, vrmaPlayerB) {
        const { animationName, character } = this.getSelectedAnimation();

        if (!animationName) {
            console.log('No animation selected');
            return false;
        }

        const player = character === 'B' ? vrmaPlayerB : vrmaPlayerA;
        if (!player) {
            console.error(`Player for character ${character} not found`);
            return false;
        }

        const animation = this.loadedAnimations.get(animationName);
        if (!animation) {
            console.error(`Animation ${animationName} not found`);
            return false;
        }

        console.log(`Playing animation: ${animationName} for character ${character}`);
        this.playVRMAAnimation(player, animation.data, true);
        return true;
    }

    stopSelectedAnimation(vrmaPlayerA, vrmaPlayerB) {
        const { character } = this.getSelectedAnimation();
        const player = character === 'B' ? vrmaPlayerB : vrmaPlayerA;
        
        if (player) {
            player.stopAnimation();
            console.log(`Stopped animation for character ${character}`);
            return true;
        }
        return false;
    }

    playVRMAAnimation(player, vrma, loop = false) {
        if (!player || !vrma) return;

        // Use the official createVRMAnimationClip function with smooth blending
        player.playVRMAnimation(vrma, loop);
    }

    // Create VRM Animation Player for a VRM model
    createVRMAnimationPlayer(vrm) {
        if (!vrm) {
            console.error('Cannot create VRM Animation Player: VRM model is null');
            return null;
        }
        
        if (!this.VRMAnimationPlayer) {
            console.error('Cannot create VRM Animation Player: VRMAnimationPlayer class not loaded');
            return null;
        }
        
        if (!this.createVRMAnimationClip) {
            console.error('Cannot create VRM Animation Player: createVRMAnimationClip function not loaded');
            return null;
        }
        
        try {
            const player = new this.VRMAnimationPlayer(vrm, this.createVRMAnimationClip, this.VRMLookAtQuaternionProxy);
            console.log('VRM Animation Player created successfully');
            return player;
        } catch (error) {
            console.error('Error creating VRM Animation Player:', error);
            return null;
        }
    }

    // Extract animation filename from path (helper method)
    extractAnimationFilename(animationPath) {
        if (animationPath.includes('/') || animationPath.includes('.')) {
            // Traditional path format - extract filename without extension
            return animationPath.split('/').pop().replace(/\.[^/.]+$/, "");
        } else {
            // Direct filename prefix format
            return animationPath;
        }
    }

    // Play initial motion for a specific character
    playInitialMotionForCharacter(character, vrm, currentScenario) {
        if (!currentScenario || !currentScenario.characters || !this.VRMAnimationPlayer) {
            return null;
        }

        const characterKey = character === 'A' ? 'character_a' : 'character_b';
        const characterData = currentScenario.characters[characterKey];
        
        if (characterData?.vrma_path) {
            try {
                const animationFilename = this.extractAnimationFilename(characterData.vrma_path);
                const animationData = this.loadedAnimations.get(animationFilename);
                
                if (animationData) {
                    console.log(`Playing initial motion for character ${character}: ${animationFilename}`);
                    const player = new this.VRMAnimationPlayer(vrm, this.createVRMAnimationClip, this.VRMLookAtQuaternionProxy);
                    this.playVRMAAnimation(player, animationData.data, false);
                    return player;
                } else {
                    console.log(`Initial animation not loaded for character ${character}: ${animationFilename} - will use default pose`);
                }
            } catch (error) {
                console.error(`Error playing initial motion for character ${character}:`, error);
            }
        }
        return null;
    }

    // Helper method to initialize character animation
    initializeCharacterAnimation(character, vrm, currentScenario, existingPlayer) {
        const characterKey = character === 'A' ? 'character_a' : 'character_b';
        const characterData = currentScenario.characters[characterKey];
        
        if (!characterData?.vrma_path || !vrm || !this.VRMAnimationPlayer) {
            if (!characterData?.vrma_path) console.warn(`No vrma_path for character ${character}`);
            if (!vrm) console.warn(`No VRM for character ${character}`);
            if (!this.VRMAnimationPlayer) console.warn('VRMAnimationPlayer not available');
            return existingPlayer;
        }

        try {
            // Ensure player is initialized
            let player = existingPlayer;
            if (!player) {
                player = new this.VRMAnimationPlayer(vrm, this.createVRMAnimationClip, this.VRMLookAtQuaternionProxy);
                console.log(`VRM Animation Player ${character} initialized`);
            }
            
            const animationFilename = this.extractAnimationFilename(characterData.vrma_path);
            const animationData = this.loadedAnimations.get(animationFilename);
            
            if (animationData) {
                console.log(`Playing initial motion for character ${character}: ${animationFilename}`);
                this.playVRMAAnimation(player, animationData.data, false);
            } else {
                console.log(`Initial animation not loaded for character ${character}: ${animationFilename} - will use default pose`);
            }
            
            return player;
        } catch (error) {
            console.error(`Error initializing animation for character ${character}:`, error);
            return existingPlayer;
        }
    }

    // Play initial motions for both characters
    playInitialMotions(currentScenario, vrmA, vrmB, vrmaPlayerA, vrmaPlayerB) {
        console.log('playInitialMotions called', {
            hasScenario: !!currentScenario,
            hasCharacterA: !!currentScenario?.characters?.character_a,
            hasCharacterB: !!currentScenario?.characters?.character_b,
            vrmA: !!vrmA, vrmB: !!vrmB,
            vrmaPlayerA: !!vrmaPlayerA, vrmaPlayerB: !!vrmaPlayerB
        });

        return {
            vrmaPlayerA: this.initializeCharacterAnimation('A', vrmA, currentScenario, vrmaPlayerA),
            vrmaPlayerB: this.initializeCharacterAnimation('B', vrmB, currentScenario, vrmaPlayerB)
        };
    }

    // Play scene animation
    async playSceneAnimation(scene, vrmaPlayerA, vrmaPlayerB) {
        const player = scene.speaker === 'character_a' ? vrmaPlayerA : vrmaPlayerB;
        
        if (player && scene.animation) {
            try {
                const animationFilename = this.extractAnimationFilename(scene.animation);
                const animationData = this.loadedAnimations.get(animationFilename);
                
                if (animationData) {
                    console.log(`Playing scene animation: ${animationFilename} for speaker: ${scene.speaker}`);
                    this.playVRMAAnimation(player, animationData.data, false);
                } else {
                    console.warn(`Scene animation not found: ${animationFilename}`);
                }
            } catch (error) {
                console.error(`Error playing scene animation:`, error);
            }
        }
    }

    // Get animation paths from scenario
    collectAnimationPaths(currentScenario) {
        const animationPaths = new Set();
        
        const addAnimationPath = (path) => {
            if (path) {
                // Add .vrma extension if not present
                const fullPath = path.includes('.') ? path : `${path}.vrma`;
                animationPaths.add(fullPath);
            }
        };
        
        // Add character initial animations
        if (currentScenario.characters) {
            for (const charData of Object.values(currentScenario.characters)) {
                addAnimationPath(charData.initial_animation);
                addAnimationPath(charData.vrma_path);
            }
        }
        
        // Add scene animations
        if (currentScenario.scenes) {
            for (const scene of currentScenario.scenes) {
                addAnimationPath(scene.animation);
            }
        }
        
        return Array.from(animationPaths);
    }

    // Clear all loaded animations
    clear() {
        this.loadedAnimations.clear();
        
        // Clear UI elements
        const animationSelect = document.getElementById('animation-select');
        if (animationSelect) {
            animationSelect.innerHTML = '<option value="">Select Animation</option>';
        }
        
        this.updateAnimationButtons();
    }

    // Update all animations with delta time
    updateAnimations(deltaTime, vrmA, vrmB, vrmaPlayerA, vrmaPlayerB, facialAnimation) {
        // Update VRM models
        if (vrmA) {
            vrmA.update(deltaTime * this.animationSpeed);
        }
        if (vrmB) {
            vrmB.update(deltaTime * this.animationSpeed);
        }

        // Update facial animations
        if (facialAnimation) {
            if (vrmA) {
                facialAnimation.update(vrmA);
            }
            if (vrmB) {
                facialAnimation.update(vrmB);
            }
        }

        // Update VRMA players
        if (vrmaPlayerA) {
            vrmaPlayerA.update(deltaTime * this.animationSpeed);
        }
        if (vrmaPlayerB) {
            vrmaPlayerB.update(deltaTime * this.animationSpeed);
        }
    }

    // Check if VRM Animation modules are available
    isReady() {
        return !!(this.VRMAnimationLoaderPlugin && this.VRMAnimationPlayer && this.vrmaLoader);
    }
}