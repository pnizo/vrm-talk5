import * as THREE from 'three';

// Camera Control System
export class CameraController {
    constructor(camera) {
        this.camera = camera;
        
        // Camera control system
        this.cameraTargetPosition = new THREE.Vector3(0, 1.5, 3.5);
        this.cameraTargetLookAt = new THREE.Vector3(0, 1.2, 0);
        this.currentLookAtTarget = new THREE.Vector3(0, 1.2, 0);
        this.cameraTransitionDuration = 1.0; // 1 second transition
        this.cameraTransitionTime = 0; // current transition time
        this.cameraStartPosition = new THREE.Vector3();
        this.cameraStartLookAt = new THREE.Vector3();
        this.isTransitioning = false;
    }

    setCameraFocus(focus, cameraSequences) {
        if (!focus || !cameraSequences) return;

        const cameraSeq = cameraSequences[focus];
        if (!cameraSeq) return;

        // Use the smooth camera system
        const targetPos = new THREE.Vector3().fromArray(cameraSeq.position);
        const targetLookAt = new THREE.Vector3().fromArray(cameraSeq.target);
        
        this.setCameraTarget(targetPos, targetLookAt);
        console.log(`Camera focus changed to: ${focus}`);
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

    // Ease-in interpolation function (quadratic)
    easeInQuad(t) {
        return t * t;
    }

    // Reset camera to default position
    resetToDefault() {
        const defaultPos = new THREE.Vector3(0, 1.5, 3.5);
        const defaultLookAt = new THREE.Vector3(0, 1.2, 0);
        this.setCameraTarget(defaultPos, defaultLookAt);
        this.camera.fov = 45;
        this.camera.updateProjectionMatrix();
    }

    // Apply camera settings from initial_setting.json
    applySettings(cameraSettings) {
        if (!cameraSettings) return;

        if (cameraSettings.initial_position && cameraSettings.initial_target) {
            // Set camera targets for smooth transition
            const position = new THREE.Vector3().fromArray(cameraSettings.initial_position);
            const target = new THREE.Vector3().fromArray(cameraSettings.initial_target);
            this.setCameraTarget(position, target);
        }
        if (cameraSettings.fov) {
            this.camera.fov = cameraSettings.fov;
            this.camera.updateProjectionMatrix();
        }
    }
}