/**
 * Rod-Khayaa — ESP8266 Trash Truck GPS Tracker Sketch
 *
 * Hardware:
 *   - ESP8266 (NodeMCU / Wemos D1 Mini)
 *   - GPS Module (NEO-6M / NEO-M8N)
 *     GPS TX -> ESP8266 D2 (GPIO 4)
 *     GPS RX -> ESP8266 D1 (GPIO 5)
 *     VCC    -> 3.3V / 5V (check module regulator)
 *     GND    -> GND
 *
 * Required Arduino Libraries:
 *   - TinyGPSPlus (by Mikal Hart)
 */

#include <ESP8266WiFi.h>
#include <ESP8266HTTPClient.h>
#include <WiFiClientSecureBearSSL.h>
#include <SoftwareSerial.h>
#include <TinyGPSPlus.h>

// 1. Wi-Fi / Mobile Hotspot credentials inside the trash truck
const char* WIFI_SSID     = "YOUR_WIFI_OR_HOTSPOT_NAME";
const char* WIFI_PASSWORD = "YOUR_WIFI_PASSWORD";

// 2. Your deployed Render or VPS endpoint (HTTPS or HTTP)
const char* SERVER_URL    = "https://your-app-name.onrender.com/api/truck/location";
// Optional: set matching DEVICE_API_KEY env var on Render/VPS to lock down updates
const char* DEVICE_API_KEY = "";

static const int GPS_RX_PIN = 4; // D2 (connect to GPS TX)
static const int GPS_TX_PIN = 5; // D1 (connect to GPS RX)
static const uint32_t GPS_BAUD = 9600;

TinyGPSPlus gps;
SoftwareSerial gpsSerial(GPS_RX_PIN, GPS_TX_PIN);

unsigned long lastPostMs = 0;
const unsigned long POST_INTERVAL_MS = 3000; // Send GPS ping every 3 seconds

void setup() {
  Serial.begin(115200);
  gpsSerial.begin(GPS_BAUD);

  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  Serial.print("Connecting to Wi-Fi");
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.println("\nWi-Fi connected!");
}

void loop() {
  while (gpsSerial.available() > 0) {
    gps.encode(gpsSerial.read());
  }

  if (millis() - lastPostMs >= POST_INTERVAL_MS) {
    lastPostMs = millis();

    if (!gps.location.isValid() || gps.location.age() > 5000) {
      Serial.println("Waiting for valid GPS satellite fix...");
      return;
    }

    if (WiFi.status() != WL_CONNECTED) {
      WiFi.reconnect();
      return;
    }

    double lat = gps.location.lat();
    double lng = gps.location.lng();
    double course = gps.course.isValid() ? gps.course.deg() : -1.0;
    double speedKmh = gps.speed.isValid() ? gps.speed.kmph() : -1.0;

    String payload = "{";
    payload += "\"lat\":" + String(lat, 6) + ",";
    payload += "\"lng\":" + String(lng, 6);
    if (course >= 0) {
      payload += ",\"course\":" + String(course, 1);
    }
    if (speedKmh >= 0) {
      payload += ",\"speedKmh\":" + String(speedKmh, 1);
    }
    payload += "}";

    HTTPClient http;
    bool started = false;

    std::unique_ptr<BearSSL::WiFiClientSecure> secureClient(new BearSSL::WiFiClientSecure);
    WiFiClient plainClient;

    if (String(SERVER_URL).startsWith("https://")) {
      secureClient->setInsecure(); // Skip CA cert pinning for lightweight ESP8266 RAM
      started = http.begin(*secureClient, SERVER_URL);
    } else {
      started = http.begin(plainClient, SERVER_URL);
    }

    if (started) {
      http.addHeader("Content-Type", "application/json");
      if (strlen(DEVICE_API_KEY) > 0) {
        http.addHeader("X-API-Key", DEVICE_API_KEY);
      }

      int statusCode = http.POST(payload);
      Serial.printf("POST %s -> HTTP %d\n", payload.c_str(), statusCode);
      http.end();
    }
  }
}
