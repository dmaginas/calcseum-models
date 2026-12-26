<?php

declare(strict_types=1);

/*
 * The engine of the PHP example, and its only address. The page sends the state and the keys that wait, and gets the
 * new state and the display. The server stores nothing, so a request that is sent twice does no harm.
 * Needs PHP 8.1 or newer.
 */

const DIGITS = 10;
const LIMIT = 10 ** DIGITS - 0.5; // From here on, the rounded number has too many digits.
const OPERATIONS = ['+', '-', '*', '/'];
const KEYS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '=', 'C', ...OPERATIONS];
const START = ['entry' => '', 'left' => 0, 'operation' => '', 'hasError' => false];

/** An invented calculator that calculates in the order of the keys, like the other example. */
function press(array $state, string $key): array
{
    ['entry' => $entry, 'left' => $left, 'operation' => $operation, 'hasError' => $hasError] = $state;
    if ($key === 'C') {
        return START;
    }

    if ($hasError) {
        return $state; // Only C works.
    }

    if ($key === '.') {
        $state['entry'] = str_contains($entry, '.') ? $entry : ($entry === '' ? '0' : $entry) . '.';
    } elseif (ctype_digit($key)) {
        if (strlen(str_replace('.', '', $entry)) < DIGITS) {
            $state['entry'] = $entry === '0' ? $key : $entry . $key;
        }
    } else {
        if ($entry !== '') {
            $result = calculate((float) $left, $operation, (float) $entry);
            $hasError = is_nan($result) || abs($result) >= LIMIT; // Also after a division by zero.
            $state = [...$state, 'entry' => '', 'left' => $hasError ? 0 : $result, 'hasError' => $hasError];
        }

        $state['operation'] = $key === '=' ? '' : $key;
    }

    return $state;
}

function calculate(float $left, string $operation, float $right): float
{
    return match ($operation) {
        '+' => $left + $right,
        '-' => $left - $right,
        '*' => $left * $right,
        '/' => fdiv($left, $right),
        '' => $right,
    };
}

function readDisplay(array $state): string
{
    if ($state['hasError']) {
        return 'Error';
    }

    return $state['entry'] !== '' ? $state['entry'] : format((float) $state['left']);
}

/** At most 10 digits, and at most 8 of them after the decimal sign. */
function format(float $value): string
{
    $whole = strlen(sprintf('%d', abs($value)));
    $text = number_format($value, min(DIGITS - $whole, 8), '.', '');
    $short = str_contains($text, '.') ? rtrim(rtrim($text, '0'), '.') : $text;

    return $short === '-0' ? '0' : $short;
}

/** Everybody can send a request, not only the page. */
function isState(mixed $state): bool
{
    return is_array($state)
        && count($state) === count(START)
        && is_string($state['entry'] ?? null)
        && preg_match('/^(\d+(\.\d*)?)?$/D', $state['entry']) === 1
        && strlen(str_replace('.', '', $state['entry'])) <= DIGITS
        && (is_int($state['left'] ?? null) || is_float($state['left'] ?? null))
        && abs($state['left']) < LIMIT
        && in_array($state['operation'] ?? null, ['', ...OPERATIONS], true)
        && is_bool($state['hasError'] ?? null);
}

function areKeys(mixed $keys): bool
{
    return is_array($keys)
        && array_is_list($keys)
        && $keys !== []
        && array_filter($keys, fn (mixed $key): bool => !in_array($key, KEYS, true)) === [];
}

/** The page sends at most 100 keys at once, and they are much shorter than this. */
$request = json_decode((string) file_get_contents('php://input', length: 2_000), true);
$state = $request['state'] ?? START; // The first request has no state yet.
$keys = $request['keys'] ?? null;

header('Content-Type: application/json');
header('Cache-Control: no-store');
if ($_SERVER['REQUEST_METHOD'] !== 'POST' || !is_array($request) || !isState($state) || !areKeys($keys)) {
    http_response_code(400);
    exit('{"error":"The state or a key is not valid."}');
}

$state = array_reduce($keys, press(...), $state);
echo json_encode(['state' => $state, 'display' => readDisplay($state)], JSON_THROW_ON_ERROR);
