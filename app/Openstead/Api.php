<?php

namespace App\Openstead;

use Illuminate\Http\Client\Response;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Symfony\Component\HttpFoundation\Cookie;

class Api
{
    public const COOKIES = ['runivo_session', 'runivo_csrf'];

    public function __construct(private Request $browser) {}

    public function request(string $method, string $path, array $payload = [], array $cookies = [], array $headers = [], ?UploadedFile $archive = null): Response
    {
        $origin = parse_url((string) config('openstead.origin'));
        $api = rtrim((string) config('openstead.api'), '/');
        abort_unless(isset($origin['host'], $origin['scheme']) && preg_match('~^https?://~', $api), 503, 'Openstead API is unavailable.');

        $jar = $this->cookies();
        foreach ($cookies as $cookie) {
            $jar[$cookie->getName()] = $cookie->getValue();
        }
        $cookieHeader = collect($jar)->map(fn ($value, $key) => $key.'='.rawurlencode($value))->implode('; ');
        $options = match (true) {
            $method === 'GET' => ['query' => $payload],
            $payload === [] => ['body' => '{}'],
            default => ['json' => $payload],
        };

        $client = Http::acceptJson()->withoutRedirecting()->connectTimeout(3)->timeout($archive ? 80 : 12)->withHeaders([
            'Cookie' => $cookieHeader,
            'Origin' => config('openstead.origin'),
            'X-Forwarded-Host' => $origin['host'].(isset($origin['port']) ? ':'.$origin['port'] : ''),
            'X-Forwarded-Proto' => $origin['scheme'],
            'X-CSRFToken' => $jar['runivo_csrf'] ?? '',
            ...$headers,
        ]);

        try {
            if ($archive) {
                $stream = fopen($archive->getPathname(), 'rb');
                abort_unless($stream, 400, 'Could not read the archive.');
                try {
                    return $client->attach('archive', $stream, $archive->getClientOriginalName())->post($api.$path);
                } finally {
                    fclose($stream);
                }
            }

            return $client->asJson()->send($method, $api.$path, $options);
        } catch (\Illuminate\Http\Client\ConnectionException) {
            abort(503, 'Openstead API is unavailable.');
        }
    }

    public function responseCookies(Response $result): array
    {
        return array_values(array_filter(
            array_map(Cookie::fromString(...), $result->toPsrResponse()->getHeader('Set-Cookie')),
            fn (Cookie $cookie) => in_array($cookie->getName(), self::COOKIES, true),
        ));
    }

    private function cookies(): array
    {
        $known = [];
        foreach (explode(';', $this->browser->headers->get('cookie', '')) as $pair) {
            [$name, $value] = array_pad(explode('=', trim($pair), 2), 2, '');
            if (in_array($name, self::COOKIES, true)) {
                $known[$name] = rawurldecode($value);
            }
        }

        return $known;
    }
}
