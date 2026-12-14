package com.clinicahiperbarica.security;

import jakarta.ws.rs.container.ContainerRequestContext;
import jakarta.ws.rs.container.ContainerRequestFilter;
import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.ext.Provider;

import java.util.Set;

/**
 * Proteção CSRF complementar ao cookie de sessão SameSite=Lax.
 *
 * Toda requisição que altera dados precisa do cabeçalho {@code X-Requested-With: JavaScript}.
 * Um site de terceiros não consegue enviar esse cabeçalho para a nossa origem sem passar pelo CORS,
 * que está desabilitado (frontend e API são servidos no mesmo domínio).
 * O mesmo cabeçalho faz o Quarkus responder 499 (em vez de redirecionar ao Cognito) quando a sessão expira.
 */
@Provider
public class CsrfHeaderFilter implements ContainerRequestFilter {

    public static final String HEADER = "X-Requested-With";
    public static final String EXPECTED = "JavaScript";
    private static final Set<String> SAFE_METHODS = Set.of("GET", "HEAD", "OPTIONS");

    @Override
    public void filter(ContainerRequestContext ctx) {
        if (SAFE_METHODS.contains(ctx.getMethod())) {
            return;
        }
        if (!EXPECTED.equals(ctx.getHeaderString(HEADER))) {
            ctx.abortWith(Response.status(Response.Status.FORBIDDEN)
                .entity("Requisição recusada: cabeçalho de segurança ausente.")
                .build());
        }
    }
}
