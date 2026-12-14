package com.clinicahiperbarica.audit;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.transaction.Transactional;

@ApplicationScoped
public class AuditService {

    /** Transação própria: a auditoria é gravada mesmo quando a operação principal falha. */
    @Transactional(Transactional.TxType.REQUIRES_NEW)
    public void record(AccessAuditLog entry) {
        entry.persist();
    }
}
