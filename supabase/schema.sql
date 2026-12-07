-- Agroconecta Mantaro: Esquema PostgreSQL para Supabase
-- Ejecuta este script en el SQL Editor de tu proyecto Supabase.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Tabla de usuarios (Productores, Compradores mayoristas, Transportistas)
CREATE TABLE IF NOT EXISTS usuarios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  documento text UNIQUE NOT NULL,
  nombre text NOT NULL,
  rol text NOT NULL CHECK (rol IN ('PRODUCTOR', 'COMPRADOR', 'TRANSPORTISTA')),
  telefono text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Tabla de lotes de productos agricolas
CREATE TABLE IF NOT EXISTS lotes_productos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  productor_id uuid NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  codigo_trazabilidad text UNIQUE NOT NULL,
  producto text NOT NULL,
  variedad_calidad text NOT NULL,
  stock_inicial integer NOT NULL CHECK (stock_inicial > 0),
  stock_actual integer NOT NULL CHECK (stock_actual >= 0),
  precio_unitario numeric(10, 2) NOT NULL CHECK (precio_unitario >= 0),
  distrito_origen text NOT NULL,
  descripcion_comercial text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 3. Tabla de rutas de transporte del Valle del Mantaro hacia Huancayo
CREATE TABLE IF NOT EXISTS rutas_transporte (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  corredor text NOT NULL,
  origen text NOT NULL,
  destino text NOT NULL DEFAULT 'Mercado Mayorista de Huancayo',
  vehiculo text,
  capacidad_sacos integer NOT NULL CHECK (capacidad_sacos > 0),
  carga_actual_sacos integer NOT NULL DEFAULT 0 CHECK (carga_actual_sacos >= 0),
  costo_flete numeric(10, 2) NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 4. Tabla de pedidos mayoristas
CREATE TABLE IF NOT EXISTS pedidos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lote_id uuid NOT NULL REFERENCES lotes_productos(id) ON DELETE CASCADE,
  comprador_id uuid NOT NULL REFERENCES usuarios(id),
  ruta_id uuid REFERENCES rutas_transporte(id),
  cantidad integer NOT NULL CHECK (cantidad > 0),
  monto_total numeric(10, 2) NOT NULL CHECK (monto_total >= 0),
  estado text NOT NULL DEFAULT 'CONFIRMADO',
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 5. Tabla de eventos de trazabilidad
CREATE TABLE IF NOT EXISTS eventos_trazabilidad (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lote_id uuid NOT NULL REFERENCES lotes_productos(id) ON DELETE CASCADE,
  etapa text NOT NULL,
  descripcion text NOT NULL,
  ubicacion text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Coordenadas GPS (migracion segura: se puede ejecutar sobre una base ya creada)
ALTER TABLE lotes_productos ADD COLUMN IF NOT EXISTS latitud double precision;
ALTER TABLE lotes_productos ADD COLUMN IF NOT EXISTS longitud double precision;
ALTER TABLE eventos_trazabilidad ADD COLUMN IF NOT EXISTS latitud double precision;
ALTER TABLE eventos_trazabilidad ADD COLUMN IF NOT EXISTS longitud double precision;

-- Datos del transportista / distribuidor responsable de cada corredor
ALTER TABLE rutas_transporte ADD COLUMN IF NOT EXISTS transportista_nombre text;
ALTER TABLE rutas_transporte ADD COLUMN IF NOT EXISTS transportista_documento text;
ALTER TABLE rutas_transporte ADD COLUMN IF NOT EXISTS transportista_telefono text;

-- Trigger para descontar stock del lote y sumar carga a la ruta seleccionada al insertar un pedido
CREATE OR REPLACE FUNCTION fn_descontar_stock_pedido()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_stock_actual integer;
BEGIN
  SELECT stock_actual
    INTO v_stock_actual
    FROM lotes_productos
   WHERE id = NEW.lote_id
     FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'El lote % no existe.', NEW.lote_id;
  END IF;

  IF v_stock_actual < NEW.cantidad THEN
    RAISE EXCEPTION 'Stock insuficiente para el lote (disponible: %, solicitado: %).', v_stock_actual, NEW.cantidad;
  END IF;

  UPDATE lotes_productos
     SET stock_actual = stock_actual - NEW.cantidad
   WHERE id = NEW.lote_id;

  IF NEW.ruta_id IS NOT NULL THEN
    UPDATE rutas_transporte
       SET carga_actual_sacos = carga_actual_sacos + NEW.cantidad
     WHERE id = NEW.ruta_id;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_descontar_stock_pedido ON pedidos;
CREATE TRIGGER trg_descontar_stock_pedido
  BEFORE INSERT ON pedidos
  FOR EACH ROW
  EXECUTE FUNCTION fn_descontar_stock_pedido();

-- Politicas permisivas para entorno demo/hackathon (ajustar en produccion)
ALTER TABLE usuarios ENABLE ROW LEVEL SECURITY;
ALTER TABLE lotes_productos ENABLE ROW LEVEL SECURITY;
ALTER TABLE rutas_transporte ENABLE ROW LEVEL SECURITY;
ALTER TABLE pedidos ENABLE ROW LEVEL SECURITY;
ALTER TABLE eventos_trazabilidad ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Acceso demo usuarios" ON usuarios;
CREATE POLICY "Acceso demo usuarios" ON usuarios FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Acceso demo lotes" ON lotes_productos;
CREATE POLICY "Acceso demo lotes" ON lotes_productos FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Acceso demo rutas" ON rutas_transporte;
CREATE POLICY "Acceso demo rutas" ON rutas_transporte FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Acceso demo pedidos" ON pedidos;
CREATE POLICY "Acceso demo pedidos" ON pedidos FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Acceso demo eventos" ON eventos_trazabilidad;
CREATE POLICY "Acceso demo eventos" ON eventos_trazabilidad FOR ALL USING (true) WITH CHECK (true);

-- Datos semilla iniciales: Compradores mayoristas en Huancayo
INSERT INTO usuarios (documento, nombre, rol, telefono)
VALUES
  ('20486123451', 'Comercializadora Mayorista El Tambo S.A.C.', 'COMPRADOR', '51964112233'),
  ('20601987654', 'Acopio Agricola Huancayo Centro E.I.R.L.', 'COMPRADOR', '51964223344'),
  ('10428954321', 'Mercado Modelo Raez Patino - Puesto 18', 'COMPRADOR', '51964334455')
ON CONFLICT (documento) DO NOTHING;

-- Datos semilla iniciales: Rutas de transporte del Valle del Mantaro
INSERT INTO rutas_transporte (corredor, origen, destino, vehiculo, capacidad_sacos, carga_actual_sacos, costo_flete)
SELECT * FROM (
  VALUES
    ('Corredor Norte: Jauja - Concepcion - Huancayo', 'Jauja / Concepcion', 'Mercado Mayorista de Huancayo', 'Camion Fuso Canter 5T', 120, 35, 380.00),
    ('Corredor Margen Derecha: Mito - Orcotuna - Sicaya', 'Mito / Orcotuna / Sicaya', 'Mercado Mayorista de Huancayo', 'Camion Isuzu NPR 4T', 100, 20, 290.00),
    ('Corredor Sur: Sapallanga - Pucara - Huancayo', 'Sapallanga / Pucara', 'Mercado Mayorista de Huancayo', 'Camioneta Baranda 3T', 80, 15, 220.00),
    ('Corredor Chupaca: Chupaca - Pilcomayo - Huancayo', 'Chupaca / Pilcomayo', 'Mercado Mayorista de Huancayo', 'Camion Hino Dutro 4.5T', 110, 42, 260.00)
) AS seed(corredor, origen, destino, vehiculo, capacidad_sacos, carga_actual_sacos, costo_flete)
WHERE NOT EXISTS (SELECT 1 FROM rutas_transporte);

-- Transportistas demo (solo completa las rutas que aun no tienen transportista)
UPDATE rutas_transporte SET transportista_nombre = 'Hugo Quispe Marcos', transportista_documento = '20458731', transportista_telefono = '964551201'
 WHERE transportista_nombre IS NULL AND corredor ILIKE '%Jauja%';
UPDATE rutas_transporte SET transportista_nombre = 'Rosa Huaman Carhuamaca', transportista_documento = '41205587', transportista_telefono = '964551202'
 WHERE transportista_nombre IS NULL AND corredor ILIKE '%Mito%';
UPDATE rutas_transporte SET transportista_nombre = 'Elias Ccora Yauri', transportista_documento = '43187762', transportista_telefono = '964551203'
 WHERE transportista_nombre IS NULL AND corredor ILIKE '%Sapallanga%';
UPDATE rutas_transporte SET transportista_nombre = 'Marlene Ticse Poma', transportista_documento = '40876219', transportista_telefono = '964551204'
 WHERE transportista_nombre IS NULL AND corredor ILIKE '%Chupaca%';
