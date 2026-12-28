/**
 * AudioWorklet processor that collects microphone PCM into 4,096-frame
 * transferable chunks. Running this on the audio thread lets Voice Lab avoid
 * the MediaRecorder → container → decodeAudioData round-trip when available.
 */
class PcmRecorderProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.buffer = new Float32Array(4096);
    this.filled = 0;
    this.active = true;
    this.port.onmessage = (event) => {
      const type = event.data && event.data.type;
      if (type === "flush") {
        this.flush();
        this.port.postMessage({ type: "flushed" });
      } else if (type === "stop") {
        this.flush();
        this.active = false;
      } else if (type === "start") {
        this.active = true;
      }
    };
  }

  flush() {
    if (this.filled <= 0) return;
    const chunk = this.buffer.slice(0, this.filled);
    this.filled = 0;
    this.port.postMessage({ type: "chunk", samples: chunk }, [chunk.buffer]);
  }

  process(inputs) {
    const input = inputs[0];
    const channel = input && input[0];
    if (!this.active || !channel || channel.length === 0) return true;

    let offset = 0;
    while (offset < channel.length) {
      const remaining = 4096 - this.filled;
      const take = Math.min(remaining, channel.length - offset);
      this.buffer.set(channel.subarray(offset, offset + take), this.filled);
      this.filled += take;
      offset += take;
      if (this.filled === 4096) this.flush();
    }
    return true;
  }
}

registerProcessor("pcm-recorder", PcmRecorderProcessor);
