/* Level 2 settings. Collection points are fictional; each snaps to the roadside nearest its coordinates. */
window.HH = window.HH || {};
HH.mangoMission = {
  timeLimit: 480,                       // seconds
  startAt: 'station',                   // landmark id
  deliverAt: 'market',                  // landmark id
  scoring: { basket: 100, delivery: 500, perSecondLeft: 5, minor: 25, major: 50 },
  points: [
    { lat: 12.7224, lon: 77.8253, name: 'Station Road Mango Cart' },
    { lat: 12.7262, lon: 77.8335, name: 'Temple Road Mango Stall' },
    { lat: 12.7308, lon: 77.8312, name: 'Junction Mango Cart' },
    { lat: 12.7292, lon: 77.8232, name: 'Lake Road Mango Stall' },
    { lat: 12.7356, lon: 77.8232, name: 'North Side Mango Cart' }
  ]
};
