export const PERMISSIONS = {
  // Students
  STUDENT_CREATE: 'student:create',
  STUDENT_READ: 'student:read',
  STUDENT_UPDATE: 'student:update',
  STUDENT_DELETE: 'student:delete',
  STUDENT_PROMOTE: 'student:promote',

  // Staff
  STAFF_CREATE: 'staff:create',
  STAFF_READ: 'staff:read',
  STAFF_UPDATE: 'staff:update',
  STAFF_DELETE: 'staff:delete',

  // Academic Calendar
  ACADEMIC_YEAR_CREATE: 'academic_year:create',
  ACADEMIC_YEAR_READ: 'academic_year:read',
  ACADEMIC_YEAR_UPDATE: 'academic_year:update',
  ACADEMIC_YEAR_DELETE: 'academic_year:delete',
  TERM_CREATE: 'term:create',
  TERM_READ: 'term:read',
  TERM_UPDATE: 'term:update',
  TERM_DELETE: 'term:delete',
  CLASS_LEVEL_CREATE: 'class_level:create',
  CLASS_LEVEL_READ: 'class_level:read',
  CLASS_LEVEL_UPDATE: 'class_level:update',
  CLASS_LEVEL_DELETE: 'class_level:delete',
  STREAM_CREATE: 'stream:create',
  STREAM_READ: 'stream:read',
  STREAM_UPDATE: 'stream:update',
  STREAM_DELETE: 'stream:delete',

  // Timetable
  TIMETABLE_CREATE: 'timetable:create',
  TIMETABLE_READ: 'timetable:read',
  TIMETABLE_UPDATE: 'timetable:update',
  TIMETABLE_DELETE: 'timetable:delete',
  TIMETABLE_ENTRY_CREATE: 'timetable_entry:create',
  TIMETABLE_ENTRY_READ: 'timetable_entry:read',
  TIMETABLE_ENTRY_UPDATE: 'timetable_entry:update',
  TIMETABLE_ENTRY_DELETE: 'timetable_entry:delete',

  // Academics
  ACADEMIC_MANAGE: 'academic:manage',
  TIMETABLE_MANAGE: 'timetable:manage',

  // Attendance
  ATTENDANCE_RECORD: 'attendance:record',
  ATTENDANCE_READ: 'attendance:read',
  ATTENDANCE_CREATE: 'attendance:create',
  ATTENDANCE_UPDATE: 'attendance:update',
  ATTENDANCE_DELETE: 'attendance:delete',
  ATTENDANCE_BULK_CREATE: 'attendance:bulk_create',

  // Staff Attendance
  STAFF_ATTENDANCE_CREATE: 'staff_attendance:create',
  STAFF_ATTENDANCE_READ: 'staff_attendance:read',
  STAFF_ATTENDANCE_UPDATE: 'staff_attendance:update',
  STAFF_ATTENDANCE_DELETE: 'staff_attendance:delete',
  STAFF_ATTENDANCE_BULK_CREATE: 'staff_attendance:bulk_create',

  // Examinations
  EXAM_MANAGE: 'exam:manage',
  MARKS_ENTRY: 'marks:entry',
  MARKS_READ: 'marks:read',

  // Finance
  FINANCE_MANAGE: 'finance:manage',
  FEE_PAYMENT: 'fee:payment',
  FINANCE_READ: 'finance:read',

  // Library
  LIBRARY_MANAGE: 'library:manage',
  LIBRARY_BORROW: 'library:borrow',

  // Transport
  TRANSPORT_MANAGE: 'transport:manage',

  // Settings
  SETTINGS_MANAGE: 'settings:manage',
} as const;

export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const PERMISSION_GROUPS: Record<string, Permission[]> = {
  students: [
    PERMISSIONS.STUDENT_CREATE,
    PERMISSIONS.STUDENT_READ,
    PERMISSIONS.STUDENT_UPDATE,
    PERMISSIONS.STUDENT_DELETE,
    PERMISSIONS.STUDENT_PROMOTE,
  ],
  staff: [
    PERMISSIONS.STAFF_CREATE,
    PERMISSIONS.STAFF_READ,
    PERMISSIONS.STAFF_UPDATE,
    PERMISSIONS.STAFF_DELETE,
  ],
  academic_calendar: [
    PERMISSIONS.ACADEMIC_YEAR_CREATE,
    PERMISSIONS.ACADEMIC_YEAR_READ,
    PERMISSIONS.ACADEMIC_YEAR_UPDATE,
    PERMISSIONS.ACADEMIC_YEAR_DELETE,
    PERMISSIONS.TERM_CREATE,
    PERMISSIONS.TERM_READ,
    PERMISSIONS.TERM_UPDATE,
    PERMISSIONS.TERM_DELETE,
    PERMISSIONS.CLASS_LEVEL_CREATE,
    PERMISSIONS.CLASS_LEVEL_READ,
    PERMISSIONS.CLASS_LEVEL_UPDATE,
    PERMISSIONS.CLASS_LEVEL_DELETE,
    PERMISSIONS.STREAM_CREATE,
    PERMISSIONS.STREAM_READ,
    PERMISSIONS.STREAM_UPDATE,
    PERMISSIONS.STREAM_DELETE,
  ],
  timetable: [
    PERMISSIONS.TIMETABLE_CREATE,
    PERMISSIONS.TIMETABLE_READ,
    PERMISSIONS.TIMETABLE_UPDATE,
    PERMISSIONS.TIMETABLE_DELETE,
    PERMISSIONS.TIMETABLE_ENTRY_CREATE,
    PERMISSIONS.TIMETABLE_ENTRY_READ,
    PERMISSIONS.TIMETABLE_ENTRY_UPDATE,
    PERMISSIONS.TIMETABLE_ENTRY_DELETE,
  ],
  academics: [PERMISSIONS.ACADEMIC_MANAGE, PERMISSIONS.TIMETABLE_MANAGE],
  attendance: [
    PERMISSIONS.ATTENDANCE_RECORD,
    PERMISSIONS.ATTENDANCE_READ,
    PERMISSIONS.ATTENDANCE_CREATE,
    PERMISSIONS.ATTENDANCE_UPDATE,
    PERMISSIONS.ATTENDANCE_DELETE,
    PERMISSIONS.ATTENDANCE_BULK_CREATE,
  ],
  staff_attendance: [
    PERMISSIONS.STAFF_ATTENDANCE_CREATE,
    PERMISSIONS.STAFF_ATTENDANCE_READ,
    PERMISSIONS.STAFF_ATTENDANCE_UPDATE,
    PERMISSIONS.STAFF_ATTENDANCE_DELETE,
    PERMISSIONS.STAFF_ATTENDANCE_BULK_CREATE,
  ],
  examinations: [PERMISSIONS.EXAM_MANAGE, PERMISSIONS.MARKS_ENTRY, PERMISSIONS.MARKS_READ],
  finance: [PERMISSIONS.FINANCE_MANAGE, PERMISSIONS.FEE_PAYMENT, PERMISSIONS.FINANCE_READ],
  library: [PERMISSIONS.LIBRARY_MANAGE, PERMISSIONS.LIBRARY_BORROW],
  transport: [PERMISSIONS.TRANSPORT_MANAGE],
  settings: [PERMISSIONS.SETTINGS_MANAGE],
};
