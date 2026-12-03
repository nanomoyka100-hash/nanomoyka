// Server-Sent Events: сервер шлёт сигнал «обнови», клиент перечитывает данные по API.
const streams = new Set();

export function openStream(res, user) {
  res.writeHead(200, {
    'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-cache, no-transform',
    connection: 'keep-alive', 'x-accel-buffering': 'no',
  });
  res.write('retry: 3000\n\n');
  const entry = { res, id: user.id, staff: user.isStaff };
  streams.add(entry);
  res.on('close', () => streams.delete(entry));
}

const send = (entry, data) => entry.res.write(`data: ${JSON.stringify(data)}\n\n`);

export function emit(data, { users = [], staff = false, all = false } = {}) {
  const ids = new Set(users.filter(Boolean).map(String));
  for (const s of streams) if (all || ids.has(s.id) || (staff && s.staff)) send(s, data);
}
export const emitOrder = (o) => emit({ type: 'order', id: o.id, status: o.status }, { users: [o.client_id, o.washer_id], staff: true });
export const dropUser = (id) => { for (const s of streams) if (s.id === String(id)) { s.res.end(); streams.delete(s); } };
export const closeStreams = () => { for (const s of streams) s.res.end(); streams.clear(); };

setInterval(() => { for (const s of streams) s.res.write(': ping\n\n'); }, 25000).unref();
