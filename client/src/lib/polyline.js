export function decodePolyline(str, precision = 5) {
  if (typeof str !== "string" || !str) return [];

  let index = 0;
  let lat = 0;
  let lng = 0;
  const out = [];
  const factor = 10 ** precision;

  while (index < str.length) {
    const deltas = [];
    for (let coordinate = 0; coordinate < 2; coordinate += 1) {
      let b;
      let shift = 0;
      let result = 0;
      do {
        if (index >= str.length) return out;
        b = str.charCodeAt(index++) - 63;
        result |= (b & 0x1f) << shift;
        shift += 5;
      } while (b >= 0x20);

      const delta = (result & 1) ? ~(result >> 1) : (result >> 1);
      deltas.push(delta);
    }

    lat += deltas[0];
    lng += deltas[1];
    out.push([lat / factor, lng / factor]);
  }

  return out;
}

// Sanity: decodePolyline("_p~iF~ps|U_ulLnnqC_mqNvxq`@") returns
// [[38.5, -120.2], [40.7, -120.95], [43.252, -126.453]].
