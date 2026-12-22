/* Runs Flip's Monte Carlo off the main thread. */
importScripts('flip-core.js');
self.onmessage = function (e) {
  var d = e.data, r = null;
  try { r = FlipCore.mc(d.q, d.seed, d.K, 1e8); } catch (x) { r = null; }
  self.postMessage({ id: d.id, r: r });
};
