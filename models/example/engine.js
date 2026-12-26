const digits = 10;

/** From here on, the rounded number has too many digits. */
const limit = 10 ** digits - 0.5;

/** The engine: an invented calculator that calculates in the order of the keys. It knows nothing of the page. */
export class Calculator {
  /** The number that is being typed. Empty after an operation or a result. */
  #entry = '';

  /** The result so far. */
  #left = 0;

  /** The operation that waits for its second number. */
  #operation = '';

  #hasError = false;

  /** With a point as decimal sign. */
  get display() {
    return this.#hasError ? 'Error' : this.#entry || format(this.#left);
  }

  /** @param {string} key 0 to 9, ".", "+", "-", "*", "/", "=", or "C" */
  press(key) {
    if (key === 'C') {
      this.#entry = '';
      this.#left = 0;
      this.#operation = '';
      this.#hasError = false;
    } else if (this.#hasError) {
      // Only C works.
    } else if (key === '.') {
      this.#entry = this.#entry.includes('.') ? this.#entry : `${this.#entry || '0'}.`;
    } else if (/^\d$/.test(key)) {
      if (this.#entry.replace('.', '').length < digits) {
        this.#entry = this.#entry === '0' ? key : this.#entry + key;
      }
    } else {
      this.#calculate();
      this.#operation = key === '=' ? '' : key;
    }
  }

  #calculate() {
    if (this.#entry) {
      this.#left = calculate(this.#left, this.#operation, Number(this.#entry));
      this.#entry = '';
      this.#hasError = !(Math.abs(this.#left) < limit); // Also after a division by zero.
    }
  }
}

/**
 * @param {number} left
 * @param {string} operation
 * @param {number} right
 */
function calculate(left, operation, right) {
  switch (operation) {
    case '+': return left + right;
    case '-': return left - right;
    case '*': return left * right;
    case '/': return left / right;
    default: return right;
  }
}

/**
 * At most 10 digits, and at most 8 of them after the decimal sign.
 * @param {number} value
 */
function format(value) {
  const whole = Math.trunc(Math.abs(value)).toString().length;
  const text = value.toFixed(Math.min(digits - whole, 8));
  const short = text.includes('.') ? text.replace(/\.?0+$/, '') : text;
  return short === '-0' ? '0' : short;
}
