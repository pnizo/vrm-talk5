import * as THREE from 'three';

export class VRMAnimationPlayer {
    constructor(vrm, createVRMAnimationClip = null, VRMLookAtQuaternionProxy = null) {
        this.vrm = vrm;
        this.mixer = new THREE.AnimationMixer(vrm.scene);
        this.currentAction = null;
        this.currentAnimation = null;
        this.createVRMAnimationClip = createVRMAnimationClip;
        this.VRMLookAtQuaternionProxy = VRMLookAtQuaternionProxy;
        
        // SpringBone control for stability
        this.springBoneOriginalEnabled = true;
        
        // Breathing motion system
        this.isBreathing = false;
        this.breathingAction = null;
        this.breathingTime = 0;
        
        
        // Store original T-pose for bone reset
        this.originalTPose = null;
        this.captureTPose();
        
        // Listen to mixer events for animation completion
        this.mixer.addEventListener('finished', (event) => {
            this.onAnimationFinished(event);
        });
        
        // Ensure this VRM has its own VRMLookAtQuaternionProxy
        this.ensureVRMLookAtProxy();
    }

    playVRMAnimation(vrmAnimation, loop = false, fadeDuration = 0.3) {
        if (!vrmAnimation) {
            console.warn('No VRM animation provided');
            return;
        }

        console.log('Playing VRM animation:', vrmAnimation);
        console.log('VRM object:', this.vrm);
        console.log('createVRMAnimationClip function available:', !!this.createVRMAnimationClip);

        // Stop any current breathing motion
        this.stopBreathing();

        try {
            let clip = null;

            // Try to create VRM animation clip using the official function
            if (this.createVRMAnimationClip) {
                try {
                    clip = this.createVRMAnimationClip(vrmAnimation, this.vrm);
                    console.log('Created VRM animation clip:', clip);
                } catch (clipError) {
                    console.error('Error creating VRM animation clip:', clipError);
                    // Fallback to direct animation clip if it's already an AnimationClip
                    if (vrmAnimation.tracks && vrmAnimation.duration) {
                        console.log('Using animation clip directly as fallback');
                        clip = vrmAnimation;
                    }
                }
            } else {
                // Fallback: use the animation directly if it's already an AnimationClip
                if (vrmAnimation.tracks && vrmAnimation.duration) {
                    console.log('Using animation clip directly (no createVRMAnimationClip available)');
                    clip = vrmAnimation;
                }
            }
            
            if (clip) {
                // Reset bones to T-pose before applying new animation
                console.log('DEBUG: About to reset to T-pose');
                this.resetBonesToTPose();
                console.log('DEBUG: T-pose reset completed');
                
                // Create the new action
                const newAction = this.mixer.clipAction(clip);
                
                // Configure the new action
                newAction.reset();
                newAction.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce);
                newAction.clampWhenFinished = !loop;
                newAction.setEffectiveWeight(1.0);
                newAction.enabled = true;
                
                // Add debug logging for animation events
                if (!loop) {
                    console.log('Animation configured for one-time play, will listen for finished event');
                }
                
                // Stop current animation immediately and start new one
                if (this.currentAction && this.currentAction !== newAction) {
                    this.currentAction.stop();
                }
                
                // Start new animation immediately at full weight
                console.log('DEBUG: About to start new animation');
                newAction.setEffectiveWeight(1.0);
                newAction.play();
                console.log('DEBUG: New animation started, forcing mixer update');
                
                // Force immediate mixer update to apply the animation first frame
                newAction.time = 0; // Ensure we're at the start
                this.mixer.update(0);
                console.log('DEBUG: Mixer update completed, animation first frame applied');
                
                this.currentAction = newAction;
                this.currentAnimation = vrmAnimation;
                
                console.log(`Playing VRM animation: ${clip.name} (duration: ${clip.duration}s, loop: ${loop})`);
                return newAction;
            } else {
                console.error('Failed to create or find animation clip');
            }
            
        } catch (error) {
            console.error('Error playing VRM animation:', error);
            console.error('Animation data:', vrmAnimation);
            console.error('VRM data:', this.vrm);
        }
    }

    stopAnimation(fadeDuration = 0.5) {
        if (this.currentAction) {
            this.currentAction.fadeOut(fadeDuration);
            this.currentAction = null;
        }
        this.currentAnimation = null;
        
        // Start breathing motion after stopping (no T-pose reset needed)
        setTimeout(() => {
            this.startBreathing();
        }, fadeDuration * 1000);
    }

    update(deltaTime) {
        if (this.mixer) {
            this.mixer.update(deltaTime);
        }
        
        // Update breathing motion
        if (this.isBreathing) {
            this.updateBreathing(deltaTime);
        }
    }


    ensureVRMLookAtProxy() {
        // Ensure this VRM instance has its own VRMLookAtQuaternionProxy
        if (this.VRMLookAtQuaternionProxy && this.vrm.lookAt) {
            // Check if VRMLookAtQuaternionProxy already exists in scene children
            let proxy = this.vrm.scene.children.find((obj) => obj instanceof this.VRMLookAtQuaternionProxy);
            
            if (!proxy) {
                try {
                    // Create the proxy and add it to the scene as a child object
                    proxy = new this.VRMLookAtQuaternionProxy(this.vrm.lookAt);
                    proxy.name = 'VRMLookAtQuaternionProxy';
                    this.vrm.scene.add(proxy);
                    
                    // Also set it as quaternionProxy for compatibility
                    this.vrm.lookAt.quaternionProxy = proxy;
                    
                    console.log(`VRMLookAtQuaternionProxy created and added to VRM scene: ${this.vrm.scene.name || this.vrm.scene.uuid}`);
                } catch (error) {
                    console.warn('Failed to create VRMLookAtQuaternionProxy for VRM:', error);
                }
            } else {
                // Ensure the name is set
                if (!proxy.name) {
                    proxy.name = 'VRMLookAtQuaternionProxy';
                }
                
                // Ensure it's also set as quaternionProxy
                if (!this.vrm.lookAt.quaternionProxy) {
                    this.vrm.lookAt.quaternionProxy = proxy;
                }
                
                console.log(`VRMLookAtQuaternionProxy already exists in VRM scene: ${this.vrm.scene.name || this.vrm.scene.uuid}`);
            }
        } else {
            console.warn('Cannot create VRMLookAtQuaternionProxy:', {
                hasProxyClass: !!this.VRMLookAtQuaternionProxy,
                hasLookAt: !!this.vrm.lookAt,
                vrmId: this.vrm.scene.name || this.vrm.scene.uuid
            });
        }
    }

    onAnimationFinished(event) {
        console.log('Animation finished event triggered:', event);
        
        // Start breathing motion when animation finishes
        if (event.action === this.currentAction) {
            console.log('Animation finished - starting breathing motion');
            this.currentAction = null;
            this.currentAnimation = null;
            
            // Start breathing motion (no T-pose reset needed here)
            this.startBreathing();
        }
    }
    
    startBreathing() {
        if (this.isBreathing) return;
        
        this.isBreathing = true;
        this.breathingTime = 0;
        console.log('Started breathing motion');
    }
    
    stopBreathing() {
        if (!this.isBreathing) return;
        
        this.isBreathing = false;
        this.breathingTime = 0;
        
        if (this.breathingAction) {
            this.breathingAction.fadeOut(0.5);
            this.breathingAction = null;
        }
        
        console.log('Stopped breathing motion');
    }
    
    updateBreathing(deltaTime) {
        this.breathingTime += deltaTime;
        
        // Breathing cycle: 4 seconds (2 seconds in, 2 seconds out)
        const breathingCycle = 4.0;
        const cycleTime = this.breathingTime % breathingCycle;
        
        // Calculate breathing amplitude (sine wave)
        const breathingPhase = (cycleTime / breathingCycle) * Math.PI * 2;
        let breathingIntensity = Math.sin(breathingPhase) * 0.01; // Small chest movement
        
        // Get the scene's scale and world scale to compensate for scaling
        const sceneScale = this.vrm.scene.scale;
        const worldScale = this.vrm.scene.getWorldScale(new THREE.Vector3());
        
        // Debug log for first few frames
        if (this.breathingTime < 0.5) {
            console.log('Breathing debug - Scene scale:', sceneScale, 'World scale:', worldScale);
            console.log('Scene matrix scale:', this.vrm.scene.matrixWorld.getMaxScaleOnAxis());
        }
        
        // Check if this is a very large model (like clara.vrm)
        // Get the bounding box of the model to determine scale factor
        const bbox = new THREE.Box3().setFromObject(this.vrm.scene);
        const modelHeight = bbox.max.y - bbox.min.y;
        
        // Normal VRM models are around 1.6-2.0 units tall
        const normalHeight = 1.8;
        const sizeRatio = modelHeight / normalHeight;
        
        // Compensate for both world scale and model size
        let scaleCompensation = Math.max(Math.abs(worldScale.x), Math.abs(worldScale.y), Math.abs(worldScale.z));
        scaleCompensation *= sizeRatio;
        
        // Debug log for compensation calculation
        if (this.breathingTime < 0.5) {
            console.log('Model height:', modelHeight, 'Size ratio:', sizeRatio, 'Final scale compensation:', scaleCompensation);
        }
        
        // Adjust breathing intensity based on scale compensation
        const originalIntensity = breathingIntensity;
        breathingIntensity = breathingIntensity / scaleCompensation;
        
        // Debug log for intensity adjustment
        if (this.breathingTime < 0.5) {
            console.log('Breathing intensity - Original:', originalIntensity, 'Compensated:', breathingIntensity);
        }
        
        // Apply breathing motion to chest/spine bones
        this.vrm.scene.traverse((obj) => {
            if (obj.isBone) {
                // Apply to chest, spine, or upper body bones
                if (obj.name.includes('Chest') || obj.name.includes('Spine') || obj.name.includes('UpperChest')) {
                    
                    // Debug log for first few breathing cycles
                    if (this.breathingTime < 0.5 && obj.name.includes('Chest')) {
                        console.log(`Bone: ${obj.name}, Original position:`, obj.position, 'Breathing intensity:', breathingIntensity);
                    }
                    
                    // Store original position if not yet stored
                    if (!obj.userData.originalPosition) {
                        obj.userData.originalPosition = {
                            x: obj.position.x,
                            y: obj.position.y,
                            z: obj.position.z
                        };
                    }
                    
                    // Store original rotation if not yet stored
                    if (!obj.userData.originalRotation) {
                        obj.userData.originalRotation = {
                            x: obj.rotation.x,
                            y: obj.rotation.y,
                            z: obj.rotation.z
                        };
                    }
                    
                    const originalPos = obj.userData.originalPosition;
                    const originalRot = obj.userData.originalRotation;
                    
                    // Apply breathing motion using local coordinate system
                    // For Z-axis flipped models, adjust the direction
                    const breathingDirection = sceneScale.z < 0 ? -breathingIntensity : breathingIntensity;
                    
                    obj.position.z = originalPos.z + breathingDirection;
                    
                    // Apply rotational breathing motion (reduced for stability)
                    obj.rotation.x = originalRot.x + (breathingDirection * 0.2);
                    
                    // Debug log for applied values
                    if (this.breathingTime < 0.5 && obj.name.includes('Chest')) {
                        console.log(`Applied to ${obj.name}: position.z = ${obj.position.z} (orig: ${originalPos.z}), rotation.x = ${obj.rotation.x} (orig: ${originalRot.x})`);
                    }
                }
            }
        });
    }
    captureTPose() {
        // Capture the original T-pose when VRM is loaded
        this.originalTPose = new Map();
        
        this.vrm.scene.traverse((obj) => {
            if (obj.isBone) {
                // Store original position
                this.originalTPose.set(obj.name + '.position', {
                    x: obj.position.x,
                    y: obj.position.y,
                    z: obj.position.z
                });
                
                // Store original rotation
                this.originalTPose.set(obj.name + '.quaternion', {
                    x: obj.quaternion.x,
                    y: obj.quaternion.y,
                    z: obj.quaternion.z,
                    w: obj.quaternion.w
                });
            }
        });
        
        console.log(`Captured T-pose: ${this.originalTPose.size / 2} bones`);
    }
    
    resetBonesToTPose() {
        if (!this.originalTPose || this.originalTPose.size === 0) {
            console.warn('No T-pose data available for reset');
            return;
        }
        
        console.log('Resetting all bones to T-pose and clearing animation state');
        
        // Stop all current actions and reset AnimationMixer
        if (this.mixer) {
            // Stop all actions immediately
            const actions = this.mixer._actions;
            for (let i = 0; i < actions.length; i++) {
                const action = actions[i];
                action.stop();
                action.reset();
                action.setEffectiveWeight(0);
            }
            
            console.log('DEBUG: All actions stopped and reset in mixer');
            // Note: Don't update mixer here to avoid T-pose flash
        }
        
        // Reset all bones to their original T-pose values
        this.vrm.scene.traverse((obj) => {
            if (obj.isBone) {
                const originalPos = this.originalTPose.get(obj.name + '.position');
                const originalRot = this.originalTPose.get(obj.name + '.quaternion');
                
                if (originalPos) {
                    obj.position.set(originalPos.x, originalPos.y, originalPos.z);
                }
                
                if (originalRot) {
                    obj.quaternion.set(originalRot.x, originalRot.y, originalRot.z, originalRot.w);
                }
                
                // Clear any userData that might have been set by breathing motion
                if (obj.userData.originalPosition) {
                    delete obj.userData.originalPosition;
                }
                if (obj.userData.originalRotation) {
                    delete obj.userData.originalRotation;
                }
                
                // Ensure matrix is updated
                obj.updateMatrix();
                obj.updateMatrixWorld(true);
            }
        });
        
        // Reset VRM-specific components
        if (this.vrm.humanoid) {
            // Reset humanoid bone references
            this.vrm.humanoid.resetNormalizedPose();
        }
        
        // Reset SpringBone if available
        if (this.vrm.springBoneManager) {
            this.vrm.springBoneManager.reset();
        }
        
        console.log('Bones reset to T-pose and animation state cleared');
    }
    
    disableSpringBone() {
        if (this.vrm.springBoneManager) {
            // Store original enabled state
            this.springBoneOriginalEnabled = this.vrm.springBoneManager.enabled !== false;
            
            // Disable SpringBone simulation
            this.vrm.springBoneManager.enabled = false;
            
            console.log('SpringBone simulation disabled for loop transition');
        }
    }
    
    enableSpringBone() {
        if (this.vrm.springBoneManager && this.springBoneOriginalEnabled) {
            // Re-enable SpringBone simulation
            this.vrm.springBoneManager.enabled = true;
            
            // Reset SpringBone state for smooth continuation
            this.vrm.springBoneManager.reset();
            
            console.log('SpringBone simulation re-enabled after loop transition');
        }
    }

    setAnimationSpeed(speed) {
        if (this.mixer) {
            this.mixer.timeScale = speed;
        }
    }


    dispose() {
        // Re-enable SpringBone if it was disabled
        if (this.vrm.springBoneManager && !this.vrm.springBoneManager.enabled && this.springBoneOriginalEnabled) {
            this.vrm.springBoneManager.enabled = true;
        }
        
        // Stop breathing motion
        this.stopBreathing();
        
        if (this.mixer) {
            this.mixer.removeEventListener('finished');
            this.mixer.uncacheRoot(this.vrm.scene);
            this.mixer = null;
        }
        
        this.currentAction = null;
        this.currentAnimation = null;
    }
}