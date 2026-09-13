export interface PitchReading {
  voiced: boolean;
  frequency: number;
  confidence: number;
  rms: number;
}

const UNVOICED: PitchReading = { voiced: false, frequency: 0, confidence: 0, rms: 0 };

export function detectPitch(samples: Float32Array, sampleRate: number): PitchReading {
  if (samples.length < 32 || sampleRate <= 0) return UNVOICED;

  let sum = 0;
  let squareSum = 0;
  for (const sample of samples) {
    sum += sample;
    squareSum += sample * sample;
  }
  const mean = sum / samples.length;
  const rms = Math.sqrt(squareSum / samples.length);
  if (rms < 0.01) return UNVOICED;

  const windowed = new Float32Array(samples.length);
  for (let index = 0; index < samples.length; index += 1) {
    const hann = 0.5 * (1 - Math.cos((2 * Math.PI * index) / (samples.length - 1)));
    windowed[index] = (samples[index] - mean) * hann;
  }

  const minLag = Math.max(2, Math.floor(sampleRate / 1000));
  const maxLag = Math.min(Math.floor(sampleRate / 80), samples.length - 2);
  const correlations = new Float32Array(maxLag + 1);
  let bestLag = minLag;
  let bestCorrelation = -1;

  for (let lag = minLag; lag <= maxLag; lag += 1) {
    let product = 0;
    let energyA = 0;
    let energyB = 0;
    for (let index = 0; index < windowed.length - lag; index += 1) {
      const a = windowed[index];
      const b = windowed[index + lag];
      product += a * b;
      energyA += a * a;
      energyB += b * b;
    }
    const correlation = product / Math.sqrt(Math.max(energyA * energyB, Number.EPSILON));
    correlations[lag] = correlation;
    if (
      correlation > bestCorrelation &&
      lag > minLag &&
      correlations[lag - 1] >= correlations[lag - 2]
    ) {
      bestCorrelation = correlation;
      bestLag = lag;
    }
  }

  for (let lag = minLag + 1; lag < maxLag; lag += 1) {
    if (correlations[lag] > correlations[lag - 1] && correlations[lag] >= correlations[lag + 1]) {
      if (correlations[lag] > bestCorrelation) {
        bestCorrelation = correlations[lag];
        bestLag = lag;
      }
    }
  }

  if (bestCorrelation < 0.72) return { voiced: false, frequency: 0, confidence: bestCorrelation, rms };

  const left = correlations[bestLag - 1];
  const center = correlations[bestLag];
  const right = correlations[bestLag + 1];
  const denominator = left - 2 * center + right;
  const correction = Math.abs(denominator) > 1e-8 ? 0.5 * (left - right) / denominator : 0;
  const refinedLag = bestLag + Math.max(-0.5, Math.min(0.5, correction));

  return {
    voiced: true,
    frequency: sampleRate / refinedLag,
    confidence: Math.min(1, bestCorrelation),
    rms,
  };
}
