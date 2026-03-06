#include <WiFi.h>
#include <Wire.h>
#include <RTClib.h>
#include <HTTPClient.h>

#define AHT30_ADDR 0x38

// Configuration - User should create config.h from config-example.h
#ifdef ARDUINO
  // Try to include user config if it exists
  #if __has_include("config.h")
    #include "config.h"
  #endif
#endif

#ifndef WIFI_SSID
  // Fallback defaults - User should create config.h with real credentials
  const char* WIFI_SSID     = "SKYW_4710_2G";
  const char* WIFI_PASSWORD = "7VeRUe4v";
  const char* SERVER_URL    = "http://192.168.1.49:3000";
#endif

#ifndef API_KEY
  // Default API key - should match server.js
  const char* API_KEY       = "default-secret-key-change-in-production";
#endif

// Egg Turning Configuration
int turnsPerDay = 4;      // How many times to turn per day
int turningHours = 12;    // How many hours turning is active per day
int turnInterval = 3;     // Hours between each turn
int turnsToday = 0;      // Counter for today's turns
bool turningActive = false;

// Timing variables
unsigned long lastSensorRead = 0;
unsigned long lastDataSend = 0;
unsigned long lastTurnCheck = 0;
unsigned long wifiReconnectTime = 0;
const unsigned long SENSOR_READ_INTERVAL = 2000;   // Read every 2 seconds
const unsigned long DATA_SEND_INTERVAL = 15000;    // Send data every 15 seconds (changed from 15 min for testing)
const unsigned long TURN_CHECK_INTERVAL = 60000;    // Check turning status every minute
const unsigned long WIFI_RECONNECT_INTERVAL = 30000; // Try to reconnect WiFi every 30 seconds

RTC_DS3231 rtc;

void connectWiFi() {
  Serial.println("========================================");
  Serial.println("Connecting to WiFi...");
  Serial.print("SSID: ");
  Serial.println(WIFI_SSID);
  Serial.print("Password: ");
  Serial.println(WIFI_PASSWORD);
  
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

  int retry = 0;
  while (WiFi.status() != WL_CONNECTED && retry < 30) {
    delay(500);
    Serial.print(".");
    retry++;
  }

  if (WiFi.status() == WL_CONNECTED) {
    Serial.println("\n========================================");
    Serial.println("WiFi Connected!");
    Serial.print("IP Address: ");
    Serial.println(WiFi.localIP());
    Serial.print("Gateway: ");
    Serial.println(WiFi.gatewayIP());
    Serial.print("Subnet: ");
    Serial.println(WiFi.subnetMask());
    Serial.print("DNS: ");
    Serial.println(WiFi.dnsIP());
    Serial.println("========================================");
  } else {
    Serial.println("\n========================================");
    Serial.println("WiFi Connection FAILED!");
    Serial.print("WiFi Status: ");
    switch (WiFi.status()) {
      case WL_NO_SSID_AVAIL: Serial.println("SSID not available"); break;
      case WL_CONNECT_FAILED: Serial.println("Connection failed"); break;
      case WL_IDLE_STATUS: Serial.println("Idle - not connected"); break;
      case WL_DISCONNECTED: Serial.println("Disconnected"); break;
      default: Serial.println("Unknown error"); break;
    }
    Serial.println("========================================");
  }
}

void testServerConnection() {
  Serial.println("\n[TEST] Testing server connection...");
  
  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("[TEST] WiFi not connected!");
    return;
  }

  HTTPClient http;
  String testUrl = String(SERVER_URL) + "/api/sensor-data";
  
  Serial.print("[TEST] URL: ");
  Serial.println(testUrl);
  
  http.begin(testUrl);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("X-API-Key", API_KEY);
  
  // Send a minimal POST to test connectivity
  String testPayload = "{\"temperature\": 0, \"humidity\": 0, \"timestamp\": \"test\"}";
  int httpResponseCode = http.POST(testPayload);
  
  Serial.print("[TEST] HTTP Response: ");
  Serial.println(httpResponseCode);
  
  if (httpResponseCode > 0) {
    String response = http.getString();
    Serial.print("[TEST] Response: ");
    Serial.println(response);
  } else {
    Serial.print("[TEST] Error code: ");
    Serial.println(httpResponseCode);
    
    // Detailed error messages
    if (httpResponseCode == -1) {
      Serial.println("[TEST] ERROR: Connection refused - server may not be running!");
      Serial.println("[TEST] SOLUTION: Start server with 'node server.js'");
    } else if (httpResponseCode == -2) {
      Serial.println("[TEST] ERROR: Connect failed");
    } else if (httpResponseCode == -3) {
      Serial.println("[TEST] ERROR: Send request failed");
    } else if (httpResponseCode == -4) {
      Serial.println("[TEST] ERROR: Send request failed");
    } else if (httpResponseCode == -5) {
      Serial.println("[TEST] ERROR: No connection or server not found");
    }
  }
  
  http.end();
  Serial.println("[TEST] Test complete\n");
}

void setup() {
  Serial.begin(115200);
  delay(1000);
  
  Serial.println("\n\n========================================");
  Serial.println("INCUBATOR ESP32 SYSTEM STARTING");
  Serial.println("========================================");
  
  // Initialize I2C
  Wire.begin(21, 22);
  delay(100);

  // Connect to WiFi first
  connectWiFi();

  // RTC INIT
  Serial.println("Initializing RTC...");
  if (!rtc.begin()) {
    Serial.println("ERROR: Couldn't find RTC!");
    while (1) {
      Serial.println("RTC Error - system halted");
      delay(1000);
    }
  }
  Serial.println("RTC initialized successfully");

  // Adjust RTC time if needed (uncomment and set correct time)
  // rtc.adjust(DateTime(2024, 1, 1, 0, 0, 0));

  // AHT30 INIT - Test sensor communication
  Serial.println("Initializing AHT30 sensor...");
  Wire.beginTransmission(AHT30_ADDR);
  Wire.write(0xBA);
  Wire.endTransmission();
  delay(100);
  Serial.println("AHT30 initialized");

  Serial.println("\n========================================");
  Serial.println("System Started Successfully!");
  Serial.println("========================================\n");

  // Test server connection
  testServerConnection();
  
  // Send initial data
  Serial.println("Sending initial sensor data...");
  sendSensorData();
}

void loop() {
  unsigned long currentMillis = millis();

  // Read sensor data every interval
  if (currentMillis - lastSensorRead >= SENSOR_READ_INTERVAL) {
    lastSensorRead = currentMillis;
    readSensors();
  }

  // Send data to server
  if (currentMillis - lastDataSend >= DATA_SEND_INTERVAL) {
    lastDataSend = currentMillis;
    sendSensorData();
  }

  // Check turning status every minute
  if (currentMillis - lastTurnCheck >= TURN_CHECK_INTERVAL) {
    lastTurnCheck = currentMillis;
    updateTurningStatus();
  }

  // Check for WiFi connection and reconnect if needed
  if (WiFi.status() != WL_CONNECTED) {
    if (currentMillis - wifiReconnectTime >= WIFI_RECONNECT_INTERVAL) {
      wifiReconnectTime = currentMillis;
      Serial.println("\n[WARNING] WiFi disconnected, attempting to reconnect...");
      connectWiFi();
    }
  }

  delay(100);
}

void readSensors() {
  DateTime now = rtc.now();

  Wire.beginTransmission(AHT30_ADDR);
  Wire.write(0xAC);
  Wire.write(0x33);
  Wire.write(0x00);
  Wire.endTransmission();
  delay(80);

  Wire.requestFrom(AHT30_ADDR, 6);

  if (Wire.available() == 6) {
    uint8_t data[6];
    for (int i = 0; i < 6; i++) {
      data[i] = Wire.read();
    }

    uint32_t hum_raw = ((uint32_t)data[1] << 12) |
                       ((uint32_t)data[2] << 4)  |
                       ((data[3] & 0xF0) >> 4);

    uint32_t temp_raw = ((uint32_t)(data[3] & 0x0F) << 16) |
                        ((uint32_t)data[4] << 8) |
                        (uint32_t)data[5];

    float humidity = (hum_raw * 100.0) / 1048576.0;
    float temperature = (temp_raw * 200.0 / 1048576.0) - 50;

    Serial.print(now.year());
    Serial.print("/");
    Serial.print(now.month());
    Serial.print("/");
    Serial.print(now.day());
    Serial.print(" ");
    Serial.print(now.hour());
    Serial.print(":");
    Serial.print(now.minute());
    Serial.print(":");
    Serial.print(now.second());
    Serial.print(" | Temp: ");
    Serial.print(temperature);
    Serial.print("C | Hum: ");
    Serial.print(humidity);
    Serial.print("% | Turning: ");
    Serial.print(turningActive ? "Active" : "Inactive");
    Serial.print(" | Turns: ");
    Serial.print(turnsToday);
    Serial.print("/");
    Serial.println(turnsPerDay);
  } else {
    Serial.println("[ERROR] AHT30 sensor read failed!");
  }
}

void updateTurningStatus() {
  DateTime now = rtc.now();
  int currentHour = now.hour();
  
  // Determine if turning should be active based on time
  int turnStartHour = 8;
  int turnEndHour = turnStartHour + turningHours;
  
  if (currentHour >= turnStartHour && currentHour < turnEndHour) {
    if (!turningActive) {
      turningActive = true;
      Serial.println("Turning cycle started");
    }
    
    int hoursSinceStart = currentHour - turnStartHour;
    int expectedTurns = (hoursSinceStart / turnInterval);
    
    if (expectedTurns > turnsToday && turnsToday < turnsPerDay) {
      turnsToday = expectedTurns;
      Serial.print("Turn count updated: ");
      Serial.println(turnsToday);
    }
  } else {
    if (turningActive) {
      turningActive = false;
      Serial.println("Turning cycle ended");
    }
    
    if (currentHour == 0 && now.minute() == 0) {
      turnsToday = 0;
      Serial.println("Turn counter reset for new day");
    }
  }
}

void sendSensorData() {
  Serial.println("\n[DATA] Preparing to send sensor data...");
  
  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("[ERROR] WiFi not connected, cannot send data");
    return;
  }

  Serial.print("[DATA] WiFi Status: Connected, IP: ");
  Serial.println(WiFi.localIP());

  HTTPClient http;
  
  // Read current sensor values
  float temperature = 0;
  float humidity = 0;
  
  // Get AHT30 readings
  Wire.beginTransmission(AHT30_ADDR);
  Wire.write(0xAC);
  Wire.write(0x33);
  Wire.write(0x00);
  Wire.endTransmission();
  delay(80);

  Wire.requestFrom(AHT30_ADDR, 6);

  if (Wire.available() == 6) {
    uint8_t data[6];
    for (int i = 0; i < 6; i++) {
      data[i] = Wire.read();
    }

    uint32_t hum_raw = ((uint32_t)data[1] << 12) |
                       ((uint32_t)data[2] << 4)  |
                       ((data[3] & 0xF0) >> 4);

    uint32_t temp_raw = ((uint32_t)(data[3] & 0x0F) << 16) |
                        ((uint32_t)data[4] << 8) |
                        (uint32_t)data[5];

    humidity = (hum_raw * 100.0) / 1048576.0;
    temperature = (temp_raw * 200.0 / 1048576.0) - 50;
    
    Serial.print("[DATA] Temperature: ");
    Serial.println(temperature);
    Serial.print("[DATA] Humidity: ");
    Serial.println(humidity);
  } else {
    Serial.println("[ERROR] Failed to read AHT30 sensor!");
    return;
  }

  // Get current time
  DateTime now = rtc.now();
  String timestamp = String(now.year()) + "-" +
                     String(now.month()) + "-" +
                     String(now.day()) + " " +
                     String(now.hour()) + ":" +
                     String(now.minute()) + ":" +
                     String(now.second());

  // Prepare JSON payload
  String jsonPayload = "{";
  jsonPayload += "\"temperature\": " + String(temperature) + ",";
  jsonPayload += "\"humidity\": " + String(humidity) + ",";
  jsonPayload += "\"timestamp\": \"" + timestamp + "\",";
  jsonPayload += "\"turningStatus\": \"" + String(turningActive ? "Active" : "Inactive") + "\",";
  jsonPayload += "\"turnsToday\": " + String(turnsToday);
  jsonPayload += "}";

  Serial.print("[DATA] Payload: ");
  Serial.println(jsonPayload);

  // Send POST request
  String url = String(SERVER_URL) + "/api/sensor-data";
  Serial.print("[DATA] URL: ");
  Serial.println(url);
  
  http.begin(url);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("X-API-Key", API_KEY);

  Serial.println("[DATA] Sending POST request...");
  int httpResponseCode = http.POST(jsonPayload);

  if (httpResponseCode > 0) {
    String response = http.getString();
    Serial.print("[DATA] HTTP Response code: ");
    Serial.println(httpResponseCode);
    Serial.print("[DATA] Response: ");
    Serial.println(response);
    Serial.println("[DATA] Data sent successfully!");
  } else {
    Serial.print("[DATA] Error on HTTP request, code: ");
    Serial.println(httpResponseCode);
    
    if (httpResponseCode == -1) {
      Serial.println("[DATA] ERROR: Connection refused!");
      Serial.println("[DATA] Make sure server is running: node server.js");
      Serial.println("[DATA] Check server URL matches your computer's IP");
    } else if (httpResponseCode == -2) {
      Serial.println("[DATA] ERROR: Connection lost");
    } else if (httpResponseCode == -5) {
      Serial.println("[DATA] ERROR: Server not found or port blocked!");
      Serial.println("[DATA] Check: 1) Server running 2) Firewall 3) Correct IP");
    }
  }

  http.end();
  Serial.println("[DATA] Request complete\n");
}

// Function to fetch settings from server
void fetchSettings() {
  if (WiFi.status() != WL_CONNECTED) return;

  HTTPClient http;
  String url = String(SERVER_URL) + "/api/settings";
  
  http.begin(url);
  http.addHeader("X-API-Key", API_KEY);
  int httpResponseCode = http.GET();

  if (httpResponseCode > 0) {
    String response = http.getString();
    Serial.println("Settings received: " + response);
  }

  http.end();
}
