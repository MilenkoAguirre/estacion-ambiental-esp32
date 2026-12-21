<?php
declare(strict_types=1);
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
function errorJson(int $status, string $mensaje): never {
    http_response_code($status);
    exit(json_encode(['error'=>$mensaje]));
}
$modo = $_GET['modo'] ?? '';
if (!in_array($modo, ['demo','semana','simulada','vscode'], true)) errorJson(400,'Modo invÃ¡lido');
$meta = $modo === 'demo' ? 288 : 1008;
try {
    $host = getenv('DB_HOST') ?: 'mysql';
    $nombre = getenv('DB_NAME') ?: 'estacion';
    $usuario = getenv('DB_USER') ?: 'estacion';
    $db = new PDO("mysql:host=$host;dbname=$nombre;charset=utf8mb4",$usuario,getenv('DB_PASSWORD'),[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);
    $db->exec("SET time_zone = '+00:00'");
    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        $key = getenv('DEVICE_KEY');
        if (!$key || !hash_equals($key,$_SERVER['HTTP_X_DEVICE_KEY'] ?? '')) errorJson(401,'Clave invÃ¡lida');
        $n = filter_input(INPUT_POST,'numero',FILTER_VALIDATE_INT);
        if (!$n || $n < 1 || $n > $meta) errorJson(400,'NÃºmero invÃ¡lido');
        $values = [];
        foreach (['temperatura'=>[-40,80],'humedad'=>[0,100],'presion'=>[300,1100]] as $field=>[$min,$max]) {
            $v = filter_input(INPUT_POST,$field,FILTER_VALIDATE_FLOAT);
            if (!is_float($v) || $v<$min || $v>$max) errorJson(400,'Valor invÃ¡lido');
            $values[]=$v;
        }
        $q=$db->prepare('INSERT INTO muestras(modo,numero,temperatura,humedad,presion) VALUES (?,?,?,?,?) ON DUPLICATE KEY UPDATE numero=muestras.numero');
        $q->execute([$modo,$n,...$values]);
        echo json_encode(['confirmada'=>$n]);
    } elseif ($_SERVER['REQUEST_METHOD'] === 'GET') {
        $q=$db->prepare('SELECT numero, UNIX_TIMESTAMP(recibida) AS utc, temperatura,humedad,presion FROM muestras WHERE modo=? ORDER BY numero');
        $q->execute([$modo]);
        $rows=$q->fetchAll(PDO::FETCH_ASSOC);
        $last=$rows ? end($rows) : null;
        if (isset($_GET['siguiente'])) {
            header('Content-Type: text/plain');
            // En modo semanal el reloj del servidor evita duplicar intervalos al reiniciar.
            $next=$last ? (int)$last['numero']+1 : 1;
            $periodo=['semana'=>180,'simulada'=>10,'demo'=>0,'vscode'=>3][$modo];
            $espera=$last ? max(0,$periodo-(time()-(int)$last['utc'])) : 0;
            echo "$next $espera";
        } else {
            echo json_encode(['meta'=>$meta,'muestras'=>$rows],JSON_NUMERIC_CHECK);
        }
    } else errorJson(405,'MÃ©todo invÃ¡lido');
} catch (PDOException $e) { errorJson(503,'Base de datos no disponible'); }
