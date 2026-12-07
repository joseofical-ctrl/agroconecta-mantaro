"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Loader2,
  MapPin,
  MessageCircle,
  Mic,
  MicOff,
  Crosshair,
  Navigation,
  Package,
  QrCode,
  RefreshCw,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Sprout,
  Store,
  Truck,
  UserCheck,
} from "lucide-react";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import {
  coordenadasSimuladasDistrito,
  coordenadasSimuladasEnRuta,
  formatearCoordenadas,
  obtenerPosicionGPS,
} from "@/lib/geo";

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
];

const EJEMPLO_DICTADO =
  "Tengo 45 sacos de papa amarilla tumbay de primera calidad cosechados hoy en Concepción, a 85 soles el saco, lista para despacho al Mercado Mayorista de Huancayo.";

function generarCodigoTrazabilidad() {
  const num = Math.floor(100 + Math.random() * 900);
  return `LOTE-MNT-${num}`;
}

function formatSoles(valor) {
  const n = Number(valor) || 0;
  return `S/ ${n.toFixed(2)}`;
}

function formatWhatsAppPhone(telefono) {
  const digits = String(telefono || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.length === 9 && digits.startsWith("9")) return `51${digits}`;
  return digits;
}

const normalizarProducto = (s) =>
  String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

/**
 * Estadísticas de precio por producto: mínimo, máximo y promedio ponderado por
 * stock (precio de equilibrio). Pondera con stock_actual; si todo el stock está
 * agotado usa stock_inicial para no perder la referencia.
 */
function calcularPreciosMercado(lotes) {
  const grupos = new Map();
  for (const l of lotes) {
    const clave = normalizarProducto(l.producto);
    const precio = Number(l.precio_unitario);
    if (!clave || !Number.isFinite(precio)) continue;
    if (!grupos.has(clave)) {
      grupos.set(clave, { clave, nombre: l.producto, items: [] });
    }
    grupos.get(clave).items.push({
      precio,
      stockActual: Number(l.stock_actual) || 0,
      stockInicial: Number(l.stock_inicial) || 0,
    });
  }

  const resultado = new Map();
  for (const g of grupos.values()) {
    let pesoTotal = g.items.reduce((a, i) => a + i.stockActual, 0);
    const usarInicial = pesoTotal <= 0;
    if (usarInicial) pesoTotal = g.items.reduce((a, i) => a + i.stockInicial, 0);
    const sumaPonderada = g.items.reduce(
      (a, i) => a + i.precio * (usarInicial ? i.stockInicial : i.stockActual),
      0
    );
    const precios = g.items.map((i) => i.precio);
    const promedioSimple = precios.reduce((a, p) => a + p, 0) / precios.length;
    resultado.set(g.clave, {
      nombre: g.nombre,
      minimo: Math.min(...precios),
      maximo: Math.max(...precios),
      equilibrio: pesoTotal > 0 ? sumaPonderada / pesoTotal : promedioSimple,
      lotes: g.items.length,
      stock: usarInicial ? 0 : pesoTotal,
    });
  }
  return resultado;
}

/** Etiqueta comparativa frente al precio de equilibrio (banda ±5%). */
function compararConEquilibrio(precio, equilibrio) {
  if (!(equilibrio > 0)) return null;
  const ratio = Number(precio) / equilibrio;
  if (ratio < 0.95) {
    return {
      texto: "Oferta competitiva",
      clase: "bg-sky-50 text-sky-800 ring-sky-200",
    };
  }
  if (ratio > 1.05) {
    return {
      texto: "Precio premium",
      clase: "bg-purple-50 text-purple-800 ring-purple-200",
    };
  }
  return {
    texto: "En precio de equilibrio",
    clase: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  };
}

export default function AgroconectaDashboard() {
  const [activeTab, setActiveTab] = useState("productor");
  const [originUrl, setOriginUrl] = useState("");

  // Datos de Supabase
  const [lotes, setLotes] = useState([]);
  const [compradores, setCompradores] = useState([]);
  const [rutas, setRutas] = useState([]);
  const [pedidos, setPedidos] = useState([]);
  const [loadingData, setLoadingData] = useState(true);

  // Alertas globales
  const [banner, setBanner] = useState(null);

  // Estado Tab 1: Productor
  const [documento, setDocumento] = useState("");
  const [nombreProductor, setNombreProductor] = useState("");
  const [telefonoProductor, setTelefonoProductor] = useState("");
  const [identidadVerificada, setIdentidadVerificada] = useState(false);
  const [validandoId, setValidandoId] = useState(false);

  const [dictadoTexto, setDictadoTexto] = useState("");
  const [grabandoVoz, setGrabandoVoz] = useState(false);
  const [modoAudioRespaldo, setModoAudioRespaldo] = useState(false);
  const [procesandoAudio, setProcesandoAudio] = useState(false);
  const [errorVoz, setErrorVoz] = useState("");
  const [speechDisponible, setSpeechDisponible] = useState(false);
  const [extrayendoIA, setExtrayendoIA] = useState(false);
  const recognitionRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const audioChunksRef = useRef([]);

  const [producto, setProducto] = useState("");
  const [variedadCalidad, setVariedadCalidad] = useState("");
  const [stockInicial, setStockInicial] = useState("");
  const [precioUnitario, setPrecioUnitario] = useState("");
  const [distritoOrigen, setDistritoOrigen] = useState("");
  const [descripcionComercial, setDescripcionComercial] = useState("");
  const [guardandoLote, setGuardandoLote] = useState(false);
  const [loteRecienCreado, setLoteRecienCreado] = useState(null);

  // GPS del lote (Tab 1)
  const [gpsLote, setGpsLote] = useState(null);
  const [gpsLoteError, setGpsLoteError] = useState("");
  const [verificandoGps, setVerificandoGps] = useState(false);

  // GPS en ruta (Tab 3)
  const [reportandoRutaId, setReportandoRutaId] = useState(null);
  const [reportesGps, setReportesGps] = useState({});

  // Estado Tab 2: Mercado
  const [compradorId, setCompradorId] = useState("");
  const [rutaId, setRutaId] = useState("");
  const [cantidadesCompra, setCantidadesCompra] = useState({});
  const [comprandoLoteId, setComprandoLoteId] = useState(null);
  const [qrAbiertoId, setQrAbiertoId] = useState(null);

  // Estado Tab 3: Fletes IA
  const [optimizandoFletes, setOptimizandoFletes] = useState(false);
  const [resultadoFletes, setResultadoFletes] = useState(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setOriginUrl(window.location.origin);
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      setSpeechDisponible(Boolean(SR));
    }
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
      if (
        mediaRecorderRef.current &&
        mediaRecorderRef.current.state !== "inactive"
      ) {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const cargarDatos = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setLoadingData(false);
      return;
    }

    setLoadingData(true);
    try {
      const [lotesRes, compradoresRes, rutasRes, pedidosRes] = await Promise.all([
        supabase
          .from("lotes_productos")
          .select("*, usuarios(id, nombre, documento, telefono)")
          .order("created_at", { ascending: false }),
        supabase
          .from("usuarios")
          .select("*")
          .eq("rol", "COMPRADOR")
          .order("nombre", { ascending: true }),
        supabase
          .from("rutas_transporte")
          .select("*")
          .order("corredor", { ascending: true }),
        supabase
          .from("pedidos")
          .select(
            "*, lotes_productos(producto, distrito_origen, codigo_trazabilidad), usuarios(nombre), rutas_transporte(corredor)"
          )
          .order("created_at", { ascending: false }),
      ]);

      const firstError =
        lotesRes.error ||
        compradoresRes.error ||
        rutasRes.error ||
        pedidosRes.error;

      if (firstError) {
        throw firstError;
      }

      const lotesData = lotesRes.data || [];
      const compradoresData = compradoresRes.data || [];
      const rutasData = rutasRes.data || [];
      const pedidosData = pedidosRes.data || [];

      setLotes(lotesData);
      setCompradores(compradoresData);
      setRutas(rutasData);
      setPedidos(pedidosData);

      setCompradorId((prev) =>
        prev && compradoresData.some((c) => c.id === prev)
          ? prev
          : compradoresData[0]?.id || ""
      );
      setRutaId((prev) =>
        prev && rutasData.some((r) => r.id === prev)
          ? prev
          : rutasData[0]?.id || ""
      );
    } catch (err) {
      setBanner({
        type: "error",
        text: `Error al cargar datos de Supabase: ${err.message}`,
      });
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    cargarDatos();
  }, [cargarDatos]);

  useEffect(() => {
    if (!isSupabaseConfigured) return;

    const channel = supabase
      .channel("agroconecta-mantaro-realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "lotes_productos" },
        () => cargarDatos()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "pedidos" },
        () => cargarDatos()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "rutas_transporte" },
        () => cargarDatos()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [cargarDatos]);

  const preciosMercado = useMemo(() => calcularPreciosMercado(lotes), [lotes]);
  const listaPreciosMercado = useMemo(
    () =>
      [...preciosMercado.values()].sort((a, b) =>
        a.nombre.localeCompare(b.nombre, "es")
      ),
    [preciosMercado]
  );
  const referenciaProductoForm = producto.trim()
    ? preciosMercado.get(normalizarProducto(producto)) || null
    : null;
  const rutaSeleccionada = rutas.find((r) => r.id === rutaId) || null;

  const kpis = useMemo(() => {
    const lotesDisponibles = lotes.filter((l) => Number(l.stock_actual) > 0).length;
    const totalSacos = lotes.reduce(
      (acc, l) => acc + (Number(l.stock_actual) || 0),
      0
    );
    return {
      lotesDisponibles,
      totalSacos,
      rutasActivas: rutas.length,
    };
  }, [lotes, rutas]);

  // --- Funciones Tab 1: Productor ---
  const aplicarCamposExtraidos = (data) => {
    if (data.transcripcion) setDictadoTexto(data.transcripcion);
    if (data.producto) setProducto(data.producto);
    if (data.variedad_calidad) setVariedadCalidad(data.variedad_calidad);
    if (data.stock_inicial > 0) setStockInicial(String(data.stock_inicial));
    if (data.precio_unitario > 0) setPrecioUnitario(String(data.precio_unitario));
    if (data.distrito_origen) setDistritoOrigen(data.distrito_origen);
    if (data.descripcion_comercial) {
      setDescripcionComercial(data.descripcion_comercial);
    }
  };

  const iniciarGrabacionRespaldo = async (motivoFallback) => {
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      const msg =
        "Ni Web Speech API ni MediaRecorder están disponibles en este navegador. Escribe o pega el texto manualmente.";
      setErrorVoz(msg);
      setBanner({ type: "error", text: msg });
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      audioChunksRef.current = [];

      const mimeType = MediaRecorder.isTypeSupported("audio/webm")
        ? "audio/webm"
        : "";
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
        setGrabandoVoz(false);
        setModoAudioRespaldo(false);

        const finalMime = recorder.mimeType || "audio/webm";
        const blob = new Blob(audioChunksRef.current, { type: finalMime });
        audioChunksRef.current = [];

        if (blob.size === 0) {
          setErrorVoz("No se capturó audio en la grabación de respaldo.");
          return;
        }

        setProcesandoAudio(true);
        setErrorVoz("");
        try {
          const dataUrl = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(reader.result);
            reader.onerror = () =>
              reject(new Error("No se pudo leer el audio grabado."));
            reader.readAsDataURL(blob);
          });

          const audioBase64 = String(dataUrl).split(",")[1] || "";
          const res = await fetch("/api/ia-agro", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              accion: "extraer_lote_audio",
              datos: {
                audioBase64,
                mimeType: "audio/webm",
              },
            }),
          });

          const data = await res.json();
          if (!res.ok) {
            throw new Error(
              data.error || "Error al transcribir el audio con Gemini."
            );
          }

          aplicarCamposExtraidos(data);
          setBanner({
            type: "success",
            text: data.transcripcion
              ? "Audio transcrito y lote autocompletado con Gemini IA."
              : "Audio procesado. Si no hubo cuota disponible, revisa o completa los campos manualmente.",
          });
        } catch (err) {
          setErrorVoz(err.message);
          setBanner({ type: "error", text: err.message });
        } finally {
          setProcesandoAudio(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setModoAudioRespaldo(true);
      setGrabandoVoz(true);
      setErrorVoz(
        motivoFallback
          ? `${motivoFallback} — Grabando audio de respaldo (audio/webm) para transcribir con Gemini al detener.`
          : "Grabando audio de respaldo (audio/webm) para transcribir con Gemini al detener."
      );
    } catch (err) {
      setGrabandoVoz(false);
      setModoAudioRespaldo(false);
      const msg = `No se pudo iniciar el micrófono de respaldo: ${err.message}`;
      setErrorVoz(msg);
      setBanner({ type: "error", text: msg });
    }
  };

  const toggleDictadoVoz = () => {
    if (grabandoVoz) {
      if (
        modoAudioRespaldo &&
        mediaRecorderRef.current &&
        mediaRecorderRef.current.state !== "inactive"
      ) {
        mediaRecorderRef.current.stop();
        return;
      }
      if (recognitionRef.current) {
        recognitionRef.current.stop();
      }
      setGrabandoVoz(false);
      return;
    }

    setErrorVoz("");

    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      iniciarGrabacionRespaldo(
        "Web Speech API no está disponible en este navegador"
      );
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = "es-PE";
    recognition.continuous = true;
    recognition.interimResults = true;

    const textoBase = dictadoTexto.trim();
    let cambiandoARespaldo = false;

    recognition.onresult = (event) => {
      let acumulado = "";
      for (let i = 0; i < event.results.length; i++) {
        acumulado += event.results[i][0].transcript + " ";
      }
      const combinado = textoBase
        ? `${textoBase} ${acumulado.trim()}`
        : acumulado.trim();
      setDictadoTexto(combinado);
    };

    recognition.onerror = (event) => {
      const code = event?.error || "desconocido";
      const detalle = event?.message ? `${code}: ${event.message}` : code;

      if (code === "network" || code === "service-not-allowed") {
        cambiandoARespaldo = true;
        try {
          recognition.abort();
        } catch {
          // ignore
        }
        iniciarGrabacionRespaldo(
          `Web Speech API falló (${detalle})`
        );
        return;
      }

      setGrabandoVoz(false);
      if (code !== "aborted") {
        const msg = `Error de dictado por voz (${detalle}).`;
        setErrorVoz(msg);
        setBanner({ type: "error", text: msg });
      }
    };

    recognition.onend = () => {
      if (!cambiandoARespaldo) {
        setGrabandoVoz(false);
      }
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
      setModoAudioRespaldo(false);
      setGrabandoVoz(true);
    } catch (err) {
      iniciarGrabacionRespaldo(
        `No se pudo iniciar Web Speech API (${err.message})`
      );
    }
  };

  const handleAutocompletarIA = async () => {
    if (!dictadoTexto.trim()) {
      setBanner({
        type: "error",
        text: "Primero dicta o escribe la descripción de tu cosecha.",
      });
      return;
    }

    setExtrayendoIA(true);
    setBanner(null);
    try {
      const res = await fetch("/api/ia-agro", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accion: "extraer_lote",
          texto: dictadoTexto,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Error al procesar el texto con IA.");
      }

      if (data.producto) setProducto(data.producto);
      if (data.variedad_calidad) setVariedadCalidad(data.variedad_calidad);
      if (data.stock_inicial > 0) setStockInicial(String(data.stock_inicial));
      if (data.precio_unitario > 0) setPrecioUnitario(String(data.precio_unitario));
      if (data.distrito_origen) setDistritoOrigen(data.distrito_origen);
      if (data.descripcion_comercial) {
        setDescripcionComercial(data.descripcion_comercial);
      }

      setBanner({
        type: "success",
        text: "Campos del lote autocompletados con Gemini IA. Revisa los valores antes de publicar.",
      });
    } catch (err) {
      setBanner({ type: "error", text: err.message });
    } finally {
      setExtrayendoIA(false);
    }
  };

  const handleValidarIdentidad = async () => {
    const cleanDoc = documento.trim();
    if (!/^\d{8}$/.test(cleanDoc) && !/^\d{11}$/.test(cleanDoc)) {
      setBanner({
        type: "error",
        text: "Ingresa un DNI válido (8 dígitos) o RUC (11 dígitos).",
      });
      return;
    }

    setValidandoId(true);
    setBanner(null);
    try {
      const res = await fetch(
        `/api/identidad?numero=${encodeURIComponent(cleanDoc)}`
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "No se pudo validar el documento.");
      }

      setNombreProductor(data.nombre);
      setIdentidadVerificada(true);
      setBanner({
        type: "success",
        text: `${data.tipo} validado correctamente: ${data.nombre}`,
      });
    } catch (err) {
      setIdentidadVerificada(false);
      setBanner({ type: "error", text: err.message });
    } finally {
      setValidandoId(false);
    }
  };

  const handleVerificarGpsLote = async () => {
    setVerificandoGps(true);
    setGpsLoteError("");
    try {
      const pos = await obtenerPosicionGPS();
      setGpsLote(pos);
    } catch (err) {
      setGpsLote(null);
      setGpsLoteError(
        `${err.message} Puedes usar coordenadas simuladas del distrito (útil en escritorio).`
      );
    } finally {
      setVerificandoGps(false);
    }
  };

  const handleUsarGpsSimuladoLote = () => {
    setGpsLote(coordenadasSimuladasDistrito(distritoOrigen));
    setGpsLoteError("");
  };

  const handleReportarGpsRuta = async (ruta, simulado = false) => {
    if (!isSupabaseConfigured) {
      setReportesGps((prev) => ({
        ...prev,
        [ruta.id]: { type: "error", text: "Supabase no está configurado." },
      }));
      return;
    }

    setReportandoRutaId(ruta.id);
    setReportesGps((prev) => ({ ...prev, [ruta.id]: null }));

    try {
      let pos;
      if (simulado) {
        pos = coordenadasSimuladasEnRuta(ruta.origen);
      } else {
        try {
          pos = await obtenerPosicionGPS();
        } catch (gpsErr) {
          setReportesGps((prev) => ({
            ...prev,
            [ruta.id]: {
              type: "error",
              text: `${gpsErr.message} Puedes reportar una ubicación simulada en el corredor.`,
              permitirSimulado: true,
            },
          }));
          return;
        }
      }

      // Lotes activos asignados a esta ruta (pedidos confirmados)
      const loteIds = [
        ...new Set(
          pedidos
            .filter(
              (p) =>
                p.ruta_id === ruta.id &&
                (!p.estado || p.estado === "CONFIRMADO")
            )
            .map((p) => p.lote_id)
        ),
      ];

      if (loteIds.length === 0) {
        setReportesGps((prev) => ({
          ...prev,
          [ruta.id]: {
            type: "error",
            text: "No hay lotes activos asignados a esta ruta. Registra una compra con esta ruta en la pestaña Mercado.",
          },
        }));
        return;
      }

      const coords = formatearCoordenadas(pos.latitud, pos.longitud);
      const filas = loteIds.map((loteId) => ({
        lote_id: loteId,
        etapa: "EN_TRANSITO_GPS",
        descripcion: `Ubicación reportada en ruta (${pos.fuente}) — ${ruta.corredor}${
          ruta.vehiculo ? ` · ${ruta.vehiculo}` : ""
        }.`,
        ubicacion: `${coords} — ${ruta.corredor}`,
        latitud: pos.latitud,
        longitud: pos.longitud,
      }));

      const { error } = await supabase
        .from("eventos_trazabilidad")
        .insert(filas);
      if (error) throw error;

      setReportesGps((prev) => ({
        ...prev,
        [ruta.id]: {
          type: "success",
          text: `Ubicación ${pos.fuente === "GPS" ? "GPS" : "simulada"} (${coords}) registrada en ${loteIds.length} lote(s) a las ${new Date().toLocaleTimeString(
            "es-PE"
          )}.`,
        },
      }));
    } catch (err) {
      setReportesGps((prev) => ({
        ...prev,
        [ruta.id]: {
          type: "error",
          text: `No se pudo registrar la ubicación: ${err.message}`,
        },
      }));
    } finally {
      setReportandoRutaId(null);
    }
  };

  const handlePublicarLote = async (e) => {
    e.preventDefault();
    if (!isSupabaseConfigured) {
      setBanner({
        type: "error",
        text: "Configura NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY en .env.local.",
      });
      return;
    }

    const cleanDoc = documento.trim();
    const cleanNombre = nombreProductor.trim();
    const stockNum = parseInt(stockInicial, 10);
    const precioNum = parseFloat(precioUnitario);

    if (!cleanDoc || !cleanNombre) {
      setBanner({
        type: "error",
        text: "Completa el documento y nombre del productor.",
      });
      return;
    }
    if (
      !producto.trim() ||
      !variedadCalidad.trim() ||
      !distritoOrigen.trim() ||
      !(stockNum > 0) ||
      !(precioNum >= 0)
    ) {
      setBanner({
        type: "error",
        text: "Completa todos los datos obligatorios del lote (producto, variedad, stock > 0, precio y distrito).",
      });
      return;
    }

    setGuardandoLote(true);
    setBanner(null);

    try {
      // 1. Upsert del productor en usuarios por documento
      const { data: usuarioData, error: usuarioErr } = await supabase
        .from("usuarios")
        .upsert(
          {
            documento: cleanDoc,
            nombre: cleanNombre,
            rol: "PRODUCTOR",
            telefono: telefonoProductor.trim() || null,
          },
          { onConflict: "documento" }
        )
        .select()
        .single();

      if (usuarioErr) throw usuarioErr;

      // 2. Insertar en lotes_productos con codigo_trazabilidad unico LOTE-MNT-XXX
      let loteCreado = null;
      let lastInsertError = null;
      for (let intento = 0; intento < 3; intento++) {
        const codigo = generarCodigoTrazabilidad();
        const { data, error } = await supabase
          .from("lotes_productos")
          .insert({
            productor_id: usuarioData.id,
            codigo_trazabilidad: codigo,
            producto: producto.trim(),
            variedad_calidad: variedadCalidad.trim(),
            stock_inicial: stockNum,
            stock_actual: stockNum,
            precio_unitario: precioNum,
            distrito_origen: distritoOrigen.trim(),
            descripcion_comercial: descripcionComercial.trim() || null,
            latitud: gpsLote ? gpsLote.latitud : null,
            longitud: gpsLote ? gpsLote.longitud : null,
          })
          .select()
          .single();

        if (!error) {
          loteCreado = data;
          break;
        }
        lastInsertError = error;
        if (error.code !== "23505") break;
      }

      if (!loteCreado) {
        throw lastInsertError || new Error("No se pudo registrar el lote.");
      }

      // 3. Registrar primer evento en eventos_trazabilidad
      const { error: eventoErr } = await supabase
        .from("eventos_trazabilidad")
        .insert({
          lote_id: loteCreado.id,
          etapa: "COSECHA_REGISTRADA",
          descripcion: `Lote de ${stockNum} sacos de ${producto.trim()} (${variedadCalidad.trim()}) publicado por ${cleanNombre} a ${formatSoles(precioNum)} c/u.`,
          ubicacion: `${distritoOrigen.trim()}, Valle del Mantaro`,
          latitud: gpsLote ? gpsLote.latitud : null,
          longitud: gpsLote ? gpsLote.longitud : null,
        });

      if (eventoErr) throw eventoErr;

      setLoteRecienCreado(loteCreado);
      setProducto("");
      setVariedadCalidad("");
      setStockInicial("");
      setPrecioUnitario("");
      setDistritoOrigen("");
      setDescripcionComercial("");
      setDictadoTexto("");
      setGpsLote(null);
      setGpsLoteError("");

      setBanner({
        type: "success",
        text: `Lote publicado con éxito (${loteCreado.codigo_trazabilidad}). Ya está disponible en el Mercado Mayorista.`,
      });

      await cargarDatos();
    } catch (err) {
      setBanner({
        type: "error",
        text: `Error al guardar el lote: ${err.message}`,
      });
    } finally {
      setGuardandoLote(false);
    }
  };

  // --- Funciones Tab 2: Mercado ---
  const handleComprarLote = async (lote) => {
    if (!compradorId) {
      setBanner({
        type: "error",
        text: "Selecciona un comprador mayorista antes de registrar un pedido.",
      });
      return;
    }

    const cantidad = parseInt(cantidadesCompra[lote.id] || "1", 10);
    if (!(cantidad > 0) || cantidad > Number(lote.stock_actual)) {
      setBanner({
        type: "error",
        text: `Cantidad inválida. Stock disponible: ${lote.stock_actual} sacos.`,
      });
      return;
    }

    const compradorObj = compradores.find((c) => c.id === compradorId);
    const rutaObj = rutas.find((r) => r.id === rutaId);
    const montoTotal = Number(lote.precio_unitario) * cantidad;

    setComprandoLoteId(lote.id);
    setBanner(null);

    try {
      // El descuento de stock y suma de carga ocurre via trigger en PostgreSQL
      const { error: pedidoErr } = await supabase.from("pedidos").insert({
        lote_id: lote.id,
        comprador_id: compradorId,
        ruta_id: rutaId || null,
        cantidad,
        monto_total: montoTotal,
        estado: "CONFIRMADO",
      });

      if (pedidoErr) throw pedidoErr;

      const { error: eventoErr } = await supabase
        .from("eventos_trazabilidad")
        .insert({
          lote_id: lote.id,
          etapa: "COMPRA_MAYORISTA",
          descripcion: `Pedido confirmado de ${cantidad} sacos (${formatSoles(
            montoTotal
          )}) por ${compradorObj?.nombre || "Comprador mayorista"}${
            rutaObj ? ` — Transporte asignado: ${rutaObj.corredor}` : ""
          }.`,
          ubicacion: rutaObj?.destino || "Mercado Mayorista de Huancayo",
        });

      if (eventoErr) throw eventoErr;

      setCantidadesCompra((prev) => ({ ...prev, [lote.id]: "1" }));
      setBanner({
        type: "success",
        text: `Compra registrada: ${cantidad} sacos de ${lote.producto} (${lote.codigo_trazabilidad}). Stock actualizado en PostgreSQL.`,
      });

      await cargarDatos();
    } catch (err) {
      setBanner({
        type: "error",
        text: `Error al registrar el pedido: ${err.message}`,
      });
    } finally {
      setComprandoLoteId(null);
    }
  };

  const getWhatsAppHref = (lote) => {
    const urlTrazabilidad = `${originUrl || ""}/trazabilidad/${lote.codigo_trazabilidad}`;
    const mensaje = [
      `Hola, te saluda Agroconecta Mantaro.`,
      `Lote disponible: *${lote.producto}* (${lote.variedad_calidad})`,
      `Código: ${lote.codigo_trazabilidad}`,
      `Origen: ${lote.distrito_origen}, Valle del Mantaro`,
      `Stock en vivo: ${lote.stock_actual} sacos`,
      `Precio: ${formatSoles(lote.precio_unitario)} / saco`,
      `Ver trazabilidad: ${urlTrazabilidad}`,
    ].join("\n");

    const phone = formatWhatsAppPhone(lote.usuarios?.telefono);
    const encoded = encodeURIComponent(mensaje);
    return phone
      ? `https://wa.me/${phone}?text=${encoded}`
      : `https://wa.me/?text=${encoded}`;
  };

  // --- Funciones Tab 3: Fletes IA ---
  const pedidosPorRuta = useMemo(() => {
    const mapa = {};
    for (const p of pedidos) {
      if (!p.ruta_id) continue;
      mapa[p.ruta_id] = (mapa[p.ruta_id] || 0) + (Number(p.cantidad) || 0);
    }
    return mapa;
  }, [pedidos]);

  const handleOptimizarFletes = async () => {
    if (rutas.length === 0 && pedidos.length === 0) {
      setBanner({
        type: "error",
        text: "No hay rutas ni pedidos registrados para optimizar.",
      });
      return;
    }

    setOptimizandoFletes(true);
    setBanner(null);

    try {
      const resumenRutas = rutas.map((r) => ({
        id: r.id,
        corredor: r.corredor,
        origen: r.origen,
        destino: r.destino,
        vehiculo: r.vehiculo,
        capacidad_sacos: r.capacidad_sacos,
        carga_actual_sacos:
          Number(r.carga_actual_sacos) > 0
            ? Number(r.carga_actual_sacos)
            : pedidosPorRuta[r.id] || 0,
        costo_flete: r.costo_flete,
      }));

      const resumenPedidos = pedidos.map((p) => ({
        id: p.id,
        cantidad_sacos: p.cantidad,
        monto_total: p.monto_total,
        producto: p.lotes_productos?.producto || "Producto agrícola",
        distrito_origen: p.lotes_productos?.distrito_origen || "Valle del Mantaro",
        comprador: p.usuarios?.nombre || "Comprador Huancayo",
        corredor_asignado: p.rutas_transporte?.corredor || "Sin ruta",
      }));

      const res = await fetch("/api/ia-agro", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accion: "optimizar_fletes",
          rutas: resumenRutas,
          pedidos: resumenPedidos,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Error al optimizar los fletes con IA.");
      }

      setResultadoFletes(data);
      setBanner({
        type: "success",
        text: "Plan de consolidación de fletes generado con Gemini IA.",
      });
    } catch (err) {
      setBanner({ type: "error", text: err.message });
    } finally {
      setOptimizandoFletes(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f6f8f5] text-slate-900">
      {/* Header */}
      <header className="border-b border-emerald-900/10 bg-gradient-to-r from-emerald-900 via-emerald-800 to-teal-800 text-white shadow-sm">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-5 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/25 backdrop-blur-sm">
              <Sprout className="h-7 w-7 text-amber-300" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
                  Agroconecta Mantaro
                </h1>
                <span className="rounded-full bg-amber-400/20 px-2.5 py-0.5 text-xs font-semibold text-amber-200 ring-1 ring-amber-300/30">
                  Huancayo · Junín
                </span>
              </div>
              <p className="text-sm text-emerald-100/90">
                Conectando productores del Valle del Mantaro con mercados mayoristas y transporte consolidado
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-4 rounded-xl bg-white/10 px-4 py-2 text-xs ring-1 ring-white/15">
              <div>
                <span className="block text-emerald-200">Lotes activos</span>
                <span className="text-base font-bold text-white">
                  {kpis.lotesDisponibles}
                </span>
              </div>
              <div className="h-7 w-px bg-white/20" />
              <div>
                <span className="block text-emerald-200">Stock total</span>
                <span className="text-base font-bold text-white">
                  {kpis.totalSacos} sacos
                </span>
              </div>
              <div className="h-7 w-px bg-white/20" />
              <div>
                <span className="block text-emerald-200">Rutas</span>
                <span className="text-base font-bold text-white">
                  {kpis.rutasActivas}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={cargarDatos}
              disabled={loadingData}
              className="inline-flex items-center gap-2 rounded-xl bg-white/15 px-3.5 py-2.5 text-sm font-medium text-white ring-1 ring-white/25 transition hover:bg-white/25 disabled:opacity-60"
            >
              <RefreshCw
                className={`h-4 w-4 ${loadingData ? "animate-spin" : ""}`}
              />
              Actualizar
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {/* Aviso si falta Supabase */}
        {!isSupabaseConfigured && (
          <div className="mb-5 flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-950">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div className="text-sm">
              <p className="font-semibold">
                Falta configurar las credenciales de Supabase
              </p>
              <p className="mt-0.5 text-amber-800">
                Agrega <code className="rounded bg-amber-100 px-1">NEXT_PUBLIC_SUPABASE_URL</code> y{" "}
                <code className="rounded bg-amber-100 px-1">NEXT_PUBLIC_SUPABASE_ANON_KEY</code> en tu{" "}
                <code className="rounded bg-amber-100 px-1">.env.local</code> y ejecuta{" "}
                <code className="rounded bg-amber-100 px-1">supabase/schema.sql</code> en Supabase SQL Editor.
              </p>
            </div>
          </div>
        )}

        {/* Alertas de estado */}
        {banner && (
          <div
            className={`mb-5 flex items-start justify-between gap-3 rounded-2xl border p-4 text-sm shadow-sm ${
              banner.type === "error"
                ? "border-red-200 bg-red-50 text-red-900"
                : "border-emerald-200 bg-emerald-50 text-emerald-900"
            }`}
          >
            <div className="flex items-start gap-2.5">
              {banner.type === "error" ? (
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
              ) : (
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
              )}
              <p className="font-medium">{banner.text}</p>
            </div>
            <button
              type="button"
              onClick={() => setBanner(null)}
              className="text-xs font-semibold opacity-70 hover:opacity-100"
            >
              Cerrar
            </button>
          </div>
        )}

        {/* Navegación por 3 pestañas */}
        <div className="mb-6 grid grid-cols-1 gap-2 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm sm:grid-cols-3">
          <button
            type="button"
            onClick={() => setActiveTab("productor")}
            className={`flex items-center justify-center gap-2.5 rounded-xl px-4 py-3 text-sm font-semibold transition ${
              activeTab === "productor"
                ? "bg-emerald-700 text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Sprout className="h-4 w-4" />
            <span>1. Productor (Voz + DNI + Lote)</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("mercado")}
            className={`flex items-center justify-center gap-2.5 rounded-xl px-4 py-3 text-sm font-semibold transition ${
              activeTab === "mercado"
                ? "bg-emerald-700 text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Store className="h-4 w-4" />
            <span>2. Mercado Mayorista Huancayo</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("fletes")}
            className={`flex items-center justify-center gap-2.5 rounded-xl px-4 py-3 text-sm font-semibold transition ${
              activeTab === "fletes"
                ? "bg-emerald-700 text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Truck className="h-4 w-4" />
            <span>3. Fletes IA (Consolidación)</span>
          </button>
        </div>

        {/* ==================== TAB 1: PRODUCTOR ==================== */}
        {activeTab === "productor" && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Columna izquierda: Dictado por voz + Validacion DNI */}
            <div className="space-y-6 lg:col-span-5">
              {/* Dictado por Voz + Gemini */}
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                      <Mic className="h-5 w-5" />
                    </div>
                    <div>
                      <h2 className="text-base font-bold text-slate-900">
                        Dictado por Voz (es-PE)
                      </h2>
                      <p className="text-xs text-slate-500">
                        Describe tu cosecha y la IA llenará el formulario
                      </p>
                    </div>
                  </div>

                  {grabandoVoz && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-red-100 px-2.5 py-1 text-xs font-semibold text-red-700">
                      <span className="h-2 w-2 animate-pulse rounded-full bg-red-600" />
                      {modoAudioRespaldo ? "Grabando audio" : "Escuchando"}
                    </span>
                  )}
                  {procesandoAudio && !grabandoVoz && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Transcribiendo
                    </span>
                  )}
                </div>

                {errorVoz && (
                  <div className="mb-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                    <span>{errorVoz}</span>
                  </div>
                )}

                <textarea
                  rows={4}
                  value={dictadoTexto}
                  onChange={(e) => setDictadoTexto(e.target.value)}
                  placeholder='Ej: "Tengo 45 sacos de papa amarilla tumbay de primera en Concepción a 85 soles el saco..."'
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-800 placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:outline-none"
                />

                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={toggleDictadoVoz}
                    disabled={procesandoAudio}
                    className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition disabled:opacity-60 ${
                      grabandoVoz
                        ? "bg-red-600 text-white hover:bg-red-700"
                        : "bg-slate-900 text-white hover:bg-slate-800"
                    }`}
                  >
                    {procesandoAudio ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Procesando audio...
                      </>
                    ) : grabandoVoz ? (
                      <>
                        <MicOff className="h-4 w-4" />
                        Detener dictado
                      </>
                    ) : (
                      <>
                        <Mic className="h-4 w-4" />
                        {speechDisponible
                          ? "Dictar con micrófono"
                          : "Grabar audio (respaldo)"}
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleAutocompletarIA}
                    disabled={extrayendoIA}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-400 disabled:opacity-60"
                  >
                    {extrayendoIA ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Sparkles className="h-4 w-4" />
                    )}
                    Autocompletar con IA
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setDictadoTexto(EJEMPLO_DICTADO)}
                  className="mt-2.5 text-xs font-medium text-emerald-700 underline-offset-2 hover:underline"
                >
                  Cargar ejemplo de dictado del Valle del Mantaro
                </button>
              </section>

              {/* Validacion de Identidad RENIEC / SUNAT */}
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="mb-4 flex items-center gap-2">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                    <UserCheck className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      Identidad del Productor
                    </h2>
                    <p className="text-xs text-slate-500">
                      Validación en línea RENIEC (DNI) o SUNAT (RUC)
                    </p>
                  </div>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                      DNI (8 dígitos) o RUC (11 dígitos)
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={11}
                        value={documento}
                        onChange={(e) => {
                          setDocumento(e.target.value.replace(/\D/g, ""));
                          setIdentidadVerificada(false);
                        }}
                        placeholder="Ej: 41234567"
                        className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={handleValidarIdentidad}
                        disabled={validandoId}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:opacity-60"
                      >
                        {validandoId ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <ShieldCheck className="h-4 w-4" />
                        )}
                        Validar
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-600">
                      <span>Nombre completo o Razón social</span>
                      {identidadVerificada && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Verificado
                        </span>
                      )}
                    </label>
                    <input
                      type="text"
                      value={nombreProductor}
                      onChange={(e) => setNombreProductor(e.target.value)}
                      placeholder="Nombre del agricultor o cooperativa"
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                      Teléfono / WhatsApp (opcional)
                    </label>
                    <input
                      type="tel"
                      value={telefonoProductor}
                      onChange={(e) => setTelefonoProductor(e.target.value)}
                      placeholder="Ej: 964123456"
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
                    />
                  </div>
                </div>
              </section>
            </div>

            {/* Columna derecha: Formulario de registro de lote */}
            <div className="space-y-6 lg:col-span-7">
              <form
                onSubmit={handlePublicarLote}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
              >
                <div className="mb-5 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-700 text-white">
                      <Package className="h-5 w-5" />
                    </div>
                    <div>
                      <h2 className="text-lg font-bold text-slate-900">
                        Publicar Lote Agrícola
                      </h2>
                      <p className="text-xs text-slate-500">
                        Se genera código de trazabilidad LOTE-MNT-XXX y QR público
                      </p>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                      Producto *
                    </label>
                    <input
                      type="text"
                      required
                      value={producto}
                      onChange={(e) => setProducto(e.target.value)}
                      placeholder="Ej: Papa Amarilla"
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                      Variedad / Calidad *
                    </label>
                    <input
                      type="text"
                      required
                      value={variedadCalidad}
                      onChange={(e) => setVariedadCalidad(e.target.value)}
                      placeholder="Ej: Tumbay - Primera"
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                      Stock inicial (sacos) *
                    </label>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      required
                      value={stockInicial}
                      onChange={(e) => setStockInicial(e.target.value)}
                      placeholder="Ej: 45"
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                      Precio unitario (S/ por saco) *
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      required
                      value={precioUnitario}
                      onChange={(e) => setPrecioUnitario(e.target.value)}
                      placeholder="Ej: 85.00"
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
                    />
                    {referenciaProductoForm && (
                      <p className="mt-1.5 text-xs font-medium text-emerald-800">
                        Precio de referencia actual en mercado:{" "}
                        {formatSoles(referenciaProductoForm.equilibrio)} (Promedio ponderado)
                      </p>
                    )}
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                      Distrito de origen (Valle del Mantaro) *
                    </label>
                    <input
                      type="text"
                      list="distritos-mantaro"
                      required
                      value={distritoOrigen}
                      onChange={(e) => setDistritoOrigen(e.target.value)}
                      placeholder="Ej: Concepción"
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
                    />
                    <datalist id="distritos-mantaro">
                      {DISTRITOS_MANTARO.map((d) => (
                        <option key={d} value={d} />
                      ))}
                    </datalist>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                      Descripción comercial
                    </label>
                    <textarea
                      rows={3}
                      value={descripcionComercial}
                      onChange={(e) => setDescripcionComercial(e.target.value)}
                      placeholder="Detalles de cosecha, calibre, tipo de envase y disponibilidad de despacho."
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                        Ubicación del lote (GPS)
                      </p>
                      <p className="text-xs text-slate-500">
                        Verifica el origen para el pasaporte de trazabilidad.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={handleVerificarGpsLote}
                        disabled={verificandoGps}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
                      >
                        {verificandoGps ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Crosshair className="h-3.5 w-3.5" />
                        )}
                        Verificar ubicación GPS
                      </button>
                      <button
                        type="button"
                        onClick={handleUsarGpsSimuladoLote}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 ring-1 ring-slate-300 transition hover:bg-slate-100"
                      >
                        <MapPin className="h-3.5 w-3.5" />
                        Usar coordenadas simuladas del distrito
                      </button>
                    </div>
                  </div>

                  {gpsLote && (
                    <p className="mt-3 flex flex-wrap items-center gap-1.5 text-xs font-medium text-emerald-800">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      {gpsLote.fuente === "GPS"
                        ? "Ubicación verificada por GPS"
                        : "Coordenadas simuladas del distrito"}
                      :{" "}
                      <span className="font-mono">
                        {formatearCoordenadas(gpsLote.latitud, gpsLote.longitud)}
                      </span>
                      {gpsLote.precision ? (
                        <span className="text-slate-500">(±{gpsLote.precision} m)</span>
                      ) : null}
                    </p>
                  )}
                  {gpsLoteError && (
                    <p className="mt-3 flex items-start gap-1.5 text-xs text-amber-800">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                      {gpsLoteError}
                    </p>
                  )}
                </div>

                <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                  <p className="text-xs text-slate-500">
                    Al publicar, se registra el productor y el primer hito de trazabilidad.
                  </p>
                  <button
                    type="submit"
                    disabled={guardandoLote}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-800 disabled:opacity-60"
                  >
                    {guardandoLote ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4" />
                    )}
                    Registrar Lote en Supabase
                  </button>
                </div>
              </form>

              {/* Tarjeta de confirmacion con QR del lote recien creado */}
              {loteRecienCreado && (
                <div className="flex flex-col items-center justify-between gap-4 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5 sm:flex-row">
                  <div className="space-y-1.5">
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-700 px-2.5 py-0.5 text-xs font-semibold text-white">
                      Trazabilidad Generada
                    </span>
                    <h3 className="text-lg font-bold text-slate-900">
                      {loteRecienCreado.producto} —{" "}
                      {loteRecienCreado.codigo_trazabilidad}
                    </h3>
                    <p className="text-sm text-slate-600">
                      {loteRecienCreado.stock_inicial} sacos ·{" "}
                      {formatSoles(loteRecienCreado.precio_unitario)} c/u ·{" "}
                      {loteRecienCreado.distrito_origen}
                    </p>
                    <Link
                      href={`/trazabilidad/${loteRecienCreado.codigo_trazabilidad}`}
                      className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-800 hover:underline"
                    >
                      Abrir ficha pública móvil
                      <ExternalLink className="h-4 w-4" />
                    </Link>
                  </div>

                  <div className="rounded-xl bg-white p-2.5 shadow-sm ring-1 ring-emerald-200">
                    <QRCodeSVG
                      value={`${originUrl || ""}/trazabilidad/${loteRecienCreado.codigo_trazabilidad}`}
                      size={96}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ==================== TAB 2: MERCADO ==================== */}
        {activeTab === "mercado" && (
          <div className="space-y-6">
            {/* Referencia de precios de mercado */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-base font-bold text-slate-900">
                Referencia de Precios de Mercado (Equilibrio)
              </h2>
              <p className="mb-3 text-xs text-slate-500">
                Por producto: mínimo, promedio ponderado por stock (precio de equilibrio) y máximo.
              </p>
              {listaPreciosMercado.length === 0 ? (
                <p className="text-sm text-slate-500">
                  Aún no hay lotes para calcular precios de referencia.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                        <th className="py-2 pr-3 font-semibold">Producto</th>
                        <th className="py-2 pr-3 font-semibold">Mínimo</th>
                        <th className="py-2 pr-3 font-semibold text-emerald-700">Equilibrio</th>
                        <th className="py-2 pr-3 font-semibold">Máximo</th>
                        <th className="py-2 font-semibold">Lotes</th>
                      </tr>
                    </thead>
                    <tbody>
                      {listaPreciosMercado.map((p) => (
                        <tr key={p.nombre} className="border-b border-slate-100 last:border-0">
                          <td className="py-2 pr-3 font-semibold text-slate-800">{p.nombre}</td>
                          <td className="py-2 pr-3 text-slate-600">{formatSoles(p.minimo)}</td>
                          <td className="py-2 pr-3 font-bold text-emerald-700">{formatSoles(p.equilibrio)}</td>
                          <td className="py-2 pr-3 text-slate-600">{formatSoles(p.maximo)}</td>
                          <td className="py-2 text-slate-500">{p.lotes}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Selectores de Comprador y Ruta */}
            <section className="grid grid-cols-1 gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Comprador Mayorista (Huancayo)
                </label>
                <select
                  value={compradorId}
                  onChange={(e) => setCompradorId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-800 focus:border-emerald-600 focus:bg-white focus:outline-none"
                >
                  {compradores.length === 0 ? (
                    <option value="">Sin compradores registrados</option>
                  ) : (
                    compradores.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nombre} ({c.documento})
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Ruta de Transporte Asignada
                </label>
                <select
                  value={rutaId}
                  onChange={(e) => setRutaId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-800 focus:border-emerald-600 focus:bg-white focus:outline-none"
                >
                  {rutas.length === 0 ? (
                    <option value="">Sin rutas disponibles</option>
                  ) : (
                    rutas.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.corredor} ({r.carga_actual_sacos}/{r.capacidad_sacos}{" "}
                        sacos)
                      </option>
                    ))
                  )}
                </select>

                {rutaSeleccionada && (
                  <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 text-xs text-slate-700">
                    <p className="mb-1 flex items-center gap-1.5 font-bold text-emerald-900">
                      <Truck className="h-4 w-4" />
                      Distribuidor / Transportista asignado
                    </p>
                    {rutaSeleccionada.transportista_nombre ? (
                      <ul className="space-y-0.5">
                        <li>
                          Nombre: <strong>{rutaSeleccionada.transportista_nombre}</strong>
                        </li>
                        <li>
                          DNI: <strong>{rutaSeleccionada.transportista_documento || "—"}</strong>
                        </li>
                        <li>
                          Vehículo: <strong>{rutaSeleccionada.vehiculo || "—"}</strong>
                        </li>
                        <li>
                          Teléfono: <strong>{rutaSeleccionada.transportista_telefono || "—"}</strong>
                        </li>
                      </ul>
                    ) : (
                      <p className="text-slate-500">
                        Sin transportista registrado para este corredor.
                      </p>
                    )}
                    <p className="mt-1.5 font-medium text-slate-600">
                      {rutaSeleccionada.origen} → {rutaSeleccionada.destino}
                    </p>
                  </div>
                )}
              </div>
            </section>

            {/* Listado de Lotes */}
            {loadingData ? (
              <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white p-12 text-slate-500">
                <Loader2 className="mr-2 h-5 w-5 animate-spin text-emerald-700" />
                Cargando oferta agrícola en vivo...
              </div>
            ) : lotes.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
                <Package className="mx-auto mb-3 h-10 w-10 text-slate-400" />
                <h3 className="text-base font-bold text-slate-800">
                  Aún no hay lotes publicados
                </h3>
                <p className="mt-1 text-sm text-slate-500">
                  Registra el primer lote desde la pestaña Productor.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
                {lotes.map((lote) => {
                  const stockActual = Number(lote.stock_actual) || 0;
                  const stockInicialVal = Math.max(1, Number(lote.stock_inicial) || 1);
                  const porcentajeStock = Math.min(
                    100,
                    Math.round((stockActual / stockInicialVal) * 100)
                  );
                  const cantidadSeleccionada = Math.max(
                    1,
                    parseInt(cantidadesCompra[lote.id] || "1", 10) || 1
                  );
                  const subtotal =
                    cantidadSeleccionada * (Number(lote.precio_unitario) || 0);
                  const urlTrazabilidad = `${originUrl || ""}/trazabilidad/${lote.codigo_trazabilidad}`;
                  const qrVisible = qrAbiertoId === lote.id;
                  const refPrecio = preciosMercado.get(normalizarProducto(lote.producto));
                  const comparativa = refPrecio
                    ? compararConEquilibrio(lote.precio_unitario, refPrecio.equilibrio)
                    : null;

                  return (
                    <article
                      key={lote.id}
                      className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md"
                    >
                      <div>
                        <div className="mb-3 flex items-start justify-between gap-2">
                          <div>
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-800 ring-1 ring-emerald-200">
                              {lote.codigo_trazabilidad}
                            </span>
                            <h3 className="mt-1.5 text-lg font-bold text-slate-900">
                              {lote.producto}
                            </h3>
                            <p className="text-xs font-medium text-slate-500">
                              {lote.variedad_calidad}
                            </p>
                          </div>

                          <div className="text-right">
                            <span className="text-lg font-extrabold text-emerald-700">
                              {formatSoles(lote.precio_unitario)}
                            </span>
                            <span className="block text-[11px] text-slate-400">
                              por saco
                            </span>
                          </div>
                        </div>

                        {comparativa && (
                          <span
                            title={`Equilibrio: ${formatSoles(refPrecio.equilibrio)}`}
                            className={`mb-3 inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ${comparativa.clase}`}
                          >
                            {comparativa.texto}
                          </span>
                        )}

                        <div className="mb-3 space-y-1 text-xs text-slate-600">
                          <p className="flex items-center gap-1.5">
                            <MapPin className="h-3.5 w-3.5 text-amber-600" />
                            <span>
                              Origen: <strong>{lote.distrito_origen}</strong>
                            </span>
                          </p>
                          <p className="flex items-center gap-1.5">
                            <UserCheck className="h-3.5 w-3.5 text-emerald-600" />
                            <span>
                              Productor:{" "}
                              <strong>
                                {lote.usuarios?.nombre || "Agricultor local"}
                              </strong>
                            </span>
                          </p>
                        </div>

                        {lote.descripcion_comercial && (
                          <p className="mb-4 line-clamp-2 rounded-xl bg-slate-50 p-2.5 text-xs text-slate-600">
                            {lote.descripcion_comercial}
                          </p>
                        )}

                        {/* Barra de stock en vivo */}
                        <div className="mb-4">
                          <div className="mb-1 flex items-center justify-between text-xs">
                            <span className="font-semibold text-slate-700">
                              Stock en vivo
                            </span>
                            <span
                              className={`font-bold ${
                                stockActual > 0
                                  ? "text-emerald-700"
                                  : "text-red-600"
                              }`}
                            >
                              {stockActual} / {stockInicialVal} sacos
                            </span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className={`h-full rounded-full transition-all ${
                                stockActual > 0 ? "bg-emerald-600" : "bg-red-400"
                              }`}
                              style={{ width: `${porcentajeStock}%` }}
                            />
                          </div>
                        </div>
                      </div>

                      <div className="space-y-3 border-t border-slate-100 pt-3">
                        {/* Formulario de compra */}
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            min="1"
                            max={Math.max(1, stockActual)}
                            disabled={stockActual === 0}
                            value={cantidadesCompra[lote.id] ?? "1"}
                            onChange={(e) =>
                              setCantidadesCompra((prev) => ({
                                ...prev,
                                [lote.id]: e.target.value,
                              }))
                            }
                            className="w-20 rounded-xl border border-slate-200 px-2.5 py-2 text-center text-sm font-semibold focus:border-emerald-600 focus:outline-none disabled:bg-slate-100"
                          />
                          <button
                            type="button"
                            disabled={
                              stockActual === 0 || comprandoLoteId === lote.id
                            }
                            onClick={() => handleComprarLote(lote)}
                            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-3 py-2 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:bg-slate-300"
                          >
                            {comprandoLoteId === lote.id ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <ShoppingCart className="h-4 w-4" />
                            )}
                            {stockActual === 0
                              ? "Agotado"
                              : `Comprar (${formatSoles(subtotal)})`}
                          </button>
                        </div>

                        {/* Acciones WhatsApp + QR + Link */}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <a
                            href={getWhatsAppHref(lote)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-lg bg-green-50 px-3 py-1.5 text-xs font-semibold text-green-800 ring-1 ring-green-200 transition hover:bg-green-100"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            Alerta WhatsApp
                          </a>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                setQrAbiertoId(qrVisible ? null : lote.id)
                              }
                              className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                            >
                              <QrCode className="h-3.5 w-3.5" />
                              {qrVisible ? "Ocultar QR" : "Ver QR"}
                            </button>

                            <Link
                              href={`/trazabilidad/${lote.codigo_trazabilidad}`}
                              className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 ring-1 ring-amber-200 hover:bg-amber-100"
                            >
                              Trazabilidad
                              <ExternalLink className="h-3 w-3" />
                            </Link>
                          </div>
                        </div>

                        {qrVisible && (
                          <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-slate-50 p-3">
                            <QRCodeSVG value={urlTrazabilidad} size={116} />
                            <span className="mt-1.5 text-[11px] font-medium text-slate-500">
                              Escanea para ver /trazabilidad/
                              {lote.codigo_trazabilidad}
                            </span>
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ==================== TAB 3: FLETES IA ==================== */}
        {activeTab === "fletes" && (
          <div className="space-y-6">
            <div className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Corredores de Transporte hacia Huancayo
                </h2>
                <p className="text-sm text-slate-500">
                  Monitorea la ocupación actual de camiones y consolida la carga rural con Gemini IA.
                </p>
              </div>

              <button
                type="button"
                onClick={handleOptimizarFletes}
                disabled={optimizandoFletes}
                className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-3 text-sm font-bold text-slate-950 shadow-sm transition hover:bg-amber-400 disabled:opacity-60"
              >
                {optimizandoFletes ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                Optimizar Fletes con IA
              </button>
            </div>

            {/* Rutas de transporte */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {rutas.length === 0 ? (
                <div className="col-span-full rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
                  No hay rutas registradas en <code>rutas_transporte</code>.
                </div>
              ) : (
                rutas.map((ruta) => {
                  const capacidad = Math.max(1, Number(ruta.capacidad_sacos) || 1);
                  const carga =
                    Number(ruta.carga_actual_sacos) > 0
                      ? Number(ruta.carga_actual_sacos)
                      : pedidosPorRuta[ruta.id] || 0;
                  const pct = Math.round((carga / capacidad) * 100);
                  const barWidth = Math.min(100, pct);
                  const barColor =
                    pct >= 90
                      ? "bg-amber-500"
                      : pct >= 50
                        ? "bg-emerald-600"
                        : "bg-sky-500";

                  return (
                    <div
                      key={ruta.id}
                      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                    >
                      <div className="mb-3 flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-base font-bold text-slate-900">
                            {ruta.corredor}
                          </h3>
                          <p className="text-xs text-slate-500">
                            {ruta.origen} → {ruta.destino}
                          </p>
                          <p className="mt-1 text-xs text-slate-600">
                            Transportista:{" "}
                            <strong>
                              {ruta.transportista_nombre || "Sin asignar"}
                            </strong>
                            {ruta.transportista_documento && (
                              <span className="text-slate-500">
                                {" "}
                                · DNI {ruta.transportista_documento}
                              </span>
                            )}
                          </p>
                        </div>
                        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700">
                          {pct}% ocupado
                        </span>
                      </div>

                      <div className="mb-2 flex items-center justify-between text-xs text-slate-600">
                        <span>
                          Vehículo: <strong>{ruta.vehiculo || "Camión agrícola"}</strong>
                        </span>
                        <span>
                          Flete base: <strong>{formatSoles(ruta.costo_flete)}</strong>
                        </span>
                      </div>

                      <div className="mb-1.5 h-3 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className={`h-full rounded-full transition-all ${barColor}`}
                          style={{ width: `${barWidth}%` }}
                        />
                      </div>

                      <div className="flex justify-between text-xs font-medium text-slate-500">
                        <span>{carga} sacos cargados</span>
                        <span>Capacidad: {capacidad} sacos</span>
                      </div>

                      <div className="mt-4 border-t border-slate-100 pt-3">
                        <button
                          type="button"
                          onClick={() => handleReportarGpsRuta(ruta)}
                          disabled={reportandoRutaId === ruta.id}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
                        >
                          {reportandoRutaId === ruta.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Navigation className="h-3.5 w-3.5" />
                          )}
                          Reportar Ubicación GPS en Ruta
                        </button>

                        {reportesGps[ruta.id] && (
                          <div
                            className={`mt-2.5 flex items-start gap-1.5 rounded-lg px-3 py-2 text-xs ${
                              reportesGps[ruta.id].type === "success"
                                ? "bg-emerald-50 text-emerald-900"
                                : "bg-amber-50 text-amber-900"
                            }`}
                          >
                            {reportesGps[ruta.id].type === "success" ? (
                              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                            ) : (
                              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                            )}
                            <div>
                              <p>{reportesGps[ruta.id].text}</p>
                              {reportesGps[ruta.id].permitirSimulado && (
                                <button
                                  type="button"
                                  onClick={() => handleReportarGpsRuta(ruta, true)}
                                  className="mt-1 font-semibold underline underline-offset-2"
                                >
                                  Reportar ubicación simulada
                                </button>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Resultado de optimización Gemini */}
            {resultadoFletes && (
              <section className="space-y-4 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-6 shadow-sm">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-700 text-white">
                    <Sparkles className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-emerald-950">
                      Resumen de Ahorro y Consolidación IA
                    </h3>
                    <p className="mt-1 text-sm text-emerald-900">
                      {resultadoFletes.resumen_ahorro}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {(resultadoFletes.grupos || []).map((grupo, idx) => (
                    <div
                      key={`${grupo.corredor}-${idx}`}
                      className="rounded-xl border border-emerald-200/80 bg-white p-4 shadow-xs"
                    >
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <h4 className="text-sm font-bold text-slate-900">
                          {grupo.corredor}
                        </h4>
                        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                          {grupo.total_sacos} sacos ({grupo.porcentaje_carga}%)
                        </span>
                      </div>

                      <div className="mb-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-emerald-600"
                          style={{
                            width: `${Math.min(100, Number(grupo.porcentaje_carga) || 0)}%`,
                          }}
                        />
                      </div>

                      <p className="text-xs leading-relaxed text-slate-600">
                        {grupo.recomendacion}
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
