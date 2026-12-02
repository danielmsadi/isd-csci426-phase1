// Grading policy: coursework 30%, midterm 30%, final 40%.
export const WEIGHTS = { coursework: 0.3, midterm: 0.3, final: 0.4 };

const SCALE = [
  [90, "A", 4.0],
  [85, "B+", 3.5],
  [80, "B", 3.0],
  [75, "C+", 2.5],
  [70, "C", 2.0],
  [65, "D+", 1.5],
  [60, "D", 1.0],
  [0, "F", 0.0],
];

export function totalScore({ coursework, midterm, final }) {
  if ([coursework, midterm, final].some((v) => v === null || v === undefined)) return null;
  return Math.round(
    (coursework * WEIGHTS.coursework + midterm * WEIGHTS.midterm + final * WEIGHTS.final) * 10,
  ) / 10;
}

export function letterFor(total) {
  if (total === null) return { letter: null, points: null };
  const [, letter, points] = SCALE.find(([min]) => total >= min);
  return { letter, points };
}

export const isPassing = (letter) => Boolean(letter) && letter !== "F";

/** Credit-weighted GPA over graded rows ({credits, grade_points}). */
export function gpa(rows) {
  const graded = rows.filter((r) => r.grade_points !== null && r.grade_points !== undefined);
  const credits = graded.reduce((s, r) => s + r.credits, 0);
  if (!credits) return null;
  const points = graded.reduce((s, r) => s + r.credits * r.grade_points, 0);
  return Math.round((points / credits) * 100) / 100;
}

export function standing(value) {
  if (value === null) return "New student";
  if (value >= 3.5) return "Dean's list";
  if (value >= 2.0) return "Good standing";
  return "Academic probation";
}
