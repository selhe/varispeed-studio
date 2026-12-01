<?php
/**
 * The PHP algorithms: beat-matching with varispeed.
 *
 * Varispeed ties speed and pitch together: playing at rate r multiplies the
 * tempo by r and shifts the pitch by 12 * log2(r) semitones. To beat-match
 * track B to track A we need bpmB * r = bpmA * k, where k = 1 (same tempo),
 * 1/2 (half-time) or 2 (double-time). We pick the k that needs the smallest
 * pitch shift, because a small shift sounds the most natural.
 */
class MixService
{
    // k => name (string keys: PHP would truncate float keys like 0.5 to 0)
    private const MULTIPLIERS = ['1' => 'same tempo', '0.5' => 'half-time', '2' => 'double-time'];

    public function __construct(private TrackRepository $tracks)
    {
    }

    /**
     * Best way to beat-match a track with tempo $targetBpm to $sourceBpm.
     * @return array|null ['rate', 'semitones', 'relation'] or null if no rate in 0.5–2.0 works
     */
    public static function beatMatch(float $sourceBpm, float $targetBpm): ?array
    {
        $best = null;
        foreach (self::MULTIPLIERS as $key => $relation) {
            $k = (float) $key;
            $rate = $sourceBpm * $k / $targetBpm;
            if ($rate < 0.5 || $rate > 2.0) {
                continue;
            }
            $semitones = 12 * log($rate, 2);
            if ($best === null || abs($semitones) < abs($best['semitones'])) {
                $best = ['rate' => $rate, 'semitones' => $semitones, 'relation' => $relation];
            }
        }
        return $best;
    }

    /**
     * Ranks the user's other tracks by how little pitch shift they need to
     * beat-match the chosen track (played at $sourceRate).
     */
    public function matches(int $userId, int $trackId, float $sourceRate = 1.0, float $maxShift = 3.0): array
    {
        $source = $this->tracks->find($userId, $trackId);
        if ($source === null) {
            throw new HttpException('Track not found.', 404);
        }
        if ($source['bpm'] === null) {
            throw new HttpException('Detect or enter the BPM of this track first.', 409);
        }
        $sourceBpm = (float) $source['bpm'] * $sourceRate;

        $matches = [];
        foreach ($this->tracks->allWithBpm($userId) as $candidate) {
            if ((int) $candidate['id'] === $trackId) {
                continue;
            }
            $match = self::beatMatch($sourceBpm, (float) $candidate['bpm']);
            if ($match === null || abs($match['semitones']) > $maxShift) {
                continue;
            }
            $matches[] = [
                'id' => (int) $candidate['id'],
                'title' => $candidate['title'],
                'artist' => $candidate['artist'],
                'bpm' => (float) $candidate['bpm'],
                'rate' => round($match['rate'], 3),
                'semitones' => round($match['semitones'], 2),
                'relation' => $match['relation'],
                // 100 = no pitch change needed, 0 = at the limit
                'score' => (int) round(100 * (1 - abs($match['semitones']) / $maxShift)),
            ];
        }
        usort($matches, fn($a, $b) => abs($a['semitones']) <=> abs($b['semitones']));

        return [
            'source' => ['id' => (int) $source['id'], 'title' => $source['title'], 'bpm' => (float) $source['bpm'],
                         'rate' => $sourceRate, 'effective_bpm' => round($sourceBpm, 1)],
            'max_shift' => $maxShift,
            'matches' => $matches,
        ];
    }

    /**
     * Orders a set of tracks so that the total pitch shift needed between
     * neighbours is as small as possible (an open travelling-salesman path).
     * Exact search is too slow for 10+ tracks, so we use:
     *   1. nearest neighbour from every possible starting track, keep the best;
     *   2. 2-opt: reverse any segment of the order while that lowers the cost.
     */
    public function orderSet(int $userId, array $trackIds): array
    {
        $tracks = [];
        foreach ($trackIds as $id) {
            $track = $this->tracks->find($userId, $id);
            if ($track === null || $track['bpm'] === null) {
                throw new HttpException('Every track in the set needs a BPM.', 409);
            }
            $tracks[] = $track;
        }
        $n = count($tracks);

        // cost[i][j] = semitones of pitch change needed to beat-match track j after track i
        $cost = [];
        for ($i = 0; $i < $n; $i++) {
            for ($j = 0; $j < $n; $j++) {
                $match = self::beatMatch((float) $tracks[$i]['bpm'], (float) $tracks[$j]['bpm']);
                $cost[$i][$j] = $i === $j ? 0.0 : ($match === null ? 99.0 : abs($match['semitones']));
            }
        }

        $best = null;
        for ($start = 0; $start < $n; $start++) {
            $order = $this->twoOpt($this->nearestNeighbour($start, $cost), $cost);
            if ($best === null || $this->pathCost($order, $cost) < $this->pathCost($best, $cost)) {
                $best = $order;
            }
        }

        $steps = [];
        foreach ($best as $position => $index) {
            $step = ['id' => (int) $tracks[$index]['id'], 'title' => $tracks[$index]['title'], 'bpm' => (float) $tracks[$index]['bpm']];
            if ($position > 0) {
                $match = self::beatMatch((float) $tracks[$best[$position - 1]]['bpm'], (float) $tracks[$index]['bpm']);
                $step += ['rate' => round($match['rate'], 3), 'semitones' => round($match['semitones'], 2), 'relation' => $match['relation']];
            }
            $steps[] = $step;
        }

        $original = range(0, $n - 1);   // the order the user picked them in
        return [
            'steps' => $steps,
            'total_shift' => round($this->pathCost($best, $cost), 2),
            'original_shift' => round($this->pathCost($original, $cost), 2),
        ];
    }

    /** Greedy: from $start, always go to the closest track not used yet */
    private function nearestNeighbour(int $start, array $cost): array
    {
        $order = [$start];
        $unused = array_diff(array_keys($cost), [$start]);
        while (count($unused) > 0) {
            $last = end($order);
            $next = null;
            foreach ($unused as $candidate) {
                if ($next === null || $cost[$last][$candidate] < $cost[$last][$next]) {
                    $next = $candidate;
                }
            }
            $order[] = $next;
            $unused = array_diff($unused, [$next]);
        }
        return $order;
    }

    /** Repeatedly reverses order[i..j] whenever that makes the path cheaper */
    private function twoOpt(array $order, array $cost): array
    {
        $n = count($order);
        $improved = true;
        while ($improved) {
            $improved = false;
            for ($i = 0; $i < $n - 1; $i++) {
                for ($j = $i + 1; $j < $n; $j++) {
                    $candidate = array_merge(
                        array_slice($order, 0, $i),
                        array_reverse(array_slice($order, $i, $j - $i + 1)),
                        array_slice($order, $j + 1)
                    );
                    if ($this->pathCost($candidate, $cost) + 1e-9 < $this->pathCost($order, $cost)) {
                        $order = $candidate;
                        $improved = true;
                    }
                }
            }
        }
        return $order;
    }

    private function pathCost(array $order, array $cost): float
    {
        $total = 0.0;
        for ($i = 1; $i < count($order); $i++) {
            $total += $cost[$order[$i - 1]][$order[$i]];
        }
        return $total;
    }
}
