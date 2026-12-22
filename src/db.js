// Write-through storage: reads come from memory, every change is also saved to Postgres.
// Assumes a single server instance.
const SCHEMA = [
  `create table if not exists users (id uuid primary key, diet text not null, allergens text[] not null,
     city text not null, budget numeric not null, address text, lat double precision, lng double precision)`,
  `create table if not exists tokens (hash text primary key, user_id uuid not null references users(id))`,
  `create table if not exists accounts (email text primary key, salt text not null, hash text not null,
     user_id uuid not null references users(id))`,
  `create table if not exists carts (user_id uuid primary key references users(id), items jsonb not null)`,
  `create table if not exists confirmations (id uuid primary key, user_id uuid not null references users(id),
     snapshot text not null, expires bigint not null)`,
  `create table if not exists orders (id uuid primary key, user_id uuid not null references users(id),
     items jsonb not null, total numeric not null, placed_at bigint not null, cancelled boolean not null)`,
];
let db = null, queue = Promise.resolve();

export async function connect(client) {
  db = client;
  for (const sql of SCHEMA) await db.query(sql);
}
export const query = async sql => db ? (await db.query(sql)).rows : [];
export function save(sql, params) {          // runs writes in order
  if (db) queue = queue.then(() => db.query(sql, params));
}
export async function flush() {              // wait before replying to the client
  const q = queue;
  try { await q; } finally { if (queue === q) queue = Promise.resolve(); }
}
