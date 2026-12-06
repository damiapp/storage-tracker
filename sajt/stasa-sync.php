<?php
/*
 * Stasa Magacin: dnevni uvoz proizvoda sa sajta stasa.rs.
 *
 * Radi na istom serveru kao sajt (SkyHosting cPanel) i pokreće ga Cron Job jednom dnevno.
 * Bazu sajta čita lokalno, sa podacima iz wp-config.php, pa nije potreban
 * "Remote Database Access" i baza sajta ostaje zatvorena za spoljni svet.
 * Čita samo proizvode (naziv, šifra, kategorija, stanje, cena). Porudžbine, kupce i korisnike ne dira.
 * Šalje spisak u Stasa Magacin bazu (Supabase), gde ga program poredi sa kolonom Magacin.
 *
 * Pokretanje:  php stasa-sync.php            (pročita i pošalje)
 *              php stasa-sync.php --proba    (samo pročita i ispiše koliko je našao, ništa ne šalje)
 */

if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }   // nikad preko weba

$dir = __DIR__;
$cfgFile = $dir . '/stasa-sync-config.php';
if (!is_file($cfgFile)) fail("Nema fajla $cfgFile (podešavanja).");
$cfg = require $cfgFile;
$dry = in_array('--proba', $argv, true);

/* ---------- 1. podaci za bazu iz wp-config.php ---------- */
$wpConfig = $cfg['wp_config'] ?? '';
if (!is_file($wpConfig)) fail("Ne nalazim wp-config.php na putanji: $wpConfig");
$src = file_get_contents($wpConfig);
$db = [];
foreach (['DB_NAME', 'DB_USER', 'DB_PASSWORD', 'DB_HOST'] as $k) {
    if (!preg_match("/define\\(\\s*['\"]" . $k . "['\"]\\s*,\\s*(['\"])(.*?)\\1\\s*\\)/s", $src, $m)) fail("U wp-config.php nema $k.");
    $db[$k] = stripcslashes($m[2]);
}
$prefix = preg_match('/\$table_prefix\s*=\s*([\'"])(\w+)\1/', $src, $m) ? $m[2] : 'wp_';

$host = $db['DB_HOST']; $port = null; $socket = null;
if (preg_match('/^(.*):(\d+)$/', $host, $m)) { $host = $m[1]; $port = (int)$m[2]; }
elseif (preg_match('/^(.*):(\/.+)$/', $host, $m)) { $host = $m[1]; $socket = $m[2]; }

mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);
try {
    $my = new mysqli($host, $db['DB_USER'], $db['DB_PASSWORD'], $db['DB_NAME'], $port ?? 3306, $socket);
    $my->set_charset('utf8mb4');
} catch (Throwable $e) {
    fail('Ne mogu da se povežem na bazu sajta: ' . $e->getMessage());
}

/* ---------- 2. proizvodi i varijacije ---------- */
$P = $prefix;
$sql = "
SELECT p.ID, p.post_type, p.post_parent, p.post_status, p.post_title,
  MAX(CASE WHEN m.meta_key='_sku' THEN m.meta_value END) sku,
  MAX(CASE WHEN m.meta_key='_manage_stock' THEN m.meta_value END) manage_stock,
  MAX(CASE WHEN m.meta_key='_stock' THEN m.meta_value END) stock,
  MAX(CASE WHEN m.meta_key='_stock_status' THEN m.meta_value END) stock_status,
  MAX(CASE WHEN m.meta_key='_price' THEN m.meta_value END) price,
  MAX(CASE WHEN m.meta_key='_regular_price' THEN m.meta_value END) regular_price
FROM {$P}posts p
LEFT JOIN {$P}postmeta m ON m.post_id = p.ID
  AND m.meta_key IN ('_sku','_manage_stock','_stock','_stock_status','_price','_regular_price')
LEFT JOIN {$P}posts par ON par.ID = p.post_parent AND p.post_type = 'product_variation'
WHERE p.post_type IN ('product','product_variation')
  AND p.post_status IN ('publish','private','draft')
  AND (p.post_type = 'product' OR par.post_status IN ('publish','private','draft'))
GROUP BY p.ID";
$rows = $my->query($sql)->fetch_all(MYSQLI_ASSOC);

// Kategorije proizvoda (varijacija nasleđuje kategorije glavnog proizvoda)
$cats = [];
$res = $my->query("
SELECT r.object_id, t.name FROM {$P}term_relationships r
JOIN {$P}term_taxonomy tt ON tt.term_taxonomy_id = r.term_taxonomy_id AND tt.taxonomy = 'product_cat'
JOIN {$P}terms t ON t.term_id = tt.term_id");
while ($c = $res->fetch_assoc()) $cats[$c['object_id']][] = html_entity_decode($c['name'], ENT_QUOTES, 'UTF-8');
$my->close();

// Glavni proizvod koji ima varijacije je samo "omot": stanje i cena su na varijacijama.
$hasChildren = [];
foreach ($rows as $r) if ($r['post_type'] === 'product_variation') $hasChildren[$r['post_parent']] = true;

$out = [];
$managed = 0;
foreach ($rows as $r) {
    if ($r['post_type'] === 'product' && isset($hasChildren[$r['ID']])) continue;
    $isVar = $r['post_type'] === 'product_variation';
    $isManaged = $r['manage_stock'] === 'yes' && $r['stock'] !== null && $r['stock'] !== '';
    if ($isManaged) $managed++;
    $catOf = $isVar ? $r['post_parent'] : $r['ID'];
    $out[] = [
        'wc_id' => (int)$r['ID'],
        'parent_id' => $isVar ? (int)$r['post_parent'] : null,
        'name' => trim(html_entity_decode($r['post_title'], ENT_QUOTES, 'UTF-8')),
        'sku' => trim((string)$r['sku']),
        'cat' => implode(', ', $cats[$catOf] ?? []),
        'status' => $r['post_status'],
        'managed' => $isManaged,
        'qty' => $isManaged ? (int)round((float)$r['stock']) : null,
        'stock_status' => (string)$r['stock_status'],
        'price' => is_numeric($r['price']) ? (float)$r['price'] : null,
        'regular_price' => is_numeric($r['regular_price']) ? (float)$r['regular_price'] : null,
    ];
}

say(count($out) . ' proizvoda sa sajta, od toga ' . $managed . ' sa praćenjem količine.');
if (!count($out)) fail('Nijedan proizvod nije pročitan, ništa ne šaljem.');
if ($dry) { say('Proba: ništa nije poslato.'); exit(0); }

/* ---------- 3. slanje u Stasa Magacin bazu ---------- */
$url = rtrim($cfg['supabase_url'], '/');
$key = $cfg['supabase_key'];
$login = http('POST', "$url/auth/v1/token?grant_type=password", $key, null,
    ['email' => $cfg['email'], 'password' => $cfg['password']]);
if (empty($login['access_token'])) fail('Prijava naloga sajt nije uspela.');

$n = http('POST', "$url/rest/v1/rpc/site_push", $key, $login['access_token'],
    ['p_rows' => $out, 'p_source' => 'stasa.rs cron ' . gethostname()]);
say("Poslato. U bazi je sada $n proizvoda sa sajta.");
exit(0);

/* ---------- pomoćno ---------- */
function http($method, $url, $key, $token, $body)
{
    $ch = curl_init($url);
    $h = ['apikey: ' . $key, 'Content-Type: application/json'];
    if ($token) $h[] = 'Authorization: Bearer ' . $token;
    curl_setopt_array($ch, [
        CURLOPT_CUSTOMREQUEST => $method,
        CURLOPT_HTTPHEADER => $h,
        CURLOPT_POSTFIELDS => json_encode($body, JSON_UNESCAPED_UNICODE),
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 120,
        CURLOPT_CONNECTTIMEOUT => 20,
    ]);
    $text = curl_exec($ch);
    $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $err = curl_error($ch);
    curl_close($ch);
    if ($text === false) fail("Veza ka bazi nije uspela: $err");
    $data = json_decode($text, true);
    if ($code >= 300) fail("Baza je odbila zahtev ($code): " . ($data['message'] ?? $data['error_description'] ?? $data['msg'] ?? $text));
    return $data;
}
function say($s) { fwrite(STDOUT, date('Y-m-d H:i:s') . ' ' . $s . PHP_EOL); }
function fail($s) { fwrite(STDERR, date('Y-m-d H:i:s') . ' GREŠKA: ' . $s . PHP_EOL); exit(1); }
