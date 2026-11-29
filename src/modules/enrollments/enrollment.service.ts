import mongoose, { Types } from "mongoose";

import { AppError } from "../../utils/AppError.js";
import { Enrollment } from "./enrollment.model.js";
import { Course } from "../courses/course.model.js";

import type {
  ListEnrollmentsInput,
  UpdateEnrollmentInput,
} from "./enrollment.types.js";

const ALLOWED_TRANSITIONS = {
  active: ["completed", "cancelled"],
  completed: [],
  cancelled: [],
} as const;

type EnrollmentStatus = "active" | "completed" | "cancelled";

const assertValidStatusTransition = (
  currentStatus: EnrollmentStatus,
  nextStatus: EnrollmentStatus,
): void => {
  const allowedStatuses = ALLOWED_TRANSITIONS[currentStatus];

  if (!allowedStatuses.includes(nextStatus as never)) {
    throw new AppError(
      `Cannot change enrollment status from ${currentStatus} to ${nextStatus}`,
      409,
    );
  }
};

const assertValidId = (id: string, resource: string): void => {
  if (!/^[0-9a-fA-F]{24}$/.test(id)) {
    throw new AppError(`Invalid ${resource} ID`, 400);
  }
};

export const createEnrollment = async (
  courseId: string,
  requester: {
    userId: string;
    role: "student" | "teacher" | "admin";
  },
) => {
  assertValidId(courseId, "course");
  assertValidId(requester.userId, "user");

  if (requester.role !== "student") {
    throw new AppError("Only students can enroll in courses", 403);
  }

  const courseObjectId = new Types.ObjectId(courseId);
  const studentObjectId = new Types.ObjectId(requester.userId);

  const session = await mongoose.startSession();

  try {
    const createdEnrollment = await session.withTransaction(async () => {
      const course = await Course.findOneAndUpdate(
        {
          _id: courseObjectId,
          status: "published",
        },
        {
          $inc: {
            enrollmentCount: 1,
            concurrencyVersion: 1,
          },
        },
        {
          new: true,
          session,
        },
      )
        .select("_id instructor")
        .exec();

      if (!course) {
        throw new AppError(
          "Course not found or not available for enrollment",
          404,
        );
      }

      if (course.instructor.equals(studentObjectId)) {
        throw new AppError("You cannot enroll in your own course", 403);
      }

      const [enrollment] = await Enrollment.create(
        [
          {
            student: studentObjectId,
            course: course._id,
            status: "active",
            enrolledAt: new Date(),
          },
        ],
        { session },
      );

      if (!enrollment) {
        throw new AppError("Enrollment creation failed", 500);
      }

      return enrollment;
    });

    if (!createdEnrollment) {
      throw new AppError("Enrollment creation failed", 500);
    }

    await createdEnrollment.populate([
      { path: "student", select: "name email" },
      { path: "course", select: "title price level" },
    ]);

    return createdEnrollment;
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === 11000
    ) {
      throw new AppError("You are already enrolled in this course", 409);
    }

    throw error;
  } finally {
    await session.endSession();
  }
};

export const getAllEnrollments = async (
  input: ListEnrollmentsInput,
  requester: {
    userId: string;
    role: "student" | "teacher" | "admin";
  },
) => {
  assertValidId(requester.userId, "requester");

  const { page, limit, studentId, courseId, status, sortOrder } = input;

  const filter: Record<string, unknown> = {};

  if (requester.role === "student") {
    filter.student = new Types.ObjectId(requester.userId);
  }

  if (requester.role === "teacher") {
    const instructorCourses = await Course.find({
      instructor: new Types.ObjectId(requester.userId),
    })
      .select("_id")
      .lean()
      .exec();

    const instructorCourseIds = instructorCourses.map((course) => course._id);

    filter.course = {
      $in: instructorCourseIds,
    };
  }

  if (studentId !== undefined) {
    assertValidId(studentId, "student");

    if (requester.role === "student" && studentId !== requester.userId) {
      throw new AppError("You can only access your own enrollments", 403);
    }

    filter.student = new Types.ObjectId(studentId);
  }

  if (courseId !== undefined) {
    assertValidId(courseId, "course");

    if (requester.role === "teacher") {
      const course = await Course.findOne({
        _id: new Types.ObjectId(courseId),
        instructor: new Types.ObjectId(requester.userId),
      })
        .select("_id")
        .lean()
        .exec();

      if (!course) {
        throw new AppError(
          "You can only access enrollments for your own courses",
          403,
        );
      }
    }

    filter.course = new Types.ObjectId(courseId);
  }

  if (status !== undefined) {
    filter.status = status;
  }

  const skip = (page - 1) * limit;
  const direction: 1 | -1 = sortOrder === "asc" ? 1 : -1;

  const [enrollments, total] = await Promise.all([
    Enrollment.find(filter)
      .populate("student", "name email")
      .populate("course", "title price level status instructor")
      .sort({ createdAt: direction, _id: direction })
      .skip(skip)
      .limit(limit)
      .lean()
      .exec(),

    Enrollment.countDocuments(filter).exec(),
  ]);

  return {
    enrollments,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      hasNextPage: page * limit < total,
      hasPreviousPage: page > 1,
    },
  };
};

export const getEnrollmentById = async (enrollmentId: string) => {
  assertValidId(enrollmentId, "enrollment");

  const enrollment = await Enrollment.findById(enrollmentId)
    .populate("student", "name email")
    .populate("course", "title price level status")
    .lean()
    .exec();

  if (!enrollment) {
    throw new AppError("Enrollment not found", 404);
  }

  return enrollment;
};

export const updateEnrollment = async (
  enrollmentId: string,
  input: UpdateEnrollmentInput,
  requester: {
    userId: string;
    role: "student" | "teacher" | "admin";
  },
) => {
  assertValidId(enrollmentId, "enrollment");
  assertValidId(requester.userId, "requester");

  if (requester.role !== "admin") {
    throw new AppError("Only administrators can update enrollment status", 403);
  }

  if (input.status !== "completed" && input.status !== "cancelled") {
    throw new AppError(
      "Enrollment can only transition to completed or cancelled",
      400,
    );
  }

  const now = new Date();

  const update = {
    status: input.status,
    completedAt: input.status === "completed" ? now : null,
    cancelledAt: input.status === "cancelled" ? now : null,
  };

  const updatedEnrollment = await Enrollment.findOneAndUpdate(
    {
      _id: new Types.ObjectId(enrollmentId),
      status: "active",
    },
    {
      $set: update,
    },
    {
      new: true,
      runValidators: true,
    },
  )
    .populate("student", "name email")
    .populate("course", "title price level status")
    .lean()
    .exec();

  if (!updatedEnrollment) {
    const enrollmentExists = await Enrollment.exists({
      _id: new Types.ObjectId(enrollmentId),
    });

    if (!enrollmentExists) {
      throw new AppError("Enrollment not found", 404);
    }

    throw new AppError("Enrollment status has already changed", 409);
  }

  return updatedEnrollment;
};

export const deleteEnrollment = async (
  enrollmentId: string,
  requester: {
    userId: string;
    role: "student" | "teacher" | "admin";
  },
) => {
  assertValidId(enrollmentId, "enrollment");
  assertValidId(requester.userId, "requester");

  if (requester.role !== "admin") {
    throw new AppError("Only administrators can delete enrollments", 403);
  }

  const session = await mongoose.startSession();

  try {
    const deletedEnrollmentId = await session.withTransaction(async () => {
      const enrollment = await Enrollment.findOne({
        _id: new Types.ObjectId(enrollmentId),
      })
        .select("_id course status")
        .session(session)
        .exec();

      if (!enrollment) {
        throw new AppError("Enrollment not found", 404);
      }

      if (enrollment.status === "completed") {
        throw new AppError("Completed enrollments cannot be deleted", 409);
      }

      const course = await Course.findOneAndUpdate(
        {
          _id: enrollment.course,
          enrollmentCount: { $gt: 0 },
        },
        {
          $inc: {
            enrollmentCount: -1,
            concurrencyVersion: 1,
          },
        },
        {
          new: true,
          session,
        },
      )
        .select("_id")
        .exec();

      if (!course) {
        throw new AppError(
          "Course not found or enrollment count is inconsistent",
          409,
        );
      }

      const deletedEnrollment = await Enrollment.findOneAndDelete({
        _id: enrollment._id,
      })
        .session(session)
        .exec();

      if (!deletedEnrollment) {
        throw new AppError("Enrollment deletion failed", 409);
      }

      return deletedEnrollment._id.toString();
    });

    if (!deletedEnrollmentId) {
      throw new AppError("Enrollment deletion failed", 500);
    }

    return {
      id: deletedEnrollmentId,
      deleted: true,
    };
  } finally {
    await session.endSession();
  }
};

export const assertTeacherOwnsEnrollment = async (
  enrollmentId: string,
  teacherId: string,
): Promise<void> => {
  assertValidId(enrollmentId, "enrollment");
  assertValidId(teacherId, "teacher");

  const enrollment = await Enrollment.findById(enrollmentId)
    .select("course")
    .populate({
      path: "course",
      select: "instructor",
    })
    .lean()
    .exec();

  if (!enrollment) {
    throw new AppError("Enrollment not found", 404);
  }

  const course = enrollment.course as unknown as {
    instructor: Types.ObjectId;
  } | null;

  if (!course || String(course.instructor) !== teacherId) {
    throw new AppError("You cannot access this enrollment", 403);
  }
};
