// Tool-result helpers shared by the nutrition and drums tools.
export type Result = { content: { type: "text"; text: string }[]; isError?: boolean };
export const ok = (text: string): Result => ({ content: [{ type: "text", text }] });
export const fail = (text: string): Result => ({ content: [{ type: "text", text }], isError: true });
export const json = (v: unknown): Result => ok(JSON.stringify(v, null, 2));

export function guard<A>(fn: (a: A) => Promise<Result>) {
  return async (a: A): Promise<Result> => {
    try {
      return await fn(a);
    } catch (e) {
      const msg = (e as { message?: string }).message ?? String(e);
      return fail(`error: ${msg}`);
    }
  };
}
