import { useMutation } from "@tanstack/react-query";

import { callEndpoint, type EndpointId } from "@/services/fogmodeApi";

/** Sends one request to a backend endpoint and tracks loading, error and result. */
export function useEndpointCall(id: EndpointId) {
  return useMutation({ mutationFn: (body?: unknown) => callEndpoint(id, body) });
}
