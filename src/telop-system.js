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
        
        // Multiple telops management
        this.activeTelops = new Map(); // Map of characterId -> telop data
        this.fadeSpeed = 0.05;
        
        // Video resolution for positioning
        this.videoWidth = 1920;
        this.videoHeight = 1080;
        
        // Initialize telop group for multiple telops
        this.telopGroup = new THREE.Group();
        this.scene.add(this.telopGroup);
        this.loadGoogleFonts();
    }

    createTelopMesh(characterId) {
        // Create canvas for telop texture
        const canvas = document.createElement('canvas');
        canvas.width = this.videoWidth;
        canvas.height = this.videoHeight;
        const ctx = canvas.getContext('2d');
        
        // Create texture from canvas
        const texture = new THREE.CanvasTexture(canvas);
        texture.needsUpdate = true;
        
        // Create material with proper settings for overlay
        const material = new THREE.MeshBasicMaterial({
            map: texture,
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
        const mesh = new THREE.Mesh(geometry, material);
        mesh.renderOrder = 999; // Render last
        mesh.visible = false;
        
        // Add to telop group
        this.telopGroup.add(mesh);
        
        return {
            mesh: mesh,
            texture: texture,
            canvas: canvas,
            ctx: ctx,
            text: '',
            textLines: [],
            opacity: 0,
            targetOpacity: 0,
            isVisible: false,
            fadeTimeout: null
        };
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
        // Get or create telop for this character
        let telop = this.activeTelops.get(characterId);
        if (!telop) {
            telop = this.createTelopMesh(characterId);
            this.activeTelops.set(characterId, telop);
        }
        
        // Clear any existing fade timeout for this character
        if (telop.fadeTimeout) {
            clearTimeout(telop.fadeTimeout);
            telop.fadeTimeout = null;
        }
        
        // Process text for escape sequences and line breaks
        telop.textLines = this.processText(text);
        telop.text = text; // Keep original for logging
        telop.targetOpacity = 1;
        telop.isVisible = true;
        
        // Show the telop mesh
        telop.mesh.visible = true;
        
        console.log(`Telop shown for ${characterId}: "${text}"`);
        
        // Auto-hide after duration if specified
        if (duration > 0) {
            telop.fadeTimeout = setTimeout(() => {
                this.hideTelopForCharacter(characterId);
            }, duration);
        }
    }

    hideTelop() {
        // Hide all active telops
        for (const [characterId, telop] of this.activeTelops) {
            this.hideTelopForCharacter(characterId);
        }
    }
    
    hideTelopForCharacter(characterId) {
        const telop = this.activeTelops.get(characterId);
        if (!telop || !telop.isVisible) return;
        
        // Clear timeout
        if (telop.fadeTimeout) {
            clearTimeout(telop.fadeTimeout);
            telop.fadeTimeout = null;
        }
        
        // Start fade out
        telop.targetOpacity = 0;
        telop.isVisible = false;
        
        console.log(`Telop hidden for ${characterId}`);
    }

    clearTelop() {
        // Clear all active telops
        for (const [characterId, telop] of this.activeTelops) {
            if (telop.fadeTimeout) {
                clearTimeout(telop.fadeTimeout);
                telop.fadeTimeout = null;
            }
            
            telop.text = '';
            telop.textLines = [];
            telop.opacity = 0;
            telop.targetOpacity = 0;
            telop.isVisible = false;
            
            // Hide mesh and clear canvas
            telop.mesh.visible = false;
            telop.ctx.clearRect(0, 0, telop.canvas.width, telop.canvas.height);
            telop.texture.needsUpdate = true;
        }
    }

    // Update telop animation and rendering
    update() {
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
        
        // Update each active telop
        for (const [characterId, telop] of this.activeTelops) {
            // Update opacity animation
            if (Math.abs(telop.opacity - telop.targetOpacity) > 0.01) {
                if (telop.opacity < telop.targetOpacity) {
                    telop.opacity = Math.min(telop.opacity + this.fadeSpeed, telop.targetOpacity);
                } else {
                    telop.opacity = Math.max(telop.opacity - this.fadeSpeed, telop.targetOpacity);
                }
            }
            
            // Hide mesh when fully faded out
            if (telop.opacity <= 0) {
                telop.mesh.visible = false;
            }
            
            // Update mesh material opacity
            if (telop.mesh.material) {
                telop.mesh.material.opacity = telop.opacity;
            }
            
            // Clear canvas
            telop.ctx.clearRect(0, 0, telop.canvas.width, telop.canvas.height);
            
            // Render telop if visible
            if (telop.opacity > 0 && telop.textLines && telop.textLines.length > 0) {
                this.renderTelopForCharacter(characterId, telop);
                telop.texture.needsUpdate = true;
            }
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

    renderTelopForCharacter(characterId, telop) {
        if (!telop.ctx || !telop.textLines || telop.textLines.length === 0) return;
        
        const ctx = telop.ctx;
        const canvas = telop.canvas;
        
        // Get font settings for current character
        const fontSettings = this.getFontSettings(characterId);
        
        // Set font for measurement
        ctx.font = `${fontSettings.style} ${fontSettings.size}px "${fontSettings.family}"`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        
        // Measure all lines to get maximum width
        let maxTextWidth = 0;
        telop.textLines.forEach(line => {
            const metrics = ctx.measureText(line);
            maxTextWidth = Math.max(maxTextWidth, metrics.width);
        });
        
        const textHeight = fontSettings.size;
        const lineSpacing = textHeight * 0.2; // 20% spacing between lines
        const lineCount = telop.textLines.length;
        
        // Get projected character position
        const projectedPosition = this.getProjectedCharacterPosition(characterId);
        
        // Apply position adjustment for multiple telops
        const adjustedPosition = this.adjustPositionForMultipleTelops(projectedPosition, characterId);
        
        // Apply margin constraints
        const constrainedPosition = this.constrainPosition(adjustedPosition, maxTextWidth, textHeight, lineCount);
        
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
        telop.textLines.forEach((line, index) => {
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
    
    // Adjust telop position to avoid overlap when multiple are shown
    adjustPositionForMultipleTelops(basePosition, characterId) {
        // // Use fixed positioning based on character ID for stability
        // const offset = 80; // Vertical offset between telops
        // let adjustedPosition = { ...basePosition };
        
        // // Simple fixed offset based on character ID
        // if (characterId === 'character_b') {
        //     adjustedPosition.y += offset; // character_b always below character_a
        // } else if (characterId === 'character_c') {
        //     adjustedPosition.y += offset * 2; // character_c below both
        // }
        // // character_a stays at base position
        
        // return adjustedPosition;
        return basePosition;
    }

    isTelopVisible() {
        return this.activeTelops.size > 0 && Array.from(this.activeTelops.values()).some(telop => telop.isVisible);
    }
    
    isCharacterTelopVisible(characterId) {
        const telop = this.activeTelops.get(characterId);
        return telop && telop.isVisible;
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
        // Clear all active telops
        for (const [characterId, telop] of this.activeTelops) {
            if (telop.fadeTimeout) {
                clearTimeout(telop.fadeTimeout);
                telop.fadeTimeout = null;
            }
            
            // Cleanup resources
            if (telop.texture) {
                telop.texture.dispose();
            }
            if (telop.mesh && telop.mesh.material) {
                telop.mesh.material.dispose();
            }
            if (telop.mesh && telop.mesh.geometry) {
                telop.mesh.geometry.dispose();
            }
        }
        
        this.activeTelops.clear();
        
        // Remove group from scene
        if (this.telopGroup && this.scene) {
            this.scene.remove(this.telopGroup);
        }
    }
}