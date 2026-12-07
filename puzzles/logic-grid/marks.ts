// Logic grid marks, pure. marks[attr][person][value]: 0 blank, 1 cross, 2 tick.
export type Mark = 0 | 1 | 2;
export type Marks = Mark[][][];

export function emptyMarks(people: number, sizes: number[]): Marks {
  return sizes.map((size) => Array.from({ length: people }, () => new Array<Mark>(size).fill(0)));
}

// Cycles one box: blank, cross, tick, blank. A tick crosses every other box in its person's row and its value's column.
export function tap(m: Marks, attr: number, person: number, value: number): Marks {
  const next = ((m[attr][person][value] + 1) % 3) as Mark;
  return m.map((rows, a) => {
    if (a !== attr) return rows;
    return rows.map((row, p) =>
      row.map((mark, v) => {
        if (p === person && v === value) return next;
        if (next === 2 && (p === person || v === value)) return 1;
        return mark;
      }),
    );
  });
}

// grid[attr][person] = ticked value, or -1.
export function gridOf(m: Marks): number[][] {
  return m.map((rows) => rows.map((row) => row.indexOf(2)));
}
