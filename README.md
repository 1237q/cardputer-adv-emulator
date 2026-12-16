# Cardputer ADV 固件模拟器（M5Burner App 内置）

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

## 目录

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

## 调用链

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

## 原生 JIT 补丁（native/）

`esp32sim-cardputer-adv.patch` 是在 [m5agent/esp32sim](https://github.com/m5agent/esp32sim)
（上游 MIT 项目 esp32sim 的 fork）上的本地改动，共 12 个文件、+575 / −26 行：

- `cli/src/lib.rs`：裸 `.bin` 位置参数 → 手机 App 模式；裸 app 镜像自动补 bootloader + 分区表（`s3_boot.bin`）；空白 FAT32 虚拟 SD 镜像生成
- `esp-soc/src/machine/web.rs`：帧流输出（stdout，240×135 RGB565）、键盘输入（stdin 二进制事件），GPS 取手机定位文件 `m5gps.txt`，SD 挂载状态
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

## 仓库里没有什么

- **`esp_emu_bg.wasm`**（约 7 MB）：是 WASM 内核的编译产物，属于二进制而不是源码，没有放进本仓库；
  需要跑兼容模式的话从 M5Burner APK 的 `assets/emulator/pkg/esp_emu_bg.wasm` 取，放到 `wasm/` 旁边即可。
- 外壳贴图 `cardputer-adv.webp`、`cardputer-keyboard.webp` 与 `cardputer-online-sim` 的 ROM ELF（`esp32s3_rev0_rom.elf`，来自 esp-rom-elfs）同样在 APK 的 assets 里。
- 安卓原生壳（JitActivity / Jit2Activity 等）不在本仓库。

## 许可

- 本项目新增代码（`webview/`、`native/` 补丁）：MIT，见 `LICENSE`
- esp32sim：MIT，© 2026 Joakim Eriksson、Alice、Mattia Fiumara，见 `native/LICENSE-esp32sim-MIT.txt`
- WASM 内核胶水与许可：Apache-2.0，见 `wasm/LICENSE-Apache-2.0.txt`

第三方组件与来源说明见 `THIRD_PARTY_NOTICES.md`。
