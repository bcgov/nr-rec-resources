const LINE_GEOMETRY_TYPES = new Set(['LineString', 'MultiLineString']);
const POLYGON_GEOMETRY_TYPES = new Set(['Polygon', 'MultiPolygon']);

type SpatialGeometrySummary = {
  hasLinearGeometry: boolean;
  hasPolygonGeometry: boolean;
};

const parseGeometryType = (geometryText: string): string | null => {
  try {
    const parsed = JSON.parse(geometryText) as { type?: string };
    return typeof parsed?.type === 'string' ? parsed.type : null;
  } catch {
    return null;
  }
};

export const summarizeSpatialFeatureGeometry = (
  geometries?: string[] | null,
): SpatialGeometrySummary => {
  if (!Array.isArray(geometries) || geometries.length === 0) {
    return {
      hasLinearGeometry: false,
      hasPolygonGeometry: false,
    };
  }

  let hasLinearGeometry = false;
  let hasPolygonGeometry = false;

  for (const geometryText of geometries) {
    if (typeof geometryText !== 'string') {
      continue;
    }

    const geometryType = parseGeometryType(geometryText);
    if (!geometryType) {
      continue;
    }

    if (LINE_GEOMETRY_TYPES.has(geometryType)) {
      hasLinearGeometry = true;
    }

    if (POLYGON_GEOMETRY_TYPES.has(geometryType)) {
      hasPolygonGeometry = true;
    }

    if (hasLinearGeometry && hasPolygonGeometry) {
      break;
    }
  }

  return {
    hasLinearGeometry,
    hasPolygonGeometry,
  };
};
