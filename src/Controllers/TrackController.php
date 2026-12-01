<?php
/** HTTP layer for the track library */
class TrackController
{
    public function __construct(private TrackService $tracks)
    {
    }

    /** GET /tracks?q=&tag=&sort=&page= */
    public function index(Request $request): array
    {
        $page = (int) $request->query('page', '1');
        return [200, $this->tracks->list(
            Session::requireUserId(),
            mb_substr($request->query('q'), 0, 100),
            mb_substr($request->query('tag'), 0, 40),
            $request->query('sort', 'title'),
            $page,
            max(1, min(100, (int) $request->query('per_page', '8')))   // the Mix page asks for up to 100
        )];
    }

    public function show(Request $request, int $id): array
    {
        return [200, ['track' => $this->tracks->get(Session::requireUserId(), $id)]];
    }

    /** GET /tracks/lookup?hash=... : is this local file already in the library? */
    public function lookup(Request $request): array
    {
        return [200, ['track' => $this->tracks->findByHash(Session::requireUserId(), $request->query('hash'))]];
    }

    public function store(Request $request): array
    {
        $track = $this->tracks->create(Session::requireUserId(), $request->body());
        return [201, ['track' => $track, 'message' => "Added \"{$track['title']}\" to your library."]];
    }

    public function update(Request $request, int $id): array
    {
        $track = $this->tracks->update(Session::requireUserId(), $id, $request->body());
        return [200, ['track' => $track, 'message' => 'Track saved.']];
    }

    public function destroy(Request $request, int $id): array
    {
        $this->tracks->delete(Session::requireUserId(), $id);
        return [200, ['message' => 'Track deleted.']];
    }

    public function tags(Request $request): array
    {
        return [200, ['tags' => $this->tracks->tagsInUse(Session::requireUserId())]];
    }

    /** POST /plays: remember that a track was played at a certain speed */
    public function play(Request $request): array
    {
        $this->tracks->logPlay(Session::requireUserId(), $request->body());
        return [201, ['message' => 'Play saved.']];
    }
}
