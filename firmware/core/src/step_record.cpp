#include "clock_core/step_record.h"

namespace clock_core {

const char* stepName(Step step) {
  switch (step) {
    case Step::kStarting: return "starting";
    case Step::kIdle: return "idle";
    case Step::kWifi: return "wifi";
    case Step::kWeb: return "web";
    case Step::kMdns: return "mdns";
    case Step::kOta: return "ota";
    case Step::kTime: return "time";
    case Step::kSave: return "save";
    case Step::kFrame: return "frame";
    case Step::kLeds: return "leds";
  }
  return "unknown";
}

StepSnapshot StepRecorder::read() const {
  StepSnapshot s;
  const uint32_t word = words_[0];
  const uint8_t step = static_cast<uint8_t>(word >> 8);
  if (step >= kStepCount || word != encode(static_cast<Step>(step))) return s;
  s.valid = true;
  s.step = static_cast<Step>(step);
  s.uptimeS = words_[1];
  s.txDbm = static_cast<int>(words_[2]);
  return s;
}

}  // namespace clock_core
