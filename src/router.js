import { fail } from './util.js';

export const routes = [];
export const guards = {
  any: () => true,
  active: (u) => !u.blocked,
  client: (u) => !u.blocked && (u.role === 'client' || u.isOwner),
  washer: (u) => u.isWasher || u.isOwner,
  admin: (u) => u.isAdmin || u.isOwner,
  staff: (u) => u.isStaff,
  owner: (u) => u.isOwner,
};

export function route(method, path, guard, handler) {
  const pattern = new RegExp(`^${path.replace(/:\w+/g, '([\\w-]+)')}$`);
  routes.push({ method, pattern, guard, handler });
}

export function match(method, path) {
  for (const r of routes) {
    const m = r.method === method && path.match(r.pattern);
    if (m) return { ...r, params: m.slice(1) };
  }
  return null;
}
export const check = (guard, user) => guards[guard](user) || fail(user.blocked ? 'blocked' : 'forbidden', 403);
