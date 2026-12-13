<?php
/**
 * Moteur de règles admin & calcul des candidats de la roue côté serveur.
 * Garantit que les règles secrètes ne sont jamais exposées au navigateur.
 */

if (basename($_SERVER['PHP_SELF'] ?? '') === 'rules.php') {
    http_response_code(403);
    exit('Accès interdit.');
}

/**
 * Retourne la liste des IDs de jeux masqués par `hide_and_exclude` pour au moins un joueur ciblé.
 *
 * @param array<int, int> $targetUserIds
 * @return array<int, int>
 */
function compute_hidden_game_ids_for_users(PDO $pdo, array $targetUserIds): array
{
    $cleanUserIds = [];
    foreach ($targetUserIds as $uid) {
        $id = (int) $uid;
        if ($id > 0) {
            $cleanUserIds[$id] = true;
        }
    }
    if (empty($cleanUserIds)) {
        return [];
    }

    ensure_rules_table($pdo);
    $rules = get_all_rules($pdo, true);
    $relevantRules = [];
    foreach ($rules as $rule) {
        if (($rule['rule_type'] ?? '') !== 'hide_and_exclude' || $rule['user_id'] === null) {
            continue;
        }
        if (!empty($cleanUserIds[(int) $rule['user_id']])) {
            $relevantRules[] = $rule;
        }
    }

    if (empty($relevantRules)) {
        return [];
    }

    $gamesRows = $pdo->query('SELECT id, title FROM games')->fetchAll();
    $hiddenIds = [];
    foreach ($gamesRows as $g) {
        $gid = (int) $g['id'];
        $title = (string) $g['title'];
        foreach ($relevantRules as $rule) {
            if (rule_matches_game($rule, $gid, $title)) {
                $hiddenIds[] = $gid;
                break;
            }
        }
    }

    return $hiddenIds;
}

/**
 * Calcule côté serveur les jeux éligibles et leurs probabilités sur la roue.
 * Ne renvoie jamais les règles secrètes ni les votes forcés : uniquement le résultat final.
 *
 * @return array{ok:bool, candidates:array<int, array<string, mixed>>}
 */
function compute_selector_candidates(PDO $pdo, int $currentUserId, array $params): array
{
    ensure_schema($pdo);

    $rawVocalIds = $params['vocal_ids'] ?? [];
    if (is_string($rawVocalIds)) {
        $rawVocalIds = $rawVocalIds !== '' ? explode(',', $rawVocalIds) : [];
    }
    $vocalUserIds = [];
    if (is_array($rawVocalIds)) {
        foreach ($rawVocalIds as $uid) {
            $id = (int) $uid;
            if ($id > 0) {
                $vocalUserIds[$id] = true;
            }
        }
    }

    $n = count($vocalUserIds);
    if ($n === 0) {
        return ['ok' => true, 'candidates' => []];
    }

    $mode = (($params['mode'] ?? 'all_have') === 'all_interested') ? 'all_interested' : 'all_have';
    $includeFamily = !isset($params['include_family']) || (string) $params['include_family'] === '1';
    $includeFree = !isset($params['include_free']) || (string) $params['include_free'] === '1';
    $includeFriendsPass = !isset($params['include_friends_pass']) || (string) $params['include_friends_pass'] === '1';
    $strictNoDislike = !empty($params['strict_no_dislike']) && (string) $params['strict_no_dislike'] === '1';
    $requireAllTags = !empty($params['require_all_tags']) && (string) $params['require_all_tags'] === '1';

    $rawTagIds = $params['type_tag_ids'] ?? [];
    if (is_string($rawTagIds)) {
        $rawTagIds = $rawTagIds !== '' ? explode(',', $rawTagIds) : [];
    }
    $selectedTypeTagIds = [];
    if (is_array($rawTagIds)) {
        foreach ($rawTagIds as $tid) {
            $id = (int) $tid;
            if ($id > 0) {
                $selectedTypeTagIds[$id] = true;
            }
        }
    }

    $rawExcludedIds = $params['excluded_ids'] ?? [];
    if (is_string($rawExcludedIds)) {
        $rawExcludedIds = $rawExcludedIds !== '' ? explode(',', $rawExcludedIds) : [];
    }
    $excludedGameIds = [];
    if (is_array($rawExcludedIds)) {
        foreach ($rawExcludedIds as $gid) {
            $id = (int) $gid;
            if ($id > 0) {
                $excludedGameIds[$id] = true;
            }
        }
    }

    // Valider les joueurs existants
    $usersRows = $pdo->query('SELECT id FROM users')->fetchAll();
    $validUserIds = [];
    foreach ($usersRows as $u) {
        $uid = (int) $u['id'];
        if (!empty($vocalUserIds[$uid])) {
            $validUserIds[] = $uid;
        }
    }
    $n = count($validUserIds);
    if ($n === 0) {
        return ['ok' => true, 'candidates' => []];
    }

    $vocalSet = array_flip($validUserIds);
    $activeRules = get_all_rules($pdo, true);
    $allTags = get_all_tags($pdo);
    $gameTagsMap = get_all_game_tags($pdo);

    $tagLimitsById = [];
    foreach ($allTags as $t) {
        $tid = (int) $t['id'];
        $tName = (string) $t['name'];
        $parsed = parse_player_count_tag($tName);
        $tagLimitsById[$tid] = [
            'name'          => $tName,
            'isPlayerCount' => $parsed['isPlayerCount'],
            'min'           => $parsed['min'],
            'max'           => $parsed['max'],
            'isFriendsPass' => (bool) preg_match('/\bfriends?\s*pass\b|\bpass\s*ami\b/i', $tName),
        ];
    }

    $gamesRows = $pdo->query('SELECT id, title, description, price, image_url, store_url FROM games ORDER BY id ASC')->fetchAll();
    $gamesRows = filter_visible_games_for_user($gamesRows, $activeRules, $currentUserId);

    $votesRows = $pdo->query('SELECT user_id, game_id, interested, owned FROM votes')->fetchAll();
    $votesByGame = [];
    foreach ($votesRows as $v) {
        $vgid = (int) $v['game_id'];
        $vuid = (int) $v['user_id'];
        if (!isset($votesByGame[$vgid])) {
            $votesByGame[$vgid] = [];
        }
        $votesByGame[$vgid][$vuid] = [
            'interested' => $v['interested'] === null ? null : (int) $v['interested'],
            'owned'      => (int) $v['owned'],
        ];
    }

    $ruleAppliesToVocal = static function (array $rule) use ($vocalSet): bool {
        return $rule['user_id'] === null || isset($vocalSet[(int) $rule['user_id']]);
    };

    $eligible = [];

    foreach ($gamesRows as $g) {
        $gid = (int) $g['id'];
        if (!empty($excludedGameIds[$gid])) {
            continue;
        }

        $title = (string) $g['title'];
        $description = (string) $g['description'];
        $price = (float) $g['price'];

        // Règles d'exclusion
        $blockedByRule = false;
        foreach ($activeRules as $r) {
            $rType = $r['rule_type'] ?? '';
            if ($rType === 'hide_and_exclude') {
                if ($r['user_id'] !== null && isset($vocalSet[(int) $r['user_id']]) && rule_matches_game($r, $gid, $title)) {
                    $blockedByRule = true;
                    break;
                }
            } elseif ($rType === 'exclude_wheel') {
                if ($ruleAppliesToVocal($r) && rule_matches_game($r, $gid, $title)) {
                    $blockedByRule = true;
                    break;
                }
            }
        }
        if ($blockedByRule) {
            continue;
        }

        // Tags & limites de joueurs
        $gTags = $gameTagsMap[$gid] ?? [];
        $gTagIdSet = [];
        $minReq = null;
        $maxAllowed = null;
        $hasPassTag = false;

        foreach ($gTags as $gt) {
            $tid = (int) $gt['id'];
            $gTagIdSet[$tid] = true;
            $info = $tagLimitsById[$tid] ?? null;
            if (!$info) {
                continue;
            }
            if (!empty($info['isFriendsPass'])) {
                $hasPassTag = true;
            }
            if (!empty($info['isPlayerCount'])) {
                if ($info['min'] !== null && ($minReq === null || $info['min'] > $minReq)) {
                    $minReq = (int) $info['min'];
                }
                if ($info['max'] !== null && ($maxAllowed === null || $info['max'] < $maxAllowed)) {
                    $maxAllowed = (int) $info['max'];
                }
            }
        }

        if ($maxAllowed !== null && $n > $maxAllowed) {
            continue;
        }
        if ($minReq !== null && $n < $minReq) {
            continue;
        }

        if (!empty($selectedTypeTagIds)) {
            $selKeys = array_keys($selectedTypeTagIds);
            if ($requireAllTags) {
                $okTags = true;
                foreach ($selKeys as $tid) {
                    if (empty($gTagIdSet[$tid])) {
                        $okTags = false;
                        break;
                    }
                }
            } else {
                $okTags = false;
                foreach ($selKeys as $tid) {
                    if (!empty($gTagIdSet[$tid])) {
                        $okTags = true;
                        break;
                    }
                }
            }
            if (!$okTags) {
                continue;
            }
        }

        $hasFriendsPass = $hasPassTag || (bool) preg_match('/\bfriends?\s*pass\b|\bpass\s*ami\b/i', $title . ' ' . $description);

        $gVotes = $votesByGame[$gid] ?? [];
        $visibleYesIds = [];
        $visibleMaybeIds = [];
        $visibleNoIds = [];
        $visibleUnvotedIds = [];

        $effYesCount = 0;
        $effMaybeCount = 0;
        $effNoCount = 0;
        $effUnvotedCount = 0;

        $ownedIds = [];
        $familyIds = [];

        foreach ($validUserIds as $vuid) {
            $v = $gVotes[$vuid] ?? ['interested' => null, 'owned' => 0];
            $realInterested = $v['interested'];

            if ($realInterested === 1) {
                $visibleYesIds[] = $vuid;
            } elseif ($realInterested === 2) {
                $visibleMaybeIds[] = $vuid;
            } elseif ($realInterested === 0) {
                $visibleNoIds[] = $vuid;
            } else {
                $visibleUnvotedIds[] = $vuid;
            }

            $effectiveInterested = $realInterested;
            foreach ($activeRules as $r) {
                if (($r['rule_type'] ?? '') === 'force_interest'
                    && $r['user_id'] !== null
                    && (int) $r['user_id'] === $vuid
                    && rule_matches_game($r, $gid, $title)
                ) {
                    $effectiveInterested = (int) $r['weight_value'];
                    break;
                }
            }

            if ($effectiveInterested === 1) {
                $effYesCount++;
            } elseif ($effectiveInterested === 2) {
                $effMaybeCount++;
            } elseif ($effectiveInterested === 0) {
                $effNoCount++;
            } else {
                $effUnvotedCount++;
            }

            if ($v['owned'] === 1) {
                $ownedIds[] = $vuid;
            } elseif ($v['owned'] === 2) {
                $familyIds[] = $vuid;
            }
        }

        if ($strictNoDislike && $effNoCount > 0) {
            continue;
        }

        // Pondération : 👍 +3 · 🤔 +1 · ⬜ +0.5 · 👎 -3
        $weight = (3.0 * $effYesCount) + (1.0 * $effMaybeCount) + (0.5 * $effUnvotedCount) - (3.0 * $effNoCount);

        foreach ($activeRules as $r) {
            if (($r['rule_type'] ?? '') === 'wheel_bonus' && $ruleAppliesToVocal($r) && rule_matches_game($r, $gid, $title)) {
                $weight += (float) ($r['weight_value'] ?? 0);
            }
        }
        foreach ($activeRules as $r) {
            if (($r['rule_type'] ?? '') === 'wheel_multiplier' && $ruleAppliesToVocal($r) && rule_matches_game($r, $gid, $title)) {
                $mult = $r['weight_value'] === null ? 1.0 : (float) $r['weight_value'];
                $weight *= max(0.0, $mult);
            }
        }

        $weight = round($weight, 2);
        if ($weight <= 0.0) {
            continue;
        }

        $accessCount = count($ownedIds) + ($includeFamily ? count($familyIds) : 0);
        $isFreeAccess = $includeFree && $price <= 0.0;
        $isFriendsPassAccess = $includeFriendsPass && $hasFriendsPass && $n === 2 && $accessCount >= 1;
        $allHave = ($accessCount === $n) || $isFreeAccess || $isFriendsPassAccess;

        if ($mode === 'all_have') {
            if (!$allHave) {
                continue;
            }
        } elseif ($mode === 'all_interested') {
            if ($effNoCount > 0 || $effUnvotedCount > 0 || ($effYesCount + $effMaybeCount) < $n) {
                continue;
            }
        }

        $eligible[] = [
            'game_id'             => $gid,
            'title'               => $title,
            'weight'              => $weight,
            'eff_yes'             => $effYesCount,
            'eff_no'              => $effNoCount,
            'yes_ids'             => $visibleYesIds,
            'maybe_ids'           => $visibleMaybeIds,
            'no_ids'              => $visibleNoIds,
            'unvoted_ids'         => $visibleUnvotedIds,
            'owned_ids'           => $ownedIds,
            'family_ids'          => $familyIds,
            'used_free_access'    => ($accessCount < $n) && $isFreeAccess,
            'used_friends_pass'   => ($accessCount < $n) && !$isFreeAccess && $isFriendsPassAccess,
            'family_conflict_cnt' => ($isFreeAccess || $isFriendsPassAccess) ? 0 : ($includeFamily ? count($familyIds) : 0),
        ];
    }

    usort($eligible, static function (array $a, array $b): int {
        if ($b['weight'] !== $a['weight']) {
            return $b['weight'] <=> $a['weight'];
        }
        if ($b['eff_yes'] !== $a['eff_yes']) {
            return $b['eff_yes'] <=> $a['eff_yes'];
        }
        if ($a['eff_no'] !== $b['eff_no']) {
            return $a['eff_no'] <=> $b['eff_no'];
        }
        return strcasecmp($a['title'], $b['title']);
    });

    $totalWeight = 0.0;
    foreach ($eligible as $item) {
        $totalWeight += $item['weight'];
    }

    $candidates = [];
    foreach ($eligible as $item) {
        $prob = $totalWeight > 0.0 ? ($item['weight'] / $totalWeight) : 0.0;
        $candidates[] = [
            'game_id'               => $item['game_id'],
            'probability'           => round($prob, 6),
            'yes_ids'               => $item['yes_ids'],
            'maybe_ids'             => $item['maybe_ids'],
            'no_ids'                => $item['no_ids'],
            'unvoted_ids'           => $item['unvoted_ids'],
            'owned_ids'             => $item['owned_ids'],
            'family_ids'            => $item['family_ids'],
            'used_free_access'      => $item['used_free_access'],
            'used_friends_pass'     => $item['used_friends_pass'],
            'family_conflict_count' => $item['family_conflict_cnt'],
        ];
    }

    return [
        'ok'         => true,
        'candidates' => $candidates,
    ];
}
