import { choiceType } from "../_engine/choice";
import bank from "./bank.json";
import { how } from "./how";

export default choiceType(
  { name: "read-the-chart", title: "Read the chart", description: "Answer a question from a chart: differences, ratios and trends.", skill: "Trains reading data", area: "Analytics", seconds: 120 },
  how,
  bank,
  { chart: "honest", real: true },
);
