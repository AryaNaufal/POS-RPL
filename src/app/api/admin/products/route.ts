import { NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/auth/admin-request";
import { createServiceClient } from "@/lib/supabase/service";
import { writeAuditLogSafe } from "@/lib/audit/write-audit-log";

const PLACEHOLDER_IMAGE_URL = "https://placehold.co/600x400";

function normalizeSku(value: string) {
  return value.trim().toUpperCase().replace(/\s+/g, "-");
}

export async function GET(request: Request) {
  const auth = await requireAdminSession();
  if (!auth.ok) {
    return auth.response;
  }

  const { searchParams } = new URL(request.url);
  const keyword = searchParams.get("keyword")?.trim();

  const supabase = createServiceClient();
  let query = supabase
    .from("products")
    .select(
      "id, sku, name, image_url, sell_price, buy_price, min_stock, is_active, category_id, unit_id, product_categories(name), product_units(name, symbol)"
    )
    .order("created_at", { ascending: false });

  if (keyword) {
    query = query.or(`name.ilike.%${keyword}%,sku.ilike.%${keyword}%`);
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ data: data ?? [] });
}

export async function POST(request: Request) {
  const auth = await requireAdminSession();
  if (!auth.ok) {
    return auth.response;
  }

  const body = (await request.json().catch(() => null)) as
    | {
        sku?: string;
        name?: string;
        categoryId?: string | null;
        category_id?: string | null;
        unitId?: string | null;
        unit_id?: string | null;
        buyPrice?: number;
        buy_price?: number;
        sellPrice?: number;
        sell_price?: number;
        minStock?: number;
        min_stock?: number;
        trackStock?: boolean;
        track_stock?: boolean;
        imageUrl?: string | null;
        image_url?: string | null;
      }
    | null;

  if (!body?.sku || !body?.name) {
    return NextResponse.json({ error: "SKU dan nama produk wajib diisi" }, { status: 400 });
  }

  const buyPriceRaw = body.buyPrice !== undefined ? body.buyPrice : body.buy_price;
  const sellPriceRaw = body.sellPrice !== undefined ? body.sellPrice : body.sell_price;
  const minStockRaw = body.minStock !== undefined ? body.minStock : body.min_stock;

  const buyPrice = Number(buyPriceRaw ?? 0);
  const sellPrice = Number(sellPriceRaw ?? 0);
  const minStock = Number(minStockRaw ?? 0);

  if (buyPrice < 0 || sellPrice < 0 || minStock < 0) {
    return NextResponse.json({ error: "Nilai harga/stok tidak valid" }, { status: 400 });
  }

  const categoryId = body.categoryId !== undefined ? body.categoryId : body.category_id;
  const unitId = body.unitId !== undefined ? body.unitId : body.unit_id;
  const trackStock = body.trackStock !== undefined ? body.trackStock : body.track_stock;
  const imageUrlRaw = body.imageUrl !== undefined ? body.imageUrl : body.image_url;

  const supabase = createServiceClient();
  const { data, error } = await supabase
    .from("products")
    .insert({
      sku: normalizeSku(body.sku),
      name: body.name.trim(),
      category_id: categoryId || null,
      unit_id: unitId || null,
      buy_price: buyPrice,
      sell_price: sellPrice,
      min_stock: minStock,
      track_stock: trackStock ?? true,
      image_url: imageUrlRaw?.trim() || PLACEHOLDER_IMAGE_URL,
      is_active: true,
    })
    .select("id")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  await writeAuditLogSafe({
    actorUserId: auth.session.userId,
    action: "product.create",
    entityType: "products",
    entityId: data.id,
    afterData: {
      sku: normalizeSku(body.sku),
      name: body.name.trim(),
      categoryId: body.categoryId || null,
      unitId: body.unitId || null,
      buyPrice,
      sellPrice,
      minStock,
      trackStock: body.trackStock ?? true,
      imageUrl: body.imageUrl?.trim() || PLACEHOLDER_IMAGE_URL,
      isActive: true,
    },
  });

  return NextResponse.json({ data });
}

