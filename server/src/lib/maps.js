const ROUTES_URL = "https://routes.googleapis.com/directions/v2:computeRoutes";

export async function getMapsTransit(origin, destination) {
  const res = await fetch(ROUTES_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": process.env.GOOGLE_MAPS_API_KEY,
      "X-Goog-FieldMask":
        "routes.duration,routes.polyline.encodedPolyline,routes.travelAdvisory.transitFare," +
        "routes.legs.steps.travelMode,routes.legs.steps.staticDuration," +
        "routes.legs.steps.navigationInstruction,routes.legs.steps.transitDetails",
    },
    body: JSON.stringify({
      origin: {
        address: `${origin}, Philippines`,
      },
      destination: {
        address: `${destination}, Philippines`,
      },
      travelMode: "TRANSIT",
      languageCode: "en",
      regionCode: "PH",
    }),
  });

  if (!res.ok) {
    console.error("Google Routes transit request failed", res.status);
    return null;
  }

  const data = await res.json();
  const route = data.routes?.[0];

  if (!route) return null;

  const steps = (route.legs?.[0]?.steps || []).map((s) => ({
    mode: s.travelMode,
    instruction: s.navigationInstruction?.instructions || null,
    duration: s.staticDuration || null,
    line:
      s.transitDetails?.transitLine?.name ||
      s.transitDetails?.transitLine?.nameShort ||
      null,
    vehicle: s.transitDetails?.transitLine?.vehicle?.type || null,
    board:
      s.transitDetails?.stopDetails?.departureStop?.name || null,
    alight:
      s.transitDetails?.stopDetails?.arrivalStop?.name || null,
  }));

  return {
    duration: route.duration,
    fare: route.travelAdvisory?.transitFare || null,
    polyline: route.polyline?.encodedPolyline || null,
    steps,
  };
}

export async function getRoutePath(origin, destination) {
  for (const travelMode of ["TRANSIT", "DRIVE"]) {
    try {
      const res = await fetch(ROUTES_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": process.env.GOOGLE_MAPS_API_KEY,
          "X-Goog-FieldMask": "routes.polyline.encodedPolyline",
        },
        body: JSON.stringify({
          origin: {
            address: `${origin}, Philippines`,
          },
          destination: {
            address: `${destination}, Philippines`,
          },
          travelMode,
          regionCode: "PH",
        }),
      });

      if (!res.ok) {
        console.error("Google Routes path request failed", travelMode, res.status);
        continue;
      }

      const data = await res.json();
      const polyline = data.routes?.[0]?.polyline?.encodedPolyline;
      if (polyline) {
        return {
          polyline,
          mode: travelMode.toLowerCase(),
        };
      }
    } catch {
      console.error("Google Routes path request failed", travelMode);
      continue;
    }
  }

  return { polyline: null, mode: null };
}
