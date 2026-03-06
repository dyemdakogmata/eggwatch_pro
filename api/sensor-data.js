// Vercel API route for receiving sensor data from ESP32
// This replaces the Express /api/sensor-data endpoint

// In-memory storage (works for serverless with Vercel's built-in KV or use external storage)
// For production, use Vercel KV (Redis) or another cloud database
let sensorDataStore = {
  logs: [],
  lastUpdate: null,
  settings: {
    turnsPerDay: 4,
    turningHours: 12,
    turnInterval: 4, // minutes - matches Arduino default
    turnsToday: 0
  }
};

export default async function handler(req, res) {
  // Set CORS headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-API-Key');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ 
      success: false, 
      error: 'Method not allowed. Use POST to send sensor data.' 
    });
  }

  try {
    const { temperature, humidity, timestamp, turningStatus, turnsToday, heaterStatus, fanStatus } = req.body;
    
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
    if (tempNum < -20 || tempNum > 100) {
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

    // Determine heater and fan status based on Arduino logic
    // Arduino: Heater ON <= 36.5°C, OFF >= 37.0°C
    let heaterStatusValue = heaterStatus;
    if (heaterStatusValue === undefined) {
      // Infer from temperature if not provided
      heaterStatusValue = tempNum <= 36.5 ? 'ON' : 'OFF';
    }

    // Arduino: Fan toggles every 5 seconds - we can't track this precisely
    // So we'll mark it as toggling or show last known state
    let fanStatusValue = fanStatus || 'Toggling';
    
    // Turning status
    const turningStatusValue = turningStatus || 'Inactive';
    const turnsTodayValue = turnsToday || sensorDataStore.settings.turnsToday;
    
    const newLog = {
      timestamp: validatedTimestamp,
      temperature: tempNum.toFixed(1),
      humidity: humNum.toFixed(1),
      turningStatus: turningStatusValue,
      turnsToday: turnsTodayValue,
      heaterStatus: heaterStatusValue,
      fanStatus: fanStatusValue
    };
    
    // Add to beginning of logs array
    sensorDataStore.logs.unshift(newLog);
    sensorDataStore.lastUpdate = newLog.timestamp;
    
    // Keep only last 1000 entries
    if (sensorDataStore.logs.length > 1000) {
      sensorDataStore.logs = sensorDataStore.logs.slice(0, 1000);
    }
    
    console.log(`[${newLog.timestamp}] Temp: ${newLog.temperature}°C, Humidity: ${newLog.humidity}% | Heater: ${heaterStatusValue} | Fan: ${fanStatusValue}`);
    
    res.status(200).json({ 
      success: true, 
      message: 'Data received successfully',
      heaterThreshold: { on: 36.5, off: 37.0 },
      eggTurnerDefaults: { onDuration: 10, offDuration: 240 }, // 10 sec ON, 4 min OFF
      fanInterval: 5 // seconds
    });
  } catch (error) {
    console.error('Error saving sensor data:', error);
    res.status(500).json({ success: false, error: error.message });
  }
}
