import * as THREE from 'three';

export class TelopSystem {
    constructor(renderer, camera, scene) {
        this.renderer = renderer;
        this.camera = camera;
        this.scene = scene;
        
        this.currentFontSettings = {
            character_a: {},
            character_b: {}
        };
        this.defaultFontTypes = {};
        this.fontTypes = {};
        this.scenarioData = null;
        this.isVisible = false;
        this.fadeTimeout = null;
        
        // Three.js telop rendering
        this.telopMesh = null;
        this.telopTexture = null;
        this.telopCanvas = null;
        this.telopCtx = null;
        this.currentText = '';
        this.currentCharacterId = null;
        this.telopOpacity = 0;
        this.targetOpacity = 0;
        this.fadeSpeed = 0.05;
        
        // Video resolution for positioning
        this.videoWidth = 1920;
        this.videoHeight = 1080;
        
        this.createTelopMesh();
        this.loadGoogleFonts();
    }

    createTelopMesh() {
        // Create canvas for telop texture
        this.telopCanvas = document.createElement('canvas');
        this.telopCanvas.width = this.videoWidth;
        this.telopCanvas.height = this.videoHeight;
        this.telopCtx = this.telopCanvas.getContext('2d');
        
        // Create texture from canvas
        this.telopTexture = new THREE.CanvasTexture(this.telopCanvas);
        this.telopTexture.needsUpdate = true;
        
        // Create material with proper settings for overlay
        const material = new THREE.MeshBasicMaterial({
            map: this.telopTexture,
            transparent: true,
            alphaTest: 0.01,
            depthWrite: false,
            depthTest: false,
            side: THREE.DoubleSide
        });
        
        // Calculate proper size for camera distance
        const fov = this.camera.fov * Math.PI / 180; // Convert to radians
        const distance = 0.5; // Distance from camera
        const height = 2 * Math.tan(fov / 2) * distance;
        const width = height * (this.videoWidth / this.videoHeight);
        
        // Create geometry
        const geometry = new THREE.PlaneGeometry(width, height);
        
        // Create mesh
        this.telopMesh = new THREE.Mesh(geometry, material);
        this.telopMesh.renderOrder = 999; // Render last
        this.telopMesh.visible = false;
        
        // Create a group that will follow the camera
        this.telopGroup = new THREE.Group();
        this.telopGroup.add(this.telopMesh);
        this.scene.add(this.telopGroup);
    }

    async loadGoogleFonts() {
        // Load Google Fonts for Japanese text
        const fontLink = document.createElement('link');
        fontLink.href = 'https://fonts.googleapis.com/css2?family=Shippori+Antique:wght@400&family=Yusei+Magic:wght@400&display=swap';
        fontLink.rel = 'stylesheet';
        document.head.appendChild(fontLink);
        
        // Wait for fonts to load
        if (document.fonts) {
            await document.fonts.ready;
            console.log('Google Fonts loaded');
        }
    }

    initializeFromScenario(scenarioData) {
        // Set font types from scenario
        this.fontTypes = scenarioData.font_types || {};
        
        // Store scenario data for character 3D positions
        this.scenarioData = scenarioData;
        
        // Set default font types for characters
        if (scenarioData.characters) {
            Object.entries(scenarioData.characters).forEach(([characterId, characterData]) => {
                if (characterData.font_type) {
                    this.defaultFontTypes[characterId] = characterData.font_type;
                    // Initialize current font settings with default
                    this.currentFontSettings[characterId] = {
                        ...this.fontTypes[characterData.font_type] || {}
                    };
                }
            });
        }
        
        console.log('Telop system initialized with 3D projection positioning');
    }

    updateFontSettings(characterId, fontOverrides = {}, fontType = null) {
        if (!this.currentFontSettings[characterId]) {
            this.currentFontSettings[characterId] = {};
        }
        
        // If font_type is specified, use that as base
        if (fontType && this.fontTypes[fontType]) {
            this.currentFontSettings[characterId] = {
                ...this.fontTypes[fontType]
            };
        }
        
        // Apply font overrides
        if (fontOverrides && typeof fontOverrides === 'object') {
            this.currentFontSettings[characterId] = {
                ...this.currentFontSettings[characterId],
                ...fontOverrides
            };
        }
    }

    getFontSettings(characterId) {
        const settings = this.currentFontSettings[characterId] || {};
        const defaultSettings = {
            family: 'Arial',
            size: 24,
            style: 'normal',
            color: '#FFFFFF',
            border_color: '#000000',
            border_width: 2
        };
        
        return { ...defaultSettings, ...settings };
    }

    // Process text for escape sequences and line breaks
    processText(text) {
        if (!text) return [];
        
        // Handle escape sequences properly
        // Process \\ first (becomes literal \), then \n (becomes newline)
        // Once \\ is processed, the resulting \ should not be re-evaluated
        let processedText = text
            .replace(/\\\\/g, '\u0001')  // Replace \\ with placeholder (will become literal \)
            .replace(/\\n/g, '\n')       // Replace remaining \n with actual newline
            .replace(/\u0001/g, '\\');   // Restore \\ placeholder as literal backslash
        
        // Split by newlines to create array of lines
        return processedText.split('\n');
    }

    showTelop(text, characterId, duration = 3000) {
        if (!this.telopCanvas || !this.telopCtx || !this.telopMesh) return;
        
        // Clear any existing fade timeout
        if (this.fadeTimeout) {
            clearTimeout(this.fadeTimeout);
            this.fadeTimeout = null;
        }
        
        // Process text for escape sequences and line breaks
        this.currentTextLines = this.processText(text);
        this.currentText = text; // Keep original for logging
        this.currentCharacterId = characterId;
        this.targetOpacity = 1;
        this.isVisible = true;
        
        // Show the telop mesh
        this.telopMesh.visible = true;
        
        console.log(`Telop shown for ${characterId}: "${text}"`);
        
        // Auto-hide after duration if specified
        if (duration > 0) {
            this.fadeTimeout = setTimeout(() => {
                this.hideTelop();
            }, duration);
        }
    }

    hideTelop() {
        if (!this.isVisible) return;
        
        // Clear timeout
        if (this.fadeTimeout) {
            clearTimeout(this.fadeTimeout);
            this.fadeTimeout = null;
        }
        
        // Start fade out
        this.targetOpacity = 0;
        this.isVisible = false;
        
        console.log('Telop hidden');
    }

    clearTelop() {
        this.hideTelop();
        this.currentText = '';
        this.currentTextLines = [];
        this.currentCharacterId = null;
        this.telopOpacity = 0;
        this.targetOpacity = 0;
        
        // Hide mesh and clear canvas
        if (this.telopMesh) {
            this.telopMesh.visible = false;
        }
        if (this.telopCtx) {
            this.telopCtx.clearRect(0, 0, this.telopCanvas.width, this.telopCanvas.height);
        }
        if (this.telopTexture) {
            this.telopTexture.needsUpdate = true;
        }
    }

    // Update telop animation and rendering
    update() {
        if (!this.telopCanvas || !this.telopCtx || !this.telopMesh) return;
        
        // Update camera following
        if (this.telopGroup && this.camera) {
            // Position the telop group in front of camera
            this.telopGroup.position.copy(this.camera.position);
            this.telopGroup.quaternion.copy(this.camera.quaternion);
            
            // Move slightly forward along camera's looking direction
            const forward = new THREE.Vector3(0, 0, -0.5);
            forward.applyQuaternion(this.camera.quaternion);
            this.telopGroup.position.add(forward);
        }
        
        // Update opacity animation
        if (Math.abs(this.telopOpacity - this.targetOpacity) > 0.01) {
            if (this.telopOpacity < this.targetOpacity) {
                this.telopOpacity = Math.min(this.telopOpacity + this.fadeSpeed, this.targetOpacity);
            } else {
                this.telopOpacity = Math.max(this.telopOpacity - this.fadeSpeed, this.targetOpacity);
            }
        }
        
        // Hide mesh when fully faded out
        if (this.telopOpacity <= 0) {
            this.telopMesh.visible = false;
        }
        
        // Update mesh material opacity
        if (this.telopMesh.material) {
            this.telopMesh.material.opacity = this.telopOpacity;
        }
        
        // Clear canvas
        this.telopCtx.clearRect(0, 0, this.telopCanvas.width, this.telopCanvas.height);
        
        // Render telop if visible
        if (this.telopOpacity > 0 && this.currentTextLines && this.currentTextLines.length > 0 && this.currentCharacterId) {
            this.renderTelop();
            this.telopTexture.needsUpdate = true;
        }
    }

    // Set VRM objects for position tracking
    setVRMObjects(vrmA, vrmB) {
        this.vrmA = vrmA;
        this.vrmB = vrmB;
    }

    // Project 3D character position to 2D screen coordinates
    getProjectedCharacterPosition(characterId) {
        let worldPosition = new THREE.Vector3();
        
        // Get actual VRM object position if available
        if (characterId === 'character_a' && this.vrmA && this.vrmA.scene) {
            worldPosition.copy(this.vrmA.scene.position);
            // Add some offset for better positioning (slightly above the character)
            //worldPosition.y += 1.6; 
        } else if (characterId === 'character_b' && this.vrmB && this.vrmB.scene) {
            worldPosition.copy(this.vrmB.scene.position);
            // Add some offset for better positioning (slightly above the character)
            //worldPosition.y += 1.6;
        } else {
            // Fallback to scenario data
            if (this.scenarioData && this.scenarioData.characters && this.scenarioData.characters[characterId]) {
                const characterData = this.scenarioData.characters[characterId];
                const position3D = characterData.position || [0, 0, 0];
                worldPosition.set(position3D[0], position3D[1], position3D[2]);
            } else {
                // Default fallback position
                return { x: this.videoWidth / 2, y: this.videoHeight - 120 };
            }
        }
        
        // Project to screen coordinates
        worldPosition.project(this.camera);
        
        // Convert normalized device coordinates to screen pixels
        const screenX = (worldPosition.x + 1) / 2 * this.videoWidth;
        const screenY = (1 - worldPosition.y) / 2 * this.videoHeight;
        
        return { x: screenX, y: screenY };
    }
    
    // Apply margin constraints to keep telop within screen bounds
    constrainPosition(position, textWidth, textHeight, lineCount = 1) {
        const margin = 0.05; // 5% margin
        const marginX = this.videoWidth * margin;
        const marginY = this.videoHeight * margin;
        const padding = 30;
        const lineSpacing = textHeight * 0.2; // Space between lines
        
        // Calculate total height for multi-line text
        const totalTextHeight = textHeight * lineCount + lineSpacing * (lineCount - 1);
        
        // Calculate telop bounds
        const halfWidth = (textWidth + padding * 2) / 2;
        const halfHeight = (totalTextHeight + padding) / 2;
        
        // Constrain X position
        let constrainedX = position.x;
        if (constrainedX - halfWidth < marginX) {
            constrainedX = marginX + halfWidth;
        } else if (constrainedX + halfWidth > this.videoWidth - marginX) {
            constrainedX = this.videoWidth - marginX - halfWidth;
        }
        
        // Constrain Y position
        let constrainedY = position.y;
        if (constrainedY - halfHeight < marginY) {
            constrainedY = marginY + halfHeight;
        } else if (constrainedY + halfHeight > this.videoHeight - marginY) {
            constrainedY = this.videoHeight - marginY - halfHeight;
        }
        
        return { x: constrainedX, y: constrainedY };
    }

    renderTelop() {
        if (!this.telopCtx || !this.currentTextLines || this.currentTextLines.length === 0 || !this.currentCharacterId) return;
        
        const ctx = this.telopCtx;
        const canvas = this.telopCanvas;
        
        // Get font settings for current character
        const fontSettings = this.getFontSettings(this.currentCharacterId);
        
        // Set font for measurement
        ctx.font = `${fontSettings.style} ${fontSettings.size}px "${fontSettings.family}"`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        
        // Measure all lines to get maximum width
        let maxTextWidth = 0;
        this.currentTextLines.forEach(line => {
            const metrics = ctx.measureText(line);
            maxTextWidth = Math.max(maxTextWidth, metrics.width);
        });
        
        const textHeight = fontSettings.size;
        const lineSpacing = textHeight * 0.2; // 20% spacing between lines
        const lineCount = this.currentTextLines.length;
        
        // Get projected character position
        const projectedPosition = this.getProjectedCharacterPosition(this.currentCharacterId);
        
        // Apply margin constraints
        const constrainedPosition = this.constrainPosition(projectedPosition, maxTextWidth, textHeight, lineCount);
        
        const x = constrainedPosition.x;
        const y = constrainedPosition.y;
        const padding = 30;
        const bgWidth = maxTextWidth + padding * 2;
        const totalTextHeight = textHeight * lineCount + lineSpacing * (lineCount - 1);
        const bgHeight = totalTextHeight + padding;
        
        // Draw background
        ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
        ctx.lineWidth = 2;
        
        const bgX = x - bgWidth / 2;
        const bgY = y - bgHeight / 2;
        const borderRadius = 15;
        
        // Draw rounded rectangle background
        ctx.beginPath();
        ctx.moveTo(bgX + borderRadius, bgY);
        ctx.lineTo(bgX + bgWidth - borderRadius, bgY);
        ctx.quadraticCurveTo(bgX + bgWidth, bgY, bgX + bgWidth, bgY + borderRadius);
        ctx.lineTo(bgX + bgWidth, bgY + bgHeight - borderRadius);
        ctx.quadraticCurveTo(bgX + bgWidth, bgY + bgHeight, bgX + bgWidth - borderRadius, bgY + bgHeight);
        ctx.lineTo(bgX + borderRadius, bgY + bgHeight);
        ctx.quadraticCurveTo(bgX, bgY + bgHeight, bgX, bgY + bgHeight - borderRadius);
        ctx.lineTo(bgX, bgY + borderRadius);
        ctx.quadraticCurveTo(bgX, bgY, bgX + borderRadius, bgY);
        ctx.closePath();
        
        ctx.fill();
        ctx.stroke();
        
        // Calculate starting Y position for multi-line text (centered vertically)
        const startY = y - (totalTextHeight / 2) + (textHeight / 2);
        
        // Draw each line of text
        this.currentTextLines.forEach((line, index) => {
            const lineY = startY + index * (textHeight + lineSpacing);
            
            // Draw text border (stroke)
            if (fontSettings.border_width > 0) {
                ctx.strokeStyle = fontSettings.border_color;
                ctx.lineWidth = fontSettings.border_width;
                ctx.lineJoin = 'round';
                ctx.strokeText(line, x, lineY);
            }
            
            // Draw text
            ctx.fillStyle = fontSettings.color;
            ctx.fillText(line, x, lineY);
        });
    }

    isTelopVisible() {
        return this.isVisible;
    }

    // Get current font settings for a character
    getCurrentFontSettings(characterId) {
        return { ...this.currentFontSettings[characterId] || {} };
    }

    // Reset character font settings to default
    resetToDefaultFont(characterId) {
        const defaultFontType = this.defaultFontTypes[characterId];
        if (defaultFontType && this.fontTypes[defaultFontType]) {
            this.currentFontSettings[characterId] = {
                ...this.fontTypes[defaultFontType]
            };
            console.log(`${characterId} font reset to default (${defaultFontType})`);
        }
    }

    // Destroy telop system
    destroy() {
        if (this.fadeTimeout) {
            clearTimeout(this.fadeTimeout);
            this.fadeTimeout = null;
        }
        
        // Remove group from scene
        if (this.telopGroup && this.scene) {
            this.scene.remove(this.telopGroup);
        }
        
        // Cleanup resources
        if (this.telopTexture) {
            this.telopTexture.dispose();
        }
        if (this.telopMesh && this.telopMesh.material) {
            this.telopMesh.material.dispose();
        }
        if (this.telopMesh && this.telopMesh.geometry) {
            this.telopMesh.geometry.dispose();
        }
        
        this.telopMesh = null;
        this.telopTexture = null;
        this.telopCanvas = null;
        this.telopCtx = null;
        this.isVisible = false;
    }
}