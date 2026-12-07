import { requireOwner } from "../_lib/owner";
// The World tab is the walkable island itself, drawn by the layout. Nothing else sits over it.
export default async function WorldPage() {
  await requireOwner("/");
  return null;
}
