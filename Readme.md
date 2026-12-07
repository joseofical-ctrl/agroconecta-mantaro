# 🌱 Agroconecta Mantaro
**Plataforma Integral de Acopio Colaborativo, Comercialización Directa, Logística Georreferenciada y Trazabilidad Agrícola**

> **III Hackathon en Ingeniería de Sistemas y Computación 2026 — Universidad Peruana Los Andes (UPLA)**  
> **Categoría:** Track Intermedio — Integración de Sistemas | **Sede:** Huancayo, Valle del Mantaro, Junín, Perú

---

## 📋 Ficha Técnica y Equipo de Desarrollo

| Atributo | Especificación del Proyecto |
| :--- | :--- |
| **Nombre de la Solución** | Agroconecta Mantaro |
| **Eje Temático y Track** | Track Intermedio: Integración de Sistemas — Reto Agroconecta Mantaro |
| **Stack Tecnológico Core** | Next.js 16 (App Router), React, Tailwind CSS v4, Supabase (PostgreSQL + Triggers + Realtime), Vercel, GitHub |
| **Servicios Externos Integrados** | API RENIEC/SUNAT (Decolecta), Google Gemini API (`gemini-2.5-flash`), Web Speech API (`es-PE`), MediaRecorder API, Geolocation API, OpenStreetMap (`leaflet`), QR Dinámico (`qrcode.react`), WhatsApp Deep Links (`wa.me`) |
| **Repositorio Oficial** | https://github.com/joseofical-ctrl/agroconecta-mantaro |
| **Despliegue en Producción** | https://agroconecta-mantaro.vercel.app *(actualizar con URL exacta asignada por Vercel)* |

### Integrantes y Distribución de Responsabilidades

| Integrante | Código | Rol Principal | Entregables y Módulos Desarrollados |
| :--- | :--- | :--- | :--- |
| **Castro Mayta, José Antonio** | Representante | Arquitectura, Datos, Desarrollo Full-Stack y Demo | Diseño de arquitectura, modelo relacional en Supabase, Trigger PL/pgSQL (`trg_descontar_stock_pedido`), endpoints seguros (`/api/identidad`, `/api/ia-agro`), interfaz reactiva, módulo GPS/Leaflet, despliegue en Vercel y demostración en vivo. |
| **Ruiz Gcencho, Kevin Jhampier** | T00055F | Coordinación, Análisis, QA y Documentación | Gestión de tiempos, diagnóstico de la problemática regional, especificación de requerimientos e historias de usuario, matriz de pruebas funcionales, documentación técnica (`README.md` y PDF) y presentación ejecutiva. |

> **Nota sobre conformación del equipo:** Tras el retiro voluntario del integrante Anderson Chang Campos (código `T01272A`) durante el desarrollo del evento —hecho notificado oportunamente al comité organizador—, sus responsabilidades técnicas de frontend, despliegue y aseguramiento de calidad fueron asumidas y completadas íntegramente por José Antonio Castro Mayta y Kevin Jhampier Ruiz Gcencho.

---

## 1. Diagnóstico de la Problemática Regional

En el **Valle del Mantaro (región Junín)**, la agricultura familiar constituye el eje abastecedor de alimentos para los principales centros urbanos de la sierra central y Lima Metropolitana. Sin embargo, los pequeños y medianos productores de distritos agrícolas clave como **Sicaya, Orcotuna, Mito, Sincos, Chupaca, Pilcomayo, San Jerónimo de Tunán, Concepción, Matahuasi, Sapallanga y Pucará** operan bajo un esquema comercial tradicional fragmentado que reduce drásticamente su rentabilidad neta frente a los mercados mayoristas de Huancayo (**Ex-Maltería** y **Raez Patiño**).

### Barreras Estructurales Identificadas en la Cadena de Suministro

* **Intermediación Excesiva y Asimetría de Información:** Ante la ausencia de canales digitales directos con comerciantes mayoristas, restaurantes y bodegas, los agricultores dependen de acopiadores intermediarios que fijan precios en chacra por debajo del valor real de mercado, absorbiendo entre el **35 % y 45 %** del margen comercial.
* **Sobrecostos Logísticos por Carga Individual Fragmentada:** Un productor pequeño que cosecha lotes de 15 a 50 sacos (papa amarilla, papa yungay, maíz blanco, alcachofa, habas u hortalizas) no logra completar la capacidad mínima de un camión de carga (80 a 120 sacos), viéndose obligado a pagar fletes individuales costosos o postergar el traslado de su producción perecible.
* **Brecha de Usabilidad Tecnológica en Campo:** Las plataformas convencionales exigen completar formularios extensos y técnicos en pantallas pequeñas, generando rechazo en agricultores cuya actividad diaria ocurre en campo abierto.
* **Pérdida Total de Trazabilidad y Verificación de Origen:** Una vez que la cosecha sale de la parcela y se mezcla en los centros de abasto de Huancayo, se pierde el registro verificable del productor de origen, ubicación GPS real de cosecha, fecha exacta y recorrido de transporte.

### 1.1. Actores del Ecosistema y Propuesta de Valor

| Actor del Ecosistema | Dolor Operativo Actual | Valor Entregado por Agroconecta Mantaro |
| :--- | :--- | :--- |
| **Productor Agrícola** | Dificultad para digitalizar su oferta, dependencia de intermediarios y fletes individuales onerosos. | Registro asistido por dictado de voz/audio e IA, validación oficial de DNI/RUC, certificación GPS de parcela, venta directa y flete compartido. |
| **Comprador Mayorista** | Incertidumbre sobre disponibilidad real de stock, origen del lote y tiempos de entrega en mercado. | Catálogo unificado con inventario transaccional en tiempo real, compra directa con descuento atómico de stock y contacto inmediato por WhatsApp. |
| **Transportista Local** | Viajes con capacidad vehicular subutilizada o tiempos muertos buscando carga dispersa por distrito. | Consolidación inteligente de pedidos agrupados por corredores viales hacia Huancayo con reporte GPS en ruta. |
| **Consumidor / Inspector** | Falta de transparencia sobre el origen geográfico, frescura y trazabilidad del alimento. | Pasaporte digital público verificable al instante mediante escaneo de código QR único con mapa de recorrido en vivo. |

---

## 2. Propuesta de Solución y Alcance del Prototipo

**Agroconecta Mantaro** es una plataforma web responsiva (*Mobile-First*) que integra gestión de inventarios transaccionales, comercialización directa, consolidación logística asistida por Inteligencia Artificial, georreferenciación GPS y trazabilidad pública mediante códigos QR, respondiendo integralmente al eje del **Track Intermedio: Integración de Sistemas**.

### 2.1. Módulos Funcionales Implementados

1. **Dashboard Unificado — Pestaña 1: Productor (`/`):**
   * **Validación Oficial de Identidad:** Consulta en vivo de DNI (8 dígitos) o RUC (11 dígitos) mediante la API de Decolecta (RENIEC/SUNAT) antes de registrar al usuario.
   * **Registro Asistido por Voz, Audio e IA:** El agricultor dicta en español peruano (`es-PE`) usando la Web Speech API (con respaldo automático mediante grabación `MediaRecorder` en formato `audio/webm` hacia **Google Gemini 2.5 Flash** si el navegador restringe el reconocimiento nativo). La IA extrae un objeto JSON estructurado (`producto`, `variedad_calidad`, `stock_inicial`, `precio_unitario`, `distrito_origen` y `descripcion_comercial`) sujeto a revisión humana antes de guardar.
   * **Certificación GPS de Origen:** Captura las coordenadas reales del productor (`latitud`, `longitud`) mediante la Geolocation API del navegador (con respaldo de coordenadas distritales verificadas en entornos de escritorio) y genera un código único de trazabilidad (`LOTE-MNT-XXX`) junto con su código QR.
2. **Dashboard Unificado — Pestaña 2: Mercado Mayorista Huancayo (`/`):**
   * Exhibe los lotes activos con barra de stock en vivo. Al seleccionar un comprador mayorista, una ruta de acopio y la cantidad de sacos, PostgreSQL ejecuta atómicamente el *trigger* `trg_descontar_stock_pedido` para descontar `stock_actual`, sumar `carga_actual_sacos` al camión asignado, registrar el evento `COMPRA_MAYORISTA` y generar un enlace directo de WhatsApp (`wa.me`) con el resumen del pedido para el productor.
3. **Dashboard Unificado — Pestaña 3: Fletes IA y Georreferenciación (`/`):**
   * Monitorea la ocupación vehicular de los **4 corredores logísticos hacia Huancayo** y ejecuta consolidación inteligente de carga mediante **Google Gemini 2.5 Flash** (con motor heurístico local de alta disponibilidad), calculando el porcentaje de ocupación y el ahorro estimado en soles.
   * Incluye el botón **"Reportar Ubicación GPS en Ruta"**, que captura la posición actual del transportista e inserta hitos `EN_TRANSITO_GPS` en la bitácora de los lotes activos asignados a esa ruta.
4. **Pasaporte Público de Trazabilidad (`/trazabilidad/[codigo]`):**
   * Vista móvil pública accesible sin autenticación al escanear el código QR de cualquier lote. Muestra la insignia de origen verificado por GPS, datos del productor, línea de tiempo cronológica de eventos y un **mapa interactivo (OpenStreetMap / Leaflet)** que traza la ruta desde la parcela de origen, pasando por los puntos de control GPS en tránsito, hasta el Mercado Mayorista de Huancayo.

### 2.2. Corredores Logísticos y Reglas de Negocio

* **Corredor Chupaca:** Chupaca – Pilcomayo – Mercado Mayorista de Huancayo (*Camión Hino Dutro 4.5T — Cap. 110 sacos*).
* **Corredor Margen Derecha:** Mito – Orcotuna – Sicaya – Mercado Mayorista de Huancayo (*Camión Isuzu NPR 4T — Cap. 100 sacos*).
* **Corredor Norte:** Jauja – Concepción – Mercado Mayorista de Huancayo (*Camión Fuso Canter 5T — Cap. 120 sacos*).
* **Corredor Sur:** Sapallanga – Pucará – Mercado Mayorista de Huancayo (*Camioneta Baranda 3T — Cap. 80 sacos*).
* **Regla de Integridad de Inventario:** Ningún pedido puede superar el `stock_actual` vigente; la restricción `CHECK (stock_actual >= 0)` y el disparador transaccional en PostgreSQL bloquean cualquier intento de sobreventa.

### 2.3. Exclusiones Explícitas del Prototipo

Para mantener el foco técnico en la integración de sistemas durante la jornada del hackathon, quedan fuera del alcance del prototipo:
* El procesamiento de pagos electrónicos mediante pasarelas bancarias (tarjetas de crédito/débito o billeteras digitales).
* La emisión de comprobantes de pago electrónicos (boletas/facturas) homologados ante SUNAT.

---

## 3. Especificación de Requerimientos e Historias de Usuario

### 3.1. Requerimientos Funcionales (RF)

| Código | Descripción del Requerimiento Funcional | Prioridad |
| :--- | :--- | :--- |
| **RF-01** | Validar automáticamente el DNI (8 dígitos) o RUC (11 dígitos) mediante API externa antes de persistir el registro. | Alta |
| **RF-02** | Capturar dictados por voz o audio del agricultor y transformarlos en un objeto JSON estructurado mediante IA. | Alta |
| **RF-03** | Presentar los datos extraídos por IA en un formulario editable para confirmación explícita del usuario antes de publicar. | Alta |
| **RF-04** | Capturar coordenadas GPS (`latitud`, `longitud`) al registrar el lote y al reportar avance en ruta de transporte. | Alta |
| **RF-05** | Descontar automáticamente el stock de un lote y sumar carga al transporte al confirmar un pedido mediante *Trigger* SQL. | Crítica |
| **RF-06** | Generar enlaces profundos de WhatsApp (`wa.me`) con el resumen estructurado del pedido para notificar al productor. | Media |
| **RF-07** | Consolidar pedidos pendientes por corredores viales mediante IA optimizando capacidad de carga y calculando ahorro. | Alta |
| **RF-08** | Generar un código QR dinámico vinculado a una vista pública con mapa interactivo de trazabilidad sin autenticación. | Alta |

### 3.2. Requerimientos No Funcionales (RNF)

| Código | Atributo de Calidad | Especificación Técnica |
| :--- | :--- | :--- |
| **RNF-01** | **Seguridad de Credenciales** | Las llaves privadas (`DECOLECTA_API_TOKEN` y `GEMINI_API_KEY`) se almacenan únicamente en variables de entorno del servidor y se consumen mediante *API Routes*. |
| **RNF-02** | **Integridad Transaccional** | Consistencia ACID, claves foráneas, restricciones `CHECK` y disparador `trg_descontar_stock_pedido` en PostgreSQL (Supabase). |
| **RNF-03** | **Tolerancia a Fallos** | Respaldo automático de audio (`MediaRecorder`) si falla `SpeechRecognition` y motor heurístico local si la API externa de IA excede cuota. |
| **RNF-04** | **Usabilidad Móvil y HTTPS** | Diseño responsivo adaptado a dispositivos móviles y despliegue sobre HTTPS en Vercel para habilitar micrófono, GPS y escaneo QR. |

### 3.3. Matriz de Historias de Usuario

| ID | Rol | Historia de Usuario | Criterios de Aceptación |
| :--- | :--- | :--- | :--- |
| **HU-01** | Productor Agrícola | **Como** agricultor del Valle del Mantaro, **quiero** dictar por voz los datos de mi cosecha y validar mi DNI automáticamente, **para** publicar mi lote sin llenar formularios complejos. | El sistema transcribe voz/audio, estructura el JSON con Gemini, valida DNI/RUC vía Decolecta y permite editar antes de guardar. |
| **HU-02** | Productor Agrícola | **Como** productor, **quiero** verificar mi ubicación GPS al registrar mi cosecha, **para** certificar ante los compradores el distrito real de origen de mi producto. | Captura coordenadas (`latitud`, `longitud`) mediante Geolocation API (o coordenada distrital verificada) y las asocia al lote y al hito inicial. |
| **HU-03** | Comprador Mayorista | **Como** comerciante en Huancayo, **quiero** visualizar los lotes con stock en vivo y seleccionar una ruta de acopio al comprar, **para** asegurar abastecimiento directo sin intermediarios. | Al confirmar compra, el *Trigger* SQL descuenta `stock_actual`, suma carga al camión y genera enlace de alerta por WhatsApp. |
| **HU-04** | Transportista / Operador | **Como** operador logístico, **quiero** consolidar pedidos por corredores viales con IA y reportar mi ubicación GPS en ruta, **para** optimizar viajes y dar visibilidad del traslado. | Gemini agrupa pedidos por corredor calculando ahorro y porcentaje de ocupación; el botón GPS registra eventos `EN_TRANSITO_GPS`. |
| **HU-05** | Consumidor / Inspector | **Como** comprador final o inspector, **quiero** escanear el código QR del lote desde mi celular, **para** auditar su origen, productor y recorrido en un mapa interactivo. | La ruta pública `/trazabilidad/[codigo]` carga sin login mostrando productor verificado, línea de tiempo y mapa Leaflet con ruta trazada. |

---

## 4. Arquitectura de Sistemas e Integración de Servicios

El sistema implementa una arquitectura cliente-servidor desacoplada basada en servicios en la nube, separando la capa de presentación reactiva de los *endpoints* seguros en servidor y la persistencia relacional:

```mermaid
flowchart LR
    subgraph Cliente["Capa de Presentación (Next.js App Router + Tailwind)"]
        UI1["Tab 1: Productor\n(Web Speech / MediaRecorder + GPS)"]
        UI2["Tab 2: Mercado Mayorista\n(Catálogo + QR + WhatsApp)"]
        UI3["Tab 3: Fletes IA\n(Corredores + GPS Ruta)"]
        UI4["Vista Pública QR\n(/trazabilidad/[codigo] + Leaflet)"]
    end

    subgraph Servidor["Capa de Integración Segura (Next.js API Routes)"]
        API1["GET /api/identidad"]
        API2["POST /api/ia-agro"]
    end

    subgraph Externos["Servicios Externos"]
        EXT1["Decolecta API\n(RENIEC / SUNAT)"]
        EXT2["Google Gemini API\n(gemini-2.5-flash)"]
        EXT3["OpenStreetMap & WhatsApp"]
    end

    subgraph Datos["Capa de Persistencia (Supabase PostgreSQL)"]
        DB[("5 Tablas Relacionales\n+ Trigger trg_descontar_stock_pedido\n+ Realtime")]
    end

    UI1 -->|Valida DNI/RUC| API1 --> EXT1
    UI1 & UI3 -->|JSON / Audio| API2 --> EXT2
    UI1 & UI2 & UI3 & UI4 <-->|CRUD + Realtime| DB
    UI2 -.->|wa.me| EXT3
    UI4 -.->|Tiles Mapa| EXT3
```

### 4.1. Contratos de Endpoints Internos

| Endpoint / Ruta | Método | Entrada (Request) | Salida (Response JSON) |
| :--- | :--- | :--- | :--- |
| `/api/identidad` | `GET` | Query param `numero` (8 dígitos DNI o 11 dígitos RUC). | `{ nombre, tipo, numero }` validado desde RENIEC/SUNAT. |
| `/api/ia-agro` | `POST` | `{ accion: "extraer_lote", datos: { textoVoz } }` o `extraer_lote_audio` (`audioBase64`). | `{ transcripcion, producto, variedad_calidad, stock_inicial, precio_unitario, distrito_origen, descripcion_comercial }`. |
| `/api/ia-agro` | `POST` | `{ accion: "optimizar_fletes", datos: { pedidos, rutas } }`. | `{ resumen_ahorro, grupos: [{ corredor, total_sacos, porcentaje_carga, recomendacion }] }`. |

### 4.2. Modelo de Datos Relacional (Supabase PostgreSQL)

La base de datos está normalizada en cinco tablas principales vinculadas mediante llaves foráneas e integridad referencial:

| Tabla | Campos Clave | Propósito y Restricciones |
| :--- | :--- | :--- |
| **`usuarios`** | `id` (UUID PK), `documento` (UNIQUE), `nombre`, `rol`, `telefono`, `created_at` | Almacena productores, compradores y transportistas validados con RENIEC/SUNAT. |
| **`lotes_productos`** | `id` (UUID PK), `productor_id` (FK), `codigo_trazabilidad` (UNIQUE), `producto`, `variedad_calidad`, `stock_inicial`, `stock_actual`, `precio_unitario`, `distrito_origen`, `descripcion_comercial`, `latitud`, `longitud`, `created_at` | Gestiona el inventario cosechado, coordenadas GPS de origen y código QR único (`LOTE-MNT-XXX`). Incluye `CHECK (stock_actual >= 0)`. |
| **`rutas_transporte`** | `id` (UUID PK), `corredor`, `origen`, `destino`, `vehiculo`, `capacidad_sacos`, `carga_actual_sacos`, `costo_flete`, `created_at` | Administra los vehículos disponibles en los 4 corredores hacia Huancayo y controla la carga ocupada en tiempo real. |
| **`pedidos`** | `id` (UUID PK), `lote_id` (FK), `comprador_id` (FK), `ruta_id` (FK), `cantidad`, `monto_total`, `estado`, `created_at` | Registra las compras mayoristas. Su inserción dispara automáticamente `trg_descontar_stock_pedido`. |
| **`eventos_trazabilidad`** | `id` (UUID PK), `lote_id` (FK), `etapa`, `descripcion`, `ubicacion`, `latitud`, `longitud`, `created_at` | Bitácora cronológica y georreferenciada (`COSECHA_REGISTRADA`, `COMPRA_MAYORISTA`, `EN_TRANSITO_GPS`). |

---

## 5. Matriz de Pruebas Funcionales Documentadas

| ID | Módulo / Caso de Prueba | Datos de Entrada | Resultado Esperado | Resultado Obtenido y Estado |
| :--- | :--- | :--- | :--- | :--- |
| **CP-01** | `/api/identidad` — Consulta RENIEC en vivo | DNI válido: `60830230` | HTTP 200 OK con nombres completos autocompletados. | **Aprobado:** Retornó `RUIZ GCENCHO KEVIN JHAMPIER` y marcó estado *VERIFICADO*. |
| **CP-02** | `/api/ia-agro` — Extracción JSON por voz/texto | *"Tengo 45 sacos de papa amarilla tumbay de primera calidad cosechados hoy en Concepción, a 85 soles el saco"* | JSON estructurado con producto, calidad, stock (45), precio (85) y distrito. | **Aprobado:** Formulario autocompletado correctamente con descripción comercial generada. |
| **CP-03** | `trg_descontar_stock_pedido` — Compra y Trigger SQL | Lote `LOTE-MNT-241` (45 sacos); pedido de 1 saco en Corredor Norte | Pedido registrado, stock baja a 44 y carga del camión sube de 35 a 36. | **Aprobado:** Descuento atómico ejecutado en PostgreSQL y alerta WhatsApp generada. |
| **CP-04** | Integridad BD — Bloqueo de sobreventa | Intento de compra superior al `stock_actual` disponible | Bloqueo de transacción sin alterar saldos en BD. | **Aprobado:** Validación en interfaz y restricción `CHECK (stock_actual >= 0)` en tabla. |
| **CP-05** | `/api/ia-agro` — Consolidación logística IA | 4 corredores activos con carga parcial (113 sacos totales) | Agrupación óptima por corredor con cálculo de ocupación y ahorro en soles. | **Aprobado:** Generó plan consolidado estimando ahorro de S/ 770.00 en fletes. |
| **CP-06** | Geolocalización y Mapa `/trazabilidad/[codigo]` | Coordenadas de origen + reporte `EN_TRANSITO_GPS` en `LOTE-MNT-241` | Ficha móvil pública con insignia GPS, historial y ruta trazada en OpenStreetMap. | **Aprobado:** Renderizó mapa Leaflet conectando origen, punto en ruta y Huancayo. |

---

## 6. Guía de Instalación y Ejecución Local

1. **Clonar el repositorio e instalar dependencias:**
   ```bash
   git clone [https://github.com/joseofical-ctrl/agroconecta-mantaro.git](https://github.com/joseofical-ctrl/agroconecta-mantaro.git)
   cd agroconecta-mantaro
   npm install
   ```
2. **Configurar variables de entorno:** Crear el archivo `.env.local` en la raíz basado en `.env.example`:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=tu_url_de_supabase
   NEXT_PUBLIC_SUPABASE_ANON_KEY=tu_anon_key_de_supabase
   DECOLECTA_API_TOKEN=tu_token_de_decolecta
   GEMINI_API_KEY=tu_api_key_de_google_gemini
   ```
3. **Inicializar base de datos:** Ejecutar el script `supabase/schema.sql` en el *SQL Editor* de Supabase.
4. **Ejecutar servidor de desarrollo:**
   ```bash
   npm run dev
   ```
   Abrir `http://localhost:3000` en el navegador.

---

## 7. Declaración de Integridad Académica y Uso de IA

En estricto cumplimiento de las bases del **III Hackathon en Ingeniería de Sistemas y Computación 2026 (UPLA)**, el equipo declara de manera transparente el uso de herramientas de Inteligencia Artificial y recursos externos:

* **Inteligencia Artificial Integrada en el Producto:** Se integra la **API de Google Gemini (`gemini-2.5-flash`)** mediante llamadas controladas desde el servidor (`/api/ia-agro`) para estructurar ofertas agrícolas en formato JSON a partir de texto o audio (`MediaRecorder`) y optimizar la consolidación logística de carga por corredores viales. Toda salida generada requiere revisión y confirmación explícita del usuario antes de almacenarse en la base de datos.
* **Inteligencia Artificial como Asistencia al Desarrollo:** Se emplearon **Antigravity** (entorno de desarrollo asistido por IA) y **Google Gemini** como apoyo técnico para la generación de estructura base en Next.js, depuración de *endpoints*, consultas SQL y redacción de documentación técnica. Todo el código fuente, arquitectura y entregables fueron revisados, integrados y validados por los integrantes del equipo.
* **Bibliotecas y Recursos de Código Abierto:** El proyecto emplea paquetes estándar bajo licencias permisivas (`next`, `react`, `tailwindcss`, `@supabase/supabase-js`, `lucide-react`, `qrcode.react`, `leaflet`) junto con APIs nativas del navegador (Web Speech API, Geolocation API).