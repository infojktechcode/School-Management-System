import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { AuthProvider } from '@/providers/AuthProvider';
import { useAuth } from '@/hooks/useAuth';

const tokens = { accessToken: 'access-1', refreshToken: 'refresh-1', tokenType: 'Bearer' };
const user = {
  id: 'u1',
  email: 'jared@example.com',
  schoolId: 'school-1',
  roles: ['PARENT'],
  permissions: [],
  isActive: true,
  isEmailVerified: true,
  firstName: 'Jared',
  lastName: 'Kiptoo',
  phone: null,
  createdAt: '',
  updatedAt: '',
};

vi.mock('@/lib/axios', () => ({
  api: {
    post: vi.fn(),
    get: vi.fn(),
  },
  // Keep the real async behaviour of unwrap so a missing `await` is detectable.
  unwrap: async (input: Promise<{ data: unknown }> | { data: unknown }) => {
    const response = await input;
    const payload = response.data as { data?: unknown };
    return (payload && typeof payload === 'object' && 'data' in payload ? payload.data : payload) as never;
  },
  apiErrorMessage: (error: unknown) => (error instanceof Error ? error.message : String(error)),
}));

import { api } from '@/lib/axios';

function Probe() {
  const { login, user: current } = useAuth();
  return (
    <div>
      <button onClick={() => void login('jared@example.com', 'pw').catch((e) => {
        (window as unknown as { __loginError: string }).__loginError = e.message;
      })}>login</button>
      <span data-testid="user">{current?.email ?? 'none'}</span>
    </div>
  );
}

describe('AuthProvider.login', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.resetAllMocks();
    (window as unknown as { __loginError?: string }).__loginError = undefined;
  });

  it('stores tokens returned by the login response', async () => {
    vi.mocked(api.post).mockResolvedValue({
      data: { success: true, message: 'ok', data: { user, tokens } },
    } as never);
    vi.mocked(api.get).mockResolvedValue({ data: { data: user } } as never);

    render(<AuthProvider><Probe /></AuthProvider>);

    fireEvent.click(screen.getByText('login'));

    await waitFor(() => {
      expect(localStorage.getItem('sms.accessToken')).toBe('access-1');
    });
    expect((window as unknown as { __loginError?: string }).__loginError).toBeUndefined();
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe(user.email));
  });
});