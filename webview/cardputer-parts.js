/* ESP-EMU co-simulation protocol v1. Only wire types used by these two parts. */
var cardputerParts = (function () {
  function varint(value) {
    var n = BigInt(value), bytes = [];
    while (n >= 128n) { bytes.push(Number(n & 127n) | 128); n >>= 7n; }
    bytes.push(Number(n));
    return bytes;
  }

  function integer(id, value) { return varint(id * 8).concat(varint(value)); }
  function bytes(id, value) { return varint(id * 8 + 2).concat(varint(value.length), Array.from(value)); }

  function decode(data) {
    var pos = 0, fields = Object.create(null);
    function read() {
      var n = 0n;
      for (var shift = 0n; shift < 70n && pos < data.length; shift += 7n) {
        var b = data[pos++];
        n |= BigInt(b & 127) << shift;
        if (b < 128) return n;
      }
      throw new Error('外设消息格式错误');
    }
    while (pos < data.length) {
      var key = Number(read()), id = key >>> 3;
      if ((key & 7) === 0) fields[id] = read();
      else if ((key & 7) === 2) {
        var length = Number(read());
        if (pos + length > data.length) throw new Error('外设消息长度错误');
        fields[id] = data.subarray(pos, pos + length);
        pos += length;
      } else throw new Error('外设消息类型未知');
    }
    return fields;
  }

  var keys = [
    ['`','1','2','3','4','5','6','7','8','9','0','-','=','⌫'],
    ['Tab','Q','W','E','R','T','Y','U','I','O','P','[',']','\\'],
    ['Fn','Shift','A','S','D','F','G','H','J','K','L',';','\'','Enter'],
    ['Ctrl','Opt','Alt','Z','X','C','V','B','N','M',',','.','/','Space']
  ];
  function keyCode(row, col) { return Math.floor(col / 2) * 10 + row + (col % 2) * 4 + 1; }
  var panelId = Uint8Array.of(0x85, 0x85, 0x52, 0xff);

  function attachPanelProbe(emu, onRead) {
    // Newer M5GFX probes the display before configuring the SPI controller.
    var dc = 1 << (34 - 32), data = 1 << (35 - 32);
    var clock = 1 << (36 - 32), cs = 1 << (37 - 32);
    var selected = false, previousClock = false, command = 0, bits = 0, readBit = -1;
    return function sample() {
      var pins = emu.gpio_state(), levels = pins[1], outputs = pins[3];
      if (!(outputs & cs) || !(outputs & clock) || (levels & cs)) {
        if (selected && readBit >= 0) emu.gpio_set_input(35, false);
        selected = false;
        return;
      }
      if (!selected) {
        selected = true; previousClock = false; bits = 0; command = 0; readBit = -1;
      }
      var high = !!(levels & clock);
      if (high && !previousClock) {
        if (!(levels & dc)) {
          command = ((command << 1) | Number(!!(levels & data))) & 255;
          bits++;
        } else if (bits === 8 && command === 0x04) {
          // The first read clock is the dummy bit. Present each next bit before the guest samples it.
          if (readBit === -1) onRead();
          readBit++;
          if (readBit < panelId.length * 8) {
            emu.gpio_set_input(35, !!(panelId[readBit >> 3] & (0x80 >> (readBit & 7))));
          }
        }
      }
      previousClock = high;
    };
  }

  var rgb565 = new Uint32Array(65536);
  var rgb6 = Uint8Array.from({ length: 64 }, (_, value) => Math.round(value * 255 / 63));
  for (var color = 0; color < rgb565.length; color++) {
    rgb565[color] = 0xff000000 | Math.round((color & 31) * 255 / 31) << 16 |
      rgb6[(color >> 5) & 63] << 8 | Math.round((color >> 11) * 255 / 31);
  }

  function attach(emu, context) {
    var lcd = 'adv-lcd', keyboard = 'adv-keyboard', dc = 1n << 34n;
    var bmi = 'adv-bmi270', codec = 'adv-es8311';
    var image = context.createImageData(240, 135);
    var rgba = new Uint32Array(image.data.buffer, image.data.byteOffset, image.data.length / 4);
    var registers = new Uint8Array(256);
    var peripherals = {
      'adv-bmi270': { address: 0x69, pointer: 0, registers: new Uint8Array(256) },
      'adv-es8311': { address: 0x18, pointer: 0, registers: new Uint8Array(256) }
    };
    var fifo = [], pressed = new Set();
    var matrixOutputs = (1 << 8) | (1 << 9) | (1 << 11);
    var matrixInputs = [13, 15, 3, 4, 5, 6, 7];
    var matrixLow = 0;
    var matrixKeys = new Map();
    var matrixRow = -1;
    var register = 0, irq = true, time = 0n;
    var command, params, x0, x1, y0, y1, x, y, rotation, colorMode, dirty;
    var pixelBytes = [];
    var ready = new Set();
    var stats = { spi: 0, pixels: 0, keyboardReads: 0, keyEvents: 0, lastCommand: 0, colorMode: 0x55, blankPixels: 0 };
    stats.fullFrameAt = 0;
    stats.panelIdReads = 0;
    stats.gpioPanelIdReads = 0;
    var samplePanelProbe = attachPanelProbe(emu, () => stats.gpioPanelIdReads++);
    var enc = new TextEncoder(), dec = new TextDecoder();
    var empty = new Uint8Array(0);

    function send(peer, field, body) {
      emu.cosim_push_inbound(peer, Uint8Array.from(integer(1,time).concat(bytes(field,body))));
    }
    function claim(peer, parts) {
      send(peer, 4, integer(1,1).concat(bytes(2,enc.encode(peer)), parts.flatMap(part => bytes(3,part))));
    }
    function updateIrq() {
      var level = !((registers[1] & 1) && (registers[2] & 1));
      if (level !== irq) {
        irq = level;
        send(keyboard, 6, integer(1,11).concat(integer(2,level ? 1 : 0)));
      }
    }
    function resetScreen() {
      command = 0; params = []; x0 = 0; y0 = 0; x1 = 239; y1 = 134;
      x = 0; y = 0; pixelBytes.length = 0; rotation = 0; colorMode = 0x55;
      stats.colorMode = colorMode;
      stats.fullFrameAt = 0;
      image.data.fill(0);
      for (var i = 3; i < image.data.length; i += 4) image.data[i] = 255;
      dirty = true;
    }
    function reset() {
      matrixInputs.forEach((pin, i) => {
        if (matrixLow & (1 << i)) emu.gpio_set_input(pin, true);
      });
      matrixLow = 0;
      matrixKeys.clear();
      matrixRow = -1;
      matrixIdleInitialized = false;
      registers.fill(0); fifo.length = 0; pressed.clear();
      register = 0; updateIrq();
      Object.keys(peripherals).forEach(resetPeripheral);
      resetScreen();
    }
    function applyBoardPullups() {
      // M5GFX checks that the ADV's internal I²C pins stay high with pulldowns enabled.
      emu.gpio_set_input(8, true);
      emu.gpio_set_input(9, true);
      // GPIO5/6 lack the VAMeter's external pull-ups on the ADV.
      emu.gpio_set_input(5, false);
      emu.gpio_set_input(6, false);
    }
    function resetPeripheral(peer) {
      var device = peripherals[peer];
      device.pointer = 0;
      device.registers.fill(0);
      if (peer === bmi) device.registers[0x00] = 0x24;
      else {
        device.registers[0xfd] = 0x83;
        device.registers[0xfe] = 0x11;
      }
    }
    function peripheralTransfer(peer, op) {
      var device = peripherals[peer], registers = device.registers;
      var write = op[3] || empty, result = new Uint8Array(Number(op[4] || 0n));
      if (write.length) {
        device.pointer = write[0];
        for (var i = 1; i < write.length; i++) {
          var address = device.pointer;
          // Init data belong to the BMI270 configuration stream, not adjacent registers.
          if (peer === bmi && address === 0x5e) continue;
          if (peer === bmi && address === 0x7e && write[i] === 0xb6) resetPeripheral(peer);
          else if (address !== 0 || peer !== bmi) registers[address] = write[i];
          if (peer === bmi && address === 0x59) registers[0x21] = (write[i] & 1) ? 1 : 0;
          device.pointer = (address + 1) & 255;
        }
      }
      for (var j = 0; j < result.length; j++) {
        result[j] = registers[device.pointer];
        device.pointer = (device.pointer + 1) & 255;
      }
      return result;
    }
    function key(code, down) {
      if (pressed.has(code) === down) return;
      if (down) pressed.add(code); else pressed.delete(code);
      if (stats.pixels && (matrixKeys.has(code) || isMatrixActive(emu.gpio_state()))) {
        if (down) matrixKeys.set(code, { released: false, scans: 0 });
        else if (matrixKeys.has(code)) {
          var keyState = matrixKeys.get(code);
          keyState.released = true;
          // A short touchscreen tap can end before the next guest scan.
          keyState.expires = emu.cycles() + 120000000;
        }
        return;
      }
      if (fifo.length >= 10) fifo.shift();
      fifo.push(code | (down ? 0x80 : 0));
      registers[2] |= 1;
      updateIrq();
    }
    var matrixIdleInitialized = false;
    function isMatrixActive(pins) {
      return (pins[2] & matrixOutputs) === matrixOutputs
        && matrixInputs.every(pin => !(pins[2] & (1 << pin)));
    }
    function sampleMatrix() {
      if (!matrixIdleInitialized && stats.pixels && isMatrixActive(emu.gpio_state())) {
        matrixIdleInitialized = true;
        // The original keyboard driver enables pull-ups on its input columns.
        matrixInputs.forEach(pin => emu.gpio_set_input(pin, true));
      }
      if (!matrixKeys.size && !matrixLow) return false;
      var pins = emu.gpio_state();
      var active = isMatrixActive(pins);
      var nextLow = 0;
      if (active) {
        var row = ((pins[0] >> 8) & 3) | ((pins[0] >> 9) & 4);
        // Firmware using the original Cardputer driver scans via a 3-bit row decoder.
        for (var [code, state] of matrixKeys) {
          var keyRow = (code % 10) - 1;
          var scanRow = 3 - (keyRow % 4) + (keyRow < 4 ? 4 : 0);
          if (matrixRow === scanRow && row !== scanRow) state.scans++;
          if (state.released && (state.scans >= 2 || emu.cycles() >= state.expires)) {
            matrixKeys.delete(code);
            continue;
          }
          if (row === scanRow) nextLow |= 1 << Math.floor(code / 10);
        }
        matrixRow = row;
      }
      var changed = matrixLow ^ nextLow;
      for (var i = 0; i < matrixInputs.length; i++) {
        if (changed & (1 << i)) emu.gpio_set_input(matrixInputs[i], !(nextLow & (1 << i)));
      }
      matrixLow = nextLow;
      return active && matrixKeys.size > 0;
    }
    function keyboardTransfer(op) {
      var write = op[3] || empty, result = new Uint8Array(Number(op[4] || 0n));
      if (write.length) {
        register = write[0];
        for (var i = 1; i < write.length; i++) {
          if (register === 2) {
            registers[2] &= ~write[i];
            if (fifo.length) registers[2] |= 1;
          } else registers[register] = write[i];
          register = (register + 1) & 255;
        }
      }
      for (var j = 0; j < result.length; j++) {
        if (register === 3) result[j] = fifo.length;
        else if (register >= 4 && register <= 13) {
          if (fifo.length) stats.keyEvents++;
          result[j] = fifo.shift() || 0;
        } else result[j] = registers[register];
        register = (register + 1) & 255;
      }
      if (result.length) stats.keyboardReads++;
      updateIrq();
      return result;
    }
    function pixel(color) {
      // ST7789V2 controller RAM offsets for the centered Cardputer LCD.
      var px, py;
      if (rotation & 32) {
        px = x - 40; py = y - ((rotation & 128) ? 53 : 52);
        if (rotation & 64) px = 239 - px;
        if (rotation & 128) py = 134 - py;
      } else {
        px = y - 40; py = 134 - (x - ((rotation & 64) ? 53 : 52));
        if (rotation & 128) px = 239 - px;
        if (rotation & 64) py = 134 - py;
      }
      // Map controller coordinates to the panel as viewed from the keyboard side.
      px = 239 - px;
      if (px >= 0 && px < 240 && py >= 0 && py < 135) {
        if (rotation & 8) color = (color & 0xff00ff00) | ((color & 255) << 16) | ((color >>> 16) & 255);
        rgba[py * 240 + px] = color;
        stats.pixels++;
        if (!(color & 0xffffff)) stats.blankPixels++;
        dirty = true;
      }
      if (++x > x1) { x = x0; if (++y > y1) y = y0; }
    }
    function recoverDmaPixels(data, bus) {
      // S3 MS_DLEN holds 18 bits. Some drivers submit a larger GDMA
      // descriptor chain in one go, so ESP-EMU only delivers the wrapped length.
      var wrap = 32768;
      var bytesPerPixel = (colorMode & 15) === 5 ? 2 : (colorMode & 15) === 6 ? 3 : 0;
      var length = (x1 - x0 + 1) * (y1 - y0 + 1) * bytesPerPixel;
      if (!data.length || data.length >= wrap || length !== data.length + wrap ||
          x !== x0 || y !== y0 || (bus !== 2n && bus !== 3n)) return data;
      var spiBase = bus === 3n ? 0x60025000 : 0x60024000;
      var spiRegs = new Uint32Array(emu.read_memory(spiBase + 0x1c, 4).buffer);
      if (((spiRegs[0] & 0x3ffff) + 1) !== data.length * 8) return data;
      var recovered = new Uint8Array(length);
      for (var channel = 0; channel < 5; channel++) {
        var regs = new Uint32Array(emu.read_memory(0x6003f080 + channel * 0xc0, 44).buffer);
        // Trigger 0 is SPI2, trigger 1 is SPI3.
        if ((regs[10] & 63) !== Number(bus) - 2 || !(regs[0] & 0xfffff)) continue;
        var descriptor = 0x3fc00000 | (regs[0] & 0xfffff), offset = 0;
        for (var count = 0; count < 64 && offset < length; count++) {
          if ((descriptor & 3) || descriptor < 0x3fc80000 || descriptor + 12 > 0x3fd00000) break;
          var desc = new Uint32Array(emu.read_memory(descriptor, 12).buffer);
          var size = (desc[0] >>> 12) & 4095, source = desc[1];
          if (!size || size > (desc[0] & 4095) || offset + size > length ||
              source < 0x3fc80000 || source + size > 0x3fd00000) break;
          recovered.set(emu.read_memory(source, size), offset);
          offset += size;
          if (desc[0] & 0x40000000) {
            if (offset === length && data.every((byte, i) => recovered[i] === byte)) {
              stats.recoveredDmaFrames = (stats.recoveredDmaFrames || 0) + 1;
              return recovered;
            }
            break;
          }
          descriptor = desc[2];
        }
      }
      return data;
    }
    function spi(op) {
      stats.spi++;
      var data = op[3] || empty, isData = ((op[5] || 0n) & dc) !== 0n;
      var response = op[4] ? new Uint8Array(Number(op[4])).fill(255) : empty;
      if (response.length && command === 0x04) {
        stats.panelIdReads++;
        // RDDID: the first byte is the ST7789 signature used by M5GFX.
        response.set(panelId.subarray(0, response.length));
        return response;
      }
      if (isData && !response.length && command === 0x2c) data = recoverDmaPixels(data, op[1]);
      if (isData && (command === 0x2c || command === 0x3c)) {
        var format = colorMode & 15;
        if (format !== 5 && format !== 6) return response;
        var stride = format === 5 ? 2 : 3, position = 0;
        var fullFrame = x === x0 && y === y0 && !pixelBytes.length &&
          (x1 - x0 + 1) * (y1 - y0 + 1) === rgba.length &&
          data.length === rgba.length * stride;
        var pixelsBefore = stats.pixels;
        if (pixelBytes.length) {
          while (pixelBytes.length < stride && position < data.length) pixelBytes.push(data[position++]);
          if (pixelBytes.length < stride) return response;
          if (stride === 2) pixel(rgb565[(pixelBytes[0] << 8) | pixelBytes[1]]);
          else pixel(0xff000000 | rgb6[pixelBytes[2] >> 2] << 16 |
            rgb6[pixelBytes[1] >> 2] << 8 | rgb6[pixelBytes[0] >> 2]);
          pixelBytes.length = 0;
        }
        if (stride === 2) {
          for (; position + 1 < data.length; position += 2) {
            pixel(rgb565[(data[position] << 8) | data[position + 1]]);
          }
        } else {
          for (; position + 2 < data.length; position += 3) {
            pixel(0xff000000 | rgb6[data[position + 2] >> 2] << 16 |
              rgb6[data[position + 1] >> 2] << 8 | rgb6[data[position] >> 2]);
          }
        }
        for (; position < data.length; position++) pixelBytes.push(data[position]);
        // Panel offsets can clip one scan line from a screen-sized transfer.
        if (fullFrame && stats.pixels - pixelsBefore >= rgba.length - 240) stats.fullFrameAt = stats.pixels;
        return response;
      }
      for (var i = 0; i < data.length; i++) {
        var value = data[i];
        if (!isData) {
          command = value; stats.lastCommand = value; params = []; pixelBytes.length = 0;
          if (value === 0x01) resetScreen();
          if (value === 0x2c) { x = x0; y = y0; }
        } else if (command === 0x2a || command === 0x2b) {
          if (params.length < 4) params.push(value);
          if (params.length === 4) {
            var begin = params[0] * 256 + params[1], end = params[2] * 256 + params[3];
            if (command === 0x2a) { x0 = begin; x1 = end; }
            else { y0 = begin; y1 = end; }
          }
        } else if (command === 0x36) rotation = value;
        else if (command === 0x3a) { colorMode = value; stats.colorMode = value; }

      }
      return response;
    }
    function drain() {
      for (var frame = emu.cosim_take_outbound(); frame.length; frame = emu.cosim_take_outbound()) {
        var size = frame[0] + frame[1] * 256;
        var topic = dec.decode(frame.subarray(2, 2 + size));
        var msg = decode(frame.subarray(2 + size));
        if (msg[1] > time) time = msg[1];
        if (msg[9]) {
          reset();
          applyBoardPullups();
        }
        if (msg[5]) {
          var ack = decode(msg[5]);
          if (ack[5] !== 1n) throw new Error(ack[6] ? dec.decode(ack[6]) : '外设接线未获接受');
          ready.add(topic);
        }
        if (msg[7]) {
          var request = decode(msg[7]), isI2c = !!request[2], peer = topic.slice(1);
          var response;
          if (isI2c) {
            var op = decode(request[2]);
            response = peer === keyboard ? keyboardTransfer(op) : peripheralTransfer(peer, op);
          } else response = spi(decode(request[3]));
          if (isI2c || response.length) send(peer, 8, integer(1,request[1]).concat(
            integer(2,1), bytes(3,response), integer(4,isI2c ? 1 : 2)));
        }
      }
    }
    reset();
    emu.cosim_attach(1000);
    claim(lcd, [bytes(3, integer(1,37).concat(integer(2,36),integer(3,35)))]);
    claim(keyboard, [bytes(2, integer(1,0x34).concat(integer(2,9),integer(3,8))),
      bytes(1, integer(1,1 << 11))]);
    Object.keys(peripherals).forEach(peer => {
      claim(peer, [bytes(2,integer(1,peripherals[peer].address).concat(integer(2,9),integer(3,8)))]);
    });
    emu.cosim_service(); drain();
    applyBoardPullups();
    if (![lcd,keyboard,bmi,codec].every(peer => ready.has('@'+peer))) throw new Error('无法连接板载外设模型');
    return { key: key, drain: drain, stats: stats, samplePanelProbe: samplePanelProbe, sampleMatrix: sampleMatrix, draw: function () {
      if (dirty) { context.putImageData(image,0,0); dirty = false; }
    } };
  }
  return { attach: attach, keys: keys, keyCode: keyCode };
})();
