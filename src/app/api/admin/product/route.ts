import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { adminGuard, failure } from "@/lib/api";
import { getStore } from "@/lib/store";
import { actorOf } from "@/lib/auth";
import { saveImageFile } from "@/lib/storage";
import { productSchema } from "@/lib/validation/schemas";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const guard = await adminGuard(req, true);
  if ("response" in guard) return guard.response;
  try {
    const form = await req.formData();
    const store = getStore();
    const current = await store.getProduct();
    const parsed = productSchema.safeParse({
      name: String(form.get("name") ?? ""),
      description: String(form.get("description") ?? ""),
      price: String(form.get("price") ?? ""),
      isActive: String(form.get("isActive") ?? "false") === "true",
      imageUrl: String(form.get("imageUrl") ?? current.imageUrl),
    });
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Data produk tidak valid." }, { status: 400 });
    }

    let imageUrl = parsed.data.imageUrl || current.imageUrl;
    const file = form.get("image");
    if (file instanceof File && file.size > 0) {
      const stored = await saveImageFile(file, "products", 5);
      imageUrl = stored.url;
    }

    const product = await store.updateProduct(
      {
        name: parsed.data.name,
        description: parsed.data.description,
        price: parsed.data.price,
        imageUrl,
        isActive: parsed.data.isActive,
      },
      actorOf(guard.admin)
    );
    revalidatePath("/");
    revalidatePath("/admin/products");
    return NextResponse.json({ ok: true, product });
  } catch (error) {
    return failure(error, "Gagal menyimpan produk.");
  }
}
