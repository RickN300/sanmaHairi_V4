importScripts("ukeire.js");
self.addEventListener("message", (event) => {
  const { requestId, hand, wall, tileTypes, options } = event.data;
  const analysis = globalThis.Ukeire.analyze(hand, wall, tileTypes, options);
  self.postMessage({ requestId, analysis });
});
