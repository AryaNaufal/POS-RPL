const mysql = require("mysql2/promise");
const { randomBytes, scryptSync } = require("node:crypto");
const fs = require("fs");
const path = require("path");

function loadEnv() {
  const envPath = path.join(__dirname, "..", ".env");
  if (fs.existsSync(envPath)) {
    console.log("Loading .env file...");
    const content = fs.readFileSync(envPath, "utf-8");
    content.split("\n").forEach((line) => {
      const trimmed = line.trim();
      if (trimmed && !trimmed.startsWith("#")) {
        const parts = trimmed.split("=");
        const key = parts[0].trim();
        let val = parts.slice(1).join("=").trim();
        if (val.startsWith('"') && val.endsWith('"')) {
          val = val.slice(1, -1);
        }
        process.env[key] = val;
      }
    });
  } else {
    console.log("No .env file found at", envPath);
  }
}

function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const derivedKey = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derivedKey}`;
}

async function main() {
  loadEnv();

  const host = process.env.MYSQL_HOST || "127.0.0.1";
  const port = Number(process.env.MYSQL_PORT || 3306);
  const user = process.env.MYSQL_USER || "root";
  const password = process.env.MYSQL_PASSWORD || "";
  const database = process.env.MYSQL_DATABASE || "pos_db";

  console.log(`Connecting to MySQL database '${database}' on ${host}:${port}...`);
  const conn = await mysql.createConnection({ host, port, user, password, database });

  try {
    // 1. Seed Roles
    console.log("Seeding roles...");
    await conn.query("INSERT IGNORE INTO roles (id, code, name) VALUES (1, 'admin', 'Admin')");
    await conn.query("INSERT IGNORE INTO roles (id, code, name) VALUES (2, 'kasir', 'Kasir')");
    await conn.query("INSERT IGNORE INTO roles (id, code, name) VALUES (3, 'owner', 'Owner')");

    // 2. Seed default Store
    console.log("Seeding store...");
    const storeId = "a0f2b789-1884-4e3e-a853-813f042d6af2";
    await conn.query(
      `INSERT IGNORE INTO stores (id, code, name, phone, address, is_active) VALUES (?, ?, ?, ?, ?, ?)`,
      [storeId, "STORE-A", "Store Utama", "081234567890", "Alamat Store Utama", 1]
    );

    // 3. Seed default Admin/Kasir users
    console.log("Seeding users...");
    const adminId = "3ad2a789-1884-4e3e-a853-813f042d6af2";
    const hashed = hashPassword("password123");

    await conn.query(
      `INSERT IGNORE INTO users (id, name, email, password_hash, is_active, approval_status, approved_at) VALUES (?, ?, ?, ?, ?, ?, NOW())`,
      [adminId, "Arya Naufal", "admin@gmail.com", hashed, 1, "approved"]
    );
    await conn.query(
      `INSERT IGNORE INTO users (id, name, email, password_hash, is_active, approval_status, approved_at) VALUES (?, ?, ?, ?, ?, ?, NOW())`,
      ["b0f2b789-1884-4e3e-a853-813f042d6af2", "Arya Kasir", "kasir@gmail.com", hashed, 1, "approved"]
    );

    // 4. Seed User Store Roles
    console.log("Seeding user store roles...");
    await conn.query(
      `INSERT IGNORE INTO user_store_roles (id, user_id, store_id, role_id, is_active) VALUES (?, ?, ?, ?, ?)`,
      ["r0f2b789-1884-4e3e-a853-813f042d6af2", adminId, storeId, 1, 1]
    );
    await conn.query(
      `INSERT IGNORE INTO user_store_roles (id, user_id, store_id, role_id, is_active) VALUES (?, ?, ?, ?, ?)`,
      ["r1f2b789-1884-4e3e-a853-813f042d6af2", adminId, storeId, 2, 1]
    );
    await conn.query(
      `INSERT IGNORE INTO user_store_roles (id, user_id, store_id, role_id, is_active) VALUES (?, ?, ?, ?, ?)`,
      ["r2f2b789-1884-4e3e-a853-813f042d6af2", "b0f2b789-1884-4e3e-a853-813f042d6af2", storeId, 2, 1]
    );

    // 5. Seed 10 Product Categories
    console.log("Seeding 10 categories...");
    const categories = [
      { id: "c1f2b789-1884-4e3e-a853-813f042d6af1", code: "CAT-BEV", name: "Minuman" },
      { id: "c2f2b789-1884-4e3e-a853-813f042d6af2", code: "CAT-FOD", name: "Makanan" },
      { id: "c3f2b789-1884-4e3e-a853-813f042d6af3", code: "CAT-GRC", name: "Kebutuhan Harian" },
      { id: "c4f2b789-1884-4e3e-a853-813f042d6af4", code: "CAT-ELC", name: "Elektronik" },
      { id: "c5f2b789-1884-4e3e-a853-813f042d6af5", code: "CAT-STN", name: "Alat Tulis Kantor" },
      { id: "c6f2b789-1884-4e3e-a853-813f042d6af6", code: "CAT-PHR", name: "Obat-obatan" },
      { id: "c7f2b789-1884-4e3e-a853-813f042d6af7", code: "CAT-COS", name: "Kosmetik" },
      { id: "c8f2b789-1884-4e3e-a853-813f042d6af8", code: "CAT-APP", name: "Pakaian" },
      { id: "c9f2b789-1884-4e3e-a853-813f042d6af9", code: "CAT-HSH", name: "Perlengkapan Rumah" },
      { id: "c102b789-1884-4e3e-a853-813f042d6af0", code: "CAT-TOY", name: "Mainan & Hobi" },
    ];
    for (const cat of categories) {
      await conn.query(`INSERT IGNORE INTO product_categories (id, code, name, is_active) VALUES (?, ?, ?, ?)`, [
        cat.id,
        cat.code,
        cat.name,
        1,
      ]);
    }

    // 6. Seed 5 Product Units
    console.log("Seeding units...");
    const units = [
      { id: "u1f2b789-1884-4e3e-a853-813f042d6af1", name: "Pcs", symbol: "Pcs" },
      { id: "u2f2b789-1884-4e3e-a853-813f042d6af2", name: "Pack", symbol: "Pack" },
      { id: "u3f2b789-1884-4e3e-a853-813f042d6af3", name: "Kilogram", symbol: "Kg" },
      { id: "u4f2b789-1884-4e3e-a853-813f042d6af4", name: "Liter", symbol: "L" },
      { id: "u5f2b789-1884-4e3e-a853-813f042d6af5", name: "Dus", symbol: "Box" },
    ];
    for (const u of units) {
      await conn.query(`INSERT IGNORE INTO product_units (id, name, symbol) VALUES (?, ?, ?)`, [u.id, u.name, u.symbol]);
    }

    // 7. Seed 5 Suppliers
    console.log("Seeding suppliers...");
    const suppliers = [
      { id: "s1f2b789-1884-4e3e-a853-813f042d6af1", code: "SUP-001", name: "PT Food Sejahtera" },
      { id: "s2f2b789-1884-4e3e-a853-813f042d6af2", code: "SUP-002", name: "CV Indo Distribusi" },
      { id: "s3f2b789-1884-4e3e-a853-813f042d6af3", code: "SUP-003", name: "PT Global Elektronindo" },
      { id: "s4f2b789-1884-4e3e-a853-813f042d6af4", code: "SUP-004", name: "CV Sumber Makmur" },
      { id: "s5f2b789-1884-4e3e-a853-813f042d6af5", code: "SUP-005", name: "PT Medika Utama" },
    ];
    for (const sup of suppliers) {
      await conn.query(
        `INSERT IGNORE INTO suppliers (id, code, name, phone, address, contact_person) VALUES (?, ?, ?, ?, ?, ?)`,
        [sup.id, sup.code, sup.name, "08122334455", "Alamat Supplier", "Contact Person"]
      );
    }

    // 8. Seed 5 Customers
    console.log("Seeding customers...");
    const customers = [
      { id: "d1f2b789-1884-4e3e-a853-813f042d6af1", code: "CUST-001", name: "Budi Santoso" },
      { id: "d2f2b789-1884-4e3e-a853-813f042d6af2", code: "CUST-002", name: "Ani Wijaya" },
      { id: "d3f2b789-1884-4e3e-a853-813f042d6af3", code: "CUST-003", name: "Citra Lestari" },
      { id: "d4f2b789-1884-4e3e-a853-813f042d6af4", code: "CUST-004", name: "Dedi Pratama" },
      { id: "d5f2b789-1884-4e3e-a853-813f042d6af5", code: "CUST-005", name: "Eka Saputra" },
    ];
    for (const cust of customers) {
      await conn.query(
        `INSERT IGNORE INTO customers (id, code, name, phone, address) VALUES (?, ?, ?, ?, ?)`,
        [cust.id, cust.code, cust.name, "0855667788", "Alamat Customer"]
      );
    }

    // 9. Seed 10 Products
    console.log("Seeding 10 products...");
    const products = [
      {
        id: "p1f2b789-1884-4e3e-a853-813f042d6af1",
        sku: "KOP-001",
        barcode: "8991234560012",
        name: "Kopi Kapal Api 165g",
        description: "Kopi bubuk instan aroma mantap",
        category_id: "c1f2b789-1884-4e3e-a853-813f042d6af1", // Minuman
        unit_id: "u1f2b789-1884-4e3e-a853-813f042d6af1", // Pcs
        buy_price: 12000,
        sell_price: 15000,
        min_stock: 5,
        qty: 25,
      },
      {
        id: "p2f2b789-1884-4e3e-a853-813f042d6af2",
        sku: "IND-001",
        barcode: "8991234560029",
        name: "Indomie Goreng",
        description: "Mie instan goreng rasa original",
        category_id: "c2f2b789-1884-4e3e-a853-813f042d6af2", // Makanan
        unit_id: "u1f2b789-1884-4e3e-a853-813f042d6af1", // Pcs
        buy_price: 2500,
        sell_price: 3100,
        min_stock: 10,
        qty: 120,
      },
      {
        id: "p3f2b789-1884-4e3e-a853-813f042d6af3",
        sku: "AQ-600",
        barcode: "8991234560036",
        name: "Aqua Botol 600ml",
        description: "Air mineral kemasan botol",
        category_id: "c1f2b789-1884-4e3e-a853-813f042d6af1", // Minuman
        unit_id: "u1f2b789-1884-4e3e-a853-813f042d6af1", // Pcs
        buy_price: 3000,
        sell_price: 4000,
        min_stock: 8,
        qty: 50,
      },
      {
        id: "p4f2b789-1884-4e3e-a853-813f042d6af4",
        sku: "BML-002",
        barcode: "8991234560043",
        name: "Minyak Goreng Bimoli 2L",
        description: "Minyak goreng kelapa sawit refill 2 liter",
        category_id: "c3f2b789-1884-4e3e-a853-813f042d6af3", // Kebutuhan Harian
        unit_id: "u4f2b789-1884-4e3e-a853-813f042d6af4", // Liter
        buy_price: 32000,
        sell_price: 36500,
        min_stock: 3,
        qty: 15,
      },
      {
        id: "p5f2b789-1884-4e3e-a853-813f042d6af5",
        sku: "LFB-085",
        barcode: "8991234560050",
        name: "Sabun Mandi Lifebuoy 85g",
        description: "Sabun mandi batang antibakteri",
        category_id: "c3f2b789-1884-4e3e-a853-813f042d6af3", // Kebutuhan Harian
        unit_id: "u1f2b789-1884-4e3e-a853-813f042d6af1", // Pcs
        buy_price: 3500,
        sell_price: 4500,
        min_stock: 5,
        qty: 40,
      },
      {
        id: "p6f2b789-1884-4e3e-a853-813f042d6af6",
        sku: "MS-LOG",
        barcode: "8991234560067",
        name: "Mouse Wireless Logitech B170",
        description: "Mouse komputer wireless dengan baterai AA",
        category_id: "c4f2b789-1884-4e3e-a853-813f042d6af4", // Elektronik
        unit_id: "u1f2b789-1884-4e3e-a853-813f042d6af1", // Pcs
        buy_price: 110000,
        sell_price: 135000,
        min_stock: 2,
        qty: 10,
      },
      {
        id: "p7f2b789-1884-4e3e-a853-813f042d6af7",
        sku: "BK-SID",
        barcode: "8991234560074",
        name: "Buku Tulis Sinar Dunia 38",
        description: "Satu pack berisi 10 buku tulis isi 38 halaman",
        category_id: "c5f2b789-1884-4e3e-a853-813f042d6af5", // Alat Tulis Kantor
        unit_id: "u2f2b789-1884-4e3e-a853-813f042d6af2", // Pack
        buy_price: 28000,
        sell_price: 34000,
        min_stock: 2,
        qty: 8,
      },
      {
        id: "p8f2b789-1884-4e3e-a853-813f042d6af8",
        sku: "MED-PAR",
        barcode: "8991234560081",
        name: "Paracetamol 500mg strip",
        description: "Obat pereda nyeri dan penurun demam 1 strip",
        category_id: "c6f2b789-1884-4e3e-a853-813f042d6af6", // Obat-obatan
        unit_id: "u2f2b789-1884-4e3e-a853-813f042d6af2", // Pack
        buy_price: 5000,
        sell_price: 7500,
        min_stock: 5,
        qty: 30,
      },
      {
        id: "p9f2b789-1884-4e3e-a853-813f042d6af9",
        sku: "PEP-190",
        barcode: "8991234560098",
        name: "Pasta Gigi Pepsodent 190g",
        description: "Pasta gigi pencegah gigi berlubang",
        category_id: "c3f2b789-1884-4e3e-a853-813f042d6af3", // Kebutuhan Harian
        unit_id: "u1f2b789-1884-4e3e-a853-813f042d6af1", // Pcs
        buy_price: 11000,
        sell_price: 13500,
        min_stock: 5,
        qty: 20,
      },
      {
        id: "p102b789-1884-4e3e-a853-813f042d6af0",
        sku: "LP-PH9",
        barcode: "8991234560104",
        name: "Lampu LED Philips 9W",
        description: "Lampu LED hemat energi warna putih",
        category_id: "c9f2b789-1884-4e3e-a853-813f042d6af9", // Perlengkapan Rumah
        unit_id: "u1f2b789-1884-4e3e-a853-813f042d6af1", // Pcs
        buy_price: 28000,
        sell_price: 35000,
        min_stock: 3,
        qty: 12,
      },
    ];

    for (const p of products) {
      // Insert product
      await conn.query(
        `INSERT IGNORE INTO products (id, sku, barcode, name, description, category_id, unit_id, buy_price, sell_price, min_stock, track_stock, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [p.id, p.sku, p.barcode, p.name, p.description, p.category_id, p.unit_id, p.buy_price, p.sell_price, p.min_stock, 1, 1]
      );

      // Insert product stock for STORE-A
      const stockId = "s-" + p.id;
      await conn.query(
        `INSERT IGNORE INTO product_stocks (id, product_id, store_id, qty_on_hand) VALUES (?, ?, ?, ?)`,
        [stockId, p.id, storeId, p.qty]
      );
    }

    console.log("Database seeded successfully!");
  } catch (error) {
    console.error("Seeding failed:", error.message);
  } finally {
    await conn.end();
  }
}

main();
