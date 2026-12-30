import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';

export const forgotPassword = (body: { email: string }) =>
  apiRequest('/auth/password/forgot', { method: 'POST', body, skipRefresh: true });

export const useForgotPassword = () => useMutation({ mutationFn: forgotPassword });
