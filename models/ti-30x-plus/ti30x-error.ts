/** The messages of the section Errors of ti30x-behaviour.md. */
export type Ti30xError =
  /** The area of invNormal is outside 0 to 1 (p. 62 to 65). */
  | 'Area'
  /** A function has the wrong number of arguments, or the lower bound of a sum or a product is above the upper one (p. 62). */
  | 'Argument'
  /** The lower bound of Normalcdf is above the upper one (p. 62). */
  | 'Bounds'
  /**
   * The sums and products of the entry have more terms than the calculator evaluates, or their terms take too much work
   * (own choices of story 14); a distribution has more than 10000 trials or events (own choice of story 19).
   */
  | 'Break'
  /** An application that works only in DEC is opened while HEX, BIN, or OCT is set (p. 62). */
  | 'ChangeMode'
  /** sigma of a normal distribution is not above 0 (p. 63). */
  | 'Deviation'
  /** Lists of different lengths (p. 62 to 65). */
  | 'DimensionMismatch'
  | 'DivisionByZero'
  | 'Domain'
  | 'ExpressionTooLong'
  /** The formula of a list has no name of a list, or leads back to its own list (p. 62 to 65; own choice). */
  | 'Formula'
  /** A frequency is negative (p. 62 to 65). */
  | 'Frequency'
  /** A cell, a formula, or a field gets a complex value (p. 64; Own choices of story 5). */
  | 'InputMustBeReal'
  /** A function or a power that takes only real numbers gets a complex argument, as sin(i) (p. 64). */
  | 'InvalidDataType'
  /** A function f or g is evaluated that has no text, or a table is made without one (p. 64). */
  | 'InvalidFunction'
  /**
   * The sum of an empty list, a sequence with no element or more than 50 (p. 62 to 65), or a distribution for an empty list
   * (own choice).
   */
  | 'ListDimension'
  /** mu of a Poisson distribution is not above 0 (p. 64). */
  | 'Mean'
  /** f or g uses itself, or they use each other (p. 64). */
  | 'MemoryLimit'
  /** StatVars, or a name of it that the last statistics do not have, without a calculation for it (p. 62). */
  | 'NothingCalculated'
  /** 2nd [op] without a stored operation (p. 64, 65). */
  | 'OperationNotDefined'
  | 'Overflow'
  /** p of a binomial distribution is outside 0 to 1 (p. 65). */
  | 'Probability'
  /** No data points, or a value that is Error (p. 62 to 65; own choice). */
  | 'Statistics'
  /** The step of a sequence is 0 (p. 62 to 65). */
  | 'StepSize'
  | 'Syntax'
  /** A binomial distribution for all values has more than 49 trials (p. 65). */
  | 'Trials'
  /** The trials or x of a distribution are no whole number of 0 or more (p. 64). */
  | 'WholeNumber';

/** An entry that cannot be evaluated. */
export class Ti30xException extends Error {
  readonly error: Ti30xError;

  constructor(error: Ti30xError) {
    super(error);
    this.name = new.target.name;
    this.error = error;
  }
}
