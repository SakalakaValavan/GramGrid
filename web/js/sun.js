/* Position of the sun from date, time and place (Astronomical Almanac low-precision formulas, about 0.01 degree).
   Used to place the sun, light and shadows in the 3D model, to turn sunlight on flat ground into sunlight on the
   tilted panels, and to check that uploaded readings are dark at night. */
(function () {
  'use strict';
  const R = Math.PI / 180; let lat0 = 11.03, lon0 = 77.13, shift = 0;
  // ts = real unix time, lat and lon in degrees
  function at(ts, latDeg, lonDeg) {
    const LAT = latDeg * R, D = ts / 86400 - 10957.5;
    const L = (280.46 + 0.9856474 * D) % 360, M = ((357.528 + 0.9856003 * D) % 360) * R;
    const lam = (L + 1.915 * Math.sin(M) + 0.02 * Math.sin(2 * M)) * R, e = (23.439 - 4e-7 * D) * R;
    const ra = Math.atan2(Math.cos(e) * Math.sin(lam), Math.cos(lam)), dec = Math.asin(Math.sin(e) * Math.sin(lam));
    const gmst = (18.697374558 + 24.06570982441908 * D) % 24, H = (gmst * 15 + lonDeg) * R - ra;
    const east = -Math.cos(dec) * Math.sin(H);
    const north = Math.sin(dec) * Math.cos(LAT) - Math.cos(dec) * Math.sin(LAT) * Math.cos(H);
    const up = Math.sin(dec) * Math.sin(LAT) + Math.cos(dec) * Math.cos(LAT) * Math.cos(H);
    return { east, north, up, elevation: Math.asin(up) / R, H, dec };
  }
  // The app counts time as if every place kept India time. shift = how far the place's own clock is from that.
  window.SunPos = ts => at(ts - shift, lat0, lon0);
  SunPos.at = at; SunPos.key = '';
  SunPos.place = (lat, lon, s) => { lat0 = lat; lon0 = lon; shift = s; SunPos.key = lat + ',' + lon; };
})();
