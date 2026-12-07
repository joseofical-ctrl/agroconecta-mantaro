import { NextResponse } from "next/server";

function normalizeName(data, isDni) {
  if (!data || typeof data !== "object") return "";

  const candidates = isDni
    ? [
        data.full_name,
        data.nombre_completo,
        data.nombreCompleto,
        [data.first_name, data.first_last_name, data.second_last_name]
          .filter(Boolean)
          .join(" "),
        [
          data.nombres,
          data.apellido_paterno || data.apellidoPaterno,
          data.apellido_materno || data.apellidoMaterno,
        ]
          .filter(Boolean)
          .join(" "),
        data.nombre,
      ]
    : [
        data.razon_social,
        data.razonSocial,
        data.nombre_o_razon_social,
        data.full_name,
        data.nombre,
      ];

  const found = candidates.find(
    (value) => typeof value === "string" && value.trim().length > 0
  );

  return found ? found.replace(/\s+/g, " ").trim() : "";
}

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const numero = (searchParams.get("numero") || "").trim();

  const isDni = /^\d{8}$/.test(numero);
  const isRuc = /^\d{11}$/.test(numero);

  if (!isDni && !isRuc) {
    return NextResponse.json(
      { error: "Ingrese un DNI válido de 8 dígitos o un RUC de 11 dígitos." },
      { status: 400 }
    );
  }

  const token = process.env.DECOLECTA_API_TOKEN;
  if (!token) {
    return NextResponse.json(
      { error: "Falta configurar DECOLECTA_API_TOKEN en el servidor." },
      { status: 500 }
    );
  }

  const url = isDni
    ? `https://api.decolecta.com/v1/reniec/dni?numero=${numero}`
    : `https://api.decolecta.com/v1/sunat/ruc?numero=${numero}`;

  try {
    const response = await fetch(url, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
      },
      cache: "no-store",
    });

    const data = await response.json().catch(() => null);

    if (!response.ok) {
      const apiError =
        data?.message ||
        data?.error ||
        `Error al consultar Decolecta (${response.status}).`;
      return NextResponse.json(
        { error: apiError },
        { status: response.status >= 400 && response.status < 500 ? response.status : 502 }
      );
    }

    const nombre = normalizeName(data, isDni);
    if (!nombre) {
      return NextResponse.json(
        { error: "No se encontró un nombre registrado para ese documento." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      nombre,
      tipo: isDni ? "DNI" : "RUC",
      numero,
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error?.message ||
          "No se pudo conectar con el servicio de validación de identidad.",
      },
      { status: 502 }
    );
  }
}
