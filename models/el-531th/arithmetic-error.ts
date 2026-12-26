/**
 * The errors of the arithmetic of the engine, as `ArithmeticException` of the C# engine. A calculation turns them into
 * the errors of the display.
 */
export class ArithmeticError extends Error {
  constructor(message = 'The argument is outside the range of the function.') {
    super(message);
    this.name = new.target.name;
  }
}

/** A result of 10^100 or more. */
export class OverflowError extends ArithmeticError {
  constructor() {
    super('The result is 10^100 or more.');
  }
}

/** A division by zero. */
export class DivideByZeroError extends ArithmeticError {
  constructor() {
    super('Division by zero.');
  }
}

/**
 * Whether a thrown value is an error of the arithmetic. A division of `bigint` by zero throws a `RangeError`, where
 * `BigInteger` of C# throws a `DivideByZeroException`.
 */
export const isArithmeticError = (error: unknown): boolean =>
  error instanceof ArithmeticError || error instanceof RangeError;
