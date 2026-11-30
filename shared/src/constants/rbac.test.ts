import { describe, expect, it } from 'vitest';
import { PERMISSIONS } from './permissions';
import { ROLE_PERMISSIONS } from './roles';
import { KENYA_CLASS_LEVELS, SCHOOL_TYPES } from './academic';

describe('RBAC matrix', () => {
  const allPermissions = Object.values(PERMISSIONS);

  it('assigns only known permissions to roles', () => {
    for (const permissions of Object.values(ROLE_PERMISSIONS)) {
      for (const permission of permissions) {
        expect(allPermissions).toContain(permission);
      }
    }
  });

  it('gives super admins every permission', () => {
    expect(new Set(ROLE_PERMISSIONS.SUPER_ADMIN)).toEqual(new Set(allPermissions));
  });

  it('gives teachers marks entry but not finance management', () => {
    expect(ROLE_PERMISSIONS.TEACHER).toContain(PERMISSIONS.MARKS_ENTRY);
    expect(ROLE_PERMISSIONS.TEACHER).not.toContain(PERMISSIONS.FINANCE_MANAGE);
  });

  it('keeps parents read-only', () => {
    expect(ROLE_PERMISSIONS.PARENT).toContain(PERMISSIONS.STUDENT_READ);
    expect(ROLE_PERMISSIONS.PARENT).not.toContain(PERMISSIONS.STUDENT_CREATE);
    expect(ROLE_PERMISSIONS.PARENT).not.toContain(PERMISSIONS.FINANCE_MANAGE);
  });

  it('gives school admins full staff management', () => {
    expect(ROLE_PERMISSIONS.SCHOOL_ADMIN).toContain(PERMISSIONS.STAFF_CREATE);
    expect(ROLE_PERMISSIONS.SCHOOL_ADMIN).toContain(PERMISSIONS.STAFF_READ);
    expect(ROLE_PERMISSIONS.SCHOOL_ADMIN).toContain(PERMISSIONS.STAFF_UPDATE);
    expect(ROLE_PERMISSIONS.SCHOOL_ADMIN).toContain(PERMISSIONS.STAFF_DELETE);
  });

  it('gives class teachers no staff management permissions', () => {
    expect(ROLE_PERMISSIONS.CLASS_TEACHER).not.toContain(PERMISSIONS.STAFF_CREATE);
    expect(ROLE_PERMISSIONS.CLASS_TEACHER).not.toContain(PERMISSIONS.STAFF_READ);
    expect(ROLE_PERMISSIONS.CLASS_TEACHER).not.toContain(PERMISSIONS.STAFF_UPDATE);
    expect(ROLE_PERMISSIONS.CLASS_TEACHER).not.toContain(PERMISSIONS.STAFF_DELETE);
  });

  it('withholds staff deletion from principals', () => {
    expect(ROLE_PERMISSIONS.PRINCIPAL).toContain(PERMISSIONS.STAFF_CREATE);
    expect(ROLE_PERMISSIONS.PRINCIPAL).toContain(PERMISSIONS.STAFF_READ);
    expect(ROLE_PERMISSIONS.PRINCIPAL).toContain(PERMISSIONS.STAFF_UPDATE);
    expect(ROLE_PERMISSIONS.PRINCIPAL).not.toContain(PERMISSIONS.STAFF_DELETE);
  });

  // Academic Calendar permissions
  it('gives school admins all academic calendar permissions', () => {
    expect(ROLE_PERMISSIONS.SCHOOL_ADMIN).toContain(PERMISSIONS.ACADEMIC_YEAR_CREATE);
    expect(ROLE_PERMISSIONS.SCHOOL_ADMIN).toContain(PERMISSIONS.ACADEMIC_YEAR_READ);
    expect(ROLE_PERMISSIONS.SCHOOL_ADMIN).toContain(PERMISSIONS.ACADEMIC_YEAR_UPDATE);
    expect(ROLE_PERMISSIONS.SCHOOL_ADMIN).toContain(PERMISSIONS.ACADEMIC_YEAR_DELETE);
    expect(ROLE_PERMISSIONS.SCHOOL_ADMIN).toContain(PERMISSIONS.TERM_CREATE);
    expect(ROLE_PERMISSIONS.SCHOOL_ADMIN).toContain(PERMISSIONS.TERM_READ);
    expect(ROLE_PERMISSIONS.SCHOOL_ADMIN).toContain(PERMISSIONS.TERM_UPDATE);
    expect(ROLE_PERMISSIONS.SCHOOL_ADMIN).toContain(PERMISSIONS.TERM_DELETE);
    expect(ROLE_PERMISSIONS.SCHOOL_ADMIN).toContain(PERMISSIONS.CLASS_LEVEL_CREATE);
    expect(ROLE_PERMISSIONS.SCHOOL_ADMIN).toContain(PERMISSIONS.CLASS_LEVEL_READ);
    expect(ROLE_PERMISSIONS.SCHOOL_ADMIN).toContain(PERMISSIONS.CLASS_LEVEL_UPDATE);
    expect(ROLE_PERMISSIONS.SCHOOL_ADMIN).toContain(PERMISSIONS.CLASS_LEVEL_DELETE);
    expect(ROLE_PERMISSIONS.SCHOOL_ADMIN).toContain(PERMISSIONS.STREAM_CREATE);
    expect(ROLE_PERMISSIONS.SCHOOL_ADMIN).toContain(PERMISSIONS.STREAM_READ);
    expect(ROLE_PERMISSIONS.SCHOOL_ADMIN).toContain(PERMISSIONS.STREAM_UPDATE);
    expect(ROLE_PERMISSIONS.SCHOOL_ADMIN).toContain(PERMISSIONS.STREAM_DELETE);
  });

  it('gives academic leads create/read/update but not delete for academic calendar', () => {
    expect(ROLE_PERMISSIONS.DEPUTY_PRINCIPAL).toContain(PERMISSIONS.ACADEMIC_YEAR_CREATE);
    expect(ROLE_PERMISSIONS.DEPUTY_PRINCIPAL).toContain(PERMISSIONS.ACADEMIC_YEAR_READ);
    expect(ROLE_PERMISSIONS.DEPUTY_PRINCIPAL).toContain(PERMISSIONS.ACADEMIC_YEAR_UPDATE);
    expect(ROLE_PERMISSIONS.DEPUTY_PRINCIPAL).not.toContain(PERMISSIONS.ACADEMIC_YEAR_DELETE);
    expect(ROLE_PERMISSIONS.DEPUTY_PRINCIPAL).toContain(PERMISSIONS.TERM_CREATE);
    expect(ROLE_PERMISSIONS.DEPUTY_PRINCIPAL).toContain(PERMISSIONS.TERM_READ);
    expect(ROLE_PERMISSIONS.DEPUTY_PRINCIPAL).toContain(PERMISSIONS.TERM_UPDATE);
    expect(ROLE_PERMISSIONS.DEPUTY_PRINCIPAL).not.toContain(PERMISSIONS.TERM_DELETE);
    expect(ROLE_PERMISSIONS.DEPUTY_PRINCIPAL).toContain(PERMISSIONS.CLASS_LEVEL_CREATE);
    expect(ROLE_PERMISSIONS.DEPUTY_PRINCIPAL).toContain(PERMISSIONS.CLASS_LEVEL_READ);
    expect(ROLE_PERMISSIONS.DEPUTY_PRINCIPAL).toContain(PERMISSIONS.CLASS_LEVEL_UPDATE);
    expect(ROLE_PERMISSIONS.DEPUTY_PRINCIPAL).not.toContain(PERMISSIONS.CLASS_LEVEL_DELETE);
    expect(ROLE_PERMISSIONS.DEPUTY_PRINCIPAL).toContain(PERMISSIONS.STREAM_CREATE);
    expect(ROLE_PERMISSIONS.DEPUTY_PRINCIPAL).toContain(PERMISSIONS.STREAM_READ);
    expect(ROLE_PERMISSIONS.DEPUTY_PRINCIPAL).toContain(PERMISSIONS.STREAM_UPDATE);
    expect(ROLE_PERMISSIONS.DEPUTY_PRINCIPAL).not.toContain(PERMISSIONS.STREAM_DELETE);
  });

  it('gives teachers read-only access to class levels and streams', () => {
    expect(ROLE_PERMISSIONS.TEACHER).toContain(PERMISSIONS.CLASS_LEVEL_READ);
    expect(ROLE_PERMISSIONS.TEACHER).toContain(PERMISSIONS.STREAM_READ);
    expect(ROLE_PERMISSIONS.TEACHER).not.toContain(PERMISSIONS.ACADEMIC_YEAR_READ);
    expect(ROLE_PERMISSIONS.TEACHER).not.toContain(PERMISSIONS.TERM_READ);
  });

  it('gives bursars read access to academic years and terms', () => {
    expect(ROLE_PERMISSIONS.BURSAR).toContain(PERMISSIONS.ACADEMIC_YEAR_READ);
    expect(ROLE_PERMISSIONS.BURSAR).toContain(PERMISSIONS.TERM_READ);
    expect(ROLE_PERMISSIONS.BURSAR).not.toContain(PERMISSIONS.ACADEMIC_YEAR_CREATE);
    expect(ROLE_PERMISSIONS.BURSAR).not.toContain(PERMISSIONS.TERM_CREATE);
  });

  // Timetable permissions
  it('gives school admins all timetable permissions', () => {
    expect(ROLE_PERMISSIONS.SCHOOL_ADMIN).toContain(PERMISSIONS.TIMETABLE_CREATE);
    expect(ROLE_PERMISSIONS.SCHOOL_ADMIN).toContain(PERMISSIONS.TIMETABLE_READ);
    expect(ROLE_PERMISSIONS.SCHOOL_ADMIN).toContain(PERMISSIONS.TIMETABLE_UPDATE);
    expect(ROLE_PERMISSIONS.SCHOOL_ADMIN).toContain(PERMISSIONS.TIMETABLE_DELETE);
    expect(ROLE_PERMISSIONS.SCHOOL_ADMIN).toContain(PERMISSIONS.TIMETABLE_ENTRY_CREATE);
    expect(ROLE_PERMISSIONS.SCHOOL_ADMIN).toContain(PERMISSIONS.TIMETABLE_ENTRY_READ);
    expect(ROLE_PERMISSIONS.SCHOOL_ADMIN).toContain(PERMISSIONS.TIMETABLE_ENTRY_UPDATE);
    expect(ROLE_PERMISSIONS.SCHOOL_ADMIN).toContain(PERMISSIONS.TIMETABLE_ENTRY_DELETE);
  });

  it('gives academic leads create/read/update but not delete for timetable', () => {
    expect(ROLE_PERMISSIONS.DEPUTY_PRINCIPAL).toContain(PERMISSIONS.TIMETABLE_CREATE);
    expect(ROLE_PERMISSIONS.DEPUTY_PRINCIPAL).toContain(PERMISSIONS.TIMETABLE_READ);
    expect(ROLE_PERMISSIONS.DEPUTY_PRINCIPAL).toContain(PERMISSIONS.TIMETABLE_UPDATE);
    expect(ROLE_PERMISSIONS.DEPUTY_PRINCIPAL).not.toContain(PERMISSIONS.TIMETABLE_DELETE);
    expect(ROLE_PERMISSIONS.DEPUTY_PRINCIPAL).toContain(PERMISSIONS.TIMETABLE_ENTRY_CREATE);
    expect(ROLE_PERMISSIONS.DEPUTY_PRINCIPAL).toContain(PERMISSIONS.TIMETABLE_ENTRY_READ);
    expect(ROLE_PERMISSIONS.DEPUTY_PRINCIPAL).toContain(PERMISSIONS.TIMETABLE_ENTRY_UPDATE);
    expect(ROLE_PERMISSIONS.DEPUTY_PRINCIPAL).not.toContain(PERMISSIONS.TIMETABLE_ENTRY_DELETE);
  });

  it('gives teachers read-only access to timetable and entries', () => {
    expect(ROLE_PERMISSIONS.TEACHER).toContain(PERMISSIONS.TIMETABLE_READ);
    expect(ROLE_PERMISSIONS.TEACHER).toContain(PERMISSIONS.TIMETABLE_ENTRY_READ);
    expect(ROLE_PERMISSIONS.TEACHER).not.toContain(PERMISSIONS.TIMETABLE_CREATE);
    expect(ROLE_PERMISSIONS.TEACHER).not.toContain(PERMISSIONS.TIMETABLE_UPDATE);
    expect(ROLE_PERMISSIONS.TEACHER).not.toContain(PERMISSIONS.TIMETABLE_DELETE);
  });

  it('withholds timetable permissions from bursars', () => {
    expect(ROLE_PERMISSIONS.BURSAR).not.toContain(PERMISSIONS.TIMETABLE_READ);
    expect(ROLE_PERMISSIONS.BURSAR).not.toContain(PERMISSIONS.TIMETABLE_ENTRY_READ);
  });

  // Attendance permissions
  it('gives school admins all attendance permissions', () => {
    expect(ROLE_PERMISSIONS.SCHOOL_ADMIN).toContain(PERMISSIONS.ATTENDANCE_CREATE);
    expect(ROLE_PERMISSIONS.SCHOOL_ADMIN).toContain(PERMISSIONS.ATTENDANCE_READ);
    expect(ROLE_PERMISSIONS.SCHOOL_ADMIN).toContain(PERMISSIONS.ATTENDANCE_UPDATE);
    expect(ROLE_PERMISSIONS.SCHOOL_ADMIN).toContain(PERMISSIONS.ATTENDANCE_DELETE);
    expect(ROLE_PERMISSIONS.SCHOOL_ADMIN).toContain(PERMISSIONS.ATTENDANCE_BULK_CREATE);
  });

  it('gives grading and report card permissions to the right roles', () => {
    expect(ROLE_PERMISSIONS.SCHOOL_ADMIN).toContain(PERMISSIONS.GRADING_SYSTEM_CREATE);
    expect(ROLE_PERMISSIONS.SCHOOL_ADMIN).toContain(PERMISSIONS.REPORT_CARD_PUBLISH);
    expect(ROLE_PERMISSIONS.DEPUTY_PRINCIPAL).toContain(PERMISSIONS.REPORT_CARD_GENERATE);
    expect(ROLE_PERMISSIONS.DEPUTY_PRINCIPAL).not.toContain(PERMISSIONS.REPORT_CARD_DELETE);
    expect(ROLE_PERMISSIONS.TEACHER).toContain(PERMISSIONS.REPORT_CARD_GENERATE);
    expect(ROLE_PERMISSIONS.TEACHER).not.toContain(PERMISSIONS.GRADING_SYSTEM_CREATE);
    expect(ROLE_PERMISSIONS.BURSAR).toContain(PERMISSIONS.REPORT_CARD_READ);
    expect(ROLE_PERMISSIONS.PARENT).not.toContain(PERMISSIONS.REPORT_CARD_READ);
  });

  it('gives examination and mark permissions to the right roles', () => {
    const adminExams = [
      PERMISSIONS.EXAMINATION_CREATE,
      PERMISSIONS.EXAMINATION_READ,
      PERMISSIONS.EXAMINATION_UPDATE,
      PERMISSIONS.EXAMINATION_DELETE,
      PERMISSIONS.EXAMINATION_SUBJECT_CREATE,
      PERMISSIONS.EXAMINATION_SUBJECT_READ,
      PERMISSIONS.EXAMINATION_SUBJECT_UPDATE,
      PERMISSIONS.EXAMINATION_SUBJECT_DELETE,
      PERMISSIONS.MARK_CREATE,
      PERMISSIONS.MARK_READ,
      PERMISSIONS.MARK_UPDATE,
      PERMISSIONS.MARK_DELETE,
      PERMISSIONS.MARK_BULK_CREATE,
    ];
    for (const permission of adminExams) expect(ROLE_PERMISSIONS.SCHOOL_ADMIN).toContain(permission);
    expect(ROLE_PERMISSIONS.DEPUTY_PRINCIPAL).toContain(PERMISSIONS.EXAMINATION_CREATE);
    expect(ROLE_PERMISSIONS.DEPUTY_PRINCIPAL).not.toContain(PERMISSIONS.EXAMINATION_DELETE);
    expect(ROLE_PERMISSIONS.TEACHER).toContain(PERMISSIONS.MARK_CREATE);
    expect(ROLE_PERMISSIONS.TEACHER).toContain(PERMISSIONS.MARK_BULK_CREATE);
    expect(ROLE_PERMISSIONS.TEACHER).not.toContain(PERMISSIONS.EXAMINATION_CREATE);
    expect(ROLE_PERMISSIONS.BURSAR).toContain(PERMISSIONS.MARK_READ);
    expect(ROLE_PERMISSIONS.PARENT).not.toContain(PERMISSIONS.MARK_READ);
  });

  it('gives staff attendance permissions to the right roles', () => {
    for (const permission of [
      PERMISSIONS.STAFF_ATTENDANCE_CREATE,
      PERMISSIONS.STAFF_ATTENDANCE_READ,
      PERMISSIONS.STAFF_ATTENDANCE_UPDATE,
      PERMISSIONS.STAFF_ATTENDANCE_DELETE,
      PERMISSIONS.STAFF_ATTENDANCE_BULK_CREATE,
    ]) {
      expect(ROLE_PERMISSIONS.SCHOOL_ADMIN).toContain(permission);
    }
    for (const role of ['DEPUTY_PRINCIPAL', 'TEACHER', 'BURSAR'] as const) {
      expect(ROLE_PERMISSIONS[role]).toContain(PERMISSIONS.STAFF_ATTENDANCE_READ);
      for (const denied of [
        PERMISSIONS.STAFF_ATTENDANCE_CREATE,
        PERMISSIONS.STAFF_ATTENDANCE_UPDATE,
        PERMISSIONS.STAFF_ATTENDANCE_DELETE,
        PERMISSIONS.STAFF_ATTENDANCE_BULK_CREATE,
      ]) {
        expect(ROLE_PERMISSIONS[role]).not.toContain(denied);
      }
    }
    expect(ROLE_PERMISSIONS.PARENT).not.toContain(PERMISSIONS.STAFF_ATTENDANCE_READ);
  });

  it('gives academic leads and teachers attendance write access but not delete', () => {
    for (const role of ['DEPUTY_PRINCIPAL', 'TEACHER'] as const) {
      expect(ROLE_PERMISSIONS[role]).toContain(PERMISSIONS.ATTENDANCE_CREATE);
      expect(ROLE_PERMISSIONS[role]).toContain(PERMISSIONS.ATTENDANCE_BULK_CREATE);
      expect(ROLE_PERMISSIONS[role]).toContain(PERMISSIONS.ATTENDANCE_READ);
      expect(ROLE_PERMISSIONS[role]).toContain(PERMISSIONS.ATTENDANCE_UPDATE);
      expect(ROLE_PERMISSIONS[role]).not.toContain(PERMISSIONS.ATTENDANCE_DELETE);
    }
  });

  // Fees & Invoices permissions (Phase 7 Slice 1)
  const feePermissions = [
    PERMISSIONS.FEE_CATEGORY_CREATE,
    PERMISSIONS.FEE_CATEGORY_READ,
    PERMISSIONS.FEE_CATEGORY_UPDATE,
    PERMISSIONS.FEE_CATEGORY_DELETE,
    PERMISSIONS.FEE_STRUCTURE_CREATE,
    PERMISSIONS.FEE_STRUCTURE_READ,
    PERMISSIONS.FEE_STRUCTURE_UPDATE,
    PERMISSIONS.FEE_STRUCTURE_DELETE,
    PERMISSIONS.INVOICE_CREATE,
    PERMISSIONS.INVOICE_READ,
    PERMISSIONS.INVOICE_UPDATE,
    PERMISSIONS.INVOICE_DELETE,
    PERMISSIONS.INVOICE_ITEM_CREATE,
    PERMISSIONS.INVOICE_ITEM_READ,
    PERMISSIONS.INVOICE_ITEM_UPDATE,
    PERMISSIONS.INVOICE_ITEM_DELETE,
    PERMISSIONS.INVOICE_GENERATE,
  ];

  it('gives admins and bursars every fee and invoice permission', () => {
    for (const permission of feePermissions) {
      expect(ROLE_PERMISSIONS.SCHOOL_ADMIN).toContain(permission);
      expect(ROLE_PERMISSIONS.BURSAR).toContain(permission);
    }
  });

  it('gives academic leads read-only fees and invoice access', () => {
    const readOnly = [
      PERMISSIONS.FEE_CATEGORY_READ,
      PERMISSIONS.FEE_STRUCTURE_READ,
      PERMISSIONS.INVOICE_READ,
      PERMISSIONS.INVOICE_ITEM_READ,
    ];
    for (const permission of readOnly) {
      expect(ROLE_PERMISSIONS.DEPUTY_PRINCIPAL).toContain(permission);
    }
    for (const permission of feePermissions) {
      if (readOnly.includes(permission)) continue;
      expect(ROLE_PERMISSIONS.DEPUTY_PRINCIPAL).not.toContain(permission);
    }
  });

  it('withholds all fees and invoice permissions from teaching and self-service roles', () => {
    for (const role of ['TEACHER', 'CLASS_TEACHER', 'PARENT', 'STUDENT'] as const) {
      for (const permission of feePermissions) {
        expect(ROLE_PERMISSIONS[role]).not.toContain(permission);
      }
    }
  });
});

describe('academic constants', () => {
  it('covers primary and secondary school types', () => {
    expect(SCHOOL_TYPES).toContain('PRIMARY');
    expect(SCHOOL_TYPES).toContain('SECONDARY');
    expect(SCHOOL_TYPES).toContain('COMBINED');
  });

  it('orders Kenyan class levels from pre-primary upward', () => {
    const names = KENYA_CLASS_LEVELS.map((level) => level.name);
    expect(names[0]).toBe('PP1');
    expect(names).toContain('Grade 9');
    expect(names.at(-1)).toBe('Grade 12');
  });
});
