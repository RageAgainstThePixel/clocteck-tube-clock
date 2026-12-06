#pragma once

#include <cstdint>

namespace clock_core {

/// FW-HW-012: picks the Wi-Fi transmit power from the router's signal, so the clock sends only as loud
/// as it needs to. RSSI is how well the clock hears the router; the rule assumes the router transmits at
/// about 20 dBm and asks for enough power to reach it at -70 dBm with 12 dB to spare, which works out to
/// `kNeedOffsetDb - rssi`. Power goes up at once, comes down 1 dB per sample, and only when the need is
/// kHysteresisDb or more below, so it does not hunt. Losing Wi-Fi goes straight to kMaxDbm so the clock
/// can always reconnect. No Arduino dependency.
class TxPowerControl {
 public:
  static constexpr int kMinDbm = 8;
  static constexpr int kMaxDbm = 20;
  static constexpr int kNeedOffsetDb = -38;  // assumed router 20 dBm, -70 dBm at the router, 12 dB margin
  static constexpr int kHysteresisDb = 2;
  /// How often the firmware calls sample().
  static constexpr uint32_t kSampleMs = 10000;

  /// The power the averaged signal calls for, within kMinDbm..kMaxDbm.
  static int needDbm(int rssi);

  /// One reading: `connected` false means no signal to go by. Returns true when dbm() changed.
  bool sample(bool connected, int rssi);

  int dbm() const { return dbm_; }
  /// The smoothed RSSI the decision used, or 0 before the first connected sample.
  int averageRssi() const { return haveAverage_ ? -((-averageQ4_ + 2) / 4) : 0; }  // RSSI is negative: round to nearest

 private:
  int dbm_ = kMaxDbm;
  bool haveAverage_ = false;
  int32_t averageQ4_ = 0;  // RSSI times 4, so the moving average keeps a fraction
};

}  // namespace clock_core
