/** An error of the arithmetic, as `ArithmeticException` of the C# engine. The calculators show it as `E`. */
export class ArithmeticError extends Error {
  constructor(message = 'The argument is outside the range of the function.') {
    super(message);
    this.name = new.target.name;
  }
}

/** A result of 10^100 or more. */
export class OverflowError extends ArithmeticError {
  constructor() {
    super('The result is 10^100 or larger.');
  }
}

/** A division by zero. */
export class DivideByZeroError extends ArithmeticError {
  constructor() {
    super('Division by zero.');
  }
}
