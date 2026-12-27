/**
 * Per-hit damage frames for the rotation roster actions, keyed by the roster
 * `control` string (including #P player suffixes).  Values are explicit client
 * hit-keyframe starts in action-local 60fps frames, from the raw skill-control dump.
 * An empty array means no raw hit keyframe was available; callers must use the
 * documented interpolation fallback (`action.lastHit`).
 */

import actionData from '../../public/data/actiondata.json'

export const ROTATION_HIT_FRAMES = actionData.hitFrames as unknown as Record<string, number[]>
