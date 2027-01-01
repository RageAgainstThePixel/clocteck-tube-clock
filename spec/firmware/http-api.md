# HTTP API (`FW-API`)

Plain HTTP on port 80. All responses except `/health` are `application/json`. Query-string arguments only, except the effect and preset routes in [effects.md](effects.md) §6, which take a JSON body ≤ 1024 bytes (OQ-26). Every successful write returns the full state (FW-API-003), so clients never need a second round trip; the effect/preset routes return the effect instead (they say so).

## Routes

| ID | Method, path | Arguments | Success | Errors | Status |
|---|---|---|---|---|---|
| FW-API-010 | `GET /health` | — | `200 text/plain` body `ok` | — | Done |
| FW-API-011 | `GET /api/state` | — | `200` state object | 401 | Done |
| FW-API-012 | `POST /api/tube` | `t` = `1`–`6` or `all`; `h` 0–360; `s` 0–100 | `200` state, saved | 400, 401 | Done |
| FW-API-013 | `POST /api/brightness` | `v` 0–255 | `200` state, saved | 400, 401 | Done |
| FW-API-014 | `POST /api/hours` | `format` = `12` or `24` | `200` state, saved | 400, 401 | Done |
| FW-API-015 | `POST /api/tz` | `tz` = POSIX TZ rule, 1–47 printable ASCII chars without space, `"`, `'`, `\` | `200` state, saved, NTP reconfigured | 400, 401 | Done |
| FW-API-021 | `POST /api/mode` | — | — | — | Superseded by the effect and preset routes in [effects.md](effects.md) §6 (FW-FX-060..068) |
| FW-API-016 | `POST /api/attention` | `h` 0–360; `s` 0–100; `ms` 1–30000 (default 5000); `blink` 0 or 1 (default 0); `beep` 0 or 1 (default 0, FW-ATT-010) | `200` state with `attention:true`; nothing saved | 400, 401 | Done. `beep` is accepted and validated. The default build drives the buzzer, but the beep has not been heard on the clock (FW-ATT-010, checklist 11). |
| FW-API-017 | `DELETE /api/attention` | — | `200` state with `attention:false` | 401 | Done |
| FW-API-018 | `POST /api/restart` | — | `200 {"ok":true}` then reboot ~100 ms after the response is flushed | 401 | Done (API test; the reboot itself is manual checklist 12; the emulator exits) |
| FW-API-019 | any other path | — | — | `404 {"error":"not found"}` | Done |
| FW-API-020 | known path, wrong method | — | — | `405 {"error":"method not allowed"}` with `Allow` header | Done. Paths under `/api/` check the token first, so without one the answer is `401`, not `405` (FW-SEC-005). |

## State object (FW-API-030)

```json
{
  "version": "0.2.0-3-gabc1234",
  "time": "13:05:09",
  "tz": "EST5EDT,M3.2.0,M11.1.0",
  "is24h": false,
  "brightness": 99,
  "preset": "rainbow-wave",
  "effect": { "pattern": "wave" },
  "display": { "hours": 12, "leadingZero": true, "seconds": true, "transition": "cut" },
  "attention": false,
  "tubes": [{ "h": 241, "s": 100 }, { "h": 241, "s": 100 }, { "h": 241, "s": 100 },
            { "h": 241, "s": 100 }, { "h": 241, "s": 100 }, { "h": 241, "s": 100 }],
  "timeSource": "ntp",
  "lastSync": "2026-11-03T17:04:12Z",
  "rejectedSyncs": 0,
  "uptimeS": 7512,
  "resetReason": "Power On",
  "rssi": -48,
  "txDbm": 10,
  "ledRetries": 0,
  "ledDropped": 0,
  "crash": null
}
```

| ID | Field | Rule | Status |
|---|---|---|---|
| FW-API-031 | `version` | The build's `git describe --tags --always --dirty` string without the leading `v`, e.g. `0.2.0`, `0.2.0-3-gabc1234` or `0.2.0-dirty`. Passed in by the build scripts as `-DTUBECLOCK_VERSION="..."`; a build without it fails rather than defaulting. The same string is used in `serverInfo.version` (FW-MCP-021) and the boot log. Tag `v0.1.0` exists, so builds read like `0.1.0-7-g1055b61`; a checkout that cannot see a `v` tag gets the bare commit hash, e.g. `fcd978d-dirty`. | Done (VER-013) |
| FW-API-032 | `time` | Local time `HH:MM:SS` (24-hour, regardless of `is24h`), or the string `unset` while the time is unknown (FW-TIME-004). | Done |
| FW-API-033 | `tz` | The saved POSIX TZ rule, echoed verbatim. | Done |
| FW-API-034 | `brightness` | 0–255, the saved value. | Done |
| FW-API-035 | `attention` | `true` while a flash is showing. | Done |
| FW-API-036 | `tubes` | Exactly 6 entries (the clock has six tubes, OQ-19), index 0 = leftmost tube as seen from the front. `h` 0–360, `s` 0–100. Value is always 100; brightness is global. | Done |
| FW-API-037 | `timeSource` | `"ntp"`, `"rtc"` or `"none"`: where the current time came from (FW-TIME-006). | Done (`TimeSync::source`, host-tested; API test). The default build sets the RTC's pins, but only the host test has been seen to reach `"rtc"` (checklist 10). |
| FW-API-038 | `uptimeS`, `resetReason`, `ip`, `rssi`, `freeHeap` | Diagnostics. `uptimeS` is whole seconds since boot (from `micros64()`, so it does not wrap at 49 days). `resetReason` is why the chip last started, in the ESP8266 core's own words (`ESP.getResetReason()`): `Power On`, `Hardware Watchdog`, `Exception`, `Software Watchdog`, `Software/System restart` (OTA, `/api/restart`), `Deep-Sleep Wake` or `External System`; the boot log line carries it too. `rssi` is the router's signal in dBm (`WiFi.RSSI()`), `null` while not connected. `txDbm` is the transmit power the clock picked from it (FW-HW-012). | Partial: `uptimeS`, `resetReason` and `rssi` done (API test checks their form; the emulator always says `Power on`). `ip` and `freeHeap` planned. |
| FW-API-039 | `hostname` | The compiled-in hostname (`tubeclock`). | Done (`mcp-test.mjs` needs it to send a valid `Host` to the emulator, since VER-005 keeps it from reading `FW_HOSTNAME`) |
| FW-API-041 | `preset`, `effect`, `display` | Per FW-FX-069: `preset` name or `null`, `effect.pattern`, and the display options summary. `tubes` always holds the saved per-tube colors (the `tubes` pattern's palette), not what the effect is showing now. | Done |
| FW-API-042 | `crash` | `null`, unless the chip last started from `Hardware Watchdog`, `Exception` or `Software Watchdog`; then what the core recorded (`resetInfo`): `{"exccause": n, "epc1", "epc2", "epc3", "excvaddr", "depc"}`, the addresses as `"0x%08x"` strings. The boot log line carries it too. `npm run fw:decode-crash [-- host]` turns the code addresses into functions and source lines with the matching ELF, which `build.sh` keeps as `firmware/build/device/tubeclock-<version>.elf`; a crash from a build whose ELF is gone cannot be decoded. Any later restart, an OTA update included, replaces it. | Done: API test checks the form (and `null` on the emulator); `decode-crash.mjs` checked against the v0.4.0 ELF. Real crashes since v0.5.0 decoded to `wDev_ProcessFiq`. `epc1` after a hardware watchdog can be left over from an earlier interrupt, so it does not prove where the chip stopped; hence FW-API-043. |
| FW-API-043 | `crash.step`, `crash.upS`, `crash.txDbm` | What the firmware was doing when it stopped, how many seconds it had run, and its transmit power. `StepRecorder` (core) writes the step to RTC user memory on every change; the record survives a watchdog or exception restart but not a power cut, and starts at word 32 because the bootloader uses the words before it. Steps: `starting`, `idle` (between loops, where the SDK works), `wifi`, `web`, `mdns`, `ota`, `time`, `save`, `frame` (working out the picture), `leds` (sending it to the LEDs). All three fields are absent when no valid record was found. | Done: `testStepRecord` host-tests the record; the API test checks the form. Seen after a real crash on 2027-01-01 (v0.7.0: `leds`, 35888 s, 20 dBm). |
| FW-API-044 | `ledRetries`, `ledDropped` | LED frames sent again, and frames given up on, because an interrupt took too long (FW-HW-013), counted since boot. | Done: API test checks the form (the emulator has no LEDs, so both stay 0). `npm run fw:decode-crash` prints them with the uptime. |
| FW-API-040 | `lastSync`, `rejectedSyncs` | Time-sync health (FW-TIME-016): `lastSync` is `"YYYY-MM-DDTHH:MM:SSZ"` or `null`, `rejectedSyncs` an integer. | Done |

## General rules

| ID | Requirement | Status |
|---|---|---|
| FW-API-001 | All numbers in arguments MUST be whole decimal integers within range; anything else (empty, sign only, junk, overflow) is `400`. | Done |
| FW-API-002 | A `400` body is `{"error":"<message>"}` where the message names the valid form, e.g. `need v=0-255`. Messages never echo the offending value (keeps responses bounded and safe to log). | Done |
| FW-API-003 | Every successful write returns the state object exactly as `GET /api/state` would. | Done |
| FW-API-004 | Writes that change saved settings persist them before responding (FW-SET-003). `/api/attention` never persists. | Done |
| FW-API-005 | Argument values are percent-decoded by the server; the `tz` argument MUST be sent URL-encoded by clients (it contains commas and `+`/`-`). | Done |
| FW-API-006 | Responses carry no `Access-Control-*` headers. Browsers are not a supported client (see FW-SEC-012). | Done |
| FW-API-007 | Unknown arguments are ignored. | Done |
| FW-API-008 | `/api/tube` with `t=all` sets all six tubes to the same `h`,`s`. With `t=N` only that tube changes. | Done |
| FW-API-009 | The HTTP responses MUST be well-formed (parsable by strict parsers such as .NET's), unlike the stock firmware. | Done (ESP8266WebServer; the API test's strict `fetch` cites it, VER-012) |

## Example

```bash
curl -H "Authorization: Bearer $FW_API_TOKEN" -X POST "http://tubeclock.local/api/attention?h=30&s=100&ms=3000&blink=1"
```
