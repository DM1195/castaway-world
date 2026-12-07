import { getDb, getSettings } from "../../engine/db";
import { parseAvatar } from "../../engine/setup";
import { defaultAvatar } from "../../engine/avatar";
import AvatarBuilder from "../_world/AvatarBuilder";
import { requireOwner } from "../_lib/owner";

export const dynamic = "force-dynamic";

export default async function AvatarPage() {
  await requireOwner("/avatar");
  const settings = await getSettings(await getDb());
  return (
    <main className="shell">
      <header className="page-head">
        <p className="label">World · Avatar</p>
        <h1 className="page-h1">Build your avatar</h1>
        <p className="lede">Blocky, like your world. No photo needed.</p>
      </header>
      <AvatarBuilder initial={{ choice: parseAvatar(settings.avatar) ?? defaultAvatar(), companion: settings.companionType }} />
    </main>
  );
}
