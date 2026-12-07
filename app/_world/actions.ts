"use server";

import { beachcomb, build, buyFloating, craft, deliverContract, dropQuest, furnish, holdFestival, moveSettler, sell, solveTrial, takeStep, type SolveResult } from "../../engine/deals";
import { getDb, type Db } from "../../engine/db";
import type { Size } from "../../engine/event-types";
import { GOODS, type Good } from "../../engine/story/types";
import { completeTask, createTask, deleteTask, editTask } from "../../engine/tasks";
import {
  addHabit,
  addProject,
  archiveHabit,
  deleteAll,
  dryRunTestEvent,
  finishSetup,
  logHabit,
  makeChoice,
  regenerateApiKey,
  renameProject,
  saveAvatar,
  saveBasics,
  setArchived,
  setCompanionType,
  setProjectDescription,
  setPuzzleOn,
  setTypeSize,
} from "../../engine/setup";
import { finishLesson, hintPuzzle, nextPick, startPuzzle, submitAnswer, type Result as PuzzleResult, type Served } from "../../engine/puzzles";
import { feedSince, type Feed } from "../../engine/world";
import { fromLocal, SEEN_KEYS, type SeenKey } from "../../engine/seen";
import { markSeen } from "../../engine/seen-store";
import { DEMO_REFUSED, isDemo } from "../_lib/auth";
import { isOwner } from "../_lib/owner";

// Every action checks the passcode cookie itself (isOwner in attempt and pollFeed), besides middleware.ts.

export type Result<T = null> = { ok: true; value: T } | { ok: false; error: string };

export async function pollFeed(cursor: string): Promise<Feed> {
  if (!(await isOwner())) throw new Error("Your session ended. Reload the page and enter your passcode.");
  return feedSince(await getDb(), cursor);
}

// Every refusal comes back as a message for the owner instead of an error page.
async function attempt<T = null>(work: () => Promise<T>): Promise<Result<T>> {
  if (!(await isOwner())) return { ok: false, error: "Your session ended. Reload the page and enter your passcode." };
  try {
    return { ok: true, value: await work() };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

// For actions with nothing to send back.
const done = (work: (db: Db) => Promise<unknown>) =>
  attempt(async () => {
    await work(await getDb());
    return null;
  });

// The public demo: anyone can play, nobody can delete it or change its settings for the next visitor.
const owned = <T,>(work: () => Promise<Result<T>>): Promise<Result<T>> => (isDemo() ? Promise.resolve({ ok: false, error: DEMO_REFUSED }) : work());

// Tasks.
export async function addTask(title: string, project: string): Promise<Result> {
  const t = title.trim();
  const p = project.trim();
  if (t.length < 1 || t.length > 300) return { ok: false, error: "Give the task a name of 1 to 300 characters." };
  if (p.length < 1 || p.length > 64) return { ok: false, error: "Pick a project, or type a new one (up to 64 characters)." };
  return done((db) => createTask(db, { title: t, project: p }));
}

export async function finishTask(id: string): Promise<Result> {
  return done((db) => completeTask(db, id));
}

export async function renameTask(id: string, title: string): Promise<Result> {
  return done((db) => editTask(db, id, { title }));
}

export async function moveTask(id: string, project: string): Promise<Result> {
  return done((db) => editTask(db, id, { project }));
}

export async function removeTask(id: string): Promise<Result> {
  return done((db) => deleteTask(db, id));
}

// Habits.
export async function logHabitAction(id: string): Promise<Result> {
  return done((db) => logHabit(db, id));
}

export async function makeChoiceAction(key: string, value: string): Promise<Result> {
  return done((db) => makeChoice(db, key, value));
}

// Island life.

export async function craftAction(item: string): Promise<Result> {
  return done((db) => craft(db, item));
}

export async function buildAction(key: string, x: number, z: number, turn: number): Promise<Result> {
  return done((db) => build(db, key, { x, z, turn }));
}

export async function sellAction(where: string, good: string, amount: number): Promise<Result> {
  if (!(GOODS as readonly string[]).includes(good)) return { ok: false, error: `There is no good called ${good}.` };
  return done((db) => sell(db, where, good as Good, amount));
}

export async function buyFloatingAction(index: number): Promise<Result> {
  return done((db) => buyFloating(db, index));
}

export async function festivalAction(): Promise<Result> {
  return done((db) => holdFestival(db));
}

// What the owner has seen (engine/seen.ts), one mark at a time, merged on the server.
export async function markSeenAction(key: SeenKey, value: unknown): Promise<Result> {
  if (!SEEN_KEYS.includes(key)) return { ok: false, error: "There is no such mark." };
  return done((db) => markSeen(db, key, value));
}

// The one-time move of a browser's old marks (its localStorage values by key) into the World.
export async function moveSeenAction(local: Record<string, string>): Promise<Result> {
  const marks = fromLocal(local);
  return done(async (db) => {
    for (const k of SEEN_KEYS) if (marks[k] !== undefined) await markSeen(db, k, marks[k]);
  });
}

export async function takeStepAction(key: string): Promise<Result> {
  return done((db) => takeStep(db, key));
}

export async function beachcombAction(pick: string): Promise<Result> {
  if (pick !== "shell" && pick !== "seaGlass" && pick !== "bottle") return { ok: false, error: "Pick one of the three." };
  return done((db) => beachcomb(db, pick));
}

export async function moveSettlerAction(settler: string, job: string): Promise<Result> {
  return done((db) => moveSettler(db, settler, job));
}

export async function furnishAction(piece: string, x: number, z: number, turn: number): Promise<Result> {
  return done((db) => furnish(db, piece, { x, z, turn }));
}

export async function dropQuestAction(quest: string): Promise<Result> {
  return done((db) => dropQuest(db, quest));
}

export async function deliverContractAction(quest: string): Promise<Result> {
  return done((db) => deliverContract(db, quest));
}

export async function solveTrialAction(key: string, answers: string[][]): Promise<Result<SolveResult>> {
  return attempt(async () => solveTrial(await getDb(), key, answers));
}

export async function addHabitAction(name: string, size: string, perWeek: number): Promise<Result> {
  return done((db) => addHabit(db, name, size, perWeek));
}

export async function archiveHabitAction(id: string): Promise<Result> {
  return done((db) => archiveHabit(db, id));
}

// Setup wizard, avatar builder and settings.

export async function saveBasicsAction(playerName: string, timeZone: string): Promise<Result> {
  return owned(() => done((db) => saveBasics(db, { playerName, timeZone })));
}

export async function addProjectAction(name: string): Promise<Result> {
  return owned(() => done((db) => addProject(db, name)));
}

export async function renameProjectAction(key: string, label: string): Promise<Result> {
  return owned(() => done((db) => renameProject(db, key, label)));
}

export async function archiveProjectAction(key: string, archived: boolean): Promise<Result> {
  return owned(() => done((db) => setArchived(db, key, archived)));
}

export async function setTypeSizeAction(type: string, size: string): Promise<Result> {
  return owned(() => done((db) => setTypeSize(db, type, size)));
}

export async function newKeyAction(): Promise<Result<string>> {
  return owned(() => attempt(async () => regenerateApiKey(await getDb())));
}

export async function testEventAction(): Promise<Result<Size | null>> {
  return attempt(async () => dryRunTestEvent(await getDb()));
}

// The avatar and the companion are picked together, in setup's first step and on /avatar.
export async function saveAvatarAction(choice: unknown, companion: string): Promise<Result> {
  return done(async (db) => {
    await saveAvatar(db, choice);
    await setCompanionType(db, companion);
  });
}

export async function finishSetupAction(): Promise<Result> {
  return owned(() => done((db) => finishSetup(db)));
}

export async function deleteWorldAction(typed: string): Promise<Result> {
  return owned(() => done((db) => deleteAll(db, typed)));
}

export async function describeProjectAction(key: string, description: string): Promise<Result> {
  return owned(() => done((db) => setProjectDescription(db, key, description)));
}

export async function setPuzzleOnAction(types: string[], on: boolean): Promise<Result> {
  return owned(() => done((db) => setPuzzleOn(db, types, on)));
}

// Puzzles.

// The type "Start", "Keep going", "Play more" and "Next puzzle" serve, picked by area weights and today's mix.
export async function nextPickAction(): Promise<Result<string>> {
  return attempt(async () => {
    const pick = await nextPick(await getDb());
    if (!pick) throw new Error("Every puzzle type is off.");
    return pick;
  });
}

// `topic` serves one of the type's themes to practise.
export async function startPuzzleAction(type: string, topic?: string): Promise<Result<Served>> {
  return attempt(async () => startPuzzle(await getDb(), type, new Date(), topic));
}

export async function hintPuzzleAction(attemptId: string, partial: unknown): Promise<Result<{ text: string }>> {
  return attempt(async () => hintPuzzle(await getDb(), attemptId, partial));
}

export async function submitAnswerAction(attemptId: string, answer: unknown): Promise<Result<PuzzleResult>> {
  return attempt(async () => submitAnswer(await getDb(), attemptId, answer));
}

// A lesson finished or skipped: the type's next puzzle is one level lower.
export async function finishLessonAction(type: string, lesson: string): Promise<Result> {
  return done((db) => finishLesson(db, type, lesson));
}
