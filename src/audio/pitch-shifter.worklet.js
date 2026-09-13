class NaturalPitchShifter extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [{ name: 'ratio', defaultValue: 1, minValue: 0.5, maxValue: 2, automationRate: 'k-rate' }];
  }

  constructor() {
    super();
    this.size = 4096;
    this.grain = 1024;
    this.buffers = [];
    this.writeIndex = 0;
    this.readA = this.size - this.grain;
    this.readB = this.size - this.grain / 2;
    this.phase = 0;
  }

  process(inputs, outputs, parameters) {
    const input = inputs[0];
    const output = outputs[0];
    const ratio = parameters.ratio[0] ?? 1;
    if (!input?.length || !output?.length) return true;

    while (this.buffers.length < output.length) this.buffers.push(new Float32Array(this.size));
    for (let sample = 0; sample < output[0].length; sample += 1) {
      const windowA = 0.5 - 0.5 * Math.cos(2 * Math.PI * this.phase);
      const windowB = 1 - windowA;
      for (let channel = 0; channel < output.length; channel += 1) {
        const source = input[Math.min(channel, input.length - 1)];
        const buffer = this.buffers[channel];
        buffer[this.writeIndex] = source?.[sample] ?? 0;
        const indexA = Math.floor(this.readA) % this.size;
        const indexB = Math.floor(this.readB) % this.size;
        output[channel][sample] = buffer[indexA] * windowA + buffer[indexB] * windowB;
      }
      this.writeIndex = (this.writeIndex + 1) % this.size;
      this.readA = (this.readA + ratio) % this.size;
      this.readB = (this.readB + ratio) % this.size;
      this.phase += 1 / this.grain;
      if (this.phase >= 1) {
        this.phase -= 1;
        this.readA = (this.writeIndex + this.size - this.grain) % this.size;
        this.readB = (this.readA + this.grain / 2) % this.size;
      }
    }
    return true;
  }
}

registerProcessor('natural-pitch-shifter', NaturalPitchShifter);
