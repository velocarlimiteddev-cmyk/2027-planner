<?php
declare(strict_types=1);
if (!defined('PLANNER_BOOTSTRAP')) { http_response_code(404); exit; }

// A public page is a separate copy of what its owner chose to show. Backups are never read for it.
const RESERVED_NAMES = ['admin', 'administrator', 'support', 'help', 'official', 'planner', 'system', 'root', 'moderator', 'security'];
function username(mixed $v): ?string {
    if (!is_string($v)) return null;
    $v = strtolower($v);
    return preg_match('/^[a-z][a-z0-9_]{2,19}$/D', $v) === 1 ? $v : null;
}
function shortText(mixed $v, int $max): string {
    if (!is_string($v)) respond(422, ['error' => 'Invalid page']);
    return mb_substr(trim(preg_replace('/[\p{C}\s]+/u', ' ', $v) ?? ''), 0, $max);
}
function markColour(mixed $v): string {
    if (!is_string($v) || !preg_match('/^#[a-f0-9]{6}$/iD', $v)) respond(422, ['error' => 'Invalid colour']);
    return strtolower($v);
}
/** Keeps known fields only, so nothing else a browser sends can become public. */
function publicPage(mixed $d): array {
    if (!is_array($d)) respond(422, ['error' => 'Invalid page']);
    $habits = $d['habits'] ?? null;
    $goals = $d['goals'] ?? null;
    foreach ([$habits, $goals] as $list) if (!is_array($list) || !array_is_list($list) || count($list) > 200) respond(422, ['error' => 'Invalid page']);
    $page = ['accent' => markColour($d['accent'] ?? null), 'sundayStart' => ($d['sundayStart'] ?? false) === true, 'habits' => [], 'goals' => []];
    foreach ($habits as $h) {
        if (!is_array($h) || !is_array($h['days'] ?? null) || !is_array($h['log'] ?? null) || count($h['log']) > 400 || count($h['days']) > 7) respond(422, ['error' => 'Invalid habit']);
        foreach ($h['days'] as $day) if (!integerRange($day, 1, 7)) respond(422, ['error' => 'Invalid habit']);
        foreach ($h['log'] as $day) if (!validDate($day)) respond(422, ['error' => 'Invalid habit']);
        $page['habits'][] = ['name' => shortText($h['name'] ?? null, 200), 'color' => markColour($h['color'] ?? null), 'days' => array_values($h['days']), 'log' => array_values($h['log'])];
    }
    foreach ($goals as $g) {
        if (!is_array($g) || !integerRange($g['total'] ?? null, 1, 1000) || !integerRange($g['done'] ?? null, 0, $g['total']) || !optional($g, 'month', fn($v) => integerRange($v, 1, 12))) respond(422, ['error' => 'Invalid goal']);
        $page['goals'][] = ['title' => shortText($g['title'] ?? null, 200), 'month' => $g['month'] ?? null, 'done' => $g['done'], 'total' => $g['total']];
    }
    return $page;
}
function ownerView(?array $p): ?array {
    if (!$p || !isset($p['username'])) return null;
    return ['username' => $p['username'], 'name' => $p['name'], 'source' => $p['source'], 'habits' => $p['habits'], 'goals' => $p['goals'], 'hidden' => $p['hidden']];
}
/** `take` turns the page on or moves it to this device. Without it, a late update cannot bring back a removed page. */
function savePage(FileDatabase $db, array $user, array $body): array {
    $name = username($body['username'] ?? null);
    if ($name === null) respond(422, ['error' => 'Use 3 to 20 letters, numbers or _, starting with a letter.']);
    $source = $body['source'] ?? null;
    $hidden = $body['hidden'] ?? null;
    if (!is_string($source) || !preg_match('/^[a-f0-9-]{36}$/D', $source) || !is_array($hidden) || !array_is_list($hidden) || count($hidden) > 1000) respond(422, ['error' => 'Invalid page']);
    foreach ($hidden as $id) if (!is_string($id) || strlen($id) > 200) respond(422, ['error' => 'Invalid page']);
    $zone = $body['zone'] ?? '';
    if (!is_string($zone) || !in_array($zone, DateTimeZone::listIdentifiers(DateTimeZone::ALL_WITH_BC), true)) $zone = 'UTC';
    $next = [
        'username' => $name, 'name' => shortText($body['name'] ?? null, 40) ?: $name, 'source' => $source, 'zone' => $zone,
        'habits' => ($body['habits'] ?? null) === true, 'goals' => ($body['goals'] ?? null) === true, 'hidden' => $hidden,
        'page' => publicPage($body['page'] ?? null), 'updated' => time(),
    ];
    if (!$next['habits']) $next['page']['habits'] = [];
    if (!$next['goals']) $next['page']['goals'] = [];
    $take = ($body['take'] ?? null) === true;
    return $db->update('profiles', $user['id'], function (?array $old) use ($db, $user, $next, $name, $take): array {
        $current = $old['username'] ?? null;
        if (!$take && $current === null) respond(404, ['error' => 'This page is off', 'code' => 'off']);
        if (!$take && $old['source'] !== $next['source']) respond(409, ['error' => 'This page is updated from another device', 'code' => 'device']);
        if ($name !== $current) {
            if (in_array($name, RESERVED_NAMES, true)) respond(409, ['error' => 'That username is taken.', 'code' => 'taken']);
            $owner = $db->update('usernames', $name, fn(?array $row) => $row ?? ['user' => $user['id']]);
            if ($owner['user'] !== $user['id']) respond(409, ['error' => 'That username is taken.', 'code' => 'taken']);
            if ($current !== null) $db->delete('usernames', $current);
        }
        return $next;
    });
}
function removePage(FileDatabase $db, array $user): void {
    $db->update('profiles', $user['id'], function (?array $old) use ($db): ?array {
        if (!isset($old['username'])) return null;
        $db->delete('usernames', $old['username']);
        return ['off' => true];
    });
}
function readPublicPage(FileDatabase $db, mixed $wanted): array {
    $name = username($wanted);
    $owner = $name === null ? null : $db->read('usernames', $name);
    $p = $owner ? $db->read('profiles', $owner['user']) : null;
    if (!$p || ($p['username'] ?? null) !== $name) respond(404, ['error' => 'No page here']);
    // The owner's date, so a streak doesn't break early for someone in another time zone.
    $today = (new DateTimeImmutable('now', new DateTimeZone($p['zone'])))->format('Y-m-d');
    return ['username' => $name, 'name' => $p['name'], 'today' => $today] + $p['page'];
}
