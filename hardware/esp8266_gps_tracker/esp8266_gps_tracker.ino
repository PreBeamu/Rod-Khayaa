/**
 * Rod-Khayaa — ESP8266 Trash Truck GPS Tracker (SIM Cellular + Optional Wi-Fi)
 *
 * Hardware Wiring:
 *   1. SIM Module (SIM800L / SIM900 / A7670C / SIM7600):
 *      - SIM TX  -> ESP8266 D1 (GPIO 5)  [SIM_RX_PIN]
 *      - SIM RX  -> ESP8266 D2 (GPIO 4)  [SIM_TX_PIN]
 *      - SIM VCC -> Dedicated 3.7V–4.2V (2A+) power supply (NOT ESP8266 3.3V pin!)
 *      - SIM GND -> Common GND with ESP8266
 *
 *   2. GPS Module (NEO-6M / NEO-M8N) — moved to D5/D6 since D1/D2 are used by SIM:
 *      - GPS TX  -> ESP8266 D5 (GPIO 14) [GPS_RX_PIN]
 *      - GPS RX  -> ESP8266 D6 (GPIO 12) [GPS_TX_PIN]
 *      - GPS VCC -> 3.3V / 5V (check module regulator)
 *      - GPS GND -> Common GND
 *
 * Required Arduino Libraries:
 *   - TinyGPSPlus (by Mikal Hart)
 */

#include <ESP8266WiFi.h>
#include <ESP8266HTTPClient.h>
#include <WiFiClientSecureBearSSL.h>
#include <SoftwareSerial.h>
#include <TinyGPSPlus.h>

// ============================================================================
// 1. Network & Server Configuration
// ============================================================================

// Cellular APN (Thailand: AIS = "internet", True = "internet", dtac = "www.dtac.co.th")
const char* SIM_APN        = "internet";
const char* SIM_APN_USER   = "";
const char* SIM_APN_PASS   = "";

// Optional Wi-Fi / Hotspot fallback (leave "" to use SIM cellular data only)
const char* WIFI_SSID      = "E";
const char* WIFI_PASSWORD  = "eeeeeeee";

// Your deployed Render or VPS endpoint (HTTPS or HTTP)
// Note: 2G SIM800L only supports TLS 1.0/1.1; for HTTPS on Render use a 4G module (A7670/SIM7600)
// or point to an HTTP VPS / Cloudflare proxy endpoint.
const char* SERVER_URL     = "https://rod-khayaa-82wf.onrender.com/api/truck/location";
// Optional: set matching DEVICE_API_KEY env var on Render/VPS to lock down updates
const char* DEVICE_API_KEY = "";

// ============================================================================
// 2. Pin Definitions (NodeMCU / Wemos D1 Mini)
// ============================================================================

static const int SIM_RX_PIN = 5;  // D1 (connect to SIM TX)
static const int SIM_TX_PIN = 4;  // D2 (connect to SIM RX)
static const uint32_t SIM_BAUD = 115200; // A7670C defaults to 115200 baud

static const int GPS_RX_PIN = 14; // D5 (connect to GPS TX)
static const int GPS_TX_PIN = 12; // D6 (connect to GPS RX)
static const uint32_t GPS_BAUD = 9600;

TinyGPSPlus gps;
SoftwareSerial simSerial(SIM_RX_PIN, SIM_TX_PIN);
SoftwareSerial gpsSerial(GPS_RX_PIN, GPS_TX_PIN);

unsigned long lastPostMs = 0;
const unsigned long POST_INTERVAL_MS = 5000; // Send GPS ping every 5 seconds
unsigned long lastSimAttemptMs = 0;
const unsigned long SIM_RETRY_COOLDOWN_MS = 30000; // Wait 30s before retrying SIM init if disconnected
bool simGprsReady = false;

// ============================================================================
// SIM Module AT Command Helpers
// ============================================================================

String sendAT(const String& cmd, uint32_t timeoutMs = 2000, const char* expect = "OK") {
  while (simSerial.available()) simSerial.read();

  if (cmd.length() > 0) {
    simSerial.println(cmd);
  }

  String response;
  unsigned long start = millis();
  while (millis() - start < timeoutMs) {
    while (simSerial.available()) {
      char c = (char)simSerial.read();
      response += c;
    }
    if (expect != nullptr && response.indexOf(expect) != -1) {
      break;
    }
    delay(10);
  }
  return response;
}

bool initSimGprs() {
  lastSimAttemptMs = millis();
  simSerial.listen();
  Serial.println("[SIM] Checking modem...");

  // Auto-detect common SIM baud rates (115200 first for A7670C/SIM7600, 9600 for SIM800L)
  const uint32_t baudRates[] = { 115200, 9600, 38400 };
  bool atOk = false;
  for (uint32_t baud : baudRates) {
    simSerial.begin(baud);
    delay(100);
    for (int i = 0; i < 3; i++) {
      String res = sendAT("AT", 600, "OK");
      if (res.indexOf("OK") != -1) {
        Serial.printf("[SIM] Modem responded at %lu baud!\n", (unsigned long)baud);
        // Step A7670C down to 9600 baud so SoftwareSerial stays rock-solid alongside GPS
        if (baud != 9600) {
          sendAT("AT+IPR=9600", 1000);
          simSerial.begin(9600);
          delay(100);
        }
        atOk = true;
        break;
      } else if (res.length() > 0) {
        Serial.printf("[SIM] Raw bytes at %lu baud: %s\n", (unsigned long)baud, res.c_str());
      }
      delay(150);
    }
    if (atOk) break;
  }

  if (!atOk) {
    simSerial.begin(SIM_BAUD);
    Serial.println("[SIM] No response on D1/D2 (will retry in 30s).");
    gpsSerial.listen();
    return false;
  }

  sendAT("ATE0", 1000); // Disable command echo

  // Wait briefly for cellular network registration
  for (int i = 0; i < 10; i++) {
    String reg = sendAT("AT+CREG?", 1000);
    if (reg.indexOf(",1") != -1 || reg.indexOf(",5") != -1) {
      break;
    }
    delay(1000);
  }

  // Configure GPRS bearer profile (SIM800/SIM900/A7670 compatible)
  sendAT("AT+SAPBR=3,1,\"Contype\",\"GPRS\"", 2000);
  sendAT(String("AT+SAPBR=3,1,\"APN\",\"") + SIM_APN + "\"", 2000);
  if (strlen(SIM_APN_USER) > 0) {
    sendAT(String("AT+SAPBR=3,1,\"USER\",\"") + SIM_APN_USER + "\"", 2000);
    sendAT(String("AT+SAPBR=3,1,\"PWD\",\"") + SIM_APN_PASS + "\"", 2000);
  }

  // Open bearer (ignore error if already open)
  sendAT("AT+SAPBR=1,1", 8000);
  String ipCheck = sendAT("AT+SAPBR=2,1", 2000);
  Serial.println("[SIM] Bearer status: " + ipCheck);

  simGprsReady = ipCheck.indexOf(".") != -1 && ipCheck.indexOf("0.0.0.0") == -1;

  // Fallback PDP activation for 4G LTE modules (A7670 / SIM7600)
  if (!simGprsReady) {
    sendAT(String("AT+CGDCONT=1,\"IP\",\"") + SIM_APN + "\"", 2000);
    String net = sendAT("AT+NETOPEN", 5000);
    simGprsReady = (net.indexOf("OK") != -1 || net.indexOf("already") != -1);
  }

  gpsSerial.listen();
  return simGprsReady;
}

bool postLocationViaSim(const String& payload) {
  if (!simGprsReady) {
    if (millis() - lastSimAttemptMs < SIM_RETRY_COOLDOWN_MS) {
      return false;
    }
    if (!initSimGprs()) {
      return false;
    }
  }

  simSerial.listen();

  sendAT("AT+HTTPTERM", 1000); // Clean up any previous HTTP session
  if (sendAT("AT+HTTPINIT", 2000).indexOf("OK") == -1) {
    Serial.println("[SIM] AT+HTTPINIT failed, resetting GPRS...");
    simGprsReady = false;
    gpsSerial.listen();
    return false;
  }

  sendAT("AT+HTTPPARA=\"CID\",1", 1500);
  sendAT(String("AT+HTTPPARA=\"URL\",\"") + SERVER_URL + "\"", 2000);
  sendAT("AT+HTTPPARA=\"CONTENT\",\"application/json\"", 1500);

  if (strlen(DEVICE_API_KEY) > 0) {
    sendAT(String("AT+HTTPPARA=\"USERDATA\",\"X-API-Key: ") + DEVICE_API_KEY + "\"", 1500);
  }

  if (String(SERVER_URL).startsWith("https://")) {
    sendAT("AT+HTTPSSL=1", 1500);
  }

  // Send JSON body
  String dataCmd = "AT+HTTPDATA=" + String(payload.length()) + ",5000";
  if (sendAT(dataCmd, 3000, "DOWNLOAD").indexOf("DOWNLOAD") == -1) {
    sendAT("AT+HTTPTERM", 1000);
    gpsSerial.listen();
    return false;
  }

  simSerial.print(payload);
  sendAT("", 2000, "OK");

  // Trigger HTTP POST (1 = POST)
  String actionRes = sendAT("AT+HTTPACTION=1", 12000, "+HTTPACTION:");
  Serial.println("[SIM] POST -> " + actionRes);

  bool ok = actionRes.indexOf(",200,") != -1 || actionRes.indexOf(",201,") != -1;
  if (!ok && actionRes.indexOf(",60") != -1) {
    // 601/603/604 = network/DNS error -> re-init bearer on next tick
    simGprsReady = false;
  }

  sendAT("AT+HTTPTERM", 1000);
  gpsSerial.listen();
  return ok;
}

bool postLocationViaWifi(const String& payload) {
  HTTPClient http;
  bool started = false;

  std::unique_ptr<BearSSL::WiFiClientSecure> secureClient(new BearSSL::WiFiClientSecure);
  WiFiClient plainClient;

  if (String(SERVER_URL).startsWith("https://")) {
    secureClient->setInsecure();
    started = http.begin(*secureClient, SERVER_URL);
  } else {
    started = http.begin(plainClient, SERVER_URL);
  }

  if (!started) return false;

  http.addHeader("Content-Type", "application/json");
  if (strlen(DEVICE_API_KEY) > 0) {
    http.addHeader("X-API-Key", DEVICE_API_KEY);
  }

  int statusCode = http.POST(payload);
  Serial.printf("[WiFi] POST %s -> HTTP %d\n", payload.c_str(), statusCode);
  http.end();
  return statusCode >= 200 && statusCode < 300;
}

// ============================================================================
// Setup & Main Loop
// ============================================================================

void setup() {
  Serial.begin(115200);
  simSerial.begin(SIM_BAUD);
  gpsSerial.begin(GPS_BAUD);

  if (strlen(WIFI_SSID) > 0) {
    WiFi.mode(WIFI_STA);
    WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
    Serial.print("[WiFi] Connecting");
    unsigned long start = millis();
    while (WiFi.status() != WL_CONNECTED && millis() - start < 8000) {
      delay(400);
      Serial.print(".");
    }
    Serial.println(WiFi.status() == WL_CONNECTED ? "\n[WiFi] Connected!" : "\n[WiFi] Not found, using SIM.");
  } else {
    WiFi.mode(WIFI_OFF);
  }

  initSimGprs();
  gpsSerial.listen();
}

void loop() {
  while (gpsSerial.available() > 0) {
    gps.encode(gpsSerial.read());
  }

  if (millis() - lastPostMs >= POST_INTERVAL_MS) {
    lastPostMs = millis();

    if (!gps.location.isValid() || gps.location.age() > 5000) {
      if (gps.charsProcessed() < 10) {
        Serial.println("[GPS] No NMEA data on D5/D6 — check GPS TX -> D5 & power.");
      } else {
        Serial.printf(
          "[GPS] Waiting for satellite fix (chars=%lu, sats=%u) — place antenna near window/outdoors.\n",
          gps.charsProcessed(),
          gps.satellites.value()
        );
      }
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

    if (strlen(WIFI_SSID) > 0 && WiFi.status() == WL_CONNECTED) {
      if (!postLocationViaWifi(payload)) {
        postLocationViaSim(payload);
      }
    } else {
      postLocationViaSim(payload);
    }
  }
}
