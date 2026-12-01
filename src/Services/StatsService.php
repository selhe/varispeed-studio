<?php
/**
 * Listening statistics computed in PHP from the raw play history:
 * mean / median / standard deviation of the chosen speed, a histogram,
 * and a least-squares regression of chosen speed against track tempo
 * ("do I slow down fast songs?"), which also predicts a speed for any BPM.
 */
class StatsService
{
    public function __construct(private PlayRepository $plays, private TrackRepository $tracks)
    {
    }

    public function forUser(int $userId): array
    {
        $history = $this->plays->historyForUser($userId);
        $rates = array_map(fn($play) => (float) $play['rate'], $history);
        $n = count($rates);

        return [
            'plays' => $n,
            'mean_rate' => $n ? round(array_sum($rates) / $n, 3) : null,
            'median_rate' => $n ? round($this->median($rates), 3) : null,
            'std_dev' => $n ? round($this->standardDeviation($rates), 3) : null,
            'mean_semitones' => $n ? round(array_sum(array_map(fn($r) => 12 * log($r, 2), $rates)) / $n, 2) : null,
            'slowed_pct' => $n ? round(100 * count(array_filter($rates, fn($r) => $r < 0.995)) / $n) : 0,
            'sped_up_pct' => $n ? round(100 * count(array_filter($rates, fn($r) => $r > 1.005)) / $n) : 0,
            'rate_histogram' => $this->histogram($rates, 0.5, 2.0, 0.1),
            'top_tracks' => $this->topTracks($history, 5),
            'regression' => $this->rateVsBpm($history),
            'bpm_histogram' => $this->histogram(
                array_map(fn($t) => (float) $t['bpm'], $this->tracks->allWithBpm($userId)), 60, 160, 10
            ),
        ];
    }

    private function median(array $values): float
    {
        sort($values);
        $mid = intdiv(count($values), 2);
        return count($values) % 2 ? $values[$mid] : ($values[$mid - 1] + $values[$mid]) / 2;
    }

    private function standardDeviation(array $values): float
    {
        $mean = array_sum($values) / count($values);
        $squares = array_map(fn($v) => ($v - $mean) ** 2, $values);
        return sqrt(array_sum($squares) / count($values));
    }

    /** Counts per bucket [from, from+width) between $min and $max; values outside go to the edge buckets */
    private function histogram(array $values, float $min, float $max, float $width): array
    {
        $count = (int) round(($max - $min) / $width);
        $buckets = [];
        for ($i = 0; $i < $count; $i++) {
            $from = round($min + $i * $width, 2);
            $buckets[] = ['from' => $from, 'to' => round($from + $width, 2), 'count' => 0];
        }
        foreach ($values as $value) {
            $i = (int) floor(($value - $min) / $width + 1e-9);
            $buckets[max(0, min($count - 1, $i))]['count']++;
        }
        return $buckets;
    }

    private function topTracks(array $history, int $limit): array
    {
        $byTrack = [];
        foreach ($history as $play) {
            $id = $play['track_id'];
            $byTrack[$id] ??= ['title' => $play['title'], 'artist' => $play['artist'], 'plays' => 0, 'rates' => []];
            $byTrack[$id]['plays']++;
            $byTrack[$id]['rates'][] = (float) $play['rate'];
        }
        $rows = array_map(fn($t) => [
            'title' => $t['title'],
            'artist' => $t['artist'],
            'plays' => $t['plays'],
            'favourite_rate' => round(array_sum($t['rates']) / count($t['rates']), 2),
        ], array_values($byTrack));
        usort($rows, fn($a, $b) => $b['plays'] <=> $a['plays'] ?: strcmp($a['title'], $b['title']));
        return array_slice($rows, 0, $limit);
    }

    /**
     * Ordinary least squares: rate = intercept + slope * bpm.
     * r² says how much of the variation in speed the tempo explains (0..1).
     */
    private function rateVsBpm(array $history): ?array
    {
        $points = array_values(array_filter($history, fn($p) => $p['bpm'] !== null));
        $n = count($points);
        if ($n < 3) {
            return null;
        }
        $xs = array_map(fn($p) => (float) $p['bpm'], $points);
        $ys = array_map(fn($p) => (float) $p['rate'], $points);
        $meanX = array_sum($xs) / $n;
        $meanY = array_sum($ys) / $n;

        $sxy = 0.0;
        $sxx = 0.0;
        $syy = 0.0;
        for ($i = 0; $i < $n; $i++) {
            $sxy += ($xs[$i] - $meanX) * ($ys[$i] - $meanY);
            $sxx += ($xs[$i] - $meanX) ** 2;
            $syy += ($ys[$i] - $meanY) ** 2;
        }
        if ($sxx == 0.0) {
            return null;   // every play had the same tempo: no line can be fitted
        }
        $slope = $sxy / $sxx;
        $intercept = $meanY - $slope * $meanX;
        $r2 = $syy == 0.0 ? 1.0 : ($sxy * $sxy) / ($sxx * $syy);

        return [
            'slope' => round($slope, 5),
            'intercept' => round($intercept, 4),
            'r2' => round($r2, 3),
            'points' => array_map(fn($x, $y) => ['bpm' => $x, 'rate' => $y], $xs, $ys),
        ];
    }
}
