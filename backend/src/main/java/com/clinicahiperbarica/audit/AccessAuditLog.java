package com.clinicahiperbarica.audit;

import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.*;
import java.time.LocalDateTime;
import java.util.UUID;

/**
 * Trilha de auditoria de acesso (LGPD art. 37 / CFM): quem acessou ou alterou qual recurso e quando.
 * Somente inserção. Não guarda corpo de requisição, query string nem dados do paciente: apenas o caminho
 * (que contém o identificador do registro), o método e o resultado.
 */
@Entity
@Table(name = "access_audit_log", indexes = {
    @Index(name = "idx_audit_occurred_at", columnList = "occurred_at"),
    @Index(name = "idx_audit_user_subject", columnList = "user_subject")
})
public class AccessAuditLog extends PanacheEntityBase {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    public UUID id;

    @Column(name = "occurred_at", nullable = false, updatable = false)
    public LocalDateTime occurredAt;

    @Column(name = "user_subject", length = 100, updatable = false)
    public String userSubject;

    @Column(name = "user_name", length = 255, updatable = false)
    public String userName;

    @Column(name = "user_roles", length = 255, updatable = false)
    public String userRoles;

    @Column(name = "http_method", nullable = false, length = 10, updatable = false)
    public String httpMethod;

    @Column(nullable = false, length = 500, updatable = false)
    public String path;

    @Column(name = "status_code", nullable = false, updatable = false)
    public int statusCode;

    @Column(name = "ip_address", length = 64, updatable = false)
    public String ipAddress;

    @Column(name = "user_agent", length = 255, updatable = false)
    public String userAgent;
}
