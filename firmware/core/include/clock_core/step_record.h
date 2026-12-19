#pragma once

#include <cstddef>
#include <cstdint>

namespace clock_core {

/// FW-API-043: what the firmware is doing, coarse enough to write down on every change.
enum class Step : uint8_t {
  kStarting,  // setup()
  kIdle,      // between two runs of loop(), where the SDK does its own work
  kWifi,      // connecting, transmit power
  kWeb,       // HTTP and MCP requests
  kMdns,
  kOta,
  kTime,   // SNTP and the RTC chip
  kSave,   // EEPROM or LittleFS
  kFrame,  // working out the picture
  kLeds,   // sending it, with interrupts off
};
constexpr uint8_t kStepCount = 10;

/// The name the state reports, e.g. "leds".
const char* stepName(Step step);

/// What the record held when the chip restarted.
struct StepSnapshot {
  bool valid = false;  // false after a power cut, or from firmware that kept no record
  Step step = Step::kStarting;
  uint32_t uptimeS = 0;
  int txDbm = 0;
};

/// FW-API-043: keeps the current step in memory that survives a watchdog restart, so the next start can
/// say what was running when the chip froze. On the device `words` is RTC user memory; a write is one
/// store, cheap enough for every frame. No Arduino dependency.
class StepRecorder {
 public:
  static constexpr size_t kWords = 3;

  explicit StepRecorder(volatile uint32_t* words) : words_(words) {}

  /// Reads the previous run's record. Call it once, before the first set().
  StepSnapshot read() const;

  void set(Step step) {
    current_ = step;
    words_[0] = encode(step);
  }
  Step current() const { return current_; }
  void setUptime(uint32_t seconds) { words_[1] = seconds; }
  void setTxDbm(int dbm) { words_[2] = static_cast<uint32_t>(dbm); }

 private:
  static constexpr uint32_t kMagic = 0x57E90000;  // the low half is the step and its complement
  static constexpr uint32_t encode(Step step) {
    return kMagic | static_cast<uint32_t>(step) << 8 | (static_cast<uint32_t>(step) ^ 0xFF);
  }

  volatile uint32_t* words_;
  Step current_ = Step::kStarting;
};

/// Marks a step for as long as it is in scope, then goes back to the one it interrupted.
class StepScope {
 public:
  StepScope(StepRecorder& recorder, Step step) : recorder_(recorder), before_(recorder.current()) { recorder_.set(step); }
  ~StepScope() { recorder_.set(before_); }
  StepScope(const StepScope&) = delete;
  StepScope& operator=(const StepScope&) = delete;

 private:
  StepRecorder& recorder_;
  Step before_;
};

}  // namespace clock_core
