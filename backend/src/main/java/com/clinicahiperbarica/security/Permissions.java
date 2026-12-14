package com.clinicahiperbarica.security;

import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;

/**
 * Matriz oficial de permissões por perfil (grupo do Cognito).
 *
 * É a fonte da verdade: o backend valida cada endpoint com {@code @PermissionsAllowed}
 * e o frontend recebe a lista efetiva em {@code GET /api/me} apenas para esconder botões.
 * Mantenha em sincronia com {@code src/utils/rbac.ts} (usado só no modo demonstração).
 */
public final class Permissions {

    public static final String ADMINISTRADOR = "administrador";
    public static final String ADMINISTRATIVO = "administrativo";
    public static final String OPERACIONAL = "operacional";
    public static final String FINANCEIRO = "financeiro";

    public static final String PATIENTS_VIEW = "patients:view";
    public static final String PATIENTS_CREATE = "patients:create";
    public static final String PATIENTS_EDIT = "patients:edit";
    public static final String PATIENTS_DELETE = "patients:delete";
    public static final String SESSIONS_VIEW = "sessions:view";
    public static final String SESSIONS_CREATE = "sessions:create";
    public static final String SESSIONS_EDIT = "sessions:edit";
    public static final String SESSIONS_DELETE = "sessions:delete";
    public static final String APPOINTMENTS_VIEW = "appointments:view";
    public static final String APPOINTMENTS_CREATE = "appointments:create";
    public static final String APPOINTMENTS_EDIT = "appointments:edit";
    public static final String APPOINTMENTS_DELETE = "appointments:delete";
    public static final String VAULT_VIEW = "vault:view";
    public static final String VAULT_UPLOAD = "vault:upload";
    public static final String VAULT_DELETE = "vault:delete";
    public static final String FINANCE_VIEW = "finance:view";
    public static final String FINANCE_EDIT = "finance:edit";
    public static final String FINANCE_EXPORT = "finance:export";
    public static final String SYSTEM_ARCHITECTURE = "system:architecture";
    public static final String SYSTEM_USERS = "system:users";
    public static final String SYSTEM_SETTINGS = "system:settings";

    public static final List<String> ALL = List.of(
        PATIENTS_VIEW, PATIENTS_CREATE, PATIENTS_EDIT, PATIENTS_DELETE,
        SESSIONS_VIEW, SESSIONS_CREATE, SESSIONS_EDIT, SESSIONS_DELETE,
        APPOINTMENTS_VIEW, APPOINTMENTS_CREATE, APPOINTMENTS_EDIT, APPOINTMENTS_DELETE,
        VAULT_VIEW, VAULT_UPLOAD, VAULT_DELETE,
        FINANCE_VIEW, FINANCE_EDIT, FINANCE_EXPORT,
        SYSTEM_ARCHITECTURE, SYSTEM_USERS, SYSTEM_SETTINGS
    );

    public static final Map<String, List<String>> BY_ROLE = Map.of(
        ADMINISTRADOR, ALL,
        ADMINISTRATIVO, List.of(
            PATIENTS_VIEW, PATIENTS_CREATE, PATIENTS_EDIT,
            APPOINTMENTS_VIEW, APPOINTMENTS_CREATE, APPOINTMENTS_EDIT, APPOINTMENTS_DELETE,
            VAULT_VIEW, VAULT_UPLOAD
        ),
        OPERACIONAL, List.of(
            PATIENTS_VIEW,
            SESSIONS_VIEW, SESSIONS_CREATE, SESSIONS_EDIT, SESSIONS_DELETE,
            APPOINTMENTS_VIEW,
            VAULT_VIEW, VAULT_UPLOAD
        ),
        // sessions:view é necessário para o faturamento por sessão (painel financeiro).
        FINANCEIRO, List.of(
            PATIENTS_VIEW, SESSIONS_VIEW, APPOINTMENTS_VIEW,
            FINANCE_VIEW, FINANCE_EDIT, FINANCE_EXPORT
        )
    );

    /** Ordem de precedência quando um usuário está em mais de um grupo. */
    public static final List<String> ROLE_PRECEDENCE = List.of(ADMINISTRADOR, ADMINISTRATIVO, OPERACIONAL, FINANCEIRO);

    private Permissions() {
    }

    public static Set<String> forRoles(Collection<String> roles) {
        Set<String> result = new TreeSet<>();
        for (String role : roles) {
            result.addAll(BY_ROLE.getOrDefault(role, List.of()));
        }
        return result;
    }

    /**
     * {@code @PermissionsAllowed("patients:view")} é interpretado pelo Quarkus como a permissão
     * "patients" com a ação "view"; o mesmo formato é usado aqui.
     */
    public static io.quarkus.security.StringPermission toStringPermission(String key) {
        int sep = key.indexOf(':');
        return sep < 0
            ? new io.quarkus.security.StringPermission(key)
            : new io.quarkus.security.StringPermission(key.substring(0, sep), key.substring(sep + 1));
    }

    /** Perfil principal exibido na interface: o de maior precedência entre os grupos do usuário. */
    public static String primaryRole(Collection<String> roles) {
        return ROLE_PRECEDENCE.stream().filter(roles::contains).findFirst().orElse(null);
    }
}
