# WASM 内核胶水

`esp_emu.js` 是 Rust 内核经 wasm-bindgen 生成的 JS 绑定，导出 `WasmEmulator` 类。

- 许可：Apache-2.0（`LICENSE-Apache-2.0.txt`，© 2024 Espressif Systems (Shanghai) CO LTD）
- 二进制 `esp_emu_bg.wasm`（约 7 MB）不在仓库内：它不是源码；需要时从 M5Burner APK 的
  `assets/emulator/pkg/esp_emu_bg.wasm` 取出，与本文件放在同一目录，前端用
  `import('pkg/esp_emu.js')` 加载。

主要接口：`load_default_rom`、`load_firmware`、`load_app_elf`、`set_boot_from_rom`、`run_batch`、
`run_until`、`restart`、`sd_attach`、`gpio_set_input`、`uart_input`、`cosim_*`（外设协同）、
`ble_*`、`net_*`、`wifi_*`、`camera_*`。
