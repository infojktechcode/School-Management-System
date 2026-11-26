import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { StudentRegistrationDrawer } from '@/components/students/StudentRegistrationDrawer';
import { Campus, CreateStudentDto, Gender } from '@school-mgmt/shared';

vi.mock('@/lib/axios', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
  },
  unwrap: vi.fn((promise) => promise.then((res: any) => res.data)),
}));

import { api } from '@/lib/axios';

const mockCampuses: Campus[] = [
  {
    id: 'campus-1',
    schoolId: 'school-1',
    name: 'Main Campus',
    code: 'MAIN',
    address: '123 Main St',
    phone: '+254712345678',
    email: 'main@school.ac.ke',
    principalName: 'Principal One',
    isActive: true,
    createdAt: '2024-01-15T00:00:00.000Z',
    updatedAt: '2024-01-15T00:00:00.000Z',
    deletedAt: null,
  },
  {
    id: 'campus-2',
    schoolId: 'school-1',
    name: 'East Campus',
    code: 'EAST',
    address: '456 East Ave',
    phone: '+254722345678',
    email: 'east@school.ac.ke',
    principalName: 'Principal Two',
    isActive: true,
    createdAt: '2024-01-15T00:00:00.000Z',
    updatedAt: '2024-01-15T00:00:00.000Z',
    deletedAt: null,
  },
];

const renderWithProviders = (component: React.ReactNode) => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        {component}
      </MemoryRouter>
    </QueryClientProvider>
  );
};

beforeEach(() => {
  vi.clearAllMocks();
  (api.get as vi.Mock).mockResolvedValue({ data: mockCampuses });
  (api.post as vi.Mock).mockResolvedValue({ data: { success: true } });
});

describe('StudentRegistrationDrawer', () => {
  const props = {
    open: true,
    onOpenChange: vi.fn(),
    onSuccess: vi.fn(),
  };

  it('renders registration form with all fields', async () => {
    renderWithProviders(<StudentRegistrationDrawer {...props} />);

    await waitFor(() => {
      expect(screen.getByText('Register New Student')).toBeInTheDocument();
      expect(screen.getByLabelText(/admission number/i)).toBeInTheDocument();
      expect(screen.getByLabelText(/first name/i)).toBeInTheDocument();
      expect(screen.getByLabelText(/last name/i)).toBeInTheDocument();
      expect(screen.getByLabelText(/date of birth/i)).toBeInTheDocument();
      expect(screen.getByLabelText(/gender/i)).toBeInTheDocument();
      expect(screen.getByLabelText(/middle name/i)).toBeInTheDocument();
      expect(screen.getByLabelText(/photo url/i)).toBeInTheDocument();
      expect(screen.getByLabelText(/medical notes/i)).toBeInTheDocument();
      expect(screen.getByLabelText(/campus/i)).toBeInTheDocument();
    });
  });

  it('validates required fields', async () => {
    renderWithProviders(<StudentRegistrationDrawer {...props} />);

    await waitFor(() => {
      const submitButton = screen.getByRole('button', { name: /register student/i });
      fireEvent.click(submitButton);
    });

    await waitFor(() => {
      expect(screen.getByText(/required/i)).toBeInTheDocument(); // HTML5 validation or error messages
    });
  });

  it('normalizes admission number to uppercase', async () => {
    renderWithProviders(<StudentRegistrationDrawer {...props} />);

    await waitFor(() => {
      const admissionInput = screen.getByLabelText(/admission number/i);
      fireEvent.change(admissionInput, { target: { value: 'adm-001' } });
    });

    await waitFor(() => {
      expect(screen.getByLabelText(/admission number/i)).toHaveValue('ADM-001');
    });
  });

  it('submits form on valid data', async () => {
    renderWithProviders(<StudentRegistrationDrawer {...props} />);

    await waitFor(() => {
      fireEvent.change(screen.getByLabelText(/admission number/i), { target: { value: 'ADM-001' } });
      fireEvent.change(screen.getByLabelText(/first name/i), { target: { value: 'John' } });
      fireEvent.change(screen.getByLabelText(/last name/i), { target: { value: 'Doe' } });
      fireEvent.change(screen.getByLabelText(/date of birth/i), { target: { value: '2010-01-15' } });
      fireEvent.click(screen.getByRole('combobox', { name: /gender/i }));
      fireEvent.click(screen.getByRole('option', { name: /male/i }));
    });

    await waitFor(() => {
      const submitButton = screen.getByRole('button', { name: /register student/i });
      fireEvent.click(submitButton);
    });

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/students', expect.objectContaining({
        admissionNumber: 'ADM-001',
        firstName: 'John',
        lastName: 'Doe',
        dateOfBirth: '2010-01-15',
        gender: Gender.MALE,
      }));
    });
  });

  it('loads campuses and shows in dropdown', async () => {
    renderWithProviders(<StudentRegistrationDrawer {...props} />);

    await waitFor(() => {
      const campusSelect = screen.getByLabelText(/campus/i);
      fireEvent.click(campusSelect);
    });

    await waitFor(() => {
      expect(screen.getByText('Main Campus (MAIN)')).toBeInTheDocument();
      expect(screen.getByText('East Campus (EAST)')).toBeInTheDocument();
    });
  });

  it('resets form on close', async () => {
    renderWithProviders(<StudentRegistrationDrawer {...props} />);

    await waitFor(() => {
      fireEvent.change(screen.getByLabelText(/first name/i), { target: { value: 'John' } });
      fireEvent.change(screen.getByLabelText(/last name/i), { target: { value: 'Doe' } });
    });

    await waitFor(() => {
      fireEvent.click(screen.getByRole('button', { name: /cancel/i }));
    });

    // Re-open drawer
    props.onOpenChange(true);
    renderWithProviders(<StudentRegistrationDrawer {...props} />);

    await waitFor(() => {
      expect(screen.getByLabelText(/first name/i)).toHaveValue('');
      expect(screen.getByLabelText(/last name/i)).toHaveValue('');
    });
  });
});