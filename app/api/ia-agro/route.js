import { NextResponse } from "next/server";

const GEMINI_MODEL = "gemini-2.5-flash";

const DISTRITOS_MANTARO = [
  "Concepción",
  "Chupaca",
  "Jauja",
  "Sicaya",
  "Orcotuna",
  "Mito",
  "Sapallanga",
  "Pucará",
  "Pilcomayo",
  "Matahuasi",
  "Apata",
  "Huamancaca Chico",
  "El Tambo",
  "Huancayo",
  "Chongos Bajo",
  "San Jerónimo de Tunán",
  "Quilcas",
  "Viques",
  "Huayucachi",
  "Ingenio",
];

const PRODUCTOS_CONOCIDOS = [
  "papa amarilla",
  "papa blanca",
  "papa huayro",
  "papa canchán",
  "papa",
  "maíz amiláceo",
  "maiz amilaceo",
  "maíz choclo",
  "choclo",
  "maíz",
  "maiz",
  "zanahoria",
  "alcachofa",
  "cebolla",
  "arveja",
  "habas",
  "haba",
  "oca",
  "olluco",
  "mashua",
  "quinua",
  "cebada",
  "trigo",
  "lechuga",
  "repollo",
  "ajo",
  "tomate",
  "palta",
];

const CALIDADES = [
  "primera",
  "segunda",
  "tercera",
  "extra",
  "seleccionada",
  "seleccionado",
  "tumbay",
  "canchán",
  "canchan",
  "huayro",
  "perricholi",
  "yungay",
  "única",
  "unica",
  "orgánica",
  "organica",
];

// ---------------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------------

const sinTildes = (s) =>
  String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

const capitalizar = (s) =>
  String(s || "")
    .trim()
    .split(/\s+/)
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
    .join(" ");

function parseNumeroEs(str) {
  if (str === undefined || str === null) return 0;
  const limpio = String(str).replace(/\s/g, "").replace(",", ".");
  const n = Number(limpio);
  return Number.isFinite(n) ? n : 0;
}

// ---------------------------------------------------------------------------
// Prompts (entrada compartida: { accion, datos })
// ---------------------------------------------------------------------------

/**
 * Resuelve los datos de entrada. Formato principal: { accion, datos }.
 * Retrocompatible con el formato plano usado por app/page.js:
 * { accion, texto } y { accion, pedidos, rutas }.
 */
function resolverDatos(body) {
  const datos = body?.datos;

  if (typeof datos === "string") {
    return {
      texto: datos,
      pedidos: [],
      rutas: [],
      audioBase64: "",
      mimeType: "audio/webm",
    };
  }

  const fuente = datos && typeof datos === "object" ? datos : {};
  const texto =
    typeof fuente.texto === "string"
      ? fuente.texto
      : typeof body?.texto === "string"
        ? body.texto
        : "";
  const pedidos = Array.isArray(fuente.pedidos)
    ? fuente.pedidos
    : Array.isArray(body?.pedidos)
      ? body.pedidos
      : [];
  const rutas = Array.isArray(fuente.rutas)
    ? fuente.rutas
    : Array.isArray(body?.rutas)
      ? body.rutas
      : [];
  const rawAudio =
    fuente.audioBase64 ||
    fuente.audio ||
    body?.audioBase64 ||
    body?.audio ||
    "";
  const audioBase64 = typeof rawAudio === "string"
    ? rawAudio.replace(/^data:[^;]+;base64,/, "").trim()
    : "";
  const mimeType = String(
    fuente.mimeType || body?.mimeType || "audio/webm"
  ).trim();

  return {
    texto: texto.trim(),
    pedidos,
    rutas,
    audioBase64,
    mimeType: mimeType || "audio/webm",
  };
}

function construirParts(accion, { texto, pedidos, rutas, audioBase64, mimeType }) {
  if (accion === "extraer_lote_audio") {
    const promptAudio = [
      "Eres un asistente agronómico experto en el Valle del Mantaro (Junín, Perú).",
      "Escucha el audio dictado por un productor agrícola en español peruano, transcríbelo fielmente y extrae los datos comerciales del lote.",
      "Responde ÚNICAMENTE con un objeto JSON válido con exactamente estas 7 claves:",
      "- transcripcion: string (transcripción literal y limpia de lo que dice el productor en el audio)",
      "- producto: string (ej. 'Papa Amarilla', 'Maíz Amiláceo', 'Zanahoria', 'Alcachofa')",
      "- variedad_calidad: string (ej. 'Tumbay - Primera', 'Calidad Extra', 'Seleccionada')",
      "- stock_inicial: number (cantidad entera de sacos o unidades; 0 si no se menciona)",
      "- precio_unitario: number (precio en soles por saco/unidad como número; 0 si no se menciona)",
      "- distrito_origen: string (distrito o zona del Valle del Mantaro, ej. 'Concepción', 'Chupaca', 'Jauja', 'Sicaya', 'Sapallanga')",
      "- descripcion_comercial: string (resumen claro y atractivo de 1-2 oraciones para compradores mayoristas en Huancayo).",
    ].join("\n");

    return [
      { text: promptAudio },
      {
        inlineData: {
          mimeType: mimeType || "audio/webm",
          data: audioBase64,
        },
      },
    ];
  }

  if (accion === "extraer_lote") {
    return [
      {
        text: [
          "Eres un asistente agronómico experto en el Valle del Mantaro (Junín, Perú).",
          "Extrae los datos comerciales de un lote agrícola a partir de un dictado por voz en español peruano.",
          "Responde ÚNICAMENTE con un objeto JSON válido con exactamente estas 6 claves:",
          "- producto: string (ej. 'Papa Amarilla', 'Maíz Amiláceo', 'Zanahoria', 'Alcachofa')",
          "- variedad_calidad: string (ej. 'Tumbay - Primera', 'Calidad Extra', 'Seleccionada')",
          "- stock_inicial: number (cantidad entera de sacos o unidades; 0 si no se menciona)",
          "- precio_unitario: number (precio en soles por saco/unidad como número; 0 si no se menciona)",
          "- distrito_origen: string (distrito o zona del Valle del Mantaro, ej. 'Concepción', 'Chupaca', 'Jauja', 'Sicaya', 'Sapallanga')",
          "- descripcion_comercial: string (resumen claro y atractivo de 1-2 oraciones para compradores mayoristas en Huancayo).",
          "",
          `Texto dictado por el productor:\n"${texto}"`,
        ].join("\n"),
      },
    ];
  }

  return [
    {
      text: [
        "Eres un especialista en logística agrícola rural para el Valle del Mantaro y los mercados mayoristas de Huancayo.",
        "Analiza los pedidos mayoristas y las rutas de transporte disponibles para consolidar carga, reducir viajes vacíos y ahorrar flete.",
        "Responde ÚNICAMENTE con un objeto JSON válido con exactamente esta estructura:",
        '{ "resumen_ahorro": string, "grupos": [{ "corredor": string, "total_sacos": number, "porcentaje_carga": number, "recomendacion": string }] }',
        "Donde total_sacos es un entero, porcentaje_carga es un número de 0 a 100 (puede superar 100 si hay sobrecarga que requiere desdoble), y recomendacion da una instrucción operativa concreta.",
        "",
        `Datos:\n${JSON.stringify({ pedidos, rutas })}`,
      ].join("\n"),
    },
  ];
}

// ---------------------------------------------------------------------------
// Normalización del resultado (mismo esquema de salida)
// ---------------------------------------------------------------------------

function normalizarResultado(accion, parsed) {
  if (accion === "extraer_lote" || accion === "extraer_lote_audio") {
    const base = {
      producto: String(parsed?.producto || "").trim(),
      variedad_calidad: String(parsed?.variedad_calidad || "").trim(),
      stock_inicial: Math.max(0, Math.round(Number(parsed?.stock_inicial) || 0)),
      precio_unitario: Math.max(
        0,
        Math.round((Number(parsed?.precio_unitario) || 0) * 100) / 100
      ),
      distrito_origen: String(parsed?.distrito_origen || "").trim(),
      descripcion_comercial: String(parsed?.descripcion_comercial || "").trim(),
    };
    if (accion === "extraer_lote_audio") {
      return {
        transcripcion: String(parsed?.transcripcion || "").trim(),
        ...base,
      };
    }
    return base;
  }

  const grupos = Array.isArray(parsed?.grupos)
    ? parsed.grupos.map((g) => ({
        corredor: String(g?.corredor || "Corredor Valle del Mantaro").trim(),
        total_sacos: Math.max(0, Math.round(Number(g?.total_sacos) || 0)),
        porcentaje_carga: Math.max(
          0,
          Math.round((Number(g?.porcentaje_carga) || 0) * 10) / 10
        ),
        recomendacion: String(g?.recomendacion || "").trim(),
      }))
    : [];

  return {
    resumen_ahorro: String(parsed?.resumen_ahorro || "").trim(),
    grupos,
  };
}

// ---------------------------------------------------------------------------
// Llamada a Gemini
// ---------------------------------------------------------------------------

async function llamarGemini(parts) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("Falta configurar GEMINI_API_KEY en el servidor.");
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: {
            responseMimeType: "application/json",
            temperature: 0.2,
          },
        }),
        cache: "no-store",
        signal: controller.signal,
      }
    );

    const data = await response.json().catch(() => null);

    if (!response.ok) {
      throw new Error(
        data?.error?.message || `Error de Gemini (${response.status}).`
      );
    }

    const texto = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!texto || typeof texto !== "string") {
      throw new Error("Gemini devolvió una respuesta vacía.");
    }

    // Por seguridad, elimina posibles fences ```json ... ```
    const limpio = texto
      .trim()
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/i, "");

    return JSON.parse(limpio);
  } finally {
    clearTimeout(timeout);
  }
}

// ---------------------------------------------------------------------------
// Fallback local: extraer_lote (expresiones regulares)
// ---------------------------------------------------------------------------

function fallbackExtraerLote(texto) {
  const original = String(texto || "");
  const plano = sinTildes(original);

  // Cantidad: "45 sacos", "120 quintales", "30 cajas"...
  let stock = 0;
  const reStock =
    /(\d+(?:[.,]\d+)?)\s*(?:sacos?|quintales?|qq|costales?|bultos?|cajas?|arrobas?|toneladas?|tn|kilos?|kg|unidades?)/i;
  const mStock = plano.match(reStock);
  if (mStock) {
    stock = Math.round(parseNumeroEs(mStock[1]));
    if (/tonelada|tn/.test(mStock[0])) stock = stock * 20; // 1 t ≈ 20 sacos de 50 kg
  } else {
    const mNum = plano.match(/\b(\d{1,5})\b/);
    if (mNum) stock = parseInt(mNum[1], 10);
  }

  // Precio: "a 85 soles", "S/ 85.50", "85 soles el saco"
  let precio = 0;
  const mPrecio =
    plano.match(/(?:s\/\.?\s*)(\d+(?:[.,]\d+)?)/i) ||
    plano.match(/(\d+(?:[.,]\d+)?)\s*(?:soles|sol\b|nuevos soles)/i) ||
    plano.match(/(?:a|en|por)\s+(\d+(?:[.,]\d+)?)\s*(?:el|cada|por)\s+(?:saco|quintal|kilo|kg|bulto|caja)/i);
  if (mPrecio) precio = parseNumeroEs(mPrecio[1]);

  // Distrito del Mantaro
  let distrito = "";
  for (const d of DISTRITOS_MANTARO) {
    if (plano.includes(sinTildes(d))) {
      distrito = d;
      break;
    }
  }

  // Producto
  let producto = "";
  for (const p of PRODUCTOS_CONOCIDOS) {
    if (plano.includes(sinTildes(p))) {
      producto = capitalizar(p);
      break;
    }
  }
  if (!producto) {
    const mProd = plano.match(
      /(?:sacos?|quintales?|cajas?|bultos?)\s+de\s+([a-zñ]+(?:\s+[a-zñ]+)?)/i
    );
    if (mProd) producto = capitalizar(mProd[1]);
  }

  // Variedad / calidad
  const calidades = [];
  for (const c of CALIDADES) {
    if (plano.includes(sinTildes(c)) && !calidades.includes(capitalizar(c))) {
      calidades.push(capitalizar(c));
    }
  }
  const variedad = calidades.slice(0, 2).join(" - ");

  const partes = [];
  if (producto) partes.push(`${producto}${variedad ? ` ${variedad}` : ""}`);
  if (distrito) partes.push(`cosechado en ${distrito}, Valle del Mantaro`);
  const descripcion = partes.length
    ? `${partes.join(" ")}${stock ? `. Disponibles ${stock} sacos` : ""}${
        precio ? ` a S/ ${precio.toFixed(2)} por saco` : ""
      }, listos para despacho al Mercado Mayorista de Huancayo.`
    : original.trim().slice(0, 240);

  return {
    producto,
    variedad_calidad: variedad,
    stock_inicial: Math.max(0, stock),
    precio_unitario: Math.max(0, Math.round(precio * 100) / 100),
    distrito_origen: distrito,
    descripcion_comercial: descripcion,
  };
}

// ---------------------------------------------------------------------------
// Fallback local: optimizar_fletes (agrupación matemática por corredor)
// ---------------------------------------------------------------------------

function fallbackOptimizarFletes(pedidos, rutas) {
  const mapa = new Map();

  const asegurar = (corredor) => {
    const clave = corredor || "Sin corredor asignado";
    if (!mapa.has(clave)) {
      mapa.set(clave, {
        corredor: clave,
        capacidad: 0,
        cargaRuta: 0,
        cargaPedidos: 0,
        costo: 0,
      });
    }
    return mapa.get(clave);
  };

  for (const r of rutas) {
    const g = asegurar(r?.corredor);
    g.capacidad = Number(r?.capacidad_sacos) || g.capacidad;
    g.cargaRuta = Number(r?.carga_actual_sacos) || 0;
    g.costo = Number(r?.costo_flete) || 0;
  }

  for (const p of pedidos) {
    const corredor = p?.corredor_asignado;
    if (!corredor || corredor === "Sin ruta") continue;
    const g = asegurar(corredor);
    g.cargaPedidos += Number(p?.cantidad_sacos ?? p?.cantidad) || 0;
  }

  const filas = [...mapa.values()].map((g) => {
    const total = Math.round(Math.max(g.cargaRuta, g.cargaPedidos));
    const pct = g.capacidad > 0 ? (total / g.capacidad) * 100 : 0;
    return { ...g, total, pct: Math.round(pct * 10) / 10 };
  });

  const totalSacos = filas.reduce((a, f) => a + f.total, 0);

  // Plan de fusiones: un corredor de baja ocupación se elimina si su carga cabe
  // en el espacio libre de otro corredor que siga operando.
  const bajas = filas
    .filter((f) => f.capacidad > 0 && f.pct < 50 && f.total > 0)
    .sort((a, b) => a.total - b.total);
  const libres = new Map(
    filas
      .filter((f) => f.capacidad > 0)
      .map((f) => [f.corredor, f.capacidad - f.total])
  );
  const fusiones = new Map(); // origen -> destino
  let ahorro = 0;
  for (const b of bajas) {
    if (fusiones.has(b.corredor) || [...fusiones.values()].includes(b.corredor)) {
      continue;
    }
    const destino = [...libres.entries()]
      .filter(
        ([nombre, libre]) =>
          nombre !== b.corredor && !fusiones.has(nombre) && libre >= b.total
      )
      .sort((a, c) => c[1] - a[1])[0];
    if (destino) {
      fusiones.set(b.corredor, destino[0]);
      libres.set(destino[0], destino[1] - b.total);
      ahorro += b.costo;
    }
  }
  const consolidables = fusiones.size;

  const grupos = filas.map((f) => {
    let recomendacion;
    if (f.capacidad === 0) {
      recomendacion =
        "Corredor sin capacidad registrada: asigna un vehículo antes de despachar la carga.";
    } else if (f.pct > 100) {
      const exceso = f.total - f.capacidad;
      recomendacion = `Sobrecarga de ${exceso} sacos: desdobla en un segundo viaje o deriva el excedente a un corredor con espacio libre.`;
    } else if (f.pct >= 85) {
      recomendacion =
        "Carga óptima: despacha el camión ahora, el aprovechamiento ya es alto y no conviene esperar más pedidos.";
    } else if (f.pct >= 50) {
      const libre = f.capacidad - f.total;
      recomendacion = `Ocupación media: espera hasta completar los ${libre} sacos libres antes de salir para diluir el flete.`;
    } else if (fusiones.has(f.corredor)) {
      recomendacion = `Ocupación baja (${f.pct}%): consolida esta carga con ${fusiones.get(
        f.corredor
      )} para evitar un viaje casi vacío y ahorrar S/ ${f.costo.toFixed(2)} de flete.`;
    } else if ([...fusiones.values()].includes(f.corredor)) {
      recomendacion = `Ocupación baja (${f.pct}%): recibe la carga de otros corredores y queda como camión principal de la consolidación.`;
    } else {
      recomendacion = `Ocupación baja (${f.pct}%): retén la carga hasta sumar más pedidos del corredor o comparte vehículo.`;
    }

    return {
      corredor: f.corredor,
      total_sacos: f.total,
      porcentaje_carga: f.pct,
      recomendacion,
    };
  });

  const resumen_ahorro =
    filas.length === 0
      ? "No hay rutas ni pedidos para consolidar."
      : consolidables > 0
        ? `Se pueden consolidar ${consolidables} viaje(s) de baja ocupación, con un ahorro estimado de S/ ${ahorro.toFixed(
            2
          )} en fletes sobre ${totalSacos} sacos movilizados (motor heurístico de respaldo).`
        : `Se agruparon ${totalSacos} sacos en ${filas.length} corredor(es); no hay viajes de baja ocupación que se puedan fusionar por ahora (motor heurístico de respaldo).`;

  return { resumen_ahorro, grupos };
}

// ---------------------------------------------------------------------------
// Handler
// ---------------------------------------------------------------------------

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "El cuerpo de la petición debe ser JSON válido." },
      { status: 400 }
    );
  }

  const accion = body?.accion;
  if (
    accion !== "extraer_lote" &&
    accion !== "extraer_lote_audio" &&
    accion !== "optimizar_fletes"
  ) {
    return NextResponse.json(
      {
        error:
          'Acción no soportada. Use "extraer_lote", "extraer_lote_audio" o "optimizar_fletes".',
      },
      { status: 400 }
    );
  }

  const entrada = resolverDatos(body);

  if (accion === "extraer_lote" && !entrada.texto) {
    return NextResponse.json(
      { error: "Debes enviar el texto dictado para extraer los datos del lote." },
      { status: 400 }
    );
  }
  if (accion === "extraer_lote_audio" && !entrada.audioBase64) {
    return NextResponse.json(
      { error: "Debes enviar el audio en base64 para transcribir y extraer el lote." },
      { status: 400 }
    );
  }
  if (
    accion === "optimizar_fletes" &&
    entrada.pedidos.length === 0 &&
    entrada.rutas.length === 0
  ) {
    return NextResponse.json(
      { error: "Se requieren rutas o pedidos para generar la optimización de fletes." },
      { status: 400 }
    );
  }

  try {
    const parsed = await llamarGemini(construirParts(accion, entrada));
    return NextResponse.json(normalizarResultado(accion, parsed));
  } catch (error) {
    console.warn(
      `[ia-agro] Gemini no disponible (${error?.message}). Usando fallback local para "${accion}".`
    );

    try {
      const resultado =
        accion === "extraer_lote"
          ? fallbackExtraerLote(entrada.texto)
          : accion === "extraer_lote_audio"
            ? {
                transcripcion: "",
                producto: "",
                variedad_calidad: "",
                stock_inicial: 0,
                precio_unitario: 0,
                distrito_origen: "",
                descripcion_comercial: "",
              }
            : fallbackOptimizarFletes(entrada.pedidos, entrada.rutas);
      return NextResponse.json(normalizarResultado(accion, resultado));
    } catch (fallbackError) {
      // Último recurso: nunca devolver un error 5xx durante la demo
      console.error("[ia-agro] Falló también el fallback local:", fallbackError);
      return NextResponse.json(
        accion === "extraer_lote"
          ? {
              producto: "",
              variedad_calidad: "",
              stock_inicial: 0,
              precio_unitario: 0,
              distrito_origen: "",
              descripcion_comercial: entrada.texto.slice(0, 240),
            }
          : accion === "extraer_lote_audio"
            ? {
                transcripcion: "",
                producto: "",
                variedad_calidad: "",
                stock_inicial: 0,
                precio_unitario: 0,
                distrito_origen: "",
                descripcion_comercial: "",
              }
            : { resumen_ahorro: "No se pudo calcular la optimización.", grupos: [] }
      );
    }
  }
}
