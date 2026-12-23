/**
 * Rod-Khayaa — ESP8266 + A7670C (4G SIM) Trash Truck GPS Tracker
 *
 * Hardware Wiring (NodeMCU / Wemos D1 Mini):
 *   1. A7670C 4G SIM Module:
 *      - SIM TX  -> ESP8266 D1 (GPIO 5)  [SIM_RX_PIN]
 *      - SIM RX  -> ESP8266 D2 (GPIO 4)  [SIM_TX_PIN]
 *      - SIM VCC -> 5V (2A+) if pin says 5V/VIN, or 3.8V–4.2V (2A+) if VBAT
 *      - SIM GND -> Common GND with ESP8266
 *
 *   2. GPS Module (NEO-6M / NEO-M8N):
 *      - GPS TX  -> ESP8266 D5 (GPIO 14) [GPS_RX_PIN]
 *      - GPS RX  -> ESP8266 D6 (GPIO 12) [GPS_TX_PIN]
 *      - GPS VCC -> 5V (VIN) or 3.3V
 *      - GPS GND -> Common GND with ESP8266
 *
 * Required Arduino Library:
 *   - TinyGPSPlus (by Mikal Hart)
 *
 * Arduino IDE Setting:
 *   - Tools -> CPU Frequency -> 160 MHz
 */

#include <ESP8266WiFi.h>
#include <SoftwareSerial.h>
#include <TinyGPSPlus.h>

// ============================================================================
// Configuration
// ============================================================================

// AIS / TrueMove H = "internet" | dtac = "www.dtac.co.th"
const char* SIM_APN        = "internet";
const char* UPDATE_URL     = "http://185.84.161.82/api/truck/update";
// Optional: set matching DEVICE_API_KEY env var on Render/VPS to lock down updates
const char* DEVICE_API_KEY = "";

// Set to true to send moving Bangkok test coordinates indoors; set to false for real GPS
const bool USE_FAKE_GPS_TEST = false;

// ============================================================================
// Pins & State
// ============================================================================

static const int SIM_RX_PIN = 5;   // D1 (SIM TX)
static const int SIM_TX_PIN = 4;   // D2 (SIM RX)

static const int GPS_RX_PIN = 14;  // D5 (GPS TX)
static const int GPS_TX_PIN = 12;  // D6 (GPS RX)
static const uint32_t GPS_BAUD = 9600;

const unsigned long POST_INTERVAL_MS      = 10000; // Send every 10 seconds
const unsigned long SIM_RETRY_COOLDOWN_MS = 15000; // Wait 15s before retrying SIM setup

TinyGPSPlus gps;
SoftwareSerial simSerial(SIM_RX_PIN, SIM_TX_PIN);
SoftwareSerial gpsSerial(GPS_RX_PIN, GPS_TX_PIN);

unsigned long lastPostMs       = 0;
unsigned long lastSimAttemptMs = 0;
bool simReady                  = false;

// ============================================================================
// A7670C AT Command Helpers
// ============================================================================

String sendAT(const String& cmd, uint32_t timeoutMs = 2000, const char* expect = "OK") {
  if (!simSerial.isListening()) {
    simSerial.listen();
    delay(100);
  }
  while (simSerial.available()) {
    simSerial.read();
  }

  if (cmd.length() > 0) {
    simSerial.println(cmd);
  }

  String response;
  unsigned long start = millis();
  while (millis() - start < timeoutMs) {
    while (simSerial.available()) {
      response += (char)simSerial.read();
    }
    if (expect != nullptr) {
      int pos = response.indexOf(expect);
      // For +HTTPACTION:, wait for the full status line (up to newline)
      if (pos != -1 && (strcmp(expect, "+HTTPACTION:") != 0 || response.indexOf('\n', pos) != -1)) {
        break;
      }
    }
    yield();
  }
  delay(150);
  return response;
}

bool connectSimModem() {
  lastSimAttemptMs = millis();
  simSerial.listen();
  Serial.println("[SIM] Connecting to A7670C...");

  const uint32_t bauds[] = { 9600, 115200, 38400 };
  bool atOk = false;

  for (uint32_t baud : bauds) {
    simSerial.end();
    delay(40);
    simSerial.begin(baud);
    simSerial.listen();
    delay(120);

    for (int i = 0; i < 3; i++) {
      String res = sendAT("AT", 800, "OK");
      if (res.indexOf("OK") != -1) {
        Serial.printf("[SIM] Responded at %lu baud!\n", (unsigned long)baud);
        if (baud != 9600) {
          sendAT("AT+IPR=9600", 800, "OK");
          delay(200);
          simSerial.end();
          delay(40);
          simSerial.begin(9600);
          simSerial.listen();
          delay(120);
        }
        atOk = true;
        break;
      }
      delay(150);
    }
    if (atOk) break;
  }

  if (!atOk) {
    Serial.println("[SIM] No response on D1/D2. Check wiring & common GND.");
    gpsSerial.listen();
    return false;
  }

  sendAT("ATE0", 1000, "OK");
  Serial.println("[SIM] SIM: " + sendAT("AT+CPIN?", 1500, "OK"));
  Serial.println("[SIM] Signal: " + sendAT("AT+CSQ", 1500, "OK"));

  // Wait up to 15s for 4G LTE registration (expect ,1 or ,5)
  for (int i = 0; i < 15; i++) {
    String cereg = sendAT("AT+CEREG?", 1000, "OK");
    if (cereg.indexOf(",1") != -1 || cereg.indexOf(",5") != -1) {
      Serial.println("[SIM] 4G Registered!");
      break;
    }
    delay(1000);
  }

  // Activate 4G cellular data (PDP context 1)
  sendAT(String("AT+CGDCONT=1,\"IP\",\"") + SIM_APN + "\"", 2000, "OK");
  sendAT("AT+CGACT=1,1", 4000, "OK");
  String ipRes = sendAT("AT+CGPADDR=1", 2000, "OK");
  Serial.println("[SIM] 4G IP: " + ipRes);

  simReady = ipRes.indexOf(".") != -1 &&
             ipRes.indexOf("0.0.0.0") == -1 &&
             ipRes.indexOf("ERROR") == -1;

  gpsSerial.listen();
  return simReady;
}

bool sendGpsViaSim(double lat, double lng, double course, double speedKmh) {
  if (!simReady) {
    if (millis() - lastSimAttemptMs < SIM_RETRY_COOLDOWN_MS) {
      return false;
    }
    if (!connectSimModem()) {
      return false;
    }
  }

  if (!simSerial.isListening()) {
    simSerial.listen();
    delay(120);
  }
  while (simSerial.available()) {
    simSerial.read();
  }

  // Configure TLS 1.2, no CA cert check (authmode=0), ignore clock/CN, and SNI
  if (String(UPDATE_URL).startsWith("https://")) {
    Serial.println("[SIM] SSL ver: " + sendAT("AT+CSSLCFG=\"sslversion\",0,4", 1500, "OK"));
    Serial.println("[SIM] SSL auth: " + sendAT("AT+CSSLCFG=\"authmode\",0,0", 1500, "OK"));
    Serial.println("[SIM] SSL time: " + sendAT("AT+CSSLCFG=\"ignorelocaltime\",0,1", 1500, "OK"));
    Serial.println("[SIM] SSL CN: " + sendAT("AT+CSSLCFG=\"ignorecertCN\",0,1", 1500, "OK"));
    Serial.println("[SIM] SSL SNI: " + sendAT("AT+CSSLCFG=\"enableSNI\",0,1", 1500, "OK"));
  }

  String initRes = sendAT("AT+HTTPINIT", 3000, "OK");
  if (initRes.indexOf("OK") == -1) {
    sendAT("AT+HTTPTERM", 1500, "OK");
    delay(300);
    initRes = sendAT("AT+HTTPINIT", 3000, "OK");
  }
  if (initRes.indexOf("OK") == -1) {
    Serial.println("[SIM] AT+HTTPINIT failed: " + initRes);
    simReady = false;
    gpsSerial.listen();
    return false;
  }

  if (String(UPDATE_URL).startsWith("https://")) {
    Serial.println("[SIM] HTTPPARA SSL: " + sendAT("AT+HTTPPARA=\"SSLCFG\",0", 1500, "OK"));
  }

  String fullUrl = String(UPDATE_URL) + "?lat=" + String(lat, 6) + "&lng=" + String(lng, 6);
  if (course >= 0) {
    fullUrl += "&course=" + String(course, 1);
  }
  if (speedKmh >= 0) {
    fullUrl += "&speedKmh=" + String(speedKmh, 1);
  }
  if (strlen(DEVICE_API_KEY) > 0) {
    fullUrl += "&key=" + String(DEVICE_API_KEY);
  }

  Serial.println("[SIM] URL: " + fullUrl);
  sendAT(String("AT+HTTPPARA=\"URL\",\"") + fullUrl + "\"", 2000, "OK");

  // Execute HTTP GET (0 = GET, no HTTPDATA needed; allow up to 90s for Render cold wake)
  String actionRes = sendAT("AT+HTTPACTION=0", 90000, "+HTTPACTION:");
  Serial.println("[SIM] GET -> " + actionRes);

  bool ok = actionRes.indexOf(",200,") != -1 || actionRes.indexOf(",201,") != -1;
  if (!ok) {
    Serial.println("[SIM] HEAD -> " + sendAT("AT+HTTPHEAD", 2000, "OK"));
    Serial.println("[SIM] BODY -> " + sendAT("AT+HTTPREAD=0,200", 2000, "OK"));
  }
  if (!ok && (actionRes.indexOf(",60") != -1 || actionRes.indexOf(",70") != -1 || actionRes.indexOf(",71") != -1 || actionRes.length() == 0)) {
    simReady = false;
  }

  sendAT("AT+HTTPTERM", 1500, "OK");
  gpsSerial.listen();
  return ok;
}

// ============================================================================
// Setup & Loop
// ============================================================================

void setup() {
  Serial.begin(115200);
  delay(200);

  WiFi.mode(WIFI_OFF);
  WiFi.forceSleepBegin();
  delay(10);

  Serial.println("\n=== Rod-Khayaa GPS Tracker (4G SIM) ===");
  gpsSerial.begin(GPS_BAUD);
  simSerial.begin(115200);

  connectSimModem();
  gpsSerial.listen();
}

void loop() {
  if (!gpsSerial.isListening()) {
    gpsSerial.listen();
  }
  while (gpsSerial.available() > 0) {
    gps.encode(gpsSerial.read());
  }

  if (millis() - lastPostMs < POST_INTERVAL_MS) {
    return;
  }
  lastPostMs = millis();

  double lat      = 0.0;
  double lng      = 0.0;
  double course   = -1.0;
  double speedKmh = -1.0;

  if (USE_FAKE_GPS_TEST) {
    static int testStep = 0;
    lat = 13.7649 + (testStep % 10) * 0.0002;
    lng = 100.5383 + (testStep % 10) * 0.0002;
    course = 45.0;
    speedKmh = 18.0;
    testStep++;
    Serial.printf("\n[TEST] Sending fake GPS (%.6f, %.6f) via 4G SIM...\n", lat, lng);
  } else {
    if (!gps.location.isValid() || gps.location.age() > 5000) {
      if (gps.charsProcessed() < 10) {
        Serial.println("[GPS] No NMEA data on D5/D6 — check GPS TX -> D5 & power.");
      } else {
        Serial.printf(
          "[GPS] Waiting for satellite fix (chars=%lu, sats=%u) — place antenna under open sky.\n",
          gps.charsProcessed(),
          gps.satellites.value()
        );
      }
      return;
    }

    lat      = gps.location.lat();
    lng      = gps.location.lng();
    course   = gps.course.isValid() ? gps.course.deg() : -1.0;
    speedKmh = gps.speed.isValid() ? gps.speed.kmph() : -1.0;
  }

  sendGpsViaSim(lat, lng, course, speedKmh);
}
