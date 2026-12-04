const PHILIPPINES_BOUNDS = {
  minLat: 4,
  maxLat: 21.5,
  minLng: 116,
  maxLng: 127,
};

function isWithinPhilippines(lat, lng) {
  return lat >= PHILIPPINES_BOUNDS.minLat &&
    lat <= PHILIPPINES_BOUNDS.maxLat &&
    lng >= PHILIPPINES_BOUNDS.minLng &&
    lng <= PHILIPPINES_BOUNDS.maxLng;
}

function locationError(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

function mapGeolocationError(error) {
  if (error.code === 1) {
    return locationError("permission_denied", "Location permission was denied");
  }
  if (error.code === 3) {
    return locationError("timeout", "The location request timed out");
  }
  return locationError("unavailable", "The location is unavailable");
}

export function getLocationErrorMessage(error) {
  const messages = {
    permission_denied: "Location is blocked. Allow it in your browser's site settings",
    unavailable: "Location is unavailable. Use HTTPS or localhost and check your device settings.",
    timeout: "Location request timed out. Try again.",
    outside_philippines: "Your location is outside the Philippines. Choose a place in the Philippines instead.",
  };
  return messages[error?.code] || "Could not get your location. Try again.";
}

export function getCurrentLocation() {
  return new Promise((resolve, reject) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      reject(locationError("unavailable", "Geolocation is unavailable"));
      return;
    }

    const hostname = typeof window === "undefined" ? "" : window.location.hostname;
    const localHost = hostname === "localhost" ||
      hostname === "127.0.0.1" ||
      hostname === "[::1]";
    if (typeof window !== "undefined" && !window.isSecureContext && !localHost) {
      reject(locationError("unavailable", "Location requires HTTPS or localhost"));
      return;
    }

    try {
      navigator.geolocation.getCurrentPosition(
        ({ coords }) => {
          const lat = Number(coords.latitude);
          const lng = Number(coords.longitude);
          if (!Number.isFinite(lat) || !Number.isFinite(lng) || !isWithinPhilippines(lat, lng)) {
            reject(locationError("outside_philippines", "Location is outside the Philippines"));
            return;
          }

          const roundedLat = Number(lat.toFixed(3));
          const roundedLng = Number(lng.toFixed(3));
          if (!isWithinPhilippines(roundedLat, roundedLng)) {
            reject(locationError("outside_philippines", "Location is outside the Philippines"));
            return;
          }
          resolve({
            lat: roundedLat,
            lng: roundedLng,
            accuracy: Number.isFinite(coords.accuracy)
              ? Math.min(Math.max(coords.accuracy, 0), 500)
              : 500,
          });
        },
        (error) => reject(mapGeolocationError(error)),
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
      );
    } catch (error) {
      reject(mapGeolocationError(error));
    }
  });
}
