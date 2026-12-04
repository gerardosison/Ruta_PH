import { decodePolyline, encodePolyline, lengthMeters } from "./polyline.js";
import { isWithinPhilippinesBounds } from "./placeValidation.js";

const invalidLine = (stepNumber) => ({ error: `Step ${stepNumber}: line is invalid` });

function validLinePoints(points) {
  return Array.isArray(points) &&
    points.length >= 2 &&
    points.length <= 25 &&
    points.every((point) =>
      Array.isArray(point) &&
      point.length === 2 &&
      isWithinPhilippinesBounds({ lat: point[0], lng: point[1] })
    );
}

function validEncodedLine(polyline) {
  if (typeof polyline !== "string" || !polyline) return null;

  try {
    const points = decodePolyline(polyline);
    if (
      points.length < 2 ||
      points.length > 5000 ||
      points.some(([lat, lng]) => !isWithinPhilippinesBounds({ lat, lng })) ||
      lengthMeters(points) > 400000
    ) {
      return null;
    }
    return points;
  } catch {
    return null;
  }
}

export function cleanStepLine(step, stepNumber) {
  const pointsProvided = step.line_points !== undefined && step.line_points !== null;
  const polylineProvided = step.line_polyline !== undefined && step.line_polyline !== null;
  const snappedProvided = step.line_snapped !== undefined && step.line_snapped !== null;
  if (!pointsProvided && !polylineProvided && !snappedProvided) {
    return { line_points: null, line_polyline: null, line_snapped: false };
  }

  if (
    (snappedProvided && typeof step.line_snapped !== "boolean") ||
    (pointsProvided && !validLinePoints(step.line_points)) ||
    (polylineProvided && typeof step.line_polyline !== "string")
  ) {
    return invalidLine(stepNumber);
  }

  if (step.line_snapped === true && !polylineProvided) {
    return invalidLine(stepNumber);
  }
  if (step.line_snapped === false && !polylineProvided && !pointsProvided) {
    return invalidLine(stepNumber);
  }

  const linePolyline = polylineProvided
    ? step.line_polyline
    : pointsProvided
      ? encodePolyline(step.line_points)
      : null;
  if (!linePolyline || !validEncodedLine(linePolyline)) {
    return invalidLine(stepNumber);
  }

  return {
    line_points: pointsProvided ? step.line_points : null,
    line_polyline: linePolyline,
    line_snapped: step.line_snapped === true,
  };
}

export function validateSnapPoints(points) {
  if (
    !Array.isArray(points) ||
    points.length < 2 ||
    points.length > 25 ||
    !points.every((point) =>
      point &&
      typeof point === "object" &&
      !Array.isArray(point) &&
      isWithinPhilippinesBounds({ lat: point.lat, lng: point.lng })
    )
  ) {
    return { error: "Provide between 2 and 25 valid points within the Philippines" };
  }

  return {
    points: points.map(({ lat, lng }) => ({ lat, lng })),
  };
}
