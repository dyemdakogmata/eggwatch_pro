// Incubator Configuration File Template
// IMPORTANT: Rename this file to `config.h` and fill in your credentials
// DO NOT commit this file to version control if it contains real credentials

#ifndef INCUBATOR_CONFIG_H
#define INCUBATOR_CONFIG_H

// WiFi Configuration
// Replace with your network credentials
#define WIFI_SSID     "YOUR_WIFI_NAME"
#define WIFI_PASSWORD "YOUR_WIFI_PASSWORD"

// Server Configuration
// Replace with your computer's IP address (find with ipconfig on Windows)
// Example: "http://192.168.1.100:3000"
#define SERVER_URL    "http://YOUR_COMPUTER_IP:3000"

// API Key - MUST match the server.js API_KEY
// Default server.js uses: "default-secret-key-change-in-production"
// You can also set this via environment variable API_KEY in server.js
#define API_KEY       "default-secret-key-change-in-production"

#endif
