import { choiceType } from "../_engine/choice";
import bank from "./bank.json";
import { how } from "./how";

export default choiceType(
  { name: "misleading-stat", title: "Spot the trick", description: "Find how a true number or chart tells the wrong story.", skill: "Trains seeing through statistics", area: "Analytics", seconds: 150 },
  how,
  bank,
  { chart: "any", real: true },
);
