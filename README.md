# Cardputer ADV 固件模拟器（M5Burner App 内置）· Cardputer ADV Firmware Emulator (built into M5Burner App)

中文 · English — 两种语言的内容都在本文件中，中文在前，英文在后。
Both languages are included in this file: Chinese first, then English.

---

## 中文

这是从 M5Burner App 里抽出来的 **M5Stack Cardputer ADV（ESP32-S3）固件模拟器** 源码：
在手机 WebView 或浏览器里直接跑未修改的 ESP32-S3 固件，不需要真机。

- 屏幕：240×135 ST7789（GPIO 引脚按 Cardputer ADV 原理图）
- 键盘：TCA8418 I2C 键盘（同时兼容初代 Cardputer 的 74HC138 矩阵）
- 外设：BMI270 IMU（含晃动）、ES8311 音频、microSD（SPI，CS=GPIO12）、CAP LoRa / GPS 扩展

App 里点「模拟」后会进 App 内页面 `local.html`，由 WebView 里的 **WASM 兼容模式** 引擎运行：

| 模式 | 引擎 | 说明 |
|---|---|---|
| 兼容模式（wasm） | `wasm/esp_emu_bg.wasm`（Rust → wasm-bindgen） | 跑在 WebView 里，支持整包固件、纯 app 镜像、虚拟 SD、外设协同 |

> 本仓库不包含 JIT 加速（原生 esp32sim）相关的代码。

### 目录

```
webview/                    跑在 WebView 里的前端（全部是明文 JS）
  local.html                入口页，CSP：default-src 'none'，只允许 self + wasm-unsafe-eval
  local.css                 页面样式
  local-init.js             一行：外壳贴图名 cardputer-adv.webp
  cardputer-setup.js        UI 装配层：创建 #m5-adv-board、240×135 画布、键盘贴图、模式切换、
                            加载固件并驱动运行
  cardputer-parts.js        外设协同仿真协议 ESP-EMU v1：手写 protobuf varint 编解码，
                            收发屏幕帧 / 按键 / 外设消息
  firmware-image.js         ESP32-S3 镜像判定：magic 0xE9、芯片 ID(offset 12 == 9)、段表校验、
                            分区表定位(0x8000 / 0x10000)、app 描述符 0xABCD5432
  meshtastic-boot.js        对 3 个已校验 SHA-256 的 Meshtastic 出厂应用镜像补齐启动区（bootloader + 分区表）

wasm/
  esp_emu.js                wasm-bindgen 生成的 JS 胶水（WasmEmulator 类），源自 Rust 内核
  LICENSE-Apache-2.0.txt    内核许可（Apache-2.0，Espressif Systems 版权）
  README.md                 接口与用法（中英双语）
```

### 调用链

```
App 详情页「模拟」
  └─ 原生 Activity 打开本地模拟器页面（WebView 加载 local.html）
       └─ cardputer-setup.js
            ├─ import pkg/esp_emu.js → 实例化 WasmEmulator('esp32s3')
            ├─ load_default_rom() → set_boot_from_rom(true)
            ├─ load 用户选的 .bin → sd_attach()（可选）→ run_batch() 循环
            └─ 屏幕帧 → <canvas id="m5-adv-screen">，键盘 → 外设协同协议
```

WASM 内核对外导出的能力（`wasm/esp_emu.js` 里的 `WasmEmulator`）：
`load_default_rom / load_firmware / load_app_elf / set_boot_from_rom / run_batch / run_until / restart /
sd_attach / gpio_set_input / gpio_state / uart_input / en_held / cosim_* / ble_* / net_* / wifi_* / camera_*` 等。

### 仓库里没有什么

- **`esp_emu_bg.wasm`**（约 7 MB）：是 WASM 内核的编译产物，属于二进制而不是源码，没有放进本仓库；
  需要跑兼容模式的话从 M5Burner APK 的 `assets/emulator/pkg/esp_emu_bg.wasm` 取，放到 `wasm/` 旁边即可。
- 外壳贴图 `cardputer-adv.webp`、`cardputer-keyboard.webp` 与 ROM ELF（`esp32s3_rev0_rom.elf`，来自 esp-rom-elfs）同样在 APK 的 assets 里。
- 安卓原生壳（Activity 等）不在本仓库。

### 许可

- 本项目新增代码（`webview/`）：MIT，见 `LICENSE`
- WASM 内核胶水与许可：Apache-2.0，见 `wasm/LICENSE-Apache-2.0.txt`

第三方组件与来源说明见 `THIRD_PARTY_NOTICES.md`。

---

## English

Source code of the **M5Stack Cardputer ADV (ESP32-S3) firmware emulator** extracted from the M5Burner App:
it runs unmodified ESP32-S3 firmware in a phone WebView or a browser — no real hardware needed.

- Display: 240×135 ST7789 (GPIOs per the Cardputer ADV schematic)
- Keyboard: TCA8418 I²C keyboard (also emulates the original Cardputer's 74HC138 key matrix)
- Peripherals: BMI270 IMU (with shake), ES8311 audio codec, microSD (SPI, CS = GPIO12), CAP LoRa / GPS expansion

Tapping "Simulate" in the App opens `local.html` inside the App, and the firmware runs on the **WASM compatibility engine** in the WebView:

| Mode | Engine | Notes |
|---|---|---|
| Compatibility (wasm) | `wasm/esp_emu_bg.wasm` (Rust → wasm-bindgen) | Runs in the WebView. Supports merged images, bare app images, virtual SD card and peripheral co-simulation |

> JIT acceleration (native esp32sim) is not part of this repository.

### Layout

```
webview/                    Front-end running in the WebView (plain, readable JS)
  local.html                Entry page. CSP: default-src 'none', only self + wasm-unsafe-eval
  local.css                 Page styles
  local-init.js             One line: shell image name cardputer-adv.webp
  cardputer-setup.js        UI assembly: builds #m5-adv-board, the 240×135 canvas, keyboard skin, mode switch,
                            loads a firmware and drives the run
  cardputer-parts.js        ESP-EMU v1 peripheral co-simulation protocol: hand-rolled protobuf varint codec
                            for display frames / keys / peripheral messages
  firmware-image.js         ESP32-S3 image classification: magic 0xE9, chip ID (offset 12 == 9), segment table,
                            partition table at 0x8000 / 0x10000, app descriptor 0xABCD5432
  meshtastic-boot.js        Rebuilds the boot region (bootloader + partition table) for 3 SHA-256-verified
                            Meshtastic factory app images

wasm/
  esp_emu.js                wasm-bindgen JS glue (WasmEmulator class) for the Rust kernel
  LICENSE-Apache-2.0.txt    Kernel license (Apache-2.0, © Espressif Systems)
  README.md                 API and usage (bilingual)
```

### Call chain

```
App firmware detail → "Simulate"
  └─ native Activity opens the local emulator page (WebView loads local.html)
       └─ cardputer-setup.js
            ├─ import pkg/esp_emu.js → new WasmEmulator('esp32s3')
            ├─ load_default_rom() → set_boot_from_rom(true)
            ├─ load chosen .bin → sd_attach() (optional) → run_batch() loop
            └─ frames → <canvas id="m5-adv-screen">, keys → co-simulation protocol
```

Capabilities exported by the WASM kernel (`WasmEmulator` in `wasm/esp_emu.js`):
`load_default_rom / load_firmware / load_app_elf / set_boot_from_rom / run_batch / run_until / restart /
sd_attach / gpio_set_input / gpio_state / uart_input / en_held / cosim_* / ble_* / net_* / wifi_* / camera_*`.

### What is not in this repo

- **`esp_emu_bg.wasm`** (~7 MB): a compiled binary of the WASM kernel, not source. Grab it from the M5Burner APK
  (`assets/emulator/pkg/esp_emu_bg.wasm`) and put it next to `wasm/esp_emu.js` to run compatibility mode.
- Shell images `cardputer-adv.webp`, `cardputer-keyboard.webp` and the ROM ELF (`esp32s3_rev0_rom.elf`, from esp-rom-elfs)
  also live in the APK assets.
- The Android native shell (Activity etc.) is not part of this repo.

### License

- New code in this repo (`webview/`): MIT, see `LICENSE`
- WASM kernel glue & license: Apache-2.0 — see `wasm/LICENSE-Apache-2.0.txt`

See `THIRD_PARTY_NOTICES.md` for third-party components.