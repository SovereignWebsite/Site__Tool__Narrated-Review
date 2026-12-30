/* pcm-worklet.js: gives the sound of the microphone to the page, 128 samples at a time. A file of its own, because the policy of the page allows no code made from a string. */
class Pcm extends AudioWorkletProcessor { process(inputs) { const c = inputs[0]?.[0]; if (c?.length) this.port.postMessage(c.slice()); return true } }
registerProcessor('pcm', Pcm)
