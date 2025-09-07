import * as THREE from 'three';

// 3D Media Display System
export class MediaDisplaySystem {
    constructor(scene, renderer, initialSettings = null) {
        this.scene = scene;
        this.renderer = renderer;
        this.initialSettings = initialSettings;
        
        // Base position (center point, slightly above center, in front of background)
        this.basePosition = new THREE.Vector3(0, 1.0, -8.95);
        
        // Media containers
        this.textDisplays = new Map(); // Max 3 text displays
        this.imageDisplay = null; // Max 1 image
        this.videoDisplay = null; // Max 1 video
        
        // Counters
        this.textCounter = 0;
        this.maxTexts = 3;
    }
    
    updateInitialSettings(initialSettings) {
        this.initialSettings = initialSettings;
    }

    /**
     * Wait for font to be ready before rendering
     * @param {string} fontFamily - Font family name
     * @param {number} fontSize - Font size
     */
    async ensureFontReady(fontFamily, fontSize) {
        try {
            console.log(`[MEDIA-FONT] Ensuring font readiness: ${fontFamily} ${fontSize}px`);
            
            // Wait for document fonts to be ready
            await document.fonts.ready;
            console.log(`[MEDIA-FONT] document.fonts.ready completed for ${fontFamily}`);
            
            // Check if font is available in document.fonts
            if (!document.fonts.check(`${fontSize}px "${fontFamily}"`)) {
                console.warn(`[MEDIA-FONT] Font ${fontFamily} not found in document.fonts at size ${fontSize}px`);
                
                // Try to load specific font-size combination
                if (document.fonts && document.fonts.load) {
                    await document.fonts.load(`${fontSize}px "${fontFamily}"`);
                    console.log(`[MEDIA-FONT] Attempted to load specific size: ${fontSize}px "${fontFamily}"`);
                }
            }
            
            // Clear canvas font cache for this specific font
            await this.clearCanvasFontCacheForFont(fontFamily, fontSize);
            
            // Verify font readiness with canvas measurement
            const isReady = await this.verifyFontReadinessWithCanvas(fontFamily, fontSize);
            
            if (isReady) {
                console.log(`[MEDIA-FONT] Font ${fontFamily} ${fontSize}px is ready for media display`);
                return true;
            } else {
                console.warn(`[MEDIA-FONT] Font ${fontFamily} ${fontSize}px may not be fully ready`);
                return false;
            }
        } catch (error) {
            console.error(`[MEDIA-FONT] Error ensuring font readiness for ${fontFamily}:`, error);
            return false;
        }
    }

    /**
     * Clear canvas font cache for a specific font
     * @param {string} fontFamily - Font family name
     * @param {number} fontSize - Font size
     */
    async clearCanvasFontCacheForFont(fontFamily, fontSize) {
        console.log(`[MEDIA-FONT] Clearing canvas cache for ${fontFamily} ${fontSize}px`);
        
        // Create test canvas and force font measurements to refresh cache
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        
        const testTexts = ['テスト', 'あいうえお', '漢字', 'ABC123'];
        
        for (let i = 0; i < 3; i++) {
            for (const testText of testTexts) {
                ctx.font = `${fontSize}px "${fontFamily}", serif`;
                ctx.measureText(testText);
                ctx.font = `${fontSize}px serif`;
                ctx.measureText(testText);
            }
            await new Promise(resolve => setTimeout(resolve, 10));
        }
        
        console.log(`[MEDIA-FONT] Canvas cache clearing completed for ${fontFamily}`);
    }

    /**
     * Verify font readiness with canvas measurement
     * @param {string} fontFamily - Font family name
     * @param {number} fontSize - Font size
     */
    async verifyFontReadinessWithCanvas(fontFamily, fontSize) {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        
        const testText = 'あいうえお漢字テスト';
        
        // Test with custom font
        ctx.font = `${fontSize}px "${fontFamily}", serif`;
        const customWidth = ctx.measureText(testText).width;
        
        // Test with fallback
        ctx.font = `${fontSize}px serif`;
        const fallbackWidth = ctx.measureText(testText).width;
        
        const difference = Math.abs(customWidth - fallbackWidth);
        const threshold = 1.0; // Minimum difference to consider font loaded
        
        console.log(`[MEDIA-FONT] Font measurement test: custom=${customWidth.toFixed(2)}, fallback=${fallbackWidth.toFixed(2)}, diff=${difference.toFixed(2)}, threshold=${threshold}`);
        
        // Additional verification with document.fonts.check
        const documentCheck = document.fonts.check(`${fontSize}px "${fontFamily}"`);
        console.log(`[MEDIA-FONT] document.fonts.check result: ${documentCheck}`);
        
        return difference >= threshold && documentCheck;
    }

    /**
     * Test if font is actually ready for rendering
     * @param {string} fontFamily - Font family name  
     * @param {number} fontSize - Font size
     */
    testFontReadiness(fontFamily, fontSize) {
        // Simply return true - assume font is ready after loading
        // Character support checking removed as requested
        return true;
    }
    
    // Process text for escape sequences (same as telop system)
    processText(text) {
        if (!text) return text;
        
        // Handle escape sequences properly
        // Process \\ first (becomes literal \), then \n (becomes newline)
        // Once \\ is processed, the resulting \ should not be re-evaluated
        let processedText = text
            .replace(/\\\\/g, '\u0001')  // Replace \\ with placeholder (will become literal \)
            .replace(/\\n/g, '\n')       // Replace remaining \n with actual newline
            .replace(/\u0001/g, '\\');   // Restore \\ placeholder as literal backslash
        
        return processedText;
    }
    
    // Text display methods
    async addTextDisplay(text, options = {}) {
        if (this.textDisplays.size >= this.maxTexts) {
            console.warn('Maximum number of text displays reached');
            return null;
        }
        
        const {
            fontType = 'a',
            offsetX = 0,
            offsetY = 0
        } = options;
        
        // Get font settings from initial_setting.json
        let fontSettings = {
            family: 'Arial',
            size: 48,
            color: '#FFFFFF',
            border_color: '#000000',
            border_width: 2
        };
        
        if (this.initialSettings && this.initialSettings.font_types && this.initialSettings.font_types[fontType]) {
            fontSettings = { ...fontSettings, ...this.initialSettings.font_types[fontType] };
        }
        
        console.log(`[MEDIA-FONT] Font settings for type '${fontType}':`, fontSettings);
        
        // Wait for font to be ready
        console.log(`[MEDIA-FONT] Waiting for font to be ready: ${fontSettings.family} ${fontSettings.size}px`);
        await this.ensureFontReady(fontSettings.family, fontSettings.size);
        console.log(`[MEDIA-FONT] Font readiness check completed for: ${fontSettings.family}`);
        
        // Process text for escape sequences (same as telop system)
        const processedText = this.processText(text);
        
        // Extract text ID from options if provided, otherwise use counter
        let textId;
        if (options.textId) {
            textId = options.textId;
        } else {
            textId = `text_${++this.textCounter}`;
        }
        
        // Create canvas for text texture
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');
        
        // Use font directly without fallback processing  
        const font = `${fontSettings.size}px "${fontSettings.family}"`;
        console.log(`[MEDIA-FONT] Setting canvas font: ${font}`);
        context.font = font;
        console.log(`[MEDIA-FONT] Canvas font set to:`, context.font);
        
        // Split processed text into lines
        const lines = processedText.split('\n');
        
        // Measure all lines to get maximum width and calculate proper height
        let maxWidth = 0;
        let actualFontHeight = fontSettings.size;
        
        lines.forEach(line => {
            const metrics = context.measureText(line);
            maxWidth = Math.max(maxWidth, metrics.width);
            
            // Get more accurate font height if available
            if (metrics.fontBoundingBoxAscent !== undefined && metrics.fontBoundingBoxDescent !== undefined) {
                actualFontHeight = Math.max(actualFontHeight, metrics.fontBoundingBoxAscent + metrics.fontBoundingBoxDescent);
            }
        });
        
        // Calculate line height from settings or use default
        let lineHeight;
        if (fontSettings.line_height !== undefined) {
            // line_height is a multiplier (e.g., 1.5 means 1.5x font size)
            lineHeight = fontSettings.line_height * actualFontHeight;
        } else if (fontSettings.line_spacing !== undefined) {
            // line_spacing is direct spacing in pixels - add to font height
            lineHeight = actualFontHeight + fontSettings.line_spacing;
        } else {
            // Default: 30% extra spacing (1.3x font height)
            lineHeight = actualFontHeight * 1.3;
        }
        
        // Calculate total height properly - last line doesn't need full line height
        const totalHeight = (lines.length - 1) * lineHeight + actualFontHeight;
        
        // Set canvas size with padding (account for border and multiple lines)
        // Use larger padding to ensure text doesn't get clipped
        const padding = Math.max(fontSettings.size * 0.3, fontSettings.border_width * 2);
        canvas.width = maxWidth + padding * 2;
        canvas.height = totalHeight + padding * 2;
        
        console.log('Canvas dimensions:', canvas.width, 'x', canvas.height, 'padding:', padding, 'lines:', lines.length);
        
        // Clear canvas and set high quality rendering
        context.clearRect(0, 0, canvas.width, canvas.height);
        context.imageSmoothingEnabled = true;
        context.imageSmoothingQuality = 'high';
        
        // Set font again after canvas resize
        context.font = font;
        
        // Set text alignment from settings (default to center)
        const textAlign = fontSettings.align || 'center';
        context.textAlign = textAlign;
        context.textBaseline = 'top';
        
        // Calculate X position based on alignment
        let textX;
        if (textAlign === 'left') {
            textX = padding;
        } else if (textAlign === 'right') {
            textX = canvas.width - padding;
        } else { // center
            textX = canvas.width / 2;
        }
        
        // Draw each line with border and fill
        console.log(`[MEDIA-FONT] Drawing text lines with font: ${context.font}, align: ${textAlign}, x: ${textX}`);
        lines.forEach((line, index) => {
            // Since textBaseline is 'top', y coordinate is the top of the text
            const y = padding + (index * lineHeight);
            
            console.log(`[MEDIA-FONT] Drawing line ${index}: "${line}" at x=${textX}, y=${y}`);
            
            // Draw border/outline if specified
            if (fontSettings.border_width > 0) {
                context.strokeStyle = fontSettings.border_color;
                context.lineWidth = fontSettings.border_width * 2; // Double for better visibility
                context.lineJoin = 'round';
                context.miterLimit = 2;
                context.strokeText(line, textX, y);
                console.log(`[MEDIA-FONT] Drew border with color: ${fontSettings.border_color}, width: ${fontSettings.border_width * 2}`);
            }
            
            // Draw main text
            context.fillStyle = fontSettings.color;
            context.fillText(line, textX, y);
            console.log(`[MEDIA-FONT] Drew text with color: ${fontSettings.color}`);
        });
        console.log(`[MEDIA-FONT] Text drawing completed. Canvas dimensions: ${canvas.width}x${canvas.height}`);
        
        // Create texture and material
        const texture = new THREE.CanvasTexture(canvas);
        texture.needsUpdate = true;
        texture.generateMipmaps = false;
        texture.minFilter = THREE.LinearFilter;
        texture.magFilter = THREE.LinearFilter;
        
        const material = new THREE.MeshBasicMaterial({
            map: texture,
            transparent: true,
            side: THREE.DoubleSide,
            alphaTest: 0.001
        });
        
        // Create plane geometry - maintain consistent pixel density
        const aspectRatio = canvas.width / canvas.height;
        
        // Target consistent pixel density regardless of text content
        const targetPixelsPerUnit = 100; // Fixed pixel density
        
        // Calculate plane dimensions based on canvas size and target density
        const planeWidth = canvas.width / targetPixelsPerUnit;
        const planeHeight = canvas.height / targetPixelsPerUnit;
        
        console.log('Canvas to plane ratio - Width:', canvas.width / planeWidth, 'Height:', canvas.height / planeHeight);
        console.log('Text content length:', processedText.length, 'lines:', lines.length);
        console.log('Pixel density (pixels per 3D unit):', canvas.width / planeWidth, 'x', canvas.height / planeHeight);
        
        const geometry = new THREE.PlaneGeometry(planeWidth, planeHeight);
        const mesh = new THREE.Mesh(geometry, material);
        
        // Set position
        mesh.position.copy(this.basePosition);
        mesh.position.x += offsetX;
        mesh.position.y += offsetY;
        mesh.position.z += 0.02 * this.textCounter; // Slightly in front based on ID to prevent z-fighting

        console.log('Final position:', mesh.position.x, mesh.position.y, mesh.position.z);
        console.log('Offset applied - X:', offsetX, 'Y:', offsetY);
        
        // Add to scene
        this.scene.add(mesh);
        
        // Store display info
        const displayInfo = {
            id: textId,
            type: 'text',
            mesh: mesh,
            text: text,
            processedText: processedText,
            options: options,
            fontSettings: fontSettings
        };
        
        console.log(`[MEDIA-FONT] Text display created with ID: ${textId}`);
        console.log(`[MEDIA-FONT] Final font settings applied:`, fontSettings);
        console.log(`[MEDIA-FONT] Canvas font string used:`, font);
        
        this.textDisplays.set(textId, displayInfo);
        
        return textId;
    }
    
    removeTextDisplay(textId) {
        console.log(`removeTextDisplay called with ID: ${textId}`);
        console.log(`Available text displays:`, Array.from(this.textDisplays.keys()));
        
        const display = this.textDisplays.get(textId);
        if (display) {
            console.log(`Found text display to remove:`, display);
            this.scene.remove(display.mesh);
            display.mesh.geometry.dispose();
            display.mesh.material.dispose();
            if (display.mesh.material.map) {
                display.mesh.material.map.dispose();
            }
            this.textDisplays.delete(textId);
            console.log(`Successfully removed text display: ${textId}`);
            return true;
        } else {
            console.warn(`Text display with ID ${textId} not found for removal`);
            return false;
        }
    }
    
    // Image display methods
    addImageDisplay(imageFile, options = {}) {
        if (this.imageDisplay) {
            this.removeImageDisplay();
        }
        
        this._logFileInfo(imageFile, 'addImageDisplay');
        const extractedOptions = this._extractMediaOptions(options);
        
        return new Promise((resolve, reject) => {
            const loader = new THREE.TextureLoader();
            
            // Create URL from the file blob
            let url;
            try {
                url = URL.createObjectURL(imageFile);
                console.log('Created image URL:', url);
            } catch (error) {
                console.error('Error creating image URL:', error);
                reject(error);
                return;
            }
            
            loader.load(url, (texture) => {
                // Create material
                const material = new THREE.MeshBasicMaterial({
                    map: texture,
                    transparent: true,
                    side: THREE.DoubleSide
                });
                
                // Create geometry maintaining aspect ratio
                // Calculate dimensions based on original image size and consistent pixel density
                const originalWidth = texture.image.width;
                const originalHeight = texture.image.height;
                const targetPixelsPerUnit = 100; // Same as text displays
                
                const planeWidth = (originalWidth / targetPixelsPerUnit) * extractedOptions.scale;
                const planeHeight = (originalHeight / targetPixelsPerUnit) * extractedOptions.scale;
                
                console.log('Image dimensions:', originalWidth, 'x', originalHeight);
                console.log('Plane dimensions:', planeWidth, 'x', planeHeight, 'scale:', extractedOptions.scale);
                console.log('Pixel density:', originalWidth / planeWidth, 'x', originalHeight / planeHeight);
                
                const geometry = new THREE.PlaneGeometry(planeWidth, planeHeight);
                const mesh = new THREE.Mesh(geometry, material);
                
                // Set position
                mesh.position.copy(this.basePosition);
                mesh.position.x += offsetX;
                mesh.position.y += offsetY;
                
                // Add to scene
                this.scene.add(mesh);
                
                // Store display info
                this.imageDisplay = {
                    type: 'image',
                    mesh: mesh,
                    fileName: imageFile.name,
                    options: options
                };
                
                console.log(`Added image display: ${imageFile.name}`);
                URL.revokeObjectURL(url);
                resolve('image_display');
                
            }, undefined, (error) => {
                console.error('Error loading image:', error);
                URL.revokeObjectURL(url);
                reject(error);
            });
        });
    }
    
    // Image display from blob (for scenario loading)
    addImageDisplayFromBlob(imageBlob, options = {}) {
        if (this.imageDisplay) {
            this.removeImageDisplay();
        }
        
        this._logBlobInfo(imageBlob, 'addImageDisplayFromBlob');
        const extractedOptions = this._extractMediaOptions(options);
        const { scale, offsetX, offsetY } = extractedOptions;
        
        return new Promise((resolve, reject) => {
            const loader = new THREE.TextureLoader();
            
            // Create URL from the blob
            let url;
            try {
                url = URL.createObjectURL(imageBlob);
                console.log('Created image URL from blob:', url);
            } catch (error) {
                console.error('Error creating image URL from blob:', error);
                reject(error);
                return;
            }
            
            loader.load(url, (texture) => {
                // Create material
                const material = new THREE.MeshBasicMaterial({
                    map: texture,
                    transparent: true,
                    side: THREE.DoubleSide
                });
                
                // Create geometry maintaining aspect ratio
                // Calculate dimensions based on original image size and consistent pixel density
                const originalWidth = texture.image.width;
                const originalHeight = texture.image.height;
                const targetPixelsPerUnit = 100; // Same as text displays
                
                const planeWidth = (originalWidth / targetPixelsPerUnit) * scale;
                const planeHeight = (originalHeight / targetPixelsPerUnit) * scale;
                
                console.log('Image dimensions from blob:', originalWidth, 'x', originalHeight);
                console.log('Plane size from blob:', planeWidth, 'x', planeHeight);
                
                const geometry = new THREE.PlaneGeometry(planeWidth, planeHeight);
                const mesh = new THREE.Mesh(geometry, material);
                
                // Set position using basePosition
                mesh.position.copy(this.basePosition);
                mesh.position.x += offsetX;
                mesh.position.y += offsetY;
                
                this.imageDisplay = {
                    mesh: mesh,
                    fileName: 'scenario-image', // Generic name for scenario images
                    originalWidth: originalWidth,
                    originalHeight: originalHeight
                };
                
                this.scene.add(mesh);
                URL.revokeObjectURL(url);
                resolve(true);
                
                console.log('Image display from blob created successfully');
            }, undefined, (error) => {
                console.error('Error loading image texture from blob:', error);
                URL.revokeObjectURL(url);
                reject(error);
            });
        });
    }
    
    removeImageDisplay() {
        if (this.imageDisplay) {
            this.scene.remove(this.imageDisplay.mesh);
            this.imageDisplay.mesh.geometry.dispose();
            this.imageDisplay.mesh.material.dispose();
            if (this.imageDisplay.mesh.material.map) {
                this.imageDisplay.mesh.material.map.dispose();
            }
            console.log(`Removed image display: ${this.imageDisplay.fileName}`);
            this.imageDisplay = null;
            return true;
        }
        return false;
    }
    
    // Video display methods
    addVideoDisplay(videoFile, options = {}) {
        if (this.videoDisplay) {
            this.removeVideoDisplay();
        }
        
        this._logFileInfo(videoFile, 'addVideoDisplay');
        const extractedOptions = this._extractMediaOptions(options, true);
        const { scale, offsetX, offsetY } = extractedOptions;
        
        return new Promise((resolve, reject) => {
            // Create video element
            const video = document.createElement('video');
            
            // Create URL from the file blob
            let url;
            try {
                url = URL.createObjectURL(videoFile);
                console.log('Created video URL:', url);
                video.src = url;
            } catch (error) {
                console.error('Error creating video URL:', error);
                reject(error);
                return;
            }
            
            video.crossOrigin = 'anonymous';
            video.loop = loop;
            video.muted = false; // Allow audio
            
            video.addEventListener('loadedmetadata', () => {
                // Create video texture
                const texture = new THREE.VideoTexture(video);
                texture.needsUpdate = true;
                
                // Create material
                const material = new THREE.MeshBasicMaterial({
                    map: texture,
                    transparent: true,
                    side: THREE.DoubleSide
                });
                
                // Create geometry maintaining aspect ratio
                // Calculate dimensions based on original video size and consistent pixel density
                const originalWidth = video.videoWidth;
                const originalHeight = video.videoHeight;
                const targetPixelsPerUnit = 100; // Same as text displays
                
                const planeWidth = (originalWidth / targetPixelsPerUnit) * scale;
                const planeHeight = (originalHeight / targetPixelsPerUnit) * scale;
                
                console.log('Video dimensions:', originalWidth, 'x', originalHeight);
                console.log('Plane dimensions:', planeWidth, 'x', planeHeight, 'scale:', scale);
                console.log('Pixel density:', originalWidth / planeWidth, 'x', originalHeight / planeHeight);
                
                const geometry = new THREE.PlaneGeometry(planeWidth, planeHeight);
                const mesh = new THREE.Mesh(geometry, material);
                
                // Set position
                mesh.position.copy(this.basePosition);
                mesh.position.x += offsetX;
                mesh.position.y += offsetY;
                
                // Add to scene
                this.scene.add(mesh);
                
                // Store display info
                this.videoDisplay = {
                    type: 'video',
                    mesh: mesh,
                    video: video,
                    fileName: videoFile.name,
                    options: options
                };
                
                if (autoplay) {
                    video.play().catch(console.error);
                }
                
                console.log(`Added video display: ${videoFile.name}`);
                resolve('video_display');
                
            });
            
            video.addEventListener('error', (error) => {
                console.error('Error loading video:', error);
                URL.revokeObjectURL(video.src);
                reject(error);
            });
        });
    }
    
    // Video display from blob (for scenario loading)
    addVideoDisplayFromBlob(videoBlob, options = {}) {
        if (this.videoDisplay) {
            this.removeVideoDisplay();
        }
        
        this._logBlobInfo(videoBlob, 'addVideoDisplayFromBlob');
        const extractedOptions = this._extractMediaOptions(options, true);
        const { scale, offsetX, offsetY } = extractedOptions;
        
        return new Promise((resolve, reject) => {
            // Create video element
            const video = document.createElement('video');
            
            // Create URL from the blob
            let url;
            try {
                url = URL.createObjectURL(videoBlob);
                console.log('Created video URL from blob:', url);
                video.src = url;
            } catch (error) {
                console.error('Error creating video URL from blob:', error);
                reject(error);
                return;
            }
            
            video.crossOrigin = 'anonymous';
            video.loop = loop;
            video.muted = false; // Allow audio
            
            video.addEventListener('loadedmetadata', () => {
                // Create video texture
                const videoTexture = new THREE.VideoTexture(video);
                videoTexture.colorSpace = THREE.SRGBColorSpace;
                
                // Create material
                const material = new THREE.MeshBasicMaterial({
                    map: videoTexture,
                    transparent: false,
                    side: THREE.DoubleSide
                });
                
                // Create geometry maintaining aspect ratio
                // Calculate dimensions based on video size and consistent pixel density
                const originalWidth = video.videoWidth;
                const originalHeight = video.videoHeight;
                const targetPixelsPerUnit = 100; // Same as image displays
                
                const planeWidth = (originalWidth / targetPixelsPerUnit) * scale;
                const planeHeight = (originalHeight / targetPixelsPerUnit) * scale;
                
                console.log('Video dimensions from blob:', originalWidth, 'x', originalHeight);
                console.log('Plane size from blob:', planeWidth, 'x', planeHeight);
                
                const geometry = new THREE.PlaneGeometry(planeWidth, planeHeight);
                const mesh = new THREE.Mesh(geometry, material);
                
                // Set position using basePosition
                mesh.position.copy(this.basePosition);
                mesh.position.x += offsetX;
                mesh.position.y += offsetY;
                
                this.videoDisplay = {
                    mesh: mesh,
                    video: video,
                    texture: videoTexture,
                    fileName: 'scenario-video', // Generic name for scenario videos
                    originalWidth: originalWidth,
                    originalHeight: originalHeight
                };
                
                this.scene.add(mesh);
                
                // Auto-play if specified
                if (autoplay) {
                    video.play().catch(error => {
                        console.warn('Auto-play failed (expected in some browsers):', error);
                    });
                }
                
                resolve(true);
                console.log('Video display from blob created successfully');
            });
            
            video.addEventListener('error', (error) => {
                console.error('Error loading video from blob:', error);
                URL.revokeObjectURL(url);
                reject(error);
            });
        });
    }
    
    removeVideoDisplay() {
        if (this.videoDisplay) {
            // Stop video
            if (this.videoDisplay.video) {
                this.videoDisplay.video.pause();
                URL.revokeObjectURL(this.videoDisplay.video.src);
            }
            
            // Remove from scene
            this.scene.remove(this.videoDisplay.mesh);
            this.videoDisplay.mesh.geometry.dispose();
            this.videoDisplay.mesh.material.dispose();
            if (this.videoDisplay.mesh.material.map) {
                this.videoDisplay.mesh.material.map.dispose();
            }
            
            console.log(`Removed video display: ${this.videoDisplay.fileName}`);
            this.videoDisplay = null;
            return true;
        }
        return false;
    }
    
    // Video control methods
    playVideo() {
        if (this.videoDisplay && this.videoDisplay.video) {
            return this.videoDisplay.video.play();
        }
    }
    
    pauseVideo() {
        if (this.videoDisplay && this.videoDisplay.video) {
            this.videoDisplay.video.pause();
        }
    }
    
    stopVideo() {
        if (this.videoDisplay && this.videoDisplay.video) {
            this.videoDisplay.video.pause();
            this.videoDisplay.video.currentTime = 0;
        }
    }
    
    // Management methods
    getAllDisplays() {
        const displays = [];
        
        // Add text displays
        this.textDisplays.forEach((display, id) => {
            displays.push({
                id: id,
                type: 'text',
                content: display.text
            });
        });
        
        // Add image display
        if (this.imageDisplay) {
            displays.push({
                id: 'image_display',
                type: 'image',
                content: this.imageDisplay.fileName
            });
        }
        
        // Add video display
        if (this.videoDisplay) {
            displays.push({
                id: 'video_display',
                type: 'video',
                content: this.videoDisplay.fileName
            });
        }
        
        return displays;
    }
    
    removeDisplay(id) {
        if (id === 'image_display') {
            return this.removeImageDisplay();
        } else if (id === 'video_display') {
            return this.removeVideoDisplay();
        } else if (this.textDisplays.has(id)) {
            return this.removeTextDisplay(id);
        }
        return false;
    }
    
    clearAll() {
        console.log('MediaDisplaySystem.clearAll() - Resetting all media: movie, image, text_0, text_1, text_2');
        
        // Clear all text displays (text_0, text_1, text_2)
        const textIds = Array.from(this.textDisplays.keys());
        console.log('Clearing text displays:', textIds);
        textIds.forEach(id => this.removeTextDisplay(id));
        
        // Clear image and video (movie)
        const imageRemoved = this.removeImageDisplay();
        const videoRemoved = this.removeVideoDisplay();
        
        console.log('All media reset complete - Text displays:', textIds.length, 'Image removed:', imageRemoved, 'Video/Movie removed:', videoRemoved);
    }

    // Helper methods to reduce code duplication
    _extractMediaOptions(options, includeVideo = false) {
        const baseOptions = {
            scale: options.scale || 1.0,
            offsetX: options.offsetX || 0,
            offsetY: options.offsetY || 0
        };
        
        if (includeVideo) {
            baseOptions.autoplay = options.autoplay || false;
            baseOptions.loop = options.loop || false;
        }
        
        return baseOptions;
    }

    _logFileInfo(file, methodName) {
        console.log(`${methodName} called with:`, file);
        if (file?.type) console.log('File type:', file.type);
        if (file?.size) console.log('File size:', file.size);  
        if (file?.name) console.log('File name:', file.name);
    }

    _logBlobInfo(blob, methodName) {
        console.log(`${methodName} called with:`, blob);
    }

    _calculateDisplayPosition(offsetX, offsetY) {
        return new THREE.Vector3(
            this.basePosition.x + offsetX,
            this.basePosition.y + offsetY,
            this.basePosition.z
        );
    }

    _createDisplayMesh(geometry, material) {
        const mesh = new THREE.Mesh(geometry, material);
        this.scene.add(mesh);
        return mesh;
    }

    _disposeDisplay(display) {
        if (!display) return;
        
        if (display.mesh) {
            this.scene.remove(display.mesh);
            if (display.mesh.geometry) display.mesh.geometry.dispose();
            if (display.mesh.material) {
                if (display.mesh.material.map) display.mesh.material.map.dispose();
                display.mesh.material.dispose();
            }
        }
        
        if (display.video && display.video.src) {
            display.video.pause();
            URL.revokeObjectURL(display.video.src);
        }
    }
}