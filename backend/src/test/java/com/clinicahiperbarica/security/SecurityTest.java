package com.clinicahiperbarica.security;

import com.clinicahiperbarica.audit.AccessAuditLog;
import io.quarkus.test.junit.QuarkusTest;
import io.quarkus.test.security.TestSecurity;
import io.restassured.http.ContentType;
import io.quarkus.narayana.jta.QuarkusTransaction;
import io.restassured.RestAssured;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

import java.util.UUID;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.*;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Autenticação, matriz de permissões por perfil, proteção CSRF e auditoria de acesso. */
@QuarkusTest
public class SecurityTest {

    private static final String JS = "JavaScript";
    private static final String PATIENT_JSON = """
        { "registroOHB": "OHB-SEC-%s", "nome": "Paciente Teste Seguranca" }
        """;

    @BeforeAll
    static void semCabecalhoGlobal() {
        // Outras classes de teste definem o cabeçalho CSRF globalmente; aqui ele é controlado por teste.
        RestAssured.replaceFiltersWith(java.util.Collections.emptyList());
    }

    @Test
    public void semLoginApiRecusaAcesso() {
        given().header("X-Requested-With", JS)
            .when().get("/api/patients")
            .then().statusCode(401);
        given().header("X-Requested-With", JS)
            .when().get("/api/me")
            .then().statusCode(401);
        given().header("X-Requested-With", JS)
            .when().get("/api/cids?q=diabetes")
            .then().statusCode(401);
    }

    @Test
    @TestSecurity(user = "financeiro.teste@ohb.med.br", roles = "financeiro", augmentors = RolePermissionAugmentor.class)
    public void financeiroLeMasNaoAlteraProntuario() {
        given().when().get("/api/patients").then().statusCode(200);
        given().when().get("/api/sessions").then().statusCode(200);
        given().when().get("/api/documents").then().statusCode(403);
        given().header("X-Requested-With", JS)
            .when().delete("/api/patients/" + UUID.randomUUID())
            .then().statusCode(403);
        given().header("X-Requested-With", JS).contentType(ContentType.JSON)
            .body(PATIENT_JSON.formatted(UUID.randomUUID().toString().substring(0, 8)))
            .when().post("/api/patients")
            .then().statusCode(403);
    }

    @Test
    @TestSecurity(user = "operacional.teste@ohb.med.br", roles = "operacional", augmentors = RolePermissionAugmentor.class)
    public void operacionalNaoCadastraPacienteNemVeFinanceiro() {
        given().when().get("/api/patients").then().statusCode(200);
        given().when().get("/api/documents").then().statusCode(200);
        given().header("X-Requested-With", JS).contentType(ContentType.JSON)
            .body(PATIENT_JSON.formatted(UUID.randomUUID().toString().substring(0, 8)))
            .when().post("/api/patients")
            .then().statusCode(403);
        given().header("X-Requested-With", JS)
            .when().delete("/api/appointments/" + UUID.randomUUID())
            .then().statusCode(403);
    }

    @Test
    @TestSecurity(user = "sem.grupo@ohb.med.br", roles = {}, augmentors = RolePermissionAugmentor.class)
    public void usuarioSemGrupoNaoAcessaDados() {
        given().when().get("/api/patients").then().statusCode(403);
        given().when().get("/api/me").then().statusCode(200).body("permissions", empty());
    }

    @Test
    @TestSecurity(user = "admin.teste@ohb.med.br", roles = "administrador", augmentors = RolePermissionAugmentor.class)
    public void alteracaoSemCabecalhoCsrfEhRecusada() {
        given().contentType(ContentType.JSON)
            .body(PATIENT_JSON.formatted(UUID.randomUUID().toString().substring(0, 8)))
            .when().post("/api/patients")
            .then().statusCode(403);
        given().header("X-Requested-With", JS).contentType(ContentType.JSON)
            .body(PATIENT_JSON.formatted(UUID.randomUUID().toString().substring(0, 8)))
            .when().post("/api/patients")
            .then().statusCode(201);
    }

    @Test
    @TestSecurity(user = "recepcao.teste@ohb.med.br", roles = "administrativo", augmentors = RolePermissionAugmentor.class)
    public void meRetornaPerfilEPermissoesEfetivas() {
        given().when().get("/api/me")
            .then().statusCode(200)
                .body("email", equalTo("recepcao.teste@ohb.med.br"))
                .body("role", equalTo("administrativo"))
                .body("permissions", hasItems("patients:create", "appointments:delete", "vault:upload"))
                .body("permissions", not(hasItem("sessions:view")))
                .body("permissions", not(hasItem("system:users")));
    }

    @Test
    @TestSecurity(user = "auditado.teste@ohb.med.br", roles = "administrador", augmentors = RolePermissionAugmentor.class)
    public void acessoAutenticadoFicaRegistradoNaAuditoria() {
        long antes = contarAuditoria("auditado.teste@ohb.med.br");
        given().when().get("/api/patients").then().statusCode(200);
        given().when().get("/api/me").then().statusCode(200);
        long depois = contarAuditoria("auditado.teste@ohb.med.br");
        assertTrue(depois >= antes + 2, "esperava 2 novos registros de auditoria, antes=" + antes + " depois=" + depois);
    }

    long contarAuditoria(String usuario) {
        return QuarkusTransaction.requiringNew().call(() -> AccessAuditLog.count("userName", usuario));
    }
}
