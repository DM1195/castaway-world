import { choiceType } from "../_engine/choice";
import bank from "./bank.json";
import { how } from "./how";

export default choiceType(
  { name: "assumption-finder", title: "Find the assumption", description: "Find the unstated belief an argument needs to work.", skill: "Trains reading between the lines", area: "Critical reasoning", seconds: 150 },
  how,
  bank,
  { chart: "none", real: false },
);
