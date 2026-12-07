"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { Size } from "../../engine/event-types";
import type { ProjectRef } from "../../engine/world";
import { IconButton } from "./Icon";
import { addTask, finishTask, logHabitAction, moveTask, removeTask, renameTask, type Result } from "./actions";

export type BoardTask = { id: string; title: string; source: string; builtin: boolean; daysOpen: number; size: Size; quest: string | null };
export type BoardGroup = { key: string; label: string; dot: string; tasks: BoardTask[] };
export type BoardHabit = { id: string; name: string; size: Size; thisWeek: number; perWeek: number };

// The task list: quick-add, one box per project with each task's size, and a row for logging habits.
// Built-in tasks can be done, renamed, moved and deleted here; tasks from other tools are read-only mirrors.
// `canAdd`: World's quick-add, only while no task has come from a connected tool.
export default function TaskBoard({ groups, projects, habits, canAdd }: { groups: BoardGroup[]; projects: ProjectRef[]; habits: BoardHabit[]; canAdd: boolean }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const [title, setTitle] = useState("");
  const [project, setProject] = useState(projects[0]?.key ?? "");
  const [editing, setEditing] = useState<{ id: string; mode: "rename" | "move"; value: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const run = (work: () => Promise<Result>, success: string, after?: () => void) =>
    start(async () => {
      const res = await work();
      setMessage(res.ok ? { text: success, error: false } : { text: res.error, error: true });
      if (res.ok) after?.();
      router.refresh();
    });

  const said = message && (
    <p className={message.error ? "error" : "muted"} role={message.error ? "alert" : "status"}>
      {message.text}
    </p>
  );
  return (
    <>
      {!canAdd && said}
      {canAdd && (
        <section className="box">
          <h2 className="box-title">Add a task</h2>
          <form
            className="add-task"
            onSubmit={(e) => {
              e.preventDefault();
              run(() => addTask(title, project), `Added "${title.trim()}".`, () => setTitle(""));
            }}
          >
            <label className="sr-only" htmlFor="task-title">
              Task
            </label>
            <input id="task-title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="What needs doing?" maxLength={300} required />
            <label className="sr-only" htmlFor="task-project">
              Project
            </label>
            <input id="task-project" className="input" list="project-names" value={project} onChange={(e) => setProject(e.target.value)} placeholder="Project" maxLength={64} required />
            <datalist id="project-names">
              {projects.map((p) => (
                <option key={p.key} value={p.key}>
                  {p.label}
                </option>
              ))}
            </datalist>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              Add
            </button>
          </form>
          {said}
        </section>
      )}

      {groups.length > 0 && (
        <div className="project-grid">
          {groups.map((g) => (
            <section key={g.key} className="box project-box">
              <p className="label project-label">
                <span className="dot" style={{ background: g.dot }} aria-hidden /> {g.label}
              </p>
              {g.tasks.length === 0 ? (
                <p className="muted">No open tasks.</p>
              ) : (
                <ul className="rows task-rows">
                  {g.tasks.map((t) => (
                    <li key={t.id}>
                      {editing?.id === t.id ? (
                        <form
                          className="task-edit"
                          onSubmit={(e) => {
                            e.preventDefault();
                            const value = editing.value;
                            run(() => (editing.mode === "rename" ? renameTask(t.id, value) : moveTask(t.id, value)), editing.mode === "rename" ? "Renamed." : `Moved to ${value.trim()}.`, () => setEditing(null));
                          }}
                        >
                          <input
                            className="input"
                            aria-label={editing.mode === "rename" ? "New name" : "Move to project"}
                            list={editing.mode === "move" ? "project-names" : undefined}
                            value={editing.value}
                            onChange={(e) => setEditing({ ...editing, value: e.target.value })}
                            maxLength={editing.mode === "rename" ? 300 : 64}
                            autoFocus
                            required
                          />
                          <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
                            Save
                          </button>
                          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditing(null)}>
                            Cancel
                          </button>
                        </form>
                      ) : (
                        <span className="task-title">{t.title}</span>
                      )}
                      <div className="task-foot">
                        <span className="muted">{`${t.size}${t.quest ? ` · ${t.quest}` : ""} · ${t.builtin ? `${t.daysOpen}d open` : `from ${t.source}`}`}</span>
                        {t.builtin && editing?.id !== t.id && (
                          <span className="task-actions">
                            {confirmDelete === t.id ? (
                              <>
                                <span className="task-ask">Delete?</span>
                                <button type="button" className="btn btn-danger btn-sm" disabled={busy} onClick={() => run(() => removeTask(t.id), `Deleted: ${t.title}.`, () => setConfirmDelete(null))}>
                                  Delete
                                </button>
                                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setConfirmDelete(null)}>
                                  Keep
                                </button>
                              </>
                            ) : (
                              <>
                                <IconButton icon="check" label="Done" disabled={busy} onClick={() => run(() => finishTask(t.id), `Done: ${t.title}.`)} />
                                <IconButton icon="pencil" label="Rename" onClick={() => setEditing({ id: t.id, mode: "rename", value: t.title })} />
                                <IconButton icon="folder" label="Move to another project" onClick={() => setEditing({ id: t.id, mode: "move", value: g.key })} />
                                <IconButton icon="trash" label="Delete" onClick={() => setConfirmDelete(t.id)} />
                              </>
                            )}
                          </span>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>
      )}

      {habits.length > 0 && (
        <section className="box">
          <h2 className="box-title">Log a habit</h2>
          <p className="muted">Each one counts as a task of its size, now. Its goods always go to food.</p>
          <div className="log-row">
            {habits.map((h) => (
              <button key={h.id} type="button" className="btn btn-secondary" disabled={busy} onClick={() => run(() => logHabitAction(h.id), `Logged: ${h.name}.`)}>
                {`${h.name} (${h.thisWeek} of ${h.perWeek} this week)`}
              </button>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
