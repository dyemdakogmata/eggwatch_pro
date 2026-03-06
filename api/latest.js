// Vercel API route for getting the latest sensor reading

// In-memory storage reference (shared with sensor-data.js)
let sensorDataStore = {
  logs: [],
  lastUpdate: null
};

export default async function handler(req, res) {
  // Set CORS headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-API-Key');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'GET') {
    return res.status(405).json({ 
      success: false, 
      error: 'Method not allowed. Use GET to retrieve latest reading.' 
    });
  }

  try {
    if (sensorDataStore.logs.length > 0) {
      res.status(200).json(sensorDataStore.logs[0]);
    } else {
      res.status(200).json(null);
    }
  } catch (error) {
    console.error('Error reading latest:', error);
    res.status(500).json({ error: error.message });
  }
}
