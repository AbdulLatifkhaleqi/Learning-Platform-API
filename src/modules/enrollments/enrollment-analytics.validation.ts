import { z } from "zod";

export const enrollmentAnalyticsQuerySchema = z
  .object({
    startDate: z.iso.date().optional(),

    endDate: z.iso.date().optional(),

    limit: z.preprocess((value) => {
      if (value === undefined) {
        return 90;
      }

      if (typeof value !== "string" || !/^[1-9]\d*$/.test(value)) {
        return value;
      }

      return Number(value);
    }, z.number().int().min(1).max(365)),
  })
  .strict()
  .refine(
    (data) => {
      if (!data.startDate || !data.endDate) {
        return true;
      }

      return data.startDate <= data.endDate;
    },
    {
      message: "startDate must be before or equal to endDate",
      path: ["endDate"],
    },
  );

export type EnrollmentAnalyticsQuery = z.infer<
  typeof enrollmentAnalyticsQuerySchema
>;

const objectIdSchema = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/, "Invalid course ID");

export const enrollmentAnalyticsParamsSchema = z
  .object({
    courseId: objectIdSchema,
    period: z.enum(["day", "month"]),
  })
  .strict();

export type EnrollmentAnalyticsParams = z.infer<
  typeof enrollmentAnalyticsParamsSchema
>;
