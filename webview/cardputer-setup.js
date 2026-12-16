(function () {
  if (document.getElementById('m5-adv-board')) return true;

  var originalInput = document.getElementById('firmware-file');
  if (!originalInput || typeof WebAssembly === 'undefined') return false;

  var local = window.CardputerHost;
  var mode = local && local.supportsJit() ? 'jit' : 'wasm';
  var nativeRunning = false;
  var foreground = true;
  var style = document.createElement('style');
  style.textContent = [
    'body{display:block!important;height:auto!important;min-height:100vh;overflow:auto!important;background:#f2f2f3!important}',
    'body>*:not(#m5-adv-board){display:none!important}',
    '#m5-adv-board{box-sizing:border-box;max-width:680px;margin:auto;padding:8px 14px 24px;color:#16161a;background:#f2f2f3;min-height:100vh;font:14px/1.5 -apple-system,"PingFang SC","Noto Sans CJK SC",sans-serif;color-scheme:light}',
    '#m5-adv-board .m5-card,#m5-adv-details{position:relative;padding:13px;border:1px solid #e4e4e8;border-radius:4px;background:#fff;margin:0 0 10px}',
    '#m5-adv-board .m5-card{overflow:hidden}',
    '#m5-adv-screen{width:100%!important;height:auto!important;min-width:0}',
    '#m5-adv-board .m5-card::after{content:"";position:absolute;top:7px;right:7px;width:9px;height:9px;border-radius:50%;background:radial-gradient(circle at 50% 50%,#74511c 0 1.1px,transparent 1.2px),radial-gradient(circle at 36% 32%,#f8dfa4 0 28%,#cb9b4c 58%,#8a6524 100%);box-shadow:inset 0 0 0 .5px rgba(0,0,0,.3)}',
    '#m5-adv-board .m5-section-title{display:flex;align-items:center;font-size:13.5px;font-weight:900;margin:0 0 10px;color:#16161a;letter-spacing:-.2px}',
    '#m5-adv-board .m5-section-title::before{content:"";width:3px;height:12px;background:#17171a;margin-right:7px;flex:none}',
    '#m5-adv-board .m5-actions{display:flex;flex-wrap:wrap;gap:8px}',
    '#m5-adv-board button,#m5-adv-board label{color:#17171a;background:#fff;border:1px solid #d6d6db;border-radius:4px;cursor:pointer;font:inherit}',
    '#m5-load{flex:1 1 150px;display:inline-flex;align-items:center;justify-content:center;min-height:48px;padding:0 14px;font-weight:800;letter-spacing:.04em;background:linear-gradient(180deg,#2b2b31,#131316)!important;color:#fff!important;border:1px solid #000!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.2),inset 0 -2px 0 rgba(0,0,0,.5)!important}',
    '#m5-load:active{transform:translateY(1px)}',
    '#m5-firmware{position:absolute;width:1px;height:1px;clip-path:inset(50%)}',
    '#m5-restart{flex:0 0 92px;min-height:48px;padding:0 12px;font-weight:800;box-shadow:inset 0 -2px 0 rgba(0,0,0,.07)}',
    '#m5-restart:disabled{opacity:.42}',
    '#m5-adv-board .m5-card-toggle{display:flex;align-items:center;gap:8px;margin:12px 0 0;background:transparent;border:0;color:#55555d;cursor:pointer;font:10.5px ui-monospace,Menlo,monospace;letter-spacing:.05em}',
    '#m5-virtual-sd{appearance:none;-webkit-appearance:none;width:16px;height:16px;margin:0;border:1.5px solid #b8b8c0;border-radius:2px;background:#fff;flex:none;position:relative}',
    '#m5-virtual-sd:checked{background:#17171a;border-color:#17171a}',
    '#m5-virtual-sd:checked::after{content:"";position:absolute;left:4px;top:1px;width:4px;height:8px;border:solid #fff;border-width:0 2px 2px 0;transform:rotate(42deg)}',
    '#m5-adv-status{margin:11px 0 0;color:#97979e;font:10.5px/1.7 ui-monospace,Menlo,monospace;letter-spacing:.04em;overflow-wrap:anywhere}',
    '#m5-adv-screen{display:block;width:100%;max-width:100%;box-sizing:border-box;height:auto;aspect-ratio:240/135;image-rendering:pixelated;background:#000;margin:10px auto 2px;border:6px solid #26262b;border-radius:4px;box-shadow:0 0 0 1px #17171a}',
    '#m5-adv-board .m5-screen-card{padding:9px 9px 13px}',
    '.m5-screen-card .m5-section-title{padding:3px 4px;margin-bottom:8px!important}',
    '#m5-adv-keyboard-edge{width:100%;max-width:100%;box-sizing:border-box;margin:12px auto 0;overflow:hidden;border:1px solid #d6d6db;border-radius:3px;background:#f7f7f8}',
    '#m5-adv-keybed{position:relative;width:104%;margin-left:-2%;aspect-ratio:866/305;overflow:hidden;isolation:isolate}',
    '@media(max-width:540px){#m5-adv-board{padding-left:12px;padding-right:12px}#m5-adv-board .m5-screen-card{padding:8px 8px 12px}}',
    '#m5-adv-photo{position:absolute;left:0;top:-72.79%;display:block;width:100%;height:auto;pointer-events:none;user-select:none}',
    '#m5-keyboard{position:absolute;left:3.15%;right:2.4%;top:.21%;height:99.07%;display:grid;grid-template:repeat(4,minmax(0,1fr))/repeat(14,minmax(0,1fr));touch-action:none}',
    '#m5-keyboard button{position:relative;padding:0;min-width:0;min-height:0;border:0;background:transparent;touch-action:none;user-select:none;-webkit-tap-highlight-color:transparent}',
    '#m5-keyboard button[aria-pressed=true]::after,#m5-keyboard button:focus-visible::after{content:"";position:absolute;inset:57% 12% 10%;border-radius:24%;background:#e8342a55;box-shadow:inset 0 0 0 2px #e8342a;pointer-events:none}',
    '#m5-adv-details{padding:0}',
    '#m5-adv-details summary{cursor:pointer;font-weight:900;color:#16161a;padding:12px 13px;list-style:none;display:flex;align-items:center;font-size:13.5px}',
    '#m5-adv-details summary::-webkit-details-marker{display:none}',
    '#m5-adv-details summary::before{content:"";width:3px;height:12px;background:#17171a;margin-right:7px;flex:none}',
    '#m5-adv-log{margin:0 13px 13px;white-space:pre-wrap;overflow-wrap:anywhere;max-height:220px;overflow:auto;background:#17171a;color:#d2d2da;border-radius:3px;padding:10px;font:11px/1.6 ui-monospace,Menlo,monospace}'
  ].join('\n');
  document.head.appendChild(style);
  var page = document.createElement('main');
  page.id = 'm5-adv-board';
  page.innerHTML = '<section class="m5-card"><h2 class="m5-section-title">固件</h2>' +
    '<div class="m5-actions"><label id="m5-load" for="m5-firmware">选择整包 .bin</label>' +
    '<input id="m5-firmware" type="file" accept=".bin" aria-label="选择整包 .bin">' +
    '<button type="button" id="m5-restart" disabled>重启</button></div>' +
    '<label class="m5-card-toggle"><input id="m5-virtual-sd" type="checkbox">虚拟 microSD（重启生效）</label>' +
    '<p id="m5-adv-status" role="status">选择 Cardputer ADV 整包后自动运行。</p></section>' +
    '<section class="m5-card m5-screen-card"><h2 class="m5-section-title">模拟屏幕</h2>' +
      '<canvas id="m5-adv-screen" width="240" height="135" aria-label="Cardputer ADV 屏幕"></canvas>' +
      '<div id="m5-adv-keyboard-edge"><div id="m5-adv-keybed"><img id="m5-adv-photo" width="866" height="558" alt="" draggable="false">' +
      '<div id="m5-keyboard" role="group" aria-label="Cardputer ADV 键盘"></div></div></div></section>' +
    '<details id="m5-adv-details"><summary>运行日志</summary><pre id="m5-adv-log"></pre></details>';
  page.querySelector('#m5-adv-photo').src = cardputerChassisImage;
  document.body.appendChild(page);

  var firmwareName;
  if (local) {
    var header = document.createElement('header');
    header.id = 'local-header';
    header.innerHTML = '<button type="button" aria-label="返回">‹</button><h1>Cardputer ADV 模拟器</h1><span></span>';
    header.querySelector('button').onclick = () => local.close();
    page.prepend(header);
    var card = page.querySelector('.m5-card');
    var modes = document.createElement('div');
    modes.id = 'local-modes';
    modes.setAttribute('role', 'group');
    modes.setAttribute('aria-label', '模拟核心');
    modes.innerHTML = '<button type="button" data-mode="jit">JIT 加速</button><button type="button" data-mode="wasm">兼容模式</button>';
    card.replaceChild(modes, card.firstChild);
    var choose = document.createElement('button');
    choose.id = 'm5-load';
    choose.type = 'button';
    choose.textContent = '选择整包 .bin';
    choose.onclick = () => local.choose();
    card.querySelector('#m5-load').replaceWith(choose);
    var exportButton = document.createElement('button');
    exportButton.id = 'local-export';
    exportButton.type = 'button';
    exportButton.hidden = true;
    exportButton.textContent = '导出';
    exportButton.onclick = () => local.exportImage();
    card.querySelector('.m5-actions').append(exportButton);
    firmwareName = document.createElement('p');
    firmwareName.id = 'local-firmware-name';
    firmwareName.hidden = true;
    card.querySelector('.m5-actions').after(firmwareName);
    card.querySelector('.m5-card-toggle').lastChild.textContent = '虚拟 microSD（重启生效）';
    modes.querySelector('[data-mode="jit"]').disabled = !local.supportsJit();
    modes.querySelectorAll('button').forEach(button => {
      button.onclick = () => {
        if (button.dataset.mode === mode) return;
        mode = button.dataset.mode;
        updateMode();
        if (image) start(image);
      };
    });
  }

  var input = document.getElementById('m5-firmware');
  var screen = document.getElementById('m5-adv-screen');
  var status = document.getElementById('m5-adv-status');
  var restart = document.getElementById('m5-restart');
  var log = document.getElementById('m5-adv-log');
  var details = document.getElementById('m5-adv-details');
  var sdToggle = document.getElementById('m5-virtual-sd');
  var sdImage = null;
  var sdAttached = false;
  var keyboard = document.getElementById('m5-keyboard');
  var emu, parts, image, generation = 0, runtime, startedAt, faultLine;
  var frameRequest = 0;
  var menuPaint = null;
  var lastCheckedLog = "";
  var runQueue = new MessageChannel();
  runQueue.port1.onmessage = event => run(event.data);
  var pointerKeys = new Map();

  function updateMode() {
    if (!local) return;
    modes.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === mode));
    sdToggle.closest('label').hidden = mode === 'jit';
  }
  updateMode();
  function keyUp(code) {
    if (nativeRunning) local.key(generation, code, false);
    else if (parts) parts.key(code, false);
  }
  window.m5SetForeground = function (value) {
    if (foreground === value) return;
    foreground = value;
    if (!value) {
      pointerKeys.forEach(code => keyUp(code));
      pointerKeys.clear();
      Array.prototype.forEach.call(keyboard.children, button => button.setAttribute('aria-pressed','false'));
    } else if (emu) runQueue.port2.postMessage(generation);
  };

  function createVirtualCard() {
    // FAT16 superfloppy, 16 MiB, two FATs and an empty 512-entry root directory.
    var card = new Uint8Array(16 * 1024 * 1024);
    var bp = new DataView(card.buffer);
    function text(offset, value) {
      for (var i = 0; i < value.length; i++) card[offset + i] = value.charCodeAt(i);
    }
    card.set([0xeb, 0x3c, 0x90]);
    text(3, 'MSDOS5.0');
    bp.setUint16(11, 512, true);
    card[13] = 4;
    bp.setUint16(14, 1, true);
    card[16] = 2;
    bp.setUint16(17, 512, true);
    bp.setUint16(19, 32768, true);
    card[21] = 0xf8;
    bp.setUint16(22, 32, true);
    bp.setUint16(24, 32, true);
    bp.setUint16(26, 64, true);
    card[36] = 0x80;
    card[38] = 0x29;
    bp.setUint32(39, 0x4d354144, true);
    text(43, 'M5ADV      ');
    text(54, 'FAT16   ');
    bp.setUint16(510, 0xaa55, true);
    card.set([0xf8, 0xff, 0xff, 0xff], 512);
    card.set([0xf8, 0xff, 0xff, 0xff], 33 * 512);
    return card;
  }

  function writeLog(text) {
    if (text) log.textContent = (log.textContent + text).slice(-16000);
  }
  function stop() {
    if (nativeRunning) {
      local.stop();
      nativeRunning = false;
    }
    if (frameRequest) cancelAnimationFrame(frameRequest);
    frameRequest = 0;
    menuPaint = null;
    pointerKeys.clear();
    Array.prototype.forEach.call(keyboard.children, button => button.setAttribute('aria-pressed','false'));
    parts = null;
    if (emu) {
      try {
        if (sdAttached) sdImage = emu.sd_image() || sdImage;
      } catch (error) {
        writeLog('\n虚拟 microSD 无法读回：' + error.message + '\n');
      } finally {
        sdAttached = false;
        emu.free();
        emu = null;
      }
    }
  }
  function findFirmwareFault(text) {
    var match = text.match(/(?:Invalid image block, can't boot|Guru Meditation Error:[^\r\n]*|(?:^|[\r\n])abort\(\) was called[^\r\n]*|(?:^|[\r\n])assert failed:[^\r\n]*)[\r\n]/i);
    return match ? match[0].trim() : '';
  }

  function faultStatus(message) {
    if (/Invalid image block, can't boot/i.test(message)) return 'ESP32-S3 ROM 无法启动此镜像 · 已展开日志';
    var watchdog = message.match(/Interrupt wdt timeout on CPU(\d+)/i);
    return watchdog ? '固件异常 · CPU' + watchdog[1] + ' 中断看门狗超时' : '固件异常 · 已展开运行日志';
  }

  function run(id) {
    if (id !== generation || !emu || !foreground) return;
    try {
      // Keep GPIO probe edges observable until display writes begin.
      var deadline = performance.now() + 8;
      while (performance.now() < deadline) {
        if (parts.sampleMatrix()) {
          for (var scan = 0; scan < 1024; scan++) {
            writeLog(emu.run_batch(8));
            parts.sampleMatrix();
            if (emu.cosim_awaiting_device()) break;
          }
        } else if (parts.stats.pixels) writeLog(emu.run_batch(20000));
        else {
          for (var step = 0; step < 32; step++) {
            writeLog(emu.run_batch(48));
            parts.samplePanelProbe();
            if (emu.cosim_awaiting_device()) break;
          }
        }
        parts.drain();
        emu.cosim_service();
        parts.drain();
        if (!faultLine && log.textContent !== lastCheckedLog) {
          lastCheckedLog = log.textContent;
          faultLine = findFirmwareFault(lastCheckedLog);
        }
        if (faultLine) {
          details.open = true;
          status.textContent = faultStatus(faultLine);
          // Retain the first panic and let the guest print its backtrace before stopping.
          if (/Backtrace:|Rebooting/i.test(log.textContent) || emu.faulted() || emu.needs_restart()) {
            throw new Error(faultLine);
          }
        } else if (emu.faulted()) throw new Error(emu.fault_report());
        else if (emu.needs_restart()) throw new Error('固件请求重启，请查看日志或手动重启。');
      }
      if (!frameRequest) frameRequest = requestAnimationFrame(() => {
        frameRequest = 0;
        if (id === generation && parts && canPresentFrame(performance.now())) parts.draw();
      });
      var diagnostics = parts.stats;
      var nextStatus = '正在运行 · 等待固件初始化屏幕';
      if (diagnostics.pixels > diagnostics.blankPixels) {
        nextStatus = '正在运行 · 已收到屏幕画面';
      } else if (/Keyboard: Unsupported board type: 136\b/.test(log.textContent)) {
        nextStatus = '固件将模拟设备识别为 StampS3，ADV 屏幕和键盘可能无法初始化。';
        if (status.textContent !== nextStatus) {
          writeLog('\n[模拟器] 屏幕 SPI 传输：' + diagnostics.spi +
            '，屏幕 ID 读取：' + (diagnostics.panelIdReads + diagnostics.gpioPanelIdReads) +
            '，键盘读取：' + diagnostics.keyboardReads + '。\n');
          details.open = true;
        }
      } else if (performance.now() - startedAt > 8000) {
        if (diagnostics.pixels) nextStatus = '固件目前只写入了黑色像素。';
        else if (diagnostics.spi) {
          nextStatus = '已收到屏幕 SPI 指令，但没有可显示的像素。色彩模式 0x' +
            diagnostics.colorMode.toString(16) + '，最近屏幕命令 0x' + diagnostics.lastCommand.toString(16) + '。';
        } else nextStatus = '固件尚未驱动屏幕，请查看运行日志。';
      }
      if (!faultLine && status.textContent !== nextStatus) status.textContent = nextStatus;
      runQueue.port2.postMessage(id);
    } catch (error) {
      parts.draw();
      if (!faultLine) writeLog('\n' + error.message);
      details.open = true;
      status.textContent = faultStatus(faultLine || error.message);
      stop();
    }
  }
  function canPresentFrame(now) {
    if (!menuPaint) return true;
    var pixels = parts.stats.pixels;
    if (pixels > menuPaint.pixels && pixels === parts.stats.fullFrameAt) {
      menuPaint = null;
      return true;
    }
    if (pixels !== menuPaint.pixels) {
      menuPaint.pixels = pixels;
      menuPaint.sawWrite = true;
      menuPaint.lastWrite = now;
    }
    // Let the firmware finish drawing a key-triggered menu before exposing the
    // canvas. Keep a deadline for animations and continuous screen updates.
    if (now < menuPaint.deadline && (!menuPaint.sawWrite || now - menuPaint.lastWrite < 40)) return false;
    menuPaint = null;
    return true;
  }
  function pressKey(code) {
    if (nativeRunning) {
      local.key(generation, code, true);
      return;
    }
    var now = performance.now();
    if (!menuPaint) {
      menuPaint = { pixels: parts.stats.pixels, lastWrite: now, deadline: now + 320 };
    } else {
      menuPaint.lastWrite = now;
    }
    parts.key(code, true);
  }
  async function start(buffer) {
    var id = ++generation;
    stop();
    restart.disabled = true;
    status.textContent = '正在启动 ESP32-S3…';
    log.textContent = '';
    faultLine = '';
    lastCheckedLog = '';
    details.open = false;
    screen.getContext('2d').clearRect(0,0,240,135);
    try {
      if (local && mode === 'jit') {
        if (classifyCardputerImage(new Uint8Array(buffer)) !== 'merged') {
          throw new Error('JIT 加速需要 ESP32-S3 整包固件。可切换兼容模式尝试加载。');
        }
        nativeRunning = true;
        local.start(id);
        return;
      }
      if (!runtime) {
        runtime = import(new URL('pkg/esp_emu.js', location.href).href).then(async module => {
          await module.default();
          return module.WasmEmulator;
        }).catch(error => { runtime = null; throw error; });
      }
      var Emulator = await runtime;
      var prepared = await prepareSimulatorImage(buffer);
      if (id !== generation) return;
      emu = new Emulator('esp32s3');
      emu.load_default_rom();
      emu.set_boot_from_rom(true);
      if (sdToggle.checked) {
        try {
          // Cardputer ADV wires the slot to SPI, CS GPIO12.
          if (!sdImage) sdImage = createVirtualCard();
          emu.sd_attach(sdImage, 'cs=12');
          sdAttached = true;
          writeLog('虚拟 microSD 已接入（16 MB FAT16，GPIO12）。\n');
        } catch (error) {
          writeLog('虚拟 microSD 接入失败：' + error.message + '\n');
          details.open = true;
        }
      }
      if (prepared.kind === 'reconstructed') {
        writeLog('已为已验证的应用镜像补齐模拟启动区。\n');
      } else {
        writeLog('已识别 ESP32-S3 整包。\n');
      }
      emu.load_firmware(prepared.flash);
      parts = cardputerParts.attach(emu, screen.getContext('2d'));
      writeLog('已接入 LCD、键盘及 BMI270 / ES8311 的寄存器级模型。\n');
      status.textContent = '正在运行 · 等待固件初始化屏幕';
      restart.disabled = false;
      startedAt = performance.now();
      run(id);
    } catch (error) {
      if (id !== generation) return;
      stop();
      writeLog(error.message);
      status.textContent = '无法启动模拟，请查看运行日志。';
    }
  }
  input.addEventListener('change', async function () {
    var file = input.files[0];
    input.value = '';
    if (!file) return;
    if (!/\.bin$/i.test(file.name) || !file.size || file.size > 8 * 1024 * 1024) {
      status.textContent = '请选择不超过 8 MB 的整包 .bin。';
      return;
    }
    var id = ++generation;
    stop();
    restart.disabled = true;
    try {
      var data = await file.arrayBuffer();
      if (id !== generation) return;
      image = data;
      start(image);
    } catch (error) {
      if (id === generation) status.textContent = '读取固件失败。';
    }
  });
  var nativePixels = screen.getContext('2d').createImageData(240, 135);
  var rgb565 = new Uint32Array(65536);
  for (var i = 0; i < rgb565.length; ++i) {
    var r = i >> 11, g = (i >> 5) & 63, b = i & 31;
    rgb565[i] = (255 << 24) | ((b << 3 | b >> 2) << 16)
        | ((g << 2 | g >> 4) << 8) | (r << 3 | r >> 2);
  }
  var nativeRgba = new Uint32Array(nativePixels.data.buffer);
  window.m5NativeFrame = function (id, data) {
    if (id !== generation || !nativeRunning || !foreground) return;
    var bytes = atob(data);
    if (bytes.length !== nativeRgba.length * 2) return;
    for (var i = 0; i < nativeRgba.length; ++i) {
      nativeRgba[i] = rgb565[bytes.charCodeAt(i * 2) | bytes.charCodeAt(i * 2 + 1) << 8];
    }
    screen.getContext('2d').putImageData(nativePixels, 0, 0);
    if (restart.disabled) {
      restart.disabled = false;
      status.textContent = '正在运行 · JIT 加速';
    }
  };
  window.m5NativeError = function (id, message) {
    if (id !== generation || !nativeRunning) return;
    nativeRunning = false;
    restart.disabled = false;
    status.textContent = 'JIT 核心已停止';
    writeLog(message);
    details.open = true;
  };
  window.m5LocalError = function (message) { status.textContent = message; };
  window.m5LoadLocalFirmware = async function (url, name) {
    var id = ++generation;
    stop();
    image = null;
    restart.disabled = true;
    status.textContent = '正在载入 ' + name + '…';
    if (local) {
      firmwareName.hidden = false;
      firmwareName.textContent = name;
      exportButton.hidden = false;
    }
    try {
      var response = await fetch(url);
      if (!response.ok) throw new Error('无法读取本机固件');
      var data = await response.arrayBuffer();
      if (id !== generation) return;
      image = data;
      start(image);
    } catch (error) {
      if (id === generation) status.textContent = '无法载入固件，请重新下载或手动选择整包。';
    }
  };

  restart.onclick = () => { if (image) start(image); };
  cardputerParts.keys.forEach((row, y) => row.forEach((label,x) => {
    var button = document.createElement('button'), code = cardputerParts.keyCode(y,x);
    button.type = 'button';
    button.setAttribute('aria-label', label);
    button.setAttribute('aria-pressed','false');
    button.onpointerdown = event => {
      if ((!parts && !nativeRunning) || pointerKeys.has(event.pointerId)) return;
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      pointerKeys.set(event.pointerId,code);
      button.setAttribute('aria-pressed','true');
      pressKey(code);
    };
    var release = event => {
      if (!pointerKeys.delete(event.pointerId)) return;
      if (!Array.from(pointerKeys.values()).includes(code)) {
        keyUp(code);
        button.setAttribute('aria-pressed','false');
      }
    };
    button.onpointerup = button.onpointercancel = button.onlostpointercapture = release;
    button.onkeydown = event => {
      if (!event.repeat && (parts || nativeRunning) && (event.key === 'Enter' || event.key === ' ')) {
        event.preventDefault(); button.setAttribute('aria-pressed','true'); pressKey(code);
      }
    };
    button.onkeyup = event => {
      if ((parts || nativeRunning) && (event.key === 'Enter' || event.key === ' ')) {
        event.preventDefault(); button.setAttribute('aria-pressed','false'); keyUp(code);
      }
    };
    keyboard.appendChild(button);
  }));
  window.addEventListener('pagehide', () => { generation++; stop(); });
  if (local) local.ready();
  return true;
})();
