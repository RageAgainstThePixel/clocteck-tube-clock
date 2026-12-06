#include "clock_core/tx_power.h"

namespace clock_core {

int TxPowerControl::needDbm(int rssi) {
  const int need = kNeedOffsetDb - rssi;
  return need < kMinDbm ? kMinDbm : need > kMaxDbm ? kMaxDbm : need;
}

bool TxPowerControl::sample(bool connected, int rssi) {
  if (!connected) {
    haveAverage_ = false;
    if (dbm_ == kMaxDbm) return false;
    dbm_ = kMaxDbm;
    return true;
  }
  // A moving average over about four samples, so one odd reading moves nothing much.
  if (!haveAverage_) {
    averageQ4_ = rssi * 4;
    haveAverage_ = true;
  } else {
    averageQ4_ += (rssi * 4 - averageQ4_) / 4;
  }
  const int need = needDbm(averageRssi());
  if (need > dbm_) {
    dbm_ = need;
    return true;
  }
  // Settles 1 dB above the need, or on the floor when the floor is all that is needed.
  if (dbm_ - need >= kHysteresisDb || (need == kMinDbm && dbm_ > kMinDbm)) {
    dbm_ -= 1;
    return true;
  }
  return false;
}

}  // namespace clock_core
