// Event types and how they read. No Node imports: the browser uses this file too.

// Work: what really happened in a project. Each carries a project.
export const WORK_TYPES = [
  "task_opened",
  "task_done",
  "task_dropped",
  "shipped",
  "outreach_sent",
  "sale_or_client",
  "post_published",
  "article_written",
  "learning_done",
  "interview_practice",
  "metric",
  "milestone",
] as const;
// No project: a habit logged, and the daily sync's one size correction of an open task.
const PROJECTLESS_TYPES = ["habit_done", "task_sized"] as const;
// The story's own events. Only World writes them (source "builtin"); the API refuses them.
export const STORY_EVENT_TYPES = ["choice_made", "trial_solved", "settler_moved", "crafted", "built", "sold", "bought", "festival_held", "beachcombed", "furnished", "side_quest_posted", "side_quest_dropped", "world_visited", "puzzles_done", "step_taken"] as const;

export const EVENT_TYPES = [...WORK_TYPES, ...PROJECTLESS_TYPES, ...STORY_EVENT_TYPES] as const;
export type EventType = (typeof EVENT_TYPES)[number];

export const SIZES = ["small", "medium", "big"] as const;
export type Size = (typeof SIZES)[number];

// How each event type reads in the app ("from 14 task done events").
export const EVENT_LABELS: Record<EventType, string> = {
  task_opened: "task opened",
  task_done: "task done",
  task_dropped: "task set aside",
  shipped: "shipped",
  outreach_sent: "outreach",
  sale_or_client: "sale or client",
  post_published: "post",
  article_written: "article",
  learning_done: "learning",
  interview_practice: "interview practice",
  metric: "metric",
  milestone: "milestone",
  habit_done: "habit",
  task_sized: "task sized",
  choice_made: "choice",
  trial_solved: "trial solved",
  settler_moved: "settler moved",
  crafted: "crafted",
  built: "built",
  sold: "sold",
  bought: "bought",
  festival_held: "festival",
  beachcombed: "beachcombed",
  furnished: "furnished",
  side_quest_posted: "side quest",
  side_quest_dropped: "side quest let go",
  world_visited: "visit",
  puzzles_done: "15 minutes of puzzles",
  step_taken: "story step",
};
