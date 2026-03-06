require('dotenv').config();
const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// Configuration
const API_KEY = process.env.API_KEY || 'default-secret-key-change-in-production';
const REQUIRE_AUTH = process.env.REQUIRE_AUTH !== 'false'; // Default true

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static('.')); // Serve static files including HTML

// Authentication middleware for API endpoints
const authenticate = (req, res, next) => {
    // Skip authentication for public endpoints
    const publicEndpoints = ['/', '/dashboard.html', '/incubator-dashboard.html'];
    if (publicEndpoints.includes(req.path)) {
        return next();
    }
    
    // Skip authentication if disabled
    if (!REQUIRE_AUTH) {
        return next();
    }
    
    // Check API key
    const apiKey = req.headers['x-api-key'] || req.query.apiKey;
    
    if (!apiKey || apiKey !== API_KEY) {
        return res.status(401).json({ 
            success: false, 
            error: 'Unauthorized: Invalid or missing API key' 
        });
    }
    
    next();
};

// Apply authentication to all API routes
app.use('/api', authenticate);

// Data storage paths
const DATA_FILE = path.join(__dirname, 'incubator-data.json');
const SETTINGS_FILE = path.join(__dirname, 'incubator-settings.json');

// Initialize data files if they don't exist
function initDataFiles() {
    if (!fs.existsSync(DATA_FILE)) {
        fs.writeFileSync(DATA_FILE, JSON.stringify({ logs: [], lastUpdate: null }));
    }
    if (!fs.existsSync(SETTINGS_FILE)) {
        fs.writeFileSync(SETTINGS_FILE, JSON.stringify({
            turnsPerDay: 4,
            turningHours: 12,
            turnInterval: 3,
            turnsToday: 0
        }));
    }
}

initDataFiles();

// API Routes

// Receive sensor data from ESP32
app.post('/api/sensor-data', (req, res) => {
    try {
        const { temperature, humidity, timestamp, turningStatus, turnsToday } = req.body;
        
        // Input validation
        if (temperature === undefined || humidity === undefined) {
            return res.status(400).json({ 
                success: false, 
                error: 'Temperature and humidity are required' 
            });
        }
        
        const tempNum = parseFloat(temperature);
        const humNum = parseFloat(humidity);
        
        if (isNaN(tempNum) || isNaN(humNum)) {
            return res.status(400).json({ 
                success: false, 
                error: 'Temperature and humidity must be valid numbers' 
            });
        }
        
        // Validate reasonable ranges for egg incubation
        if (tempNum < -20 || tempNum > 100) { // -20°C to 100°C reasonable range
            return res.status(400).json({ 
                success: false, 
                error: 'Temperature out of reasonable range (-20°C to 100°C)' 
            });
        }
        
        if (humNum < 0 || humNum > 100) {
            return res.status(400).json({ 
                success: false, 
                error: 'Humidity must be between 0% and 100%' 
            });
        }
        
        // Validate timestamp if provided
        let validatedTimestamp = timestamp;
        if (timestamp) {
            const date = new Date(timestamp);
            if (isNaN(date.getTime())) {
                validatedTimestamp = new Date().toISOString();
            }
        } else {
            validatedTimestamp = new Date().toISOString();
        }
        
        const data = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
        
        const newLog = {
            timestamp: validatedTimestamp,
            temperature: tempNum.toFixed(1),
            humidity: humNum.toFixed(1),
            turningStatus: turningStatus || 'Active',
            turnsToday: turnsToday || 0
        };
        
        // Add to beginning of logs array
        data.logs.unshift(newLog);
        data.lastUpdate = newLog.timestamp;
        
        // Keep only last 1000 entries
        if (data.logs.length > 1000) {
            data.logs = data.logs.slice(0, 1000);
        }
        
        fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
        
        console.log(`[${newLog.timestamp}] Temp: ${newLog.temperature}°C, Humidity: ${newLog.humidity}%`);
        
        res.json({ success: true, message: 'Data received successfully' });
    } catch (error) {
        console.error('Error saving sensor data:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Get all logs
app.get('/api/logs', (req, res) => {
    try {
        const data = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
        res.json(data.logs);
    } catch (error) {
        console.error('Error reading logs:', error);
        res.status(500).json({ error: error.message });
    }
});

// Get recent logs (last 20)
app.get('/api/logs/recent', (req, res) => {
    try {
        const data = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
        res.json(data.logs.slice(0, 20));
    } catch (error) {
        console.error('Error reading recent logs:', error);
        res.status(500).json({ error: error.message });
    }
});

// Get latest reading
app.get('/api/latest', (req, res) => {
    try {
        const data = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
        if (data.logs.length > 0) {
            res.json(data.logs[0]);
        } else {
            res.json(null);
        }
    } catch (error) {
        console.error('Error reading latest:', error);
        res.status(500).json({ error: error.message });
    }
});

// Save settings
app.post('/api/settings', (req, res) => {
    try {
        const { turnsPerDay, turningHours, turnInterval, turnsToday } = req.body;
        
        // Input validation
        const turnsPerDayNum = parseInt(turnsPerDay) || 4;
        const turningHoursNum = parseInt(turningHours) || 12;
        const turnIntervalNum = parseFloat(turnInterval) || 3;
        const turnsTodayNum = parseInt(turnsToday) || 0;
        
        // Validate ranges
        if (turnsPerDayNum < 1 || turnsPerDayNum > 24) {
            return res.status(400).json({ 
                success: false, 
                error: 'Turns per day must be between 1 and 24' 
            });
        }
        
        if (turningHoursNum < 1 || turningHoursNum > 24) {
            return res.status(400).json({ 
                success: false, 
                error: 'Turning hours must be between 1 and 24' 
            });
        }
        
        if (turnIntervalNum < 0.5 || turnIntervalNum > 24) {
            return res.status(400).json({ 
                success: false, 
                error: 'Turn interval must be between 0.5 and 24 hours' 
            });
        }
        
        if (turnsTodayNum < 0 || turnsTodayNum > turnsPerDayNum) {
            return res.status(400).json({ 
                success: false, 
                error: 'Turns today must be between 0 and turns per day' 
            });
        }
        
        const settings = {
            turnsPerDay: turnsPerDayNum,
            turningHours: turningHoursNum,
            turnInterval: turnIntervalNum,
            turnsToday: turnsTodayNum,
            updatedAt: new Date().toISOString()
        };
        
        fs.writeFileSync(SETTINGS_FILE, JSON.stringify(settings, null, 2));
        
        res.json({ success: true, settings });
    } catch (error) {
        console.error('Error saving settings:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Get settings
app.get('/api/settings', (req, res) => {
    try {
        const settings = JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8'));
        res.json(settings);
    } catch (error) {
        console.error('Error reading settings:', error);
        res.status(500).json({ error: error.message });
    }
});

// Clear all logs (requires confirmation)
app.delete('/api/logs', (req, res) => {
    try {
        const { confirm } = req.query;
        
        if (confirm !== 'true') {
            return res.status(400).json({ 
                success: false, 
                error: 'Confirmation required. Add ?confirm=true to confirm deletion.' 
            });
        }
        
        fs.writeFileSync(DATA_FILE, JSON.stringify({ logs: [], lastUpdate: null }));
        res.json({ success: true, message: 'Logs cleared' });
    } catch (error) {
        console.error('Error clearing logs:', error);
        res.status(500).json({ error: error.message });
    }
});

// Start server - bind to all network interfaces
const HOST = '0.0.0.0';
app.listen(PORT, HOST, () => {
    console.log(`========================================`);
    console.log(`  Incubator Server Running`);
    console.log(`  Local:   http://localhost:${PORT}`);
    console.log(`  API Endpoints:`);
    console.log(`    POST /api/sensor-data - Send sensor data`);
    console.log(`    GET  /api/logs       - Get all logs`);
    console.log(`    GET  /api/logs/recent - Get recent 20 logs`);
    console.log(`    GET  /api/latest      - Get latest reading`);
    console.log(`    GET  /api/settings    - Get settings`);
    console.log(`    POST /api/settings    - Save settings`);
    console.log(`========================================`);
});
