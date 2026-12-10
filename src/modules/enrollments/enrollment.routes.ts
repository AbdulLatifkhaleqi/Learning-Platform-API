import { Router } from "express";

import {
  createEnrollment,
  deleteEnrollment,
  getAllEnrollments,
  getEnrollmentById,
  updateEnrollment,
} from "./enrollment.controller.js";

import {
  enrollmentAnalyticsParamsSchema,
  enrollmentAnalyticsQuerySchema,
} from "./enrollment-analytics.validation.js";

import { authenticate } from "../auth/auth.middleware.js";

import {
  courseIdParamsSchema,
  createEnrollmentSchema,
  enrollmentIdParamsSchema,
  listEnrollmentsQuerySchema,
  updateEnrollmentSchema,
} from "./enrollment.validation.js";

import { getEnrollmentStatsController } from "./enrollment-stats.controller.js";
import { getEnrollmentAnalyticsController } from "./enrollment-analytics.controller.js";
import { getEnrollmentDashboardController } from "./enrollment-dashboard.controller.js";
import { reconcileEnrollmentCountController } from "./enrollment-counter.controller.js";
import { validate } from "../users/user.middleware.js";

const enrollmentRoutes = Router();

enrollmentRoutes.use(authenticate);

// Admin only: repair enrollment counter
enrollmentRoutes.post(
  "/courses/:courseId/reconcile-count",
  reconcileEnrollmentCountController,
);

// Teacher / Admin access is checked inside the service
enrollmentRoutes.get(
  "/courses/:courseId/dashboard",
  getEnrollmentDashboardController,
);

enrollmentRoutes.get(
  "/courses/:courseId/stats",
  validate(courseIdParamsSchema, "params"),
  getEnrollmentStatsController,
);

enrollmentRoutes.get(
  "/courses/:courseId/analytics/:period",
  validate(enrollmentAnalyticsParamsSchema, "params"),
  validate(enrollmentAnalyticsQuerySchema, "query"),
  getEnrollmentAnalyticsController,
);

enrollmentRoutes
  .route("/")
  .post(validate(createEnrollmentSchema, "body"), createEnrollment)
  .get(validate(listEnrollmentsQuerySchema, "query"), getAllEnrollments);

enrollmentRoutes
  .route("/:id")
  .get(validate(enrollmentIdParamsSchema, "params"), getEnrollmentById)
  .patch(
    validate(enrollmentIdParamsSchema, "params"),
    validate(updateEnrollmentSchema, "body"),
    updateEnrollment,
  )
  .delete(validate(enrollmentIdParamsSchema, "params"), deleteEnrollment);

export default enrollmentRoutes;
