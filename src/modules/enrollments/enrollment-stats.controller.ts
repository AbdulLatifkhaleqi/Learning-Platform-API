import type { RequestHandler } from "express";

import { getEnrollmentStats } from "./enrollment-stats.service.js";
import type { CourseIdParams } from "./enrollment.validation.js";

export const getEnrollmentStatsController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const { courseId } = res.locals.validatedParams as CourseIdParams;

    const auth = res.locals.auth;

    const stats = await getEnrollmentStats(courseId, {
      userId: auth.userId,
      role: auth.role,
    });

    return res.status(200).json({
      success: true,
      data: stats,
      message: "Enrollment statistics retrieved successfully",
    });
  } catch (error) {
    next(error);
  }
};
