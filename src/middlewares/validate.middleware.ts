import type { RequestHandler } from "express";
import type { ZodType } from "zod";

import { AppError } from "../utils/AppError.js";

type ValidationSource = "body" | "params" | "query";

export const validate = (
  schema: ZodType,
  source: ValidationSource,
): RequestHandler => {
  return (req, res, next) => {
    const result = schema.safeParse(req[source]);

    if (!result.success) {
      const details = result.error.issues
        .map((issue) => {
          const field = issue.path.join(".");
          return `${field || source}: ${issue.message}`;
        })
        .join("; ");

      return next(new AppError(`Validation failed: ${details}`, 400));
    }

    switch (source) {
      case "body":
        res.locals.validatedBody = result.data;
        break;

      case "params":
        res.locals.validatedParams = result.data;
        break;

      case "query":
        res.locals.validatedQuery = result.data;
        break;
    }

    next();
  };
};
