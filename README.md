# Cardputer ADV 固件模拟器（M5Burner App 内置）· Cardputer ADV Firmware Emulator (built into M5Burner App)

中文 · English — 两种语言的内容都在本文件中，中文在前，英文在后。
Both languages are included in this file: Chinese first, then English.

---

## 中文

这是从 M5Burner App 里抽出来的 **M5Stack Cardputer ADV（ESP32-S3）固件模拟器**源码：
在手机或浏览器里直接跑未修改的 ESP32-S3 固件，不需要真机。

- 屏幕：240×135 ST7789（GPIO 引脚按 Cardputer ADV 原理图）
- 键盘：TCA8418 I2C 键盘（同时兼容初代 Cardputer 的 74HC138 矩阵）
- 外设：BMI270 IMU（含晃动）、ES8311 音频、microSD（SPI，CS=GPIO12）、CAP LoRa / GPS 扩展

App 里点「模拟」后会进 App 内页面 `local.html`，两条路径二选一：

| 模式 | 引擎 | 说明 |
|---|---|---|
| 兼容模式（wasm） | `wasm/esp_emu_bg.wasm`（Rust → wasm-bindgen） | 跑在 WebView 里，支持整包固件、纯 app 镜像、虚拟 SD、外设协同 |
| JIT 加速（jit） | `native/` 的 esp32sim 原生可执行文件 | Android 原生跑，速度最快，需要 ESP32-S3 整包固件 |

### 目录

```
webview/                    跑在 WebView 里的前端（全部是明文 JS）
  local.html                入口页，CSP：default-src 'none'，只允许 self + wasm-unsafe-eval
  local.css                 页面样式
  local-init.js             一行：外壳贴图名 cardputer-adv.webp
  cardputer-setup.js        UI 装配层：创建 #m5-adv-board、240×135 画布、键盘贴图、模式切换、
                            加载固件并驱动运行（WASM 兼容模式 / 原生 JIT 模式）
  cardputer-parts.js        外设协同仿真协议 ESP-EMU v1：手写 protobuf varint 编解码，
                            收发屏幕帧 / 按键 / 外设消息
  firmware-image.js         ESP32-S3 镜像判定：magic 0xE9、芯片 ID(offset 12 == 9)、段表校验、
                            分区表定位(0x8000 / 0x10000)、app 描述符 0xABCD5432
  meshtastic-boot.js        对 3 个已校验 SHA-256 的 Meshtastic 出厂应用镜像补齐启动区（bootloader + 分区表）

wasm/
  esp_emu.js                wasm-bindgen 生成的 JS 胶水（WasmEmulator 类），源自 Rust 内核
  LICENSE-Apache-2.0.txt    内核许可（Apache-2.0，Espressif Systems 版权）

native/
  esp32sim-cardputer-adv.patch   esp32sim（Rust 指令级 ESP32-S3 模拟器）的 Cardputer ADV 流式模式补丁
  LICENSE-esp32sim-MIT.txt       esp32sim 的 MIT 许可
```

### 调用链

```
App 详情页「模拟」
  └─ 原生 Activity 打开本地模拟器页面（WebView 加载 local.html）
       └─ cardputer-setup.js
            ├─ 兼容模式：import pkg/esp_emu.js → 实例化 WasmEmulator('esp32s3')
            │            load_default_rom() → set_boot_from_rom(true)
            │            → load 用户选的 .bin → sd_attach()（可选）→ run_batch() 循环
            │            屏幕帧 → <canvas id="m5-adv-screen">，键盘 → 外设协同协议
            └─ JIT 模式：classifyCardputerImage() 判定整包 → 原生进程启动
                         帧流：stdout 输出 240×135 RGB565 原帧
                         按键：stdin 输入 2 字节事件 [扫描码, 按下/松开]
```

WASM 内核对外导出的能力（`wasm/esp_emu.js` 里的 `WasmEmulator`）：
`load_default_rom / load_firmware / load_app_elf / set_boot_from_rom / run_batch / run_until / restart /
sd_attach / gpio_set_input / gpio_state / uart_input / en_held / cosim_* / ble_* / net_* / wifi_* / camera_*` 等。

### 原生 JIT 补丁（native/）

`esp32sim-cardputer-adv.patch` 是在 [m5agent/esp32sim](https://github.com/m5agent/esp32sim)
（上游 MIT 项目 esp32sim 的 fork）上的本地改动，共 12 个文件、+575 / −26 行：

- `cli/src/lib.rs`：裸 `.bin` 位置参数 → 手机 App 模式；裸 app 镜像自动补 bootloader + 分区表（`s3_boot.bin`）；空白 FAT32 虚拟 SD 镜像生成
- `esp-soc/src/machine/web.rs`：帧流输出（stdout，240×135 RGB565）、键盘输入（stdin 二进制事件）、GPS 取手机定位文件 `m5gps.txt`、SD 挂载状态
- `esp32s3/src/board/cardputer_adv.rs` 等：键盘/矩阵兼容、软 I2C、UART 日志等板级细节

应用方式（补丁基于 `505246c`）：

```bash
git clone https://github.com/m5agent/esp32sim
cd esp32sim
git checkout 505246c
git apply /path/to/native/esp32sim-cardputer-adv.patch
```

编译为 Android aarch64 静态可执行文件，改名为 `libcardputer_stream.so` 放进 APK 的 `lib/arm64-v8a/`
（App 从 `nativeLibraryDir` 直接执行它，所以后缀是 .so 但实际是一个静态链接的 ELF 可执行文件）：

```bash
cargo build --release --target aarch64-unknown-linux-musl -p esp32sim
```

注意：`cli/src/s3_boot.bin`（ESP32-S3 原厂 bootloader + 分区表，36 KB）未入库，需要从 ESP-IDF 的
`bootloader` 与分区表生成后放到 `cli/src/s3_boot.bin`，否则 `include_bytes!` 编译不过。

### 仓库里没有什么

- **`esp_emu_bg.wasm`**（约 7 MB）：是 WASM 内核的编译产物，属于二进制而不是源码，没有放进本仓库；
  需要跑兼容模式的话从 M5Burner APK 的 `assets/emulator/pkg/esp_emu_bg.wasm` 取，放到 `wasm/` 旁边即可。
- 外壳贴图 `cardputer-adv.webp`、`cardputer-keyboard.webp` 与 `cardputer-online-sim` 的 ROM ELF（`esp32s3_rev0_rom.elf`，来自 esp-rom-elfs）同样在 APK 的 assets 里。
- 安卓原生壳（JitActivity / Jit2Activity 等）不在本仓库。

### 许可

- 本项目新增代码（`webview/`、`native/` 补丁）：MIT，见 `LICENSE`
- esp32sim：MIT，© 2026 Joakim Eriksson、Alice、Mattia Fiumara，见 `native/LICENSE-esp32sim-MIT.txt`
- WASM 内核胶水与许可：Apache-2.0，见 `wasm/LICENSE-Apache-2.0.txt`

第三方组件与来源说明见 `THIRD_PARTY_NOTICES.md`。

---

## English

Source code of the **M5Stack Cardputer ADV (ESP32-S3) firmware emulator** extracted from the M5Burner App:
it runs unmodified ESP32-S3 firmware on a phone or in a browser — no real hardware needed.

- Display: 240×135 ST7789 (GPIOs per the Cardputer ADV schematic)
- Keyboard: TCA8418 I²C keyboard (also emulates the original Cardputer's 74HC138 key matrix)
- Peripherals: BMI270 IMU (with shake), ES8311 audio codec, microSD (SPI, CS = GPIO12), CAP LoRa / GPS expansion

Tapping "Simulate" in the App opens `local.html` inside the App. One of two engines runs the firmware:

| Mode | Engine | Notes |
|---|---|---|
| Compatibility (wasm) | `wasm/esp_emu_bg.wasm` (Rust → wasm-bindgen) | Runs in the WebView. Supports merged images, bare app images, virtual SD card and peripheral co-simulation |
| JIT acceleration (jit) | esp32sim native executable in `native/` | Native Android process, fastest. Requires a merged ESP32-S3 image |

### Layout

```
webview/                    Front-end running in the WebView (plain, readable JS)
  local.html                Entry page. CSP: default-src 'none', only self + wasm-unsafe-eval
  local.css                 Page styles
  local-init.js             One line: shell image name cardputer-adv.webp
  cardputer-setup.js        UI assembly: builds #m5-adv-board, the 240×135 canvas, keyboard skin, mode switch,
                            loads a firmware and drives the run (WASM compatibility / native JIT)
  cardputer-parts.js        ESP-EMU v1 peripheral co-simulation protocol: hand-rolled protobuf varint codec
                            for display frames / keys / peripheral messages
  firmware-image.js         ESP32-S3 image classification: magic 0xE9, chip ID (offset 12 == 9), segment table,
                            partition table at 0x8000 / 0x10000, app descriptor 0xABCD5432
  meshtastic-boot.js        Rebuilds the boot region (bootloader + partition table) for 3 SHA-256-verified
                            Meshtastic factory app images

wasm/
  esp_emu.js                wasm-bindgen JS glue (WasmEmulator class) for the Rust kernel
  LICENSE-Apache-2.0.txt    Kernel license (Apache-2.0, © Espressif Systems)

native/
  esp32sim-cardputer-adv.patch   Cardputer ADV streaming-mode patch for esp32sim (Rust instruction-level ESP32-S3 emulator)
  LICENSE-esp32sim-MIT.txt       esp32sim MIT license
```

### Call chain

```
App firmware detail → "Simulate"
  └─ native Activity opens the local emulator page (WebView loads local.html)
       └─ cardputer-setup.js
            ├─ Compatibility: import pkg/esp_emu.js → new WasmEmulator('esp32s3')
            │                 load_default_rom() → set_boot_from_rom(true)
            │                 → load chosen .bin → sd_attach() (optional) → run_batch() loop
            │                 frames → <canvas id="m5-adv-screen">, keys → co-simulation protocol
            └─ JIT: classifyCardputerImage() checks for a merged image → launches the native process
                    frames: 240×135 RGB565 raw frames on stdout
                    keys:   2-byte events [scan code, down/up] on stdin
```

Capabilities exported by the WASM kernel (`WasmEmulator` in `wasm/esp_emu.js`):
`load_default_rom / load_firmware / load_app_elf / set_boot_from_rom / run_batch / run_until / restart /
sd_attach / gpio_set_input / gpio_state / uart_input / en_held / cosim_* / ble_* / net_* / wifi_* / camera_*`.

### Native JIT patch (`native/`)

`esp32sim-cardputer-adv.patch` is the local working-tree diff on top of [m5agent/esp32sim](https://github.com/m5agent/esp32sim)
(the fork of the MIT-licensed esp32sim project): 12 files, +575 / −26 lines.

- `cli/src/lib.rs`: a bare positional `.bin` selects phone-App mode; a bare app image gets the built-in bootloader + partition table (`s3_boot.bin`) written automatically; blank FAT32 virtual SD image generation
- `esp-soc/src/machine/web.rs`: frame stream on stdout (240×135 RGB565), key events on stdin (binary), GPS from the phone's `m5gps.txt`, SD mount state
- `esp32s3/src/board/cardputer_adv.rs` and friends: keyboard/matrix compatibility, soft-I²C, UART logging and other board details

Apply it (the patch is based on `505246c`):

```bash
git clone https://github.com/m5agent/esp32sim
cd esp32sim
git checkout 505246c
git apply /path/to/native/esp32sim-cardputer-adv.patch
```

Build a statically linked Android aarch64 executable and ship it as `libcardputer_stream.so` under `lib/arm64-v8a/`
(the App executes it directly from `nativeLibraryDir`, so it has a `.so` name but is a static ELF executable):

```bash
cargo build --release --target aarch64-unknown-linux-musl -p esp32sim
```

Note: `cli/src/s3_boot.bin` (stock ESP32-S3 bootloader + partition table, 36 KB) is not in the repo. Produce it
from ESP-IDF's bootloader and partition table and place it at `cli/src/s3_boot.bin`, otherwise the `include_bytes!` fails.

### What is not in this repo

- **`esp_emu_bg.wasm`** (~7 MB): a compiled binary of the WASM kernel, not source. Grab it from the M5Burner APK
  (`assets/emulator/pkg/esp_emu_bg.wasm`) and put it next to `wasm/esp_emu.js` to run compatibility mode.
- Shell images `cardputer-adv.webp`, `cardputer-keyboard.webp` and the ROM ELF (`esp32s3_rev0_rom.elf`, from esp-rom-elfs)
  also live in the APK assets.
- The Android native shell (JitActivity / Jit2Activity etc.) is not part of this repo.

### License

- New code in this repo (`webview/`, `native/` patch): MIT, see `LICENSE`
- esp32sim: MIT, © 2026 Joakim Eriksson, Alice, Mattia Fiumara — see `native/LICENSE-esp32sim-MIT.txt`
- WASM kernel glue & license: Apache-2.0 — see `wasm/LICENSE-Apache-2.0.txt`

See `THIRD_PARTY_NOTICES.md` for third-party components.
