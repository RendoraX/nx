import { redirect } from "next/navigation";

// The dashboard layout checks the session and role; send everyone there.
export default function AdminHomePage() {
  redirect("/dashboard");
}
