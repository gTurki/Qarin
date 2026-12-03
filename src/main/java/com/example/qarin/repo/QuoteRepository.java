package com.example.qarin.repo;

import com.example.qarin.domain.Quote;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface QuoteRepository extends JpaRepository<Quote, Long> {
    Optional<Quote> findByRfqIdAndInsurerId(Long rfqId, Long insurerId);

    List<Quote> findByInsurerIdOrderBySubmittedAtDesc(Long insurerId);

    List<Quote> findByRfqId(Long rfqId);
}
