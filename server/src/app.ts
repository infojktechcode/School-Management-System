import { randomUUID } from 'node:crypto';
import express, { type Express } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import { config } from './config/index.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { apiLimiter } from './middleware/rateLimiter.js';
import { healthRouter } from './routes/health.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { dashboardRouter } from './modules/dashboard/dashboard.routes.js';
import { schoolRouter } from './modules/schools/school.routes.js';
import { staffRoutes } from './modules/staff/staff.routes.js';
import { studentRoutes } from './modules/students/student.routes.js';
import { guardianRoutes } from './modules/students/guardian.routes.js';
import { enrollmentRoutes } from './modules/students/enrollment.routes.js';
import { academicYearRoutes } from './modules/academic/academic-year.routes.js';
import { termRoutes } from './modules/academic/term.routes.js';
import { classLevelRoutes } from './modules/academic/class-level.routes.js';
import { streamRoutes } from './modules/academic/stream.routes.js';
import { timetableRoutes } from './modules/timetable/timetable.routes.js';
import { timetableEntryRoutes } from './modules/timetable/timetable-entry.routes.js';
import { attendanceRoutes } from './modules/attendance/attendance.routes.js';
import { staffAttendanceRoutes } from './modules/staff-attendance/staff-attendance.routes.js';
import { examinationRoutes } from './modules/examination/examination.routes.js';
import { examinationSubjectRoutes } from './modules/examination/examination-subject.routes.js';
import { markRoutes } from './modules/examination/mark.routes.js';
import { gradingSystemRoutes } from './modules/grading/grading-system.routes.js';
import { gradingScaleRoutes } from './modules/grading/grading-scale.routes.js';
import { reportCardRoutes } from './modules/grading/report-card.routes.js';
import { feeCategoryRoutes } from './modules/finance/fee-category.routes.js';
import { feeStructureRoutes } from './modules/finance/fee-structure.routes.js';
import { invoiceRoutes } from './modules/finance/invoice.routes.js';
import { invoiceItemRoutes } from './modules/finance/invoice-item.routes.js';
import { logger } from './utils/logger.js';

export function createApp(): Express {
  const app = express();

  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(helmet());
  app.use(
    cors({
      origin: config.frontendUrl,
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'x-school-id'],
      exposedHeaders: ['x-request-id'],
    }),
  );
  app.use(compression());
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));
  app.use(cookieParser());

  app.use((req, res, next) => {
    const requestId = req.header('x-request-id') ?? randomUUID();
    req.requestId = requestId;
    res.setHeader('x-request-id', requestId);
    next();
  });

  app.use(apiLimiter);

  if (!config.isTest) {
    app.use((req, _res, next) => {
      logger.debug(`${req.method} ${req.originalUrl}`);
      next();
    });
  }

  app.use('/health', healthRouter);
  app.use('/api/v1/health', healthRouter);
  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/dashboard', dashboardRouter);
  app.use('/api/v1/schools', schoolRouter);
  app.use('/api/v1/staff', staffRoutes);
  app.use('/api/v1/students', studentRoutes);
  app.use('/api/v1/guardians', guardianRoutes);
  app.use('/api/v1/enrollments', enrollmentRoutes);
  app.use('/api/v1/academic-years', academicYearRoutes);
  app.use('/api/v1/terms', termRoutes);
  app.use('/api/v1/class-levels', classLevelRoutes);
  app.use('/api/v1/streams', streamRoutes);
  app.use('/api/v1/timetables', timetableRoutes);
  app.use('/api/v1/timetable-entries', timetableEntryRoutes);
  app.use('/api/v1/attendance', attendanceRoutes);
  app.use('/api/v1/staff-attendance', staffAttendanceRoutes);
  app.use('/api/v1/examinations', examinationRoutes);
  app.use('/api/v1/examination-subjects', examinationSubjectRoutes);
  app.use('/api/v1/marks', markRoutes);
  app.use('/api/v1/grading-systems', gradingSystemRoutes);
  app.use('/api/v1/grading-scales', gradingScaleRoutes);
  app.use('/api/v1/report-cards', reportCardRoutes);
  app.use('/api/v1/fee-categories', feeCategoryRoutes);
  app.use('/api/v1/fee-structures', feeStructureRoutes);
  app.use('/api/v1/invoices', invoiceRoutes);
  app.use('/api/v1/invoice-items', invoiceItemRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}