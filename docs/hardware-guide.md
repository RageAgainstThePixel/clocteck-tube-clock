# Hardware and first-time flashing guide

This guide is for anyone who wants to install the custom firmware on a ClocTeck CT-001 but hasn't worked with the clock's hardware before. You only need to open the clock for the initial install (or serial recovery later). Once the new firmware is running, you can update it over Wi-Fi.

If you only want to use the CLI with the original firmware, you do not need to open the clock. See [stock firmware](stock-firmware.md).

## Identify the clock

The [Clocteck CT-001](https://clocteck.com/products/6-tube-clock) is a WiFi LED Nixie Tube Clock, sold widely on Amazon.

![Assembled six-digit ClocTeck CT-001 clock](images/hardware/01-clock.jpg)

| Part | What to look for |
| --- | --- |
| Model | ClocTeck CT-001 |
| Circuit board | `Nixie Clock V4.5.1` printed on the PCB |
| Processor | Espressif ESP8285 (ESP8266 family, 1 MB embedded flash) |
| USB-C connector | 5 V power only, not a USB data/serial connection |
| Programming header | Six unpopulated holes marked `JP1` |

Check the PCB revision rather than relying solely on the external model label. Other board revisions may have different wiring.

![PCB silkscreen identifying Nixie Clock V4.5.1](images/hardware/05a-board-revision.jpg)

## What you need

- A small Phillips #1 screwdriver to open the base.
- A **USB-to-TTL serial adapter with 3.3 V signal levels** (for example, an Adafruit FTDI Friend configured for 3.3 V logic).
- Three jumper wires and a way to make reliable contact with the unpopulated JP1 pads. A soldered pin header or suitable test probes work; avoid loose wires touching adjacent pads.
- The clock's normal USB-C power cable and USB power adapter.
- A computer with a serial programming tool. The walkthrough below uses [esptool v5](https://docs.espressif.com/projects/esptool/en/latest/esp8266/).

![Adafruit FTDI Friend, showing TX, RX, GND and VCC](images/hardware/06-ftdi.jpg)

The adapter's UART signal voltage and its VCC output are separate settings. Use 3.3 V signals; leave the VCC output disconnected.

![FTDI Friend rear voltage-selection markings](images/hardware/06b-ftdi-back.jpg)

## 1. Connect the serial adapter

Unplug the clock and expose the underside of the board. You should not need to disassemble the individual acrylic digits. Locate JP1 along the rear edge, beside the USB-C connector. The **square pad is pin 1**, at the end closest to USB-C. Use this pad to establish the numbering if the board is rotated relative to the photos.

![Clock with wooden base removed, showing the PCB, JP1 and USB-C power connector](images/hardware/03-open-base.jpg)

![JP1 six-pin programming header showing pin numbering, required UART connections and unused pads](images/hardware/04-jp1.jpg)

```text
     Closest to USB-C  →  away from USB-C
           ↓
     JP1  [1]  (2)  (3)  (4)  (5)  (6)
           5V   RX   TX  IO0   ?   GND
                ↑    ↓              │
     FTDI      TXD  RXD            GND
```

| JP1 pin | Meaning | Adapter connection |
| --- | --- | --- |
| 1 | 5 V | Leave disconnected |
| 2 | ESP RX | TXD |
| 3 | ESP TX | RXD |
| 4 | GPIO0 / boot select | Leave disconnected if using button 1 |
| 5 | Unidentified | Leave disconnected |
| 6 | Ground | GND |

**Only connect TX, RX and GND.** TX from one device goes to RX on the other. The clock gets power from its own USB-C cable; never connect the adapter's power output to JP1. Verify that the adapter uses 3.3 V logic before connecting it.

![Three-wire serial connection between the clock and FTDI Friend, with separate USB power connectors](images/hardware/07-serial-wiring.jpg)

## 2. Enter the bootloader

The four rear buttons are also connected to ESP GPIO pins. Button 1 (closest to USB-C) is connected to GPIO0, so you can use it instead of manually grounding JP1 pin 4.

![Rear controls showing button 1 nearest the USB-C power connector](images/hardware/02-rear-controls.jpg)

1. With the clock unplugged, hold down button 1.
2. Plug the clock's USB-C power cable in while holding the button.
3. Wait a few seconds, then let go.

The processor should now be waiting for serial programming commands. Pressing the button while the clock is already running won't put it into the bootloader. If a power cycle isn't working, make sure the clock has actually lost power; a connected serial adapter can sometimes backfeed a device.

For the commands below, replace `/dev/ttyUSB0` with the adapter's actual serial port (e.g. `COM4` on Windows). The examples use esptool v5 and Bash line continuations.

```bash
esptool --chip esp8266 --port /dev/ttyUSB0 \
  --before no-reset --after no-reset flash-id
```

Look for `ESP8285`, typically reported as `ESP8285N08`, and a detected flash size of 1 MB. Stop if the processor or flash size differs from this guide.

> [!NOTE]
> The buzzer can sound continuously once the flasher stub is running. Tape can be placed on the piezo speaker to reduce volume during flash write. Do not disconnect power during a flash write, but it is fine to power off after a read or completed, verified write.

## 3. Back up the original firmware

Do this before writing anything to the clock. The project's [firmware instructions](../firmware/README.md#first-install-over-jp1) include a backup and flash workflow with verification. If using esptool directly, read all 1 MB twice and compare the files:

```bash
esptool --chip esp8266 --port /dev/ttyUSB0 \
  --before no-reset --after no-reset \
  read-flash 0x0 0x100000 factory.bin

esptool --chip esp8266 --port /dev/ttyUSB0 \
  --before no-reset --after no-reset \
  read-flash 0x0 0x100000 factory-verify.bin

sha256sum factory.bin factory-verify.bin
```

Each file should be 1,048,576 bytes and both hashes should match. Keep a private copy somewhere other than the development computer. The backup may contain your Wi-Fi credentials; do not upload it to a public repository. Power off the clock while you prepare the replacement firmware.

## 4. Build and flash the replacement

Follow the [firmware build instructions](../firmware/README.md#device-build), including the `.env` setup. The custom firmware reads the Wi-Fi credentials at build time, so make sure they are correct before flashing. The native Linux build command is `sh firmware/scripts/build.sh` from the repository root.

The output is `firmware/build/device/tubeclock.ino.bin`. The ESP8285 build should use the DOUT flash mode and a 1 MB flash layout. The build script also checks that the binary fits within the OTA image size limit.

Use the repository's [first-install workflow](../firmware/README.md#first-install-over-jp1) or, if you already made and verified a full backup manually as above, use esptool:

```bash
esptool --chip esp8266 image-info firmware/build/device/tubeclock.ino.bin

# With the clock back in bootloader mode:
esptool --chip esp8266 --port /dev/ttyUSB0 \
  --before no-reset --after no-reset \
  write-flash 0x0 firmware/build/device/tubeclock.ino.bin
```

Check the image information before writing. Do not erase the entire flash as part of this procedure, and do not disconnect power until the write and its automatic verification have completed successfully. If using the project's Node flashing tool, it expects backups made by its own backup tool in `clock/backups/`.

## 5. Verify normal operation

Disconnect the clock's power and the serial adapter, then power the clock normally (without holding a button). The replacement firmware should start and join the configured 2.4 GHz Wi-Fi network.

Find the clock in your router's DHCP client list, or use its mDNS hostname if available. Visit `http://<clock-ip>/health` in a browser; you should see `ok`. The [CLI and API](../README.md#cli) can then be used to control the display and check its time synchronization.

Before reassembling the case, test an [OTA update](../firmware/README.md#updating-over-wi-fi) using the known-good firmware image. The clock needs to connect back to the computer on a dynamic TCP port during the upload. If the invitation/authentication works but the upload times out, check the computer's firewall for that incoming connection.

## Troubleshooting

| Problem | Check |
| --- | --- |
| Nothing appears when USB-C on the clock is connected to a computer | This port only supplies power. Connect the USB-to-TTL adapter to JP1 for serial access. |
| USB adapter appears in `lsusb`, but there is no serial port | Check the USB serial driver and OS permissions. On Linux, an updated kernel with an older running kernel can also cause missing driver modules until you reboot. |
| `esptool` reports no serial data | Check the port, TX/RX crossing, common ground, reliable pad contact and 3.3 V logic. Power-cycle with button 1 held to enter the bootloader. |
| Clock lights up as usual rather than entering the loader | Make sure button 1 is held before applying power. |
| Clock does not appear on Wi-Fi after flashing | Verify the configured 2.4 GHz SSID/password and check DHCP leases. If necessary, recover over JP1. |
| `tubeclock.local` does not resolve | Try the clock's assigned IP address instead. A DHCP reservation makes future management easier. |
| OTA authenticates but cannot connect back | Check the computer's inbound TCP firewall. The OTA connection isn't just UDP port 8266 to the clock. |

For the detailed board analysis and GPIO assignments, see [hardware specification](../spec/firmware/hardware.md). Keep the original flash backup and serial adapter for recovery if needed.
