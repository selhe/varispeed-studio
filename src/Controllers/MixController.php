<?php
/** HTTP layer for the beat-matching algorithms */
class MixController
{
    public function __construct(private MixService $mix)
    {
    }

    /** GET /mix/matches/{id}?rate=1.0&max_shift=3 */
    public function matches(Request $request, int $trackId): array
    {
        $v = new Validator(['rate' => $request->query('rate', '1'), 'max_shift' => $request->query('max_shift', '3')]);
        return [200, $this->mix->matches(
            Session::requireUserId(),
            $trackId,
            $v->number('rate', 'Speed', 0.5, 2.0),
            $v->number('max_shift', 'Maximum pitch shift', 0.5, 12)
        )];
    }

    /** POST /mix/order {"track_ids": [...]} */
    public function order(Request $request): array
    {
        $ids = (new Validator($request->body()))->idList('track_ids', 'Tracks', 2, 15);
        return [200, $this->mix->orderSet(Session::requireUserId(), $ids)];
    }
}
