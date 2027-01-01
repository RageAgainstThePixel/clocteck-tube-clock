#pragma once

#include <array>
#include <cstddef>
#include <cstdint>

#include "clock_core/display.h"

namespace clock_core {

constexpr size_t kLedBytes = kLedCount * 3;

/// The frame as the WS2812 chain takes it: green, red, blue for each LED (FW-HW-003).
std::array<uint8_t, kLedBytes> packGrb(const Frame& frame);

/// FW-API-044: how often sending was cut short, since boot.
struct LedStats {
  uint32_t retries = 0;  // sent again after an interrupt took too long
  uint32_t dropped = 0;  // given up on; the next frame replaces it
};

/// FW-HW-013: tries before a frame is dropped.
constexpr int kLedSendTries = 4;

/// FW-HW-013: sends one frame. `waitLatch()` returns once the LEDs are ready for a new frame, and
/// `sendOnce()` returns false when an interrupt between two LEDs took so long that the LEDs may have
/// taken the pause for the end of the frame. It stops there, so no LED gets another one's color, and
/// the frame is sent again from the start. No Arduino dependency.
template <typename WaitLatch, typename SendOnce>
bool sendLedFrame(WaitLatch waitLatch, SendOnce sendOnce, LedStats& stats) {
  for (int i = 0; i < kLedSendTries; i++) {
    if (i) stats.retries++;
    waitLatch();
    if (sendOnce()) return true;
  }
  stats.dropped++;
  return false;
}

}  // namespace clock_core
