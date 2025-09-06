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
                    if (row.pause_after) {
                        scene.duration = parseFloat(row.pause_after);
                    } else {
                        scene.duration = 0; // Default 0 seconds for nop command
                    }
                    break;
                    
                case 'talk':
                    if (row.target) scene.speaker = row.target;
                    if (row.text) {
                        // Handle escaped newlines and backslashes
                        scene.text = row.text.replace(/\\n/g, '\n');
                    }
                    if (row.animation) scene.animation = row.animation;
                    if (row.expression) scene.expression = row.expression;
                    if (row.font_type) scene.font_type = row.font_type;
                    
                    // Handle pause_after
                    if (row.pause_after) {
                        scene.pause_after = parseFloat(row.pause_after);
                    } else {
                        scene.pause_after = 0.5; // Default 0.5 seconds for talk command
                    }
                    break;
                    
                case 'talk_nowait':
                    if (row.target) scene.speaker = row.target;
                    if (row.text) {
                        // Handle escaped newlines and backslashes
                        scene.text = row.text.replace(/\\n/g, '\n');
                    }
                    if (row.animation) scene.animation = row.animation;
                    if (row.expression) scene.expression = row.expression;
                    if (row.font_type) scene.font_type = row.font_type;
                    
                    // Handle pause_after for timing-based transitions
                    scene.pause_after = row.pause_after ? parseFloat(row.pause_after) : 0;
                    break;
                    
                case 'camera':
                    scene.type = 'camera';
                    if (row.target) scene.camera_focus = row.target;
                    if (row.pause_after) {
                        scene.pause_after = parseFloat(row.pause_after);
                    }
                    break;
                    
                case 'media_add':
                    scene.type = 'media_add';
                    scene.media_type = row.target; // movie, image, text_0, text_1, text_2
                    if (row.text) scene.content = row.text;
                    if (row.scale) scene.scale = parseFloat(row.scale);
                    if (row.offset_x) scene.offset_x = parseFloat(row.offset_x);
                    if (row.offset_y) scene.offset_y = parseFloat(row.offset_y);
                    if (row.font_type) scene.font_type = row.font_type;
                    break;
                    
                case 'media_del':
                    scene.type = 'media_del';
                    scene.media_type = row.target; // movie, image, text_0, text_1, text_2
                    break;
                    
                case 'media_clear':
                    scene.type = 'media_clear';
                    break;
                    
                case 'sound':
                    scene.type = 'sound';
                    if (row.text) scene.sound_file = row.text; // Sound file path specified in text column
                    scene.volume_scale = row.scale ? parseFloat(row.scale) : 0.5; // Default volume: 0.5 (50%)
                    scene.pause_after = row.pause_after ? parseFloat(row.pause_after) : 0;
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