export interface MySQLQueryClient {
  from<T = any>(table: string): MySqlQueryBuilder<T>;
}

export interface MySqlQueryBuilder<T> {
  select<R = any>(fields?: string, options?: any): MySqlQueryBuilder<R>;
  insert<R = any>(data: any, options?: any): MySqlQueryBuilder<R>;
  update<R = any>(data: any, options?: any): MySqlQueryBuilder<R>;
  upsert<R = any>(data: any, options?: any): MySqlQueryBuilder<R>;
  delete<R = any>(options?: any): MySqlQueryBuilder<R>;
  eq(col: string, val: any): MySqlQueryBuilder<T>;
  neq(col: string, val: any): MySqlQueryBuilder<T>;
  lt(col: string, val: any): MySqlQueryBuilder<T>;
  lte(col: string, val: any): MySqlQueryBuilder<T>;
  gt(col: string, val: any): MySqlQueryBuilder<T>;
  gte(col: string, val: any): MySqlQueryBuilder<T>;
  in(col: string, arr: any[]): MySqlQueryBuilder<T>;
  or(expr: string): MySqlQueryBuilder<T>;
  ilike(col: string, val: string): MySqlQueryBuilder<T>;
  is(col: string, val: any): MySqlQueryBuilder<T>;
  order(col: string, options?: any): MySqlQueryBuilder<T>;
  limit(n: number): MySqlQueryBuilder<T>;
  single<R = T>(): Promise<{ data: R; error: any; count: number | null }>;
  maybeSingle<R = T>(): Promise<{ data: R | null; error: any; count: number | null }>;
  then(
    onfulfilled?: (value: { data: T[]; error: any; count: number | null }) => any,
    onrejected?: (reason: any) => any
  ): Promise<any>;
}
