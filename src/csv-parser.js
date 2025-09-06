// CSV Scenario Parser
export class CSVParser {
    static parse(csvText) {
        const lines = csvText.trim().split('\n');
        if (lines.length < 2) {
            throw new Error('CSV must have at least a header row and one data row');
        }
        
        // Parse header
        const headers = lines[0].split(',').map(h => h.trim());
        const expectedHeaders = ['command', 'target', 'scale', 'offset_x', 'offset_y', 'font_type', 'text', 'pause_after', 'animation', 'expression'];
        
        // Validate headers
        for (const header of expectedHeaders) {
            if (!headers.includes(header)) {
                throw new Error(`Missing required header: ${header}`);
            }
        }
        
        const scenes = [];
        let currentTarget = null;
        
        for (let i = 1; i < lines.length; i++) {
            const line = lines[i].trim();
            if (!line) continue; // Skip empty lines
            
            // Parse CSV line (handle quoted fields with commas and newlines)
            const fields = CSVParser._parseCSVLine(line);
            if (fields.length !== headers.length) {
                console.warn(`Line ${i + 1} has ${fields.length} fields, expected ${headers.length}. Skipping.`);
                continue;
            }
            
            const row = {};
            headers.forEach((header, index) => {
                row[header] = fields[index].trim();
            });
            
            // Handle target inheritance for talk and talk_nowait commands
            if ((row.command === 'talk' || row.command === 'talk_nowait') && row.target === '') {
                row.target = currentTarget;
            } else if (row.target) {
                currentTarget = row.target;
            }
            
            // Build scene object based on command
            const scene = {
                command: row.command || 'talk' // Default to talk for backward compatibility
            };
            
            switch (row.command) {
                case 'nop':
                    scene.type = 'wait';
                    scene.duration = this._parseFloatOrDefault(row.pause_after, 0);
                    break;
                    
                case 'talk':
                    this._buildTalkScene(scene, row, 0.5);
                    break;
                    
                case 'talk_nowait':
                    this._buildTalkScene(scene, row, 0);
                    break;
                    
                case 'camera':
                    scene.type = 'camera';
                    this._setIfExists(scene, 'camera_focus', row.target);
                    this._setPauseAfter(scene, row.pause_after);
                    break;
                    
                case 'media_add':
                    scene.type = 'media_add';
                    scene.media_type = row.target; // movie, image, text_0, text_1, text_2
                    this._setIfExists(scene, 'content', row.text);
                    this._setFloatIfExists(scene, 'scale', row.scale);
                    this._setFloatIfExists(scene, 'offset_x', row.offset_x);
                    this._setFloatIfExists(scene, 'offset_y', row.offset_y);
                    this._setIfExists(scene, 'font_type', row.font_type);
                    break;
                    
                case 'media_del':
                    scene.type = 'media_del';
                    scene.media_type = row.target;
                    break;
                    
                case 'media_clear':
                    scene.type = 'media_clear';
                    break;
                    
                case 'sound':
                    scene.type = 'sound';
                    this._setIfExists(scene, 'sound_file', row.text);
                    scene.volume_scale = this._parseFloatOrDefault(row.scale, 0.5);
                    scene.pause_after = this._parseFloatOrDefault(row.pause_after, 0);
                    break;
                    
                default:
                    console.warn(`Unknown command: ${row.command} at line ${i + 1}`);
                    continue;
            }
            
            scenes.push(scene);
        }
        
        return {
            title: 'CSV Scenario',
            description: 'Scenario loaded from CSV file',
            scenes: scenes
        };
    }
    
    // Helper methods for reducing code duplication
    static _buildTalkScene(scene, row, defaultPauseAfter) {
        this._setIfExists(scene, 'speaker', row.target);
        if (row.text) {
            scene.text = this._processText(row.text);
        }
        this._setIfExists(scene, 'animation', row.animation);
        this._setIfExists(scene, 'expression', row.expression);
        this._setIfExists(scene, 'font_type', row.font_type);
        scene.pause_after = this._parseFloatOrDefault(row.pause_after, defaultPauseAfter);
    }
    
    static _processText(text) {
        return text.replace(/\\n/g, '\n');
    }
    
    static _setIfExists(target, key, value) {
        if (value) {
            target[key] = value;
        }
    }
    
    static _setFloatIfExists(target, key, value) {
        if (value) {
            target[key] = parseFloat(value);
        }
    }
    
    static _parseFloatOrDefault(value, defaultValue) {
        return value ? parseFloat(value) : defaultValue;
    }
    
    static _setPauseAfter(scene, pauseAfterValue) {
        if (pauseAfterValue) {
            scene.pause_after = parseFloat(pauseAfterValue);
        }
    }
    
    static _parseCSVLine(line) {
        const fields = [];
        let current = '';
        let inQuotes = false;
        let i = 0;
        
        while (i < line.length) {
            const char = line[i];
            
            if (char === '"') {
                if (inQuotes && i + 1 < line.length && line[i + 1] === '"') {
                    // Escaped quote
                    current += '"';
                    i += 2;
                } else {
                    // Toggle quote mode
                    inQuotes = !inQuotes;
                    i++;
                }
            } else if (char === ',' && !inQuotes) {
                // Field separator
                fields.push(current);
                current = '';
                i++;
            } else {
                current += char;
                i++;
            }
        }
        
        // Add the last field
        fields.push(current);
        
        return fields;
    }
}