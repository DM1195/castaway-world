import type { How } from "../_engine/kit";

export const how: How = {
  summary: "Say how sure you are, then see if you were right. Good calibration means your 70% calls come true about 70% of the time.",
  steps: [
    "Statements: pick how likely the statement is to be true.",
    "The 70% rule: on a true statement, 70% or more counts as right. On a false one, 30% or less counts as right. 50% always counts as wrong.",
    "Ranges: give a low and a high number that you are 90% sure hold the answer.",
    "A tight range scores full marks: both ends within 10% of the answer (within 10 years for a year). A wider range scores less, and a miss scores zero.",
  ],
  examples: [
    { question: "True or false: water boils at 100 degrees Celsius at sea level.", answer: "True", why: "If you are sure, say 90% or more. Saying 70% still counts as right, but scores less than 90%." },
    { question: "Give a 90% range for the number of days in a leap year.", answer: "366", why: "A range of 360 to 370 is inside and within 10%, so it scores full marks. 0 to 1,000 is also inside, but so wide it scores the minimum." },
  ],
};
