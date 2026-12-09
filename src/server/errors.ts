export type Params = Record<string, string | number>;

/** `code` is a key the interface translates; `params` fill its placeholders. */
export class ReliefError extends Error {
  readonly code: string;
  readonly params: Params;
  readonly status: number;

  constructor(code: string, params: Params = {}, status = 400) {
    super(code);
    this.name = "ReliefError";
    this.code = code;
    this.params = params;
    this.status = status;
  }
}
