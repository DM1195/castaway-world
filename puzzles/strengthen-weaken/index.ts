import { choiceType } from "../_engine/choice";
import bank from "./bank.json";
import { how } from "./how";

export default choiceType(
  { name: "strengthen-weaken", title: "Strengthen or weaken", description: "Pick the new fact that helps or hurts an argument the most.", skill: "Trains weighing evidence", area: "Critical reasoning", seconds: 150 },
  how,
  bank,
  { chart: "none", real: false },
);
