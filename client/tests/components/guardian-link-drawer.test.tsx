import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { GuardianLinkDrawer } from '@/components/students/GuardianLinkDrawer';
import { Guardian, StudentGuardian, PaginatedResponse } from '@school-mgmt/shared';

vi.mock('@/lib/axios', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
  unwrap: vi.fn((promise) => promise.then((res: any) => res.data)),
}));

import { api } from '@/lib/axios';

const mockGuardians: Guardian[] = [
  {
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
  {
    id: 'g-2',
    schoolId: 'school-1',
    userId: null,
    firstName: 'John',
    middleName: null,
    lastName: 'Smith',
    relationship: 'FATHER' as const,
    phone: '+254722345678',
    alternatePhone: null,
    email: 'john@example.com',
    nationalId: '87654321',
    occupation: 'Engineer',
    address: '456 Oak Ave',
    createdAt: '2024-01-15T00:00:00.000Z',
    updatedAt: '2024-01-15T00:00:00.000Z',
    deletedAt: null,
  },
];

const mockGuardiansResponse: PaginatedResponse<Guardian> = {
  data: mockGuardians,
  meta: { page: 1, limit: 20, total: 2, totalPages: 1 },
};

const mockLinkedGuardians: StudentGuardian[] = [
  {
    id: 'sg-1',
    studentId: '1',
    guardianId: 'g-1',
    isPrimary: true,
    createdAt: '2024-01-15T00:00:00.000Z',
    guardian: mockGuardians[0],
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
  (api.get as vi.Mock).mockImplementation((url: string) => {
    if (url === '/guardians') {
      return Promise.resolve({ data: mockGuardiansResponse });
    }
    if (url === '/students/1') {
      return Promise.resolve({ data: { guardians: mockLinkedGuardians } });
    }
    return Promise.resolve({ data: {} });
  });
  (api.post as vi.Mock).mockResolvedValue({ data: { success: true } });
  (api.patch as vi.Mock).mockResolvedValue({ data: { success: true } });
  (api.delete as vi.Mock).mockResolvedValue({ data: { success: true } });
});

describe('GuardianLinkDrawer', () => {
  const props = {
    open: true,
    onOpenChange: vi.fn(),
    studentId: '1',
    selectedGuardian: null as Guardian | null,
    onSuccess: vi.fn(),
  };

  it('renders search and list of available guardians', async () => {
    renderWithProviders(<GuardianLinkDrawer {...props} />);

    await waitFor(() => {
      expect(screen.getByText('Link Guardian to Student')).toBeInTheDocument();
      expect(screen.getByPlaceholderText(/search guardians/i)).toBeInTheDocument();
      expect(screen.getByText('Jane Doe')).toBeInTheDocument();
      expect(screen.getByText('John Smith')).toBeInTheDocument();
    });
  });

  it('shows already linked guardians as disabled', async () => {
    renderWithProviders(<GuardianLinkDrawer {...props} />);

    await waitFor(() => {
      expect(screen.getByText('Already Linked')).toBeInTheDocument();
    });
  });

  it('links a guardian when Link button clicked', async () => {
    renderWithProviders(<GuardianLinkDrawer {...props} />);

    await waitFor(() => {
      const linkButtons = screen.getAllByRole('button', { name: /link/i });
      // The second guardian (John Smith) should be linkable
      fireEvent.click(linkButtons[1]);
    });

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/guardians/link', {
        studentId: '1',
        guardianId: 'g-2',
        isPrimary: false,
      });
    });
  });

  it('shows edit mode when selectedGuardian is provided', async () => {
    const editProps = {
      ...props,
      selectedGuardian: mockGuardians[0],
    };

    renderWithProviders(<GuardianLinkDrawer {...editProps} />);

    await waitFor(() => {
      expect(screen.getByText('Edit Guardian Link')).toBeInTheDocument();
      expect(screen.getByText('Jane Doe')).toBeInTheDocument();
    });
  });

  it('updates primary status when changed in edit mode', async () => {
    const editProps = {
      ...props,
      selectedGuardian: mockGuardians[0],
    };

    renderWithProviders(<GuardianLinkDrawer {...editProps} />);

    await waitFor(() => {
      const primarySelect = screen.getByDisplayValue('Yes (Primary)');
      fireEvent.click(primarySelect);
      const noOption = screen.getByRole('option', { name: /no/i });
      fireEvent.click(noOption);
    });

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith(
        '/guardians/1/g-1',
        { isPrimary: false },
      );
    });
  });

  it('unlinks guardian when unlink button clicked', async () => {
    const editProps = {
      ...props,
      selectedGuardian: mockGuardians[0],
    };

    renderWithProviders(<GuardianLinkDrawer {...editProps} />);

    await waitFor(() => {
      const unlinkButton = screen.getByRole('button', { name: /unlink guardian/i });
      fireEvent.click(unlinkButton);
    });

    // Confirm dialog
    await waitFor(() => {
      expect(api.delete).toHaveBeenCalledWith('/guardians/1/g-1');
    });
  });

  it('filters guardians by search', async () => {
    renderWithProviders(<GuardianLinkDrawer {...props} />);

    const searchInput = screen.getByPlaceholderText(/search guardians/i);
    fireEvent.change(searchInput, { target: { value: 'Jane' } });

    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith(
        '/guardians',
        expect.objectContaining({
          params: expect.objectContaining({ search: 'Jane', page: 1 }),
        }),
      );
    });
  });
});