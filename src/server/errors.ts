export class ReliefError extends Error {
  readonly status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "ReliefError";
    this.status = status;
  }
}
