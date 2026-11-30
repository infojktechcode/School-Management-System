import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { StudentProfilePage } from '@/pages/students/StudentProfilePage';
import { Student, StudentStatus, Gender } from '@school-mgmt/shared';

vi.mock('@/lib/axios', () => ({
  api: {
    get: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
  unwrap: vi.fn((promise) => promise.then((res: any) => res.data)),
}));

import { api, unwrap } from '@/lib/axios';

const mockStudent: Student = {
  id: '1',
  schoolId: 'school-1',
  campusId: null,
  userId: null,
  admissionNumber: 'ADM-001',
  firstName: 'John',
  middleName: 'Doe',
  lastName: 'Smith',
  dateOfBirth: '2010-01-15T00:00:00.000Z',
  gender: Gender.MALE,
  admissionDate: '2024-01-15T00:00:00.000Z',
  status: StudentStatus.ACTIVE,
  photoUrl: null,
  medicalNotes: 'Allergy to peanuts',
  classLevelId: 'cl-1',
  streamId: 'str-1',
  createdAt: '2024-01-15T00:00:00.000Z',
  updatedAt: '2024-01-15T00:00:00.000Z',
  deletedAt: null,
  classLevel: { id: 'cl-1', name: 'Grade 7', code: 'G7' },
  stream: { id: 'str-1', name: 'A', code: 'A' },
  campus: null,
  user: { id: 'user-1', email: 'john@example.com', phone: '+254712345678', isActive: true },
  guardians: [
    {
      id: 'sg-1',
      studentId: '1',
      guardianId: 'g-1',
      isPrimary: true,
      createdAt: '2024-01-15T00:00:00.000Z',
      guardian: {
        id: 'g-1',
        schoolId: 'school-1',
        userId: null,
        firstName: 'Jane',
        middleName: null,
        lastName: 'Doe',
        relationship: 'MOTHER' as const,
        phone: '+254712345678',
        alternatePhone: null,
        email: 'jane@example.com',
        nationalId: '12345678',
        occupation: 'Teacher',
        address: '123 Main St',
        createdAt: '2024-01-15T00:00:00.000Z',
        updatedAt: '2024-01-15T00:00:00.000Z',
        deletedAt: null,
      },
    },
  ],
  enrollments: [
    {
      id: 'enr-1',
      schoolId: 'school-1',
      studentId: '1',
      classLevelId: 'cl-1',
      streamId: 'str-1',
      academicYearId: 'ay-1',
      termId: 't-1',
      status: StudentStatus.ENROLLED,
      enrolledAt: '2024-01-15T00:00:00.000Z',
      createdAt: '2024-01-15T00:00:00.000Z',
      updatedAt: '2024-01-15T00:00:00.000Z',
      classLevel: { id: 'cl-1', name: 'Grade 7', code: 'G7' },
      stream: { id: 'str-1', name: 'A', code: 'A' },
      academicYear: { id: 'ay-1', name: '2026', startDate: '2026-01-01T00:00:00.000Z', endDate: '2026-12-31T00:00:00.000Z' },
      term: { id: 't-1', name: 'Term 1', startDate: '2026-01-01T00:00:00.000Z', endDate: '2026-04-30T00:00:00.000Z' },
    },
  ],
};

const renderWithProviders = (component: React.ReactNode) => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/students/1']}>
        {component}
      </MemoryRouter>
    </QueryClientProvider>
  );
};

beforeEach(() => {
  vi.clearAllMocks();
  (api.get as vi.Mock).mockResolvedValue({ data: mockStudent });
  (api.patch as vi.Mock).mockResolvedValue({ data: { success: true } });
  (api.delete as vi.Mock).mockResolvedValue({ data: { success: true } });
});

describe('StudentProfilePage', () => {
  it('renders student details correctly', async () => {
    renderWithProviders(<StudentProfilePage />);

    await waitFor(() => {
      expect(screen.getByText('John Doe Smith')).toBeInTheDocument();
      expect(screen.getByText('Admission No: ADM-001')).toBeInTheDocument();
      expect(screen.getByText('Active')).toBeInTheDocument();
      expect(screen.getByText('Grade 7')).toBeInTheDocument();
    });
  });

  it('shows tabs for different sections', async () => {
    renderWithProviders(<StudentProfilePage />);

    await waitFor(() => {
      expect(screen.getByText('Details')).toBeInTheDocument();
      expect(screen.getByText('Guardians')).toBeInTheDocument();
      expect(screen.getByText('Enrollment History')).toBeInTheDocument();
      expect(screen.getByText('Medical Records')).toBeInTheDocument();
      expect(screen.getByText('Discipline')).toBeInTheDocument();
    });
  });

  it('displays guardian information in Guardians tab', async () => {
    renderWithProviders(<StudentProfilePage />);

    await waitFor(() => {
      // Click Guardians tab
      const guardiansTab = screen.getByRole('tab', { name: /guardians/i });
      fireEvent.click(guardiansTab);
    });

    await waitFor(() => {
      expect(screen.getByText('Jane Doe')).toBeInTheDocument();
      expect(screen.getByText('MOTHER')).toBeInTheDocument();
      expect(screen.getByText('Primary')).toBeInTheDocument();
    });
  });

  it('displays enrollment history in Enrollments tab', async () => {
    renderWithProviders(<StudentProfilePage />);

    await waitFor(() => {
      const enrollmentsTab = screen.getByRole('tab', { name: /enrollment history/i });
      fireEvent.click(enrollmentsTab);
    });

    await waitFor(() => {
      expect(screen.getByText('2026')).toBeInTheDocument();
      expect(screen.getByText('Grade 7')).toBeInTheDocument();
      expect(screen.getByText('ENROLLED')).toBeInTheDocument();
    });
  });

  it('opens edit drawer when Edit button clicked', async () => {
    renderWithProviders(<StudentProfilePage />);

    await waitFor(() => {
      const editButton = screen.getByRole('button', { name: /edit/i });
      fireEvent.click(editButton);
    });

    await waitFor(() => {
      expect(screen.getByText('Edit Student')).toBeInTheDocument();
      expect(screen.getByDisplayValue('John')).toBeInTheDocument();
      expect(screen.getByDisplayValue('Smith')).toBeInTheDocument();
    });
  });

  it('opens guardian link drawer when Link Guardian button clicked', async () => {
    renderWithProviders(<StudentProfilePage />);

    await waitFor(() => {
      const linkButton = screen.getByRole('button', { name: /link guardian/i });
      fireEvent.click(linkButton);
    });

    await waitFor(() => {
      expect(screen.getByText('Link Guardian to Student')).toBeInTheDocument();
    });
  });

  it('shows medical records placeholder', async () => {
    renderWithProviders(<StudentProfilePage />);

    await waitFor(() => {
      const medicalTab = screen.getByRole('tab', { name: /medical records/i });
      fireEvent.click(medicalTab);
    });

    await waitFor(() => {
      expect(screen.getByText('Medical Records Module')).toBeInTheDocument();
      expect(screen.getByText(/medical visits, medications, allergies/i)).toBeInTheDocument();
    });
  });

  it('shows discipline records placeholder', async () => {
    renderWithProviders(<StudentProfilePage />);

    await waitFor(() => {
      const disciplineTab = screen.getByRole('tab', { name: /discipline/i });
      fireEvent.click(disciplineTab);
    });

    await waitFor(() => {
      expect(screen.getByText('Discipline Records Module')).toBeInTheDocument();
      expect(screen.getByText(/disciplinary incidents/i)).toBeInTheDocument();
    });
  });
});