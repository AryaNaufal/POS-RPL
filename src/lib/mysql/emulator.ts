import { randomUUID } from "node:crypto";
import pool from "../mysql";

const uuidTables = [
  "users",
  "stores",
  "user_store_roles",
  "customers",
  "suppliers",
  "product_units",
  "product_categories",
  "products",
  "product_stocks",
  "cashier_shifts",
  "sales",
  "sale_items",
  "sale_payments",
  "purchases",
  "purchase_items",
  "stock_movements",
  "cash_movements",
  "expenses",
  "password_reset_tokens"
];

class MySqlQueryBuilder {
  private table: string;
  private method: "SELECT" | "INSERT" | "UPDATE" | "DELETE" = "SELECT";
  private selectFields: string = "*";
  private insertData: any = null;
  private updateData: any = null;
  private filters: Array<{ col: string; op: string; val: any; orExpr?: string }> = [];
  private orders: Array<{ col: string; ascending: boolean }> = [];
  private limitCount: number | null = null;
  private isSingle = false;
  private isMaybeSingle = false;
  private countOption: string | null = null;
  private headOption = false;
  private isUpsert = false;
  private isJoinActive = false;

  constructor(table: string) {
    this.table = table;
  }

  select<T = any>(fields?: string, options?: { count?: string; head?: boolean }) {
    if (fields) this.selectFields = fields;
    if (options?.count) this.countOption = options.count;
    if (options?.head) this.headOption = options.head;
    return this;
  }

  insert<T = any>(data: any) {
    this.method = "INSERT";
    this.insertData = data;
    return this;
  }

  update<T = any>(data: any) {
    this.method = "UPDATE";
    this.updateData = data;
    return this;
  }

  upsert<T = any>(data: any, options?: any) {
    this.method = "INSERT";
    this.insertData = data;
    this.isUpsert = true;
    return this;
  }

  delete<T = any>() {
    this.method = "DELETE";
    return this;
  }

  ilike(col: string, val: string) {
    this.filters.push({ col, op: "ilike", val });
    return this;
  }

  is(col: string, val: any) {
    if (val === null) {
      this.filters.push({ col, op: "IS NULL", val: null });
    } else {
      this.filters.push({ col, op: "=", val });
    }
    return this;
  }

  eq(col: string, val: any) {
    this.filters.push({ col, op: "=", val });
    return this;
  }

  neq(col: string, val: any) {
    this.filters.push({ col, op: "!=", val });
    return this;
  }

  lt(col: string, val: any) {
    this.filters.push({ col, op: "<", val });
    return this;
  }

  lte(col: string, val: any) {
    this.filters.push({ col, op: "<=", val });
    return this;
  }

  gt(col: string, val: any) {
    this.filters.push({ col, op: ">", val });
    return this;
  }

  gte(col: string, val: any) {
    this.filters.push({ col, op: ">=", val });
    return this;
  }

  in(col: string, arr: any[]) {
    this.filters.push({ col, op: "IN", val: arr });
    return this;
  }

  or(expr: string) {
    this.filters.push({ col: "", op: "OR", val: null, orExpr: expr });
    return this;
  }

  order(col: string, options?: { ascending?: boolean }) {
    this.orders.push({ col, ascending: options?.ascending ?? true });
    return this;
  }

  limit(n: number) {
    this.limitCount = n;
    return this;
  }

  single<T = any>() {
    this.isSingle = true;
    return this;
  }

  maybeSingle<T = any>() {
    this.isMaybeSingle = true;
    return this;
  }

  // Promise compatibility
  async then(onfulfilled?: (value: any) => any, onrejected?: (reason: any) => any) {
    try {
      const result = await this.execute();
      if (onfulfilled) return onfulfilled(result);
      return result;
    } catch (err) {
      if (onrejected) return onrejected(err);
      throw err;
    }
  }

  private async execute(): Promise<{ data: any; error: any; count: number | null }> {
    this.isJoinActive = false;
    try {
      if (this.method === "SELECT") {
        return await this.executeSelect();
      } else if (this.method === "INSERT") {
        return await this.executeInsert();
      } else if (this.method === "UPDATE") {
        return await this.executeUpdate();
      } else if (this.method === "DELETE") {
        return await this.executeDelete();
      }
      throw new Error(`Unsupported method: ${this.method}`);
    } catch (err: any) {
      console.error("Emulator SQL Error:", err);
      return { data: null, error: { message: err.message || String(err) }, count: null };
    }
  }

  private getAliasedColumn(col: string): string {
    if (this.method !== "SELECT" || !this.isJoinActive) {
      return `\`${col}\``;
    }

    let mainAlias = "";
    const joinTableAliases: Record<string, string> = {};

    if (this.table === "products") {
      mainAlias = "p";
      joinTableAliases["product_categories"] = "pc";
      joinTableAliases["product_units"] = "pu";
    } else if (this.table === "user_store_roles") {
      mainAlias = "usr";
      joinTableAliases["stores"] = "s";
      joinTableAliases["roles"] = "r";
    } else if (this.table === "product_stocks") {
      mainAlias = "ps";
      joinTableAliases["products"] = "p";
      joinTableAliases["stores"] = "s";
    } else if (this.table === "sales") {
      mainAlias = "s";
      joinTableAliases["customers"] = "c";
      joinTableAliases["users"] = "u";
      joinTableAliases["stores"] = "st";
    } else if (this.table === "purchases") {
      mainAlias = "p";
      joinTableAliases["suppliers"] = "s";
      joinTableAliases["users"] = "u";
      joinTableAliases["stores"] = "st";
    } else if (this.table === "stock_movements") {
      mainAlias = "sm";
      joinTableAliases["products"] = "p";
      joinTableAliases["stores"] = "s";
      joinTableAliases["users"] = "u";
    }

    const hasJoins = mainAlias !== "";

    if (!hasJoins) {
      return `\`${col}\``;
    }

    if (col.includes(".")) {
      const parts = col.split(".");
      const tablePart = parts[0];
      const colPart = parts[1];
      const alias = joinTableAliases[tablePart] || tablePart;
      return `\`${alias}\`.\`${colPart}\``;
    }

    return `\`${mainAlias}\`.\`${col}\``;
  }

  private buildWhereClause(): { clause: string; values: any[] } {
    const clauses: string[] = [];
    const values: any[] = [];

    for (const f of this.filters) {
      if (f.op === "OR") {
        if (f.orExpr) {
          const parts = f.orExpr.split(",");
          const subClauses: string[] = [];
          for (const part of parts) {
            // Expression: "col.op.val" or "col.ilike.%val%"
            const match = part.match(/^([^.]+)\.([^.]+)\.(.+)$/);
            if (match) {
              const [, col, op, valStr] = match;
              let val: any = valStr;
              if (val.startsWith("%") && val.endsWith("%")) {
                val = val.slice(1, -1);
              }
              const aliasedCol = this.getAliasedColumn(col);
              if (op === "ilike" || op === "like") {
                subClauses.push(`${aliasedCol} LIKE ?`);
                values.push(`%${val}%`);
              } else {
                subClauses.push(`${aliasedCol} = ?`);
                values.push(val);
              }
            }
          }
          if (subClauses.length > 0) {
            clauses.push(`(${subClauses.join(" OR ")})`);
          }
        }
      } else if (f.op === "IN") {
        if (Array.isArray(f.val) && f.val.length > 0) {
          const placeholders = f.val.map(() => "?").join(", ");
          const aliasedCol = this.getAliasedColumn(f.col);
          clauses.push(`${aliasedCol} IN (${placeholders})`);
          values.push(...f.val);
        } else {
          clauses.push("1 = 0");
        }
      } else if (f.op === "IS NULL") {
        const aliasedCol = this.getAliasedColumn(f.col);
        clauses.push(`${aliasedCol} IS NULL`);
      } else {
        const aliasedCol = this.getAliasedColumn(f.col);
        clauses.push(`${aliasedCol} ${f.op} ?`);
        values.push(f.val);
      }
    }

    const clause = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
    return { clause, values };
  }

  private async executeSelect(): Promise<{ data: any; error: any; count: number | null }> {
    let sql = `SELECT * FROM \`${this.table}\``;
    let queryValues: any[] = [];

    // Table specific Join substitutions
    let hasJoins = false;
    let joinPostProcess: ((rows: any[]) => Promise<void>) | null = null;

    if (this.table === "products" && (this.selectFields.includes("product_categories") || this.selectFields.includes("product_units"))) {
      sql = `
        SELECT 
          p.*, 
          pc.name AS cat_name, 
          pu.name AS unit_name, 
          pu.symbol AS unit_symbol 
        FROM \`products\` p
        LEFT JOIN \`product_categories\` pc ON p.category_id = pc.id
        LEFT JOIN \`product_units\` pu ON p.unit_id = pu.id
      `;
      hasJoins = true;
      joinPostProcess = async (rows) => {
        for (const row of rows) {
          row.product_categories = row.cat_name ? { name: row.cat_name } : null;
          row.product_units = row.unit_name ? { name: row.unit_name, symbol: row.unit_symbol } : null;
          delete row.cat_name;
          delete row.unit_name;
          delete row.unit_symbol;
        }
      };
    } else if (this.table === "user_store_roles" && (this.selectFields.includes("stores") || this.selectFields.includes("roles"))) {
      const isInner = this.selectFields.includes("roles!inner");
      sql = `
        SELECT 
          usr.*, 
          s.id AS store_id_join, 
          s.code AS store_code_join, 
          s.name AS store_name_join, 
          r.id AS role_id_join, 
          r.code AS role_code_join, 
          r.name AS role_name_join 
        FROM \`user_store_roles\` usr
        LEFT JOIN \`stores\` s ON usr.store_id = s.id
        ${isInner ? "INNER" : "LEFT"} JOIN \`roles\` r ON usr.role_id = r.id
      `;
      hasJoins = true;
      joinPostProcess = async (rows) => {
        for (const row of rows) {
          row.stores = row.store_id_join ? { id: row.store_id_join, code: row.store_code_join, name: row.store_name_join } : null;
          row.roles = row.role_id_join ? { id: row.role_id_join, code: row.role_code_join, name: row.role_name_join } : null;
          delete row.store_id_join;
          delete row.store_code_join;
          delete row.store_name_join;
          delete row.role_id_join;
          delete row.role_code_join;
          delete row.role_name_join;
        }
      };
    } else if (this.table === "product_stocks" && (this.selectFields.includes("products") || this.selectFields.includes("stores"))) {
      sql = `
        SELECT 
          ps.*, 
          p.id AS prod_id_join, 
          p.sku AS prod_sku_join, 
          p.barcode AS prod_barcode_join, 
          p.name AS prod_name_join, 
          p.min_stock AS prod_min_stock_join, 
          p.buy_price AS prod_buy_price_join, 
          p.sell_price AS prod_sell_price_join,
          pu.symbol AS unit_symbol_join,
          s.id AS store_id_join,
          s.name AS store_name_join
        FROM \`product_stocks\` ps
        LEFT JOIN \`products\` p ON ps.product_id = p.id
        LEFT JOIN \`product_units\` pu ON p.unit_id = pu.id
        LEFT JOIN \`stores\` s ON ps.store_id = s.id
      `;
      hasJoins = true;
      joinPostProcess = async (rows) => {
        for (const row of rows) {
          row.products = row.prod_id_join ? {
            id: row.prod_id_join,
            sku: row.prod_sku_join,
            barcode: row.prod_barcode_join,
            name: row.prod_name_join,
            min_stock: row.prod_min_stock_join,
            buy_price: row.prod_buy_price_join,
            sell_price: row.prod_sell_price_join,
            product_units: row.unit_symbol_join ? { symbol: row.unit_symbol_join } : null
          } : null;
          row.stores = row.store_id_join ? { id: row.store_id_join, name: row.store_name_join } : null;
          delete row.prod_id_join;
          delete row.prod_sku_join;
          delete row.prod_barcode_join;
          delete row.prod_name_join;
          delete row.prod_min_stock_join;
          delete row.prod_buy_price_join;
          delete row.prod_sell_price_join;
          delete row.unit_symbol_join;
          delete row.store_id_join;
          delete row.store_name_join;
        }
      };
    } else if (this.table === "sales") {
      sql = `
        SELECT 
          s.*, 
          c.name AS cust_name_join, 
          c.phone AS cust_phone_join, 
          u.name AS cashier_name_join, 
          st.name AS store_name_join 
        FROM \`sales\` s
        LEFT JOIN \`customers\` c ON s.customer_id = c.id
        LEFT JOIN \`users\` u ON s.cashier_id = u.id
        LEFT JOIN \`stores\` st ON s.store_id = st.id
      `;
      hasJoins = true;
      joinPostProcess = async (rows) => {
        const saleIds = rows.map((r) => r.id);
        
        let allItems: any[] = [];
        let allPayments: any[] = [];

        if (saleIds.length > 0 && this.selectFields.includes("sale_items")) {
          const [itemRows] = await pool.query(`SELECT * FROM \`sale_items\` WHERE \`sale_id\` IN (${saleIds.map(() => "?").join(", ")})`, saleIds);
          allItems = itemRows as any[];
        }
        if (saleIds.length > 0 && this.selectFields.includes("sale_payments")) {
          const [paymentRows] = await pool.query(`SELECT * FROM \`sale_payments\` WHERE \`sale_id\` IN (${saleIds.map(() => "?").join(", ")})`, saleIds);
          allPayments = paymentRows as any[];
        }

        for (const row of rows) {
          row.customers = row.cust_name_join ? { name: row.cust_name_join, phone: row.cust_phone_join } : null;
          row.cashier = row.cashier_name_join ? { name: row.cashier_name_join } : null;
          row.stores = row.store_name_join ? { name: row.store_name_join } : null;
          
          if (this.selectFields.includes("sale_items")) {
            row.sale_items = allItems.filter((i) => i.sale_id === row.id);
          }
          if (this.selectFields.includes("sale_payments")) {
            row.sale_payments = allPayments.filter((p) => p.sale_id === row.id);
          }

          delete row.cust_name_join;
          delete row.cust_phone_join;
          delete row.cashier_name_join;
          delete row.store_name_join;
        }
      };
    } else if (this.table === "purchases") {
      sql = `
        SELECT 
          p.*, 
          s.name AS supp_name_join, 
          s.phone AS supp_phone_join, 
          u.name AS creator_name_join, 
          st.name AS store_name_join 
        FROM \`purchases\` p
        LEFT JOIN \`suppliers\` s ON p.supplier_id = s.id
        LEFT JOIN \`users\` u ON p.created_by = u.id
        LEFT JOIN \`stores\` st ON p.store_id = st.id
      `;
      hasJoins = true;
      joinPostProcess = async (rows) => {
        const purchaseIds = rows.map((r) => r.id);
        let allItems: any[] = [];

        if (purchaseIds.length > 0 && this.selectFields.includes("purchase_items")) {
          const [itemRows] = await pool.query(`SELECT * FROM \`purchase_items\` WHERE \`purchase_id\` IN (${purchaseIds.map(() => "?").join(", ")})`, purchaseIds);
          allItems = itemRows as any[];
        }

        for (const row of rows) {
          row.suppliers = row.supp_name_join ? { name: row.supp_name_join, phone: row.supp_phone_join } : null;
          row.creator = row.creator_name_join ? { name: row.creator_name_join } : null;
          row.stores = row.store_name_join ? { name: row.store_name_join } : null;

          if (this.selectFields.includes("purchase_items")) {
            row.purchase_items = allItems.filter((i) => i.purchase_id === row.id);
          }

          delete row.supp_name_join;
          delete row.supp_phone_join;
          delete row.creator_name_join;
          delete row.store_name_join;
        }
      };
    } else if (this.table === "stock_movements") {
      sql = `
        SELECT 
          sm.*, 
          p.sku AS prod_sku_join, 
          p.name AS prod_name_join, 
          s.name AS store_name_join, 
          u.name AS creator_name_join 
        FROM \`stock_movements\` sm
        LEFT JOIN \`products\` p ON sm.product_id = p.id
        LEFT JOIN \`stores\` s ON sm.store_id = s.id
        LEFT JOIN \`users\` u ON sm.created_by = u.id
      `;
      hasJoins = true;
      joinPostProcess = async (rows) => {
        for (const row of rows) {
          row.products = row.prod_sku_join ? { sku: row.prod_sku_join, name: row.prod_name_join } : null;
          row.stores = row.store_name_join ? { name: row.store_name_join } : null;
          row.creator = row.creator_name_join ? { name: row.creator_name_join } : null;
          delete row.prod_sku_join;
          delete row.prod_name_join;
          delete row.store_name_join;
          delete row.creator_name_join;
        }
      };
    }

    this.isJoinActive = hasJoins;
    const { clause, values } = this.buildWhereClause();
    if (hasJoins) {
      // Modify query string depending on joins
      sql = `${sql} ${clause}`;
      queryValues = values;
    } else {
      sql = `SELECT * FROM \`${this.table}\` ${clause}`;
      queryValues = values;
    }

    // Add ordering
    if (this.orders.length > 0) {
      const orderClauses = this.orders.map((o) => `${this.getAliasedColumn(o.col)} ${o.ascending ? "ASC" : "DESC"}`);
      sql = `${sql} ORDER BY ${orderClauses.join(", ")}`;
    }

    // Add limit
    if (this.limitCount !== null) {
      sql = `${sql} LIMIT ?`;
      queryValues.push(this.limitCount);
    }

    const [rawRows] = await pool.query(sql, queryValues);
    let rows = JSON.parse(JSON.stringify(rawRows)) as any[]; // clone to mutable object

    if (joinPostProcess && rows.length > 0) {
      await joinPostProcess(rows);
    }

    // Exact count options
    let count: number | null = null;
    if (this.countOption === "exact") {
      // Find exact count matching filter
      const countSql = `SELECT COUNT(*) as total FROM \`${this.table}\` ${clause}`;
      const [countResult] = await pool.query(countSql, values);
      count = (countResult as any)[0].total;
      if (this.headOption) {
        rows = [];
      }
    }

    if (this.isSingle) {
      if (rows.length === 0) {
        throw new Error("Item tidak ditemukan.");
      }
      return { data: rows[0], error: null, count };
    }

    if (this.isMaybeSingle) {
      return { data: rows[0] || null, error: null, count };
    }

    return { data: rows, error: null, count };
  }

  private async executeInsert(): Promise<{ data: any; error: any; count: number | null }> {
    const dataArray = Array.isArray(this.insertData) ? this.insertData : [this.insertData];
    const insertedRows: any[] = [];

    for (const item of dataArray) {
      const row = { ...item };
      if (uuidTables.includes(this.table) && !row.id) {
        row.id = randomUUID();
      }

      const keys = Object.keys(row);
      const cols = keys.map((k) => `\`${k}\``).join(", ");
      const placeholders = keys.map(() => "?").join(", ");
      const values = keys.map((k) => {
        const val = row[k];
        if (val !== null && typeof val === "object") {
          return JSON.stringify(val);
        }
        if (typeof val === "boolean") {
          return val ? 1 : 0;
        }
        return val;
      });

      let sql = `INSERT INTO \`${this.table}\` (${cols}) VALUES (${placeholders})`;
      if (this.isUpsert) {
        const updates = keys.filter((k) => k !== "id").map((k) => `\`${k}\` = VALUES(\`${k}\`)`).join(", ");
        if (updates) {
          sql = `${sql} ON DUPLICATE KEY UPDATE ${updates}`;
        }
      }
      await pool.query(sql, values);

      // Fetch the inserted row back
      const [fetchResult] = await pool.query(`SELECT * FROM \`${this.table}\` WHERE \`id\` = ?`, [row.id || ""]);
      const fetchedRow = (fetchResult as any)[0];
      if (fetchedRow) {
        insertedRows.push(JSON.parse(JSON.stringify(fetchedRow)));
      }
    }

    const returnData = Array.isArray(this.insertData) ? insertedRows : insertedRows[0];
    
    if (this.isSingle) {
      if (insertedRows.length === 0) throw new Error("Gagal menginsert data.");
      return { data: insertedRows[0], error: null, count: null };
    }
    
    return { data: returnData, error: null, count: null };
  }

  private async executeUpdate(): Promise<{ data: any; error: any; count: number | null }> {
    const { clause, values: whereValues } = this.buildWhereClause();
    if (!clause) {
      throw new Error("Update query must have filters.");
    }

    // Determine matching rows to update
    const [matchingRows] = await pool.query(`SELECT \`id\` FROM \`${this.table}\` ${clause}`, whereValues);
    const idsToUpdate = (matchingRows as any[]).map((r) => r.id);

    if (idsToUpdate.length === 0) {
      return { data: this.isSingle ? null : [], error: null, count: null };
    }

    const keys = Object.keys(this.updateData);
    const setClause = keys.map((k) => `\`${k}\` = ?`).join(", ");
    const updateValues = keys.map((k) => {
      const val = this.updateData[k];
      if (val !== null && typeof val === "object") {
        return JSON.stringify(val);
      }
      if (typeof val === "boolean") {
        return val ? 1 : 0;
      }
      return val;
    });

    const updateSql = `UPDATE \`${this.table}\` SET ${setClause} ${clause}`;
    await pool.query(updateSql, [...updateValues, ...whereValues]);

    // Fetch the updated rows back
    const placeholders = idsToUpdate.map(() => "?").join(", ");
    const [fetchedRows] = await pool.query(`SELECT * FROM \`${this.table}\` WHERE \`id\` IN (${placeholders})`, idsToUpdate);
    const rows = JSON.parse(JSON.stringify(fetchedRows)) as any[];

    if (this.isSingle) {
      return { data: rows[0] || null, error: null, count: null };
    }

    return { data: rows, error: null, count: null };
  }

  private async executeDelete(): Promise<{ data: any; error: any; count: number | null }> {
    const { clause, values } = this.buildWhereClause();
    if (!clause) {
      throw new Error("Delete query must have filters.");
    }

    // Fetch matching rows first
    const [matchingRows] = await pool.query(`SELECT * FROM \`${this.table}\` ${clause}`, values);
    const rows = JSON.parse(JSON.stringify(matchingRows)) as any[];

    const deleteSql = `DELETE FROM \`${this.table}\` ${clause}`;
    await pool.query(deleteSql, values);

    return { data: rows, error: null, count: null };
  }
}

export function createMySqlEmulator() {
  return {
    from<T = any>(table: string): any {
      return new MySqlQueryBuilder(table);
    },
  };
}
