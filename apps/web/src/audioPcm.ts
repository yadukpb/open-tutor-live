/** Streaming linear resampler that retains phase and the boundary sample. */
export class PcmResampler {
  private pending = new Float32Array(0);
  private position = 0;
  constructor(private inputRate: number, private outputRate = 16000) {
    if (inputRate <= 0 || outputRate <= 0) throw new Error("Invalid audio rate");
  }
  push(input: Float32Array) {
    if (this.inputRate === this.outputRate) return input.slice();
    const buffer = new Float32Array(this.pending.length + input.length);
    buffer.set(this.pending); buffer.set(input, this.pending.length);
    const result: number[] = [];
    const step = this.inputRate / this.outputRate;
    while (this.position + 1 < buffer.length) {
      const index = Math.floor(this.position), fraction = this.position - index;
      result.push(buffer[index] * (1 - fraction) + buffer[index + 1] * fraction);
      this.position += step;
    }
    const used = Math.min(Math.floor(this.position), buffer.length);
    this.pending = buffer.slice(used);
    this.position -= used;
    return new Float32Array(result);
  }
}

export class AudioRing {
  private data: Float32Array;
  private count = 0;
  private cursor = 0;
  constructor(seconds = 8, rate = 16000) { this.data = new Float32Array(seconds * rate); }
  push(chunk: Float32Array) {
    for (const value of chunk) {
      this.data[this.cursor] = value;
      this.cursor = (this.cursor + 1) % this.data.length;
      this.count = Math.min(this.count + 1, this.data.length);
    }
  }
  snapshot() {
    const result = new Float32Array(this.count);
    const start = (this.cursor - this.count + this.data.length) % this.data.length;
    for (let i = 0; i < this.count; i++) result[i] = this.data[(start + i) % this.data.length];
    return result;
  }
  clear() { this.count = this.cursor = 0; }
}
