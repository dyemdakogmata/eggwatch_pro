# Incubator Dashboard - Vercel Deployment

This is a Vercel-compatible version of the Incubator Dashboard that matches your Arduino ESP32 code.

## Features (Matching Arduino Code)

Your Arduino code controls:
- 🌡️ **Temperature Sensor** (AHT30)
- 🔥 **Heater** - ON at ≤36.5°C, OFF at ≥37.0°C
- 🌀 **Fan** - Toggles every 5 seconds
- 🔄 **Egg Turner** - ON for 10 seconds, OFF for configurable minutes (default: 4 min)

The web dashboard displays all these statuses in real-time.

## Deployment to Vercel

### Option 1: Deploy from GitHub (Recommended)

1. Push your code to a GitHub repository
2. Go to [Vercel Dashboard](https://vercel.com/dashboard)
3. Click "Add New Project" → "Import Project"
4. Select your repository
5. Click "Deploy"

### Option 2: Deploy from CLI

```bash
# Install Vercel CLI
npm install -g vercel

# Login to Vercel
vercel login

# Deploy
vercel deploy --prod
```

## Important: Update ESP32 Code

After deploying to Vercel, you'll get a URL like:
`https://your-project.vercel.app`

Update your ESP32 `config.h` to use this URL:

```cpp
#define SERVER_URL    "https://your-project.vercel.app"
#define API_KEY       "your-api-key"
```

## Arduino Code Stays the Same!

Your Arduino code works as-is! The ESP32 will send data to the Vercel API, and the dashboard will display it.

## API Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/sensor-data` | POST | ESP32 sends sensor data here |
| `/api/logs` | GET | Get all sensor logs |
| `/api/latest` | GET | Get latest reading |
| `/api/settings` | GET/POST | Get or save settings |

## Data Persistence Note

This version uses in-memory storage. For production use with persistent data, consider:
- Vercel KV (Redis) - requires Vercel Pro
- External database like Firebase, MongoDB Atlas, or Supabase

## Temperature Thresholds (Arduino Match)

| Setting | Value | Description |
|---------|-------|-------------|
| Heater ON | ≤36.5°C | Heater turns on at or below this |
| Heater OFF | ≥37.0°C | Heater turns off at or above this |
| Turner ON | 10 seconds | How long the turner runs |
| Turner OFF | 4 minutes | Default wait time between turns |
| Fan Toggle | 5 seconds | Fan on/off interval |

## Files Structure

```
├── api/                    # Vercel API routes
│   ├── sensor-data.js      # POST - Receive ESP32 data
│   ├── logs.js            # GET - All logs
│   ├── latest.js          # GET - Latest reading
│   └── settings.js        # GET/POST - Settings
├── dashboard.html         # Main dashboard UI
├── index.html             # Entry point (redirects to dashboard)
├── vercel.json            # Vercel configuration
├── package.json           # Dependencies
└── incubator-esp32/       # Your Arduino code (no changes needed)
```

## Running Locally

```bash
# Install dependencies
npm install

# Run Vercel dev server
vercel dev
```

Then open http://localhost:3000 in your browser.

## Support

For issues with the dashboard, check the browser console (F12) for error messages.
