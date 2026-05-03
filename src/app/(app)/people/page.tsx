// Legacy path. The People module now lives under the branch shell at
// /b/<branchId>/people; this stub keeps old bookmarks resolving by punting
// the user back to the dashboard, which knows how to route them.
import { redirect } from "next/navigation";

export default function PeoplePage() {
  redirect("/dashboard");
}
