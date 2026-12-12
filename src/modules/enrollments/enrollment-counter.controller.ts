import type { RequestHandler } from "express";

import { AppError } from "../../utils/AppError.js";
import type { CourseIdParams } from "./enrollment.validation.js";
import { reconcileEnrollmentCount } from "./enrollment-counter.service.js";

export const reconcileEnrollmentCountController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const { courseId } = res.locals.validatedParams as CourseIdParams;

    const auth = res.locals.auth;

    if (auth.role !== "admin") {
      throw new AppError(
        "Only administrators can reconcile enrollment counts",
        403,
      );
    }

    const result = await reconcileEnrollmentCount(courseId, {
      userId: auth.userId,
      role: auth.role,
    });

    return res.status(200).json({
      success: true,
      data: result,
      message: "Enrollment count reconciled successfully",
    });
  } catch (error) {
    next(error);
  }
};
