/** Great-circle distance in km between two `[lat, lng]` points, flat-earth
 *  enough at the scale of a day's road. No imports, so the scripts use it too. */
export function distanceKm(a: readonly [number, number], b: readonly [number, number]): number {
  const meanLat = ((a[0] + b[0]) / 2) * (Math.PI / 180);
  const dLat = (a[0] - b[0]) * 111.32;
  const dLng = (a[1] - b[1]) * 111.32 * Math.cos(meanLat);
  return Math.hypot(dLat, dLng);
}
