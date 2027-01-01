<?php
declare(strict_types=1);

ini_set('display_errors', '0');
define('PLANNER_BOOTSTRAP', true);
require __DIR__ . '/validation.php';
require __DIR__ . '/push.php';
require __DIR__ . '/ai.php';
require __DIR__ . '/profile.php';

header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: no-referrer');
header('Content-Type: application/json; charset=utf-8');

function respond(int $status, array $body): never {
    http_response_code($status);
    echo json_encode($body, JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
    exit;
}
function config(string $key, string $default = ''): string {
    static $private = null;
    if ($private === null) {
        $file = getenv('PLANNER_CONFIG_FILE') ?: dirname(($_SERVER['DOCUMENT_ROOT'] ?? '') ?: __DIR__) . '/planner-config.php';
        // Cron has no document root, so look upwards for the same file.
        for ($dir = __DIR__; defined('PLANNER_CRON') && !is_file($file) && $dir !== dirname($dir); $dir = dirname($dir)) $file = dirname($dir) . '/planner-config.php';
        $private = is_file($file) ? require $file : [];
        if (!is_array($private)) $private = [];
    }
    $env = getenv($key);
    return $env !== false ? $env : (string)($private[$key] ?? $default);
}
function randomToken(): string { return bin2hex(random_bytes(32)); }
function token(mixed $value): bool { return is_string($value) && preg_match('/^[a-f0-9]{64}$/D', $value) === 1; }
function base64url(string $value): string { return rtrim(strtr(base64_encode($value), '+/', '-_'), '='); }
function secureUrl(string $url): bool {
    $parts = parse_url($url);
    return is_array($parts) && !isset($parts['user']) && !isset($parts['pass']) && !isset($parts['fragment']) &&
        (($parts['scheme'] ?? '') === 'https' || (($parts['scheme'] ?? '') === 'http' && in_array($parts['host'] ?? '', ['localhost', '127.0.0.1', '[::1]'], true))) &&
        !empty($parts['host']);
}
function jsonInput(int $limit = 4096): array {
    if ((int)($_SERVER['CONTENT_LENGTH'] ?? 0) > $limit) respond(413, ['error' => 'Request too large']);
    $raw = file_get_contents('php://input', false, null, 0, $limit + 1);
    if ($raw === false || strlen($raw) > $limit) respond(413, ['error' => 'Request too large']);
    try { $data = json_decode($raw, true, 64, JSON_THROW_ON_ERROR); }
    catch (JsonException) { respond(400, ['error' => 'Invalid JSON']); }
    if (!is_array($data)) respond(400, ['error' => 'Invalid JSON object']);
    return $data;
}

final class FileDatabase {
    private string $root;
    public function __construct(private string $secret) {
        $dir = config('PLANNER_STORAGE');
        if ($dir === '' || !str_starts_with($dir, DIRECTORY_SEPARATOR)) respond(503, ['error' => 'Private database path required']);
        if (!is_dir($dir) && !@mkdir($dir, 0700, true) && !is_dir($dir)) respond(503, ['error' => 'Storage unavailable']);
        $resolved = realpath($dir);
        $docroot = realpath(($_SERVER['DOCUMENT_ROOT'] ?? '') ?: __DIR__);
        $public = realpath(__DIR__);
        if ($resolved === false || $docroot === false || $public === false ||
            $resolved === $docroot || str_starts_with($resolved, $docroot . DIRECTORY_SEPARATOR) ||
            $resolved === $public || str_starts_with($resolved, $public . DIRECTORY_SEPARATOR)) {
            respond(503, ['error' => 'Database must be outside the document root']);
        }
        $this->root = $resolved;
    }
    private function folder(string $table): string {
        if (!in_array($table, ['users', 'planners', 'sessions', 'oauth_states', 'oauth_codes', 'devices', 'ai_usage', 'system', 'profiles', 'usernames'], true)) throw new LogicException('Invalid table');
        $dir = $this->root . DIRECTORY_SEPARATOR . $table;
        if (!is_dir($dir) && !@mkdir($dir, 0700, true) && !is_dir($dir)) respond(503, ['error' => 'Storage unavailable']);
        return $dir;
    }
    private function path(string $table, string $key): string {
        return $this->folder($table) . DIRECTORY_SEPARATOR . hash_hmac('sha256', $table . ':' . $key, $this->secret) . '.json';
    }
    public function read(string $table, string $key): ?array {
        $path = $this->path($table, $key);
        if (!is_file($path)) return null;
        $raw = @file_get_contents($path, false, null, 0, MAX_BYTES + 1);
        if ($raw === false || strlen($raw) > MAX_BYTES) respond(500, ['error' => 'Could not read record']);
        try { $record = json_decode($raw, true, 64, JSON_THROW_ON_ERROR); }
        catch (JsonException) { respond(500, ['error' => 'Could not read record']); }
        if (!is_array($record)) respond(500, ['error' => 'Could not read record']);
        return $record;
    }
    public function write(string $table, string $key, array $record): void {
        $path = $this->path($table, $key);
        $raw = json_encode($record, JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
        if (strlen($raw) > MAX_BYTES) respond(413, ['error' => 'Record too large']);
        $tmp = tempnam(dirname($path), '.record-');
        if ($tmp === false) respond(500, ['error' => 'Could not save record']);
        chmod($tmp, 0600);
        if (file_put_contents($tmp, $raw, LOCK_EX) !== strlen($raw) || !rename($tmp, $path)) {
            @unlink($tmp);
            respond(500, ['error' => 'Could not save record']);
        }
    }
    /** Read, change and save one record while holding its lock. Returning null saves nothing. */
    public function update(string $table, string $key, callable $change): ?array {
        $lock = @fopen($this->path($table, $key) . '.lock', 'c');
        if ($lock === false || !flock($lock, LOCK_EX)) respond(500, ['error' => 'Could not save record']);
        try {
            $before = $this->read($table, $key);
            $after = $change($before);
            if ($after !== null && $after !== $before) $this->write($table, $key, $after);
            return $after;
        } finally { fclose($lock); }
    }
    public function all(string $table): array {
        $records = [];
        foreach (glob($this->folder($table) . DIRECTORY_SEPARATOR . '*.json') ?: [] as $file) {
            $record = json_decode((string)@file_get_contents($file), true);
            if (is_array($record)) $records[] = $record;
        }
        return $records;
    }
    public function delete(string $table, string $key): void { $path = $this->path($table, $key); if (is_file($path) && !@unlink($path)) respond(500, ['error' => 'Could not delete record']); }
    // Atomic rename claims a one-time record; concurrent callbacks cannot redeem it twice.
    public function consume(string $table, string $key): ?array {
        $path = $this->path($table, $key);
        $claimed = $path . '.' . randomToken() . '.used';
        if (!@rename($path, $claimed)) return null;
        try {
            $raw = @file_get_contents($claimed, false, null, 0, 8193);
            $record = $raw !== false && strlen($raw) <= 8192 ? json_decode($raw, true) : null;
            return is_array($record) && ($record['expires'] ?? 0) > time() ? $record : null;
        } finally { @unlink($claimed); }
    }
    public function cleanup(): void {
        // Limit work per request. A cron job can also remove expired transient records.
        foreach (['oauth_states', 'oauth_codes', 'sessions'] as $table) {
            $seen = 0;
            foreach (new DirectoryIterator($this->folder($table)) as $file) {
                if ($file->isDot() || !$file->isFile() || ++$seen > 250) { if ($seen > 250) break; continue; }
                $maxAge = $table === 'sessions' ? 2592000 : 900;
                if ($file->getMTime() < time() - $maxAge) @unlink($file->getPathname());
            }
        }
    }
}

function googleRequest(string $url, ?array $post = null, ?string $accessToken = null): array {
    if (!function_exists('curl_init')) throw new RuntimeException('PHP cURL extension required');
    $ch = curl_init($url);
    $headers = ['Accept: application/json'];
    if ($accessToken !== null) $headers[] = 'Authorization: Bearer ' . $accessToken;
    if ($post !== null) $headers[] = 'Content-Type: application/x-www-form-urlencoded';
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true, CURLOPT_CONNECTTIMEOUT => 8, CURLOPT_TIMEOUT => 15,
        CURLOPT_FOLLOWLOCATION => false, CURLOPT_PROTOCOLS => CURLPROTO_HTTPS, CURLOPT_HTTPHEADER => $headers,
        CURLOPT_SSL_VERIFYPEER => true, CURLOPT_SSL_VERIFYHOST => 2,
    ]);
    if ($post !== null) curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_POSTFIELDS => http_build_query($post)]);
    $response = curl_exec($ch);
    $status = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    if (!is_string($response) || $status !== 200 || strlen($response) > 65536) throw new RuntimeException('Google request failed');
    $data = json_decode($response, true, 32, JSON_THROW_ON_ERROR);
    if (!is_array($data)) throw new RuntimeException('Google response invalid');
    return $data;
}
function webRedirect(string $web, array $fragment): never {
    header('Location: ' . $web . '#' . http_build_query($fragment, '', '&', PHP_QUERY_RFC3986), true, 303);
    exit;
}
function requireMethod(string $expected): void {
    if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== $expected) { header('Allow: ' . $expected); respond(405, ['error' => 'Method not allowed']); }
}
function authToken(): string {
    $header = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
    if (!preg_match('/^Bearer ([a-f0-9]{64})$/D', $header, $match)) respond(401, ['error' => 'Sign in with Google first']);
    return $match[1];
}
function requireSession(FileDatabase $db, string $token): array {
    $session = $db->read('sessions', $token);
    if (!$session || ($session['expires'] ?? 0) <= time() || !is_string($session['user'] ?? null)) respond(401, ['error' => 'Session expired']);
    $user = $db->read('users', $session['user']);
    if (!$user) respond(401, ['error' => 'Account not found']);
    return $user;
}

$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
$allowed = array_map('trim', explode(',', config('PLANNER_ORIGINS', 'http://localhost:3000')));
if ($origin !== '') {
    if (!in_array($origin, $allowed, true)) respond(403, ['error' => 'Origin not allowed']);
    header('Vary: Origin'); header('Access-Control-Allow-Origin: ' . $origin);
    header('Access-Control-Allow-Methods: GET, PUT, POST, OPTIONS');
    header('Access-Control-Allow-Headers: Authorization, Content-Type');
}
if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'OPTIONS') { http_response_code(204); exit; }
$secret = config('PLANNER_SERVER_SECRET');
if (strlen($secret) < 32) respond(503, ['error' => 'Server configuration required']);
$db = new FileDatabase($secret);
if (random_int(1, 50) === 1) $db->cleanup();

if (defined('PLANNER_CRON')) {
    $running = fopen(sys_get_temp_dir() . '/planner-cron-' . hash('sha256', $secret) . '.lock', 'c');
    if ($running === false || !flock($running, LOCK_EX | LOCK_NB)) exit;
    $result = sendDueReminders($db);
    // cPanel emails whatever cron prints, so stay quiet unless something failed.
    if ($result['failed'] > 0) echo 'Reminders not delivered: ' . $result['failed'] . PHP_EOL;
    exit;
}

$action = defined('PLANNER_CALLBACK') ? 'callback' : ($_GET['action'] ?? 'planner');
$web = config('PLANNER_WEB_URL', 'http://localhost:3000/');
$client = config('GOOGLE_CLIENT_ID');
$clientSecret = config('GOOGLE_CLIENT_SECRET');
$redirectUri = config('GOOGLE_REDIRECT_URI');
if (in_array($action, ['start', 'callback'], true) && (!$client || !$clientSecret || !secureUrl($redirectUri) || !secureUrl($web) || str_contains($web, '?'))) {
    respond(503, ['error' => 'Google OAuth is not configured']);
}

try {
    switch ($action) {
        case 'start':
            requireMethod('POST');
            $body = jsonInput();
            $challenge = $body['challenge'] ?? null;
            if (!is_string($challenge) || !preg_match('/^[A-Za-z0-9_-]{43}$/D', $challenge)) respond(400, ['error' => 'Invalid browser challenge']);
            $state = randomToken();
            $verifier = randomToken();
            $db->write('oauth_states', $state, ['challenge' => $challenge, 'verifier' => $verifier, 'expires' => time() + 600]);
            $url = 'https://accounts.google.com/o/oauth2/v2/auth?' . http_build_query([
                'client_id' => $client, 'redirect_uri' => $redirectUri, 'response_type' => 'code',
                'scope' => 'openid email profile', 'state' => $state, 'prompt' => 'select_account',
                'code_challenge' => base64url(hash('sha256', $verifier, true)), 'code_challenge_method' => 'S256',
            ], '', '&', PHP_QUERY_RFC3986);
            respond(200, ['url' => $url]);
        case 'callback':
            requireMethod('GET');
            $state = $_GET['state'] ?? null;
            if (!token($state)) webRedirect($web, ['planner_error' => 'invalid_state']);
            $pending = $db->consume('oauth_states', $state);
            if (!$pending) webRedirect($web, ['planner_error' => 'expired_state']);
            $code = $_GET['code'] ?? null;
            if (isset($_GET['error']) || !is_string($code) || strlen($code) > 4096 || $code === '') webRedirect($web, ['planner_error' => 'cancelled']);
            try {
                $tokens = googleRequest('https://oauth2.googleapis.com/token', [
                    'code' => $code, 'client_id' => $client, 'client_secret' => $clientSecret,
                    'redirect_uri' => $redirectUri, 'grant_type' => 'authorization_code', 'code_verifier' => $pending['verifier'],
                ]);
                if (!is_string($tokens['access_token'] ?? null) || str_contains($tokens['access_token'], "\r") || str_contains($tokens['access_token'], "\n")) throw new RuntimeException('Missing token');
                // Fetch the profile directly with the access token obtained for our OAuth client.
                $profile = googleRequest('https://openidconnect.googleapis.com/v1/userinfo', null, $tokens['access_token']);
                if (!is_string($profile['sub'] ?? null) || $profile['sub'] === '' || !is_string($profile['email'] ?? null) || ($profile['email_verified'] ?? false) !== true) throw new RuntimeException('Unverified Google account');
                $userId = hash('sha256', 'google:' . $profile['sub']);
                $user = ['id' => $userId, 'email' => $profile['email'], 'name' => is_string($profile['name'] ?? null) ? $profile['name'] : $profile['email']];
                $db->write('users', $userId, $user);
                $exchange = randomToken();
                $db->write('oauth_codes', $exchange, ['user' => $userId, 'challenge' => $pending['challenge'], 'expires' => time() + 120]);
                // Only a short-lived, browser-bound, one-use code is returned, never a Google or session token.
                webRedirect($web, ['planner_code' => $exchange]);
            } catch (Throwable $e) { webRedirect($web, ['planner_error' => 'google_failed']); }
        case 'exchange':
            requireMethod('POST');
            $body = jsonInput();
            if (!token($body['code'] ?? null) || !token($body['verifier'] ?? null)) respond(400, ['error' => 'Invalid exchange']);
            $record = $db->read('oauth_codes', $body['code']);
            $challenge = base64url(hash('sha256', $body['verifier'], true));
            if (!$record || ($record['expires'] ?? 0) <= time() || !hash_equals($record['challenge'], $challenge)) respond(401, ['error' => 'Sign-in code expired or invalid']);
            $record = $db->consume('oauth_codes', $body['code']);
            if (!$record) respond(401, ['error' => 'Sign-in code already used']);
            $session = randomToken();
            $db->write('sessions', $session, ['user' => $record['user'], 'expires' => time() + 2592000]);
            respond(200, ['session' => $session, 'user' => $db->read('users', $record['user'])]);
        case 'me':
            requireMethod('GET');
            respond(200, ['user' => requireSession($db, authToken())]);
        case 'logout':
            requireMethod('POST');
            $db->delete('sessions', authToken());
            respond(200, ['signedOut' => true]);
        case 'planner':
            $user = requireSession($db, authToken());
            $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
            if ($method === 'GET') {
                $plan = $db->read('planners', $user['id']);
                if ($plan === null) respond(404, ['error' => 'No backup yet']);
                if ($plan['settings'] === []) $plan['settings'] = (object)[];
                respond(200, $plan);
            }
            if ($method === 'PUT') {
                $plan = jsonInput(MAX_BYTES);
                if (!validPlanner($plan)) respond(422, ['error' => 'Invalid planner backup']);
                // JSON decoding uses associative arrays. Preserve settings as an object when empty.
                if ($plan['settings'] === []) $plan['settings'] = (object)[];
                $db->write('planners', $user['id'], $plan);
                respond(200, ['saved' => true]);
            }
            header('Allow: GET, PUT'); respond(405, ['error' => 'Method not allowed']);
        case 'push':
            $user = requireSession($db, authToken());
            $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
            if ($method === 'PUT') saveDevice($db, $user, jsonInput(262144));
            elseif ($method !== 'GET') { header('Allow: GET, PUT'); respond(405, ['error' => 'Method not allowed']); }
            $cron = $db->read('system', 'cron');
            respond(200, ['key' => base64url(rawPublicKey(vapidKey($db))), 'running' => $cron !== null && $cron['at'] > time() - 900]);
        case 'push-remove':
            requireMethod('POST');
            $user = requireSession($db, authToken());
            $endpoint = jsonInput()['endpoint'] ?? null;
            if (is_string($endpoint) && ($db->read('devices', $endpoint)['user'] ?? null) === $user['id']) $db->delete('devices', $endpoint);
            respond(200, ['removed' => true]);
        case 'push-test':
            requireMethod('POST');
            $user = requireSession($db, authToken());
            $device = $db->read('devices', (string)(jsonInput()['endpoint'] ?? ''));
            if (!$device || $device['user'] !== $user['id']) respond(404, ['error' => 'Turn on notifications first']);
            $status = sendPush($db, $device, ['title' => '2027 Planner', 'body' => 'Notifications are working.', 'tag' => 'test', 'date' => null]);
            if (!delivered($status)) respond(502, ['error' => 'The push service refused it (' . $status . ')']);
            respond(200, ['sent' => true]);
        case 'public':
            requireMethod('GET');
            respond(200, readPublicPage($db, $_GET['username'] ?? null));
        case 'page':
            $user = requireSession($db, authToken());
            $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
            if ($method === 'GET') respond(200, ['page' => ownerView($db->read('profiles', $user['id']))]);
            if ($method === 'PUT') respond(200, ['page' => ownerView(savePage($db, $user, jsonInput(1048576)))]);
            header('Allow: GET, PUT'); respond(405, ['error' => 'Method not allowed']);
        case 'page-remove':
            requireMethod('POST');
            removePage($db, requireSession($db, authToken()));
            respond(200, ['removed' => true]);
        case 'plan':
            requireMethod('POST');
            $user = requireSession($db, authToken());
            planChat($db, $user, jsonInput(65536));
        default: respond(404, ['error' => 'Unknown endpoint']);
    }
} catch (Throwable $e) {
    // Do not return paths, secrets, OAuth provider responses, or tokens.
    respond(500, ['error' => 'Planner service unavailable']);
}
