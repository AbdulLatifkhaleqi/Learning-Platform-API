import { Types } from "mongoose";

import { Enrollment } from "./enrollment.model.js";
import { AppError } from "../../utils/AppError.js";
import { Course } from "../courses/course.model.js";
import { assertValidId } from "../../utils/assert-valida-id.js";

export const getEnrollmentStats = async (
  courseId: string,
  requester: {
    userId: string;
    role: "student" | "teacher" | "admin";
  },
) => {
  assertValidId(courseId, "course");
  assertValidId(requester.userId, "requester");

  if (requester.role !== "admin" && requester.role !== "teacher") {
    throw new AppError(
      "You are not allowed to view course enrollment statistics",
      403,
    );
  }

  const courseFilter: {
    _id: Types.ObjectId;
    instructor?: Types.ObjectId;
  } = {
    _id: new Types.ObjectId(courseId),
  };

  if (requester.role === "teacher") {
    courseFilter.instructor = new Types.ObjectId(requester.userId);
  }

  const course = await Course.findOne(courseFilter).select("_id").lean().exec();

  if (!course) {
    throw new AppError("Course not found or access denied", 404);
  }

  const results = await Enrollment.aggregate<{
    _id: "active" | "completed" | "cancelled";
    count: number;
  }>([
    {
      $match: {
        course: course._id,
      },
    },
    {
      $group: {
        _id: "$status",
        count: { $sum: 1 },
      },
    },
  ]);

  const counts = {
    active: 0,
    completed: 0,
    cancelled: 0,
  };

  for (const result of results) {
    counts[result._id] = result.count;
  }

  return {
    courseId: course._id.toString(),
    total: counts.active + counts.completed + counts.cancelled,
    ...counts,
  };
};
