#include "clock_core/led_send.h"

namespace clock_core {

std::array<uint8_t, kLedBytes> packGrb(const Frame& frame) {
  std::array<uint8_t, kLedBytes> out{};
  size_t n = 0;
  for (const Rgb& c : frame) {
    out[n++] = c.g;
    out[n++] = c.r;
    out[n++] = c.b;
  }
  return out;
}

}  // namespace clock_core
