import { choiceType } from "../_engine/choice";
import bank from "./bank.json";
import { how } from "./how";

export default choiceType(
  { name: "flawed-argument", title: "Spot the flaw", description: "Read a short argument and pick what is wrong with its reasoning.", skill: "Trains critical thinking", area: "Critical reasoning", seconds: 150 },
  how,
  bank,
  { chart: "none", real: false },
);
