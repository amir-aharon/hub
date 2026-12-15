// A small in-memory stand-in for the supabase-js client, shared by the nutrition tests.
// Reads filter the rows registered per "schema.table" (eq / gte / lte / in, order, limit,
// maybeSingle). Writes are recorded and resolved by `fake.onWrite` (default: success).
// Every call is recorded so tests can assert what was asked for.
export type Op = { method: string; args: unknown[] }
export type Call = { schema: string; table: string; ops: Op[] }
type Result = { data: unknown; error: { message: string } | null }

const WRITES = ['insert', 'upsert', 'update', 'delete']
const CHAIN = ['select', 'eq', 'gte', 'lte', 'in', 'order', 'limit', 'maybeSingle', ...WRITES]

type Row = Record<string, unknown>

function apply(rows: Row[], ops: Op[]): Row[] {
  let out = rows.slice()
  for (const { method, args } of ops) {
    const [col, val] = args as [string, unknown]
    if (method === 'eq') out = out.filter((r) => String(r[col]) === String(val))
    else if (method === 'gte') out = out.filter((r) => String(r[col]) >= String(val))
    else if (method === 'lte') out = out.filter((r) => String(r[col]) <= String(val))
    else if (method === 'in') out = out.filter((r) => (val as unknown[]).includes(r[col]))
    else if (method === 'order') {
      const asc = (args[1] as { ascending?: boolean } | undefined)?.ascending !== false
      out.sort((a, b) => (String(a[col]) < String(b[col]) ? -1 : String(a[col]) > String(b[col]) ? 1 : 0) * (asc ? 1 : -1))
    } else if (method === 'limit') out = out.slice(0, col as unknown as number)
  }
  return out
}

export function createFake() {
  const fake = {
    calls: [] as Call[],
    rpcCalls: [] as { schema: string; fn: string; args: Record<string, unknown> }[],
    tables: {} as Record<string, Row[]>,
    rpcs: {} as Record<string, (args: Record<string, unknown>) => unknown>,
    /** Resolves every write; return `{ message }` to fail it. May return a pending promise. */
    onWrite: (async () => null) as (c: Call) => Promise<{ message: string } | null>,
    /** Return true to fail a read with an error result. */
    readError: (() => false) as (c: Call) => boolean,
    reset() {
      fake.readError = () => false
      fake.calls.length = 0
      fake.rpcCalls.length = 0
      fake.tables = {}
      fake.rpcs = {}
      fake.onWrite = async () => null
    },
    /** Calls to a table whose chain started with `method` (insert, update, delete, upsert, select). */
    on(table: string, method: string) {
      return fake.calls.filter((c) => c.table === table && c.ops[0]?.method === method)
    },
    schema(schema: string) {
      return {
        from(table: string) {
          const call: Call = { schema, table, ops: [] }
          fake.calls.push(call)
          const b: Record<string, unknown> = {}
          for (const m of CHAIN) {
            b[m] = (...args: unknown[]) => {
              call.ops.push({ method: m, args })
              return b
            }
          }
          b.then = (ok: (v: Result) => unknown, bad?: (e: unknown) => unknown) => {
            const run = async (): Promise<Result> => {
              if (WRITES.includes(call.ops[0].method)) {
                const err = await fake.onWrite(call)
                return { data: null, error: err }
              }
              if (fake.readError(call)) return { data: null, error: { message: 'read failed' } }
              const rows = apply(fake.tables[`${schema}.${table}`] ?? [], call.ops.slice(1))
              const single = call.ops.some((o) => o.method === 'maybeSingle')
              return { data: single ? (rows[0] ?? null) : rows, error: null }
            }
            return run().then(ok, bad)
          }
          return b
        },
        async rpc(fn: string, args: Record<string, unknown> = {}): Promise<Result> {
          fake.rpcCalls.push({ schema, fn, args })
          const h = fake.rpcs[`${schema}.${fn}`]
          if (!h) return { data: null, error: { message: `unexpected rpc ${schema}.${fn}` } }
          return { data: h(args), error: null }
        },
      }
    },
  }
  return fake
}

export const fake = createFake()

/** The module `vi.mock('.../lib/supabase', ...)` should return. */
export const supabaseModule = {
  supabaseConfigured: true,
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: { user: { id: 'user-1' } } } }),
      signOut: async () => ({ error: null }),
      updateUser: async () => ({ error: null }),
    },
    schema: (s: string) => fake.schema(s),
  },
  nutrition: () => fake.schema('nutrition'),
  core: () => fake.schema('core'),
  drums: () => fake.schema('drums'),
}
