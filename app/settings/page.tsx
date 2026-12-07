import Link from "next/link";
import { getDb, getSettings } from "../../engine/db";
import { DELETE_PHRASE } from "../../engine/setup";
import DeleteWorld from "../_world/DeleteWorld";
import { isDemo } from "../_lib/auth";
import { requireOwner } from "../_lib/owner";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  await requireOwner("/settings");
  const settings = await getSettings(await getDb());
  return (
    <main className="shell">
      <header className="page-head">
        <Link href="/" className="label back">
          ← Back to map
        </Link>
        <p className="label">Castaway World · Settings</p>
        <h1 className="page-h1">Settings</h1>
      </header>
      <section className="box">
        <h2 className="box-title">Setup</h2>
        <p className="muted">Name, time zone, projects, what counts, sources, puzzles and quests.</p>
        <div className="button-row">
          <Link href="/setup?step=1" className="btn btn-secondary">
            Reopen the setup wizard
          </Link>
          <Link href="/avatar" className="btn btn-secondary">
            Edit your avatar
          </Link>
        </div>
      </section>
      <section className="box">
        <h2 className="box-title">Export</h2>
        <p className="muted">Every event, task, purchase, quest, project and setting, in one JSON file. Your API key is left out.</p>
        <div className="button-row">
          <a href="/settings/export" className="btn btn-secondary" download>
            Export everything
          </a>
        </div>
      </section>
      <DeleteWorld phrase={DELETE_PHRASE} after={isDemo() ? "/" : "/setup"} />
    </main>
  );
}
