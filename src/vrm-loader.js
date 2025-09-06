import * as THREE from 'three';
import { VRMUtils } from '@pixiv/three-vrm';

// VRM Loading and Management System
export class VRMLoader {
    constructor(loader, scene, facialAnimation, VRMLookAtQuaternionProxy) {
        this.loader = loader;
        this.scene = scene;
        this.facialAnimation = facialAnimation;
        this.VRMLookAtQuaternionProxy = VRMLookAtQuaternionProxy;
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
}