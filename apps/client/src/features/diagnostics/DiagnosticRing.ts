type Timestamped = { timestampMilliseconds: number }

export class DiagnosticRing<T extends Timestamped> {
  private readonly entries: (T | undefined)[]
  private cursor = 0
  private size = 0
  private lastEvictedMilliseconds = -Infinity

  constructor(private readonly capacity: number) {
    this.entries = new Array<T | undefined>(capacity)
  }

  push(entry: T) {
    const previous = this.entries[this.cursor]

    if (previous !== undefined && this.size === this.capacity) {
      this.lastEvictedMilliseconds = previous.timestampMilliseconds
    }
    this.entries[this.cursor] = entry
    this.cursor = (this.cursor + 1) % this.capacity
    this.size = Math.min(this.size + 1, this.capacity)
  }

  snapshot(cutoffMilliseconds: number) {
    const entries: T[] = []

    for (let offset = 0; offset < this.size; offset += 1) {
      const entry = this.entries[(this.cursor - this.size + offset + this.capacity) % this.capacity]

      if (entry !== undefined && entry.timestampMilliseconds >= cutoffMilliseconds) {
        entries.push(entry)
      }
    }
    return { entries, truncated: this.lastEvictedMilliseconds >= cutoffMilliseconds, capacity: this.capacity }
  }
}
