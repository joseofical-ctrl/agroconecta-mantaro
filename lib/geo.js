// Utilidades de geolocalización para Agroconecta Mantaro (solo cliente).

export const DESTINO_MERCADO = {
  nombre: "Mercado Mayorista de Huancayo",
  latitud: -12.0686,
  longitud: -75.2103,
};

// Coordenadas aproximadas (centro urbano) de distritos del Valle del Mantaro.
export const COORDENADAS_DISTRITOS = {
  concepcion: { latitud: -11.9183, longitud: -75.3144 },
  chupaca: { latitud: -12.0614, longitud: -75.2861 },
  jauja: { latitud: -11.7756, longitud: -75.4975 },
  sicaya: { latitud: -12.0158, longitud: -75.2706 },
  orcotuna: { latitud: -11.9597, longitud: -75.3217 },
  mito: { latitud: -11.9453, longitud: -75.3186 },
  sapallanga: { latitud: -12.1578, longitud: -75.1639 },
  pucara: { latitud: -12.1536, longitud: -75.1136 },
  pilcomayo: { latitud: -12.0189, longitud: -75.2417 },
  matahuasi: { latitud: -11.9972, longitud: -75.3583 },
  apata: { latitud: -11.8647, longitud: -75.3922 },
  "huamancaca chico": { latitud: -12.0117, longitud: -75.2736 },
  "el tambo": { latitud: -12.0475, longitud: -75.2125 },
  huancayo: { latitud: -12.0651, longitud: -75.2049 },
};

const sinTildes = (s) =>
  String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

/** Busca el primer distrito conocido mencionado en un texto. */
export function buscarDistrito(texto) {
  const plano = sinTildes(texto);
  for (const [clave, coords] of Object.entries(COORDENADAS_DISTRITOS)) {
    if (plano.includes(clave)) return { clave, ...coords };
  }
  return null;
}

const redondear = (n) => Math.round(n * 1e6) / 1e6;

/** Coordenadas simuladas dentro del distrito (con una pequeña dispersión). */
export function coordenadasSimuladasDistrito(distrito) {
  const base = buscarDistrito(distrito) || {
    clave: "huancayo",
    ...COORDENADAS_DISTRITOS.huancayo,
  };
  const jitter = () => (Math.random() - 0.5) * 0.01; // ≈ ±500 m
  return {
    latitud: redondear(base.latitud + jitter()),
    longitud: redondear(base.longitud + jitter()),
    precision: null,
    fuente: "SIMULADO",
  };
}

/** Punto simulado en ruta: entre el origen del corredor y el mercado de Huancayo. */
export function coordenadasSimuladasEnRuta(origenTexto) {
  const origen = buscarDistrito(origenTexto) || COORDENADAS_DISTRITOS.chupaca;
  const t = 0.3 + Math.random() * 0.5;
  return {
    latitud: redondear(origen.latitud + (DESTINO_MERCADO.latitud - origen.latitud) * t),
    longitud: redondear(
      origen.longitud + (DESTINO_MERCADO.longitud - origen.longitud) * t
    ),
    precision: null,
    fuente: "SIMULADO",
  };
}

const MOTIVOS_GPS = {
  1: "Permiso de ubicación denegado por el navegador o el sistema.",
  2: "Posición no disponible (el dispositivo no pudo determinar la ubicación).",
  3: "Tiempo de espera agotado al obtener la ubicación.",
};

/** Promesa sobre navigator.geolocation.getCurrentPosition con errores legibles. */
export function obtenerPosicionGPS() {
  return new Promise((resolve, reject) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      reject(new Error("Este navegador no soporta geolocalización."));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          latitud: redondear(pos.coords.latitude),
          longitud: redondear(pos.coords.longitude),
          precision: Math.round(pos.coords.accuracy || 0),
          fuente: "GPS",
        }),
      (err) =>
        reject(
          new Error(
            MOTIVOS_GPS[err.code] || err.message || "No se pudo obtener el GPS."
          )
        ),
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  });
}

export function formatearCoordenadas(lat, lng) {
  const a = Number(lat);
  const b = Number(lng);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return "";
  return `${a.toFixed(5)}, ${b.toFixed(5)}`;
}
