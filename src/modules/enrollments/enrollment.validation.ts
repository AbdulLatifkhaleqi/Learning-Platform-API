import { z } from "zod";

import { ENROLLMENT_STATUSES } from "./enrollment.types.js";

const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid ID");

const positiveIntegerQuerySchema = (defaultValue: number, max: number) =>
  z.preprocess((value) => {
    if (value === undefined) return defaultValue;

    if (typeof value !== "string" || !/^[1-9]\d*$/.test(value)) {
      return value;
    }

    return Number(value);
  }, z.number().int().min(1).max(max));

export const enrollmentIdParamsSchema = z
  .object({
    id: objectIdSchema,
  })
  .strict();

export const createEnrollmentSchema = z
  .object({
    courseId: objectIdSchema,
  })
  .strict();

export const updateEnrollmentSchema = z
  .object({
    status: z.enum(ENROLLMENT_STATUSES),
  })
  .strict();

export const listEnrollmentsQuerySchema = z
  .object({
    page: positiveIntegerQuerySchema(1, 1_000_000),

    limit: positiveIntegerQuerySchema(20, 100),

    studentId: objectIdSchema.optional(),

    courseId: objectIdSchema.optional(),

    status: z.enum(ENROLLMENT_STATUSES).optional(),

    sortOrder: z.enum(["asc", "desc"]).default("desc"),
  })
  .strict();

export type CreateEnrollmentBody = z.infer<typeof createEnrollmentSchema>;

export type UpdateEnrollmentBody = z.infer<typeof updateEnrollmentSchema>;

export type EnrollmentIdParams = z.infer<typeof enrollmentIdParamsSchema>;

export type ListEnrollmentsQuery = z.infer<typeof listEnrollmentsQuerySchema>;

export const courseIdParamsSchema = z
  .object({
    courseId: objectIdSchema,
  })
  .strict();

export type CourseIdParams = z.infer<typeof courseIdParamsSchema>;
