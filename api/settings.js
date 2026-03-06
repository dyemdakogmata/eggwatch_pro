// Vercel API route for getting and saving settings

// In-memory storage reference (shared with sensor-data.js)
let sensorDataStore = {
  logs: [],
  lastUpdate: null,
  settings: {
    turnsPerDay: 4,
    turningHours: 12,
    turnInterval: 4, // minutes - matches Arduino default
    turnsToday: 0,
    // Arduino-specific settings
    heaterOnTemp: 36.5,    // Heater turns ON at or below this temp
    heaterOffTemp: 37.0,   // Heater turns OFF at or above this temp
    eggTurnerOnDuration: 10,    // seconds
    eggTurnerOffDuration: 240, // minutes (4 minutes default)
    fanInterval: 5 // seconds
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

  // GET - Return current settings
  if (req.method === 'GET') {
    try {
      res.status(200).json(sensorDataStore.settings);
    } catch (error) {
      console.error('Error reading settings:', error);
      res.status(500).json({ error: error.message });
    }
    return;
  }

  // POST - Save settings
  if (req.method === 'POST') {
    try {
      const { 
        turnsPerDay, 
        turningHours, 
        turnInterval, 
        turnsToday,
        heaterOnTemp,
        heaterOffTemp,
        eggTurnerOnDuration,
        eggTurnerOffDuration,
        fanInterval
      } = req.body;
      
      // Input validation with defaults
      const turnsPerDayNum = parseInt(turnsPerDay) || 4;
      const turningHoursNum = parseInt(turningHours) || 12;
      const turnIntervalNum = parseFloat(turnInterval) || 4;
      const turnsTodayNum = parseInt(turnsToday) || 0;
      
      // Arduino-specific settings
      const heaterOnTempNum = parseFloat(heaterOnTemp) || 36.5;
      const heaterOffTempNum = parseFloat(heaterOffTemp) || 37.0;
      const eggTurnerOnDur = parseInt(eggTurnerOnDuration) || 10;
      const eggTurnerOffDur = parseInt(eggTurnerOffDuration) || 240;
      const fanIntervalNum = parseInt(fanInterval) || 5;
      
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

      sensorDataStore.settings = {
        turnsPerDay: turnsPerDayNum,
        turningHours: turningHoursNum,
        turnInterval: turnIntervalNum,
        turnsToday: turnsTodayNum,
        heaterOnTemp: heaterOnTempNum,
        heaterOffTemp: heaterOffTempNum,
        eggTurnerOnDuration: eggTurnerOnDur,
        eggTurnerOffDuration: eggTurnerOffDur,
        fanInterval: fanIntervalNum,
        updatedAt: new Date().toISOString()
      };
      
      res.status(200).json({ 
        success: true, 
        settings: sensorDataStore.settings,
        arduinoDefaults: {
          heaterOnTemp: 36.5,
          heaterOffTemp: 37.0,
          eggTurnerOnDuration: 10, // seconds
          eggTurnerOffDuration: 240, // minutes (4 minutes)
          fanInterval: 5 // seconds
        }
      });
    } catch (error) {
      console.error('Error saving settings:', error);
      res.status(500).json({ success: false, error: error.message });
    }
    return;
  }

  res.status(405).json({ 
    success: false, 
    error: 'Method not allowed' 
  });
}
