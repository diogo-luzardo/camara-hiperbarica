package com.clinicahiperbarica.resource;

import com.clinicahiperbarica.security.Permissions;
import io.quarkus.security.Authenticated;
import io.quarkus.security.identity.SecurityIdentity;
import jakarta.inject.Inject;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import org.eclipse.microprofile.jwt.JsonWebToken;

import java.net.URI;
import java.util.List;
import java.util.Set;

/**
 * Login com Amazon Cognito (OIDC, Authorization Code + PKCE) feito pelo backend.
 *
 * - {@code GET /api/auth/login}: protegido; sem sessão, o Quarkus redireciona para o login do Cognito
 *   (senha + 2FA TOTP). Na volta, a sessão vira um cookie HttpOnly cifrado e o usuário é mandado para "/".
 * - {@code GET /api/auth/logout}: tratado pelo próprio Quarkus ({@code quarkus.oidc.logout.path}),
 *   encerra a sessão local e a do Cognito.
 * - {@code GET /api/me}: perfil e permissões efetivas do usuário logado.
 *
 * O navegador nunca recebe os tokens.
 */
@Path("/api")
@Produces(MediaType.APPLICATION_JSON)
public class AuthResource {

    @Inject
    SecurityIdentity identity;

    @GET
    @Path("/auth/login")
    @Authenticated
    public Response login() {
        return Response.seeOther(URI.create("/")).build();
    }

    @GET
    @Path("/me")
    @Authenticated
    public CurrentUser me() {
        Set<String> roles = identity.getRoles();
        String email = identity.getPrincipal().getName();
        String name = email;
        String title = null;
        String registration = null;
        String department = null;
        String subject = email;

        if (identity.getPrincipal() instanceof JsonWebToken jwt) {
            subject = jwt.getSubject();
            email = claim(jwt, "email", email);
            name = claim(jwt, "name", email);
            title = claim(jwt, "custom:cargo", null);
            registration = claim(jwt, "custom:registro_prof", null);
            department = claim(jwt, "custom:departamento", null);
        }

        return new CurrentUser(
            subject,
            name,
            email,
            Permissions.primaryRole(roles),
            List.copyOf(roles),
            List.copyOf(Permissions.forRoles(roles)),
            title,
            registration,
            department
        );
    }

    private static String claim(JsonWebToken jwt, String claim, String fallback) {
        Object value = jwt.getClaim(claim);
        return value != null && !value.toString().isBlank() ? value.toString() : fallback;
    }

    public record CurrentUser(
        String id,
        String name,
        String email,
        String role,
        List<String> roles,
        List<String> permissions,
        String title,
        String registrationNumber,
        String department
    ) {
    }
}
