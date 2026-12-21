CREATE TABLE muestras (
  modo ENUM('demo','semana','simulada','vscode') NOT NULL,
  numero SMALLINT UNSIGNED NOT NULL,
  recibida TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  temperatura DECIMAL(5,2) NOT NULL,
  humedad DECIMAL(5,2) NOT NULL,
  presion DECIMAL(6,2) NOT NULL,
  PRIMARY KEY (modo,numero)
);
