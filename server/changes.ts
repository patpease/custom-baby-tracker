import type { Env } from './env';
import type { Area } from '../shared/areas';

/** A statement that records a write, so the other phone picks it up on its next poll.
 *  Batch it with the write itself. */
export const touch = (env: Env, area: Area) => env.DB.prepare('INSERT INTO changes (area) VALUES (?)').bind(area);
