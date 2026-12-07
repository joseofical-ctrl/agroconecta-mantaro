"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useParams } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import {
  AlertCircle,
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  Loader2,
  MapPin,
  MapPinned,
  MessageCircle,
  Package,
  ShieldCheck,
  Sprout,
  Truck,
  UserCheck,
} from "lucide-react";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import { DESTINO_MERCADO, formatearCoordenadas } from "@/lib/geo";

// Leaflet usa `window`: se carga solo en el cliente.
const MapaRecorrido = dynamic(() => import("@/components/MapaRecorrido"), {
  ssr: false,
  loading: () => (
    <div className="flex h-64 items-center justify-center rounded-2xl bg-slate-100 text-xs text-slate-500">
      Cargando mapa...
    </div>
  ),
});

const tieneCoords = (o) =>
  o &&
  o.latitud !== null &&
  o.latitud !== undefined &&
  o.longitud !== null &&
  o.longitud !== undefined &&
  Number.isFinite(Number(o.latitud)) &&
  Number.isFinite(Number(o.longitud));

function formatFechaPeru(iso) {
  if (!iso) return "";
  try {
    return new Intl.DateTimeFormat("es-PE", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function formatSoles(valor) {
  return `S/ ${(Number(valor) || 0).toFixed(2)}`;
}

function formatWhatsAppPhone(telefono) {
  const digits = String(telefono || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.length === 9 && digits.startsWith("9")) return `51${digits}`;
  return digits;
}

export default function TrazabilidadPublicaPage() {
  const params = useParams();
  const codigoRaw = Array.isArray(params?.codigo)
    ? params.codigo[0]
    : params?.codigo || "";
  const codigo = decodeURIComponent(codigoRaw);

  const [lote, setLote] = useState(null);
  const [eventos, setEventos] = useState([]);
  const [pedido, setPedido] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [shareUrl, setShareUrl] = useState("");

  useEffect(() => {
    if (typeof window !== "undefined") {
      setShareUrl(window.location.href);
    }
  }, []);

  useEffect(() => {
    if (!codigo) return;

    if (!isSupabaseConfigured) {
      setErrorMsg(
        "Supabase no está configurado en el entorno (.env.local)."
      );
      setLoading(false);
      return;
    }

    let cancelled = false;

    async function fetchTrazabilidad() {
      setLoading(true);
      setErrorMsg("");

      try {
        const { data: loteData, error: loteError } = await supabase
          .from("lotes_productos")
          .select("*, usuarios(nombre, documento, telefono)")
          .eq("codigo_trazabilidad", codigo)
          .maybeSingle();

        if (loteError) throw loteError;

        if (!loteData) {
          if (!cancelled) {
            setLote(null);
            setEventos([]);
            setPedido(null);
          }
          return;
        }

        const { data: eventosData, error: eventosError } = await supabase
          .from("eventos_trazabilidad")
          .select("*")
          .eq("lote_id", loteData.id)
          .order("created_at", { ascending: true });

        if (eventosError) throw eventosError;

        // Pedido más reciente del lote con su ruta/transportista (opcional)
        const { data: pedidoData } = await supabase
          .from("pedidos")
          .select("*, rutas_transporte(*)")
          .eq("lote_id", loteData.id)
          .not("ruta_id", "is", null)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();

        if (!cancelled) {
          setLote(loteData);
          setEventos(eventosData || []);
          setPedido(pedidoData || null);
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(
            err?.message || "No se pudo consultar la trazabilidad del lote."
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    fetchTrazabilidad();
    return () => {
      cancelled = true;
    };
  }, [codigo]);

  const phoneWa = formatWhatsAppPhone(lote?.usuarios?.telefono);

  // Puntos del recorrido: origen GPS -> reportes en ruta -> mercado de destino
  const puntosRecorrido = useMemo(() => {
    if (!lote) return [];
    const puntos = [];

    const eventoOrigen = eventos.find((e) => tieneCoords(e));
    const origen = tieneCoords(lote) ? lote : eventoOrigen;
    if (origen) {
      puntos.push({
        lat: Number(origen.latitud),
        lng: Number(origen.longitud),
        tipo: "origen",
        titulo: `Origen: ${lote.distrito_origen}`,
        detalle: formatearCoordenadas(origen.latitud, origen.longitud),
      });
    }

    eventos
      .filter((e) => e.etapa === "EN_TRANSITO_GPS" && tieneCoords(e))
      .forEach((e, i) => {
        puntos.push({
          lat: Number(e.latitud),
          lng: Number(e.longitud),
          tipo: "transito",
          titulo: `En tránsito #${i + 1}`,
          detalle: `${formatFechaPeru(e.created_at)} · ${formatearCoordenadas(
            e.latitud,
            e.longitud
          )}`,
        });
      });

    if (puntos.length > 0) {
      puntos.push({
        lat: DESTINO_MERCADO.latitud,
        lng: DESTINO_MERCADO.longitud,
        tipo: "destino",
        titulo: DESTINO_MERCADO.nombre,
        detalle: formatearCoordenadas(
          DESTINO_MERCADO.latitud,
          DESTINO_MERCADO.longitud
        ),
      });
    }
    return puntos;
  }, [lote, eventos]);

  const origenVerificado = Boolean(lote && tieneCoords(lote));

  return (
    <div className="min-h-screen bg-[#f3f6f2] px-4 py-6 text-slate-900">
      <div className="mx-auto max-w-md space-y-4">
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 shadow-xs ring-1 ring-slate-200 hover:bg-slate-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Volver al panel
          </Link>

          <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-800">
            <Sprout className="h-4 w-4 text-emerald-700" />
            Agroconecta Mantaro
          </span>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center rounded-3xl border border-slate-200 bg-white p-12 text-center shadow-sm">
            <Loader2 className="mb-3 h-7 w-7 animate-spin text-emerald-700" />
            <p className="text-sm font-medium text-slate-600">
              Verificando pasaporte del lote {codigo}...
            </p>
          </div>
        ) : errorMsg ? (
          <div className="rounded-3xl border border-red-200 bg-red-50 p-6 text-center shadow-sm">
            <AlertCircle className="mx-auto mb-2 h-8 w-8 text-red-600" />
            <h1 className="text-base font-bold text-red-950">
              Error de consulta
            </h1>
            <p className="mt-1 text-sm text-red-800">{errorMsg}</p>
          </div>
        ) : !lote ? (
          <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
            <Package className="mx-auto mb-3 h-10 w-10 text-slate-400" />
            <h1 className="text-lg font-bold text-slate-900">
              Lote no encontrado
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              No existe un registro para el código{" "}
              <span className="font-mono font-semibold text-slate-800">
                {codigo}
              </span>
              .
            </p>
          </div>
        ) : (
          <>
            {/* Encabezado verificado */}
            <section className="overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-900 via-emerald-800 to-teal-800 p-5 text-white shadow-md">
              <div className="mb-3 flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/20 px-3 py-1 text-xs font-bold text-emerald-100 ring-1 ring-emerald-300/30">
                  <ShieldCheck className="h-3.5 w-3.5 text-amber-300" />
                  Origen Verificado
                </span>
                <span className="font-mono text-xs font-bold text-amber-200">
                  {lote.codigo_trazabilidad}
                </span>
              </div>

              {origenVerificado && (
                <p className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold text-white ring-1 ring-white/25">
                  <MapPinned className="h-3.5 w-3.5 text-amber-300" />
                  Ubicación de Origen Verificada por GPS
                </p>
              )}

              <h1 className="text-2xl font-extrabold tracking-tight">
                {lote.producto}
              </h1>
              <p className="mt-0.5 text-sm text-emerald-100">
                {lote.variedad_calidad}
              </p>

              <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl bg-white/10 p-3 text-center ring-1 ring-white/15">
                <div>
                  <span className="block text-[11px] text-emerald-200">
                    Origen
                  </span>
                  <span className="text-xs font-bold text-white">
                    {lote.distrito_origen}
                  </span>
                </div>
                <div>
                  <span className="block text-[11px] text-emerald-200">
                    Stock
                  </span>
                  <span className="text-xs font-bold text-white">
                    {lote.stock_actual} / {lote.stock_inicial} sacos
                  </span>
                </div>
                <div>
                  <span className="block text-[11px] text-emerald-200">
                    Precio ref.
                  </span>
                  <span className="text-xs font-bold text-amber-200">
                    {formatSoles(lote.precio_unitario)}
                  </span>
                </div>
              </div>

              {lote.descripcion_comercial && (
                <p className="mt-3 text-xs leading-relaxed text-emerald-50/90">
                  {lote.descripcion_comercial}
                </p>
              )}
            </section>

            {/* Productor */}
            <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
                    <UserCheck className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Productor Agrícola
                    </p>
                    <h2 className="text-base font-bold text-slate-900">
                      {lote.usuarios?.nombre || "Productor registrado"}
                    </h2>
                    <p className="text-xs text-slate-500">
                      Documento: {lote.usuarios?.documento || "—"}
                    </p>
                  </div>
                </div>

                {phoneWa && (
                  <a
                    href={`https://wa.me/${phoneWa}?text=${encodeURIComponent(
                      `Hola ${lote.usuarios?.nombre || ""}, consulto por el lote ${lote.codigo_trazabilidad} (${lote.producto}).`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-xl bg-green-600 px-3 py-2 text-xs font-semibold text-white hover:bg-green-700"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    WhatsApp
                  </a>
                )}
              </div>
            </section>

            {/* Distribuidor / Transportista */}
            {pedido?.rutas_transporte && (
              <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
                    <Truck className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Distribuidor / Transportista en Ruta
                    </p>
                    <h2 className="text-base font-bold text-slate-900">
                      {pedido.rutas_transporte.transportista_nombre ||
                        "Transportista por asignar"}
                    </h2>
                    <dl className="mt-1 space-y-0.5 text-xs text-slate-600">
                      <div>
                        DNI:{" "}
                        <strong>
                          {pedido.rutas_transporte.transportista_documento || "—"}
                        </strong>
                      </div>
                      <div>
                        Vehículo:{" "}
                        <strong>{pedido.rutas_transporte.vehiculo || "—"}</strong>
                      </div>
                      <div>
                        Origen: <strong>{pedido.rutas_transporte.origen}</strong>
                      </div>
                      <div>
                        Destino:{" "}
                        <strong>
                          {pedido.rutas_transporte.destino ||
                            "Mercado Mayorista de Huancayo"}
                        </strong>
                      </div>
                    </dl>
                  </div>
                </div>
              </section>
            )}

            {/* Mapa del recorrido */}
            {puntosRecorrido.length > 0 && (
              <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-base font-bold text-slate-900">
                    Recorrido del Lote
                  </h2>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                    {puntosRecorrido.length} puntos
                  </span>
                </div>
                <MapaRecorrido puntos={puntosRecorrido} />
                <div className="mt-3 flex flex-wrap gap-3 text-[11px] text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-700" /> Origen
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-full bg-amber-600" /> En tránsito
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-full bg-blue-700" /> Mercado Mayorista
                  </span>
                </div>
              </section>
            )}

            {/* Historial de trazabilidad */}
            <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900">
                  Historial de Trazabilidad
                </h2>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                  {eventos.length} eventos
                </span>
              </div>

              {eventos.length === 0 ? (
                <p className="text-sm text-slate-500">
                  Sin eventos registrados aún para este lote.
                </p>
              ) : (
                <ol className="relative ml-3 space-y-5 border-l-2 border-emerald-200 pl-5">
                  {eventos.map((ev, index) => (
                    <li key={ev.id} className="relative">
                      <span
                        className={`absolute -left-[27px] top-0.5 flex h-4 w-4 items-center justify-center rounded-full ring-4 ring-white ${
                          index === eventos.length - 1
                            ? "bg-emerald-600"
                            : "bg-emerald-400"
                        }`}
                      >
                        <CheckCircle2 className="h-3 w-3 text-white" />
                      </span>

                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-emerald-800">
                          {ev.etapa.replaceAll("_", " ")}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                          <CalendarClock className="h-3 w-3" />
                          {formatFechaPeru(ev.created_at)}
                        </span>
                      </div>

                      <p className="mt-1.5 text-sm text-slate-700">
                        {ev.descripcion}
                      </p>

                      <p className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-slate-500">
                        <MapPin className="h-3.5 w-3.5 text-amber-600" />
                        {ev.ubicacion}
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </section>

            {/* QR de pasaporte */}
            {shareUrl && (
              <section className="flex items-center justify-between gap-4 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm">
                <div>
                  <p className="text-xs font-bold text-slate-800">
                    Pasaporte QR del Lote
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Comparte este código para validar el origen en el Valle del Mantaro.
                  </p>
                </div>
                <div className="shrink-0 rounded-xl bg-white p-1.5 ring-1 ring-slate-200">
                  <QRCodeSVG value={shareUrl} size={76} />
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}
