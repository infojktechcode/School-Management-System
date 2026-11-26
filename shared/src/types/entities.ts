import {
  Gender,
  StudentStatus,
  EnrollmentStatus,
  RelationshipType,
} from './student.js';
import { AcademicYear, Term, ClassLevel, Stream, Subject } from './academic.js';
import { School, Campus } from './school.js';

export interface User {
  id: string;
  email: string;
  firstName: string;
  middleName?: string | null;
  lastName: string;
  phone?: string | null;
  avatarUrl?: string | null;
  isActive: boolean;
  isEmailVerified: boolean;
  schoolId?: string | null;
  campusId?: string | null;
  roles: Array<{ role: { name: string } }>;
  permissions: string[];
  createdAt: string;
  updatedAt: string;
  lastLoginAt?: string | null;
}

export interface Student {
  id: string;
  schoolId: string;
  campusId?: string | null;
  userId?: string | null;
  admissionNumber: string;
  firstName: string;
  middleName?: string | null;
  lastName: string;
  dateOfBirth: string;
  gender: Gender;
  admissionDate: string;
  status: StudentStatus;
  photoUrl?: string | null;
  medicalNotes?: string | null;
  classLevelId?: string | null;
  streamId?: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
  campus?: Campus;
  classLevel?: ClassLevel;
  stream?: Stream;
  user?: User;
  guardians?: StudentGuardian[];
  enrollments?: StudentEnrollment[];
}

export interface Guardian {
  id: string;
  schoolId: string;
  userId?: string | null;
  firstName: string;
  lastName: string;
  relationship: RelationshipType;
  phone: string;
  alternatePhone?: string | null;
  email?: string | null;
  nationalId?: string | null;
  occupation?: string | null;
  address?: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
  user?: User;
  studentGuardians?: StudentGuardian[];
}

export interface StudentGuardian {
  id: string;
  studentId: string;
  guardianId: string;
  isPrimary: boolean;
  createdAt: string;
  student?: Student;
  guardian?: Guardian;
}

export interface StudentEnrollment {
  id: string;
  schoolId: string;
  studentId: string;
  classLevelId: string;
  streamId?: string | null;
  academicYearId: string;
  termId?: string | null;
  status: EnrollmentStatus;
  enrolledAt: string;
  createdAt: string;
  updatedAt: string;
  student?: Student;
  classLevel?: ClassLevel;
  stream?: Stream;
  academicYear?: AcademicYear;
  term?: Term;
}