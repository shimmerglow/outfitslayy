/* Multi-frame stacking: a home-made version of what Night mode does.
   Grabs n frames from the live feed, lines each one up with the first (hand shake), and averages them.
   Averaging n frames cuts random noise by about √n, so 16 frames ≈ 4× cleaner, which lets dark scenes be brightened.
   Pixels that changed too much (something moved) fall back to the first frame, to avoid ghosts. */

const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const nextFrame = v => new Promise(r => (v.requestVideoFrameCallback ? v.requestVideoFrameCallback(() => r()) : requestAnimationFrame(() => r())));
function luma(d) { const o = new Float32Array(d.length >> 2); for (let i = 0, j = 0; j < o.length; i += 4, j++) o[j] = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114; return o; }

/* Best (dx, dy) so that cur(x+dx, y+dy) matches ref(x, y), by least absolute difference. */
function search(ref, rw, cur, cw, x0, y0, w, h, ox, oy, cx0, cy0, R, step) {
  let best = Infinity, bx = 0, by = 0;
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
    let s = 0;
    for (let y = 0; y < h; y += step) {
      const ri = (y0 + y) * rw + x0, ci = (cy0 + y + oy + dy) * cw + cx0 + ox + dx;
      for (let x = 0; x < w; x += step) { const d = ref[ri + x] - cur[ci + x]; s += d < 0 ? -d : d; }
      if (s >= best) break;
    }
    if (s < best) { best = s; bx = dx; by = dy; }
  }
  return [ox + bx, oy + by];
}

export async function stackFrames(video, n, progress = () => {}) {
  const W = video.videoWidth, H = video.videoHeight, N = W * H, K = 8;
  const big = mk(W, H), bx = big.getContext('2d', { willReadFrequently: true });
  const sw = Math.floor(W / K), sh = Math.floor(H / K);
  const small = mk(sw, sh), sx = small.getContext('2d', { willReadFrequently: true });

  await nextFrame(video);
  bx.drawImage(video, 0, 0);
  const refImg = bx.getImageData(0, 0, W, H), ref = refImg.data;
  sx.drawImage(big, 0, 0, sw, sh);
  const refS = luma(sx.getImageData(0, 0, sw, sh).data);
  // full-res luma of a central patch, for fine alignment
  const P = Math.min(256, Math.floor(Math.min(W, H) / 3)), px = (W - P) >> 1, py = (H - P) >> 1;
  const refP = luma(bx.getImageData(px, py, P, P).data);

  const acc = new Uint16Array(N * 3);
  for (let i = 0, j = 0; i < N; i++, j += 4) { acc[i * 3] = ref[j]; acc[i * 3 + 1] = ref[j + 1]; acc[i * 3 + 2] = ref[j + 2]; }
  let moved = 0; const offsets = [];

  for (let k = 1; k < n; k++) {
    progress(k + 1, n);
    await nextFrame(video);
    bx.drawImage(video, 0, 0);
    // coarse: whole frame at 1/8 size, up to ±12 px there (±96 px full size)
    sx.drawImage(big, 0, 0, sw, sh);
    const curS = luma(sx.getImageData(0, 0, sw, sh).data);
    const R1 = 12, m1 = R1 + 1;
    let [dx, dy] = search(refS, sw, curS, sw, m1, m1, sw - 2 * m1, sh - 2 * m1, 0, 0, m1, m1, R1, 2);
    dx *= K; dy *= K;
    // fine: central patch at full size, ±(K+2) px around the coarse answer
    const R2 = K + 2, gx = px + dx - R2, gy = py + dy - R2, G = P + 2 * R2;
    if (gx >= 0 && gy >= 0 && gx + G <= W && gy + G <= H) {
      const curP = luma(bx.getImageData(gx, gy, G, G).data);
      const [fx, fy] = search(refP, P, curP, G, 0, 0, P, P, 0, 0, R2, R2, R2, 1);
      dx += fx; dy += fy;
    }
    offsets.push([dx, dy]);
    const cur = bx.getImageData(0, 0, W, H).data;
    for (let y = 0; y < H; y++) {
      const sy = y + dy, rowOk = sy >= 0 && sy < H;
      for (let x = 0; x < W; x++) {
        const q = y * W + x, a = q * 3, r4 = q * 4, sxp = x + dx;
        let s = r4;
        if (rowOk && sxp >= 0 && sxp < W) {
          const c4 = (sy * W + sxp) * 4, d = cur[c4 + 1] - ref[r4 + 1];
          if (d < 40 && d > -40) s = -c4 - 1; else moved++;
        }
        if (s < 0) { s = -s - 1; acc[a] += cur[s]; acc[a + 1] += cur[s + 1]; acc[a + 2] += cur[s + 2]; }
        else { acc[a] += ref[s]; acc[a + 1] += ref[s + 1]; acc[a + 2] += ref[s + 2]; }
      }
    }
    if (k % 2 === 0) await new Promise(r => setTimeout(r)); // let the UI breathe
  }

  // average, then lift shadows if the scene is dark (the averaging made that safe to do)
  let sum = 0;
  for (let i = 1; i < acc.length; i += 3 * 16) sum += acc[i];
  const mean = sum / Math.ceil(acc.length / 48) / n;
  const g = mean < 90 ? Math.max(0.55, Math.log(0.4) / Math.log(Math.max(mean, 8) / 255)) : 1;
  const lut = new Uint8ClampedArray(255 * n + 1);
  for (let i = 0; i < lut.length; i++) lut[i] = Math.round(255 * Math.pow(i / n / 255, g));
  const out = refImg.data;
  for (let i = 0, j = 0; i < N; i++, j += 4) { out[j] = lut[acc[i * 3]]; out[j + 1] = lut[acc[i * 3 + 1]]; out[j + 2] = lut[acc[i * 3 + 2]]; out[j + 3] = 255; }
  bx.putImageData(refImg, 0, 0);
  small.width = small.height = 0;
  return { canvas: big, offsets, movedShare: moved / (N * (n - 1)), lifted: g < 1 };
}
