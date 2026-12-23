"use client";

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  type UseQueryOptions,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { useWorkspace } from "@/components/layout/workspace";
import type { ApiClient } from "@/lib/api-client";
import { errorMessage } from "@/lib/errors";

export type Filters = Record<string, string | number | boolean | null | undefined>;

/** Read from the API. The organization is part of every cache key. */
export function useApiQuery<T>(
  path: string,
  params?: Filters,
  options?: Partial<UseQueryOptions<T>>,
) {
  const { api, organization } = useWorkspace();
  return useQuery<T>({
    queryKey: [organization.id, path, params ?? {}],
    queryFn: () => api.get<T>(path, params),
    ...options,
  });
}

/** Read one page of a list and keep the old page visible while the next one loads. */
export function useApiList<T>(path: string, params: Filters) {
  return useApiQuery<T>(path, params, { placeholderData: keepPreviousData as never });
}

/**
 * Change something through the API, show the result, and refresh what is on screen.
 * Records are closely related (a commitment changes its project, the dashboard, the
 * activity and so on), so everything is refreshed instead of a list that could miss one.
 */
export function useApiMutation<TInput = void, TResult = void>(
  action: (api: ApiClient, input: TInput) => Promise<TResult>,
  options: {
    success?: string;
    silent?: boolean;
    /** Path of a record that no longer exists, so it is not loaded again. */
    deletes?: string;
    onSuccess?: (result: TResult) => void;
  } = {},
) {
  const { api } = useWorkspace();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: TInput) => action(api, input),
    onSuccess: (result) => {
      if (options.success) toast.success(options.success);
      options.onSuccess?.(result);
      return queryClient.invalidateQueries({
        predicate: ({ queryKey }) => !options.deletes || queryKey[1] !== options.deletes,
      });
    },
    onError: (error) => {
      // Forms show their own errors next to the fields.
      if (!options.silent) toast.error(errorMessage(error));
    },
  });
}
