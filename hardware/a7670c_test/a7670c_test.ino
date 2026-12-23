#include <SoftwareSerial.h>
#include <ESP8266WiFi.h>

// ESP8266 <-> A7670C Wiring (using raw GPIO numbers so it compiles on any ESP8266 board):
// A7670C TX -> D1 (GPIO5)
// A7670C RX -> D2 (GPIO4)
static const uint8_t SIM_RX_PIN = 5;
static const uint8_t SIM_TX_PIN = 4;

SoftwareSerial simSerial(SIM_RX_PIN, SIM_TX_PIN);

void runAT(const char* label, const char* cmd, unsigned long waitMs = 1500) {
  Serial.println();
  Serial.print("--- ");
  Serial.print(label);
  Serial.print(" (");
  Serial.print(cmd);
  Serial.println(") ---");

  while (simSerial.available()) {
    simSerial.read();
  }

  simSerial.println(cmd);

  unsigned long start = millis();
  while (millis() - start < waitMs) {
    while (simSerial.available()) {
      Serial.write(simSerial.read());
    }
    yield();
  }
  Serial.println();
}

void setup() {
  Serial.begin(115200);
  delay(300);

  WiFi.mode(WIFI_OFF);
  WiFi.forceSleepBegin();
  delay(10);

  Serial.println("\n==========================================");
  Serial.println("  A7670C Diagnostic + AT Passthrough");
  Serial.println("==========================================");

  simSerial.begin(115200);
  delay(300);
  simSerial.println("AT+IPR=9600");
  delay(300);
  simSerial.begin(9600);
  delay(300);

  runAT("1. Modem AT (9600 baud)", "AT", 1500);
  runAT("2. SIM Card Status (expect READY)", "AT+CPIN?", 1500);
  runAT("3. Signal Strength (0-31, 99=none)", "AT+CSQ", 1500);
  runAT("4. SMS Text Mode", "AT+CMGF=1", 1500);
  runAT("5. Select SIM SMS Storage", "AT+CPMS=\"SM\",\"SM\",\"SM\"", 1500);

  Serial.println("\n==========================================");
  Serial.println("  Diagnostic complete!");
  Serial.println("  You can now type AT commands manually.");
  Serial.println("  (Set Serial Monitor to Both NL & CR)");
  Serial.println("==========================================");
}

void loop() {
  while (Serial.available()) {
    simSerial.write(Serial.read());
  }
  while (simSerial.available()) {
    Serial.write(simSerial.read());
  }
}
