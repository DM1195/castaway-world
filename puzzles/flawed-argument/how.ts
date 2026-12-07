import type { How } from "../_engine/kit";

export const how: How = {
  summary: "Read a short argument and pick what is wrong with its reasoning. The people and numbers are made up; only the logic counts.",
  steps: [
    "Find the conclusion first: what is the argument trying to prove?",
    "Then ask what would have to be true for the reasons to prove it.",
    "Common flaws: mistaking a link for a cause, judging a group from a skewed sample, offering two options when there are more, attacking the person instead of the point.",
    "Wrong options are often true but beside the point. The right one explains why the conclusion does not follow.",
  ],
  examples: [
    { question: "Ice cream sales and sunburns rise together. So ice cream causes sunburn.", answer: "It mistakes a link for a cause.", why: "Hot, sunny weather drives both. Rising together does not mean one causes the other." },
    { question: "Everyone in my running club loves this shoe, so it is the best shoe for everyone.", answer: "It judges everyone from a skewed sample.", why: "Runners who joined a club may share needs that most people do not have." },
  ],
};
