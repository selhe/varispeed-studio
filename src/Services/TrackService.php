<?php
/** Library rules: validation, tags, pagination, plays */
class TrackService
{
    public function __construct(
        private Database $db,
        private TrackRepository $tracks,
        private TagRepository $tags,
        private PlayRepository $plays,
        private PresetRepository $presets
    ) {
    }

    /** One page of the library plus paging info */
    public function list(int $userId, string $text, string $tag, string $sort, int $page, int $perPage = 8): array
    {
        $page = max(1, $page);
        [$rows, $total] = $this->tracks->search($userId, $text, $tag, $sort, $perPage, ($page - 1) * $perPage);
        return [
            'items' => $this->withTags($rows),
            'page' => $page,
            'per_page' => $perPage,
            'total' => $total,
            'pages' => max(1, (int) ceil($total / $perPage)),
        ];
    }

    public function get(int $userId, int $id): array
    {
        $track = $this->tracks->find($userId, $id);
        if ($track === null) {
            throw new HttpException('Track not found.', 404);
        }
        return $this->withTags([$track])[0];
    }

    /** Looks up a local file by its hash */
    public function findByHash(int $userId, string $hash): ?array
    {
        $track = $this->tracks->findByHash($userId, (new Validator(['h' => $hash]))->sha256('h'));
        return $track === null ? null : $this->withTags([$track])[0];
    }

    public function create(int $userId, array $input): array
    {
        $v = new Validator($input);
        $track = $this->validateEditable($v);
        $track['file_hash'] = $v->sha256('file_hash');
        $track['duration_sec'] = $v->number('duration_sec', 'Duration', 0.1, 36000);
        $tags = $v->tags('tags');

        if ($this->tracks->findByHash($userId, $track['file_hash']) !== null) {
            throw new HttpException('This file is already in your library.', 409);
        }
        // all or nothing
        $id = $this->db->transaction(function () use ($userId, $track, $tags) {
            $id = $this->tracks->create($userId, $track);
            $this->saveTags($id, $tags);
            return $id;
        });
        return $this->get($userId, $id);
    }

    public function update(int $userId, int $id, array $input): array
    {
        $this->get($userId, $id);   // 404 if not this user's
        $v = new Validator($input);
        $track = $this->validateEditable($v);
        $tags = $v->tags('tags');
        $this->db->transaction(function () use ($userId, $id, $track, $tags) {
            $this->tracks->update($userId, $id, $track);
            $this->saveTags($id, $tags);
        });
        return $this->get($userId, $id);
    }

    public function delete(int $userId, int $id): void
    {
        $this->get($userId, $id);
        $this->tracks->delete($userId, $id);  
    }

    public function tagsInUse(int $userId): array
    {
        return $this->tags->forUser($userId);
    }

    public function logPlay(int $userId, array $input): void
    {
        $v = new Validator($input);
        $trackId = $v->integer('track_id', 'Track');
        $rate = $v->number('rate', 'Speed', 0.5, 2.0);
        $presetId = $v->integer('preset_id', 'Preset', 1, false);
        $this->get($userId, $trackId);
        if ($presetId !== null && $this->presets->find($userId, $presetId) === null) {
            throw new HttpException('The selected preset does not exist.');
        }
        $this->plays->create($trackId, $presetId, $rate);
    }

    /** Fields the user may edit after creation */
    private function validateEditable(Validator $v): array
    {
        return [
            'title' => $v->text('title', 'Title', 200),
            'artist' => $v->text('artist', 'Artist', 200, false),
            'bpm' => $v->number('bpm', 'BPM', 40, 250, false),
        ];
    }

    private function saveTags(int $trackId, array $names): void
    {
        $this->tags->setForTrack($trackId, array_map(fn($name) => $this->tags->idFor($name), $names));
    }

    /** Adds tags to each track (one query per page) */
    private function withTags(array $rows): array
    {
        $tagMap = $this->tags->namesForTracks(array_map(fn($row) => (int) $row['id'], $rows));
        return array_map(function ($row) use ($tagMap) {
            $row['tags'] = $tagMap[$row['id']] ?? [];
            $row['bpm'] = $row['bpm'] === null ? null : (float) $row['bpm'];
            $row['duration_sec'] = (float) $row['duration_sec'];
            return $row;
        }, $rows);
    }
}
