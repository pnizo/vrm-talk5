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
            const select = document.getElementById('animation-select');
            if (select) animationSelect = select;
        }
        
        if (!animationSelect) {
            console.warn('Animation select element not found');
            return;
        }

        // Clear existing options except the first one
        animationSelect.innerHTML = '<option value="">Select Animation</option>';

        // Add loaded animations to the dropdown
        for (const [name, animation] of this.loadedAnimations) {
            const option = document.createElement('option');
            option.value = name;
            option.textContent = name;
            animationSelect.appendChild(option);
        }

        // Enable/disable select based on available animations
        animationSelect.disabled = this.loadedAnimations.size === 0;
        
        console.log(`Animation list updated: ${this.loadedAnimations.size} animations, select disabled: ${animationSelect.disabled}`);
    }

    setLastLoadedCharacter(character) {
        const characterSelect = document.getElementById('character-select');
        if (characterSelect) {
            characterSelect.value = character;
        }
    }

    setLastLoadedAnimation() {
        const animationSelect = document.getElementById('animation-select');
        if (animationSelect && this.loadedAnimations.size > 0) {
            // Get the last added animation
            const lastAnimation = Array.from(this.loadedAnimations.keys()).pop();
            animationSelect.value = lastAnimation;
        }
    }

    updateAnimationButtons() {
        const playBtn = document.getElementById('play-animation');
        const stopBtn = document.getElementById('stop-animation');
        const animationSelect = document.getElementById('animation-select');
        
        // Update animation select state
        if (animationSelect) {
            animationSelect.disabled = this.loadedAnimations.size === 0;
        }
        
        if (playBtn && animationSelect) {
            playBtn.disabled = !animationSelect.value || this.loadedAnimations.size === 0;
        }
        if (stopBtn) {
            // Stop button should always be enabled if animations exist
            stopBtn.disabled = this.loadedAnimations.size === 0;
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

    // Play initial motion for a specific character
    playInitialMotionForCharacter(character, vrm, currentScenario) {
        if (!currentScenario || !currentScenario.characters || !this.VRMAnimationPlayer) {
            return;
        }

        const characterKey = character === 'A' ? 'character_a' : 'character_b';
        const characterData = currentScenario.characters[characterKey];
        
        if (characterData?.vrma_path) {
            try {
                // Get filename from vrma_path
                let animationFilename;
                if (characterData.vrma_path.includes('/') || characterData.vrma_path.includes('.')) {
                    // Traditional path format - extract filename without extension
                    animationFilename = characterData.vrma_path.split('/').pop().replace(/\.[^/.]+$/, "");
                } else {
                    // Direct filename prefix format
                    animationFilename = characterData.vrma_path;
                }
                
                const animationData = this.loadedAnimations.get(animationFilename);
                
                if (animationData) {
                    console.log(`Playing initial motion for character ${character}: ${animationFilename}`);
                    
                    // Create player if needed and return it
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

    // Play initial motions for both characters
    playInitialMotions(currentScenario, vrmA, vrmB, vrmaPlayerA, vrmaPlayerB) {
        const results = { vrmaPlayerA: vrmaPlayerA, vrmaPlayerB: vrmaPlayerB };

        console.log('playInitialMotions called with scenario:', {
            hasScenario: !!currentScenario,
            hasCharacterA: !!currentScenario?.characters?.character_a,
            hasCharacterB: !!currentScenario?.characters?.character_b,
            vrmA: !!vrmA,
            vrmB: !!vrmB,
            vrmaPlayerA: !!vrmaPlayerA,
            vrmaPlayerB: !!vrmaPlayerB,
            VRMAnimationPlayer: !!this.VRMAnimationPlayer
        });

        // Play initial motion for character A
        if (currentScenario.characters.character_a?.vrma_path && vrmA && this.VRMAnimationPlayer) {
            try {
                // Ensure player is initialized
                if (!results.vrmaPlayerA) {
                    results.vrmaPlayerA = new this.VRMAnimationPlayer(vrmA, this.createVRMAnimationClip, this.VRMLookAtQuaternionProxy);
                    console.log('VRM Animation Player A initialized in playInitialMotions');
                }
                
                const vrmaPath = currentScenario.characters.character_a.vrma_path;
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
                    this.playVRMAAnimation(results.vrmaPlayerA, animationData.data, false); // No looping
                } else {
                    console.log(`Initial animation not loaded for character A: ${animationFilename} - will use default pose`);
                }
            } catch (error) {
                console.error(`Error playing initial motion for character A:`, error);
            }
        } else {
            console.warn('Cannot play initial motion for character A - missing dependencies:', {
                vrmaPath: !!currentScenario.characters.character_a?.vrma_path,
                vrmA: !!vrmA,
                VRMAnimationPlayer: !!this.VRMAnimationPlayer
            });
        }

        // Play initial motion for character B
        if (currentScenario.characters.character_b?.vrma_path && vrmB && this.VRMAnimationPlayer) {
            try {
                // Ensure player is initialized
                if (!results.vrmaPlayerB) {
                    results.vrmaPlayerB = new this.VRMAnimationPlayer(vrmB, this.createVRMAnimationClip, this.VRMLookAtQuaternionProxy);
                    console.log('VRM Animation Player B initialized in playInitialMotions');
                }
                
                const vrmaPath = currentScenario.characters.character_b.vrma_path;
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
                    this.playVRMAAnimation(results.vrmaPlayerB, animationData.data, false); // No looping
                } else {
                    console.log(`Initial animation not loaded for character B: ${animationFilename} - will use default pose`);
                }
            } catch (error) {
                console.error(`Error playing initial motion for character B:`, error);
            }
        } else {
            console.warn('Cannot play initial motion for character B - missing dependencies:', {
                vrmaPath: !!currentScenario.characters.character_b?.vrma_path,
                vrmB: !!vrmB,
                VRMAnimationPlayer: !!this.VRMAnimationPlayer
            });
        }

        return results;
    }

    // Play scene animation
    async playSceneAnimation(scene, vrmaPlayerA, vrmaPlayerB) {
        const player = scene.speaker === 'character_a' ? vrmaPlayerA : vrmaPlayerB;
        
        if (player && scene.animation) {
            try {
                // Get filename from animation path
                let animationFilename;
                if (scene.animation.includes('/') || scene.animation.includes('.')) {
                    // Traditional path format - extract filename without extension
                    animationFilename = scene.animation.split('/').pop().replace(/\.[^/.]+$/, "");
                } else {
                    // Direct filename prefix format  
                    animationFilename = scene.animation;
                }
                
                const animationData = this.loadedAnimations.get(animationFilename);
                
                if (animationData) {
                    console.log(`Playing scene animation: ${animationFilename} for speaker: ${scene.speaker}`);
                    this.playVRMAAnimation(player, animationData.data, false); // No looping for scene animations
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
        
        // Add initial animations
        if (currentScenario.characters) {
            for (const charData of Object.values(currentScenario.characters)) {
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
        if (currentScenario.scenes) {
            for (const scene of currentScenario.scenes) {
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