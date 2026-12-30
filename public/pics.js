/* Finding the people in a photo and drawing it again: both on the visitor’s own device. The model in people.bin is MediaPipe Selfie Segmentation (Google, Apache License 2.0). */
// People in a picture, found on this device and nowhere else. A small reader for MediaPipe's selfie segmentation model (Google, Apache 2.0),
// written for this page: the picture is never sent anywhere, and nothing is kept.
(function () {
  var M = null, wait = null;
  function half(u) { var s = u & 32768 ? -1 : 1, e = u >> 10 & 31, f = u & 1023; return e ? s * Math.pow(2, e - 15) * (1 + f / 1024) : s * Math.pow(2, -14) * (f / 1024); }
  function load(url) {
    if (M) return Promise.resolve(M); if (wait) return wait;
    return (wait = fetch(url).then(function (r) { if (!r.ok) throw new Error('no model'); return r.arrayBuffer(); }).then(function (b) {
      var n = new DataView(b).getUint32(0, true), g = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), u = new Uint16Array(b.slice(4 + n)), w = new Float32Array(u.length), T = new Float32Array(65536), done = new Uint8Array(65536);
      for (var i = 0; i < u.length; i++) { if (!done[u[i]]) { T[u[i]] = half(u[i]); done[u[i]] = 1; } w[i] = T[u[i]]; } g.w = w; return (M = g);
    }).catch(function (e) { wait = null; throw e; }));
  }
  // One pass over 256 by 256 points: how sure it is, at each, that a person is there.
  function run(g, x) {
    var t = {}, w = g.w, last = {}; t[g.in] = x; g.ops.forEach(function (o, i) { last[o[1]] = i; if (o[0] === '+' || o[0] === '*') last[o[3]] = i; });
    g.ops.forEach(function (o, idx) {
      var k = o[0], a = t[o[1]], r, i, n, y, xx, c, j;
      if (k === 'r') { n = a.length; r = new Float32Array(n); for (i = 0; i < n; i++) r[i] = a[i] > 0 ? a[i] : 0; }
      else if (k === 'h') { n = a.length; r = new Float32Array(n); for (i = 0; i < n; i++) { var v = a[i]; r[i] = v <= -3 ? 0 : v >= 3 ? v : v * (v + 3) / 6; } }
      else if (k === 's') { n = a.length; r = new Float32Array(n); for (i = 0; i < n; i++) r[i] = 1 / (1 + Math.exp(-a[i])); }
      else if (k === '+' || k === '*') { var b = t[o[3]]; if (b.length > a.length) { var q0 = a; a = b; b = q0; } n = a.length; var m = b.length; r = new Float32Array(n); if (m === n) { if (k === '+') for (i = 0; i < n; i++) r[i] = a[i] + b[i]; else for (i = 0; i < n; i++) r[i] = a[i] * b[i]; } else for (i = 0; i < n; i += m) for (j = 0; j < m; j++) r[i + j] = k === '+' ? a[i + j] + b[j] : a[i + j] * b[j]; }
      else if (k === 'a') { var s = o[3], C = s[3], N = s[1] * s[2]; r = new Float32Array(C); for (i = 0; i < a.length; i += C) for (c = 0; c < C; c++) r[c] += a[i + c]; for (c = 0; c < C; c++) r[c] /= N; }
      else if (k === 'b') {
        var S = o[3], D = o[4], C1 = S[3], H0 = S[1], W0 = S[2], H1 = D[1], W1 = D[2], al = o[5], hp = o[6], sy = al ? (H0 - 1) / (H1 - 1) : H0 / H1, sx = al ? (W0 - 1) / (W1 - 1) : W0 / W1; r = new Float32Array(H1 * W1 * C1);
        for (y = 0; y < H1; y++) { var fy = hp ? (y + 0.5) * sy - 0.5 : y * sy, y0 = Math.max(0, Math.floor(fy)), y1 = Math.min(H0 - 1, y0 + 1), wy = Math.max(0, fy - y0); for (xx = 0; xx < W1; xx++) { var fx = hp ? (xx + 0.5) * sx - 0.5 : xx * sx, x0 = Math.max(0, Math.floor(fx)), x1 = Math.min(W0 - 1, x0 + 1), wx = Math.max(0, fx - x0), p = (y * W1 + xx) * C1, A = (y0 * W0 + x0) * C1, B = (y0 * W0 + x1) * C1, E = (y1 * W0 + x0) * C1, F = (y1 * W0 + x1) * C1, wa = (1 - wy) * (1 - wx), wb = (1 - wy) * wx, we = wy * (1 - wx), wf = wy * wx; for (c = 0; c < C1; c++) r[p + c] = a[A + c] * wa + a[B + c] * wb + a[E + c] * we + a[F + c] * wf; } }
      } else {
        var f = o[3], st = o[4], wo = o[5], bo = o[6], os = o[7], OH = os[1], OW = os[2], OC = os[3], kh = f[1], kw = f[2], IC = k === 'd' ? OC : f[3], IH = Math.round(k === 't' ? OH / st : OH * st), IW = a.length / IC / IH; r = new Float32Array(OH * OW * OC);
        if (k === 't') {   // each point spreads over a square of its own
          for (y = 0; y < IH; y++) for (xx = 0; xx < IW; xx++) { var ia = (y * IW + xx) * IC; for (var ky = 0; ky < kh; ky++) for (var kx = 0; kx < kw; kx++) for (c = 0; c < OC; c++) { var wi = wo + ((c * kh + ky) * kw + kx) * IC, sm = 0; for (j = 0; j < IC; j++) sm += a[ia + j] * w[wi + j]; r[((y * st + ky) * OW + xx * st + kx) * OC + c] += sm; } }
          for (i = 0; i < r.length; i++) r[i] += w[bo + i % OC];
        } else {
          var pt = Math.max(0, (OH - 1) * st + kh - IH) >> 1, pl = Math.max(0, (OW - 1) * st + kw - IW) >> 1;
          if (k === 'c' && kh === 1 && st === 1) {
            var N2 = OH * OW; for (i = 0; i < N2; i++) { var ip = i * IC, op = i * OC, wq = wo; for (c = 0; c < OC; c++) { var z = w[bo + c]; for (j = 0; j < IC; j++) z += a[ip + j] * w[wq + j]; wq += IC; r[op + c] = z; } }
          } else for (y = 0; y < OH; y++) for (xx = 0; xx < OW; xx++) {
            var o0 = (y * OW + xx) * OC; for (c = 0; c < OC; c++) r[o0 + c] = w[bo + c];
            for (var qy = 0; qy < kh; qy++) { var iy = y * st + qy - pt; if (iy < 0 || iy >= IH) continue; for (var qx = 0; qx < kw; qx++) { var ix = xx * st + qx - pl; if (ix < 0 || ix >= IW) continue; var i0 = (iy * IW + ix) * IC;
              if (k === 'd') { var w0 = wo + (qy * kw + qx) * OC; for (c = 0; c < OC; c++) r[o0 + c] += a[i0 + c] * w[w0 + c]; }
              else for (c = 0; c < OC; c++) { var w1 = wo + ((c * kh + qy) * kw + qx) * IC, z1 = 0; for (j = 0; j < IC; j++) z1 += a[i0 + j] * w[w1 + j]; r[o0 + c] += z1; } } }
          }
        }
      }
      t[o[2]] = r; if (last[o[1]] === idx && o[1] !== g.in) t[o[1]] = null;
    });
    return t[g.out];
  }
  function look(g, src, x, y, w, h) {
    var c = document.createElement('canvas'); c.width = c.height = 256; var q = c.getContext('2d', { willReadFrequently: true }); q.imageSmoothingQuality = 'high'; q.drawImage(src, x, y, w, h, 0, 0, 256, 256); var d = q.getImageData(0, 0, 256, 256).data, f = new Float32Array(196608);
    for (var i = 0, j = 0; i < d.length; i += 4) { f[j++] = d[i] / 255; f[j++] = d[i + 1] / 255; f[j++] = d[i + 2] / 255; } return run(g, f);
  }
  function box(a, w, h, r) {   // a mean over a square of side 2r+1, by running sums
    var o = new Float32Array(a.length), t = new Float32Array(a.length), x, y, s, n; for (y = 0; y < h; y++) { s = 0; n = 0; for (x = -r; x < w; x++) { if (x + r < w) { s += a[y * w + x + r]; n++; } if (x - r - 1 >= 0) { s -= a[y * w + x - r - 1]; n--; } if (x >= 0) t[y * w + x] = s / n; } }
    for (x = 0; x < w; x++) { s = 0; n = 0; for (y = -r; y < h; y++) { if (y + r < h) { s += t[(y + r) * w + x]; n++; } if (y - r - 1 >= 0) { s -= t[(y - r - 1) * w + x]; n--; } if (y >= 0) o[y * w + x] = s / n; } } return o;
  }
  // The rough shape is drawn to the picture's own edges (a guided filter): hair, fingers and the line of a sleeve.
  function guide(L, p, w, h, r, eps) {
    var n = w * h, i, mi = box(L, w, h, r), mp = box(p, w, h, r), a = new Float32Array(n), b = new Float32Array(n); for (i = 0; i < n; i++) { a[i] = L[i] * p[i]; b[i] = L[i] * L[i]; } var ip = box(a, w, h, r), ii = box(b, w, h, r);
    for (i = 0; i < n; i++) { var v = ii[i] - mi[i] * mi[i], k = (ip[i] - mi[i] * mp[i]) / (v + eps); a[i] = k; b[i] = mp[i] - k * mi[i]; } a = box(a, w, h, r); b = box(b, w, h, r); for (i = 0; i < n; i++) a[i] = a[i] * L[i] + b[i]; return a;
  }
  function up(m, sw, sh, x, y, w, h, W, H, into) {   // lays a small answer over its place in a larger sheet
    for (var j = Math.max(0, Math.floor(y)); j < Math.min(H, y + h); j++) for (var i = Math.max(0, Math.floor(x)); i < Math.min(W, x + w); i++) { var fx = Math.min(sw - 1.001, Math.max(0, (i + 0.5 - x) / w * sw - 0.5)), fy = Math.min(sh - 1.001, Math.max(0, (j + 0.5 - y) / h * sh - 0.5)), x0 = fx | 0, y0 = fy | 0, ax = fx - x0, ay = fy - y0, q = y0 * sw + x0; into[j * W + i] = (m[q] * (1 - ax) + m[q + 1] * ax) * (1 - ay) + (m[q + sw] * (1 - ax) + m[q + sw + 1] * ax) * ay; }
  }
  // src an image or a canvas. Gives back { w, h, a (0 to 255 for each point), box } at up to 900 points a side, or null where nobody is found.
  window.nlPeople = function (src, url) {
    return load(url).then(function (g) {
      var sw = src.naturalWidth || src.width, sh = src.naturalHeight || src.height, k = Math.min(1, 900 / Math.max(sw, sh)), W = Math.round(sw * k), H = Math.round(sh * k), i, m = look(g, src, 0, 0, sw, sh), x0 = 256, y0 = 256, x1 = 0, y1 = 0, n = 0;
      for (i = 0; i < 65536; i++) if (m[i] > 0.5) { n++; var px = i % 256, py = i >> 8; if (px < x0) x0 = px; if (px > x1) x1 = px; if (py < y0) y0 = py; if (py > y1) y1 = py; }
      if (n < 180) return null;
      var A = new Float32Array(W * H); up(m, 256, 256, 0, 0, W, H, W, H, A);
      // A closer look at just the part with people in it.
      var mg = 0.14, bx = Math.max(0, x0 / 256 - mg * (x1 - x0) / 256), by = Math.max(0, y0 / 256 - mg * (y1 - y0) / 256), bw = Math.min(1, x1 / 256 + mg * (x1 - x0) / 256) - bx, bh = Math.min(1, y1 / 256 + mg * (y1 - y0) / 256) - by;
      if (bw * bh < 0.82) { var m2 = look(g, src, bx * sw, by * sh, bw * sw, bh * sh), B = new Float32Array(A); up(m2, 256, 256, bx * W, by * H, bw * W, bh * H, W, H, B); for (i = 0; i < A.length; i++) A[i] = B[i] * 0.72 + A[i] * 0.28; }
      var c = document.createElement('canvas'); c.width = W; c.height = H; var q = c.getContext('2d', { willReadFrequently: true }); q.drawImage(src, 0, 0, W, H); var d = q.getImageData(0, 0, W, H).data, L = new Float32Array(W * H); for (i = 0; i < L.length; i++) L[i] = (d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11) / 255;
      var R = Math.max(3, Math.round(Math.max(W, H) / 110)), G = guide(L, A, W, H, R, 0.0009), out = new Uint8ClampedArray(W * H), bb = [W, H, 0, 0];
      for (i = 0; i < out.length; i++) { var s0 = A[i], v = s0 > 0.97 ? 1 : s0 < 0.03 ? 0 : G[i]; v = (v - 0.32) / 0.42; v = v < 0 ? 0 : v > 1 ? 1 : v; v = v * v * (3 - 2 * v); out[i] = v * 255; }
      // Specks are swept away: only the large shapes stay.
      var lab = new Int32Array(W * H), sizes = [0], st = new Int32Array(W * H), id = 0; for (i = 0; i < out.length; i++) if (out[i] > 100 && !lab[i]) { id++; var top = 0, cnt = 0; st[top++] = i; lab[i] = id; while (top) { var u = st[--top], ux = u % W; cnt++; if (ux > 0 && out[u - 1] > 100 && !lab[u - 1]) { lab[u - 1] = id; st[top++] = u - 1; } if (ux < W - 1 && out[u + 1] > 100 && !lab[u + 1]) { lab[u + 1] = id; st[top++] = u + 1; } if (u >= W && out[u - W] > 100 && !lab[u - W]) { lab[u - W] = id; st[top++] = u - W; } if (u < W * H - W && out[u + W] > 100 && !lab[u + W]) { lab[u + W] = id; st[top++] = u + W; } } sizes.push(cnt); }
      var big = Math.max.apply(null, sizes), keep = sizes.map(function (z) { return z > big * 0.06; }), near = new Float32Array(W * H); for (i = 0; i < near.length; i++) near[i] = lab[i] && keep[lab[i]] ? 1 : 0; near = box(near, W, H, 3);
      for (i = 0; i < out.length; i++) { if (near[i] <= 0) out[i] = 0; else if (out[i] > 12) { var ex = i % W, ey = (i / W) | 0; if (ex < bb[0]) bb[0] = ex; if (ex > bb[2]) bb[2] = ex; if (ey < bb[1]) bb[1] = ey; if (ey > bb[3]) bb[3] = ey; } }
      if (bb[2] - bb[0] < 8 || bb[3] - bb[1] < 8) return null;
      return { w: W, h: H, a: out, box: bb };
    });
  };
})();
// A photograph drawn again by the hand of the style in use: enamel and gold wire, an engraving, neon, or watercolour. All of it is done here, on this device.
(function () {
  function gauss(a, w, h, s) { var r = Math.max(1, Math.ceil(s * 2.6)), k = [], z = 0, i, x, y, j, t = new Float32Array(a.length), o = new Float32Array(a.length); for (i = -r; i <= r; i++) { var v = Math.exp(-i * i / (2 * s * s)); k.push(v); z += v; } k = k.map(function (q) { return q / z; });
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) { var m = 0, b = y * w; for (j = -r; j <= r; j++) { var xx = x + j; xx = xx < 0 ? 0 : xx >= w ? w - 1 : xx; m += a[b + xx] * k[j + r]; } t[b + x] = m; }
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) { var m2 = 0; for (j = -r; j <= r; j++) { var yy = y + j; yy = yy < 0 ? 0 : yy >= h ? h - 1 : yy; m2 += t[yy * w + x] * k[j + r]; } o[y * w + x] = m2; } return o; }
  // Brush: each point takes the calmest of the four squares it is a corner of, so flat places go flatter and edges stay sharp.
  function calm(R, G, B, w, h, r) {
    var W = w + 1, N = W * (h + 1), S = [new Float64Array(N), new Float64Array(N), new Float64Array(N), new Float64Array(N), new Float64Array(N)], x, y, i, j, c = [new Float32Array(w * h), new Float32Array(w * h), new Float32Array(w * h)];
    for (y = 0; y < h; y++) { var a0 = 0, a1 = 0, a2 = 0, a3 = 0, a4 = 0; for (x = 0; x < w; x++) { i = y * w + x; var L = R[i] * 0.3 + G[i] * 0.59 + B[i] * 0.11; a0 += R[i]; a1 += G[i]; a2 += B[i]; a3 += L; a4 += L * L; j = (y + 1) * W + x + 1; S[0][j] = S[0][j - W] + a0; S[1][j] = S[1][j - W] + a1; S[2][j] = S[2][j - W] + a2; S[3][j] = S[3][j - W] + a3; S[4][j] = S[4][j - W] + a4; } }
    var q = [[-r, -r, 0, 0], [0, -r, r, 0], [-r, 0, 0, r], [0, 0, r, r]];
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) { var sw = 0, o0 = 0, o1 = 0, o2 = 0; for (j = 0; j < 4; j++) { var xa = Math.max(0, x + q[j][0]), ya = Math.max(0, y + q[j][1]), xb = Math.min(w, x + q[j][2] + 1), yb = Math.min(h, y + q[j][3] + 1), n = (xb - xa) * (yb - ya), A = ya * W + xa, B0 = ya * W + xb, C = yb * W + xa, D = yb * W + xb, m = (S[3][D] - S[3][B0] - S[3][C] + S[3][A]) / n, v = Math.max(0, (S[4][D] - S[4][B0] - S[4][C] + S[4][A]) / n - m * m), g = 1 / (1e-5 + v * v * v * 4e3 + v * 0.02); sw += g; g /= n; o0 += (S[0][D] - S[0][B0] - S[0][C] + S[0][A]) * g; o1 += (S[1][D] - S[1][B0] - S[1][C] + S[1][A]) * g; o2 += (S[2][D] - S[2][B0] - S[2][C] + S[2][A]) * g; } i = y * w + x; c[0][i] = o0 / sw; c[1][i] = o1 / sw; c[2][i] = o2 / sw; }
    return c;
  }
  function noise(x, y) { var n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); }
  function soft(x, y) { var i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return (noise(i, j) * (1 - u) + noise(i + 1, j) * u) * (1 - v) + (noise(i, j + 1) * (1 - u) + noise(i + 1, j + 1) * u) * v; }
  // src a canvas or image; st c, m, k or r; al its cut-out (0 to 255 for each point at size aw by ah) or null. Gives back a canvas.
  window.nlToon = function (src, st, side) {
    var sw = src.naturalWidth || src.width, sh = src.naturalHeight || src.height, k = Math.min(1, (side || 680) / Math.max(sw, sh)), w = Math.max(8, Math.round(sw * k)), h = Math.max(8, Math.round(sh * k)), c = document.createElement('canvas'); c.width = w; c.height = h; var g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, w, h);
    var im = g.getImageData(0, 0, w, h), d = im.data, n = w * h, R = new Float32Array(n), G = new Float32Array(n), B = new Float32Array(n), i, u = Math.max(w, h) / 680;
    // Light stretched to the full range first, so a dull photo draws as well as a bright one.
    var hist = new Uint32Array(256), cnt = 0; for (i = 0; i < n; i++) if (d[i * 4 + 3] > 20) { hist[(d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11) | 0]++; cnt++; } var lo = 0, hi = 255, acc = 0; while (lo < 90 && (acc += hist[lo]) < cnt * 0.008) lo++; acc = 0; while (hi > 150 && (acc += hist[hi]) < cnt * 0.008) hi--; var sc = 1 / (hi - lo);
    for (i = 0; i < n; i++) { R[i] = Math.min(1, Math.max(0, (d[i * 4] - lo) * sc)); G[i] = Math.min(1, Math.max(0, (d[i * 4 + 1] - lo) * sc)); B[i] = Math.min(1, Math.max(0, (d[i * 4 + 2] - lo) * sc)); }
    var L0 = new Float32Array(n); for (i = 0; i < n; i++) L0[i] = R[i] * 0.3 + G[i] * 0.59 + B[i] * 0.11;
    var c1 = calm(R, G, B, w, h, Math.max(2, Math.round(4 * u))), c2 = calm(c1[0], c1[1], c1[2], w, h, Math.max(2, Math.round(3 * u))), L = new Float32Array(n); for (i = 0; i < n; i++) L[i] = (c2[0][i] * 0.3 + c2[1][i] * 0.59 + c2[2][i] * 0.11) * 0.62 + L0[i] * 0.38;
    // Lines, fine and bold: where the light changes faster than its surroundings.
    var s1 = Math.max(0.7, 1.05 * u), a1 = gauss(L, w, h, s1), a2 = gauss(L, w, h, s1 * 1.6), b1 = gauss(L, w, h, s1 * 2.1), b2 = gauss(L, w, h, s1 * 3.4), F = new Float32Array(n), K = new Float32Array(n), O = new Float32Array(n), d1 = st === 'c' ? gauss(L, w, h, s1 * 3.6) : null, d2 = st === 'c' ? gauss(L, w, h, s1 * 5.6) : null;
    if (d1) { for (i = 0; i < n; i++) { var e3 = d1[i] - d2[i] + 0.017; O[i] = e3 < 0 ? Math.min(1, -Math.tanh(e3 * 60)) : 0; } O = gauss(O, w, h, 0.7); }
    for (i = 0; i < n; i++) { var e1 = (a1[i] - a2[i]) + 0.004, e2 = (b1[i] - b2[i]) + 0.009; F[i] = e1 < 0 ? Math.min(1, -Math.tanh(e1 * 62)) : 0; K[i] = e2 < 0 ? Math.min(1, -Math.tanh(e2 * 46)) : 0; }
    F = gauss(F, w, h, 0.55); K = gauss(K, w, h, 0.6);
    // Gold is laid only along the long lines; a small mark, such as an eye, stays in ink.
    if (d1) { var lb = new Int32Array(n), sk = new Int32Array(n), id = 0, far = [0]; for (i = 0; i < n; i++) O[i] = Math.min(1, Math.max(0, O[i] * K[i] - 0.1) * 1.9); for (i = 0; i < n; i++) if (O[i] > 0.12 && !lb[i]) { id++; var tp = 0, bx0 = w, bx1 = 0, by0 = h, by1 = 0; sk[tp++] = i; lb[i] = id; while (tp) { var q = sk[--tp], qx = q % w, qy = (q / w) | 0; if (qx < bx0) bx0 = qx; if (qx > bx1) bx1 = qx; if (qy < by0) by0 = qy; if (qy > by1) by1 = qy; for (var dy = -1; dy < 2; dy++) for (var dx = -1; dx < 2; dx++) { var nx = qx + dx, ny = qy + dy, nq = ny * w + nx; if (nx >= 0 && ny >= 0 && nx < w && ny < h && !lb[nq] && O[nq] > 0.12) { lb[nq] = id; sk[tp++] = nq; } } } far.push(Math.max(bx1 - bx0, by1 - by0)); } var mn0 = Math.max(w, h) * 0.17; for (i = 0; i < n; i++) if (O[i] > 0 && !(lb[i] && far[lb[i]] > mn0)) O[i] = 0; }
    var o = im.data, gl = null, gr = null;
    if (st === 'k') { gl = [new Float32Array(n), new Float32Array(n), new Float32Array(n)]; }
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      i = y * w + x; var r = c2[0][i], gg = c2[1][i], b = c2[2][i], l = r * 0.3 + gg * 0.59 + b * 0.11, bins = st === 'r' ? 6 : 7, ql = Math.round(l * bins) / bins, tl = ql + Math.tanh((l - ql) * bins * 2.4) / (bins * 2.15), f = l > 0.004 ? tl / l : 1, sat = st === 'c' ? 1.42 : st === 'm' ? 0.72 : st === 'k' ? 1.9 : 1.34, ln, t; r = tl + (r * f - tl) * sat; gg = tl + (gg * f - tl) * sat; b = tl + (b * f - tl) * sat;
      if (st === 'c') { ln = Math.min(1, F[i] * 0.95 + K[i] * 0.42); r *= 1 - ln * 0.8; gg *= 1 - ln * 0.86; b *= 1 - ln * 0.84; t = O[i]; var sh0 = 0.62 + 0.38 * Math.sin((x + y) / (46 * u)) , gd = [0.96, 0.8 * (0.86 + 0.14 * sh0), 0.42 * (0.7 + 0.5 * sh0)]; r = r * (1 - t) + gd[0] * t; gg = gg * (1 - t) + gd[1] * t; b = b * (1 - t) + gd[2] * t; r = r * r * (3 - 2 * r) * 0.35 + r * 0.65; }
      else if (st === 'm') {
        var pr = 0.93, pg = 0.88, pb = 0.76; r = r * 0.62 + tl * 0.38 * 1.02; gg = gg * 0.6 + tl * 0.38 * 0.94; b = b * 0.54 + tl * 0.38 * 0.78; r = r * 0.86 + pr * 0.14; gg = gg * 0.86 + pg * 0.13; b = b * 0.86 + pb * 0.11;
        var p = 5.2 * u, h1 = Math.abs(((x + y) / p) % 1 - 0.5) * 2, h2 = Math.abs(((x - y + 4000) / p) % 1 - 0.5) * 2, dk = Math.max(0, 0.58 - tl) * 1.7, dk2 = Math.max(0, 0.32 - tl) * 2.4, ht = (h1 < dk ? 0.3 : 0) + (h2 < dk2 ? 0.26 : 0); ln = Math.min(1, F[i] * 1.05 + K[i] * 0.4); t = Math.min(1, ln * 0.9 + ht); r = r * (1 - t) + 0.2 * t; gg = gg * (1 - t) + 0.13 * t; b = b * (1 - t) + 0.09 * t; var sp = noise(x, y); if (sp > 0.986) { r = r * 0.7 + pr * 0.3; gg = gg * 0.7 + pg * 0.3; b = b * 0.7 + pb * 0.3; }
      } else if (st === 'k') {
        var mx = Math.max(r, gg, b, 0.001), mn = Math.min(r, gg, b), cs = mx - mn, nr = cs > 0.09 ? (r - mn) / cs : 0.55, ng = cs > 0.09 ? (gg - mn) / cs : 0.8, nb = cs > 0.09 ? (b - mn) / cs : 1; nr = 0.18 + nr * 0.82; ng = 0.18 + ng * 0.82; nb = 0.24 + nb * 0.76; ln = Math.min(1, F[i] * 1.05 + K[i] * 1.1); gl[0][i] = nr * ln; gl[1][i] = ng * ln; gl[2][i] = nb * ln; r = 0.02 + r * 0.36 + tl * 0.08; gg = 0.02 + gg * 0.31 + tl * 0.07; b = 0.06 + b * 0.42 + tl * 0.12;
      } else {
        var wn = soft(x / (26 * u), y / (26 * u)) - 0.5, wf = soft(x / (3.2 * u), y / (3.2 * u)) - 0.5; var pv = Math.pow(Math.max(0, tl), 0.72) / Math.max(0.02, tl); r = 0.3 + r * pv * 0.71 + wn * 0.09 + wf * 0.05; gg = 0.26 + gg * pv * 0.7 + wn * 0.08 + wf * 0.05; b = 0.28 + b * pv * 0.69 + wn * 0.08 + wf * 0.05; ln = Math.min(1, F[i] * 0.95 + K[i] * 0.6) * (0.78 + 0.44 * soft(x / (4 * u), y / (4 * u) + 40)); r = r * (1 - ln * 0.72) + 0.42 * ln * 0.72; gg = gg * (1 - ln * 0.78) + 0.27 * ln * 0.78; b = b * (1 - ln * 0.76) + 0.26 * ln * 0.76;
      }
      o[i * 4] = Math.min(255, Math.max(0, r * 255)); o[i * 4 + 1] = Math.min(255, Math.max(0, gg * 255)); o[i * 4 + 2] = Math.min(255, Math.max(0, b * 255));
    }
    if (st === 'k') for (var ch = 0; ch < 3; ch++) { var g1 = gauss(gl[ch], w, h, 2.2 * u), g2 = gauss(gl[ch], w, h, 6.5 * u); for (i = 0; i < n; i++) o[i * 4 + ch] = Math.min(255, o[i * 4 + ch] + (gl[ch][i] * 0.95 + g1[i] * 0.85 + g2[i] * 0.7) * 255); }
    g.putImageData(im, 0, 0); return c;
  };
})();
