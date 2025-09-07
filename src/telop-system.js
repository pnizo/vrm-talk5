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
        this.fadeSpeed = 0.2; // Faster fade for debugging
        
        // Video resolution for positioning - will be updated from scenario settings
        this.videoWidth = 1280;
        this.videoHeight = 720;
        
        // Note: No longer using telopGroup - telops are added directly to scene with individual positions
        // Font loading is now handled by FontLoader in main.js
    }

    /**
     * テキスト内容に基づいて最適なフォントを選択
     * @param {string} fontFamily - 希望するフォントファミリー
     * @param {string} text - 表示するテキスト
     * @returns {string} 使用可能なフォントファミリー（フォールバック含む）
     */
    getFallbackFont(fontFamily, text = '') {
        const mainSystem = window.vrmTalkSystem;
        
        //console.log(`[FONT] Checking font: ${fontFamily}`);
        //console.log(`[FONT] FontLoader available:`, !!mainSystem?.fontLoader);
        //console.log(`[FONT] isFontLoaded available:`, !!mainSystem?.fontLoader?.isFontLoaded);
        
        if (mainSystem?.fontLoader?.getLoadedFonts) {
            const loadedFonts = mainSystem.fontLoader.getLoadedFonts();
            //console.log(`[FONT] Currently loaded fonts:`, loadedFonts);
        }
        
        // フォントがロードされているかチェック
        if (mainSystem?.fontLoader?.isFontLoaded(fontFamily)) {
            //console.log(`[FONT] ${fontFamily} is loaded`);
            const result = `"${fontFamily}", "Noto Sans JP", sans-serif`;
            //console.log(`[FONT] Using loaded font:`, result);
            return result;
        } else {
            //console.log(`[FONT] ${fontFamily} is NOT loaded, using fallback`);
            // 日本語対応の包括的フォールバック
            const result = `"${fontFamily}", "Noto Sans JP", "Hiragino Kaku Gothic Pro", "Yu Gothic", "Meiryo", "MS Gothic", sans-serif`;
            //console.log(`[FONT] Using fallback:`, result);
            return result;
        }
    }

    /**
     * Canvas2Dでのフォント適用状況をテスト
     * @param {CanvasRenderingContext2D} ctx - Canvas2Dコンテキスト
     * @param {string} fontFamily - テストするフォントファミリー
     * @param {number} fontSize - フォントサイズ
     */
    testFontRendering(ctx, fontFamily, fontSize = 32) {
        // テスト用テキスト
        const testText = 'Test テスト 123';
        
        // デフォルトフォントでのサイズ
        ctx.font = `${fontSize}px sans-serif`;
        const defaultWidth = ctx.measureText(testText).width;
        
        // 指定フォントでのサイズ
        ctx.font = `${fontSize}px "${fontFamily}", sans-serif`;
        const customWidth = ctx.measureText(testText).width;
        
        // FontFace APIでの確認
        const isFontFaceReady = document.fonts?.check(`${fontSize}px "${fontFamily}"`);
        
        // console.log(`Font: ${fontFamily}`);
        // console.log(`- Default width: ${defaultWidth}`);
        // console.log(`- Custom width: ${customWidth}`);
        // console.log(`- Width difference: ${Math.abs(customWidth - defaultWidth)}`);
        // console.log(`- FontFace ready: ${isFontFaceReady}`);
        
        return Math.abs(customWidth - defaultWidth) > 1;
    }

    createTelopMesh(characterId) {
        // Create canvas and texture
        const { canvas, ctx, texture } = this._createCanvasTexture();
        
        // Create material
        const material = this._createTelopMaterial(texture);
        
        // Calculate proper size for camera distance
        const { width, height, distance } = this._calculateCanvasSettings();
        
        // Create geometry and mesh
        const geometry = new THREE.PlaneGeometry(width, height);
        const mesh = new THREE.Mesh(geometry, material);
        mesh.renderOrder = 999; // Render last
        mesh.visible = false;
        
        // Position mesh in front of camera as overlay
        mesh.position.set(0, 0, -distance);
        
        // Add directly to scene
        this.scene.add(mesh);
        
        // Store reference to update position with camera
        mesh.userData.followCamera = true;
        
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

    setCharacterPosition(mesh, characterId) {
        const characterKey = this._mapCharacterId(characterId);
        
        // Set position based on character data or defaults
        let position = [0, 0, -5]; // default position
        if (this.scenarioData?.characters?.[characterKey]) {
            const characterData = this.scenarioData.characters[characterKey];
            position = characterData.position || position;
        }
        
        mesh.position.set(position[0], position[1], position[2]);
    }

    initializeFromScenario(scenarioData) {
        // console.log(`[INIT] Initializing telop system with scenario data`);
        // console.log(`[INIT] Scenario font_types:`, scenarioData.font_types);
        // console.log(`[INIT] Scenario characters:`, scenarioData.characters);

        // Set font types from scenario
        this.fontTypes = scenarioData.font_types || {};
        
        // Store scenario data for character 3D positions
        this.scenarioData = scenarioData;
        
        // Set default font types for characters
        if (scenarioData.characters) {
            Object.entries(scenarioData.characters).forEach(([characterId, characterData]) => {
                // console.log(`[INIT] Processing character ${characterId}:`, characterData);

                if (characterData.font_type) {
                    // console.log(`[INIT] Character ${characterId} has font_type: ${characterData.font_type}`);
                    // console.log(`[INIT] Font type definition:`, this.fontTypes[characterData.font_type]);

                    this.defaultFontTypes[characterId] = characterData.font_type;
                    // Initialize current font settings with default
                    this.currentFontSettings[characterId] = {
                        ...this.fontTypes[characterData.font_type]
                    };
                    
                    // console.log(`[INIT] Set font settings for ${characterId}:`, this.currentFontSettings[characterId]);
                } else {
                    // console.log(`[INIT] Character ${characterId} has no font_type, using default`);
                    // Set default font settings if no font_type specified
                    this.currentFontSettings[characterId] = {
                        family: 'Arial',
                        size: 24,
                        style: 'normal',
                        color: '#FFFFFF',
                        border_color: '#000000',
                        border_width: 2
                    };
                }
                
                // Ensure character has a telop mesh
                if (!this.activeTelops.has(characterId)) {
                    const telopMesh = this.createTelopMesh(characterId);
                    
                    // Set character-specific position
                    this.setCharacterPosition(telopMesh.mesh, characterId);
                    
                    this.activeTelops.set(characterId, telopMesh);
                    // console.log(`Created telop for character: ${characterId}`);
                }
            });
        }
        
        // Update video dimensions if specified in scenario
        if (scenarioData.video_settings) {
            if (scenarioData.video_settings.width) {
                this.videoWidth = scenarioData.video_settings.width;
            }
            if (scenarioData.video_settings.height) {
                this.videoHeight = scenarioData.video_settings.height;
            }

            // console.log(`Updated telop video dimensions to: ${this.videoWidth}x${this.videoHeight}`);

            // Update existing telop canvases
            for (const [characterId, telop] of this.activeTelops) {
                this._updateTelopCanvas(telop);
            }
        }
        
        // console.log('Telop system initialized with 3D projection positioning');
    }

    updateFontSettings(characterId, fontOverrides = {}, fontType = null) {
        const mappedCharacterId = this._mapCharacterId(characterId);
        
        if (!this.currentFontSettings[mappedCharacterId]) {
            this.currentFontSettings[mappedCharacterId] = {};
        }
        
        // If font_type is specified, use that as base
        if (fontType && this.fontTypes[fontType]) {
            this.currentFontSettings[mappedCharacterId] = {
                ...this.fontTypes[fontType]
            };
        }
        
        // Apply font overrides
        if (fontOverrides && typeof fontOverrides === 'object') {
            this.currentFontSettings[mappedCharacterId] = this._mergeFontSettings(
                this.currentFontSettings[mappedCharacterId],
                fontOverrides
            );
        }
    }

    getFontSettings(characterId) {
        const mappedCharacterId = this._mapCharacterId(characterId);
        const settings = this.currentFontSettings[mappedCharacterId] || this.currentFontSettings[characterId] || {};
        const defaultSettings = this._getDefaultFontSettings();
        
        return this._mergeFontSettings(defaultSettings, settings);
    }

    processText(text) {
        if (!text) return [];
        
        // Replace escape sequences similar to C-style
        const processedText = text
            .replace(/\\\\n/g, '\u0000')     // Temporarily replace \\n with null character
            .replace(/\\n/g, '\n')           // Replace \n with actual newline
            .replace(/\u0000/g, '\\n')       // Restore \\n as literal \n
            .replace(/\\\\t/g, '\u0001')     // Temporarily replace \\t with SOH character
            .replace(/\\t/g, '\t')           // Replace \t with actual tab
            .replace(/\u0001/g, '\\t')       // Restore \\t as literal \t
            .replace(/\\\\\\\\/g, '\u0002')  // Temporarily replace \\\\ with STX character
            .replace(/\\\\/g, '\\')          // Replace \\ with single backslash
            .replace(/\u0002/g, '\\\\');     // Restore \\\\ as literal \\
        
        return processedText.split('\n');
    }

    showTelopForCharacter(characterId, text, duration = 0) {
        // Ensure telop exists for this character
        if (!this.activeTelops.has(characterId)) {
            const telopMesh = this.createTelopMesh(characterId);
            this.setCharacterPosition(telopMesh.mesh, characterId);
            this.activeTelops.set(characterId, telopMesh);
        }
        
        const telop = this.activeTelops.get(characterId);

        // Clear any existing fade timeout
        this._clearTelopTimeout(telop);
        
        // Process text for escape sequences and line breaks
        telop.textLines = this.processText(text);
        telop.text = text; // Keep original for logging
        
        // Record display start time for minimum display duration
        telop.displayStartTime = Date.now();
        
        // Show the telop
        this._setTelopVisibility(telop, true);

        // Auto-hide after duration if specified
        if (duration > 0) {
            telop.fadeTimeout = setTimeout(() => {
                this.hideTelopForCharacter(characterId);
            }, duration);
        }
    }

    hideTelopForCharacter(characterId) {
        const telop = this.activeTelops.get(characterId);
        if (!telop) return;
        
        const minDisplayTime = 2000; // 2 seconds minimum display time
        const elapsedTime = Date.now() - (telop.displayStartTime || 0);
        
        if (elapsedTime < minDisplayTime) {
            // Not enough time has passed, delay the hide
            const remainingTime = minDisplayTime - elapsedTime;
            console.log(`Telop for ${characterId} shown for ${elapsedTime}ms, delaying hide by ${remainingTime}ms`);
            
            telop.fadeTimeout = setTimeout(() => {
                this._hideTelopImmediately(characterId);
            }, remainingTime);
        } else {
            // Enough time has passed, hide immediately
            this._hideTelopImmediately(characterId);
        }
    }

    _hideTelopImmediately(characterId) {
        const telop = this.activeTelops.get(characterId);
        if (!telop) return;
        
        // Clear any existing fade timeout and hide telop
        this._clearTelopTimeout(telop);
        this._setTelopVisibility(telop, false);
    }

    clearTelop() {
        // Clear all active telops immediately (no minimum display time for scene reset)
        for (const [characterId, telop] of this.activeTelops) {
            this._clearTelopTimeout(telop);
            this._setTelopVisibility(telop, false);
            
            // Hide mesh and clear canvas
            telop.mesh.visible = false;
            telop.ctx.clearRect(0, 0, telop.canvas.width, telop.canvas.height);
            telop.texture.needsUpdate = true;
        }
    }

    // Update telop animation and rendering
    update() {
        // Update each active telop
        for (const [characterId, telop] of this.activeTelops) {
            // Update mesh position to follow camera (for overlay behavior)
            if (telop.mesh.userData.followCamera && this.camera) {
                // Copy camera position and rotation
                telop.mesh.position.copy(this.camera.position);
                telop.mesh.rotation.copy(this.camera.rotation);
                // Move mesh in front of camera in local space
                const forward = new THREE.Vector3(0, 0, -1);
                forward.applyQuaternion(this.camera.quaternion);
                telop.mesh.position.add(forward);
            }
            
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
                //console.log(`[$${characterId}] Rendering telop: opacity=${telop.opacity.toFixed(2)}, visible=${telop.mesh.visible}, lines=${telop.textLines.length}`);
                this.renderTelopForCharacter(characterId, telop);
                telop.texture.needsUpdate = true;
            } else {
                //console.log(`[${characterId}] Skipping render: opacity=${telop.opacity.toFixed(2)}, visible=${telop.mesh.visible}, lines=${telop.textLines?.length || 0}`);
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
        const characterKey = this._mapCharacterId(characterId);
        let worldPosition = new THREE.Vector3();
        
        // Get actual VRM object position if available
        if (characterKey === 'character_a' && this.vrmA?.scene) {
            worldPosition.copy(this.vrmA.scene.position);
        } else if (characterKey === 'character_b' && this.vrmB?.scene) {
            worldPosition.copy(this.vrmB.scene.position);
        } else {
            // Fallback to scenario data
            if (this.scenarioData?.characters?.[characterKey]) {
                const characterData = this.scenarioData.characters[characterKey];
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
        
        // Handle extreme cases - if position is completely invalid, use safe defaults
        let constrainedX = position.x;
        let constrainedY = position.y;
        
        // Check for NaN or extreme values
        if (!isFinite(constrainedX) || Math.abs(constrainedX) > this.videoWidth * 10) {
            console.warn('Invalid X position detected, using center:', constrainedX);
            constrainedX = this.videoWidth / 2;
        }
        if (!isFinite(constrainedY) || Math.abs(constrainedY) > this.videoHeight * 10) {
            console.warn('Invalid Y position detected, using bottom:', constrainedY);
            constrainedY = this.videoHeight - 100;
        }
        
        // Constrain X position
        if (constrainedX - halfWidth < marginX) {
            constrainedX = marginX + halfWidth;
        } else if (constrainedX + halfWidth > this.videoWidth - marginX) {
            constrainedX = this.videoWidth - marginX - halfWidth;
        }
        
        // Constrain Y position
        if (constrainedY - halfHeight < marginY) {
            constrainedY = marginY + halfHeight;
        } else if (constrainedY + halfHeight > this.videoHeight - marginY) {
            constrainedY = this.videoHeight - marginY - halfHeight;
        }
        
        // Final safety check - ensure coordinates are within canvas bounds
        constrainedX = Math.max(halfWidth, Math.min(constrainedX, this.videoWidth - halfWidth));
        constrainedY = Math.max(halfHeight, Math.min(constrainedY, this.videoHeight - halfHeight));
        
        //console.log(`Constraint details: margins(${marginX.toFixed(1)}, ${marginY.toFixed(1)}), bounds(${halfWidth.toFixed(1)}, ${halfHeight.toFixed(1)}), final(${constrainedX.toFixed(1)}, ${constrainedY.toFixed(1)})`);
        
        return { x: constrainedX, y: constrainedY };
    }

    renderTelopForCharacter(characterId, telop) {
        if (!telop.ctx || !telop.textLines || telop.textLines.length === 0) return;
        
        const ctx = telop.ctx;
        const canvas = telop.canvas;
        
        // Get font settings for current character
        const fontSettings = this.getFontSettings(characterId);
        
        // Set font for measurement with text-aware fallback support
        const allText = telop.textLines.join(' ');
        const fontFamily = this.getFallbackFont(fontSettings.family, allText);
        ctx.font = `${fontSettings.style} ${fontSettings.size}px ${fontFamily}`;
        
        // Set text alignment from settings (default to center)
        const textAlign = fontSettings.align || 'center';
        ctx.textAlign = textAlign;
        ctx.textBaseline = 'middle';
        
        // デバッグ: フォント設定とフォント適用状況をテスト
        //console.log(`[${characterId}] Font settings:`, fontSettings);
        //console.log(`[${characterId}] Font family string:`, fontFamily);
        //console.log(`[${characterId}] Final ctx.font:`, ctx.font);
        this.testFontRendering(ctx, fontSettings.family, fontSettings.size);
        
        // Measure all lines to get maximum width
        let maxTextWidth = 0;
        telop.textLines.forEach(line => {
            const metrics = ctx.measureText(line);
            maxTextWidth = Math.max(maxTextWidth, metrics.width);
        });
        
        const textHeight = fontSettings.size;
        
        // Calculate line spacing from settings
        const lineSpacing = this._calculateLineSpacing(fontSettings, textHeight);
        
        const lineCount = telop.textLines.length;
        
        // Get projected character position
        const projectedPosition = this.getProjectedCharacterPosition(characterId);
        //console.log(`[${characterId}] Projected position:`, projectedPosition);
        
        // Apply position adjustment for multiple telops
        const adjustedPosition = this.adjustPositionForMultipleTelops(projectedPosition, characterId);
        //console.log(`[${characterId}] Adjusted position:`, adjustedPosition);
        
        // Apply margin constraints
        const constrainedPosition = this.constrainPosition(adjustedPosition, maxTextWidth, textHeight, lineCount);
        //console.log(`[${characterId}] Constrained position:`, constrainedPosition);
        //console.log(`[${characterId}] Canvas dimensions: ${this.videoWidth}x${this.videoHeight}`);
        
        const baseX = constrainedPosition.x;
        const y = constrainedPosition.y;
        const padding = 30;
        const bgWidth = maxTextWidth + padding * 2;
        const totalTextHeight = textHeight * lineCount + lineSpacing * (lineCount - 1);
        const bgHeight = totalTextHeight + padding;
        
        // Calculate text X position based on alignment
        let textX = baseX;
        let bgX = baseX - bgWidth / 2; // Default center background
        
        if (textAlign === 'left') {
            textX = baseX - maxTextWidth / 2 + padding;
            bgX = baseX - bgWidth / 2;
        } else if (textAlign === 'right') {
            textX = baseX + maxTextWidth / 2 - padding;
            bgX = baseX - bgWidth / 2;
        }
        // For 'center', use default values
        
        // Draw background
        ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
        ctx.lineWidth = 2;
        
        const bgY = y - bgHeight / 2;
        const borderRadius = 15;
        
        // Draw rounded rectangle background
        this._drawRoundedRect(ctx, bgX, bgY, bgWidth, bgHeight, borderRadius);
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
                ctx.strokeText(line, textX, lineY);
            }
            
            // Draw text
            ctx.fillStyle = fontSettings.color;
            ctx.fillText(line, textX, lineY);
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
            this._cleanupTelop(telop);
        }
        
        this.activeTelops.clear();
    }

    // Helper methods for consolidating duplicate logic
    _mapCharacterId(characterId) {
        // Map various character ID formats to scenario character keys
        const mappings = {
            'char_a': 'character_a',
            'char_b': 'character_b',
            'character_a': 'character_a',
            'character_b': 'character_b',
            'A': 'character_a',
            'B': 'character_b'
        };
        
        // Try direct match first if scenario data exists
        if (this.scenarioData?.characters?.[characterId]) {
            return characterId;
        }
        
        return mappings[characterId] || characterId;
    }

    _getDefaultFontSettings() {
        return {
            family: 'Arial',
            size: 24,
            style: 'normal',
            color: '#FFFFFF',
            border_color: '#000000',
            border_width: 2
        };
    }

    _mergeFontSettings(base, overrides) {
        return { ...base, ...overrides };
    }

    _calculateCanvasSettings() {
        const fov = this.camera.fov * Math.PI / 180;
        const distance = 1.0;
        const height = 2 * Math.tan(fov / 2) * distance;
        const width = height * (this.videoWidth / this.videoHeight);
        
        return { width, height, distance };
    }

    _createCanvasTexture() {
        const canvas = document.createElement('canvas');
        canvas.width = this.videoWidth;
        canvas.height = this.videoHeight;
        const ctx = canvas.getContext('2d');
        
        const texture = new THREE.CanvasTexture(canvas);
        texture.needsUpdate = true;
        
        return { canvas, ctx, texture };
    }

    _createTelopMaterial(texture) {
        return new THREE.MeshBasicMaterial({
            map: texture,
            transparent: true,
            opacity: 1.0,
            depthWrite: false,
            depthTest: false,
            side: THREE.FrontSide
        });
    }

    _cleanupTelop(telop) {
        if (telop.fadeTimeout) {
            clearTimeout(telop.fadeTimeout);
            telop.fadeTimeout = null;
        }
        
        if (telop.mesh) {
            this.scene.remove(telop.mesh);
        }
        
        // Dispose of resources
        if (telop.texture) {
            telop.texture.dispose();
        }
        if (telop.mesh?.material) {
            if (telop.mesh.material.map) {
                telop.mesh.material.map.dispose();
            }
            telop.mesh.material.dispose();
        }
        if (telop.mesh?.geometry) {
            telop.mesh.geometry.dispose();
        }
    }

    _clearTelopTimeout(telop) {
        if (telop.fadeTimeout) {
            clearTimeout(telop.fadeTimeout);
            telop.fadeTimeout = null;
        }
    }

    _setTelopVisibility(telop, isVisible, opacity = isVisible ? 1 : 0) {
        telop.targetOpacity = opacity;
        telop.isVisible = isVisible;
        if (isVisible) {
            telop.mesh.visible = true;
        }
    }

    _calculateLineSpacing(fontSettings, textHeight) {
        if (fontSettings.line_height !== undefined) {
            return (fontSettings.line_height - 1.0) * textHeight;
        } else if (fontSettings.line_spacing !== undefined) {
            return fontSettings.line_spacing;
        } else {
            return textHeight * 0.2; // Default: 20% of font size
        }
    }

    _drawRoundedRect(ctx, x, y, width, height, radius) {
        ctx.beginPath();
        ctx.moveTo(x + radius, y);
        ctx.lineTo(x + width - radius, y);
        ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
        ctx.lineTo(x + width, y + height - radius);
        ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
        ctx.lineTo(x + radius, y + height);
        ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
        ctx.lineTo(x, y + radius);
        ctx.quadraticCurveTo(x, y, x + radius, y);
        ctx.closePath();
    }

    _updateTelopCanvas(telop) {
        telop.canvas.width = this.videoWidth;
        telop.canvas.height = this.videoHeight;
        telop.texture.needsUpdate = true;
        
        // Recalculate mesh size for new aspect ratio
        const { width, height } = this._calculateCanvasSettings();
        
        // Update geometry
        telop.mesh.geometry.dispose();
        telop.mesh.geometry = new THREE.PlaneGeometry(width, height);
    }
}