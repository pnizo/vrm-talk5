import * as THREE from 'three';

// Camera Control System
export class CameraController {
    constructor(camera) {
        this.camera = camera;
        
        // Default camera settings
        this.defaultPosition = [0, 1.5, 3.5];
        this.defaultLookAt = [0, 1.2, 0];
        this.defaultFOV = 45;
        
        // Camera control system
        this.cameraTargetPosition = new THREE.Vector3(...this.defaultPosition);
        this.cameraTargetLookAt = new THREE.Vector3(...this.defaultLookAt);
        this.currentLookAtTarget = new THREE.Vector3(...this.defaultLookAt);
        this.cameraTransitionDuration = 1.0; // 1 second transition
        this.cameraTransitionTime = 0; // current transition time
        this.cameraStartPosition = new THREE.Vector3();
        this.cameraStartLookAt = new THREE.Vector3();
        this.isTransitioning = false;
    }

    setCameraFocus(focus, cameraSequences, duration) {
        if (!focus || !cameraSequences) return;

        const cameraSeq = cameraSequences[focus];
        if (!cameraSeq) return;

        // Use the smooth camera system
        const targetPos = this.createVector3FromArray(cameraSeq.position);
        const targetLookAt = this.createVector3FromArray(cameraSeq.target);
        
        this.setCameraTarget(targetPos, targetLookAt, duration);
        console.log(`Camera focus changed to: ${focus}${duration ? ` (duration: ${duration}s)` : ''}`);
    }

    setCameraTarget(position, lookAt, duration = 1.0) {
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
        
        // Set transition duration (with default of 1.0 seconds)
        this.cameraTransitionDuration = duration;
        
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
        
        // Apply ease-out curve
        const easedProgress = this.easeOutQuad(progress);
        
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

    // Ease-out interpolation function (quadratic)
    easeOutQuad(t) {
        return 1 - (1 - t) * (1 - t);
    }

    // Reset camera to default position
    resetToDefault() {
        const defaultPos = this.createVector3FromArray(this.defaultPosition);
        const defaultLookAt = this.createVector3FromArray(this.defaultLookAt);
        this.setCameraTarget(defaultPos, defaultLookAt);
        this.updateCameraFOV(this.defaultFOV);
    }

    // Apply camera settings from initial_setting.json
    applySettings(cameraSettings) {
        if (!cameraSettings) return;

        if (cameraSettings.initial_position && cameraSettings.initial_target) {
            // Set camera targets for smooth transition
            const position = this.createVector3FromArray(cameraSettings.initial_position);
            const target = this.createVector3FromArray(cameraSettings.initial_target);
            this.setCameraTarget(position, target);
        }
        if (cameraSettings.fov) {
            this.updateCameraFOV(cameraSettings.fov);
        }
    }

    // Helper methods
    createVector3FromArray(array) {
        return new THREE.Vector3().fromArray(array);
    }

    updateCameraFOV(fov) {
        this.camera.fov = fov;
        this.camera.updateProjectionMatrix();
    }
}