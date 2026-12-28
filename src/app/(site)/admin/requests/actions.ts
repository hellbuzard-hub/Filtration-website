"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth-guards";
import { db } from "@/lib/db";
import { idSchema } from "@/lib/validation";

// The *Many forms do nothing, without failing, if the request is already gone.
async function change(formData: FormData, apply: (id: string) => Promise<unknown>) {
  await requireAdmin();
  const id = idSchema.safeParse(formData.get("id"));
  if (!id.success) return;
  await apply(id.data);
  revalidatePath("/admin/requests");
}

export async function markAnsweredAction(formData: FormData) {
  await change(formData, (id) => db().serviceRequest.updateMany({ where: { id }, data: { status: "ANSWERED" } }));
}

export async function reopenAction(formData: FormData) {
  await change(formData, (id) => db().serviceRequest.updateMany({ where: { id }, data: { status: "NEW" } }));
}

export async function deleteRequestAction(formData: FormData) {
  await change(formData, (id) => db().serviceRequest.deleteMany({ where: { id } }));
}
