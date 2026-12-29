/**
 * Dashboard user-management API (admin JWT required; mounted behind requireAdmin).
 *
 *   GET  /api/v1/users                 list + search, with each user's portal access
 *   GET  /api/v1/users/:id             one user
 *   POST /api/v1/users                 create a DIRECT_SAAS user
 *   POST /api/v1/users/portal-access   toggle ACTIVE/INACTIVE and/or assign a portal role
 *   POST /api/v1/users/delete-removed  delete every user the HRMS has deleted
 *   POST /api/v1/users/:id/revoke-all  turn off all of one user's portal access
 *   DELETE /api/v1/users/:id           delete one user (EMS users only once the HRMS no longer has them)
 */
import { Router } from 'express';
import { z } from 'zod';
import { validateBody, validateQuery } from '../middleware/validate.js';
import { setPortalAccess } from '../services/accessService.js';
import {
  createDirectUser,
  deleteUser,
  deleteUsersRemovedFromEms,
  getUserById,
  listUsers,
  revokeAllPortalAccess,
} from '../services/userService.js';
import { badRequest } from '../utils/errors.js';
import { createUserSchema, listUsersQuerySchema, portalAccessSchema } from '../validation/schemas.js';

export const usersRouter = Router();

usersRouter.get('/', validateQuery(listUsersQuerySchema), async (req, res) => {
  res.json(await listUsers(req.valid.query));
});

// Declared before "/:id" so "portal-access" is never treated as an id.
usersRouter.post('/portal-access', validateBody(portalAccessSchema), async (req, res) => {
  const result = await setPortalAccess(req.valid.body, req.admin);
  const user = await getUserById(req.valid.body.user_id);
  res.json({ changed: result.changed, event: result.event, user });
});

usersRouter.post('/delete-removed', async (req, res) => {
  res.json(await deleteUsersRemovedFromEms(req.admin));
});

const uuidParam = (id) => {
  if (!z.string().uuid().safeParse(id).success) throw badRequest('id must be a UUID');
  return id;
};

usersRouter.post('/:id/revoke-all', async (req, res) => {
  const id = uuidParam(req.params.id);
  const result = await revokeAllPortalAccess(id, req.admin);
  res.json({ ...result, user: await getUserById(id) });
});

usersRouter.delete('/:id', async (req, res) => {
  res.json({ data: await deleteUser(uuidParam(req.params.id), req.admin) });
});

usersRouter.get('/:id', async (req, res) => {
  if (!z.string().uuid().safeParse(req.params.id).success) throw badRequest('id must be a UUID');
  res.json({ data: await getUserById(req.params.id) });
});

usersRouter.post('/', validateBody(createUserSchema), async (req, res) => {
  const user = await createDirectUser(req.valid.body, req.admin);
  res.status(201).location(`/api/v1/users/${user.id}`).json({ data: user });
});
