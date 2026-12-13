const locations = [
  { road: "N1", city: "Sandton", lat: -26.1076, lng: 28.0567 },
  { road: "M1", city: "Rosebank", lat: -26.1458, lng: 28.0436 },
  { road: "N3", city: "Bedfordview", lat: -26.1782, lng: 28.1364 },
  { road: "R21", city: "Kempton Park", lat: -26.1012, lng: 28.2304 },
  { road: "N12", city: "Germiston", lat: -26.2251, lng: 28.1668 },
  { road: "N2", city: "Cape Town", lat: -33.9249, lng: 18.4241 },
  { road: "M5", city: "Claremont", lat: -33.9817, lng: 18.4652 },
  { road: "N1", city: "Bellville", lat: -33.8874, lng: 18.6290 },
  { road: "R300", city: "Mitchells Plain", lat: -34.0501, lng: 18.6187 },
  { road: "N7", city: "Milnerton", lat: -33.8681, lng: 18.5004 },
  { road: "N4", city: "Pretoria", lat: -25.7479, lng: 28.2293 },
  { road: "R24", city: "Roodepoort", lat: -26.1625, lng: 27.8725 }
] as const;
const subtypes = ["ACCIDENT_MINOR", "ACCIDENT_MEDIUM", "ACCIDENT_MAJOR", "ACCIDENT"] as const;

/** Raw Waze-shaped fixture rows. Counts cycle through every nThumbsUp value from 1 to 12. */
export function mockWazeItems(now = new Date()): unknown[] {
  const cycle = Math.floor(now.getTime() / 120_000);
  return locations.map((location, index) => ({
    uuid: `mock-sa-${index + 1}`,
    type: "ACCIDENT",
    subtype: subtypes[(index + cycle) % subtypes.length],
    location: { x: location.lng, y: location.lat },
    nThumbsUp: 1 + ((index * 5 + cycle) % 12),
    pubMillis: now.getTime() - (2 + ((index * 7) % 24)) * 60_000,
    street: location.road,
    city: location.city,
    description: `Simulated accident report on ${location.road} near ${location.city}. This is test data.`
  }));
}
