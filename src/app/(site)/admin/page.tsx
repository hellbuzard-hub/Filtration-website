import { redirect } from "next/navigation";

// Requests are the only admin page so far. It checks who is asking.
export default function AdminPage() {
  redirect("/admin/requests");
}
