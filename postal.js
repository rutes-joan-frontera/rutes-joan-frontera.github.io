// "Envia una postal": the postcard is drawn on the phone itself.
// Nothing is uploaded or stored; the photo and message only leave the
// phone when the person chooses to share or save the image.
(function () {
  var canvas = document.getElementById('pc-canvas');
  if (!canvas || !canvas.getContext) return;

  var ctx = canvas.getContext('2d');
  var W = canvas.width, H = canvas.height, P = 56;
  var SERIF = '"Iowan Old Style", "Palatino Linotype", Palatino, "Book Antiqua", Georgia, "Noto Serif", serif';
  var SANS = 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
  var INK = '#1c1a17', MUTED = '#6a6358', PAPER = '#fbf9f4';
  var ROUTES = {
    torrent: { name: 'Ruta del Torrent dels Abadals', color: '#f2d21b' },
    ferrada: { name: 'Via Ferrada del Turó del Marquès', color: '#d62a1e' }
  };
  var MONTHS = ['GEN', 'FEB', 'MARÇ', 'ABR', 'MAIG', 'JUNY', 'JUL', 'AG', 'SET', 'OCT', 'NOV', 'DES'];
  var DEFAULT_MSG = 'Records des de Castellbell i el Vilar!';
  var FILE_NAME = 'postal-rutes-joan-frontera.jpg';
  var SITE = 'https://rutes-joan-frontera.github.io/';
  // Travels with the photo: a caption in WhatsApp, the body of an email. The link
  // goes inside the text (not as a separate url) because that is what most apps keep.
  // One paragraph, short enough to take 3 lines under the photo in WhatsApp.
  var SHARE_TEXT = 'Una postal de Les Rutes Joan Frontera. Visita: ' + SITE;

  var section = document.getElementById('postal');
  var msg = document.getElementById('pc-msg');
  var left = document.getElementById('pc-left');
  var tiles = Array.prototype.slice.call(document.querySelectorAll('.pc-photos [data-src]'));
  var ownTile = document.getElementById('pc-own');
  var fileInput = document.getElementById('pc-file');
  var routeBtns = Array.prototype.slice.call(document.querySelectorAll('.seg [data-route]'));
  var shareBtn = document.getElementById('pc-share');
  var saveBtn = document.getElementById('pc-save');
  var hint = document.getElementById('pc-hint');

  var state = { img: null, route: 'torrent', blob: null, ownURL: null, started: false };
  var loaded = {};

  function load(src) {
    if (!loaded[src]) {
      loaded[src] = new Promise(function (res, rej) {
        var i = new Image();
        i.onload = function () { res(i); };
        i.onerror = rej;
        i.src = src;
      });
    }
    return loaded[src];
  }

  // Text with letter spacing (canvas letterSpacing is not available everywhere)
  function spaced(c, text, x, y, sp, align) {
    var chars = Array.from(text), widths = [], total = 0;
    chars.forEach(function (ch) { var w = c.measureText(ch).width; widths.push(w); total += w + sp; });
    total -= sp;
    var cx = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x;
    var before = c.textAlign;
    c.textAlign = 'left';
    chars.forEach(function (ch, i) { c.fillText(ch, cx, y); cx += widths[i] + sp; });
    c.textAlign = before;
  }

  function wrap(text, maxW) {
    var out = [], line = '';
    text.split(/\s+/).filter(Boolean).forEach(function (word) {
      var test = line ? line + ' ' + word : word;
      if (line && ctx.measureText(test).width > maxW) { out.push(line); line = word; } else { line = test; }
    });
    if (line) out.push(line);
    return out;
  }

  function cover(img, x, y, w, h) {
    var iw = img.naturalWidth, ih = img.naturalHeight;
    var s = Math.max(w / iw, h / ih), sw = w / s, sh = h / s;
    ctx.drawImage(img, (iw - sw) / 2, (ih - sh) * 0.45, sw, sh, x, y, w, h);
  }

  // A postage stamp with perforated edges and the route's trail marker
  function stamp(route) {
    var sw = 170, sh = 206, m = 12;
    var c = document.createElement('canvas');
    c.width = sw + 2 * m; c.height = sh + 2 * m;
    var s = c.getContext('2d');
    s.translate(m, m);
    s.fillStyle = '#ffffff';
    s.fillRect(0, 0, sw, sh);
    s.globalCompositeOperation = 'destination-out';
    function holes(len, cb) { var n = Math.round(len / 17), step = len / n; for (var i = 0; i < n; i++) cb((i + 0.5) * step); }
    function hole(x, y) { s.beginPath(); s.arc(x, y, 6, 0, Math.PI * 2); s.fill(); }
    holes(sw, function (x) { hole(x, 0); hole(x, sh); });
    holes(sh, function (y) { hole(0, y); hole(sw, y); });
    s.globalCompositeOperation = 'source-over';
    s.strokeStyle = INK; s.lineWidth = 2;
    s.strokeRect(15, 15, sw - 30, sh - 30);
    s.fillStyle = route.color; s.fillRect(sw / 2 - 42, 38, 84, 21);
    s.fillStyle = '#000000'; s.fillRect(sw / 2 - 42, 59, 84, 21);
    s.fillStyle = INK; s.font = '700 17px ' + SANS;
    spaced(s, 'RUTES', sw / 2, 120, 2, 'center');
    spaced(s, 'JOAN', sw / 2, 143, 2, 'center');
    spaced(s, 'FRONTERA', sw / 2, 166, 2, 'center');
    return c;
  }

  // A round postmark with the place name and today's date
  function postmark(cx, cy) {
    var d = new Date();
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.22);
    ctx.strokeStyle = ctx.fillStyle = 'rgba(28, 26, 23, 0.8)';
    ctx.lineWidth = 3.5; ctx.beginPath(); ctx.arc(0, 0, 82, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, 50, 0, Math.PI * 2); ctx.stroke();
    ctx.font = '700 14px ' + SANS;
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    var ring = Array.from('CASTELLBELL I EL VILAR · '), r = 58;
    var widths = ring.map(function (ch) { return ctx.measureText(ch).width; });
    var sum = widths.reduce(function (a, b) { return a + b; }, 0);
    var a = -Math.PI / 2, extra = (Math.PI * 2 - sum / r) / ring.length;
    ring.forEach(function (ch, i) {
      var half = widths[i] / 2 / r;
      a += half;
      ctx.save();
      ctx.translate(r * Math.cos(a), r * Math.sin(a));
      ctx.rotate(a + Math.PI / 2);
      ctx.fillText(ch, 0, 0);
      ctx.restore();
      a += half + extra;
    });
    ctx.font = '700 24px ' + SANS;
    ctx.fillText(d.getDate() + ' ' + MONTHS[d.getMonth()], 0, 0);
    ctx.font = '600 20px ' + SANS;
    ctx.fillText(String(d.getFullYear()), 0, 25);
    ctx.restore();
  }

  function draw() {
    var route = ROUTES[state.route];
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H);

    // Photo
    var ph = 880;
    if (state.img) { cover(state.img, P, P, W - 2 * P, ph); }
    else { ctx.fillStyle = '#e6e1d6'; ctx.fillRect(P, P, W - 2 * P, ph); }

    // Message, in italic, shrinking a little if it is long
    var text = (msg.value.trim() || DEFAULT_MSG).replace(/\s+/g, ' ');
    var size = 52, lines;
    for (;;) {
      ctx.font = 'italic ' + size + 'px ' + SERIF;
      lines = wrap(text, 760);
      if (lines.length <= 3 || size <= 40) break;
      size -= 6;
    }
    if (lines.length > 4) { lines = lines.slice(0, 4); lines[3] = lines[3].replace(/\s*\S*$/, '') + '…'; }
    var lh = Math.round(size * 1.27);
    ctx.fillStyle = INK;
    lines.forEach(function (l, i) { ctx.fillText(l, P, 990 + size + i * lh); });

    // Stamp and postmark
    var st = stamp(route), sx = W - P - 170, sy = 976;
    ctx.save();
    ctx.translate(sx + 85, sy + 103);
    ctx.rotate(0.05);
    ctx.shadowColor = 'rgba(0, 0, 0, 0.18)'; ctx.shadowBlur = 12; ctx.shadowOffsetY = 3;
    ctx.drawImage(st, -st.width / 2, -st.height / 2);
    ctx.restore();
    postmark(sx - 58, sy + 196);

    // Rule and signature block
    ctx.fillStyle = '#d9d3c6'; ctx.fillRect(P, 1240, W - 2 * P, 2);
    ctx.fillStyle = INK; ctx.font = '700 46px ' + SERIF;
    ctx.fillText('Les Rutes Joan Frontera', P, 1310);
    ctx.fillStyle = route.color; ctx.fillRect(P, 1336, 48, 12);
    ctx.fillStyle = '#000000'; ctx.fillRect(P, 1348, 48, 12);
    ctx.fillStyle = MUTED; ctx.font = '600 23px ' + SANS;
    spaced(ctx, route.name.toUpperCase(), P + 66, 1357, 1.6, 'left');
    ctx.font = '500 24px ' + SANS;
    ctx.fillText('rutes-joan-frontera.github.io', P, 1420);

    // Keep a ready-made image so sharing starts instantly on tap
    state.blob = null;
    canvas.toBlob(function (b) { state.blob = b; }, 'image/jpeg', 0.9);
  }

  var timer;
  function redraw() { clearTimeout(timer); timer = setTimeout(draw, 120); }

  function pick(tile) {
    tiles.concat(ownTile).forEach(function (t) { t.classList.toggle('is-on', t === tile); });
    tiles.forEach(function (t) { t.setAttribute('aria-pressed', String(t === tile)); });
  }
  function setRoute(r) {
    state.route = r;
    routeBtns.forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.route === r)); });
  }

  tiles.forEach(function (t) {
    t.addEventListener('click', function () {
      pick(t);
      if (t.dataset.route) setRoute(t.dataset.route);
      load(t.dataset.src).then(function (img) { state.img = img; draw(); });
    });
  });

  fileInput.addEventListener('change', function () {
    var f = fileInput.files && fileInput.files[0];
    if (!f) return;
    if (state.ownURL) URL.revokeObjectURL(state.ownURL);
    state.ownURL = URL.createObjectURL(f);
    load(state.ownURL).then(function (img) {
      state.img = img;
      ownTile.style.backgroundImage = 'url("' + state.ownURL + '")';
      ownTile.classList.add('has-photo');
      pick(ownTile);
      draw();
    }).catch(function () {
      alert('No s’ha pogut obrir aquesta foto. Prova amb una altra.');
    });
  });

  routeBtns.forEach(function (b) {
    b.addEventListener('click', function () { setRoute(b.dataset.route); draw(); });
  });

  msg.addEventListener('input', function () {
    left.textContent = String(msg.maxLength - msg.value.length);
    redraw();
  });

  // Where a plain download ends up depends on the phone: on iPhone it goes to
  // the Files app (not Photos); on Android to the Download folder, which the
  // gallery also shows. So iPhone saves through the share menu ("Save Image").
  var UA = navigator.userAgent;
  var IOS = /iPad|iPhone|iPod/.test(UA) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var ANDROID = /Android/.test(UA);
  var saved = document.getElementById('pc-saved');

  function postcardFile() { return new File([state.blob], FILE_NAME, { type: 'image/jpeg' }); }

  function download() {
    var url = URL.createObjectURL(state.blob);
    var a = document.createElement('a');
    a.href = url; a.download = FILE_NAME;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
    saved.textContent = IOS ? "Postal desada a l'app Fitxers, a la carpeta de baixades."
      : ANDROID ? 'Postal desada a la carpeta de baixades (Download). També la trobaràs a la galeria.'
      : 'Postal desada a la carpeta de baixades.';
    saved.hidden = false;
  }

  function save() {
    if (!state.blob) return;
    if (IOS && canShareFiles) {
      navigator.share({ files: [postcardFile()] })
        .catch(function (e) { if (e && e.name !== 'AbortError') download(); });
    } else {
      download();
    }
  }

  // Share the image straight to WhatsApp, email... where the phone allows it
  var canShareFiles = false;
  try {
    canShareFiles = !!(navigator.canShare && navigator.canShare({
      files: [new File([new Blob(['x'], { type: 'image/jpeg' })], FILE_NAME, { type: 'image/jpeg' })]
    }));
  } catch (e) { canShareFiles = false; }

  if (canShareFiles) {
    shareBtn.hidden = false;
    shareBtn.addEventListener('click', function () {
      if (!state.blob) return;
      navigator.share({ files: [postcardFile()], title: 'Postal de Les Rutes Joan Frontera', text: SHARE_TEXT })
        .catch(function (e) { if (e && e.name !== 'AbortError') download(); });
    });
    if (IOS) {
      hint.textContent = "Per tenir-la a Fotos: toca «Desa la postal» i, al menú que s'obre, tria desar la imatge.";
      hint.hidden = false;
    }
  } else {
    saveBtn.classList.add('btn--main');
    hint.hidden = false;
  }
  saveBtn.addEventListener('click', save);

  // Copy the guide's link, to paste next to the photo (some apps drop the shared text)
  var copyBtn = document.getElementById('pc-copy');
  var copyLabel = document.getElementById('pc-copy-label');
  var copyText = copyLabel.textContent, copyTimer;
  function copied() {
    copyLabel.textContent = 'Enllaç copiat';
    clearTimeout(copyTimer);
    copyTimer = setTimeout(function () { copyLabel.textContent = copyText; }, 2500);
  }
  function copyOld() {
    var t = document.createElement('textarea');
    t.value = SITE; t.setAttribute('readonly', '');
    t.style.position = 'fixed'; t.style.opacity = '0';
    document.body.appendChild(t); t.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    t.remove();
    if (ok) copied(); else window.prompt("Copia l'enllaç:", SITE);
  }
  copyBtn.addEventListener('click', function () {
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(SITE).then(copied, copyOld);
    else copyOld();
  });

  // Start drawing only when the section comes close, to keep the page light
  function start() {
    if (state.started) return;
    state.started = true;
    draw();
    load(tiles[0].dataset.src).then(function (img) { if (!state.img) { state.img = img; draw(); } });
  }
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) {
      if (es.some(function (e) { return e.isIntersecting; })) { io.disconnect(); start(); }
    }, { rootMargin: '600px 0px' });
    io.observe(section);
  } else {
    start();
  }
})();
