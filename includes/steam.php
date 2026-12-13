<?php
/**
 * Import rapide d'une fiche de jeu depuis l'API publique Steam Store.
 */

if (basename($_SERVER['PHP_SELF'] ?? '') === 'steam.php') {
    http_response_code(403);
    exit('Accès interdit.');
}

/**
 * Extrait l'AppID Steam depuis une URL store.steampowered.com ou un identifiant numérique.
 */
function extract_steam_app_id(string $rawInput): ?string
{
    $trimmed = trim($rawInput);
    if ($trimmed === '') {
        return null;
    }
    if (preg_match('/^\d{1,10}$/', $trimmed) === 1) {
        return $trimmed;
    }
    if (preg_match('#(?:store\.steampowered\.com/app/|/steam/apps/)(\d{1,10})#i', $trimmed, $m) === 1) {
        return $m[1];
    }
    return null;
}

/**
 * Effectue une requête HTTP GET légère (cURL prioritaire, sinon fopen) avec timeout court.
 *
 * @return array{ok:bool, body?:string, error?:string}
 */
function steam_http_get(string $url): array
{
    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        if ($ch !== false) {
            curl_setopt_array($ch, [
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_FOLLOWLOCATION => true,
                CURLOPT_MAXREDIRS      => 3,
                CURLOPT_CONNECTTIMEOUT => 4,
                CURLOPT_TIMEOUT        => 6,
                CURLOPT_SSL_VERIFYPEER => true,
                CURLOPT_USERAGENT      => 'GamesIdeas/1.0 (+https://github.com/Ulyxx3/games_ideas)',
                CURLOPT_HTTPHEADER     => ['Accept: application/json', 'Accept-Language: fr-FR,fr;q=0.9,en;q=0.5'],
            ]);
            $body = curl_exec($ch);
            $code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
            $curlErr = curl_error($ch);
            unset($ch);

            if (is_string($body) && $body !== '' && $code >= 200 && $code < 400) {
                return ['ok' => true, 'body' => $body];
            }
            return [
                'ok'    => false,
                'error' => $curlErr !== '' ? $curlErr : ('HTTP ' . $code),
            ];
        }
    }

    $allowFopen = filter_var(ini_get('allow_url_fopen'), FILTER_VALIDATE_BOOLEAN);
    if ($allowFopen) {
        $ctx = stream_context_create([
            'http' => [
                'method'        => 'GET',
                'timeout'       => 6,
                'ignore_errors' => true,
                'header'        => "User-Agent: GamesIdeas/1.0\r\nAccept: application/json\r\n",
            ],
        ]);
        $body = @file_get_contents($url, false, $ctx);
        if (is_string($body) && $body !== '') {
            return ['ok' => true, 'body' => $body];
        }
        return ['ok' => false, 'error' => 'Requête HTTP sortante impossible.'];
    }

    return ['ok' => false, 'error' => 'cURL et allow_url_fopen désactivés sur ce serveur.'];
}

/**
 * Suggère des IDs de tags existants à partir des genres/catégories renvoyés par Steam.
 *
 * @param array<int, array{id:int, name:string}> $existingTags
 * @return array<int, int>
 */
function match_steam_tags(array $steamData, array $existingTags): array
{
    if (empty($existingTags)) {
        return [];
    }

    $keywords = [];
    foreach (($steamData['genres'] ?? []) as $g) {
        if (!empty($g['description'])) {
            $val = (string) $g['description'];
            $keywords[] = function_exists('mb_strtolower') ? mb_strtolower($val, 'UTF-8') : strtolower($val);
        }
    }
    foreach (($steamData['categories'] ?? []) as $c) {
        if (!empty($c['description'])) {
            $val = (string) $c['description'];
            $keywords[] = function_exists('mb_strtolower') ? mb_strtolower($val, 'UTF-8') : strtolower($val);
        }
    }

    $haystack = implode(' | ', $keywords);
    if ($haystack === '') {
        return [];
    }

    $rules = [
        'action'              => ['action'],
        'aventure'            => ['aventure', 'adventure'],
        'rpg'                 => ['rpg', 'jeu de rôle', 'role-playing'],
        'stratégie'           => ['stratégie', 'strategy'],
        'simulation'          => ['simulation'],
        'casual'              => ['casual', 'occasionnel'],
        'sport'               => ['sport', 'sports'],
        'horreur'             => ['horreur', 'horror'],
        'survie'              => ['survie', 'survival'],
        'coop en ligne'       => ['coopération en ligne', 'online co-op', 'coop', 'co-op'],
        'pvp'                 => ['jcj', 'pvp'],
        'en groupe'           => ['multijoueur', 'multi-player', 'coop'],
        'sandbox'             => ['bac à sable', 'sandbox'],
        'open world'          => ['monde ouvert', 'open world'],
    ];

    $tagByLower = [];
    foreach ($existingTags as $t) {
        $tName = (string) $t['name'];
        $lower = function_exists('mb_strtolower') ? mb_strtolower($tName, 'UTF-8') : strtolower($tName);
        $tagByLower[$lower] = (int) $t['id'];
    }

    $matchedIds = [];
    foreach ($rules as $tagNameLower => $needles) {
        if (!isset($tagByLower[$tagNameLower])) {
            continue;
        }
        foreach ($needles as $needle) {
            $found = function_exists('mb_stripos')
                ? mb_stripos($haystack, $needle, 0, 'UTF-8') !== false
                : stripos($haystack, $needle) !== false;
            if ($found) {
                $matchedIds[$tagByLower[$tagNameLower]] = true;
                break;
            }
        }
    }

    return array_keys($matchedIds);
}

/**
 * Récupère et normalise les infos d'un jeu Steam pour pré-remplir le formulaire.
 *
 * @param array<int, array{id:int, name:string}> $existingTags
 * @return array<string, mixed>
 */
function fetch_steam_game_details(string $rawInput, array $existingTags = []): array
{
    $appId = extract_steam_app_id($rawInput);
    if ($appId === null) {
        return [
            'ok'    => false,
            'error' => 'Colle un lien Steam valide (ex : https://store.steampowered.com/app/1966720/) ou un AppID numérique.',
        ];
    }

    $apiUrl = 'https://store.steampowered.com/api/appdetails?appids=' . rawurlencode($appId) . '&l=french&cc=fr';
    $resp = steam_http_get($apiUrl);
    if (!$resp['ok']) {
        return [
            'ok'    => false,
            'error' => 'Impossible de contacter Steam depuis ce serveur (requêtes sortantes bloquées ou délai dépassé). Tu peux remplir la fiche manuellement.',
        ];
    }

    $decoded = json_decode($resp['body'], true);
    if (!is_array($decoded) || empty($decoded[$appId]['success']) || empty($decoded[$appId]['data']) || !is_array($decoded[$appId]['data'])) {
        return [
            'ok'    => false,
            'error' => 'Jeu introuvable sur Steam (AppID ' . $appId . '). Vérifie le lien ou remplis la fiche manuellement.',
        ];
    }

    $d = $decoded[$appId]['data'];
    $title = trim(html_entity_decode((string) ($d['name'] ?? ''), ENT_QUOTES, 'UTF-8'));
    if ($title === '') {
        return ['ok' => false, 'error' => 'Fiche Steam incomplète pour cet AppID.'];
    }

    $rawDesc = (string) ($d['short_description'] ?? '');
    $desc = trim(preg_replace('/\s+/u', ' ', html_entity_decode(strip_tags($rawDesc), ENT_QUOTES, 'UTF-8')) ?? '');

    $price = 0.0;
    if (empty($d['is_free']) && !empty($d['price_overview']) && is_array($d['price_overview'])) {
        $cents = (int) ($d['price_overview']['final'] ?? $d['price_overview']['initial'] ?? 0);
        if ($cents > 0) {
            $price = round($cents / 100, 2);
        }
    }

    $imageUrl = trim((string) ($d['header_image'] ?? ''));
    if ($imageUrl !== '' && strlen($imageUrl) > 500) {
        $cleanImg = strtok($imageUrl, '?');
        $imageUrl = is_string($cleanImg) ? $cleanImg : '';
    }
    if (!is_safe_image_src($imageUrl, 'external')) {
        $imageUrl = 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/' . $appId . '/header.jpg';
    }

    $storeUrl = 'https://store.steampowered.com/app/' . $appId . '/';

    return [
        'ok'                => true,
        'app_id'            => $appId,
        'title'             => function_exists('mb_substr') ? mb_substr($title, 0, 120, 'UTF-8') : substr($title, 0, 120),
        'description'       => $desc,
        'price'             => number_format($price, 2, '.', ''),
        'image_url'         => $imageUrl,
        'store_url'         => $storeUrl,
        'suggested_tag_ids' => match_steam_tags($d, $existingTags),
    ];
}
