import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export class VRMALoader {
    constructor() {
        this.loader = new GLTFLoader();
    }

    async load(url) {
        return new Promise((resolve, reject) => {
            console.log('VRMALoader: Starting to load:', url);
            
            this.loader.load(
                url,
                (gltf) => {
                    console.log('VRMALoader: GLTF loaded successfully:', gltf);
                    try {
                        const vrma = this.parseVRMA(gltf);
                        console.log('VRMALoader: VRMA parsed successfully:', vrma);
                        resolve(vrma);
                    } catch (parseError) {
                        console.error('VRMALoader: Error parsing VRMA:', parseError);
                        reject(parseError);
                    }
                },
                (progress) => {
                    if (progress.total > 0) {
                        console.log('VRMA loading progress:', Math.round((progress.loaded / progress.total) * 100) + '%');
                    }
                },
                (error) => {
                    console.error('VRMALoader: Error loading GLTF:', error);
                    reject(error);
                }
            );
        });
    }

    parseVRMA(gltf) {
        console.log('VRMALoader: Parsing GLTF data:', {
            animations: gltf.animations,
            scene: gltf.scene,
            animationCount: gltf.animations ? gltf.animations.length : 0
        });

        const animations = gltf.animations || [];
        const scene = gltf.scene;
        
        if (animations.length === 0) {
            console.warn('VRMALoader: No animations found in GLTF file');
        }
        
        const vrma = {
            animations: animations,
            scene: scene,
            duration: animations.length > 0 ? animations[0].duration : 0,
            tracks: animations.length > 0 ? animations[0].tracks : []
        };

        console.log('VRMALoader: Created VRMA object:', vrma);
        return vrma;
    }
}

export class VRMAPlayer {
    constructor(vrm) {
        this.vrm = vrm;
        this.mixer = new THREE.AnimationMixer(vrm.scene);
        this.currentAction = null;
        this.currentVRMA = null;
    }

    async loadAndPlayVRMA(vrmaUrl, loop = false, fadeDuration = 0.5) {
        try {
            const vrmaLoader = new VRMALoader();
            const vrma = await vrmaLoader.load(vrmaUrl);
            
            this.currentVRMA = vrma;
            
            // Stop current animation if playing
            if (this.currentAction) {
                this.currentAction.fadeOut(fadeDuration);
            }

            // Create new action from VRMA animations with bone retargeting
            if (vrma.animations.length > 0) {
                const clip = vrma.animations[0];
                
                // Try to retarget animation to VRM bones
                const retargetedClip = this.retargetAnimationToVRM(clip);
                const finalClip = retargetedClip || clip;
                
                const action = this.mixer.clipAction(finalClip);
                
                action.reset();
                action.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce);
                action.clampWhenFinished = !loop;
                
                if (fadeDuration > 0) {
                    action.fadeIn(fadeDuration);
                }
                
                action.play();
                this.currentAction = action;
                
                return action;
            }
            
        } catch (error) {
            console.error('Error loading VRMA:', error);
            throw error;
        }
    }

    playVRMADirectly(vrma, loop = false, fadeDuration = 0.5) {
        if (!vrma || !vrma.animations || vrma.animations.length === 0) {
            console.warn('No animation data to play');
            return null;
        }

        // Stop current animation if playing
        if (this.currentAction) {
            this.currentAction.fadeOut(fadeDuration);
        }

        const clip = vrma.animations[0];
        
        // Try to retarget animation to VRM bones
        const retargetedClip = this.retargetAnimationToVRM(clip);
        const finalClip = retargetedClip || clip;
        
        const action = this.mixer.clipAction(finalClip);
        
        action.reset();
        action.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce);
        action.clampWhenFinished = !loop;
        
        if (fadeDuration > 0) {
            action.fadeIn(fadeDuration);
        }
        
        action.play();
        this.currentAction = action;
        
        console.log(`Playing animation: ${finalClip.name || 'unnamed'} (retargeted: ${retargetedClip ? 'yes' : 'no'})`);
        return action;
    }

    retargetAnimationToVRM(originalClip) {
        if (!this.vrm.humanoid) {
            console.warn('VRM does not have humanoid data for retargeting');
            return null;
        }

        const newTracks = [];
        const humanoid = this.vrm.humanoid;

        // VRMボーン名からhumanoidボーン名へのマッピング
        const vrmBoneMapping = {
            // Standard humanoid bone names to VRM bone names
            'hips': 'hips',
            'spine': 'spine', 
            'chest': 'chest',
            'upperChest': 'upperChest',
            'neck': 'neck',
            'head': 'head',
            
            'leftShoulder': 'leftShoulder',
            'leftUpperArm': 'leftUpperArm', 
            'leftLowerArm': 'leftLowerArm',
            'leftHand': 'leftHand',
            
            'rightShoulder': 'rightShoulder',
            'rightUpperArm': 'rightUpperArm',
            'rightLowerArm': 'rightLowerArm', 
            'rightHand': 'rightHand',
            
            'leftUpperLeg': 'leftUpperLeg',
            'leftLowerLeg': 'leftLowerLeg',
            'leftFoot': 'leftFoot',
            'leftToes': 'leftToes',
            
            'rightUpperLeg': 'rightUpperLeg',
            'rightLowerLeg': 'rightLowerLeg',
            'rightFoot': 'rightFoot',
            'rightToes': 'rightToes'
        };

        console.log(`Retargeting animation with ${originalClip.tracks.length} tracks`);

        for (const track of originalClip.tracks) {
            const trackName = track.name;
            const parts = trackName.split('.');
            
            if (parts.length >= 2) {
                const boneName = parts[0];
                const property = parts[1];
                
                // Try to find the corresponding VRM bone
                let targetBone = null;
                
                // First try direct mapping
                if (vrmBoneMapping[boneName]) {
                    targetBone = humanoid.getBoneNode(vrmBoneMapping[boneName]);
                }
                
                // If not found, try to find by humanoid bone name directly
                if (!targetBone) {
                    targetBone = humanoid.getBoneNode(boneName);
                }
                
                if (targetBone) {
                    // Create new track with VRM bone's actual name
                    const newTrackName = `${targetBone.name}.${property}`;
                    const newTrack = track.clone();
                    newTrack.name = newTrackName;
                    newTracks.push(newTrack);
                    
                    console.log(`Mapped bone: ${boneName} -> ${targetBone.name}`);
                } else {
                    console.warn(`Could not find VRM bone for: ${boneName}`);
                }
            }
        }

        if (newTracks.length > 0) {
            const retargetedClip = new THREE.AnimationClip(originalClip.name + '_retargeted', originalClip.duration, newTracks);
            console.log(`Successfully retargeted animation with ${newTracks.length}/${originalClip.tracks.length} tracks`);
            return retargetedClip;
        }

        console.warn('No tracks were successfully retargeted');
        return null;
    }

    playIdleAnimation() {
        // Create a simple idle animation if no VRMA is loaded
        if (!this.currentVRMA) {
            this.createIdleAnimation();
        }
    }

    createIdleAnimation() {
        // Simple breathing animation for idle state
        const tracks = [];
        const times = [0, 1, 2];
        const values = [0, 0.02, 0]; // Slight up/down movement
        
        // Create position track for subtle breathing
        if (this.vrm.humanoid) {
            const chest = this.vrm.humanoid.getBoneNode('chest');
            if (chest) {
                const positionTrack = new THREE.VectorKeyframeTrack(
                    chest.name + '.position',
                    times,
                    [0, 0, 0, 0, 0.01, 0, 0, 0, 0]
                );
                tracks.push(positionTrack);
            }
        }

        if (tracks.length > 0) {
            const clip = new THREE.AnimationClip('idle', 2, tracks);
            const action = this.mixer.clipAction(clip);
            action.setLoop(THREE.LoopRepeat);
            action.play();
            this.currentAction = action;
        }
    }

    stopAnimation(fadeDuration = 0.5) {
        if (this.currentAction) {
            this.currentAction.fadeOut(fadeDuration);
            this.currentAction = null;
        }
    }

    update(deltaTime) {
        if (this.mixer) {
            this.mixer.update(deltaTime);
        }
    }

    setAnimationSpeed(speed) {
        if (this.mixer) {
            this.mixer.timeScale = speed;
        }
    }

    dispose() {
        if (this.mixer) {
            this.mixer.uncacheRoot(this.vrm.scene);
            this.mixer = null;
        }
        this.currentAction = null;
        this.currentVRMA = null;
    }
}