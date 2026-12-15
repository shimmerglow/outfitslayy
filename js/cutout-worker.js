/* Runs the background-removal model off the main thread. The model files are served from this app, so photos never leave the phone. */
import { removeBackground } from '../vendor/bgr/bgr.js';

const publicPath = new URL('../vendor/bgr/data/', import.meta.url).href;

/* one config object for the life of the worker, so the library keeps the model loaded between photos */
let current = 0;
const config = {
  publicPath, model: 'small', proxyToWorker: false,
  output: { format: 'image/png' },
  progress: (key, cur, total) => self.postMessage({ id: current, type: 'progress', key, current: cur, total })
};

self.onmessage = async e => {
  const { id, blob } = e.data; current = id;
  try {
    const out = await removeBackground(blob, config);
    self.postMessage({ id, type: 'done', blob: out });
  } catch (err) {
    self.postMessage({ id, type: 'error', message: String(err && err.message || err) });
  }
};
