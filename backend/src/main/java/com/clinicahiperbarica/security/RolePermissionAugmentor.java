package com.clinicahiperbarica.security;

import io.quarkus.security.StringPermission;
import io.quarkus.security.identity.AuthenticationRequestContext;
import io.quarkus.security.identity.SecurityIdentity;
import io.quarkus.security.identity.SecurityIdentityAugmentor;
import io.quarkus.security.runtime.QuarkusSecurityIdentity;
import io.smallrye.mutiny.Uni;
import jakarta.enterprise.context.ApplicationScoped;

import java.security.Permission;
import java.util.List;

/**
 * Converte os grupos do Cognito (claim {@code cognito:groups}, já mapeados como papéis)
 * nas permissões da matriz {@link Permissions}, verificadas por {@code @PermissionsAllowed}.
 */
@ApplicationScoped
public class RolePermissionAugmentor implements SecurityIdentityAugmentor {

    @Override
    public Uni<SecurityIdentity> augment(SecurityIdentity identity, AuthenticationRequestContext context) {
        if (identity.isAnonymous()) {
            return Uni.createFrom().item(identity);
        }
        List<Permission> granted = Permissions.forRoles(identity.getRoles()).stream()
            .<Permission>map(Permissions::toStringPermission)
            .toList();
        if (granted.isEmpty()) {
            return Uni.createFrom().item(identity);
        }
        return Uni.createFrom().item(
            QuarkusSecurityIdentity.builder(identity)
                .addPermissionChecker(requested -> Uni.createFrom().item(
                    granted.stream().anyMatch(p -> p.implies(requested))))
                .build()
        );
    }
}
