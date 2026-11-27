<?php
/**
 * ============================================================
 * SMARTLINK GLOBAL — send-mail.php
 * ------------------------------------------------------------
 * Réception sécurisée des formulaires du site.
 *
 * Fonctionnement :
 *   1. Refuse tout ce qui n'est pas POST JSON.
 *   2. Vérifie l'origine (anti-CSRF léger).
 *   3. Valide les champs (email, téléphone malien, longueurs).
 *   4. Filtre le spam (honeypot, timestamp, User-Agent).
 *   5. Envoie un email formaté à l'adresse de contact.
 *   6. Répond en JSON.
 *
 * Configuration : modifie les constantes ci-dessous.
 * ============================================================ */

declare(strict_types=1);

// -------- CONFIGURATION --------
const RECIPIENT_EMAIL   = 'hermann.mounkoro@smartlinkglobal.net';
const RECIPIENT_NAME    = 'SmartLink Global';
const SENDER_EMAIL      = 'no-reply@smartlinkglobal.net';
const SENDER_NAME       = 'Site SmartLink Global';
const SITE_NAME         = 'SmartLink Global';
const SITE_URL          = 'https://www.smartlinkglobal.net';
const ALLOWED_ORIGIN    = 'https://www.smartlinkglobal.net';

const LIMITS = [
    'name'    => 80,
    'email'   => 120,
    'phone'   => 20,
    'company' => 120,
    'subject' => 150,
    'message' => 2000,
];

const PHONE_MALI_RE = '/^\+223[0-9]{8}$/';
const EMAIL_RE      = '/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/';

// -------- EN-TÊTES --------
header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: strict-origin-when-cross-origin');
header('Cache-Control: no-store');

// -------- FONCTIONS --------
function respond(int $code, array $data): void
{
    http_response_code($code);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function clean(string $value, int $max): string
{
    $value = preg_replace('/[\x00-\x1F\x7F]/u', '', $value) ?? '';
    $value = trim($value);
    if (mb_strlen($value) > $max) {
        $value = mb_substr($value, 0, $max);
    }
    return $value;
}

function normalize_phone(string $raw): string
{
    $s = preg_replace('/[^0-9+]/', '', $raw) ?? '';
    if (str_starts_with($s, '00223')) {
        $s = '+' . substr($s, 2);
    }
    if (!str_starts_with($s, '+223') && preg_match('/^[0-9]{8}$/', $s)) {
        $s = '+223' . $s;
    }
    return $s;
}

// -------- 1. VÉRIFICATION DE LA MÉTHODE --------
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    respond(405, ['ok' => false, 'error' => 'Méthode non autorisée.']);
}

// -------- 2. VÉRIFICATION DE L'ORIGINE --------
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($origin !== '' && $origin !== ALLOWED_ORIGIN && !str_contains($origin, 'localhost') && !str_contains($origin, '127.0.0.1')) {
    respond(403, ['ok' => false, 'error' => 'Origine non autorisée.']);
}

// -------- 3. LECTURE ET VALIDATION DES DONNÉES --------
$raw = file_get_contents('php://input');
if ($raw === false || $raw === '') {
    respond(400, ['ok' => false, 'error' => 'Corps de requête vide.']);
}

$data = json_decode($raw, true);
if (!is_array($data)) {
    respond(400, ['ok' => false, 'error' => 'JSON invalide.']);
}

// Honeypot
if (!empty($data['website'] ?? '')) {
    respond(200, ['ok' => true]); // on fait croire au bot que c'est un succès
}

// Timestamp anti-spam (>= 2 secondes)
if (isset($data['slg_ts'])) {
    $elapsedMs = (int)(microtime(true) * 1000) - (int)$data['slg_ts'];
    if ($elapsedMs < 2000) {
        respond(200, ['ok' => true]); // trop rapide → bot, mais on n'expose pas
    }
}

// User-Agent
$userAgent = $_SERVER['HTTP_USER_AGENT'] ?? '';
if ($userAgent === '' || strlen($userAgent) < 10) {
    respond(200, ['ok' => true]);
}

// Récupération et nettoyage des champs
$name    = clean((string)($data['name']    ?? ''), LIMITS['name']);
$email   = clean((string)($data['email']   ?? ''), LIMITS['email']);
$phone   = clean((string)($data['phone']   ?? ''), LIMITS['phone']);
$company = clean((string)($data['company'] ?? ''), LIMITS['company']);
$subject = clean((string)($data['subject'] ?? ''), LIMITS['subject']);
$message = clean((string)($data['message'] ?? ''), LIMITS['message']);

// Champs libres supplémentaires (ex. devis multi-étapes)
$extra = [];
foreach ($data as $key => $value) {
    if (in_array($key, ['name','email','phone','company','subject','message','website','slg_ts'], true)) {
        continue;
    }
    if (is_string($value)) {
        $extra[$key] = clean($value, 500);
    } elseif (is_array($value)) {
        $extra[$key] = implode(', ', array_map(
            fn($v) => is_string($v) ? clean($v, 200) : '',
            $value
        ));
    }
}

// Validations
if ($name === '' || mb_strlen($name) < 2) {
    respond(422, ['ok' => false, 'error' => 'Nom invalide.']);
}
if (!preg_match(EMAIL_RE, $email)) {
    respond(422, ['ok' => false, 'error' => 'Email invalide.']);
}
$phone = normalize_phone($phone);
if (!preg_match(PHONE_MALI_RE, $phone)) {
    respond(422, ['ok' => false, 'error' => 'Téléphone invalide (format attendu : +223 78 00 00 00).']);
}
if ($message === '' || mb_strlen($message) < 10) {
    respond(422, ['ok' => false, 'error' => 'Message trop court.']);
}

// -------- 4. CONSTRUCTION DE L'EMAIL --------
$mailSubject = $subject !== ''
    ? '[Site] ' . $subject
    : '[Site] Nouvelle demande depuis ' . SITE_NAME;

$bodyLines = [
    'Nouvelle demande depuis le site ' . SITE_NAME . ' (' . SITE_URL . ')',
    '',
    'Nom       : ' . $name,
    'Email     : ' . $email,
    'Téléphone : ' . $phone,
];
if ($company !== '') {
    $bodyLines[] = 'Société   : ' . $company;
}
if ($subject !== '') {
    $bodyLines[] = 'Sujet     : ' . $subject;
}
$bodyLines[] = '';
$bodyLines[] = 'Message :';
$bodyLines[] = $message;

if (!empty($extra)) {
    $bodyLines[] = '';
    $bodyLines[] = 'Informations complémentaires :';
    foreach ($extra as $key => $value) {
        $label = ucfirst(str_replace('_', ' ', (string)$key));
        $bodyLines[] = $label . ' : ' . $value;
    }
}

$bodyLines[] = '';
$bodyLines[] = '---';
$bodyLines[] = 'Envoyé le ' . date('Y-m-d H:i:s') . ' (UTC).';
$bodyLines[] = 'IP : ' . ($_SERVER['REMOTE_ADDR'] ?? 'inconnue');

$body = implode("\r\n", $bodyLines);

// -------- 5. EN-TÊTES DU MAIL --------
$from = SENDER_EMAIL;
$fromName = SENDER_NAME;

$headers = [
    'From: ' . sprintf('%s <%s>', $fromName, $from),
    'Reply-To: ' . sprintf('%s <%s>', $name, $email),
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: 8bit',
    'MIME-Version: 1.0',
    'X-Mailer: PHP/' . phpversion(),
    'X-Originating-IP: ' . ($_SERVER['REMOTE_ADDR'] ?? ''),
];

// -------- 6. ENVOI --------
$encodedSubject = '=?UTF-8?B?' . base64_encode($mailSubject) . '?=';
$to = sprintf('%s <%s>', RECIPIENT_NAME, RECIPIENT_EMAIL);

$sent = @mail($to, $encodedSubject, $body, implode("\r\n", $headers));

if (!$sent) {
    respond(500, [
        'ok' => false,
        'error' => 'L’envoi du message a échoué. Contactez-nous directement au +223 78 80 87 87.'
    ]);
}

respond(200, ['ok' => true, 'message' => 'Votre message a bien été envoyé.']);