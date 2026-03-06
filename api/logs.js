// Vercel API route for getting all sensor logs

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
      error: 'Method not allowed. Use GET to retrieve logs.' 
    });
  }

  try {
    res.status(200).json(sensorDataStore.logs);
  } catch (error) {
    console.error('Error reading logs:', error);
    res.status(500).json({ error: error.message });
  }
}
