import { NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/auth/admin-request";
import { createServiceClient } from "@/lib/supabase/service";
import { writeAuditLogSafe } from "@/lib/audit/write-audit-log";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ productId: string }> }
) {
  const auth = await requireAdminSession();
  if (!auth.ok) {
    return auth.response;
  }

  const { productId } = await context.params;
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
        isActive?: boolean;
        is_active?: boolean;
      }
    | null;

  if (!productId || !body) {
    return NextResponse.json({ error: "Request tidak valid" }, { status: 400 });
  }

  const payload: Record<string, unknown> = {};
  if (typeof body.sku === "string" && body.sku.trim()) payload.sku = body.sku.trim().toUpperCase().replace(/\s+/g, "-");
  if (typeof body.name === "string" && body.name.trim()) payload.name = body.name.trim();

  const categoryId = body.categoryId !== undefined ? body.categoryId : body.category_id;
  if (typeof categoryId === "string") payload.category_id = categoryId || null;

  const unitId = body.unitId !== undefined ? body.unitId : body.unit_id;
  if (typeof unitId === "string") payload.unit_id = unitId || null;

  const buyPrice = body.buyPrice !== undefined ? body.buyPrice : body.buy_price;
  if (typeof buyPrice === "number" && buyPrice >= 0) payload.buy_price = buyPrice;

  const sellPrice = body.sellPrice !== undefined ? body.sellPrice : body.sell_price;
  if (typeof sellPrice === "number" && sellPrice >= 0) payload.sell_price = sellPrice;

  const minStock = body.minStock !== undefined ? body.minStock : body.min_stock;
  if (typeof minStock === "number" && minStock >= 0) payload.min_stock = minStock;

  const trackStock = body.trackStock !== undefined ? body.trackStock : body.track_stock;
  if (typeof trackStock === "boolean") payload.track_stock = trackStock;

  const imageUrl = body.imageUrl !== undefined ? body.imageUrl : body.image_url;
  if (typeof imageUrl === "string") payload.image_url = imageUrl.trim() || null;

  const isActive = body.isActive !== undefined ? body.isActive : body.is_active;
  if (typeof isActive === "boolean") payload.is_active = isActive;

  if (Object.keys(payload).length === 0) {
    return NextResponse.json({ error: "Tidak ada data untuk diupdate" }, { status: 400 });
  }

  const supabase = createServiceClient();
  const { data: beforeProduct, error: beforeError } = await supabase
    .from("products")
    .select("id, sku, name, category_id, unit_id, buy_price, sell_price, min_stock, track_stock, image_url, is_active")
    .eq("id", productId)
    .maybeSingle();

  if (beforeError) {
    return NextResponse.json({ error: beforeError.message }, { status: 400 });
  }
  if (!beforeProduct) {
    return NextResponse.json({ error: "Produk tidak ditemukan" }, { status: 404 });
  }

  const { data, error } = await supabase
    .from("products")
    .update(payload)
    .eq("id", productId)
    .select("id")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  await writeAuditLogSafe({
    actorUserId: auth.session.userId,
    action: "product.update",
    entityType: "products",
    entityId: data.id,
    beforeData: beforeProduct,
    afterData: data,
  });

  return NextResponse.json({ data });
}
