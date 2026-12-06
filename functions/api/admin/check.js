import { requireOwner, json } from "../../_shared/admin.js";

export async function onRequestGet(context) {
  const result = await requireOwner(context);
  if (result.response) return result.response;
  return json({ isOwner: true, userId: result.user.id });
}
