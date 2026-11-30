import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, MemoryRouter } from 'react-router-dom';
import { StudentListPage } from '@/pages/students/StudentListPage';
import { Student, StudentStatus, Gender, PaginatedResponse } from '@school-mgmt/shared';

// Mock axios
vi.mock('@/lib/axios', () => ({
  api: {
    get: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
  unwrap: vi.fn((promise) => promise.then((res: any) => res.data)),
}));

import { api, unwrap } from '@/lib/axios';

const mockStudents: Student[] = [
  {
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
    medicalNotes: null,
    classLevelId: 'cl-1',
    streamId: 'str-1',
    createdAt: '2024-01-15T00:00:00.000Z',
    updatedAt: '2024-01-15T00:00:00.000Z',
    deletedAt: null,
    classLevel: { id: 'cl-1', name: 'Grade 7', code: 'G7' },
    stream: { id: 'str-1', name: 'A', code: 'A' },
    guardians: [],
  },
  {
    id: '2',
    schoolId: 'school-1',
    campusId: null,
    userId: null,
    admissionNumber: 'ADM-002',
    firstName: 'Jane',
    middleName: null,
    lastName: 'Doe',
    dateOfBirth: '2011-03-20T00:00:00.000Z',
    gender: Gender.FEMALE,
    admissionDate: '2024-01-15T00:00:00.000Z',
    status: StudentStatus.ACTIVE,
    photoUrl: null,
    medicalNotes: null,
    classLevelId: 'cl-1',
    streamId: 'str-1',
    createdAt: '2024-01-15T00:00:00.000Z',
    updatedAt: '2024-01-15T00:00:00.000Z',
    deletedAt: null,
    classLevel: { id: 'cl-1', name: 'Grade 7', code: 'G7' },
    stream: { id: 'str-1', name: 'A', code: 'A' },
    guardians: [],
  },
];

const mockResponse: PaginatedResponse<Student> = {
  data: mockStudents,
  meta: { page: 1, limit: 20, total: 2, totalPages: 1 },
};

const renderWithProviders = (component: React.ReactNode) => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/students']}>
        {component}
      </MemoryRouter>
    </QueryClientProvider>
  );
};

beforeEach(() => {
  vi.clearAllMocks();
  (api.get as vi.Mock).mockResolvedValue({ data: mockResponse });
  (api.patch as vi.Mock).mockResolvedValue({ data: { success: true } });
  (api.delete as vi.Mock).mockResolvedValue({ data: { success: true } });
});

describe('StudentListPage', () => {
  it('renders student list with correct data', async () => {
    renderWithProviders(<StudentListPage />);

    await waitFor(() => {
      expect(screen.getByText('John Doe Smith')).toBeInTheDocument();
      expect(screen.getByText('Jane Doe')).toBeInTheDocument();
      expect(screen.getByText('ADM-001')).toBeInTheDocument();
      expect(screen.getByText('ADM-002')).toBeInTheDocument();
    });
  });

  it('shows loading state initially', () => {
    (api.get as vi.Mock).mockImplementation(() => new Promise(() => {})); // never resolves
    renderWithProviders(<StudentListPage />);
    expect(screen.getByText(/loading students/i)).toBeInTheDocument();
  });

  it('filters by search', async () => {
    renderWithProviders(<StudentListPage />);

    const searchInput = screen.getByPlaceholderText(/search by name/i);
    fireEvent.change(searchInput, { target: { value: 'John' } });

    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith(
        '/students',
        expect.objectContaining({
          params: expect.objectContaining({ search: 'John' }),
        }),
      );
    });
  });

  it('filters by status', async () => {
    renderWithProviders(<StudentListPage />);

    const statusSelect = screen.getByDisplayValue('All Statuses');
    fireEvent.click(statusSelect);
    const activeOption = screen.getByRole('option', { name: /active/i });
    fireEvent.click(activeOption);

    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith(
        '/students',
        expect.objectContaining({
          params: expect.objectContaining({ status: 'ACTIVE' }),
        }),
      );
    });
  });

  it('opens registration drawer when button clicked', async () => {
    renderWithProviders(<StudentListPage />);

    const registerButton = screen.getByRole('button', { name: /register student/i });
    fireEvent.click(registerButton);

    await waitFor(() => {
      expect(screen.getByText('Register New Student')).toBeInTheDocument();
    });
  });

  it('deletes student on confirmation', async () => {
    (api.delete as vi.Mock).mockResolvedValue({ data: { success: true } });
    renderWithProviders(<StudentListPage />);

    await waitFor(() => {
      expect(screen.getByText('John Doe Smith')).toBeInTheDocument();
    });

    // Click delete button for first student
    const deleteButtons = screen.getAllByRole('button', { name: /delete/i });
    fireEvent.click(deleteButtons[0]);

    // Confirm dialog
    await waitFor(() => {
      expect(api.delete).toHaveBeenCalledWith('/students/1');
    });
  });
});