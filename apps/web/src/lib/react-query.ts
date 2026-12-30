import { QueryClient, type UseMutationOptions } from '@tanstack/react-query';

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: { queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false } },
  });
}

/** What a caller of a mutation hook may add, for example its own `onSuccess`; the request itself stays the hook's. */
export type MutationConfig<Request extends (variables: never) => Promise<unknown>> = Omit<
  UseMutationOptions<Awaited<ReturnType<Request>>, Error, Parameters<Request>[0]>,
  'mutationFn' | 'mutationKey'
>;
