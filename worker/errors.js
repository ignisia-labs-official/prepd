export class E extends Error {
  constructor(message, status = 400) {
    super(message);
    this.s = status;
  }
}
