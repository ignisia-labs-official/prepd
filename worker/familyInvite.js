// Prepd Family invite codes: parses ../handoff/family-invite-codes.sql into named blocks
// and passes them to the pure core. No query text is written in this file.
import SQL_TEXT from '../handoff/family-invite-codes.sql';
import * as core from './familyInviteCore.js';

const Q = core.parseQueries(SQL_TEXT);

export const JOIN_CODE_RE = core.JOIN_CODE_RE;
export const JOIN_CODE_TTL_MS = core.JOIN_CODE_TTL_MS;
export const normalizeJoinCode = core.normalizeJoinCode;

export const createJoinCode = (env, user, opts) => core.createJoinCode(env, Q, user, opts);
export const listJoinCodes = (env, user, opts) => core.listJoinCodes(env, Q, user, opts);
export const revokeJoinCode = (env, user, code) => core.revokeJoinCode(env, Q, user, code);
export const joinWithCode = (env, user, code, opts) => core.joinWithCode(env, Q, user, code, opts);
export const purgeFamilyCodes = (env, familyId) => core.purgeFamilyCodes(env, Q, familyId);
export const purgeUserCodes = (env, userId) => core.purgeUserCodes(env, Q, userId);
