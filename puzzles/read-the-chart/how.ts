import type { How } from "../_engine/kit";

export const how: How = {
  summary: "Answer a question from a chart. Most need a quick sum, difference or ratio.",
  steps: [
    "Read the title and both axis labels before the numbers.",
    "Each bar or point is labeled with its value.",
    "Times as much and percent are ratios: divide. How much more is a difference: subtract.",
    "Percent change divides by the starting value, not the end value.",
    "Charts marked made-up use invented numbers. Real charts show their source after you answer.",
  ],
  examples: [
    { question: "A chart shows 40 sales in March and 50 in April. By what percent did sales rise?", answer: "25%", why: "The rise is 10, and 10 / 40 is 25%. Dividing by 50 gives 20%, which uses the wrong base.",
      show: {
        board: { passage: "", ask: "By what percent did sales rise from March to April?", options: ["10%", "20%", "25%", "125%"], chart: { kind: "bar", title: "Sales by month", x: "Month", y: "Sales", points: [{ label: "March", value: 40 }, { label: "April", value: 50 }] }, madeUp: true },
        answer: { pick: 2 },
      },
    },
    { question: "A line shows 200 in 2020 and 300 in 2022. How much did it grow per year?", answer: "50 a year", why: "It grew by 100 over two years, and 100 / 2 = 50.",
      show: {
        board: { passage: "", ask: "How much did it grow per year from 2020 to 2022?", options: ["50 a year", "100 a year", "150 a year", "300 a year"], chart: { kind: "line", title: "Members by year", x: "Year", y: "Members", points: [{ label: "2020", value: 200 }, { label: "2022", value: 300 }] }, madeUp: true },
        answer: { pick: 0 },
      },
    },
  ],
};
