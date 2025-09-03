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
    addTextDisplay(text, options = {}) {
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
        
        console.log('Available font types:', this.initialSettings ? Object.keys(this.initialSettings.font_types || {}) : 'No initial settings');
        console.log('Looking for font type:', fontType);
        
        if (this.initialSettings && this.initialSettings.font_types && this.initialSettings.font_types[fontType]) {
            fontSettings = { ...fontSettings, ...this.initialSettings.font_types[fontType] };
            console.log('Found font type settings:', this.initialSettings.font_types[fontType]);
        } else {
            console.warn('Font type not found, using default settings');
        }
        
        console.log('Font settings for type:', fontType, fontSettings);
        console.log('Font size extracted:', fontSettings.size, 'Expected scale:', fontSettings.size / 48);
        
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
        
        // Set font and measure text
        const font = `${fontSettings.size}px ${fontSettings.family}`;
        context.font = font;
        console.log('Canvas font string:', font);
        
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
        
        const lineHeight = actualFontHeight * 1.3; // Add some line spacing based on actual font height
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
        context.textAlign = 'left';
        context.textBaseline = 'top';
        
        // Draw each line with border and fill
        lines.forEach((line, index) => {
            // Since textBaseline is 'top', y coordinate is the top of the text
            const y = padding + (index * lineHeight);
            
            // Draw border/outline if specified
            if (fontSettings.border_width > 0) {
                context.strokeStyle = fontSettings.border_color;
                context.lineWidth = fontSettings.border_width * 2; // Double for better visibility
                context.lineJoin = 'round';
                context.miterLimit = 2;
                context.strokeText(line, padding, y);
            }
            
            // Draw main text
            context.fillStyle = fontSettings.color;
            context.fillText(line, padding, y);
        });
        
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
        
        console.log('Plane dimensions:', planeWidth, 'x', planeHeight, 'targetDensity:', targetPixelsPerUnit, 'fontSize:', fontSettings.size);
        console.log('Canvas to plane ratio - Width:', canvas.width / planeWidth, 'Height:', canvas.height / planeHeight);
        console.log('Text content length:', processedText.length, 'lines:', lines.length);
        console.log('Pixel density (pixels per 3D unit):', canvas.width / planeWidth, 'x', canvas.height / planeHeight);
        
        const geometry = new THREE.PlaneGeometry(planeWidth, planeHeight);
        const mesh = new THREE.Mesh(geometry, material);
        
        // Set position
        mesh.position.copy(this.basePosition);
        mesh.position.x += offsetX;
        mesh.position.y += offsetY;
        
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
        
        this.textDisplays.set(textId, displayInfo);
        console.log(`Added text display: ${textId}`, fontSettings);
        
        return textId;
    }
    
    removeTextDisplay(textId) {
        const display = this.textDisplays.get(textId);
        if (display) {
            this.scene.remove(display.mesh);
            display.mesh.geometry.dispose();
            display.mesh.material.dispose();
            if (display.mesh.material.map) {
                display.mesh.material.map.dispose();
            }
            this.textDisplays.delete(textId);
            console.log(`Removed text display: ${textId}`);
            return true;
        }
        return false;
    }
    
    // Image display methods
    addImageDisplay(imageFile, options = {}) {
        if (this.imageDisplay) {
            this.removeImageDisplay();
        }
        
        console.log('addImageDisplay called with:', imageFile, options);
        console.log('File type:', imageFile?.type);
        console.log('File size:', imageFile?.size);
        console.log('File name:', imageFile?.name);
        
        const {
            scale = 1.0,
            offsetX = 0,
            offsetY = 0
        } = options;
        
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
                
                const planeWidth = (originalWidth / targetPixelsPerUnit) * scale;
                const planeHeight = (originalHeight / targetPixelsPerUnit) * scale;
                
                console.log('Image dimensions:', originalWidth, 'x', originalHeight);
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
        
        console.log('addVideoDisplay called with:', videoFile, options);
        console.log('File type:', videoFile?.type);
        console.log('File size:', videoFile?.size);
        console.log('File name:', videoFile?.name);
        
        const {
            scale = 1.0,
            offsetX = 0,
            offsetY = 0,
            autoplay = false,
            loop = false
        } = options;
        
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
        // Clear all text displays
        const textIds = Array.from(this.textDisplays.keys());
        textIds.forEach(id => this.removeTextDisplay(id));
        
        // Clear image and video
        this.removeImageDisplay();
        this.removeVideoDisplay();
    }
}