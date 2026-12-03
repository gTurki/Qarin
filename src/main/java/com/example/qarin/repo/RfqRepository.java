package com.example.qarin.repo;

import com.example.qarin.domain.Rfq;
import com.example.qarin.domain.RfqStatus;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;

public interface RfqRepository extends JpaRepository<Rfq, Long> {
    List<Rfq> findByCompanyIdOrderByCreatedAtDesc(Long companyId);

    List<Rfq> findByStatusInOrderByPublishedAtDesc(Collection<RfqStatus> statuses);

    long countByStatus(RfqStatus status);
}
