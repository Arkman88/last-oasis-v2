export const summarizeFrameTimes = (durationsMilliseconds: readonly number[]) => {
  const sorted = [...durationsMilliseconds].sort((a, b) => a - b)
  const count = sorted.length
  const total = sorted.reduce((sum, value) => sum + value, 0)
  const worstCount = Math.max(1, Math.ceil(count * 0.01))
  const worstTotal = sorted.slice(-worstCount).reduce((sum, value) => sum + value, 0)
  const percentile = (fraction: number) => sorted[Math.max(0, Math.ceil(count * fraction) - 1)] ?? null
  const max = sorted[count - 1] ?? null

  return {
    samples: count,
    fps: {
      min: max !== null && max > 0 ? 1000 / max : null,
      avg: total > 0 ? count * 1000 / total : null,
      onePercentLow: worstTotal > 0 ? worstCount * 1000 / worstTotal : null,
      definition: 'min = reciprocal of worst frame; avg = frames / sampled time; 1% low = reciprocal of mean slowest ceil(1%) frame times',
    },
    frameTimeMilliseconds: { p50: percentile(0.5), p95: percentile(0.95), p99: percentile(0.99), max },
    framesOverMilliseconds: {
      '16.7': sorted.filter(value => value > 16.7).length,
      '33.3': sorted.filter(value => value > 33.3).length,
      '50': sorted.filter(value => value > 50).length,
    },
  }
}
