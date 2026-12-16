# 第三方组件与许可

本仓库的 `webview/` 与 `native/` 补丁以 MIT 许可发布（见 `LICENSE`）。以下组件来自第三方，各自保留原许可：

| 组件 | 位置 | 许可 | 版权 |
|---|---|---|---|
| esp32sim | `native/esp32sim-cardputer-adv.patch`（补丁，原项目：https://github.com/m5agent/esp32sim） | MIT | © 2026 Joakim Eriksson (@joakimeriksson), Alice (@aliceisjustplaying), Mattia Fiumara (@mfiumara) |
| esp_emu wasm 内核（JS 胶水） | `wasm/esp_emu.js` | Apache-2.0 | © 2024 Espressif Systems (Shanghai) CO LTD |
| ESP32-S3 ROM ELF | 未入库（APK `assets/jit/esp32s3_rev0_rom.elf`） | Apache-2.0 | esp-rom-elfs 项目 |
| LLVM compiler-rt | 未入库（模拟器运行时依赖） | Apache-2.0 with LLVM Exception | LLVM Project |

MIT 与 Apache-2.0 互相兼容：MIT 部分保留原版权声明即可，Apache-2.0 部分需随分发附带许可文本（`wasm/LICENSE-Apache-2.0.txt`）。

`meshtastic-boot.js` 中的启动区数据取自 Meshtastic 固件 v2.7.23.b246bcd（m5stack-cardputer-adv 出厂镜像），
仅用于把已通过 SHA-256 校验的官方应用镜像还原成可启动的完整 flash 布局。
