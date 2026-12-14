package com.clinicahiperbarica.audit;

import io.quarkus.runtime.BlockingOperationControl;
import io.quarkus.security.identity.SecurityIdentity;
import io.smallrye.mutiny.infrastructure.Infrastructure;
import io.vertx.core.http.HttpServerRequest;
import jakarta.inject.Inject;
import jakarta.ws.rs.container.ContainerRequestContext;
import jakarta.ws.rs.container.ContainerResponseContext;
import jakarta.ws.rs.container.ContainerResponseFilter;
import jakarta.ws.rs.core.Context;
import jakarta.ws.rs.ext.Provider;
import org.eclipse.microprofile.jwt.JsonWebToken;
import org.jboss.logging.Logger;

import java.time.LocalDateTime;
import java.util.TreeSet;

/** Registra na {@link AccessAuditLog} cada chamada autenticada à API. */
@Provider
public class AccessAuditFilter implements ContainerResponseFilter {

    private static final Logger LOG = Logger.getLogger(AccessAuditFilter.class);

    @Inject
    SecurityIdentity identity;

    @Inject
    AuditService auditService;

    @Context
    HttpServerRequest httpRequest;

    @Override
    public void filter(ContainerRequestContext request, ContainerResponseContext response) {
        String path = request.getUriInfo().getPath();
        if (identity == null || identity.isAnonymous() || !path.startsWith("/api/")) {
            return;
        }

        AccessAuditLog entry = new AccessAuditLog();
        entry.occurredAt = LocalDateTime.now();
        entry.userName = truncate(identity.getPrincipal().getName(), 255);
        if (identity.getPrincipal() instanceof JsonWebToken jwt) {
            entry.userSubject = truncate(jwt.getSubject(), 100);
        }
        entry.userRoles = truncate(String.join(",", new TreeSet<>(identity.getRoles())), 255);
        entry.httpMethod = request.getMethod();
        entry.path = truncate(path, 500);
        entry.statusCode = response.getStatus();
        if (httpRequest != null) {
            entry.ipAddress = httpRequest.remoteAddress() != null ? truncate(httpRequest.remoteAddress().host(), 64) : null;
            entry.userAgent = truncate(httpRequest.getHeader("User-Agent"), 255);
        }

        if (BlockingOperationControl.isBlockingAllowed()) {
            save(entry);
        } else {
            Infrastructure.getDefaultWorkerPool().execute(() -> save(entry));
        }
    }

    private void save(AccessAuditLog entry) {
        try {
            auditService.record(entry);
        } catch (RuntimeException e) {
            // Falha de auditoria não pode derrubar o atendimento, mas precisa aparecer no log do servidor.
            LOG.errorf("Falha ao gravar auditoria de acesso (%s %s): %s", entry.httpMethod, entry.path, e.getMessage());
        }
    }

    private static String truncate(String value, int max) {
        if (value == null) return null;
        return value.length() <= max ? value : value.substring(0, max);
    }
}
