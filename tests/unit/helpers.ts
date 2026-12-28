/** Small Web Audio stand-ins so pure DSP helpers can be tested in Node. */
export class FakeAudioBuffer {
  readonly sampleRate: number;
  readonly numberOfChannels: number;
  readonly length: number;
  readonly duration: number;
  private readonly channels: Float32Array[];

  constructor(options: {
    length: number;
    numberOfChannels?: number;
    sampleRate: number;
    channels?: ArrayLike<number>[];
  }) {
    this.length = Math.max(0, Math.floor(options.length));
    this.numberOfChannels = Math.max(1, options.numberOfChannels ?? 1);
    this.sampleRate = options.sampleRate;
    this.duration = this.sampleRate > 0 ? this.length / this.sampleRate : 0;
    this.channels = [];
    for (let c = 0; c < this.numberOfChannels; c += 1) {
      const data = new Float32Array(this.length);
      const source = options.channels?.[c];
      if (source) {
        for (let i = 0; i < this.length && i < source.length; i += 1) data[i] = source[i];
      }
      this.channels.push(data);
    }
  }

  getChannelData(channel: number): Float32Array {
    return this.channels[channel];
  }

  copyFromChannel(destination: Float32Array, channelNumber: number, startInChannel = 0): void {
    const source = this.channels[channelNumber];
    const count = Math.min(destination.length, this.length - startInChannel);
    for (let i = 0; i < count; i += 1) destination[i] = source[startInChannel + i];
  }
}

export function monoBuffer(samples: ArrayLike<number>, sampleRate = 44100): AudioBuffer {
  return new FakeAudioBuffer({ length: samples.length, numberOfChannels: 1, sampleRate, channels: [samples] }) as unknown as AudioBuffer;
}

export function fakeBuffer(channels: ArrayLike<number>[], sampleRate = 44100): AudioBuffer {
  return new FakeAudioBuffer({
    length: channels[0]?.length ?? 0,
    numberOfChannels: channels.length,
    sampleRate,
    channels,
  }) as unknown as AudioBuffer;
}

export function ascii(view: DataView, offset: number, length: number): string {
  let out = "";
  for (let i = 0; i < length; i += 1) out += String.fromCharCode(view.getUint8(offset + i));
  return out;
}

export async function parseWav(blob: Blob): Promise<{
  bytes: Uint8Array;
  view: DataView;
  samples: number[];
}> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const view = new DataView(bytes.buffer);
  const dataSize = view.getUint32(40, true);
  const samples: number[] = [];
  for (let offset = 44; offset + 1 < 44 + dataSize && offset + 1 < bytes.length; offset += 2) {
    samples.push(view.getInt16(offset, true));
  }
  return { bytes, view, samples };
}

export function createMemoryStorage(initial: Record<string, string> = {}) {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    map,
    getItem(key: string) {
      return map.has(key) ? (map.get(key) as string) : null;
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
    removeItem(key: string) {
      map.delete(key);
    },
  };
}
