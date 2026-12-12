type ReferencePoint = { reference: number; indicated: number };

export function indicationError(reference: number, indication: number): number {
  return indication - reference;
}

export function indicationCorrection(reference: number, indication: number): number {
  return reference - indication;
}

export function hysteresis(ascendingMean: number, descendingMean: number): number {
  return Math.abs(ascendingMean - descendingMean);
}

export function sampleRepeatability(readings: readonly number[]): number | null {
  if (readings.length < 2 || readings.some((value) => !Number.isFinite(value))) return null;
  let count = 0;
  let mean = 0;
  let sumOfSquares = 0;
  for (const value of readings) {
    count += 1;
    const change = value - mean;
    mean += change / count;
    sumOfSquares += change * (value - mean);
  }
  return Math.sqrt(sumOfSquares / (count - 1));
}

export function endpointLinearity(points: readonly ReferencePoint[]): number | null {
  if (points.length < 3 || points.some((point) =>
    !Number.isFinite(point.reference) || !Number.isFinite(point.indicated))) return null;

  const ordered = [...points].sort((left, right) => left.reference - right.reference);
  if (ordered.some((point, index) => point.reference === ordered[index - 1]?.reference)) return null;

  const first = ordered[0];
  const last = ordered[ordered.length - 1];
  const referenceSpan = last.reference - first.reference;
  const indicationSpan = last.indicated - first.indicated;
  return Math.max(...ordered.map((point) => {
    const fraction = (point.reference - first.reference) / referenceSpan;
    const expected = first.indicated + fraction * indicationSpan;
    return Math.abs(point.indicated - expected);
  }));
}
