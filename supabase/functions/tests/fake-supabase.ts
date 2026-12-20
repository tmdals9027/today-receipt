// 테스트용 메모리 DB. 함수들이 쓰는 supabase-js 기능만 흉내 내요.
type Row = Record<string, unknown>;
export const db: Record<string, Row[]> = {};

export function createClient() {
  return { from: (table: string) => new Query((db[table] ??= [])) };
}

class Query {
  private filters: ((r: Row) => boolean)[] = [];
  private run: () => Row[] = () => this.rows.filter((r) => this.filters.every((f) => f(r)));
  private rows: Row[];
  constructor(rows: Row[]) {
    this.rows = rows;
  }
  select() { return this; }
  order() { return this; }
  limit() { return this; }
  eq(k: string, v: unknown) { this.filters.push((r) => r[k] === v); return this; }
  neq(k: string, v: unknown) { this.filters.push((r) => r[k] !== v); return this; }
  in(k: string, v: unknown[]) { this.filters.push((r) => v.includes(r[k])); return this; }
  insert(row: Row) {
    const saved = { id: crypto.randomUUID(), ...row };
    this.rows.push(saved);
    this.run = () => [saved];
    return this;
  }
  upsert(row: Row) { return this.insert(row); }
  update(patch: Row) {
    const find = this.run;
    this.run = () => find().map((r) => Object.assign(r, patch));
    return this;
  }
  delete() {
    const find = this.run;
    this.run = () => {
      const gone = find();
      gone.forEach((r) => this.rows.splice(this.rows.indexOf(r), 1));
      return gone;
    };
    return this;
  }
  async maybeSingle() { return { data: this.run()[0] ?? null, error: null }; }
  single() { return this.maybeSingle(); }
  then(resolve: (v: { data: Row[]; error: null }) => void) {
    resolve({ data: this.run(), error: null });
  }
}
