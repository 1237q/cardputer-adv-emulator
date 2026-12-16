# 第三方组件与许可 · Third-Party Notices

`webview/` 与 `native/` 补丁以 MIT 许可发布（见 `LICENSE`）。以下组件来自第三方，各自保留原许可。
`webview/` and the `native/` patch are released under MIT (see `LICENSE`). The following components are third-party and keep their own licenses.

| 组件 / Component | 位置 / Where | 许可 / License | 版权 / Copyright |
|---|---|---|---|
| esp32sim | `native/esp32sim-cardputer-adv.patch`（原项目 / upstream: https://github.com/m5agent/esp32sim） | MIT | © 2026 Joakim Eriksson (@joakimeriksson), Alice (@aliceisjustplaying), Mattia Fiumara (@mfiumara) |
| esp_emu wasm 内核 JS 胶水 / wasm kernel JS glue | `wasm/esp_emu.js` | Apache-2.0 | © 2024 Espressif Systems (Shanghai) CO LTD |
| ESP32-S3 ROM ELF | 未入库，APK 内 / not in repo, in APK `assets/jit/esp32s3_rev0_rom.elf` | Apache-2.0 | esp-rom-elfs project |
| LLVM compiler-rt | 未入库，运行时依赖 / not in repo, runtime dependency | Apache-2.0 with LLVM Exception | LLVM Project |

MIT 与 Apache-2.0 互相兼容：MIT 部分保留原版权声明即可，Apache-2.0 部分分发时需附带许可文本（`wasm/LICENSE-Apache-2.0.txt`）。
MIT and Apache-2.0 are compatible: keep the MIT copyright notice, and ship the Apache-2.0 license text (`wasm/LICENSE-Apache-2.0.txt`) with redistributions.

`meshtastic-boot.js` 中的启动区数据取自 Meshtastic 固件 v2.7.23.b246bcd（m5stack-cardputer-adv 出厂镜像），仅用于把已通过 SHA-256 校验的官方应用镜像还原成可启动的完整 flash 布局。
The boot-region data in `meshtastic-boot.js` comes from Meshtastic firmware v2.7.23.b246bcd (m5stack-cardputer-adv factory image) and is only used to turn SHA-256-verified official app images back into a bootable full flash layout.
