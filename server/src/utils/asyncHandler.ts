import { NextFunction, Request, RequestHandler, Response } from 'express';

/** Wraps async Express 4 handlers so rejected promises forward to error middleware cleanly. */
export function asyncHandler<TReq extends Request = Request>(
  fn: (req: TReq, res: Response, next: NextFunction) => Promise<void>
): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(fn(req as TReq, res, next)).catch(next);
  };
}
