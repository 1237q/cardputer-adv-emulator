# esp32sim 原生 JIT 引擎补丁

`esp32sim-cardputer-adv.patch` 是基于 https://github.com/m5agent/esp32sim 提交 `505246c` 的工作区 diff。
上游是 MIT 许可的指令级 ESP32-S3 模拟器（见 `LICENSE-esp32sim-MIT.txt`）。

## 补丁做了什么

1. **手机 App 流式模式**（`cli/src/lib.rs`）：位置参数给一个 `.bin` 即进入 App 模式
   - 只有 app 镜像（没有 bootloader / 分区表）时自动在 0x0 写内置 bootloader 与分区表、0x10000 写 app
   - `--sd` 指向不存在的文件时生成一张 64 MiB、MBR + FAT32 的空白卡
2. **帧与按键走标准输入输出**（`esp-soc/src/machine/web.rs`）
   - stdout：240×135 RGB16 原始帧（每像素 2 字节小端），画面有变化时才写
   - stdin：二进制按键事件 `[扫描码, 0|1]`；设 `ESP32SIM_TEXT_KEYS` 时改收文本行 `key-edge <name> 0|1`
   - GPS：读 `/data/user/0/com.m5burner.app/files/m5gps.txt`（`lat,lon`），转 NMEA 喂给 CAP 的 GPS UART
   - `SD_STATE` 原子变量对外暴露 SD 挂载状态（0 无卡 / 1 已格式化 / 2 已挂载 / 3 失败）
3. **板级细节**（`esp32s3/src/board/cardputer_adv.rs` 等）
   - 把主机按下的键同时镜像到初代 Cardputer 的 74HC138 键盘矩阵
   - 软 I2C / GPIO / UART / IMU 晃动等行为与真机对齐
4. **aarch64-musl 链接**（`cli/src/main.rs`）：补 `__clear_cache`，供 JIT 可执行页刷新指令缓存

## 应用与编译

```bash
git clone https://github.com/m5agent/esp32sim
cd esp32sim && git checkout 505246c
git apply /path/to/esp32sim-cardputer-adv.patch
# 需要把 ESP32-S3 原厂 bootloader + 分区表放到 cli/src/s3_boot.bin（36 KB，未入库）
rustup target add aarch64-unknown-linux-musl
cargo build --release --target aarch64-unknown-linux-musl -p esp32sim
```

产物是静态链接的 aarch64 ELF 可执行文件，改名为 `libcardputer_stream.so` 放进 APK 的 `lib/arm64-v8a/`。

调试用环境变量：`ESP32SIM_NO_FRAMES`、`ESP32SIM_TEXT_KEYS`、`ESP32SIM_GPIO_LOG`、`ESP32SIM_SOFT_LOG`、
`ESP32SIM_UART_LOG`、`ESP32SIM_GPS_LOG`、`ESP32SIM_NO_CAP`、`ESP32SIM_NO_WIFI`、`ESP32SIM_BUTTON_HELD`。
