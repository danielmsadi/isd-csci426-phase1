import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { gpa, letterFor, standing, totalScore } from "../src/lib/grades.js";

describe("grading policy", () => {
  it("weights coursework 30%, midterm 30% and final 40%", () => {
    assert.equal(totalScore({ coursework: 100, midterm: 50, final: 75 }), 75);
    assert.equal(totalScore({ coursework: 100, midterm: null, final: 75 }), null);
  });

  it("maps totals to letters and points", () => {
    assert.deepEqual(letterFor(90), { letter: "A", points: 4 });
    assert.deepEqual(letterFor(84.9), { letter: "B", points: 3 });
    assert.deepEqual(letterFor(59.9), { letter: "F", points: 0 });
  });

  it("computes a credit-weighted GPA and standing", () => {
    const value = gpa([
      { credits: 3, grade_points: 4 },
      { credits: 1, grade_points: 2 },
    ]);
    assert.equal(value, 3.5);
    assert.equal(standing(value), "Dean's list");
    assert.equal(standing(1.8), "Academic probation");
  });
});
