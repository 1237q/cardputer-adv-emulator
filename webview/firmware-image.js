function classifyCardputerImage(bytes) {
  if (bytes.length < 36 || bytes[0] !== 0xe9 || bytes[1] < 1 || bytes[1] > 16) {
    return 'invalid';
  }
  var view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint16(12, true) !== 9) return 'wrong-chip';
  var offset = 24;
  for (var segment = 0; segment < bytes[1]; segment++) {
    if (offset + 8 > bytes.length) return 'truncated';
    offset += 8 + view.getUint32(offset + 4, true);
    if (offset > bytes.length) return 'truncated';
  }
  if ((Math.floor(offset / 16) + 1) * 16 + (bytes[23] === 1 ? 32 : 0) > bytes.length) {
    return 'truncated';
  }
  if (view.getUint32(32, true) === 0xabcd5432) return 'application';
  // Different bootloader builds can place their partition table at 0x10000.
  for (var table of [0x8000, 0x10000]) {
    for (var entry = table; entry + 32 <= Math.min(table + 0xc00, bytes.length); entry += 32) {
      if (view.getUint16(entry, true) !== 0x50aa) break;
      if (bytes[entry + 2] !== 0) continue;
      var address = view.getUint32(entry + 4, true);
      if (address > table && !(address & 0xffff) && address + 36 <= bytes.length &&
          bytes[address] === 0xe9 && view.getUint16(address + 12, true) === 9 &&
          view.getUint32(address + 32, true) === 0xabcd5432) return 'merged';
    }
  }
  return 'missing-partitions';
}

async function prepareSimulatorImage(buffer) {
  var source = new Uint8Array(buffer);
  var kind = classifyCardputerImage(source);
  if (kind === 'merged') return { flash: source, kind: kind };
  if (kind === 'application') {
    var flash = await prepareCardputerFlash(source);
    if (flash.length !== source.length) return { flash: flash, kind: 'reconstructed' };
    throw new Error('这是 ESP32-S3 应用镜像，缺少对应的引导程序和分区表。请选择此固件发布的整包。');
  }
  if (kind === 'wrong-chip') throw new Error('此镜像的芯片型号与 ESP32-S3 不匹配。');
  if (kind === 'missing-partitions') throw new Error('未找到可启动的应用分区，请选择完整烧录包。');
  if (kind === 'truncated') throw new Error('固件镜像不完整，请重新下载。');
  throw new Error('无法识别此固件镜像。');
}
