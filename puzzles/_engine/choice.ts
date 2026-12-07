// Multiple-choice puzzles with a written bank: one right option, and the most tempting wrong one explained.
// Used by flawed-argument, assumption-finder, strengthen-weaken, read-the-chart and misleading-stat.
import { z } from "zod";
import { AnswerError, pickItem, rng, shuffle, type How, type Item, type PuzzleMeta, type PuzzleType, type Scored } from "./kit";

const https = z.url({ protocol: /^https$/ });

// The smallest of 1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8 or 10 times a power of ten that is at least v. 1 when v <= 0.
export function niceMax(v: number): number {
  if (v <= 0) return 1;
  const power = Math.pow(10, Math.floor(Math.log10(v)));
  for (const m of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) {
    if (m * power >= v - 1e-9 * power) return Math.round(m * power * 1e9) / 1e9;
  }
  return 10 * power;
}

export const chartSchema = z
  .object({
    kind: z.enum(["bar", "line"]),
    title: z.string().min(3).max(80),
    // Axis titles: x under the labels, y beside the value axis.
    x: z.string().min(1).max(30),
    y: z.string().min(1).max(30),
    // "year" prints values and ticks without a thousands comma (1927, not 1,927). Default "number".
    yFormat: z.enum(["number", "year"]).optional(),
    points: z.array(z.object({ label: z.string().min(1).max(12), value: z.number().min(0) })).min(2).max(10),
    // Where the value axis starts and ends. Defaults: 0 and niceMax(the largest value).
    yMin: z.number().min(0).optional(),
    yMax: z.number().positive().optional(),
  })
  .refine((c) => {
    const values = c.points.map((p) => p.value);
    const lo = c.yMin ?? 0;
    const hi = c.yMax ?? niceMax(Math.max(...values));
    return lo <= Math.min(...values) && hi >= Math.max(...values) && lo < hi;
  }, "yMin must be at or below every value, yMax at or above every value, and yMin below yMax");
export type Chart = z.infer<typeof chartSchema>;

// chart: "none" = no chart allowed; "honest" = a chart is required, starting at zero with no yMax unless yFormat is
// "year"; "any" = an optional chart with any axis (misleading charts). real: the item says whether its numbers are
// real (then it needs two sources) or made up.
export type ChoiceOptions = { chart: "none" | "honest" | "any"; real: boolean };

export function choiceSchemas(o: ChoiceOptions): { bankItem: z.ZodType<Record<string, unknown>>; itemSchema: z.ZodType<Record<string, unknown>> } {
  const base = z.object({
    // The argument or caption. May be "" for a chart-only question.
    passage: z.string().max(800),
    ask: z.string().min(10).max(200),
    options: z.array(z.string().min(1).max(200)).min(4).max(5),
    // Index of the right option and of the most tempting wrong one, in `options` as written.
    right: z.number().int().min(0),
    why: z.string().min(20).max(400),
    trap: z.number().int().min(0),
    trapWhy: z.string().min(20).max(400),
    chart: o.chart === "none" ? z.never().optional() : o.chart === "honest" ? chartSchema : chartSchema.optional(),
    real: o.real ? z.boolean() : z.never().optional(),
    sourceUrl: o.real ? https.optional() : z.never().optional(),
    checkUrl: o.real ? https.optional() : z.never().optional(),
  });
  const rule = (i: z.infer<typeof base>, ctx: z.RefinementCtx) => {
    const issue = (message: string) => ctx.addIssue({ code: "custom", message });
    if (new Set(i.options.map((t) => t.trim().toLowerCase())).size !== i.options.length) issue("options must all differ");
    if (i.right >= i.options.length || i.trap >= i.options.length) issue("right and trap must point at an option");
    if (i.trap === i.right) issue("trap must be a wrong option");
    if (o.chart === "honest" && i.chart && i.chart.yFormat !== "year" && ((i.chart.yMin ?? 0) !== 0 || i.chart.yMax !== undefined)) {
      issue("this chart must start at zero and keep its default top, unless its values are years");
    }
    if (i.real === true && (!i.sourceUrl || !i.checkUrl || new URL(i.sourceUrl).hostname === new URL(i.checkUrl).hostname)) {
      issue("real items need sourceUrl and checkUrl on different sites");
    }
    if (i.real === false && (i.sourceUrl !== undefined || i.checkUrl !== undefined)) issue("made-up items carry no sources");
  };
  return {
    bankItem: base.extend({ id: z.string().regex(/^bank-[a-z0-9-]+$/), topic: z.string().min(1).max(40), difficulty: z.number().int().min(1).max(5) }).superRefine(rule) as unknown as z.ZodType<Record<string, unknown>>,
    itemSchema: base.superRefine(rule) as unknown as z.ZodType<Record<string, unknown>>,
  };
}

// What the browser gets. `madeUp` is true for an item of a `real: true` type whose numbers are made up.
export type ChoiceQuestion = { passage: string; ask: string; options: string[]; chart: Chart | null; madeUp: boolean };
export type ChoiceSolution = { right: number; options: string[]; why: string; trap: number; trapWhy: string; sourceUrl: string | null };

const answerSchema = z.object({ pick: z.number().int().min(0) });

export function choiceType(meta: PuzzleMeta, how: How, bank: unknown, o: ChoiceOptions): PuzzleType {
  const { bankItem, itemSchema } = choiceSchemas(o);
  const BANK: Item[] = z.array(bankItem).parse(bank).map((i) => ({ ...i, fromWork: false }) as Item);
  return {
    meta,
    how,
    itemSchema,
    hasWork: () => false,
    generate(difficulty, seed, context) {
      const rand = rng(seed);
      const item = pickItem([...context.items, ...BANK], difficulty, context, rand)!;
      const source = item.options as string[];
      const order = shuffle(
        source.map((_, i) => i),
        rand,
      );
      const options = order.map((i) => source[i]);
      const real = item.real === true;
      const question: ChoiceQuestion = { passage: String(item.passage), ask: String(item.ask), options, chart: (item.chart as Chart | undefined) ?? null, madeUp: o.real && !real };
      const solution: ChoiceSolution = {
        right: order.indexOf(Number(item.right)),
        options,
        why: String(item.why),
        trap: order.indexOf(Number(item.trap)),
        trapWhy: String(item.trapWhy),
        sourceUrl: real ? String(item.sourceUrl) : null,
      };
      return { itemId: item.id, topic: item.topic, fromWork: false, question, solution };
    },
    score({ solution, answer }): Scored {
      const s = solution as ChoiceSolution;
      const parsed = answerSchema.safeParse(answer);
      if (!parsed.success || parsed.data.pick >= s.options.length) throw new AnswerError("Pick one of the answers.");
      const { pick } = parsed.data;
      const correct = pick === s.right;
      return {
        score: correct ? 1 : 0,
        correct,
        detail: { pick, trap: pick === s.trap },
        card: {
          yours: s.options[pick],
          right: s.options[s.right],
          why: [s.why, `Tempting but wrong: "${s.options[s.trap]}" ${s.trapWhy}`],
          source: s.sourceUrl ? { label: new URL(s.sourceUrl).hostname, url: s.sourceUrl } : null,
        },
      };
    },
    stats(attempts) {
      if (attempts.length === 0) return { headline: null, metrics: [] };
      const pct = (n: number) => `${Math.round((n / attempts.length) * 100)}%`;
      const right = attempts.filter((a) => a.correct).length;
      const trapped = attempts.filter((a) => a.detail.trap === true).length;
      return { headline: `${pct(right)} right`, metrics: [{ label: "Right", value: pct(right) }, { label: "Took the tempting answer", value: pct(trapped) }] };
    },
  };
}
